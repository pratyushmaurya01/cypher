"""Build repository-specific components and navigable static flows."""

from __future__ import annotations

import ast
import hashlib
import json
import os
import re
from collections import defaultdict, deque
from pathlib import Path, PurePosixPath
from posixpath import normpath

from cypher.insights.http_routes import mounted_fastapi_paths
from cypher.insights.repository_behavior import build_behavior
from cypher.insights.system_map import _matches_path
from cypher.services.source_code_service import SourceCodeError, SourceCodeService

SOURCE_SUFFIXES = {".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".html", ".sql", ".toml", ".json"}
WEB_SUFFIXES = {".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"}
SKIP_DIRS = {"node_modules", "venv", "vendor", "dist", "build", "__pycache__", "migrations", "tests", "__tests__"}
METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}
JS_IMPORT = re.compile(r"""^[ \t]*(?:import\s+(?:[^;'"]{1,500}?\s+from\s+)?|export\s+[^;'"]{1,500}?\s+from\s+)['"]((?:[.]|@/)[^'"]+)['"]""", re.M)
STORE_PATTERNS = (
    ("neo4j", "Neo4j", re.compile(r"\b(?:Async)?GraphDatabase\.driver\s*\(")),
    ("chroma", "ChromaDB", re.compile(r"\bchromadb\.(?:PersistentClient|HttpClient|EphemeralClient|Client)\s*\(")),
    ("sqlite", "SQLite", re.compile(r"\bsqlite3\.connect\s*\(|django\.db\.backends\.sqlite3|['\"]sqlite(?:\+\w+)?://")),
    ("postgres", "PostgreSQL", re.compile(r"django\.db\.backends\.postgresql|\bpostgres(?:ql)?(?:\+[\w]+)?://")),
    ("mysql", "MySQL", re.compile(r"django\.db\.backends\.mysql|\bmysql(?:\+[\w]+)?://")),
    ("redis", "Redis", re.compile(r"\b(?:redis\.Redis|redis\.from_url|new Redis)\s*\(")),
    ("mongo", "MongoDB", re.compile(r"\b(?:MongoClient|AsyncMongoClient)\s*\(")),
)
REL_LABELS = {
    "CALLS": "Calls", "IMPORTS": "Imports", "INCLUDES": "Mounts routes",
    "ROUTES_TO": "Dispatches to", "INHERITS": "Extends", "INSTANTIATES": "Creates",
    "registered": "Registers", "request": "Sends request", "store": "Uses datastore",
}
ACTION_LABELS = {
    "parse_repository": "Parses source",
    "analyze_repository": "Resolves code relationships",
    "run_analysis": "Analyzes repository",
    "ingest": "Ingests graph",
    "promote_staged_snapshot": "Saves source snapshot",
    "get_line_range": "Reads source lines",
    "get_file_content": "Reads source file",
    "verify_repository_access": "Checks repository access",
    "check_graph_access": "Checks graph access",
    "execute_query": "Reads graph data",
    "execute_write": "Writes graph data",
    "execute_batch": "Writes graph data",
    "upsert_chunks": "Stores source embeddings",
    "embed_query": "Embeds question",
    "generate_answer": "Generates answer",
}


def _action(kind: str, target_name: str | None = None) -> str:
    if kind == "CALLS" and target_name:
        return ACTION_LABELS.get(target_name.rsplit(".", 1)[-1], REL_LABELS[kind])
    return REL_LABELS.get(kind, kind)


def _key(kind: str, *parts: str) -> str:
    return kind + "-" + hashlib.sha256("\0".join(parts).encode()).hexdigest()[:18]


def _ref(path: str, line: int = 1, name: str | None = None) -> dict:
    return {"file_path": path, "start_line": line, "qualified_name": name}


def _label(value: str) -> str:
    return re.sub(r"[_-]+", " ", value).strip().capitalize()


def _static_path(path: str) -> bool:
    p = PurePosixPath(path)
    return not any(part.startswith(".") or part in SKIP_DIRS for part in p.parts) and not (
        p.name.startswith("test_") or ".test." in p.name or ".spec." in p.name
        or re.search(r"(?:^|[-_.])(?:secret|credentials?|private[-_]?key|service[-_]?account)(?:[-_.]|$)", p.name, re.I)
    )


