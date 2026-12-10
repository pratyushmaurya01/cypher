"""Repository upload, analysis, and metadata registry endpoints.

POST /api/v1/repository/upload-and-analyze
    Accepts a ZIP file, extracts it, runs the full analysis pipeline,
    writes the resulting graph into Neo4j, and persists ownership metadata in PostgreSQL.

GET /api/v1/repository/my-repositories
    Returns all repositories owned by the currently authenticated user.

GET /api/v1/repository/{repository_id}
    Returns repository metadata with ownership check.
"""

from __future__ import annotations

import ast
import hashlib
import io
import logging
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, List

from fastapi import APIRouter, Depends, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from cypher.api.deps import (
    get_current_user,
    get_current_user_optional,
    verify_repository_access,
)
from cypher.config import get_settings
from cypher.core.security import hash_password
from cypher.db.models import RepositoryMcpGrant, RepositoryMetadata, RepositorySourceOrigin, User
from cypher.db.session import get_db
from cypher.insights.store import get_insights_record, invalidate_cache
from cypher.insights.repository_guide import has_javascript_source
from cypher.schemas.repository import (
    AnalysisReport,
    AnalysisResponse,
    AnalysisSummary,
    IngestionSummary,
    ParsingFailureItem,
    ReportDeadCodeItem,
    ReportIssue,
    ReportRouteItem,
    ReportTotals,
    RepositoryFileItem,
    RepositoryFilesResponse,
    RepositoryListItem,
    SnapshotItem,
    SnapshotListResponse,
    UploadResponse,
)
from cypher.services.analysis_service import (
    AnalysisServiceError,
    EmptyRepositoryError,
    InvalidZipError,
    PathTraversalError,
    extract_zip,
    run_analysis,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/repository", tags=["Repository"])


def _get_neo4j_client(request: Request):
    """Return the shared Neo4j client, or raise 503 if unavailable."""
    client = getattr(request.app.state, "neo4j_client", None)
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Neo4j is not connected. Check /api/v1/health for details.",
        )
    return client


def _get_or_create_default_dev_user(db: Session) -> User:
    """Retrieve or create an unauthenticated fallback dev user for backwards compatibility."""
    dev_email = "dev-anonymous@cypher.local"
    user = db.query(User).filter(User.email == dev_email).first()
    if user is None:
        user = User(
            email=dev_email,
            hashed_password=hash_password("insecure-dev-password"),
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def _save_repository_insights(db: Session, repository_id: str, snapshot: Path, version: int) -> None:
    from cypher.insights.pipeline import run_insights_pipeline

    try:
        run_insights_pipeline(snapshot, repository_id, db, version=version)
        logger.info("Repository insights saved repository_id=%s version=%d", repository_id, version)
    except Exception:
        db.rollback()
        logger.exception("Repository insights could not be saved repository_id=%s version=%d", repository_id, version)


_SKIP_DIRS = {
    ".git",
    ".hg",
    ".svn",
    "__pycache__",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "site-packages",
    ".mypy_cache",
    ".pytest_cache",
    ".tox",
    "build",
    "dist",
}


def _resolve_snapshot_directory(repo: RepositoryMetadata) -> Path:
    """Resolve the on-disk snapshot for a repository or raise a 404."""
    if repo.storage_path and Path(repo.storage_path).exists():
        return Path(repo.storage_path)

    from cypher.services.source_code_service import SourceCodeService

    snapshot = SourceCodeService().get_snapshot_path(repo.owner_id, repo.repository_id)
    if snapshot.exists():
        return snapshot

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Source snapshot for repository '{repo.repository_id}' is not available.",
    )


def _iter_python_files(root: Path, *, max_files: int = 5000) -> list[Path]:
    """Return Python files under ``root`` while skipping dependency folders."""
    results: list[Path] = []
    for path in sorted(root.rglob("*.py")):
        if any(part in _SKIP_DIRS for part in path.parts):
            continue
        if not path.is_file():
            continue
        results.append(path)
        if len(results) >= max_files:
            break
    return results


