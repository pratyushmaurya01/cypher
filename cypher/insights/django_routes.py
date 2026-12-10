"""Resolve declarative Django URL patterns and DRF router registrations."""

import ast
from collections import defaultdict

from cypher.insights.http_routes import _aliases, _literal, _module_name, _name, _resolve
from cypher.insights.system_map import HTTP_METHODS, _route_methods

FUNCTION = (ast.FunctionDef, ast.AsyncFunctionDef)
DJANGO_GENERIC = {"ListView": ("GET",), "DetailView": ("GET",), "TemplateView": ("GET",),
                  "FormView": ("GET", "POST"), "CreateView": ("GET", "POST"),
                  "UpdateView": ("GET", "POST"), "DeleteView": ("GET", "POST")}
DRF_GENERIC = {"ListAPIView": ("GET",), "RetrieveAPIView": ("GET",), "CreateAPIView": ("POST",),
               "ListCreateAPIView": ("GET", "POST"), "UpdateAPIView": ("PUT", "PATCH"),
               "DestroyAPIView": ("DELETE",), "RetrieveUpdateAPIView": ("GET", "PUT", "PATCH"),
               "RetrieveDestroyAPIView": ("GET", "DELETE"),
               "RetrieveUpdateDestroyAPIView": ("GET", "PUT", "PATCH", "DELETE")}
VIEWSET_ACTIONS = (("GET", "list", False), ("POST", "create", False), ("GET", "retrieve", True),
                   ("PUT", "update", True), ("PATCH", "partial_update", True), ("DELETE", "destroy", True))


def field(node, key):
    for statement in node.body:
        if isinstance(statement, ast.Assign) and any(isinstance(target, ast.Name) and target.id == key
                                                     for target in statement.targets):
            return statement.value
        if isinstance(statement, ast.AnnAssign) and isinstance(statement.target, ast.Name) and statement.target.id == key:
            return statement.value
    return None


def value(node):
    return node.value if isinstance(node, ast.Constant) and isinstance(node.value, str) else None


def reference(path, node, name=None):
    return {"file_path": path, "start_line": node.lineno, "end_line": getattr(node, "end_lineno", node.lineno),
            **({"qualified_name": name} if name else {})}


def class_bases(node):
    return {_name(base).rsplit(".", 1)[-1] for base in node.bases} if isinstance(node, ast.ClassDef) else set()


class SourceIndex:
    def __init__(self, files):
        self.modules = {}
        self.symbols = {}
        self.by_path = {}
        for path, text in files.items():
            if not path.endswith(".py"):
                continue
            try:
                tree = ast.parse(text)
            except (SyntaxError, ValueError, RecursionError):
                continue
            name = _module_name(path)
            module = (name, path, tree, _aliases(tree, name, path.endswith("__init__.py")))
            self.modules[name] = self.by_path[path] = module
            for node in tree.body:
                if isinstance(node, (*FUNCTION, ast.ClassDef)):
                    self.symbols[f"{name}.{node.name}"] = (module, node)
                    if isinstance(node, ast.ClassDef):
                        for method in node.body:
                            if isinstance(method, FUNCTION):
                                self.symbols[f"{name}.{node.name}.{method.name}"] = (module, method)

    def resolve(self, module, node):
        return _resolve(node, module[0], module[3])


def _request_methods(test):
    if not isinstance(test, ast.Compare) or len(test.ops) != 1 or not _name(test.left).endswith("request.method"):
        return set(), False
    right = test.comparators[0]
    if isinstance(test.ops[0], (ast.In, ast.NotIn)) and isinstance(right, (ast.List, ast.Tuple, ast.Set)):
        methods = {value(item) for item in right.elts} & HTTP_METHODS
    elif isinstance(test.ops[0], (ast.Eq, ast.NotEq)):
        methods = {value(right)} & HTTP_METHODS
    else:
        return set(), False
    return methods, isinstance(test.ops[0], (ast.NotEq, ast.NotIn))


def method_body(body, method):
    """Drop mutually exclusive literal request.method branches."""
    for statement in body:
        if isinstance(statement, ast.If) and method:
            methods, inverted = _request_methods(statement.test)
            if methods:
                branch = statement.body if (method in methods) != inverted else statement.orelse
                yield from method_body(branch, method)
                if branch and isinstance(branch[-1], (ast.Return, ast.Raise)):
                    return
                continue
        yield statement