def _ignored_root_directories(root: Path | None) -> set[str]:
    if root is None or (root / ".gitignore").is_symlink():
        return set()
    try:
        with (root / ".gitignore").open(encoding="utf-8") as stream:
            rules = stream.read(32768).splitlines()
    except (OSError, UnicodeError):
        return set()
    if any(rule.startswith("!") for rule in rules):
        return set()
    return {rule.strip("/") for rule in rules if re.fullmatch(r"/?[\w.-]+/", rule)}


def _inventory(root: Path | None, ignored_directories: set[str]) -> tuple[dict[str, str], bool]:
    if root is None:
        return {}, False
    contents = {}
    seen = 0
    total_bytes = 0
    service = SourceCodeService()
    for directory, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in SKIP_DIRS
                         and (Path(directory) != root or d not in ignored_directories)
                         and not (Path(directory) / d).is_symlink())
        for filename in sorted(files):
            file = Path(directory) / filename
            seen += 1
            if seen > 3500 or len(contents) >= 450:
                return contents, True
            if file.suffix not in SOURCE_SUFFIXES and not filename.lower().startswith("readme"):
                continue
            path = file.relative_to(root).as_posix()
            if not _static_path(path) or file.is_symlink():
                continue
            if file.suffix == ".json" and filename not in {"package.json", "tsconfig.json"}:
                continue
            try:
                size = file.stat().st_size
                if total_bytes + size > 14_000_000:
                    return contents, True
                if size <= 300_000:
                    contents[path] = service.get_file_content(root, path)["content"]
                    total_bytes += size
            except (OSError, SourceCodeError):
                continue
    return contents, False


def _purpose(files: dict[str, str], groups: int, endpoints: int) -> str:
    for path, text in files.items():
        if "/" in path or not PurePosixPath(path).name.lower().startswith("readme"):
            continue
        for paragraph in re.split(r"\n\s*\n", text):
            lines = [line.strip() for line in paragraph.splitlines() if line.strip()]
            if not lines or lines[0].startswith(("#", "<", "!", "[", "```", ">", "---")):
                continue
            summary = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", " ".join(lines))
            summary = re.sub(r"[*`]", "", summary)
            if len(summary) >= 36:
                return summary if len(summary) <= 320 else summary[:318].rsplit(" ", 1)[0] + "…"
    return f"Source analysis found {groups} components and {endpoints} HTTP routes. Open an entry point to see how the code runs."


def _group(path: str) -> tuple[str, str]:
    parts = PurePosixPath(path).parts
    directories = list(parts[:-1])
    if len(directories) > 1 and directories[0] in {"src", "lib", "app"}:
        directories = directories[1:]
    if directories and directories[0] in {"frontend", "web", "client"}:
        section = next((p for p in directories[1:] if p not in {"src", "app"}), "")
        return ("Web " + _label(section).lower() if section else "Web client", "client")
    if directories and directories[0] in {"backend", "server"} and len(directories) > 1:
        directories = directories[1:]
    # An application namespace often contains concrete subsystems such as api, analyzer and retrieval.
    if len(directories) > 1 and directories[1] in {
        "api", "analyzer", "resolver", "graph", "db", "retrieval", "rag_graph", "services",
        "vectorstore", "embeddings", "llm", "core", "insights", "schemas", "routers",
    }:
        directories = directories[1:]
    name = directories[0] if directories else PurePosixPath(path).stem
    labels = {"api": "API routes", "db": "Database models", "rag_graph": "Chat retrieval workflow",
              "analyzer": "Static code analysis", "resolver": "Symbol and route resolution",
              "graph": "Knowledge graph", "core": "Identity and security", "llm": "Language model adapter"}
    if name in {"api", "routes", "routers"} and len(directories) > 1 and PurePosixPath(path).stem in {
        "repository", "source", "graph", "chat", "auth", "insights",
    }:
        return (_label(PurePosixPath(path).stem) + " API", "api")
    kind = "api" if name in {"api", "routes", "routers", "views"} else "module"
    return (labels.get(name, _label(name)), kind)


