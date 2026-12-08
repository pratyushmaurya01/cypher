"""Stage 6: Deterministic request flow tracer."""

from __future__ import annotations

from typing import Any


def trace_route_flow(
    route: dict[str, Any],
    *,
    db_engine: str = "unknown",
    tables: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build ordered steps (client -> url -> view -> ... -> database) for a route."""
    steps: list[dict[str, Any]] = [
        {
            "index": 0,
            "kind": "client",
            "title": "Client",
            "description": f"Sends {route.get('method', 'GET')} request to {route.get('path', '/')}.",
        }
    ]

    idx = 1
    if route.get("url_file"):
        steps.append({
            "index": idx,
            "kind": "url",
            "title": route["url_file"],
            "file_path": route["url_file"],
            "start_line": route.get("url_line", 1),
            "end_line": route.get("url_line", 1),
            "description": f"Route {route.get('path', '/')} is matched and dispatched.",
        })
        idx += 1

    handler = route.get("handler", "handler")
    handler_file = route.get("handler_file")
    steps.append({
        "index": idx,
        "kind": "view",
        "title": f"{handler.split('.')[-1]}()",
        "file_path": handler_file,
        "start_line": route.get("start_line", 1),
        "end_line": route.get("end_line", 1),
        "description": "Handles the incoming HTTP request.",
    })
    idx += 1

    db_operations: list[dict[str, str]] = []
    if tables:
        for tbl in tables:
            written = any(w.get("file_path") == handler_file for w in tbl.get("written_by", []))
            read = any(r.get("file_path") == handler_file for r in tbl.get("read_by", []))
            if written:
                db_operations.append({"op": "INSERT", "table": tbl["name"]})
            if read:
                db_operations.append({"op": "SELECT", "table": tbl["name"]})

    if db_operations:
        first_tbl = db_operations[0]["table"]
        steps.append({
            "index": idx,
            "kind": "database",
            "title": db_engine.title() if db_engine != "unknown" else "Database",
            "description": f"table {first_tbl}",
        })

    return {
        "route": {
            "route_id": route["route_id"],
            "method": route.get("method", "GET"),
            "path": route.get("path", "/"),
        },
        "auth": route.get("auth", {"required": False, "mechanism": None, "confidence": "medium"}),
        "steps": steps,
        "request_shape": None,
        "response_shape": None,
        "db_operations": db_operations,
        "truncated": False,
    }
