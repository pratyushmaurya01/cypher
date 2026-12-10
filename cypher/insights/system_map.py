"""Evidence for the architecture canvas, projected from the existing code graph."""

from __future__ import annotations

import ast
import hashlib
import json
import os
import re
from collections import Counter
from pathlib import Path, PurePosixPath

from cypher.graph.neo4j_client import Neo4jClient
from cypher.insights.classify import classify_module
from cypher.services.source_code_service import SourceCodeError, SourceCodeService

FRAMEWORKS = {"django_url_pattern": "Django", "fastapi_route": "FastAPI", "flask_route": "Flask"}
FRONTEND_PACKAGES = {"react": "React", "vite": "Vite", "next": "Next.js", "vue": "Vue", "svelte": "Svelte", "@angular/core": "Angular"}
OPERATIONS = {
    "all": "READ", "filter": "READ", "get": "READ", "first": "READ", "select_related": "READ",
    "exists": "READ", "count": "READ", "create": "CREATE", "create_user": "CREATE",
    "bulk_create": "CREATE", "update": "UPDATE", "bulk_update": "UPDATE",
    "delete": "DELETE", "get_or_create": "READ / CREATE", "update_or_create": "UPDATE / CREATE",
}
HTTP_METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD", "TRACE"}
CLIENT_CALL = re.compile(
    r"""(?<![\w$.])(?:(?P<fetch>fetch|authFetch)|axios\.(?P<method>get|post|put|patch|delete|head|options))"""
    r"""\s*\(\s*(?P<quote>['"`])(?P<path>/(?!/)[^'"`\r\n]*)(?P=quote)"""
    r"""|//[^\r\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`"""
)
PATH_PARAMETER = re.compile(r"<(?:\w+:)?(\w+)>|\{(\w+)(?::[^}]+)?\}")


def _source(root: Path | None, path: str) -> str:
    if root is None:
        return ""
    try:
        return SourceCodeService().get_file_content(root, path)["content"]
    except (SourceCodeError, OSError):
        return ""


def _python_source(root: Path | None, path: str) -> ast.Module | None:
    try:
        content = _source(root, path)
        return ast.parse(content) if content else None
    except (SyntaxError, ValueError, RecursionError):
        return None


def _frontend(root: Path | None) -> tuple[list[str], list[dict], list[dict]]:
    if root is None:
        return [], [], []
    technologies: set[str] = set()
    files: list[dict] = []
    calls: list[dict] = []
    scanned = 0
    for folder, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in {
            "node_modules", "dist", "build", "venv", "vendor", "coverage", "__pycache__",
        } and not (Path(folder) / d).is_symlink())
        for name in sorted(names):
            scanned += 1
            if scanned > 2500:
                return sorted(technologies), files, calls
            file = Path(folder) / name
            rel = file.relative_to(root).as_posix()
            if name == "package.json":
                try:
                    package = json.loads(_source(root, rel))
                    if isinstance(package, dict):
                        for section in ("dependencies", "devDependencies"):
                            deps = package.get(section)
                            if isinstance(deps, dict):
                                technologies.update(FRONTEND_PACKAGES[k] for k in deps.keys() & FRONTEND_PACKAGES.keys())
                except (ValueError, RecursionError):
                    pass
            if file.suffix not in {".js", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".html"}:
                continue
            if re.search(r"(?:^|/)(?:tests?|__tests__)/|\.(?:test|spec|min)\.", rel):
                continue
            if file.suffix in {".jsx", ".tsx", ".vue", ".svelte", ".html"} and len(files) < 150:
                files.append({"file_path": rel})
            if file.suffix == ".html" or len(calls) >= 300:
                continue
            content = _source(root, rel)
            has_auth_wrapper = bool(re.search(r"""import\s*\{[^}]*\bauthFetch\b[^}]*\}\s*from\s*['"][^'"]*config/api(?:\.js)?['"]""", content))
            for match in CLIENT_CALL.finditer(content):
                if match["path"] is None:
                    continue
                if match["fetch"] == "authFetch" and not has_auth_wrapper:
                    continue
                method = (match["method"] or "GET").upper()
                if match["fetch"]:
                    tail = content[match.end():]
                    option = re.match(r""",\s*\{[^}]{0,500}?\bmethod\s*:\s*['"]([A-Za-z]+)['"]""", tail, re.S)
                    if option:
                        method = option[1].upper()
                    elif not tail.lstrip().startswith(")"):
                        method = ""
                path = re.sub(r"\$\{[^{}]+\}", "{value}", match["path"]).split("?", 1)[0]
                if not re.fullmatch(r"/[\w./{}:@%~+-]*", path):
                    continue
                calls.append({"file_path": rel, "start_line": content.count("\n", 0, match.start()) + 1,
                              "method": method, "path": path})
                if len(calls) >= 300:
                    break
    return sorted(technologies), files, calls