def methods_for(node):
    if isinstance(node, ast.ClassDef):
        bases = class_bases(node)
        methods = {method for base in bases for method in (*DJANGO_GENERIC.get(base, ()), *DRF_GENERIC.get(base, ()))}
        methods.update(child.name.upper() for child in node.body if isinstance(child, FUNCTION)
                       and child.name.upper() in HTTP_METHODS)
        allowed = field(node, "http_method_names")
        if isinstance(allowed, (ast.Tuple, ast.List)):
            methods &= {value(item).upper() for item in allowed.elts if value(item)}
        return sorted(methods) or [None]
    explicit = _route_methods({"resolver": "django_url_pattern", "source_tree": ast.Module(body=[node]),
                               "start_line": node.lineno})
    if explicit != [None]:
        return explicit
    methods = {method for child in ast.walk(node) if isinstance(child, ast.If)
               for method in _request_methods(child.test)[0]}
    has_page = any(isinstance(child, ast.Call) and _name(child.func).split(".")[-1] == "render"
                   for child in ast.walk(node))
    if has_page:
        methods.add("GET")
    return sorted(methods) or [None]


def _url_calls(module, index):
    for statement in module[2].body:
        if isinstance(statement, ast.Assign) and any(_name(target) == "urlpatterns" for target in statement.targets):
            expression = statement.value
        elif isinstance(statement, ast.AugAssign) and _name(statement.target) == "urlpatterns":
            expression = statement.value
        else:
            continue
        pending = [expression]
        while pending:
            node = pending.pop()
            if isinstance(node, (ast.List, ast.Tuple)):
                pending.extend(reversed(node.elts))
            elif isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
                pending.extend([node.right, node.left])
            elif isinstance(node, ast.Call) and index.resolve(module, node.func) in {"django.urls.path", "django.urls.re_path", "django.conf.urls.url"}:
                yield node
            elif isinstance(node, ast.Attribute) and node.attr == "urls":
                yield node


def _router_actions(view):
    bases = class_bases(view)
    methods = {item.name for item in view.body if isinstance(item, FUNCTION)}
    mixins = {"ListModelMixin": "list", "CreateModelMixin": "create", "RetrieveModelMixin": "retrieve",
              "UpdateModelMixin": "update", "DestroyModelMixin": "destroy"}
    methods.update(action for base, action in mixins.items() if base in bases)
    if "update" in methods:
        methods.add("partial_update")
    if "ModelViewSet" in bases:
        methods.update(action for _, action, _ in VIEWSET_ACTIONS)
    if "ReadOnlyModelViewSet" in bases:
        methods.update(("list", "retrieve"))
    allowed = field(view, "http_method_names")
    verbs = {value(item).upper() for item in allowed.elts if value(item)} if isinstance(allowed, (ast.List, ast.Tuple)) else HTTP_METHODS
    return [(method, action, detail) for method, action, detail in VIEWSET_ACTIONS if action in methods and method in verbs]


def _custom_actions(index, module, view):
    allowed = field(view, "http_method_names")
    verbs = {value(item).upper() for item in allowed.elts if value(item)} if isinstance(allowed, (ast.List, ast.Tuple)) else HTTP_METHODS
    for item in view.body:
        if not isinstance(item, FUNCTION):
            continue
        for decorator in item.decorator_list:
            if not isinstance(decorator, ast.Call) or index.resolve(module, decorator.func) != "rest_framework.decorators.action":
                continue
            options = {kw.arg: kw.value for kw in decorator.keywords}
            detail = options.get("detail")
            if not isinstance(detail, ast.Constant) or not isinstance(detail.value, bool):
                continue
            methods = options.get("methods", ast.List(elts=[ast.Constant(value="GET")]))
            if isinstance(methods, (ast.List, ast.Tuple)):
                path = value(options.get("url_path")) or item.name
                for method in methods.elts:
                    if value(method) and value(method).upper() in verbs:
                        yield value(method).upper(), item.name, detail.value, path


