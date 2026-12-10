"""Build the action and schema projection used by the architecture canvas."""

import ast
import hashlib
import re
from collections import defaultdict, deque
from pathlib import PurePosixPath

from cypher.insights.django_routes import (
    DJANGO_GENERIC, DRF_GENERIC, FUNCTION, SourceIndex, class_bases, django_routes, field, method_body, reference, value,
)
from cypher.insights.http_routes import _name
from cypher.insights.orm_extractor import extract_orm_models
from cypher.insights.system_map import _handler_node, _operations

ROLE_DECORATORS = {"role_required", "roles_required", "group_required", "groups_required", "require_role"}
CRUD = {"READ": "Reads", "CREATE": "Creates", "UPDATE": "Updates", "DELETE": "Deletes", "WRITE": "Writes"}
ACTION_VERBS = {
    "list": "List", "retrieve": "View", "detail": "View", "create": "Create", "add": "Create",
    "edit": "Update", "update": "Update", "partial_update": "Update", "delete": "Delete", "destroy": "Delete",
    "book": "Book", "cancel": "Cancel", "register": "Register", "login": "Sign in", "logout": "Sign out",
    "confirm": "Confirm", "complete": "Complete", "pay": "Pay", "slots": "View available slots for",
}
REQUEST_NAMES = {"GET": "Open", "POST": "Submit", "PUT": "Update", "PATCH": "Update", "DELETE": "Delete"}
# Match a complete tag so an unrelated URL elsewhere in the template cannot be attributed to the form.
HTML_TAG = re.compile(r"<(?:form|a)\b[\s\S]{0,1500}?>", re.I)
TEMPLATE_URL = re.compile(r"""\{%\s*url\s+(['"])([^'"]+)\1[^%]*%\}""")


def _id(*parts):
    return hashlib.sha256("\0".join(parts).encode()).hexdigest()[:18]


def _words(name):
    return re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", re.sub(r"[_-]+", " ", name)).strip()


def _label(name):
    words = _words(name)
    return words[:1].upper() + words[1:]


def _collection(name):
    words = _label(name)
    if words.endswith(("s", "sh", "ch", "x", "z")):
        return words + "es"
    if len(words) > 1 and words.endswith("y") and words[-2].lower() not in "aeiou":
        return words[:-1] + "ies"
    return words + "s"


def _leaf(node):
    return _name(node).rsplit(".", 1)[-1]


def _assignments(node):
    if isinstance(node, (ast.List, ast.Tuple, ast.Set)):
        return node.elts
    return [node] if node is not None else []


def _positive_roles(check):
    if isinstance(check, ast.BoolOp) and isinstance(check.op, ast.Or):
        options = [_positive_roles(item) for item in check.values]
        return {role for option in options for role in option} if all(options) else set()
    if isinstance(check, ast.Attribute):
        if check.attr in {"is_staff", "is_superuser", "is_authenticated"}:
            return {{"is_staff": "Staff", "is_superuser": "Superuser", "is_authenticated": "Signed-in user"}[check.attr]}
    if isinstance(check, ast.Compare) and len(check.ops) == 1 and _name(check.left).endswith((".role", ".user_type")):
        if isinstance(check.ops[0], (ast.Eq, ast.In)):
            return {_label(item) for node in _assignments(check.comparators[0]) if (item := _role_value(node))}
    if isinstance(check, ast.Call) and isinstance(check.func, ast.Attribute) and check.func.attr == "exists":
        lookup = check.func.value
        if isinstance(lookup, ast.Call) and _name(lookup.func).endswith(".groups.filter"):
            return {_label(item) for kw in lookup.keywords if kw.arg in {"name", "name__in"}
                    for node in _assignments(kw.value) if (item := value(node))}
    return set()


def _role_value(node):
    literal = value(node)
    name = _name(node)
    return literal or (name.rsplit(".", 1)[-1].lower() if ".Role." in name else None)


