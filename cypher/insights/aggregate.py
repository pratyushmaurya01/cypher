"""Architecture, expand, node-detail, and simplification aggregators."""

from __future__ import annotations

from pathlib import PurePosixPath
from typing import Any

from cypher.graph.neo4j_client import Neo4jClient
from cypher.insights.classify import classify_module, compute_group
from cypher.insights.scoring import INSIGHTS_IMPORTANCE_THRESHOLD, compute_raw_score, determine_hidden_reason, normalize_scores

DEFAULT_LAYERS = [
    {"id": "url", "label": "URLs", "order": 0},
    {"id": "view", "label": "Views", "order": 1},
    {"id": "service", "label": "Services", "order": 2},
    {"id": "model", "label": "Models", "order": 3},
    {"id": "database", "label": "Database", "order": 4},
]


def _query_modules(client: Neo4jClient, repository_id: str) -> list[dict[str, Any]]:
    cypher = """
    MATCH (m:Module {repository_id: $rid})
    RETURN m.id AS id, m.name AS name, m.file_path AS file_path,
           m.qualified_name AS qualified_name, m.lines AS lines
    """
    return client.execute_query(cypher, {"rid": repository_id}) or []


def _query_counts(client: Neo4jClient, repository_id: str) -> dict[str, int]:
    cypher = """
    MATCH (e:Entity {repository_id: $rid})
    WITH count(e) AS total_entities
    OPTIONAL MATCH (:Entity {repository_id: $rid})-[r]->(:Entity {repository_id: $rid})
    RETURN total_entities, count(r) AS total_relations
    """
    rows = client.execute_query(cypher, {"rid": repository_id}) or [{}]
    row = rows[0] if rows else {}
    return {
        "total_entities": row.get("total_entities", 0) or 0,
        "total_relations": row.get("total_relations", 0) or 0,
    }


def _query_routes(client: Neo4jClient, repository_id: str) -> list[dict[str, Any]]:
    cypher = """
    MATCH (src:Entity {repository_id: $rid})-[r:ROUTES_TO]->(fn:Function {repository_id: $rid})
    RETURN r.route AS path, r.http_methods AS methods, fn.file_path AS handler_file,
           fn.qualified_name AS handler, fn.start_line AS start_line, fn.end_line AS end_line,
           src.file_path AS url_file
    """
    return client.execute_query(cypher, {"rid": repository_id}) or []


def _query_file_calls(client: Neo4jClient, repository_id: str) -> list[dict[str, Any]]:
    cypher = """
    MATCH (a:Function {repository_id: $rid})-[c:CALLS]->(b:Function {repository_id: $rid})
    WHERE a.file_path IS NOT NULL AND b.file_path IS NOT NULL AND a.file_path <> b.file_path
    RETURN a.file_path AS src, b.file_path AS dst, count(c) AS weight
    """
    return client.execute_query(cypher, {"rid": repository_id}) or []


