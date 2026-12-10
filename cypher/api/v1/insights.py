"""Insights API endpoints (/api/v1/graph/insights/*)."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from neo4j.exceptions import DriverError, Neo4jError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from cypher.api.deps import check_graph_access, get_current_user_optional
from cypher.db.models import RepositorySourceOrigin, User
from cypher.db.session import get_db
from cypher.insights.pipeline import run_insights_pipeline
from cypher.insights.repository_guide import build_guide_flow, build_repository_guide
from cypher.insights.store import get_cached_response, get_insights_record, set_cached_response
from cypher.insights.system_map import build_system_map, build_system_map_detail
from cypher.services.source_code_service import SourceCodeService
from cypher.schemas.insights import InsightsStatusResponse

router = APIRouter(prefix="/graph/insights", tags=["Insights"])
logger = logging.getLogger(__name__)

RepoId = Annotated[str, Query(description="Stable repository ID.")]


def _require_ready_insights(db: Session, repository_id: str):
    record = get_insights_record(db, repository_id)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "INSIGHTS_NOT_READY", "stage": "pending"},
        )
    st = record.stage_status or {}
    if st.get("stage") in ("pending", "running"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "INSIGHTS_NOT_READY", "stage": st.get("stage", "pending")},
        )
    return record


@router.get("/status", response_model=InsightsStatusResponse)
def get_insights_status(
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> InsightsStatusResponse:
    check_graph_access(repository_id, db, current_user)
    record = get_insights_record(db, repository_id)
    if record is None or not record.stage_status:
        return InsightsStatusResponse(stage="pending", progress=0.0)
    return InsightsStatusResponse(**record.stage_status)


@router.get("/system-map")
def get_system_map(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
    endpoint_id: Annotated[str | None, Query(pattern=r"^[a-f0-9]{18,20}$")] = None,
    flow_id: Annotated[str | None, Query(pattern=r"^(?:route|entry)-[a-f0-9]{18,20}$")] = None,
) -> dict:
    client, overview, root = load_system_map(request, repository_id, db, current_user)
    if flow_id is not None:
        return get_static_flow(client, repository_id, overview, root, flow_id)
    if endpoint_id is not None:
        endpoint = next((item for item in overview["endpoints"] if item["id"] == endpoint_id), None)
        if endpoint is None:
            raise HTTPException(status_code=404, detail="Endpoint not found.")
        return _endpoint_details(client, repository_id, overview, endpoint, root)
    guide = {k: v for k, v in overview["guide"].items() if k not in {"file_components", "call_edges"}}
    origin = db.get(RepositorySourceOrigin, repository_id)
    if origin and origin.version == guide["version"]:
        guide["github"] = {"slug": origin.slug, "commit": origin.commit_sha}
    return {**overview, "guide": guide}


def load_system_map(request: Request, repository_id: str, db: Session, current_user: User | None):
    repo = check_graph_access(repository_id, db, current_user)
    if repo is None:
        raise HTTPException(status_code=404, detail="Repository not found.")
    client = getattr(request.app.state, "neo4j_client", None)
    snapshot = Path(repo.storage_path) if repo.storage_path else None
    if snapshot is None or not snapshot.is_dir():
        snapshot = SourceCodeService().get_snapshot_path(repo.owner_id, repo.repository_id)
    root = snapshot if snapshot.is_dir() else None
    if client is None and root is None:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Repository source and graph are unavailable.")
    record = get_insights_record(db, repository_id)
    if record is None and repo.status == "analyzed":
        if root is not None:
            logger.info("Building missing map insights repository_id=%s version=%d", repository_id, repo.current_version)
            try:
                run_insights_pipeline(root, repository_id, db, version=repo.current_version)
            except IntegrityError:
                db.rollback()
                if get_insights_record(db, repository_id) is None:
                    raise
        else:
            logger.warning("Map source snapshot unavailable repository_id=%s", repository_id)
    if record is None and root is None and repo.status == "analyzed":
        version, db_detection = repo.current_version, {}
    else:
        record = _require_ready_insights(db, repository_id)
        version, db_detection = record.version, record.db_detection or {}
    cache_key = "repository-guide-v2" if client else "repository-guide-source-v2"
    overview = get_cached_response(repository_id, version, cache_key)
    if overview is None:
        try:
            overview = build_system_map(client, repository_id, db_detection, root)
            overview["guide"] = build_repository_guide(client, repository_id, root, overview, version)
        except (Neo4jError, DriverError):
            if root is None:
                raise
            logger.warning("Using source-only architecture repository_id=%s", repository_id)
            client = None
            cache_key = "repository-guide-source-v2"
            overview = build_system_map(client, repository_id, db_detection, root)
            overview["guide"] = build_repository_guide(client, repository_id, root, overview, version)
        set_cached_response(repository_id, version, cache_key, overview)
    return client, overview, root


def _endpoint_details(client, repository_id: str, overview: dict, endpoint: dict, root: Path | None) -> dict:
    if endpoint["framework"] == "JavaScript":
        import re
        return {"functions": [], "operations": [], "path_parameters": re.findall(r"\{(\w+)\}", endpoint["path"]),
                "request_fields": [], "response_fields": [], "response_status": None, "truncated": False}
    return build_system_map_detail(client, repository_id, overview, endpoint, root)


def get_static_flow(client, repository_id: str, overview: dict, root: Path | None, flow_id: str) -> dict:
    guide = overview["guide"]
    flow = next((item for item in guide["flows"] if item["id"] == flow_id), None)
    if flow is None:
        raise HTTPException(status_code=404, detail="Flow not found.")
    endpoint = next((item for item in overview["endpoints"] if item["id"] == flow.get("endpoint_id")), None)
    detail = _endpoint_details(client, repository_id, overview, endpoint, root) if endpoint else None
    return build_guide_flow(guide, flow, endpoint, detail)