def _role(path: str, text: str) -> str:
    if path.endswith(".py"):
        try:
            doc = ast.get_docstring(ast.parse(text))
            if doc:
                return doc.split("\n\n")[0].replace("\n", " ")[:170]
        except (SyntaxError, ValueError, RecursionError):
            pass
    name = PurePosixPath(path).name
    return {
        "index.html": "Browser entry document.",
        "package.json": "Package dependencies and runnable scripts.",
        "routes.py": "Registers application routes.",
        "models.py": "Defines application data models.",
    }.get(name, f"Source file in {_group(path)[0]}.")


def _js_target(path: str, specifier: str, files: dict[str, str]) -> str | None:
    parent = PurePosixPath(path).parent
    if specifier.startswith("@/"):
        for directory in [parent, *parent.parents]:
            config = files.get((directory / "tsconfig.json").as_posix())
            if not config:
                continue
            try:
                paths = json.loads(config).get("compilerOptions", {}).get("paths", {})
                alias = next((value for value in paths.get("@/*", []) if isinstance(value, str) and value.endswith("*")), None)
            except (ValueError, AttributeError, TypeError, RecursionError):
                continue
            if alias:
                base = normpath(str(directory / (alias[:-1] + specifier[2:])))
                break
        else:
            return None
    else:
        base = normpath(str(parent / specifier))
    for candidate in [base, *(base + ext for ext in sorted(WEB_SUFFIXES)),
                      *(base + "/index" + ext for ext in sorted(WEB_SUFFIXES))]:
        if candidate in files:
            return candidate
    return None


def _graph_edges(client, repo_id: str) -> list[dict]:
    return client.execute_query("""
        MATCH (a:Entity {repository_id: $rid})-[r:CALLS|IMPORTS|INCLUDES|ROUTES_TO|INHERITS|INSTANTIATES|DEFINES_METHOD]->(b:Entity {repository_id: $rid})
        WHERE NOT coalesce(a.is_external, false) AND NOT coalesce(b.is_external, false)
          AND a.file_path IS NOT NULL AND b.file_path IS NOT NULL
        RETURN type(r) AS kind, a.file_path AS src, b.file_path AS dst, r.line AS line,
               a.line AS source_line, a.qualified_name AS source_name,
               b.line AS target_line, b.qualified_name AS target_name,
               r.confidence AS confidence
        ORDER BY CASE type(r) WHEN 'CALLS' THEN 0 WHEN 'ROUTES_TO' THEN 1 ELSE 2 END,
                 src, line, dst, source_name, target_name
        LIMIT 1801
    """, {"rid": repo_id}) or []


def _endpoint_title(method: str | None, path: str) -> str:
    parts = [p for p in path.strip("/").split("/") if p and not p.startswith(("{", "<"))
             and p.lower() not in {"api", "v1", "v2", "v3"}]
    last = parts[-1] if parts else "home"
    if last.startswith(("upload", "import", "login", "register", "signup", "search", "rea", "generate", "export")):
        return _label(last)
    if "chat" in parts and method == "POST":
        return "Ask a repository question" if last == "chat" else "Create chat " + last
    verb = {"GET": "Read", "POST": "Create", "PUT": "Update", "PATCH": "Update", "DELETE": "Delete"}.get(method or "")
    return f"{verb} {_label(last).lower()}" if verb else f"Open {_label(last).lower()}"


def _entries(files: dict[str, str]) -> list[dict]:
    entries: list[dict] = []
    for path, text in files.items():
        name = PurePosixPath(path).name
        if name == "package.json":
            try:
                bins = json.loads(text).get("bin", {})
                bins = {"CLI": bins} if isinstance(bins, str) else bins
                if isinstance(bins, dict):
                    for command, filename in bins.items():
                        if not isinstance(filename, str):
                            continue
                        target = normpath(str(PurePosixPath(path).parent / filename))
                        if target in files and PurePosixPath(target).suffix in WEB_SUFFIXES:
                            entries.append({**_ref(target), "label": "CLI " + command,
                                            "description": f"Executable declared in {path}."})
            except (ValueError, AttributeError, RecursionError):
                pass
        if name == "index.html":
            for match in re.finditer(r"""<script\b[^>]*\bsrc=['"]([^'"]+)['"]""", text):
                src = "/" + match[1].lstrip("/")
                parent = str(PurePosixPath(path).parent)
                target = (parent + src).lstrip("./") if parent != "." else src.lstrip("/")
                if target in files and PurePosixPath(target).suffix in WEB_SUFFIXES:
                    entries.append({**_ref(target), "label": "Browser entry", "description": f"Loaded by {path}."})
        if path.endswith(".py"):
            match = re.search(r"""^(?:if __name__ == ['"]__main__['"]\s*:|\w+\s*=\s*(?:FastAPI|Flask)\s*\()""", text, re.M)
            if not match and ("FastAPI(" in text or "Flask(" in text):
                match = re.search(r"^def\s+create_app\s*\(", text, re.M)
            if match:
                entries.append({**_ref(path, text.count("\n", 0, match.start()) + 1),
                                "label": "Python entry" if match[0].startswith("if") else "Web server entry",
                                "description": f"Application entry in {name}."})
        elif PurePosixPath(path).suffix in WEB_SUFFIXES and re.search(r"(?:^|/)(?:app|pages)/(?:page|index)\.[jt]sx?$", path):
            entries.append({**_ref(path), "label": "Web page entry", "description": f"Root page in {path}."})
    priority = {"Browser entry": 0, "Web server entry": 1, "Web page entry": 2}
    entries.sort(key=lambda item: (priority.get(item["label"], 3), item["file_path"], item["start_line"]))
    return entries[:8]