def build_architecture_response(
    client: Neo4jClient,
    repository_id: str,
    *,
    level: str = "files",
    include_hidden: bool = False,
    db_detection: dict[str, Any] | None = None,
    summaries: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Build ArchitectureResponse from Neo4j graph."""
    counts = _query_counts(client, repository_id)
    modules = _query_modules(client, repository_id)
    routes = _query_routes(client, repository_id)
    file_calls = _query_file_calls(client, repository_id)
    summaries = summaries or {}

    routed_files = {r["handler_file"] for r in routes if r.get("handler_file")}
    url_files = {r["url_file"] for r in routes if r.get("url_file")}

    hidden_counts = {
        "tests": 0,
        "migrations": 0,
        "init_files": 0,
        "trivial_functions": 0,
        "structural_edges": 0,
        "external_collapsed": 0,
    }

    raw_scores: dict[str, float] = {}
    classified: dict[str, dict[str, Any]] = {}
    for m in modules:
        fp = m.get("file_path") or m.get("name") or ""
        mid = m.get("id") or f"mod:{fp}"
        cls_info = classify_module(
            fp,
            has_routes=fp in routed_files,
            has_urlpatterns=fp in url_files,
        )
        classified[mid] = cls_info
        raw_scores[mid] = compute_raw_score(
            is_route_handler=fp in routed_files,
            is_orm_model=cls_info["layer"] == "model",
            lines=m.get("lines") or 10,
        )

    norm = normalize_scores(raw_scores)
    nodes: list[dict[str, Any]] = []
    file_to_node_id: dict[str, str] = {}
    row_counters: dict[str, int] = {}

    for m in modules:
        fp = m.get("file_path") or m.get("name") or ""
        mid = m.get("id") or f"mod:{fp}"
        cls_info = classified[mid]
        h_reason = determine_hidden_reason(
            file_path=fp,
            name=PurePosixPath(fp.replace("\\", "/")).name,
            kind="module",
            raw_score=raw_scores[mid],
            on_path_to_db=fp in routed_files or cls_info["layer"] == "model",
        )
        if h_reason == "test":
            hidden_counts["tests"] += 1
        elif h_reason == "migration":
            hidden_counts["migrations"] += 1
        elif h_reason == "init_file":
            hidden_counts["init_files"] += 1

        if h_reason is not None and not include_hidden:
            continue

        layer = cls_info["layer"]
        row_idx = row_counters.get(layer, 0)
        row_counters[layer] = row_idx + 1
        file_to_node_id[fp] = mid

        nodes.append({
            "id": mid,
            "kind": "file",
            "label": PurePosixPath(fp.replace("\\", "/")).name or fp,
            "path": fp,
            "layer": layer,
            "group": cls_info["group"],
            "row": row_idx,
            "importance": norm.get(mid, 0),
            "metrics": {"routes": sum(1 for r in routes if r.get("handler_file") == fp)},
            "badges": [layer.title()],
            "summary": summaries.get(fp),
            "expandable": True,
            "on_path_to_db": fp in routed_files or cls_info["layer"] == "model",
        })

    # Add Database node if detected
    db_eng = (db_detection or {}).get("engine", "unknown")
    if db_eng != "unknown":
        nodes.append({
            "id": "db:default",
            "kind": "database",
            "label": db_eng.title(),
            "path": None,
            "layer": "database",
            "group": "db",
            "row": 0,
            "importance": 100,
            "metrics": {},
            "badges": ["detected"],
            "summary": None,
            "expandable": False,
            "on_path_to_db": True,
        })

    edges: list[dict[str, Any]] = []
    edge_idx = 1
    for fc in file_calls:
        src_id = file_to_node_id.get(fc["src"])
        dst_id = file_to_node_id.get(fc["dst"])
        if src_id and dst_id:
            edges.append({
                "id": f"e{edge_idx}",
                "source": src_id,
                "target": dst_id,
                "type": "calls",
                "weight": fc.get("weight", 1),
            })
            edge_idx += 1

    return {
        "repository_id": repository_id,
        "level": level,
        "summary": {
            "total_entities": counts["total_entities"],
            "total_relations": counts["total_relations"],
            "visible_nodes": len(nodes),
            "visible_edges": len(edges),
            "hidden": hidden_counts,
        },
        "layers": DEFAULT_LAYERS,
        "nodes": nodes,
        "edges": edges,
    }


def build_expand_response(
    client: Neo4jClient,
    repository_id: str,
    node_id: str,
) -> dict[str, Any]:
    """Expand a file card into its visible functions."""
    cypher = """
    MATCH (m:Module {repository_id: $rid, id: $nid})-[:DEFINES]->(f:Function {repository_id: $rid})
    RETURN f.id AS id, f.name AS name, f.file_path AS path,
           f.start_line AS start_line, f.end_line AS end_line
    """
    rows = client.execute_query(cypher, {"rid": repository_id, "nid": node_id}) or []
    nodes: list[dict[str, Any]] = []
    hidden_count = 0
    for r in rows:
        lines = max(1, (r.get("end_line") or 1) - (r.get("start_line") or 1) + 1)
        if lines <= 5 and not (r.get("name") or "").startswith("test_"):
            hidden_count += 1
            continue
        nodes.append({
            "id": r["id"],
            "kind": "function",
            "label": r.get("name") or r["id"],
            "path": r.get("path"),
            "start_line": r.get("start_line"),
            "end_line": r.get("end_line"),
            "importance": min(100, lines * 3),
            "badges": [],
        })
    return {"parent_id": node_id, "nodes": nodes, "edges": [], "hidden_count": hidden_count}


def build_node_detail_response(
    client: Neo4jClient,
    repository_id: str,
    node_id: str,
    *,
    summaries: dict[str, str] | None = None,
) -> dict[str, Any] | None:
    """Build NodeDetailResponse for a given node_id."""
    cypher = """
    MATCH (n:Entity {repository_id: $rid, id: $nid})
    RETURN n.id AS id, n.name AS name, n.file_path AS file_path,
           n.start_line AS start_line, n.end_line AS end_line
    LIMIT 1
    """
    rows = client.execute_query(cypher, {"rid": repository_id, "nid": node_id}) or []
    if not rows:
        return None
    row = rows[0]
    fp = row.get("file_path") or ""
    cls_info = classify_module(fp)
    return {
        "id": row["id"],
        "kind": "file",
        "label": PurePosixPath(fp.replace("\\", "/")).name or row.get("name") or node_id,
        "path": fp,
        "layer": cls_info["layer"],
        "summary": (summaries or {}).get(fp),
        "generated_by": "llm" if (summaries or {}).get(fp) else "static",
        "generated_at": None,
        "stats": {},
        "connections": {"called_by": [], "calls": [], "uses_models": []},
        "routes": [],
        "source": {
            "file_path": fp,
            "start_line": row.get("start_line") or 1,
            "end_line": row.get("end_line") or 1,
        },
    }


def build_simplification_response(arch: dict[str, Any]) -> dict[str, Any]:
    """Build SimplificationResponse from ArchitectureResponse summary."""
    summary = arch["summary"]
    hidden = summary.get("hidden", {})
    return {
        "raw": {"nodes": summary["total_entities"], "edges": summary["total_relations"]},
        "visible": {"nodes": summary["visible_nodes"], "edges": summary["visible_edges"]},
        "entities": [
            {
                "rule": "tests",
                "verdict": "drop",
                "count": hidden.get("tests", 0),
                "title": "Test files",
                "description": "Excluded from default architecture map.",
            },
            {
                "rule": "migrations",
                "verdict": "drop",
                "count": hidden.get("migrations", 0),
                "title": "Migrations",
                "description": "Schema migration history hidden by default.",
            },
            {
                "rule": "init_files",
                "verdict": "drop",
                "count": hidden.get("init_files", 0),
                "title": "__init__.py files",
                "description": "Package marker files hidden by default.",
            },
        ],
        "relations": [
            {
                "rule": "structural_edges",
                "verdict": "collapse",
                "count": hidden.get("structural_edges", 0),
                "title": "DEFINES and DEFINES_METHOD",
                "description": "Shown as card nesting instead of edges.",
            }
        ],
        "score_formula": "3*route_handler + 3*orm_model + 2*callers_from_other_folders + 1*callees_to_other_folders + 0.5*log(lines)",
        "threshold": INSIGHTS_IMPORTANCE_THRESHOLD,
    }