def _permission_branch(node, action):
    for statement in node.body:
        if isinstance(statement, ast.Return):
            return statement.value
        if not isinstance(statement, ast.If):
            continue
        branch = statement
        while isinstance(branch, ast.If):
            test = branch.test
            if (not isinstance(test, ast.Compare) or _name(test.left) != "self.action"
                    or len(test.ops) != 1 or not isinstance(test.ops[0], (ast.Eq, ast.In))):
                return None
            names = {value(item) for item in _assignments(test.comparators[0])}
            if action in names:
                return branch.body[0].value if len(branch.body) == 1 and isinstance(branch.body[0], ast.Return) else None
            branch = branch.orelse[0] if len(branch.orelse) == 1 else None
            if isinstance(branch, ast.Return):
                return branch.value
    return None


def _default_permissions(index):
    for _, _, tree, _ in index.modules.values():
        settings = field(tree, "REST_FRAMEWORK")
        if isinstance(settings, ast.Dict):
            for key, val in zip(settings.keys, settings.values):
                if value(key) == "DEFAULT_PERMISSION_CLASSES":
                    return _assignments(val)
    return []


def _auth_wrapper(index, module, expr):
    resolved = index.symbols.get(index.resolve(module, expr))
    if not resolved or not isinstance(resolved[1], FUNCTION):
        return None
    scope, decorator = resolved
    for wrapper in decorator.body:
        if not isinstance(wrapper, FUNCTION):
            continue
        user = None
        for stmt in wrapper.body:
            if (isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name)
                    and isinstance(stmt.value, ast.Call)
                    and index.resolve(scope, stmt.value.func) == "django.contrib.auth.authenticate"):
                user = stmt.targets[0].id
            elif user and isinstance(stmt, ast.If) and isinstance(stmt.test, ast.Compare):
                test = stmt.test
                if (_name(test.left) == user and len(test.ops) == 1 and isinstance(test.ops[0], ast.Is)
                        and isinstance(test.comparators[0], ast.Constant) and test.comparators[0].value is None
                        and stmt.body and isinstance(stmt.body[-1], (ast.Return, ast.Raise))):
                    return reference(scope[1], stmt)
    return None


