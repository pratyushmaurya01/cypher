"""Graph retrieval endpoints — query the Code Knowledge Graph stored in Neo4j.

All endpoints require a ``repository_id`` query parameter to scope results
to a single repository. Ownership is checked against the database registry:
only the owner of a repository can access its graph data.

GET /api/v1/graph/overview
GET /api/v1/graph/routes
GET /api/v1/graph/function/{qualified_name}/dependencies
GET /api/v1/graph/function/{qualified_name}/callers
GET /api/v1/graph/module/{module_name}/dependencies
GET /api/v1/graph/class/{class_name}/hierarchy
GET /api/v1/graph/dead-code
"""

from __future__ import annotations

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from cypher.api.deps import check_graph_access, get_current_user_optional
from cypher.db.models import User
from cypher.db.session import get_db
from cypher.graph import queries
from cypher.schemas.graph import (
    CircularDependencies,
    ClassHierarchy,
    DeadCodeCandidate,
    EntityDetail,
    EntityItem,
    FileDependencies,
    FunctionCaller,
    FunctionDependency,
    GraphEdge,
    GraphNode,
    GraphVisualization,
    ModuleDependencies,
    RepositoryOverview,
    RouteItem,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/graph", tags=["Graph"])

# Type alias for the common repository_id query parameter
RepoId = Annotated[
    str,
    Query(description="Stable repository ID returned by the analysis endpoint."),
]


def _neo4j(request: Request):
    """Return the shared Neo4j client, or raise 503 if unavailable."""
    client = getattr(request.app.state, "neo4j_client", None)
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Neo4j is not connected.",
        )
    return client


# ---------------------------------------------------------------------------
# Repository overview
# ---------------------------------------------------------------------------