def _module_name_for(relative_path: str) -> str:
    """Convert ``pkg/mod.py`` to ``pkg.mod``."""
    dotted = relative_path.replace("\\", "/")
    if dotted.endswith(".py"):
        dotted = dotted[:-3]
    parts = [part for part in dotted.split("/") if part]
    if parts and parts[-1] == "__init__":
        parts.pop()
    return ".".join(parts)


def _build_analysis_response(
    *,
    repository_id: str,
    name: str,
    result: dict,
    message: str,
) -> AnalysisResponse:
    """Build the shared analysis response from a run_analysis result."""
    analysis_stats = result.get("analysis", {})
    ingestion_stats = result.get("ingestion", {})
    return AnalysisResponse(
        repository_id=repository_id,
        name=name,
        analysis=AnalysisSummary(
            total_entities=analysis_stats.get("total_entities", 0),
            entities_by_kind=analysis_stats.get("entities_by_kind", {}),
            total_relationships=analysis_stats.get("total_relationships", 0),
            relationships_by_type=analysis_stats.get("relationships_by_type", {}),
            unresolved_calls=analysis_stats.get("unresolved_calls", 0),
            external_calls=analysis_stats.get("external_calls", 0),
            validation_errors=analysis_stats.get("validation_errors", 0),
        ),
        ingestion=IngestionSummary(
            nodes_total=ingestion_stats.get("nodes_total", 0),
            nodes_by_label=ingestion_stats.get("nodes_by_label", {}),
            relationships_total=ingestion_stats.get("relationships_total", 0),
            relationships_by_type=ingestion_stats.get("relationships_by_type", {}),
        ),
        message=message,
    )


