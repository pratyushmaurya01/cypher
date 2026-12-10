"""Resolve literal FastAPI router mounts from repository source."""

import ast
from collections import defaultdict
from pathlib import PurePosixPath

from cypher.insights.system_map import _handler_node


def _name(node):
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute) and (parent := _name(node.value)):
        return f"{parent}.{node.attr}"
    return ""


def _literal(call, key, default=None):
    for keyword in call.keywords:
        if keyword.arg == key:
            value = keyword.value
            return value.value if isinstance(value, ast.Constant) and isinstance(value.value, str) else None
    return default


def _module_name(path):
    parts = PurePosixPath(path).with_suffix("").parts
    return ".".join(parts[:-1] if parts[-1] == "__init__" else parts)


def _aliases(tree, module, package):
    names = {}
    for node in tree.body:
        if isinstance(node, ast.Import):
            for alias in node.names:
                name = alias.asname or alias.name.split(".")[0]
                names[name] = alias.name if alias.asname else name
        elif isinstance(node, ast.ImportFrom):
            parent = module.split(".") if package else module.split(".")[:-1]
            if node.level > len(parent):
                continue
            base = parent[:len(parent) - node.level + 1] if node.level else []
            prefix = ".".join([*base, *([node.module] if node.module else [])])
            for alias in node.names:
                names[alias.asname or alias.name] = ".".join(filter(None, (prefix, alias.name)))
    return names


def _resolve(node, module, aliases):
    name = _name(node)
    first, _, rest = name.partition(".")
    if not first:
        return ""
    base = aliases.get(first, f"{module}.{first}")
    return f"{base}.{rest}" if rest else base


def mounted_fastapi_paths(files, endpoints):
    trees = {}
    routers = {}
    includes = []
    for path, source in files.items():
        if not path.endswith(".py") or not any(token in source for token in ("fastapi", "include_router")):
            continue
        try:
            tree = ast.parse(source)
        except (SyntaxError, ValueError, RecursionError):
            continue
        module = _module_name(path)
        aliases = _aliases(tree, module, path.endswith("/__init__.py") or path == "__init__.py")
        trees[path] = tree, module, aliases
        for node in ast.walk(tree):
            if isinstance(node, (ast.Assign, ast.AnnAssign)) and isinstance(node.value, ast.Call):
                constructor = _resolve(node.value.func, module, aliases)
                if constructor in {"fastapi.APIRouter", "fastapi.FastAPI", "fastapi.routing.APIRouter",
                                   "fastapi.applications.FastAPI"}:
                    targets = node.targets if isinstance(node, ast.Assign) else [node.target]
                    for target in targets:
                        if isinstance(target, ast.Name):
                            routers[f"{module}.{target.id}"] = _literal(node.value, "prefix", "")
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "include_router":
                child = next((kw.value for kw in node.keywords if kw.arg == "router"), None)
                child = node.args[0] if node.args else child
                includes.append((_resolve(node.func.value, module, aliases), _resolve(child, module, aliases),
                                 _literal(node, "prefix", "")))

    parents = defaultdict(set)
    for parent, child, prefix in includes:
        if parent in routers and child in routers and prefix is not None:
            parents[child].add((parent, prefix))

    def prefixes(router, visited, budget):
        if router in visited or len(visited) >= 12 or routers.get(router) is None or budget[0] <= 0:
            return []
        budget[0] -= 1
        own = routers[router]
        if router not in parents:
            return [own]
        paths = []
        for parent, prefix in sorted(parents[router]):
            paths.extend(path + prefix + own for path in prefixes(parent, visited | {router}, budget))
            if len(paths) >= 16:
                break
        return paths[:16]

    result = {}
    for endpoint in endpoints:
        handler = endpoint["handler"]
        if endpoint["framework"] != "FastAPI" or not endpoint["method"] or handler["file_path"] not in trees:
            continue
        tree, module, aliases = trees[handler["file_path"]]
        function = _handler_node(tree, handler["start_line"])
        if function is None:
            continue
        paths = set()
        for decorator in function.decorator_list:
            if not isinstance(decorator, ast.Call) or not isinstance(decorator.func, ast.Attribute):
                continue
            if decorator.func.attr not in {endpoint["method"].lower(), "api_route"}:
                continue
            first = decorator.args[0] if decorator.args else None
            default = first.value if isinstance(first, ast.Constant) and isinstance(first.value, str) else None
            route = _literal(decorator, "path", default)
            if route is None:
                continue
            router = _resolve(decorator.func.value, module, aliases)
            for prefix in prefixes(router, set(), [128]):
                full_path = prefix + route
                if endpoint["path"] in {route or "/", full_path or "/", (routers[router] or "") + route}:
                    paths.add(full_path or "/")
        if paths:
            result[endpoint["id"]] = sorted(paths)
    return result