def _access(index, module, handler, selected, route, default_permissions):
    evidence, policies, required = [], [], []
    active = [handler] if selected is handler else [handler, selected]
    for node in active:
        tests = []
        for decorator in node.decorator_list:
            func = decorator.func if isinstance(decorator, ast.Call) else decorator
            name = _leaf(func)
            args = decorator.args if isinstance(decorator, ast.Call) else []
            if name == "method_decorator" and args:
                nested = args[0]
                method_name = next((value(kw.value) for kw in decorator.keywords if kw.arg == "name"), None)
                if method_name not in {None, "dispatch", selected.name}:
                    continue
                name = _leaf(nested.func if isinstance(nested, ast.Call) else nested)
                args = nested.args if isinstance(nested, ast.Call) else []
            if name in ROLE_DECORATORS and args:
                roles = {_label(item) for arg in args for part in _assignments(arg) if (item := value(part))}
                tests.append((roles, "Declared role guard", decorator))
            elif name in {"login_required", "staff_member_required"}:
                tests.append(({"Staff" if name == "staff_member_required" else "Signed-in user"}, _label(name), decorator))
            elif name == "permission_required":
                permissions = [item for arg in args for part in _assignments(arg) if (item := value(part))]
                tests.append((set(), ", ".join(permissions) or "Permission required", decorator))
            elif name == "user_passes_test" and args:
                predicate = args[0]
                checks = [predicate.body] if isinstance(predicate, ast.Lambda) else []
                resolved = index.symbols.get(index.resolve(module, predicate))
                if resolved and isinstance(resolved[1], FUNCTION):
                    statements = resolved[1].body
                    if len(statements) == 1 and isinstance(statements[0], ast.Return):
                        checks = [statements[0].value]
                        evidence.append(reference(resolved[0][1], statements[0]))
                roles = _positive_roles(checks[0]) if checks else set()
                tests.append((roles, "User predicate" if roles else "Custom user predicate unresolved", decorator))
            elif name == "permission_classes" and args:
                for part in _assignments(args[0]):
                    tests.append(_drf_permission(index, module, part, route["method"]))
            elif auth_check := _auth_wrapper(index, module, func):
                evidence.append(auth_check)
                tests.append(({"Authenticated user"}, "Django authentication guard", decorator))
        if isinstance(node, ast.ClassDef):
            bases = class_bases(node)
            if "LoginRequiredMixin" in bases:
                tests.append(({"Signed-in user"}, "Login required", node))
            if "PermissionRequiredMixin" in bases:
                tests.append((set(), "Permission required", node))
            if "UserPassesTestMixin" in bases:
                tests.append((set(), "Custom user predicate unresolved", node))
            permission_method = next((item for item in node.body if isinstance(item, FUNCTION) and item.name == "get_permissions"), None)
            parts = _assignments(field(node, "permission_classes"))
            if selected is not node:
                for decorator in selected.decorator_list:
                    if isinstance(decorator, ast.Call) and _leaf(decorator.func) == "action":
                        parts = next((_assignments(kw.value) for kw in decorator.keywords if kw.arg == "permission_classes"), parts)
            if permission_method:
                decision = _permission_branch(permission_method, route["action"])
                if isinstance(decision, (ast.List, ast.Tuple)):
                    parts = decision.elts
                elif not (isinstance(decision, ast.Call) and isinstance(decision.func, ast.Attribute)
                          and decision.func.attr == "get_permissions" and isinstance(decision.func.value, ast.Call)
                          and _leaf(decision.func.value.func) == "super"):
                    parts = []
                    tests.append((set(), "Dynamic permissions unresolved", permission_method))
                evidence.append(reference(module[1], permission_method))
            if not parts and not any("unresolved" in label for _, label, _ in tests) and (
                    route["action"] or bases & DRF_GENERIC.keys() or "APIView" in bases):
                for part in default_permissions:
                    tests.append((_standard_permission(value(part)), "Project default API permission", node))
            tests.extend(_drf_permission(index, module, part, route["method"]) for part in parts)
        else:
            for statement in node.body:
                if (isinstance(statement, ast.If) and isinstance(statement.test, ast.UnaryOp)
                        and isinstance(statement.test.op, ast.Not) and not statement.orelse and statement.body
                        and all(isinstance(item, (ast.Return, ast.Raise)) for item in statement.body)):
                    roles = _positive_roles(statement.test.operand)
                    if roles:
                        tests.append((roles, "Required by view", statement))
        for roles, label, source in tests:
            evidence.append(reference(module[1], source))
            policies.append(label)
            if roles:
                required.append(roles)

    constrained = [roles for roles in required if roles != {"Signed-in user"} and roles != {"Any visitor"}]
    roles = set.intersection(*constrained) if constrained else set().union(*required)
    if len(required) > 1:
        roles.discard("Any visitor")
    if any("unresolved" in policy for policy in policies):
        roles.discard("Any visitor")
    return sorted(roles) or ["Access unresolved"], list(dict.fromkeys(policies)), evidence


def _standard_permission(name):
    role = {"AllowAny": "Any visitor", "IsAuthenticated": "Signed-in user", "IsAdminUser": "Staff"}.get((name or "").split(".")[-1])
    return {role} if role else set()


def _drf_permission(index, module, part, method):
    expr = part.func if isinstance(part, ast.Call) else part
    name = _leaf(expr)
    role = _standard_permission(name)
    permission = index.symbols.get(index.resolve(module, expr))
    if permission and isinstance(permission[1], ast.ClassDef):
        owner, node = permission
        lineage = [(owner, node)]
        for base in node.bases:
            resolved = index.symbols.get(index.resolve(owner, base))
            if resolved and isinstance(resolved[1], ast.ClassDef):
                lineage.append(resolved)
        for _, klass in lineage:
            check = next((item for item in klass.body if isinstance(item, FUNCTION) and item.name == "has_permission"), None)
            if not check:
                continue
            for result in [item.value for item in check.body if isinstance(item, ast.Return)]:
                if isinstance(result, ast.Call) and _leaf(result.func) == "bool" and len(result.args) == 1:
                    result = result.args[0]
                conditions = result.values if isinstance(result, ast.BoolOp) and isinstance(result.op, ast.And) else [result]
                for condition in conditions:
                    if (isinstance(condition, ast.Compare) and len(condition.ops) == 1
                            and isinstance(condition.ops[0], ast.Eq) and _name(condition.left).endswith(".user.role")):
                        choice = condition.comparators[0]
                        raw = _role_value(field(node, "role") if _name(choice) == "self.role" else choice)
                        if raw and (len(check.body) == 1 or method not in {"GET", "HEAD", "OPTIONS"}):
                            return {_label(raw)}, _label(name), part
    if name in {"DjangoModelPermissions", "DjangoObjectPermissions", "IsAuthenticatedOrReadOnly"}:
        return set(), _label(name), part
    return role, _label(name) if role else "Custom permission unresolved", part