def _normalized_path(path: str) -> str:
    return PATH_PARAMETER.sub("{}", path).rstrip("/") or "/"


def _matches_path(first: str, second: str) -> bool:
    first_parts = _normalized_path(first).split("/")
    second_parts = _normalized_path(second).split("/")
    return len(first_parts) == len(second_parts) and all(
        a == b or b == "{}" for a, b in zip(first_parts, second_parts)
    )


def _query_modules(client: Neo4jClient, repo_id: str) -> list[dict]:
    return client.execute_query("""
        MATCH (m:Module {repository_id: $rid})
        RETURN m.id AS id, m.file_path AS file_path
    """, {"rid": repo_id}) or []


def _query_file_calls(client: Neo4jClient, repo_id: str) -> list[dict]:
    return client.execute_query("""
        MATCH (a:Function {repository_id: $rid})-[:CALLS]->(b:Function {repository_id: $rid})
        WHERE a.file_path <> b.file_path
        RETURN DISTINCT a.file_path AS src, b.file_path AS dst
    """, {"rid": repo_id}) or []


def _route_rows(client, repo_id: str) -> list[dict]:
    return client.execute_query("""
        MATCH (src:Entity {repository_id: $rid})-[r:ROUTES_TO]->(handler:Entity {repository_id: $rid})
        WHERE NOT coalesce(handler.is_external, false)
        OPTIONAL MATCH chain=(root:Entity {repository_id: $rid})-[:INCLUDES*1..5]->(src)
        WHERE r.method = 'django_url_pattern'
          AND all(node IN nodes(chain) WHERE node.repository_id = $rid)
          AND all(edge IN relationships(chain) WHERE edge.method = 'django_include')
          AND NOT EXISTS {
              MATCH (:Entity {repository_id: $rid})-[:INCLUDES {method: 'django_include'}]->(root)
          }
        RETURN r.id AS id, r.route AS path, r.method AS resolver, r.http_methods AS methods,
               src.file_path AS url_file, r.line AS url_line, handler.id AS handler_id,
               handler.qualified_name AS handler, handler.file_path AS handler_file,
               handler.line AS start_line, handler.end_line AS end_line,
               collect(DISTINCT [edge IN relationships(chain) | edge.route]) AS prefixes
        ORDER BY path, id
    """, {"rid": repo_id}) or []


def _handler_node(tree: ast.Module | None, line: int | None):
    if tree is None:
        return None
    for node in ast.walk(tree):
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            continue
        first_line = min((d.lineno for d in node.decorator_list), default=node.lineno)
        if line is not None and first_line <= line <= node.lineno:
            return node
    return None


