"""Stage 5: Deterministic access control and role matrix detection."""

from __future__ import annotations

import ast
from pathlib import Path
from typing import Any

AUTH_DECORATORS = {
    "login_required",
    "permission_required",
    "user_passes_test",
    "staff_member_required",
    "superuser_required",
    "roles_required",
    "roles_accepted",
    "jwt_required",
}


def detect_access_matrix(
    repo_root: Path,
    routes: list[dict[str, Any]],
) -> dict[str, Any]:
    """Build roles, mechanisms, summary, and grouped route access matrix."""
    roles: list[dict[str, Any]] = [
        {"id": "anonymous", "label": "Anonymous", "source": "implicit", "evidence": None}
    ]
    role_ids = {"anonymous"}
    mechanisms_count: dict[str, int] = {}

    # 1. Discover role vocabulary from models/enums
    for py_file in sorted(repo_root.rglob("*.py")):
        rel = py_file.relative_to(repo_root).as_posix()
        try:
            tree = ast.parse(py_file.read_text(encoding="utf-8", errors="ignore"), filename=rel)
        except SyntaxError:
            continue

        for node in ast.walk(tree):
            if isinstance(node, ast.Assign):
                for t in node.targets:
                    if isinstance(t, ast.Name) and "role" in t.id.lower() and isinstance(node.value, (ast.List, ast.Tuple)):
                        for elt in node.value.elts:
                            if isinstance(elt, (ast.Tuple, ast.List)) and elt.elts and isinstance(elt.elts[0], ast.Constant):
                                r_val = str(elt.elts[0].value).lower()
                                if r_val and r_val not in role_ids:
                                    role_ids.add(r_val)
                                    roles.append({
                                        "id": r_val,
                                        "label": r_val.replace("_", " ").title(),
                                        "source": f"{rel}:{t.id}",
                                        "evidence": {"kind": "choices", "detail": r_val, "file_path": rel, "line": node.lineno},
                                    })

    # 2. Index handler decorators and body checks
    handler_info: dict[str, dict[str, Any]] = {}
    for py_file in sorted(repo_root.rglob("*.py")):
        rel = py_file.relative_to(repo_root).as_posix()
        mod_qname = rel.replace("/", ".").removesuffix(".py")
        try:
            tree = ast.parse(py_file.read_text(encoding="utf-8", errors="ignore"), filename=rel)
        except SyntaxError:
            continue

        for node in ast.walk(tree):
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            qname = f"{mod_qname}.{node.name}"
            decs: list[dict[str, Any]] = []
            for d in node.decorator_list:
                d_name = None
                if isinstance(d, ast.Name):
                    d_name = d.id
                elif isinstance(d, ast.Call) and isinstance(d.func, ast.Name):
                    d_name = d.func.id
                elif isinstance(d, ast.Attribute):
                    d_name = d.attr
                if d_name in AUTH_DECORATORS:
                    decs.append({"kind": "decorator", "detail": f"@{d_name}", "file_path": rel, "line": d.lineno})
                    mechanisms_count[d_name] = mechanisms_count.get(d_name, 0) + 1
            handler_info[qname] = {"decorators": decs}

    # 3. Build groups
    groups_map: dict[str, list[dict[str, Any]]] = {}
    decided = 0
    unknown = 0
    for rt in routes:
        app = rt.get("app") or "app"
        handler = rt.get("handler", "")
        info = handler_info.get(handler, {"decorators": []})
        ev = info["decorators"]

        allowed: dict[str, str] = {}
        if ev:
            decided += 1
            conf = "high"
            for r in roles:
                allowed[r["id"]] = "no" if r["id"] == "anonymous" else "yes"
        else:
            unknown += 1
            conf = "medium"
            for r in roles:
                allowed[r["id"]] = "yes" if r["id"] == "anonymous" else "unknown"
            ev = [{"kind": "none", "detail": "no access control found"}]

        groups_map.setdefault(app, []).append({
            "route_id": rt["route_id"],
            "method": rt.get("method", "GET"),
            "path": rt.get("path", "/"),
            "allowed": allowed,
            "confidence": conf,
            "evidence": ev,
        })

    return {
        "roles": roles,
        "mechanisms": [{"name": k, "count": v} for k, v in sorted(mechanisms_count.items())],
        "summary": {
            "roles": len(roles),
            "endpoints": len(routes),
            "decided": decided,
            "unknown": unknown,
        },
        "groups": [{"name": k, "routes": v} for k, v in sorted(groups_map.items())],
    }