@router.get(
    "/overview",
    response_model=RepositoryOverview,
    summary="High-level statistics for a repository graph",
)
def get_overview(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> RepositoryOverview:
    """Return counts of modules, classes, functions, calls, and routes for a repository."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        row = queries.get_repository_overview(client, repository_id=repository_id)
    except Exception as exc:
        logger.error("Overview query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return RepositoryOverview(
        repository_id=repository_id,
        total_modules=row.get("total_modules", 0) or 0,
        total_classes=row.get("total_classes", 0) or 0,
        total_functions=row.get("total_functions", 0) or 0,
        total_external_dependencies=row.get("total_externals", 0) or 0,
        total_calls=row.get("total_calls", 0) or 0,
        total_routes=row.get("total_routes", 0) or 0,
        total_imports=row.get("total_imports", 0) or 0,
        total_inheritance=row.get("total_inheritance", 0) or 0,
        total_instantiations=row.get("total_instantiations", 0) or 0,
        total_nodes=row.get("total_nodes", 0) or 0,
        total_relationships=row.get("total_relationships", 0) or 0,
        total_files=row.get("total_files", 0) or 0,
    )


# ---------------------------------------------------------------------------
# API Routes
# ---------------------------------------------------------------------------

@router.get(
    "/routes",
    response_model=list[RouteItem],
    summary="List all HTTP routes and their handler functions",
)
def get_routes(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> list[RouteItem]:
    """Return every ROUTES_TO relationship — URL patterns mapped to handler functions."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        rows = queries.find_all_routes(client, repository_id=repository_id)
    except Exception as exc:
        logger.error("Routes query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return [
        RouteItem(
            source=row.get("source", ""),
            route=row.get("route"),
            http_methods=row.get("http_methods") or [],
            url_name=row.get("url_name"),
            handler=row.get("handler", ""),
            file=row.get("file"),
        )
        for row in rows
    ]


# ---------------------------------------------------------------------------
# Function dependency and caller queries
# ---------------------------------------------------------------------------

@router.get(
    "/function/{qualified_name}/dependencies",
    response_model=list[FunctionDependency],
    summary="What does this function call or instantiate?",
)
def get_function_dependencies(
    request: Request,
    qualified_name: str,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> list[FunctionDependency]:
    """Return all functions and classes called (directly or transitively, up to 3 hops)
    by the given function.
    """
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        rows = queries.find_function_dependencies(
            client, qualified_name=qualified_name, repository_id=repository_id
        )
    except Exception as exc:
        logger.error("Dependencies query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return [
        FunctionDependency(
            target=row.get("target", ""),
            kind=row.get("kind"),
            file=row.get("file"),
            depth=row.get("depth", 1),
        )
        for row in rows
    ]


@router.get(
    "/function/{qualified_name}/callers",
    response_model=list[FunctionCaller],
    summary="Who calls this function?",
)
def get_function_callers(
    request: Request,
    qualified_name: str,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> list[FunctionCaller]:
    """Return all functions that call the given function (up to 3 hops)."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        rows = queries.find_function_callers(
            client, qualified_name=qualified_name, repository_id=repository_id
        )
    except Exception as exc:
        logger.error("Callers query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return [
        FunctionCaller(
            caller=row.get("caller", ""),
            file=row.get("file"),
            depth=row.get("depth", 1),
        )
        for row in rows
    ]


# ---------------------------------------------------------------------------
# Module dependency query
# ---------------------------------------------------------------------------

@router.get(
    "/module/{module_name}/dependencies",
    response_model=ModuleDependencies,
    summary="What does this module import, and what imports it?",
)
def get_module_dependencies(
    request: Request,
    module_name: str,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> ModuleDependencies:
    """Return both outgoing imports (what this module imports) and incoming imports
    (which modules depend on this one).
    """
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        result = queries.find_module_dependencies(
            client, module_name=module_name, repository_id=repository_id
        )
    except Exception as exc:
        logger.error("Module dependencies query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return ModuleDependencies(
        module_name=module_name,
        imports=result.get("imports", []),
        imported_by=result.get("imported_by", []),
    )


# ---------------------------------------------------------------------------
# Class hierarchy query
# ---------------------------------------------------------------------------

@router.get(
    "/class/{class_name}/hierarchy",
    response_model=ClassHierarchy,
    summary="Superclasses and subclasses of a class",
)
def get_class_hierarchy(
    request: Request,
    class_name: str,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> ClassHierarchy:
    """Return the inheritance chain for a class — both ancestors and descendants."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        rows = queries.find_class_hierarchy(
            client, class_name=class_name, repository_id=repository_id
        )
    except Exception as exc:
        logger.error("Class hierarchy query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    if not rows:
        return ClassHierarchy(class_name=class_name)

    row = rows[0]
    return ClassHierarchy(
        class_name=class_name,
        superclasses=[s for s in (row.get("superclasses") or []) if s],
        subclasses=[s for s in (row.get("subclasses") or []) if s],
    )


# ---------------------------------------------------------------------------
# Dead-code candidates
# ---------------------------------------------------------------------------

@router.get(
    "/visualization",
    response_model=GraphVisualization,
    summary="Bounded node/relationship projection for the graph explorer",
)
def get_graph_visualization(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    node_limit: Annotated[int, Query(ge=10, le=3000, description="Maximum nodes to return")] = 1200,
    edge_limit: Annotated[int, Query(ge=10, le=8000, description="Maximum edges to return")] = 4000,
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> GraphVisualization:
    """Return a bounded projection of the repository knowledge graph.

    This endpoint is read-only and scoped to the requested repository. It is
    intended for visualisation, not for exports of arbitrarily large graphs.
    """
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        data = queries.get_graph_visualization(
            client,
            repository_id=repository_id,
            node_limit=node_limit,
            edge_limit=edge_limit,
        )
    except Exception as exc:
        logger.error("Graph visualisation query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    nodes = [GraphNode.model_validate(row) for row in data.get("nodes", [])]
    edges = [GraphEdge.model_validate(row) for row in data.get("edges", [])]
    node_ids = {node.id for node in nodes}
    # Ensure edges never reference nodes outside the bounded node projection.
    filtered_edges = [
        edge for edge in edges if edge.source in node_ids and edge.target in node_ids
    ]

    return GraphVisualization(
        repository_id=repository_id,
        nodes=nodes,
        edges=filtered_edges,
        truncated=len(nodes) >= node_limit or len(edges) >= edge_limit,
        node_limit=node_limit,
        edge_limit=edge_limit,
    )


@router.get(
    "/circular-dependencies",
    response_model=CircularDependencies,
    summary="Detect import cycles between internal modules",
)
def get_circular_dependencies(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> CircularDependencies:
    """Return import cycles detected from internal module IMPORTS edges."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        cycles, truncated = queries.find_module_import_cycles(
            client, repository_id=repository_id
        )
    except Exception as exc:
        logger.error("Circular dependency query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return CircularDependencies(
        repository_id=repository_id,
        cycles=cycles,
        truncated=truncated,
    )


@router.get(
    "/dead-code",
    response_model=list[DeadCodeCandidate],
    summary="Functions that appear to never be called",
)
def get_dead_code(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> list[DeadCodeCandidate]:
    """Return functions with no incoming CALLS or ROUTES_TO edges."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        rows = queries.find_uncalled_functions(client, repository_id=repository_id)
    except Exception as exc:
        logger.error("Dead code query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return [
        DeadCodeCandidate(
            unused_function=row.get("unused_function", ""),
            file=row.get("file"),
            line=row.get("line"),
        )
        for row in rows
    ]


@router.get(
    "/entities",
    response_model=list[EntityItem],
    summary="List graph entities with filtering and pagination",
)
def list_entities(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    kind: Annotated[str | None, Query(description="Filter by entity label (e.g. Function, Class, Module)")] = None,
    file_path: Annotated[str | None, Query(description="Filter by relative file path")] = None,
    skip: Annotated[int, Query(ge=0, description="Offset for pagination")] = 0,
    limit: Annotated[int, Query(ge=1, le=1000, description="Page size limit (max 1000)")] = 100,
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> list[EntityItem]:
    """Return a paginated list of entity nodes in the repository graph."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        rows = queries.find_entities(
            client,
            repository_id=repository_id,
            kind=kind,
            file_path=file_path,
            skip=skip,
            limit=limit,
        )
    except Exception as exc:
        logger.error("List entities query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return [EntityItem.model_validate(r) for r in rows]


@router.get(
    "/entity/{entity_id}",
    response_model=EntityDetail,
    summary="Get entity detail along with incoming and outgoing relationships",
)
def get_entity_detail_endpoint(
    request: Request,
    repository_id: RepoId,
    entity_id: str,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> EntityDetail:
    """Retrieve full details of an entity node and its connected relationships."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        detail = queries.get_entity_detail(client, repository_id=repository_id, entity_id=entity_id)
    except Exception as exc:
        logger.error("Get entity detail query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    if detail is None:
        raise HTTPException(status_code=404, detail=f"Entity '{entity_id}' not found in repository.")

    return EntityDetail(
        entity=EntityItem.model_validate(detail["entity"]),
        incoming_relationships=detail["incoming_relationships"],
        outgoing_relationships=detail["outgoing_relationships"],
    )


@router.get(
    "/file/dependencies",
    response_model=FileDependencies,
    summary="Explore file-level import relationships",
)
def get_file_dependencies_endpoint(
    request: Request,
    repository_id: RepoId,
    file_path: Annotated[str, Query(description="Relative file path within repository")],
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> FileDependencies:
    """Explore file-to-file import relationships."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)
    try:
        deps = queries.find_file_dependencies(client, repository_id=repository_id, file_path=file_path)
    except Exception as exc:
        logger.error("File dependencies query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph query failed.")

    return FileDependencies.model_validate(deps)


def _classify_module_layer(path: str) -> str:
    p = (path or "").lower().replace("\\", "/")
    name = p.rsplit("/", 1)[-1]
    if "urls.py" in name or "router" in name or "routes" in name:
        return "url"
    if "views.py" in name or "/views/" in p or "controller" in name or "api.py" in name:
        return "view"
    if "models.py" in name or "/models/" in p or "schema" in name or "entities" in p:
        return "model"
    return "service"


def _is_hidden_module(path: str) -> bool:
    p = (path or "").lower().replace("\\", "/")
    name = p.rsplit("/", 1)[-1]
    return (
        "/migrations/" in p
        or p.startswith("migrations/")
        or "/tests/" in p
        or name.startswith("test_")
        or name == "__init__.py"
        or name == "admin.py"
        or name == "apps.py"
        or name == "manage.py"
    )


@router.get(
    "/insights",
    summary="Layered Repo Map, Request Flow, and Data Model insights from Neo4j",
)
def get_graph_insights(
    request: Request,
    repository_id: RepoId,
    db: Annotated[Session, Depends(get_db)],
    include_hidden: Annotated[bool, Query()] = False,
    current_user: Annotated[User | None, Depends(get_current_user_optional)] = None,
) -> dict:
    """Aggregate raw Neo4j nodes/edges into a clean 5-layer Repo Map, Routes, and Data Models."""
    check_graph_access(repository_id, db, current_user)
    client = _neo4j(request)

    try:
        viz = queries.get_graph_visualization(client, repository_id=repository_id)
        raw_routes = queries.find_all_routes(client, repository_id=repository_id)
    except Exception as exc:
        logger.error("Insights query failed: %s", exc)
        raise HTTPException(status_code=500, detail="Graph insights query failed.")

    raw_nodes = viz.get("nodes", [])
    raw_edges = viz.get("edges", [])

    # Map entity id -> file_path & kind
    id_to_file: dict[str, str] = {}
    file_stats: dict[str, dict] = {}
    models_list: list[dict] = []

    for n in raw_nodes:
        nid = n.get("id", "")
        kind = n.get("kind", "")
        fp = (n.get("file_path") or "").replace("\\", "/")
        if fp:
            id_to_file[nid] = fp
            if fp not in file_stats:
                file_stats[fp] = {"functions": 0, "classes": 0, "routes": 0}
            if kind == "Function":
                file_stats[fp]["functions"] += 1
            elif kind == "Class":
                file_stats[fp]["classes"] += 1
                if "models" in fp.lower() or "schema" in fp.lower():
                    models_list.append(
                        {
                            "id": nid,
                            "name": n.get("label") or n.get("qualified_name", ""),
                            "file_path": fp,
                            "start_line": n.get("start_line", 1),
                        }
                    )

    routes_out: list[dict] = []
    for r in raw_routes:
        fp = (r.get("file_path") or "").replace("\\", "/")
        if fp and fp in file_stats:
            file_stats[fp]["routes"] += 1
        routes_out.append(
            {
                "method": r.get("method", "GET"),
                "path": r.get("path", "/"),
                "handler": r.get("handler", ""),
                "file_path": fp,
                "start_line": r.get("start_line", 1),
            }
        )

    # Build visible module cards grouped by (layer, group)
    visible_files = [
        fp for fp in sorted(file_stats.keys()) if include_hidden or not _is_hidden_module(fp)
    ]

    # Assign row index per (layer, group)
    slot_counts: dict[tuple[str, str], int] = {}
    cards: list[dict] = []
    visible_set = set(visible_files)

    for fp in visible_files:
        layer = _classify_module_layer(fp)
        group = fp.split("/", 1)[0] if "/" in fp else "root"
        key = (layer, group)
        row = slot_counts.get(key, 0)
        slot_counts[key] = row + 1
        st = file_stats[fp]
        cards.append(
            {
                "id": f"mod:{fp}",
                "label": fp.rsplit("/", 1)[-1],
                "path": fp,
                "layer": layer,
                "group": group,
                "row": row,
                "metrics": st,
            }
        )

    # Add synthetic Database card if any model files exist
    has_models = any(c["layer"] == "model" for c in cards)
    if has_models:
        cards.append(
            {
                "id": "db:default",
                "label": "Database",
                "path": "SQLite / PostgreSQL",
                "layer": "database",
                "group": "db",
                "row": 0,
                "metrics": {"tables": len(models_list) or sum(1 for c in cards if c["layer"] == "model")},
            }
        )

    # Merge raw edges into module-to-module weighted edges
    edge_weights: dict[tuple[str, str, str], int] = {}
    for e in raw_edges:
        src_fp = id_to_file.get(e.get("source", ""))
        tgt_fp = id_to_file.get(e.get("target", ""))
        if not src_fp or not tgt_fp or src_fp == tgt_fp:
            continue
        if src_fp not in visible_set or tgt_fp not in visible_set:
            continue
        etype = (e.get("type") or "calls").lower()
        k = (f"mod:{src_fp}", f"mod:{tgt_fp}", etype)
        edge_weights[k] = edge_weights.get(k, 0) + 1

    if has_models:
        for c in cards:
            if c["layer"] == "model":
                edge_weights[(c["id"], "db:default", "stored_in")] = 1

    merged_edges = [
        {
            "id": f"e_{idx}",
            "source": src,
            "target": tgt,
            "type": etype,
            "weight": weight,
        }
        for idx, ((src, tgt, etype), weight) in enumerate(edge_weights.items())
    ]

    return {
        "repository_id": repository_id,
        "summary": {
            "total_entities": len(raw_nodes),
            "total_relations": len(raw_edges),
            "visible_nodes": len(cards),
            "visible_edges": len(merged_edges),
        },
        "layers": [
            {"id": "url", "label": "URLs", "order": 0},
            {"id": "view", "label": "Views", "order": 1},
            {"id": "service", "label": "Services", "order": 2},
            {"id": "model", "label": "Models", "order": 3},
            {"id": "database", "label": "Database", "order": 4},
        ],
        "nodes": cards,
        "edges": merged_edges,
        "routes": routes_out,
        "models": models_list,
    }