def _template_calls(files):
    links = defaultdict(list)
    for path, source in files.items():
        if not path.endswith(".html"):
            continue
        for tag in HTML_TAG.finditer(source):
            url = TEMPLATE_URL.search(tag[0])
            if not url:
                continue
            html_method = re.search(r"""\bmethod\s*=\s*['"](get|post)['"]""", tag[0], re.I)
            method = html_method[1].upper() if html_method else "GET"
            links[(url[2], method)].append({"file_path": path, "start_line": source.count("\n", 0, tag.start()) + 1})
    return links


def _resolve_call(index, module, class_name, call):
    name = _name(call.func)
    if class_name and name.startswith("self."):
        return f"{module[0]}.{class_name}.{name[5:]}"
    return index.resolve(module, call.func)


def _call_steps(index, module, handler, selected, route, tables, files, declared):
    method = route["method"]
    queue = deque([(module, selected, handler.name if isinstance(handler, ast.ClassDef) else None, 0, {})])
    visited, operations, templates, forms, services = set(), [], [], [], []
    models = {item["model_class"]: item for item in tables}
    serializer = index.symbols.get(index.resolve(module, field(handler, "serializer_class"))) if isinstance(handler, ast.ClassDef) else None
    using_framework_handler = selected is handler and isinstance(handler, ast.ClassDef)
    serializer_action = {"create": "create", "update": "update", "partial_update": "update"}.get(route["action"])
    if not serializer_action and method in {"POST", "PUT", "PATCH"}:
        serializer_action = "create" if method == "POST" else "update"
    if using_framework_handler and serializer and serializer_action:
        scope, definition = serializer
        if isinstance(definition, ast.ClassDef):
            hook = next((item for item in definition.body if isinstance(item, FUNCTION) and item.name == serializer_action), None)
            if hook:
                arguments = list(hook.args.posonlyargs) + list(hook.args.args)
                bindings = {arguments[1].arg: declared} if declared and serializer_action == "update" and len(arguments) > 1 else {}
                queue.append((scope, hook, definition.name, 1, bindings))
                services.append(reference(scope[1], hook, f"{scope[0]}.{definition.name}.{hook.name}"))
    while queue and len(visited) < 22:
        current, node, class_name, depth, instances = queue.popleft()
        marker = (current[1], node.lineno)
        if marker in visited:
            continue
        visited.add(marker)
        ref = reference(current[1], node, node.name)
        body = list(method_body(node.body, method)) if isinstance(node, FUNCTION) else []
        statements = ast.Module(body=body)
        operations.extend(_operations(statements, tables, ref))
        serializer_values = {}
        for assignment in (item for item in body if isinstance(item, ast.Assign)):
            if not isinstance(assignment.value, ast.Call) or len(assignment.targets) != 1:
                continue
            variable = _name(assignment.targets[0])
            func = _name(assignment.value.func)
            if declared and variable and current == module:
                if func == "self.get_object":
                    instances[variable] = declared
                elif func == "self.get_serializer":
                    serializer_values[variable] = "UPDATE" if assignment.value.args else "CREATE"
        for call in (item for item in ast.walk(statements) if isinstance(item, ast.Call)):
            name = call.func.attr if isinstance(call.func, ast.Attribute) else _leaf(call.func)
            receiver = _name(call.func.value) if isinstance(call.func, ast.Attribute) else ""
            instance = instances.get(receiver)
            if name in {"save", "delete"} and (instance or (name == "save" and receiver in serializer_values)):
                table = instance or declared
                operations.append({"operation": "DELETE" if name == "delete" else serializer_values.get(receiver, "UPDATE"),
                                   "model": table["model_class"], "table": table["name"], "expression": f"{receiver}.{name}()",
                                   "source": reference(current[1], call), "inferred": True})
            if name in {"get_object_or_404", "get_list_or_404"} and call.args and _leaf(call.args[0]) in models:
                model = models[_leaf(call.args[0])]
                operations.append({"operation": "READ", "model": model["model_class"], "table": model["name"],
                                   "expression": f"{name}({model['model_class']})", "source": reference(current[1], call)})
            if name == "render" and len(call.args) > 1 and (template := value(call.args[1])) and template not in templates:
                templates.append(template)
            target = _resolve_call(index, current, class_name, call)
            resolved = index.symbols.get(target)
            if resolved and isinstance(resolved[1], ast.ClassDef):
                if target.endswith(("Form", "Serializer")) and target not in forms:
                    forms.append(target)
            elif resolved and depth < 3 and isinstance(resolved[1], FUNCTION):
                target_module, target_node = resolved
                if (target_module[1], target_node.lineno) in visited:
                    continue
                parts = target.removeprefix(target_module[0] + ".").split(".")
                params = list(target_node.args.posonlyargs) + list(target_node.args.args)
                if len(parts) > 1 and params and params[0].arg == "self":
                    params = params[1:]
                bindings = {param.arg: instances[_name(arg)] for param, arg in zip(params, call.args) if _name(arg) in instances}
                queue.append((target_module, target_node, parts[0] if len(parts) > 1 else None, depth + 1, bindings))
                step = reference(target_module[1], target_node, target)
                if step not in services:
                    services.append(step)
    declared_template = value(field(handler, "template_name")) if isinstance(handler, ast.ClassDef) else None
    if declared_template and declared_template not in templates:
        templates.append(declared_template)
    template_refs = []
    for template in templates:
        matches = [path for path in files if path.endswith("/" + template) or path == template]
        if len(matches) == 1:
            template_refs.append({"file_path": matches[0], "start_line": 1})
    return operations, template_refs, forms, services