def _route_methods(row: dict) -> list[str | None]:
    if row.get("resolver") != "django_url_pattern":
        return sorted(set(row.get("methods") or []) & HTTP_METHODS) or [None]
    node = _handler_node(row.get("source_tree"), row.get("start_line"))
    methods: set[str] = set()
    if isinstance(node, ast.ClassDef):
        methods.update(x.name.upper() for x in node.body
                       if isinstance(x, (ast.FunctionDef, ast.AsyncFunctionDef)) and x.name.upper() in HTTP_METHODS)
    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
        for decorator in node.decorator_list:
            name = ast.unparse(decorator.func if isinstance(decorator, ast.Call) else decorator).split(".")[-1]
            if name in {"require_GET", "require_POST", "require_safe"}:
                return {"require_GET": ["GET"], "require_POST": ["POST"], "require_safe": ["GET", "HEAD"]}[name]
            if isinstance(decorator, ast.Call) and name in {"require_http_methods", "api_view"} and decorator.args:
                values = decorator.args[0]
                if isinstance(values, (ast.List, ast.Tuple)):
                    methods.update(x.value.upper() for x in values.elts
                                   if isinstance(x, ast.Constant) and isinstance(x.value, str)
                                   and x.value.upper() in HTTP_METHODS)
    return sorted(methods) or [None]


def build_system_map(client, repo_id: str, db_blob: dict, root: Path | None) -> dict:
    rows = [row for row in _route_rows(client, repo_id) if row.get("handler_file") and row.get("url_file")] if client else []
    technologies, frontend_files, calls = _frontend(root)
    endpoints = []
    trees: dict[str, ast.Module | None] = {}
    for row in rows:
        if row.get("path") is None:
            continue
        if row.get("resolver") == "django_url_pattern":
            path = row["handler_file"]
            if path not in trees:
                trees[path] = _python_source(root, path)
            row = {**row, "source_tree": trees[path]}
        methods = _route_methods(row)
        for prefixes in row.get("prefixes") or [[]]:
            if row.get("resolver") == "django_url_pattern":
                fragments = [part.strip("^$").strip("/") for part in [*prefixes, row["path"]] if part]
                path = "/" + "/".join(part for part in fragments if part)
                if path != "/" and (row["path"].endswith("/") or (not row["path"] and prefixes and prefixes[-1].endswith("/"))):
                    path += "/"
            else:
                path = row["path"] if row["path"].startswith("/") else "/" + row["path"]
            for method in methods:
                key = hashlib.sha256(f'{row["id"]}\0{path}\0{method}'.encode()).hexdigest()[:20]
                endpoints.append({
                    "id": key, "path": path, "method": method, "handler_id": row["handler_id"],
                    "framework": FRAMEWORKS.get(row.get("resolver")),
                    "handler": {"qualified_name": row["handler"], "file_path": row["handler_file"],
                                "start_line": row["start_line"], "end_line": row["end_line"]},
                    "route_source": {"file_path": row["url_file"], "start_line": row["url_line"]},
                    "callers": [],
                })

    unresolved = []
    for call in calls:
        matches = [ep for ep in endpoints if ep["method"] and ep["method"] == call["method"]
                   and _matches_path(call["path"], ep["path"])]
        if len(matches) == 1:
            matches[0]["callers"].append(call)
        else:
            unresolved.append({**call, "status": "Ambiguous" if matches else "Unresolved"})

    routed = {ep["handler"]["file_path"] for ep in endpoints}
    url_files = {ep["route_source"]["file_path"] for ep in endpoints}
    groups = {"backend": [], "logic": []}
    modules = _query_modules(client, repo_id) if client else []
    for mod in sorted(modules, key=lambda item: item.get("file_path") or ""):
        path = mod.get("file_path")
        if not path:
            continue
        parts = PurePosixPath(path.replace("\\", "/")).parts
        if "migrations" in parts or parts[-1] == "__init__.py":
            continue
        layer = classify_module(path, has_routes=path in routed, has_urlpatterns=path in url_files)["layer"]
        group = "backend" if layer in {"url", "view", "config"} else "logic"
        if layer not in {"test", "model"} and len(groups[group]) < 200:
            groups[group].append({"id": mod["id"], "file_path": path, "category": layer})

    tables = db_blob.get("tables") or []
    access_files = {
        ref["file_path"] for table in tables
        for ref in [*table.get("read_by", []), *table.get("written_by", [])]
    }
    backend_files = {module["file_path"] for module in groups["backend"]}
    logic_files = {module["file_path"] for module in groups["logic"]}
    db_files = access_files & (backend_files | logic_files)
    file_calls = _query_file_calls(client, repo_id) if backend_files and logic_files else []
    db_evidence = [item for item in db_blob.get("evidence", []) if item["kind"] != "dependency"]
    return {
        "frameworks": sorted({FRAMEWORKS[r["resolver"]] for r in rows if r.get("resolver") in FRAMEWORKS}),
        "frontend": {"technologies": technologies, "files": frontend_files, "unresolved_calls": unresolved},
        "modules": groups,
        "endpoints": sorted(endpoints, key=lambda ep: (ep["path"], ep["method"] or "", ep["id"])),
        "tables": tables,
        "relations": db_blob.get("relations") or [],
        "links": {
            "logic": any(link["src"] in backend_files and link["dst"] in logic_files for link in file_calls),
            "operations_from_backend": bool(db_files & backend_files),
            "operations_from_logic": bool(db_files & logic_files),
        },
        "database": {"engine": db_blob.get("engine", "unknown"), "evidence": db_evidence}
        if db_evidence else None,
    }


