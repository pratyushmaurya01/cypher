"""Insights API endpoints (/api/v1/graph/insights/*)."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from cypher.api.deps import check_graph_access, get_current_user_optional
from cypher.db.models import User
from cypher.db.session import get_db
from cypher.insights.aggregate import (
    _query_routes,
    build_architecture_response,
    build_expand_response,
    build_node_detail_response,
    build_simplification_response,
)
from cypher.insights.flow_tracer import trace_route_flow
from cypher.insights.store import get_cached_response, get_insights_record, set_cached_response
from cypher.schemas.insights import (
    AccessResponse,
    ArchitectureResponse,
    DataModelResponse,
    ExpandResponse,
    FlowDetailResponse,
    FlowRoutesResponse,
    InsightsStatusResponse,
    NodeDetailResponse,
    OverviewResponse,
    SimplificationResponse,
    TourResponse,
)

router = APIRouter(prefix="/graph/insights", tags=["Insights"])

RepoId = Annotated[str, Query(description="Stable repository ID.")]


def _neo4j(request: Request):
    client = getattr(request.app.state, "neo4j_client", None)
    if client is None:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Neo4j is not connected.")
    return client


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


@router.get("/architecture", response_model=ArchitectureResponse)
def get_architecture(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    level: Literal["layers", "files"] = "files",
    include_hidden: bool = False,
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> ArchitectureResponse:
    check_graph_access(repository_id, db, current_user)
    record = _require_ready_insights(db, repository_id)
    cache_key = f"arch:{level}:{include_hidden}"
    cached = get_cached_response(repository_id, record.version, cache_key)
    if cached is not None:
        return cached
    client = _neo4j(request)
    res = build_architecture_response(
        client,
        repository_id,
        level=level,
        include_hidden=include_hidden,
        db_detection=record.db_detection,
        summaries=record.summaries,
    )
    set_cached_response(repository_id, record.version, cache_key, res)
    return ArchitectureResponse(**res)


@router.get("/architecture/expand/{node_id:path}", response_model=ExpandResponse)
def expand_node(
    request: Request,
    node_id: str,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> ExpandResponse:
    check_graph_access(repository_id, db, current_user)
    _require_ready_insights(db, repository_id)
    client = _neo4j(request)
    return ExpandResponse(**build_expand_response(client, repository_id, node_id))


@router.get("/nodes/{node_id:path}", response_model=NodeDetailResponse)
def get_node_detail(
    request: Request,
    node_id: str,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> NodeDetailResponse:
    check_graph_access(repository_id, db, current_user)
    record = _require_ready_insights(db, repository_id)
    client = _neo4j(request)
    res = build_node_detail_response(client, repository_id, node_id, summaries=record.summaries)
    if res is None:
        raise HTTPException(status_code=404, detail="Node not found.")
    return NodeDetailResponse(**res)


@router.get("/flow/routes", response_model=FlowRoutesResponse)
def get_flow_routes(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> FlowRoutesResponse:
    check_graph_access(repository_id, db, current_user)
    _require_ready_insights(db, repository_id)
    client = _neo4j(request)
    raw_routes = _query_routes(client, repository_id)
    items = []
    for r in raw_routes:
        methods = r.get("methods") or ["GET"]
        method = methods[0] if isinstance(methods, list) and methods else "GET"
        path = r.get("path") or "/"
        items.append({
            "route_id": f"rt:{method}:{path}",
            "method": method,
            "path": path,
            "app": (r.get("handler_file") or "").split("/")[0],
            "handler": r.get("handler") or "",
            "auth": {"required": False, "mechanism": None, "confidence": "medium"},
        })
    return FlowRoutesResponse(routes=items)


@router.get("/flow/{route_id:path}", response_model=FlowDetailResponse)
def get_flow_detail(
    request: Request,
    route_id: str,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> FlowDetailResponse:
    check_graph_access(repository_id, db, current_user)
    record = _require_ready_insights(db, repository_id)
    client = _neo4j(request)
    raw_routes = _query_routes(client, repository_id)
    matched = None
    for r in raw_routes:
        methods = r.get("methods") or ["GET"]
        method = methods[0] if isinstance(methods, list) and methods else "GET"
        path = r.get("path") or "/"
        if f"rt:{method}:{path}" == route_id:
            matched = {**r, "route_id": route_id, "method": method, "path": path}
            break
    if matched is None:
        raise HTTPException(status_code=404, detail="Route not found.")
    db_blob = record.db_detection or {}
    return FlowDetailResponse(
        **trace_route_flow(
            matched,
            db_engine=db_blob.get("engine", "unknown"),
            tables=db_blob.get("tables", []),
        )
    )


@router.get("/data-model", response_model=DataModelResponse)
def get_data_model(
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> DataModelResponse:
    check_graph_access(repository_id, db, current_user)
    record = _require_ready_insights(db, repository_id)
    db_blob = record.db_detection or {}
    return DataModelResponse(
        database={
            "engine": db_blob.get("engine", "unknown"),
            "family": db_blob.get("family", "unknown"),
            "orm": db_blob.get("orm", "unknown"),
            "confidence": db_blob.get("confidence", "low"),
            "evidence": db_blob.get("evidence", []),
            "not_found": db_blob.get("not_found", []),
            "migrations": db_blob.get("migrations", 0),
            "raw_sql": db_blob.get("raw_sql", 0),
        },
        tables=db_blob.get("tables", []),
        relations=db_blob.get("relations", []),
    )


@router.get("/access", response_model=AccessResponse)
def get_access_matrix(
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> AccessResponse:
    check_graph_access(repository_id, db, current_user)
    record = _require_ready_insights(db, repository_id)
    return AccessResponse(**(record.access_matrix or {}))


@router.get("/overview", response_model=OverviewResponse)
def get_overview_card(
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> OverviewResponse:
    check_graph_access(repository_id, db, current_user)
    record = _require_ready_insights(db, repository_id)
    if not record.overview:
        return OverviewResponse(title=repository_id, one_liner="Repository overview.")
    return OverviewResponse(**record.overview)


@router.get("/tour", response_model=TourResponse)
def get_tour(
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> TourResponse:
    check_graph_access(repository_id, db, current_user)
    record = _require_ready_insights(db, repository_id)
    return TourResponse(**(record.tour or {"steps": []}))


@router.get("/simplification", response_model=SimplificationResponse)
def get_simplification(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> SimplificationResponse:
    check_graph_access(repository_id, db, current_user)
    record = _require_ready_insights(db, repository_id)
    client = _neo4j(request)
    arch = build_architecture_response(
        client,
        repository_id,
        level="files",
        include_hidden=False,
        db_detection=record.db_detection,
        summaries=record.summaries,
    )
    return SimplificationResponse(**build_simplification_response(arch))
