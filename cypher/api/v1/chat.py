"""Chat API — POST /api/v1/chat/{repository_id}

Endpoint for the hybrid RAG question-answering pipeline.
Requires authentication and repository ownership.
Returns 503 if GEMINI_API_KEY is not configured.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from cypher.api.deps import (
    get_current_user,
    get_current_user_optional,
    verify_repository_access,
)
from cypher.config import get_settings
from cypher.db.models import User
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

    # 6. Run RAG pipeline
    try:
        svc = RAGService()
        response = svc.answer(
            question=body.question,
            repository_id=repository_id,
            owner_id=owner.id,
            neo4j_client=neo4j_client,
            snapshot_dir=snapshot_dir,
        )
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