def _router_routes(index):
    routers = defaultdict(list)
    for module in index.modules.values():
        names = set()
        for statement in module[2].body:
            if isinstance(statement, ast.Assign) and isinstance(statement.value, ast.Call):
                constructor = index.resolve(module, statement.value.func)
                if constructor in {"rest_framework.routers.DefaultRouter", "rest_framework.routers.SimpleRouter"}:
                    names.update(index.resolve(module, target) for target in statement.targets if isinstance(target, ast.Name))
        for statement in module[2].body:
            call = statement.value if isinstance(statement, ast.Expr) else None
            func = call.func if isinstance(call, ast.Call) else None
            router = index.resolve(module, func.value) if isinstance(func, ast.Attribute) and func.attr == "register" else ""
            if router not in names or len(call.args) < 2 or value(call.args[0]) is None:
                continue
            target = index.resolve(module, call.args[1])
            if target not in index.symbols or not isinstance(index.symbols[target][1], ast.ClassDef):
                continue
            prefix = value(call.args[0]).strip("/")
            view_module, view = index.symbols[target]
            standard = [(method, action, detail, "") for method, action, detail in _router_actions(view)]
            for method, action, detail, extra in [*standard, *_custom_actions(index, view_module, view)]:
                param = value(field(view, "lookup_url_kwarg")) or value(field(view, "lookup_field")) or "pk"
                route = "/".join(filter(None, (prefix, f"<{param}>" if detail else "", extra))) + "/"
                routers[router].append((route, target, reference(module[1], call), method, action, None))
    return routers


def django_routes(index):
    routes, includes = defaultdict(list), defaultdict(list)
    routers = _router_routes(index)
    for name, module in index.modules.items():
        for call in _url_calls(module, index):
            if isinstance(call, ast.Attribute):
                routes[name].extend(routers.get(index.resolve(module, call.value), []))
                continue
            if len(call.args) < 2 or value(call.args[0]) is None:
                continue
            path, handler = value(call.args[0]), call.args[1]
            if isinstance(handler, ast.Call) and index.resolve(module, handler.func) == "django.urls.include" and handler.args:
                target = handler.args[0]
                if isinstance(target, ast.Tuple) and target.elts:
                    target = target.elts[0]
                route_module = value(target) or index.resolve(module, target)
                if isinstance(target, ast.Attribute) and target.attr == "urls":
                    router = index.resolve(module, target.value)
                    routes[name].extend((path + tail, *route) for tail, *route in routers.get(router, []))
                elif route_module in index.modules:
                    includes[name].append((path, route_module, _literal(handler, "namespace")))
                continue
            if isinstance(handler, ast.Call) and isinstance(handler.func, ast.Attribute) and handler.func.attr == "as_view":
                handler = handler.func.value
            target = index.resolve(module, handler)
            if target in index.symbols:
                route_name = _literal(call, "name")
                for method in methods_for(index.symbols[target][1]):
                    routes[name].append((path, target, reference(module[1], call), method, None, route_name))

    mounted = {child for children in includes.values() for _, child, _ in children}
    settings = {value(field(module[2], "ROOT_URLCONF")) for module in index.modules.values()}
    roots = (settings & index.modules.keys()) or ((routes.keys() | includes.keys()) - mounted)
    seen = set()
    budget = 500

    def walk(name, prefix, namespace, stack):
        nonlocal budget
        if name in stack or len(stack) >= 8 or budget <= 0:
            return
        budget -= 1
        namespace = namespace or value(field(index.modules[name][2], "app_name"))
        for path, target, ref, method, action, route_name in routes[name]:
            full = "/" + (prefix + path).replace("$", "").replace("^", "").lstrip("/")
            key = (full, method, target)
            if key not in seen:
                seen.add(key)
                yield {"path": full, "target": target, "method": method, "action": action, "route_source": ref,
                       "name": ":".join(filter(None, (namespace, route_name))) if route_name else None}
        for head, child, alias in includes[name]:
            child_namespace = alias or value(field(index.modules[child][2], "app_name"))
            scoped = ":".join(filter(None, (namespace, child_namespace)))
            yield from walk(child, prefix + head, scoped, (*stack, name))

    for root in sorted(roots):
        yield from walk(root, "", None, ())