def js_routes(files: dict[str, str]) -> list[dict]:
    routes = []
    for path, source in files.items():
        match = re.search(r"(?:^|/)app/(.+)/route\.[jt]s$", path)
        declared = []
        if match:
            parts = [part for part in match[1].split("/") if not part.startswith("(")]
            if any(part.startswith(("@", "[[")) or part.startswith("[...") for part in parts):
                continue
            url = "/" + "/".join(re.sub(r"^\[([a-zA-Z_]\w*)\]$", r"{\1}", part) for part in parts)
            for function in re.finditer(r"^\s*export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b", source, re.M):
                declared.append((function[1], url, function.start(1), function.start(1), function[1]))
        for route in re.finditer(
            r"""^[ \t]*(?:app|router)\.(get|post|put|patch|delete|head|options)\(\s*['"](/[\w/:.-]*)['"]\s*,\s*(\w+)""",
            source, re.M,
        ):
            handler = re.search(rf"\b(?:function\s+|const\s+){re.escape(route[3])}\b", source)
            if handler:
                url = re.sub(r":([a-zA-Z_]\w*)", r"{\1}", route[2])
                declared.append((route[1].upper(), url, handler.start(), route.start(), route[3]))
        for method, url, offset, route_offset, name in declared:
            line = source.count("\n", 0, offset) + 1
            route = {"id": _key("web", path, method, url).split("-")[1],
                     "path": url, "method": method, "handler_id": "", "framework": "JavaScript",
                     "handler": _ref(path, line, name),
                     "route_source": _ref(path, source.count("\n", 0, route_offset) + 1), "callers": []}
            routes.append(route)
    return routes