@router.post(
    "/upload-and-analyze",
    response_model=AnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Upload a ZIP archive and analyze the Python repository inside it",
)
async def upload_and_analyze(
    request: Request,
    file: UploadFile,
    db: Annotated[Session, Depends(get_db)],
    name: Annotated[str | None, Form(description="Optional repository display name")] = None,
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> AnalysisResponse:
    """Upload a ZIP file containing a Python project, analyze it, store the
    resulting Code Knowledge Graph in Neo4j, and record ownership in PostgreSQL.

    **Steps performed:**
    1. Validate the uploaded file (ZIP format, size limit).
    2. Extract the ZIP safely (preventing path traversal).
    3. Run the AST analysis engine on the extracted code.
    4. Ingest entities and relationships into Neo4j.
    5. Save repository ownership and metadata in PostgreSQL.
    6. Return a summary of what was stored.
    """
    settings = get_settings()
    neo4j_client = _get_neo4j_client(request)

    # Determine acting owner: authenticated user, or fallback dev user
    if not settings.effective_allow_anonymous_dev and current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to upload and analyze repositories.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    owner = current_user or _get_or_create_default_dev_user(db)

    # Stream file into temporary buffer enforcing byte limit on the fly
    chunk_size = 1024 * 1024  # 1 MB chunk
    total_bytes = 0
    buffer = io.BytesIO()

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > settings.max_upload_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Upload exceeds the maximum allowed size of {settings.max_upload_bytes // (1024 * 1024)} MB.",
            )
        buffer.write(chunk)

    zip_bytes = buffer.getvalue()

    with tempfile.TemporaryDirectory() as tmp:
        work_dir = Path(tmp)
        try:
            python_root, repo_name, py_count = extract_zip(
                zip_bytes,
                max_bytes=settings.max_upload_bytes,
                work_dir=work_dir,
            )
        except InvalidZipError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            )
        except PathTraversalError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            )
        except AnalysisServiceError as exc:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=str(exc),
            )

        if py_count == 0 and not has_javascript_source(python_root):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No Python files or JavaScript/TypeScript source found inside the uploaded ZIP.",
            )

        # Honour the optional display name from the multipart form. Without this
        # every multi-root archive would be called "extracted" and collide.
        if name and name.strip():
            repo_name = name.strip()[:200]

        # Derive stable repository identity from owner and repo_name
        repo_id = f"repo_{hashlib.sha256(f'{owner.id}:{repo_name}'.encode('utf-8')).hexdigest()[:16]}"

        # Pre-ingestion ownership validation
        existing_repo = (
            db.query(RepositoryMetadata)
            .filter(RepositoryMetadata.repository_id == repo_id)
            .first()
        )
        if existing_repo is not None and existing_repo.owner_id != owner.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="A repository with this identifier is already owned by another account.",
            )

        next_version = (existing_repo.current_version + 1) if existing_repo else 1
        staged_repo_id = repo_id
        from cypher.services.source_code_service import SourceCodeService
        source_service = SourceCodeService()
        staging_dir, staging_token = source_service.stage_snapshot(
            source_dir=python_root,
            owner_id=owner.id,
            repository_id=staged_repo_id,
        )

        try:
            # Step 1: Run AST analysis and Neo4j graph ingestion
            result = run_analysis(
                python_root,
                neo4j_client,
                repository_id=repo_id,
                clear_existing=True,
            )

            returned_id = result.get("repository_id")
            if returned_id and returned_id != repo_id:
                alt_existing = (
                    db.query(RepositoryMetadata)
                    .filter(RepositoryMetadata.repository_id == returned_id)
                    .first()
                )
                if alt_existing is not None and alt_existing.owner_id != owner.id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="A repository with this identifier is already owned by another account.",
                    )
                repo_id = returned_id
                existing_repo = alt_existing
                next_version = (existing_repo.current_version + 1) if existing_repo else 1

            # Step 2: Ingestion succeeded; promote staged snapshot to permanent version
            snapshot_path = source_service.promote_staged_snapshot(
                owner_id=owner.id,
                repository_id=staged_repo_id,
                staging_token=staging_token,
                version=next_version,
            )

        except Exception as exc:
            # Clean up unpromoted staging files immediately
            source_service.cleanup_staged_snapshot(
                owner_id=owner.id,
                repository_id=staged_repo_id,
                staging_token=staging_token,
            )
            if isinstance(exc, HTTPException):
                raise
            logger.error("Analysis failed for '%s': %s", repo_name, exc, exc_info=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Analysis failed. Check server logs for details."
                if not settings.is_development
                else str(exc),
            )

    if existing_repo is None:
        repo_record = RepositoryMetadata(
            repository_id=repo_id,
            owner_id=owner.id,
            name=repo_name,
            storage_path=str(snapshot_path),
            status="analyzed",
            current_version=next_version,
        )
        db.add(repo_record)
    else:
        existing_repo.name = repo_name
        existing_repo.storage_path = str(snapshot_path)
        existing_repo.status = "analyzed"
        existing_repo.current_version = next_version
    github_origin = getattr(request.state, "github_snapshot_origin", None)
    if github_origin:
        db.flush()
        origin = db.get(RepositorySourceOrigin, repo_id)
        if origin is None:
            origin = RepositorySourceOrigin(repository_id=repo_id)
            db.add(origin)
        origin.version = next_version
        origin.slug, origin.commit_sha = github_origin
    db.commit()
    _save_repository_insights(db, repo_id, snapshot_path, next_version)

    # --- RAG: auto-index repository for semantic search (non-fatal) ---
    if settings.rag_enabled:
        try:
            from cypher.services.rag_service import RAGService
            RAGService().index_repository(
                repository_id=repo_id,
                owner_id=owner.id,
                snapshot_dir=snapshot_path,
            )
            logger.info("RAG vector index created for repo '%s'", repo_id)
        except Exception as exc:
            logger.warning(
                "RAG indexing failed for repo '%s' (non-fatal, repo still analyzed): %s",
                repo_id, exc,
            )

    return _build_analysis_response(
        repository_id=repo_id,
        name=repo_name,
        result=result,
        message=f"Repository '{repo_name}' analyzed and stored successfully.",
    )