def _model_manager_receiver(call: ast.Call) -> ast.AST:
    receiver = call.func.value
    while isinstance(receiver, ast.Call) and isinstance(receiver.func, ast.Attribute):
        receiver = receiver.func.value
    return receiver


def _manager_model(node: ast.AST) -> str | None:
    if isinstance(node, ast.Attribute) and node.attr == "objects":
        return ast.unparse(node.value).split(".")[-1]
    return None


def _operations(node, tables: list[dict], ref: dict) -> list[dict]:
    if node is None:
        return []
    model_tables = [(table["model_class"].split(".")[-1], table["name"]) for table in tables]
    model_counts = Counter(model for model, _ in model_tables)
    tables_by_model = {model: name for model, name in model_tables if model_counts[model] == 1}
    operations = []
    body = [child for statement in node.body for child in ast.walk(statement)]
    assignments: dict[str, list[tuple[int, str | None]]] = {}
    for assignment in body:
        if not isinstance(assignment, (ast.Assign, ast.AnnAssign)):
            continue
        targets = assignment.targets if isinstance(assignment, ast.Assign) else [assignment.target]
        value = assignment.value
        model = None
        if isinstance(value, ast.Call):
            if isinstance(value.func, ast.Name):
                model = value.func.id
            if isinstance(value.func, ast.Attribute) and value.func.attr in {"get", "first", "create", "create_user"}:
                model = _manager_model(_model_manager_receiver(value))
        for target in targets:
            if isinstance(target, ast.Name):
                assignments.setdefault(target.id, []).append((assignment.lineno, model))

    for call in body:
        if not isinstance(call, ast.Call) or not isinstance(call.func, ast.Attribute):
            continue
        method = call.func.attr
        receiver = _model_manager_receiver(call)
        model_name = _manager_model(receiver) if method in OPERATIONS else None
        operation = OPERATIONS.get(method)
        expression = f"{model_name}.objects … {method}()" if model_name else ""
        if model_name is None and method in {"save", "delete"} and isinstance(receiver, ast.Name):
            candidates = assignments.get(receiver.id) or []
            if len(candidates) == 1 and candidates[0][0] < call.lineno:
                model_name = candidates[0][1]
                operation = "WRITE" if method == "save" else "DELETE"
                expression = f"{receiver.id}.{method}()"
        if model_name not in tables_by_model or not operation:
            continue
        fields = [kw.arg for kw in call.keywords if kw.arg]
        for kw in call.keywords:
            if kw.arg == "update_fields" and isinstance(kw.value, (ast.List, ast.Tuple)):
                fields.extend(item.value for item in kw.value.elts if isinstance(item, ast.Constant)
                              and isinstance(item.value, str) and item.value.isidentifier())
        operations.append({
            "operation": operation, "model": model_name, "table": tables_by_model[model_name],
            "expression": expression, "fields": fields,
            "source": {**ref, "start_line": call.lineno, "end_line": call.end_lineno},
        })
    return sorted(operations, key=lambda op: op["source"]["start_line"])