def build_repository_guide(client, repo_id: str, root: Path | None, overview: dict, version: int) -> dict:
    ignored_directories = _ignored_root_directories(root)
    files, inventory_limited = _inventory(root, ignored_directories)
    paths_by_id = mounted_fastapi_paths(files, overview["endpoints"])
    callers = list(overview["frontend"]["unresolved_calls"])
    endpoints = []
    for endpoint in overview["endpoints"]:
        if PurePosixPath(endpoint["handler"]["file_path"]).parts[0] in ignored_directories:
            continue
        callers.extend(endpoint["callers"])
        paths = paths_by_id.get(endpoint["id"], [endpoint["path"]])
        for path in paths:
            endpoint_id = endpoint["id"] if len(paths) == 1 else _key("route", endpoint["id"], path).split("-")[1]
            endpoints.append({**endpoint, "id": endpoint_id, "path": path, "callers": []})
    existing = {(ep["handler"]["file_path"], ep["method"], ep["path"]) for ep in endpoints}
    endpoints.extend(ep for ep in js_routes(files) if (ep["handler"]["file_path"], ep["method"], ep["path"]) not in existing)
    unresolved = []
    for caller in callers:
        if PurePosixPath(caller["file_path"]).parts[0] in ignored_directories:
            continue
        candidates = [ep for ep in endpoints if ep["method"] == caller["method"]
                      and _matches_path(caller["path"], ep["path"])]
        if len(candidates) == 1:
            candidates[0]["callers"].append({key: value for key, value in caller.items() if key != "status"})
        else:
            unresolved.append({**caller, "status": "Ambiguous" if candidates else "Unresolved"})
    overview["frontend"]["unresolved_calls"] = unresolved
    overview["endpoints"] = sorted(endpoints, key=lambda ep: (ep["path"], ep["method"] or "", ep["id"]))
    edges = [edge for edge in (_graph_edges(client, repo_id) if client else [])
             if all(path and PurePosixPath(path).parts[0] not in ignored_directories
                    for path in (edge.get("src"), edge.get("dst")))]
    groups: dict[str, dict] = {}
    owners: dict[str, str] = {}
    used_paths = {path for edge in edges for path in (edge.get("src"), edge.get("dst")) if path}
    used_paths.update(ref["file_path"] for endpoint in overview["endpoints"]
                      for ref in [endpoint["handler"], *endpoint["callers"]])
    contenders = set(path for path in files if PurePosixPath(path).suffix in {".py", ".html", *WEB_SUFFIXES})
    contenders.update(path for path in used_paths if _static_path(path))
    endpoint_paths = {ref["file_path"] for endpoint in overview["endpoints"]
                      for ref in [endpoint["handler"], *endpoint["callers"]]}
    entries = _entries(files)
    entry_paths = {item["file_path"] for item in entries if item["label"] != "Python entry"}

    def component_priority(path):
        p = PurePosixPath(path)
        first = p.parts[0].lower()
        auxiliary = (first in {"alembic", "scripts", "docs", "fixtures"} or
                     first.startswith(("example", "sample", "demo", "check_")) or len(p.parts) == 1)
        return auxiliary, path not in endpoint_paths | entry_paths, path not in used_paths, path

    for path in sorted(contenders, key=component_priority):
        label, kind = _group(path)
        group_id = _key("component", label)
        if len(groups) >= 24 and group_id not in groups:
            group_id, label, kind = "more-files", "Other source files", "module"
        group = groups.setdefault(group_id, {"id": group_id, "label": label, "kind": kind, "files": []})
        group["files"].append({**_ref(path), "role": _role(path, files.get(path, ""))})
        owners[path] = group_id

    def add_connection(src: str, dst: str, kind: str, line: int, edge: dict | None = None):
        a, b = owners.get(src), owners.get(dst, dst)
        if not a or b not in groups:
            return
        edge = edge or {}
        label = _action(kind, edge.get("target_name"))
        key = (a, b, label)
        link = connections.setdefault(key, {"id": _key("link", *key), "source": a, "target": b,
                                           "label": label, "evidence": []})
        if len(link["evidence"]) < 30:
            target_path = dst if dst in owners else edge.get("dst")
            ref = {"from": _ref(src, line, edge.get("source_name")),
                   "to": _ref(target_path, edge.get("target_line") or 1, edge.get("target_name"))
                   if target_path in owners else None,
                   "certainty": "inferred" if edge.get("confidence") in {"low", "medium"} else "static"}
            if ref not in link["evidence"]:
                link["evidence"].append(ref)

    connections: dict[tuple[str, str, str], dict] = {}
    for edge in edges[:1800]:
        if edge.get("src") and edge.get("dst"):
            add_connection(edge["src"], edge["dst"], edge["kind"], edge.get("line") or 1, edge)
    for endpoint in overview["endpoints"]:
        for caller in endpoint["callers"]:
            add_connection(caller["file_path"], endpoint["handler"]["file_path"], "request",
                           caller.get("start_line") or 1, {"target_line": endpoint["handler"].get("start_line"),
                                                          "target_name": endpoint["handler"].get("qualified_name")})
    for path, text in files.items():
        if PurePosixPath(path).suffix in WEB_SUFFIXES:
            for match in JS_IMPORT.finditer(text):
                target = _js_target(path, match[1], files)
                if target:
                    add_connection(path, target, "IMPORTS", text.count("\n", 0, match.start()) + 1)
        for key, label, pattern in STORE_PATTERNS:
            if path not in owners or not path.endswith((".py", *WEB_SUFFIXES)):
                continue
            match = pattern.search(text)
            if match:
                group_id = "store-" + key
                line = text.count("\n", 0, match.start()) + 1
                store = groups.setdefault(group_id, {"id": group_id, "label": label, "kind": "store", "files": []})
                store["files"].append({**_ref(path, line), "role": f"References {label} in application code."})
                add_connection(path, group_id, "store", line)

    configured_db = overview.get("database")
    if configured_db:
        engine = configured_db["engine"]
        key = {"postgresql": "postgres", "mongodb": "mongo"}.get(engine.lower(), engine.lower())
        if key != "unknown":
            group_id = "store-" + key
            name = next((label for slug, label, _ in STORE_PATTERNS if slug == key), engine)
            store = groups.setdefault(group_id, {"id": group_id, "label": name, "kind": "store", "files": []})
            for item in configured_db.get("evidence", []):
                path = item.get("file_path")
                if path in owners:
                    line = item.get("line") or 1
                    if not any(f["file_path"] == path and f["start_line"] == line for f in store["files"]):
                        store["files"].append({**_ref(path, line), "role": item["detail"]})
                    add_connection(path, group_id, "store", line)
            for table in overview["tables"]:
                for access, label in (("read_by", "Reads " + table["name"]), ("written_by", "Writes " + table["name"])):
                    for file in table.get(access, []):
                        add_connection(file["file_path"], group_id, label, file.get("start_line") or 1)

    store_sources = defaultdict(list)
    for component in groups.values():
        if component["kind"] == "store":
            for file in component["files"]:
                store_sources[file["file_path"]].append(component["id"])
    for edge in edges[:1800]:
        if edge.get("kind") != "CALLS":
            continue
        for store_id in store_sources.get(edge.get("dst"), []):
            leaf = (edge.get("target_name") or "").rsplit(".", 1)[-1]
            label = {"execute_write": "Writes graph data", "execute_batch": "Writes graph data",
                     "execute_query": "Reads graph data", "upsert_chunks": "Stores source embeddings",
                     "query": "Queries datastore"}.get(leaf)
            if label:
                add_connection(edge["src"], store_id, label, edge.get("line") or 1, edge)
    if "store-neo4j" in groups:
        for path, source in files.items():
            if not path.endswith(".py") or "import Neo4jClient" not in source or ".execute_" not in source:
                continue
            try:
                tree = ast.parse(source)
            except (SyntaxError, ValueError, RecursionError):
                continue
            for call in ast.walk(tree):
                if not isinstance(call, ast.Call) or not isinstance(call.func, ast.Attribute) or not call.args:
                    continue
                query = call.args[0]
                operation = call.func.attr
                if not isinstance(query, ast.Constant) or not isinstance(query.value, str):
                    continue
                if not re.search(r"\b(?:MATCH|MERGE|UNWIND|CREATE)\b", query.value):
                    continue
                if operation in {"execute_write", "execute_batch", "execute_query"}:
                    add_connection(path, "store-neo4j", ACTION_LABELS[operation], call.lineno, {"confidence": "medium"})

    flows = [{"id": "route-" + ep["id"], "label": _endpoint_title(ep["method"], ep["path"]),
              "description": f"{ep['method'] or 'HTTP'} {ep['path']}", "endpoint_id": ep["id"],
              "entry": ep["callers"][0] if ep["callers"] else ep["handler"]}
             for ep in overview["endpoints"]]
    flows.sort(key=lambda flow: (not any(word in flow["label"].lower() for word in ("upload", "question", "login")),
                                 flow["description"]))
    for entry in entries:
        flows.append({"id": _key("entry", entry["file_path"], str(entry["start_line"])),
                      "label": entry["label"], "description": entry["description"], "entry": entry})
    if not entries and flows:
        entries = [{**flows[0]["entry"], "label": flows[0]["label"], "description": flows[0]["description"]}]
    return {
        "summary": _purpose(files, len(groups), len(overview["endpoints"])),
        "version": version, "entries": entries, "components": list(groups.values()),
        "connections": list(connections.values()), "flows": flows,
        "behavior": build_behavior(files, overview),
        "limited": inventory_limited or len(edges) > 1800,
        "file_components": owners, "call_edges": [e for e in edges[:1800] if e.get("kind") in {"CALLS", "DEFINES_METHOD"}],
    }