@router.get(
    "/my-repositories",
    response_model=List[RepositoryListItem],
    summary="List all repositories owned by the current user",
)
def list_my_repositories(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> List[RepositoryListItem]:
    """Retrieve all repositories owned by the currently authenticated user (or fallback dev user)."""
    if current_user is None and not get_settings().effective_allow_anonymous_dev:
        raise HTTPException(status_code=401, detail="Authentication required.", headers={"WWW-Authenticate": "Bearer"})
    owner = current_user or _get_or_create_default_dev_user(db)
    
    repos = (
        db.query(RepositoryMetadata)
        .filter(RepositoryMetadata.owner_id == owner.id)
        .order_by(RepositoryMetadata.created_at.desc())
        .all()
    )
    return [RepositoryListItem.model_validate(r) for r in repos]


@router.get(
    "/{repository_id}/files",
    response_model=RepositoryFilesResponse,
    summary="List Python files stored in the repository snapshot",
)
def list_repository_files(
    repository_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> RepositoryFilesResponse:
    """Return Python files from the persistent snapshot for the code explorer."""
    repo = verify_repository_access(repository_id, current_user, db)
    snapshot_dir = _resolve_snapshot_directory(repo)
    snapshot_root = snapshot_dir.resolve()

    files: list[RepositoryFileItem] = []
    for path in _iter_python_files(snapshot_root):
        try:
            relative = str(path.relative_to(snapshot_root)).replace("\\", "/")
            raw = path.read_bytes()
            total_lines = len(raw.decode("utf-8", errors="replace").splitlines())
            files.append(
                RepositoryFileItem(
                    path=relative,
                    module_name=_module_name_for(relative),
                    size_bytes=path.stat().st_size,
                    total_lines=total_lines,
                )
            )
        except OSError:
            continue

    return RepositoryFilesResponse(
        repository_id=repository_id,
        files=files,
        total=len(files),
    )


@router.get(
    "/{repository_id}/snapshots",
    response_model=SnapshotListResponse,
    summary="List immutable snapshot versions for a repository",
)
def list_repository_snapshots(
    repository_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> SnapshotListResponse:
    """Inspect the versioned snapshot store on disk."""
    repo = verify_repository_access(repository_id, current_user, db)
    from cypher.services.source_code_service import SourceCodeService

    service = SourceCodeService()
    repo_base = (service.storage_dir / str(repo.owner_id) / repository_id).resolve()
    snapshots_dir = repo_base / "snapshots"

    snapshots: list[SnapshotItem] = []
    if snapshots_dir.exists():
        for directory in sorted(snapshots_dir.iterdir(), key=lambda p: p.name):
            if not directory.is_dir() or not directory.name.startswith("v"):
                continue
            suffix = directory.name[1:]
            if not suffix.isdigit():
                continue
            version = int(suffix)
            py_files = _iter_python_files(directory, max_files=10000)
            created_at = datetime.fromtimestamp(
                directory.stat().st_mtime, tz=timezone.utc
            )
            snapshots.append(
                SnapshotItem(
                    version=version,
                    created_at=created_at,
                    file_count=len(py_files),
                    is_current=version == repo.current_version,
                )
            )

    return SnapshotListResponse(
        repository_id=repository_id,
        current_version=repo.current_version,
        snapshots=snapshots,
    )


@router.post(
    "/{repository_id}/reanalyze",
    response_model=AnalysisResponse,
    summary="Re-run static analysis on the stored snapshot",
)
def reanalyze_repository(
    request: Request,
    repository_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> AnalysisResponse:
    """Re-run AST analysis and graph ingestion for the current snapshot.

    The existing graph projection for this repository is replaced atomically by
    the ingestion pipeline. Snapshot files are never executed.
    """
    repo = verify_repository_access(repository_id, current_user, db)
    snapshot_dir = _resolve_snapshot_directory(repo)
    neo4j_client = _get_neo4j_client(request)
    settings = get_settings()

    try:
        result = run_analysis(
            snapshot_dir,
            neo4j_client,
            repository_id=repository_id,
            clear_existing=True,
        )
    except Exception as exc:
        logger.error("Re-analysis failed for '%s': %s", repository_id, exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                "Re-analysis failed. Check server logs for details."
                if not settings.is_development
                else str(exc)
            ),
        )

    repo.status = "analyzed"
    db.commit()
    db.refresh(repo)
    _save_repository_insights(db, repository_id, snapshot_dir, repo.current_version)

    if settings.rag_enabled:
        try:
            from cypher.services.rag_service import RAGService

            RAGService().index_repository(
                repository_id=repository_id,
                owner_id=repo.owner_id,
                snapshot_dir=snapshot_dir,
            )
        except Exception as exc:
            logger.warning(
                "RAG re-index failed for repo '%s' (non-fatal): %s",
                repository_id,
                exc,
            )

    return _build_analysis_response(
        repository_id=repository_id,
        name=repo.name,
        result=result,
        message=f"Repository '{repo.name}' re-analyzed successfully.",
    )


@router.get(
    "/{repository_id}/report",
    response_model=AnalysisReport,
    summary="Generate an evidence-backed analysis report",
)
def get_repository_report(
    request: Request,
    repository_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> AnalysisReport:
    """Build a report from the snapshot and the current graph projection.

    Parsing statistics are recomputed from the stored snapshot on demand. No
    repository code is executed — only ``ast.parse`` is used.
    """
    repo = verify_repository_access(repository_id, current_user, db)
    snapshot_dir = _resolve_snapshot_directory(repo)
    neo4j_client = _get_neo4j_client(request)
    from cypher.graph import queries

    python_files = _iter_python_files(snapshot_dir)
    parsed = 0
    failures: list[ParsingFailureItem] = []
    for path in python_files:
        relative = str(path.relative_to(snapshot_dir.resolve())).replace("\\", "/")
        try:
            text = path.read_bytes().decode("utf-8", errors="replace")
            ast.parse(text, filename=relative)
            parsed += 1
        except SyntaxError as exc:
            failures.append(
                ParsingFailureItem(
                    file_path=relative,
                    line=exc.lineno,
                    message=exc.msg or "Syntax error",
                )
            )
        except (OSError, ValueError) as exc:
            failures.append(
                ParsingFailureItem(
                    file_path=relative,
                    message=str(exc) or "Unable to read or parse file",
                )
            )

    try:
        overview = queries.get_repository_overview(
            neo4j_client, repository_id=repository_id
        )
        route_rows = queries.find_all_routes(neo4j_client, repository_id=repository_id)
        dead_rows = queries.find_uncalled_functions(
            neo4j_client, repository_id=repository_id
        )
        cycles, cycles_truncated = queries.find_module_import_cycles(
            neo4j_client, repository_id=repository_id
        )
    except Exception as exc:
        logger.error("Report query failed for '%s': %s", repository_id, exc)
        raise HTTPException(status_code=500, detail="Analysis report query failed.")

    totals = ReportTotals(
        files_total=len(python_files),
        files_analyzed=parsed,
        files_parsed=parsed,
        parsing_failures=len(failures),
        modules=overview.get("total_modules", 0) or 0,
        classes=overview.get("total_classes", 0) or 0,
        functions=overview.get("total_functions", 0) or 0,
        imports=overview.get("total_imports", 0) or 0,
        calls=overview.get("total_calls", 0) or 0,
        inheritance=overview.get("total_inheritance", 0) or 0,
        instantiations=overview.get("total_instantiations", 0) or 0,
        api_routes=overview.get("total_routes", 0) or 0,
        external_dependencies=overview.get("total_externals", 0) or 0,
        graph_nodes=overview.get("total_nodes", 0) or 0,
        graph_relationships=overview.get("total_relationships", 0) or 0,
        circular_dependencies=len(cycles),
        dead_code_candidates=len(dead_rows),
    )

    issues: list[ReportIssue] = []
    if failures:
        issues.append(
            ReportIssue(
                id="parsing-failures",
                severity="high",
                category="Parsing",
                title=f"{len(failures)} file(s) failed to parse",
                description=(
                    "These files could not be parsed by Python's AST parser and "
                    "their internal symbols are missing from the knowledge graph."
                ),
                count=len(failures),
            )
        )
    if cycles:
        issues.append(
            ReportIssue(
                id="circular-dependencies",
                severity="high",
                category="Architecture",
                title=f"{len(cycles)} circular import cycle(s) detected",
                description=(
                    "Circular module imports can cause initialization failures and "
                    "make the dependency graph harder to reason about."
                ),
                count=len(cycles),
            )
        )
    if dead_rows:
        issues.append(
            ReportIssue(
                id="dead-code",
                severity="low",
                category="Maintenance",
                title=f"{len(dead_rows)} dead-code candidate(s)",
                description=(
                    "Functions with no incoming internal CALLS or ROUTES_TO edges. "
                    "This is a static heuristic; dynamic call sites may exist."
                ),
                count=len(dead_rows),
            )
        )
    if not route_rows:
        issues.append(
            ReportIssue(
                id="no-routes",
                severity="info",
                category="API Surface",
                title="No HTTP routes detected",
                description=(
                    "No FastAPI, Flask, or Django route handlers were resolved for "
                    "this repository."
                ),
                count=0,
            )
        )

    notes: list[str] = [
        "Dead-code detection is a static heuristic and may miss dynamic call sites.",
        "Dependency and call counts are derived from the current Neo4j graph projection.",
        "Source files are parsed, never executed.",
    ]
    if cycles_truncated:
        notes.append("Circular dependency detection was truncated after 25 cycles.")

    return AnalysisReport(
        repository_id=repository_id,
        name=repo.name,
        status=repo.status,
        snapshot_version=repo.current_version,
        generated_at=datetime.now(timezone.utc),
        last_analyzed_at=repo.updated_at,
        totals=totals,
        issues=issues,
        parsing_failures=failures,
        circular_dependencies=cycles,
        dead_code=[
            ReportDeadCodeItem(
                qualified_name=row.get("unused_function", ""),
                file_path=row.get("file"),
                line=row.get("line"),
                confidence="low",
            )
            for row in dead_rows
        ],
        routes=[
            ReportRouteItem(
                route=row.get("route"),
                methods=row.get("http_methods") or [],
                handler=row.get("handler", ""),
                file=row.get("file"),
                url_name=row.get("url_name"),
            )
            for row in route_rows
        ],
        notes=notes,
    )


@router.get(
    "/{repository_id}",
    response_model=RepositoryListItem,
    summary="Get repository metadata with ownership check",
)
def get_repository_details(
    repository_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> RepositoryListItem:
    """Retrieve metadata for a specific repository. Ensures caller is the owner."""
    repo = verify_repository_access(repository_id, current_user, db)
    return RepositoryListItem.model_validate(repo)


@router.delete(
    "/{repository_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a repository and its associated graph and snapshot data",
)
def delete_repository(
    request: Request,
    repository_id: str,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> dict[str, Any]:
    """Atomically remove a repository across PostgreSQL, Neo4j, and filesystem storage."""
    if current_user is None and not get_settings().effective_allow_anonymous_dev:
        raise HTTPException(status_code=401, detail="Authentication required.", headers={"WWW-Authenticate": "Bearer"})
    owner = current_user or _get_or_create_default_dev_user(db)
    repo = verify_repository_access(repository_id, owner, db)
    owner_id = repo.owner_id

    # Keep the registry row until graph and snapshot cleanup succeed so the owner can retry.
    neo4j_client = _get_neo4j_client(request)
    from cypher.graph.queries import delete_repository_graph
    from cypher.services.source_code_service import SourceCodeService

    storage_root = SourceCodeService().storage_dir.resolve()
    owner_root = (storage_root / str(owner_id)).resolve()
    repo_base = (owner_root / repository_id).resolve()
    if not owner_root.is_relative_to(storage_root) or not repo_base.is_relative_to(owner_root) or repo_base == owner_root:
        raise HTTPException(status_code=500, detail="Invalid repository snapshot path.")
    try:
        delete_repository_graph(neo4j_client, repository_id)
    except Exception as exc:
        logger.exception("Repository graph cleanup failed repository_id=%s", repository_id)
        raise HTTPException(status_code=503, detail="Graph cleanup failed. Retry deletion when Neo4j is available.") from exc
    if repo_base.exists():
        import shutil
        try:
            shutil.rmtree(repo_base)
        except OSError as exc:
            logger.exception("Repository snapshot cleanup failed repository_id=%s", repository_id)
            raise HTTPException(status_code=500, detail="Snapshot cleanup failed. Retry deletion after files are available.") from exc

    # PostgreSQL / SQLite removal (repository, insights and chat).
    db.query(RepositoryMcpGrant).filter_by(repository_id=repository_id).delete()
    origin = db.get(RepositorySourceOrigin, repository_id)
    if origin is not None:
        db.delete(origin)
        db.flush()
    from cypher.db.models import ChatSession
    for chat_session in (
        db.query(ChatSession)
        .filter(ChatSession.repository_id == repository_id)
        .all()
    ):
        db.delete(chat_session)
    insights = get_insights_record(db, repository_id)
    if insights is not None:
        db.delete(insights)
        db.flush()
    db.delete(repo)
    db.commit()
    invalidate_cache(repository_id)
    logger.info("Deleted database record for repository '%s'", repository_id)

    # ChromaDB vector index removal (non-fatal).
    try:
        from cypher.services.rag_service import RAGService
        RAGService().delete_index(repository_id)
        logger.info("Deleted ChromaDB vector index for repository '%s'", repository_id)
    except Exception as exc:
        logger.warning(
            "Failed to delete ChromaDB index for '%s' (non-fatal): %s",
            repository_id, exc,
        )

    return {
        "status": "deleted",
        "repository_id": repository_id,
        "message": f"Repository '{repository_id}' and its graph and snapshot were deleted.",
    }


@router.post(
    "/upload-github",
    response_model=AnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Import a public GitHub repository by URL and analyze it",
)
async def upload_github_repo(
    request: Request,
    payload: dict,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> AnalysisResponse:
    """Download a public GitHub repository as a ZIP archive and run upload_and_analyze."""
    import re
    from urllib.parse import quote
    import httpx

    settings = get_settings()
    if current_user is None and not settings.effective_allow_anonymous_dev:
        raise HTTPException(401, detail="Authentication required.", headers={"WWW-Authenticate": "Bearer"})
    raw_url = payload.get("github_url")
    github_url = raw_url.strip() if isinstance(raw_url, str) else ""
    match = re.match(
        r"^https?://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git|/.*)?$",
        github_url,
    )
    if not match:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid GitHub repository URL. Expected format: https://github.com/owner/repo",
        )

    owner_name, repo_name = match.groups()
    slug = owner_name + "/" + repo_name
    if len(slug) > 200 or any(part in {".", ".."} for part in (owner_name, repo_name)):
        raise HTTPException(422, detail="Invalid GitHub repository path.")

    github_api = f"https://api.github.com/repos/{slug}"
    zip_buffer = io.BytesIO()
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=30.0) as client:
            metadata = await client.get(github_api)
            if metadata.status_code == 404:
                raise HTTPException(404, detail=f"Public GitHub repository '{slug}' was not found.")
            metadata.raise_for_status()
            branch = metadata.json().get("default_branch")
            if not isinstance(branch, str) or not branch:
                raise HTTPException(422, detail="GitHub did not return a default branch.")
            commit = await client.get(f"{github_api}/commits/{quote(branch, safe='')}")
            commit.raise_for_status()
            sha = commit.json().get("sha")
            if not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{40}", sha):
                raise HTTPException(502, detail="GitHub did not return an immutable commit.")
            async with client.stream("GET", f"https://codeload.github.com/{slug}/zip/{sha}") as archive:
                archive.raise_for_status()
                async for chunk in archive.aiter_bytes():
                    if zip_buffer.tell() + len(chunk) > settings.max_upload_bytes:
                        raise HTTPException(413, detail="GitHub archive exceeds the upload size limit.")
                    zip_buffer.write(chunk)
    except (httpx.HTTPError, ValueError, AttributeError) as exc:
        logger.warning("GitHub archive import failed for %s: %s", slug, type(exc).__name__)
        raise HTTPException(502, detail="GitHub archive could not be downloaded. Retry or upload a ZIP.") from exc

    request.state.github_snapshot_origin = (slug, sha)
    zip_buffer.seek(0)
    fake_file = UploadFile(filename=f"{repo_name}.zip", file=zip_buffer)
    return await upload_and_analyze(
        request=request,
        file=fake_file,
        db=db,
        name=repo_name,
        current_user=current_user,
    )