def _model_for(index, module, handler, forms, tables):
    def lookup(expr):
        name = _leaf(expr)
        matches = [table for table in tables if table["model_class"] == name]
        return matches[0] if len(matches) == 1 else None

    if isinstance(handler, ast.ClassDef):
        model = lookup(field(handler, "model"))
        if model:
            return model
        queryset = field(handler, "queryset")
        while isinstance(queryset, ast.Call) and isinstance(queryset.func, ast.Attribute):
            queryset = queryset.func.value
        if isinstance(queryset, ast.Attribute) and queryset.attr == "objects":
            model = lookup(queryset.value)
            if model:
                return model
        for key in ("form_class", "serializer_class"):
            target = index.resolve(module, field(handler, key))
            if target in index.symbols:
                forms.append(target)
    for target in forms:
        form = index.symbols[target][1]
        meta = next((child for child in form.body if isinstance(child, ast.ClassDef) and child.name == "Meta"), None)
        if meta and (model := lookup(field(meta, "model"))):
            return model
    return None


def _dispatch(handler, action, method):
    if isinstance(handler, ast.ClassDef):
        name = action or (method or "").lower()
        return next((child for child in handler.body if isinstance(child, FUNCTION) and child.name == name), handler)
    return handler


def _generic_operation(handler, selected, model, method, action, ref):
    if selected is not handler or not model or not isinstance(handler, ast.ClassDef):
        return None
    bases = class_bases(handler)
    if action or bases & (DJANGO_GENERIC.keys() | DRF_GENERIC.keys()):
        operation = {"GET": "READ", "POST": "CREATE", "PUT": "UPDATE", "PATCH": "UPDATE", "DELETE": "DELETE"}.get(method)
        if method == "POST":
            if "UpdateView" in bases:
                operation = "UPDATE"
            elif "DeleteView" in bases:
                operation = "DELETE"
            elif "FormView" in bases:
                operation = None
        if operation:
            return {"operation": operation, "model": model["model_class"], "table": model["name"],
                    "expression": "Inherited framework handler", "source": ref, "inferred": True}
    return None