def build_guide_flow(guide: dict, flow: dict, endpoint: dict | None, detail: dict | None) -> dict:
    steps: list[dict] = []
    owners = guide["file_components"]

    def add(label: str, description: str, source: dict, target: dict | None = None, depth: int = 0, certainty="static",
            component: str | None = None):
        steps.append({"label": label, "description": description, "source": source, "target": target,
                      "depth": depth, "certainty": certainty,
                      "component_id": component or owners.get((target or source)["file_path"]),
                      "from_component_id": owners.get(source["file_path"])})

    if endpoint:
        for caller in endpoint["callers"][:1]:
            add("Send request", flow["description"], caller, endpoint["handler"])
        add("Match route", flow["description"], endpoint["route_source"], endpoint["handler"])
        add("Enter handler", endpoint["handler"].get("qualified_name") or endpoint["path"], endpoint["handler"])
    else:
        add("Open entry point", flow["description"], flow["entry"])

    root = endpoint["handler"] if endpoint else flow["entry"]
    by_caller: dict[tuple, list[dict]] = defaultdict(list)
    for edge in guide.get("call_edges", []):
        by_caller[(edge.get("src"), edge.get("source_name"))].append(edge)

    def edge_key(edge):
        return edge["src"], edge["dst"], edge.get("line"), edge.get("target_name")

    def walk(parent, depth, children):
        for edge in sorted(children[parent], key=lambda item: item.get("line") or 1):
            target = _ref(edge["dst"], edge.get("target_line") or 1, edge.get("target_name"))
            add("Dispatch to method" if edge["kind"] == "DEFINES_METHOD" else _action("CALLS", edge.get("target_name")),
                edge.get("target_name") or edge["dst"],
                _ref(edge["src"], edge.get("line") or 1, edge.get("source_name")), target, depth,
                "inferred" if edge.get("confidence") in {"low", "medium"} else "static")
            walk(edge_key(edge), depth + 1, children)

    name = root.get("qualified_name")
    if name and (not endpoint or endpoint["framework"] != "JavaScript"):
        queue = deque([(None, root["file_path"], name, 1)])
        visited = set()
        children = defaultdict(list)
        while queue and len(visited) < 46:
            parent, path, caller, depth = queue.popleft()
            outgoing = by_caller.get((path, caller), [])
            ranked = sorted(outgoing, key=lambda edge: (
                _action("CALLS", edge.get("target_name")) == "Calls", edge.get("line") or 1,
            ))
            for edge in ranked[:(16 if depth == 1 else 4)]:
                key = edge_key(edge)
                if key in visited:
                    continue
                visited.add(key)
                children[parent].append(edge)
                if depth < 6:
                    queue.append((key, edge["dst"], edge.get("target_name"), depth + 1))
                if len(visited) >= 46:
                    break
        walk(None, 1, children)
    else:
        for link in guide["connections"]:
            for item in link["evidence"]:
                if item["from"]["file_path"] == root["file_path"] and item["to"] and len(steps) < 12:
                    add(link["label"], item["to"]["file_path"], item["from"], item["to"], 1, item["certainty"])
    reachable = {root["file_path"], *(step["target"]["file_path"] for step in steps if step["target"])}
    for link in guide["connections"]:
        if not link["target"].startswith("store-"):
            continue
        store = next((item for item in guide["components"] if item["id"] == link["target"]), None)
        evidence = next((item for item in link["evidence"] if item["from"]["file_path"] in reachable), None)
        if store and evidence:
            add(link["label"], store["label"], evidence["from"], certainty="inferred", component=store["id"])
    if detail:
        for operation in detail.get("operations", [])[:10]:
            source = operation["source"]
            component = next((link["target"] for link in guide["connections"]
                              if link["label"].endswith(" " + operation["table"])
                              and any(item["from"]["file_path"] == source["file_path"] for item in link["evidence"])), None)
            add(operation["operation"], operation["expression"] + " · " + operation["table"], source, component=component)
        if endpoint:
            add("Return response", "HTTP status " + str(detail["response_status"]) if detail["response_status"]
                else "Response shape varies with the handler.", endpoint["handler"],
                endpoint["callers"][0] if endpoint["callers"] else None, certainty="inferred")
    return {"id": flow["id"], "label": flow["label"], "description": flow["description"], "steps": steps,
            "endpoint_detail": detail, "limited": guide["limited"] or len(steps) >= 38}


def has_javascript_source(root: Path) -> bool:
    for directory, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in SKIP_DIRS]
        if any(PurePosixPath(name).suffix in WEB_SUFFIXES for name in files):
            return True
    return False