def _type_label(node: ast.AST | None) -> str | None:
    if node is None:
        return None
    allowed = (ast.Name, ast.Attribute, ast.Subscript, ast.Tuple, ast.List, ast.BinOp, ast.BitOr, ast.Load, ast.Constant)
    if any(not isinstance(child, allowed) or
           (isinstance(child, ast.Constant) and child.value is not None and
            (not isinstance(child.value, str) or not re.fullmatch(r"[a-zA-Z_]\w*(?:\.\w+)*", child.value)))
           for child in ast.walk(node)):
        return None
    label = ast.unparse(node)
    return label if len(label) <= 120 else None


def _fastapi_shapes(handler, tree: ast.Module | None, endpoint: dict, parameters: list[str]) -> tuple[list[dict], list[dict], int | None]:
    if endpoint["framework"] != "FastAPI" or not isinstance(handler, (ast.FunctionDef, ast.AsyncFunctionDef)):
        return [], [], None
    schemas = {}
    for node in (tree.body if tree else []):
        if isinstance(node, ast.ClassDef) and any(
            isinstance(base, (ast.Name, ast.Attribute)) and ast.unparse(base).endswith("BaseModel")
            for base in node.bases
        ):
            schemas[node.name] = [
                {"name": field.target.id, "type": label}
                for field in node.body if isinstance(field, ast.AnnAssign) and isinstance(field.target, ast.Name)
                and (label := _type_label(field.annotation))
            ]
    args = handler.args
    positional = [*args.posonlyargs, *args.args]
    defaults = [None] * (len(positional) - len(args.defaults)) + list(args.defaults)
    request_fields = []
    for arg, default in zip([*positional, *args.kwonlyargs], [*defaults, *args.kw_defaults]):
        label = _type_label(arg.annotation)
        if not label:
            continue
        location = "Parameter"
        if arg.arg in parameters:
            location = "Path"
        elif isinstance(default, ast.Call):
            marker = ast.unparse(default.func).split(".")[-1]
            if marker in {"Depends", "Security"}:
                continue
            if marker in {"Query", "Body", "Header", "Cookie", "Form", "File"}:
                location = marker
        elif label in schemas:
            location = "Body"
        elif label in {"str", "int", "float", "bool"}:
            location = "Query"
        if location == "Body" and label in schemas:
            request_fields.extend({**field, "name": f'{arg.arg}.{field["name"]}', "location": location}
                                  for field in schemas[label])
        else:
            request_fields.append({"name": arg.arg, "type": label, "location": location})

    response_type = _type_label(handler.returns)
    status = None
    for decorator in handler.decorator_list:
        if not isinstance(decorator, ast.Call) or not isinstance(decorator.func, ast.Attribute):
            continue
        if decorator.func.attr.upper() not in {endpoint["method"], "API_ROUTE"}:
            continue
        if decorator.args and isinstance(decorator.args[0], ast.Constant):
            path = decorator.args[0].value
            if isinstance(path, str) and not endpoint["path"].rstrip("/").endswith(path.rstrip("/")):
                continue
        for kw in decorator.keywords:
            if kw.arg == "response_model":
                response_type = _type_label(kw.value)
            elif kw.arg == "status_code" and isinstance(kw.value, ast.Constant):
                if isinstance(kw.value.value, int) and 100 <= kw.value.value <= 599:
                    status = kw.value.value
    response_fields = schemas.get(response_type) or ([{"name": "Declared type", "type": response_type}] if response_type else [])
    return request_fields, response_fields, status