def _title(leaf, route_name, action, method, model, template_refs, operations):
    raw = (route_name or leaf).split(":")[-1]
    raw = re.sub(r"(?:_view|_api|ViewSet|APIView|View)$", "", raw)
    words = _words(raw).lower().split()
    if words and all(word in ACTION_VERBS for word in words):
        words = _words(leaf).lower().split()
    verbs = [word for word in words if word in ACTION_VERBS]
    noun = _words(model["model_class"]).lower() if model else " ".join(word for word in words if word not in ACTION_VERBS)
    noun = noun or "record"
    if method == "GET" and template_refs and any(word in {"create", "add", "update", "edit", "book", "delete"} for word in verbs):
        return f"Open {noun} form"
    if action in {"login", "logout"} or (not action and any(item in {"login", "logout"} for item in verbs)):
        return "Sign in" if (action or next(item for item in verbs if item in {"login", "logout"})) == "login" else "Sign out"
    if "list" in verbs and "create" in verbs:
        verb = "Create" if method == "POST" else "List"
    elif method == "DELETE":
        verb = "Delete"
    else:
        verb = ACTION_VERBS.get(action or (verbs[0] if verbs else ""))
    if not verb and operations:
        operation = next((item["operation"] for item in operations if item["operation"] != "READ"), "READ")
        verb = {"CREATE": "Create", "UPDATE": "Update", "DELETE": "Delete", "READ": "View"}.get(operation)
    if not verb and not model and raw:
        return _label(raw)
    return f"{verb or REQUEST_NAMES.get(method, 'Open')} {noun}"


