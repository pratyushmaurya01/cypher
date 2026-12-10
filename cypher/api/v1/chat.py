"""Chat API — POST /api/v1/chat/{repository_id}

Endpoint for the hybrid RAG question-answering pipeline.
Requires authentication and repository ownership.
Returns 503 if GEMINI_API_KEY is not configured.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from cypher.api.deps import (
    check_graph_access,
    get_current_user,
    get_current_user_optional,
    verify_repository_access,
)
from cypher.config import get_settings
from cypher.db.models import ChatMessage, ChatSession, User
from cypher.db.session import get_db
from cypher.llm.gemini_llm import GeminiLLMError
from cypher.schemas.rag import ChatRequest, ChatResponse
from cypher.services.rag_service import RAGService, RAGServiceError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["Chat"])


def _get_or_create_default_dev_user(db: Session) -> User:
    """Retrieve or create an unauthenticated fallback dev user for seamless local dev & chat."""
    dev_email = "dev-anonymous@cypher.local"
    user = db.query(User).filter(User.email == dev_email).first()
    if user is None:
        from cypher.core.security import hash_password
        user = User(
            email=dev_email,
            hashed_password=hash_password("insecure-dev-password"),
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def _get_or_create_chat_session(
    db: Session, repository_id: str, owner_id: int, chat_id: int | None = None
) -> ChatSession:
    if chat_id is not None:
        session = (
            db.query(ChatSession)
            .filter(
                ChatSession.id == chat_id,
                ChatSession.repository_id == repository_id,
                ChatSession.owner_id == owner_id,
            )
            .first()
        )
        if session is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Chat session {chat_id} not found for repository '{repository_id}'.",
            )
        return session

    session = (
        db.query(ChatSession)
        .filter(
            ChatSession.repository_id == repository_id,
            ChatSession.owner_id == owner_id,
        )
        .order_by(ChatSession.id.asc())
        .first()
    )
    if session is None:
        session = ChatSession(
            repository_id=repository_id,
            owner_id=owner_id,
            title="Chat 1",
            rolling_summary="",
        )
        db.add(session)
        db.commit()
        db.refresh(session)
    return session


def _build_contextual_question(session: ChatSession, question: str) -> str:
    """Prepend compact rolling summary + last 4 turns to save tokens."""
    recent = session.messages[-4:]
    if not session.rolling_summary and not recent:
        return question

    parts: list[str] = []
    if session.rolling_summary:
        parts.append(f"Earlier conversation summary:\n{session.rolling_summary}")
    if recent:
        turns = "\n".join(
            f"{'User' if m.role == 'user' else 'Assistant'}: {m.content[:400]}"
            for m in recent
        )
        parts.append(f"Recent messages:\n{turns}")
    parts.append(f"Current question:\n{question}")
    return "\n\n".join(parts)


def _compress_old_messages(db: Session, session: ChatSession) -> None:
    """Keep last 4 messages verbatim; compress older turns into rolling_summary (~150 tokens)."""
    if len(session.messages) <= 5:
        return

    older = session.messages[:-4]
    older_text = "\n".join(
        f"{'User' if m.role == 'user' else 'Assistant'}: {m.content[:300]}"
        for m in older
    )
    prompt = (
        "Summarize the following conversation turns into a concise, factual summary "
        "under 120 words, preserving key file names, symbols, and decisions.\n\n"
        f"Previous summary: {session.rolling_summary or 'None'}\n\n"
        f"Older turns:\n{older_text}"
    )
    try:
        from cypher.llm.gemini_llm import GeminiLLM

        llm = GeminiLLM()
        new_summary = llm.generate_text(prompt).strip()
        if new_summary:
            session.rolling_summary = new_summary
    except Exception as exc:
        logger.warning("Rolling summary compression failed (keeping fallback): %s", exc)
        if not session.rolling_summary:
            session.rolling_summary = older_text[:500]

    for msg in older:
        db.delete(msg)
    db.commit()


@router.get(
    "/{repository_id}/sessions",
    summary="List all chat sessions for a repository",
)
def list_chat_sessions(
    repository_id: str,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> list[dict]:
    settings = get_settings()
    if not settings.effective_allow_anonymous_dev and current_user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    owner = current_user or _get_or_create_default_dev_user(db)
    verify_repository_access(repository_id, owner, db)

    sessions = (
        db.query(ChatSession)
        .filter(
            ChatSession.repository_id == repository_id,
            ChatSession.owner_id == owner.id,
        )
        .order_by(ChatSession.id.asc())
        .all()
    )
    return [
        {
            "id": s.id,
            "repository_id": s.repository_id,
            "title": s.title,
            "message_count": len(s.messages),
            "created_at": s.created_at.isoformat(),
            "updated_at": s.updated_at.isoformat(),
        }
        for s in sessions
    ]


@router.post(
    "/{repository_id}/sessions",
    status_code=status.HTTP_201_CREATED,
    summary="Create a new independent chat session for a repository",
)
def create_chat_session(
    repository_id: str,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
    payload: dict | None = Body(default=None),
) -> dict:
    settings = get_settings()
    if not settings.effective_allow_anonymous_dev and current_user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    owner = current_user or _get_or_create_default_dev_user(db)
    verify_repository_access(repository_id, owner, db)

    existing_count = (
        db.query(ChatSession)
        .filter(
            ChatSession.repository_id == repository_id,
            ChatSession.owner_id == owner.id,
        )
        .count()
    )
    requested_title = (payload or {}).get("title") if isinstance(payload, dict) else None
    title = (requested_title or f"Chat {existing_count + 1}").strip()[:255]

    session = ChatSession(
        repository_id=repository_id,
        owner_id=owner.id,
        title=title,
        rolling_summary="",
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {
        "id": session.id,
        "repository_id": session.repository_id,
        "title": session.title,
        "message_count": 0,
        "created_at": session.created_at.isoformat(),
        "updated_at": session.updated_at.isoformat(),
    }


@router.delete(
    "/{repository_id}/sessions/{chat_id}",
    summary="Permanently delete a specific chat session and all its messages",
)
def delete_chat_session(
    repository_id: str,
    chat_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> dict:
    settings = get_settings()
    if not settings.effective_allow_anonymous_dev and current_user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    owner = current_user or _get_or_create_default_dev_user(db)
    verify_repository_access(repository_id, owner, db)

    session = (
        db.query(ChatSession)
        .filter(
            ChatSession.id == chat_id,
            ChatSession.repository_id == repository_id,
            ChatSession.owner_id == owner.id,
        )
        .first()
    )
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    db.delete(session)
    db.commit()
    return {"status": "deleted", "chat_id": chat_id, "repository_id": repository_id}


@router.get(
    "/{repository_id}/history",
    summary="Get persisted chat history and rolling summary for a repository (or specific chat_id)",
)
def get_chat_history(
    repository_id: str,
    db: Annotated[Session, Depends(get_db)],
    chat_id: Annotated[int | None, Query()] = None,
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> dict:
    settings = get_settings()
    if not settings.effective_allow_anonymous_dev and current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    owner = current_user or _get_or_create_default_dev_user(db)
    verify_repository_access(repository_id, owner, db)
    session = _get_or_create_chat_session(db, repository_id, owner.id, chat_id=chat_id)

    messages = []
    for m in session.messages:
        blocks = []
        if m.blocks_json:
            try:
                blocks = json.loads(m.blocks_json)
            except Exception:
                blocks = []
        messages.append(
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "blocks": blocks,
                "created_at": m.created_at.isoformat(),
            }
        )
    return {
        "chat_id": session.id,
        "title": session.title,
        "repository_id": repository_id,
        "rolling_summary": session.rolling_summary,
        "messages": messages,
    }


@router.delete(
    "/{repository_id}/history",
    summary="Clear chat history and rolling summary for a repository (or specific chat_id)",
)
def clear_chat_history(
    repository_id: str,
    db: Annotated[Session, Depends(get_db)],
    chat_id: Annotated[int | None, Query()] = None,
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> dict:
    settings = get_settings()
    if not settings.effective_allow_anonymous_dev and current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    owner = current_user or _get_or_create_default_dev_user(db)
    verify_repository_access(repository_id, owner, db)
    session = _get_or_create_chat_session(db, repository_id, owner.id, chat_id=chat_id)
    for m in list(session.messages):
        db.delete(m)
    session.rolling_summary = ""
    db.commit()
    return {"status": "cleared", "chat_id": session.id, "repository_id": repository_id}


@router.post(
    "/{repository_id}",
    response_model=ChatResponse,
    summary="Ask a natural-language question about an analyzed repository",
)
def chat(
    repository_id: str,
    body: ChatRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> ChatResponse:
    """Run the hybrid RAG pipeline to answer a question about a repository.

    - Supports authenticated users or fallback dev-anonymous in development.
    - Runs graph + vector RRF retrieval and Gemini answer generation.
    """
    settings = get_settings()

    # Determine acting owner: authenticated user or fallback dev user
    if not settings.effective_allow_anonymous_dev and current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to query repositories.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    owner = current_user or _get_or_create_default_dev_user(db)

    # 1. Check RAG is enabled
    if current_user is None:
        check_graph_access(repository_id, db)
    if not settings.rag_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Chat (RAG) is not enabled on this server. "
                "Set GEMINI_API_KEY in the server's .env file to activate it."
            ),
        )

    # 2. Verify repository ownership & presence
    repo = verify_repository_access(repository_id, owner, db)

    # 3. Verify repository is analyzed
    if repo.status != "analyzed":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"Repository '{repository_id}' has status '{repo.status}'. "
                "It must be fully analyzed before you can ask questions about it."
            ),
        )

    # 4. Resolve snapshot directory
    snapshot_dir = Path(repo.storage_path)
    if not snapshot_dir.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                f"Repository snapshot not found on disk at '{repo.storage_path}'. "
                "Re-upload and analyze the repository."
            ),
        )

    # 5. Get Neo4j client from app state
    neo4j_client = getattr(request.app.state, "neo4j_client", None)
    if neo4j_client is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Graph database (Neo4j) is not connected. Check server configuration.",
        )

    # 6. Run RAG pipeline with compact rolling summary + last 4 turns for this specific chat_id
    session = _get_or_create_chat_session(db, repository_id, owner.id, chat_id=body.chat_id)
    contextual_question = _build_contextual_question(session, body.question)

    try:
        svc = RAGService()
        response = svc.answer(
            question=contextual_question,
            repository_id=repository_id,
            owner_id=owner.id,
            neo4j_client=neo4j_client,
            snapshot_dir=snapshot_dir,
        )

        # Persist user & assistant turns, then compress if > 5 messages
        blocks_data = [
            b.model_dump() if hasattr(b, "model_dump") else b
            for b in (getattr(response, "blocks", None) or [])
        ]
        db.add(ChatMessage(session_id=session.id, role="user", content=body.question))
        db.add(
            ChatMessage(
                session_id=session.id,
                role="assistant",
                content=response.answer,
                blocks_json=json.dumps(blocks_data),
            )
        )
        db.commit()
        db.refresh(session)
        _compress_old_messages(db, session)

        return response

    except RAGServiceError as exc:
        logger.error("RAGServiceError for repo=%s: %s", repository_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        )
    except GeminiLLMError as exc:
        msg = str(exc)
        logger.error("GeminiLLMError for repo=%s: %s", repository_id, msg)
        # Quota / auth errors → 503; others → 502
        if "quota" in msg.lower() or "api key" in msg.lower() or "rate" in msg.lower():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=msg,
            )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gemini API error: {msg}",
        )
    except Exception as exc:
        logger.error(
            "Unexpected error in chat endpoint for repo=%s: %s", repository_id, exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                "An unexpected error occurred. Check server logs."
                if not settings.is_development
                else str(exc)
            ),
        )


@router.post(
    "/{repository_id}/stream",
    summary="Stream chat response as Server-Sent Events (SSE)",
)
def chat_stream(
    repository_id: str,
    body: ChatRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> StreamingResponse:
    """Run the RAG pipeline and stream the answer as SSE chunks."""
    response = chat(
        repository_id=repository_id,
        body=body,
        request=request,
        db=db,
        current_user=current_user,
    )

    def event_generator():
        text = response.answer or ""
        chunk_size = 24
        for i in range(0, len(text), chunk_size):
            chunk = text[i : i + chunk_size]
            yield f"data: {json.dumps({'type': 'chunk', 'content': chunk})}\n\n"

        blocks_data = [
            b.model_dump() if hasattr(b, "model_dump") else b
            for b in (getattr(response, "blocks", None) or [])
        ]
        yield f"data: {json.dumps({'type': 'done', 'blocks': blocks_data})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")