def _django_shapes(handler, endpoint: dict) -> tuple[list[dict], list[dict], int | None]:
    if endpoint["framework"] != "Django" or not isinstance(handler, (ast.FunctionDef, ast.AsyncFunctionDef)):
        return [], [], None
    args = [*handler.args.posonlyargs, *handler.args.args]
    if not args:
        return [], [], None
    request_arg = args[0].arg
    param_locations = {"GET": "Query", "POST": "Form", "headers": "Header", "COOKIES": "Cookie"}
    response_types = {"str": "string", "int": "integer", "float": "number", "bool": "boolean", "NoneType": "null"}
    request_fields = {}
    response_fields: dict[str, set[str]] = {}
    statuses = set()
    for node in ast.walk(handler):
        target = key = None
        if isinstance(node, ast.Subscript):
            target, key = node.value, node.slice
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            if node.func.attr in {"get", "getlist"} and node.args:
                target, key = node.func.value, node.args[0]
        if isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name) and target.value.id == request_arg:
            location = param_locations.get(target.attr)
            if location and isinstance(key, ast.Constant) and isinstance(key.value, str):
                if re.fullmatch(r"[\w-]+", key.value) and (endpoint["method"] != "GET" or location != "Form"):
                    request_fields[(location, key.value)] = {"name": key.value, "type": "Unresolved", "location": location}

        if not isinstance(node, ast.Return) or not isinstance(node.value, ast.Call):
            continue
        call = node.value
        if ast.unparse(call.func).split(".")[-1] != "JsonResponse":
            continue
        for kw in call.keywords:
            if kw.arg == "status" and isinstance(kw.value, ast.Constant):
                if isinstance(kw.value.value, int) and 100 <= kw.value.value <= 599:
                    statuses.add(kw.value.value)
        data = call.args[0] if call.args else next((kw.value for kw in call.keywords if kw.arg == "data"), None)
        if not isinstance(data, ast.Dict):
            continue
        for key, value in zip(data.keys, data.values):
            if isinstance(key, ast.Constant) and isinstance(key.value, str) and re.fullmatch(r"[\w-]+", key.value):
                label = response_types.get(type(value.value).__name__) if isinstance(value, ast.Constant) else None
                response_fields.setdefault(key.value, set()).add(label or "Unresolved")
    return list(request_fields.values()), [
        {"name": name, "type": " / ".join(sorted(types))} for name, types in response_fields.items()
    ], next(iter(statuses)) if len(statuses) == 1 else None


def build_system_map_detail(client, repo_id: str, overview: dict, endpoint: dict, root: Path | None) -> dict:
    found = client.execute_query("""
        MATCH (handler:Entity {repository_id: $rid, id: $handler})
        MATCH chain=(handler)-[:DEFINES_METHOD|CALLS*1..4]->(fn:Function {repository_id: $rid})
        WHERE all(node IN nodes(chain) WHERE node.repository_id = $rid AND NOT coalesce(node.is_external, false))
        RETURN fn.qualified_name AS qualified_name, fn.file_path AS file_path,
               fn.line AS start_line, fn.end_line AS end_line, min(length(chain)) AS depth
        ORDER BY depth, file_path, start_line LIMIT 81
    """, {"rid": repo_id, "handler": endpoint["handler_id"]}) or [] if client else []
    refs = [endpoint["handler"], *[ref for ref in found[:80] if ref.get("file_path")]]
    trees: dict[str, ast.Module | None] = {}
    operations = []
    for ref in refs:
        path = ref["file_path"]
        if path not in trees:
            trees[path] = _python_source(root, path)
        node = _handler_node(trees[path], ref.get("start_line"))
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            operations.extend(_operations(node, overview["tables"], ref))

    tree = trees.get(refs[0]["file_path"])
    handler = _handler_node(tree, refs[0].get("start_line"))
    parameters = [a or b for a, b in PATH_PARAMETER.findall(endpoint["path"])]
    if endpoint["framework"] == "Django":
        request_fields, response_fields, response_status = _django_shapes(handler, endpoint)
    else:
        request_fields, response_fields, response_status = _fastapi_shapes(handler, tree, endpoint, parameters)
    return {
        "functions": refs[1:], "operations": operations,
        "path_parameters": parameters,
        "request_fields": request_fields, "response_fields": response_fields,
        "response_status": response_status,
        "truncated": len(found) > 80,
    }