def build_behavior(files, overview):
    index = SourceIndex(files)
    template_links = _template_calls(files)
    routes = list(django_routes(index))
    schema = (extract_orm_models(parsed_files=[(module[1], module[2]) for module in index.modules.values()])
              if routes else {"tables": overview["tables"], "relations": overview.get("relations", [])})
    tables = schema["tables"]
    defaults = _default_permissions(index)
    existing = {(route["path"].rstrip("/"), route["target"]) for route in routes}
    declarations = {(route["target"], route["route_source"]["file_path"], route["route_source"]["start_line"]) for route in routes}
    for endpoint in overview["endpoints"]:
        handler = endpoint["handler"]
        target = handler.get("qualified_name") or ""
        source = endpoint["route_source"]
        declaration = (target, source["file_path"], source.get("start_line"))
        if (endpoint["path"].rstrip("/"), target) not in existing and declaration not in declarations:
            routes.append({**endpoint, "target": target, "action": None, "name": None})
    callers = defaultdict(list)
    for endpoint in overview["endpoints"]:
        callers[(endpoint["path"].rstrip("/"), endpoint["method"])].extend(endpoint["callers"])

    actors, features, actions = {}, {}, []
    for route in routes[:240]:
        method, target = route["method"], route["target"]
        resolved = index.symbols.get(target)
        if not resolved and route.get("handler") and route["handler"]["file_path"] in index.by_path:
            module = index.by_path[route["handler"]["file_path"]]
            handler = _handler_node(module[2], route["handler"].get("start_line"))
            resolved = (module, handler) if handler else None
        if resolved:
            module, handler = resolved
            selected = _dispatch(handler, route["action"], method)
            view = reference(module[1], selected, target if selected is handler else f"{target}.{selected.name}")
            roles, policies, role_evidence = _access(index, module, handler, selected, route, defaults)
            declared = _model_for(index, module, handler, [], tables)
            operations, templates, forms, services = _call_steps(index, module, handler, selected, route, tables, files, declared)
            model = declared or _model_for(index, module, handler, forms, tables)
            if not model:
                primary = next((item for item in operations if item["operation"] != "READ"), operations[0] if operations else {})
                model = next((table for table in tables if table["name"] == primary.get("table")), None)
            generic = _generic_operation(handler, selected, model, method, route["action"], view)
            if generic and not any(item["operation"] == generic["operation"] and item["table"] == generic["table"] for item in operations):
                operations.append(generic)
        else:
            if not route.get("handler"):
                continue
            view, model = route["handler"], None
            roles, policies, role_evidence = ["Access unresolved"], [], []
            operations, templates, forms, services = [], [], [], []

        sources = callers[(route["path"].rstrip("/"), method)] + template_links[(route["name"], method)]
        if method == "POST":
            for template in templates:
                source = files[template["file_path"]]
                for tag in HTML_TAG.finditer(source):
                    if (tag[0].lower().startswith("<form") and re.search(r"""\bmethod\s*=\s*['"]post['"]""", tag[0], re.I)
                            and not re.search(r"\baction\s*=", tag[0], re.I)):
                        sources.append({**template, "start_line": source.count("\n", 0, tag.start()) + 1})
        names = [item for item in PurePosixPath(view["file_path"]).parts[:-1] if item not in {"src", "app", "api", "views", "backend"}]
        primary_group = names[-1] if names else ""
        prefix = next((item for item in route["path"].strip("/").split("/")
                       if re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]*", item) and item not in {"api", "v1", "v2", "new", "create", "edit"}), "")
        feature_name = _collection(model["model_class"]) if model else _label(primary_group or prefix or "Application")
        feature_id = "feature-" + _id(feature_name)
        actor_ids = []
        for role in roles:
            actor_id = "actor-" + _id(role)
            actor_data = actors.setdefault(actor_id, {"id": actor_id, "label": role, "evidence": []})
            for ref in role_evidence:
                if ref not in actor_data["evidence"] and len(actor_data["evidence"]) < 8:
                    actor_data["evidence"].append(ref)
            actor_ids.append(actor_id)
        title = _title(target.split(".")[-1], route["name"], route["action"], method, model, templates, operations)
        derived_verb = next((step["qualified_name"].rsplit(".", 1)[-1].split("_", 1)[0] for step in services
                             if step["qualified_name"].rsplit(".", 1)[-1].startswith("book_")), None)
        if route["action"] == "create" and derived_verb and model:
            title = f"{ACTION_VERBS[derived_verb]} {_words(model['model_class']).lower()}"
        if route["action"] == "list":
            title = "List " + (_words(model["model_class"]).lower() if model else _words(prefix))
        action_id = "action-" + _id(route["path"], method or "", target)
        if any(item["id"] == action_id for item in actions):
            continue
        steps = list({(item["operation"], item["table"]): item for item in reversed(operations)}.values())
        steps.reverse()
        work = [f"{CRUD.get(item['operation'], item['operation'].title())} {_words(item['model']).lower()}" for item in steps]
        if forms and method and method != "GET":
            work.insert(0, "Uses a form or serializer")
        if templates and method == "GET":
            work.insert(0, f"Renders {PurePosixPath(templates[0]['file_path']).name}")
        features.setdefault(feature_id, {"id": feature_id, "label": feature_name, "action_ids": []})["action_ids"].append(action_id)
        actions.append({"id": action_id, "label": title, "feature_id": feature_id, "actor_ids": actor_ids,
                        "method": method, "path": route["path"], "route": route["route_source"], "view": view,
                        "ui": list({(item["file_path"], item.get("start_line")): item for item in sources}.values())[:5],
                        "templates": templates, "services": services[:8], "policies": policies, "role_evidence": role_evidence[:10],
                        "operations": steps[:10], "work": work[:4]})
    writes = {(item["path"], item["view"]["file_path"]): item["feature_id"] for item in actions
              if item["method"] in {"POST", "PATCH", "PUT", "DELETE"} and item["operations"]}
    for item in actions:
        match = writes.get((item["path"], item["view"]["file_path"]))
        if item["method"] == "GET" and item["templates"] and match and match != item["feature_id"]:
            features[item["feature_id"]]["action_ids"].remove(item["id"])
            features[match]["action_ids"].append(item["id"])
            item["feature_id"] = match
    actions.sort(key=lambda item: (item["method"] is None, item["method"] not in {"POST", "PATCH", "PUT", "DELETE"}, item["path"], item["label"]))
    return {"actors": list(actors.values()), "features": [item for item in features.values() if item["action_ids"]], "actions": actions,
            "schema": schema, "limited": len(routes) > 240}
