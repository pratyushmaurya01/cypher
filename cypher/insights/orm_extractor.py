"""Stage 3: Deterministic ORM model, field, FK, and READS/WRITES extraction."""

from __future__ import annotations

import ast
from collections import Counter
from pathlib import Path, PurePosixPath
from typing import Any

from cypher.insights.http_routes import _aliases, _module_name, _resolve

DJANGO_FIELD_TYPES: dict[str, str] = {
    "CharField": "str",
    "TextField": "text",
    "EmailField": "str",
    "SlugField": "str",
    "URLField": "str",
    "UUIDField": "uuid",
    "IntegerField": "int",
    "BigIntegerField": "int",
    "SmallIntegerField": "int",
    "PositiveIntegerField": "int",
    "AutoField": "int",
    "BigAutoField": "int",
    "FloatField": "float",
    "DecimalField": "decimal",
    "BooleanField": "bool",
    "DateField": "date",
    "DateTimeField": "datetime",
    "TimeField": "time",
    "JSONField": "json",
    "FileField": "str",
    "ImageField": "str",
}

FK_FIELDS = {"ForeignKey", "OneToOneField", "ManyToManyField"}

WRITE_METHODS = {"create", "get_or_create", "update_or_create", "update", "bulk_create", "save", "delete", "add", "commit"}
READ_METHODS = {"filter", "get", "all", "exclude", "select_related", "prefetch_related", "values", "values_list", "count", "exists", "first", "last", "query"}


def _rel_path(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def _app_label_from_path(rel_path: str) -> str:
    parts = PurePosixPath(rel_path).parts
    if "models" in parts[:-1]:
        model_directory = len(parts) - 1 - parts[::-1].index("models")
        return parts[model_directory - 1] if model_directory else "app"
    return parts[-2] if len(parts) > 1 else "app"


def _get_call_name(node: ast.AST) -> str | None:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        return node.attr
    return None


def _extract_kwarg_bool(call: ast.Call, name: str, default: bool = False) -> bool:
    for kw in call.keywords:
        if kw.arg == name and isinstance(kw.value, ast.Constant) and isinstance(kw.value.value, bool):
            return kw.value.value
    return default


def _extract_fk_target(call: ast.Call) -> str | None:
    if not call.args:
        for kw in call.keywords:
            if kw.arg == "to":
                arg = kw.value
                break
        else:
            return None
    else:
        arg = call.args[0]

    if isinstance(arg, ast.Constant) and isinstance(arg.value, str):
        return arg.value
    if isinstance(arg, ast.Name):
        return arg.id
    if isinstance(arg, ast.Attribute):
        # e.g. settings.AUTH_USER_MODEL
        if arg.attr == "AUTH_USER_MODEL":
            return "AUTH_USER_MODEL"
        return arg.attr
    return None


def _meta_values(node):
    meta = next((item for item in node.body if isinstance(item, ast.ClassDef) and item.name == "Meta"), None)
    return {target.id: item.value.value for item in meta.body
            if isinstance(item, ast.Assign) and isinstance(item.value, ast.Constant)
            for target in item.targets if isinstance(target, ast.Name)} if meta else {}


def extract_orm_models(repo_root: Path | None = None, *, parsed_files=None) -> dict[str, Any]:
    """Extract ORM tables, fields, relations, and function READS/WRITES."""
    tables: list[dict[str, Any]] = []
    model_to_table: dict[str, str] = {}
    short_model_counts: Counter[str] = Counter()
    raw_relations: list[dict[str, Any]] = []

    if parsed_files is None:
        parsed_files = []
        for py_file in sorted(repo_root.rglob("*.py")) if repo_root else []:
            rel = _rel_path(py_file, repo_root)
            if "/migrations/" in rel or rel.startswith("migrations/"):
                continue
            try:
                tree = ast.parse(py_file.read_text(encoding="utf-8", errors="ignore"), filename=rel)
                parsed_files.append((rel, tree))
            except (OSError, SyntaxError, ValueError, RecursionError):
                continue
    aliases = {rel: _aliases(tree, _module_name(rel), rel.endswith("__init__.py")) for rel, tree in parsed_files}
    classes = {f"{_module_name(rel)}.{node.name}": (rel, node) for rel, tree in parsed_files
               for node in tree.body if isinstance(node, ast.ClassDef)}

    def django_lineage(rel, node, visited):
        key = (rel, node.name)
        if key in visited or len(visited) >= 12:
            return False, []
        inherits = False
        abstract = []
        for base in node.bases:
            name = _resolve(base, _module_name(rel), aliases[rel])
            if name in {"django.db.models.Model", "django.db.models.base.Model",
                        "django.contrib.auth.models.AbstractUser", "django.contrib.auth.models.AbstractBaseUser",
                        "django.contrib.auth.base_user.AbstractBaseUser"}:
                inherits = True
            parent = classes.get(name)
            if parent:
                ancestor, fields = django_lineage(*parent, (*visited, key))
                inherits |= ancestor
                if ancestor and _meta_values(parent[1]).get("abstract") is True:
                    abstract.extend([*fields, parent])
        return inherits, abstract

    # Pass 1: Extract models and tables
    auth_models = {
        stmt.value.value for _, tree in parsed_files for stmt in tree.body
        if isinstance(stmt, ast.Assign) and isinstance(stmt.value, ast.Constant) and isinstance(stmt.value.value, str)
        and any(isinstance(target, ast.Name) and target.id == "AUTH_USER_MODEL" for target in stmt.targets)
    }
    for rel, tree in parsed_files:
        for node in ast.walk(tree):
            if not isinstance(node, ast.ClassDef):
                continue
            bases = [_get_call_name(b) or "" for b in node.bases]
            is_django, inherited = django_lineage(rel, node, ())
            is_sa = any(b in ("Base", "DeclarativeBase", "SQLModel") for b in bases)
            if not (is_django or is_sa):
                continue
            meta_assignments = _meta_values(node)
            if meta_assignments.get("abstract") is True or meta_assignments.get("proxy") is True:
                continue
            app_label = meta_assignments.get("app_label") or _app_label_from_path(rel)

            table_name = f"{app_label}_{node.name.lower()}"
            fields: list[dict[str, Any]] = []
            has_pk = False

            own_fields = {t.id for stmt in node.body if isinstance(stmt, ast.Assign)
                          for t in stmt.targets if isinstance(t, ast.Name)}
            inherited_fields = {}
            for source_path, parent in inherited:
                for stmt in parent.body:
                    if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name):
                        inherited_fields[stmt.targets[0].id] = (source_path, stmt)
            statements = [(source_path, stmt) for name, (source_path, stmt) in inherited_fields.items() if name not in own_fields]
            for source_path, stmt in [*statements, *((rel, stmt) for stmt in node.body)]:
                # Check Meta.db_table or __tablename__
                if isinstance(stmt, ast.ClassDef) and stmt.name == "Meta":
                    for m_stmt in stmt.body:
                        if isinstance(m_stmt, ast.Assign):
                            for t in m_stmt.targets:
                                if isinstance(t, ast.Name) and t.id == "db_table" and isinstance(m_stmt.value, ast.Constant):
                                    table_name = str(m_stmt.value.value)
                elif isinstance(stmt, ast.Assign):
                    for t in stmt.targets:
                        if isinstance(t, ast.Name) and t.id == "__tablename__" and isinstance(stmt.value, ast.Constant):
                            table_name = str(stmt.value.value)

                    if len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name) and isinstance(stmt.value, ast.Call):
                        fname = stmt.targets[0].id
                        call_name = _get_call_name(stmt.value.func)
                        if not call_name:
                            continue

                        if call_name in FK_FIELDS:
                            target_model = _extract_fk_target(stmt.value)
                            target_expr = stmt.value.args[0] if stmt.value.args else next((kw.value for kw in stmt.value.keywords if kw.arg == "to"), None)
                            resolved = _resolve(target_expr, _module_name(source_path), aliases[source_path])
                            if resolved == "django.contrib.auth.models.User":
                                target_model = "auth.User"
                            nullable = _extract_kwarg_bool(stmt.value, "null", False)
                            cardinality = "one_to_one" if call_name == "OneToOneField" else (
                                "many_to_many" if call_name == "ManyToManyField" else "many_to_one"
                            )
                            col_name = fname if call_name == "ManyToManyField" else f"{fname}_id"
                            fields.append({
                                "name": col_name,
                                "type": "int",
                                "pk": False,
                                "fk_to": target_model,
                                "nullable": nullable,
                                "unique": call_name == "OneToOneField",
                            })
                            if target_model:
                                raw_relations.append({
                                    "from_table": f"tbl:{table_name}",
                                    "from_field": col_name,
                                    "target_model": (f"{app_label}.{node.name}" if target_model == "self" else target_model),
                                    "source_app": app_label,
                                    "cardinality": cardinality,
                                    "to_field": next((kw.value.value for kw in stmt.value.keywords if kw.arg == "to_field"
                                                      and isinstance(kw.value, ast.Constant) and isinstance(kw.value.value, str)), None),
                                    "source": {"file_path": source_path, "start_line": stmt.lineno},
                                })
                        elif call_name in DJANGO_FIELD_TYPES or call_name in ("Column", "mapped_column"):
                            pk = _extract_kwarg_bool(stmt.value, "primary_key", False)
                            if pk:
                                has_pk = True
                            nullable = _extract_kwarg_bool(stmt.value, "null", False)
                            unique = _extract_kwarg_bool(stmt.value, "unique", False)
                            ftype = DJANGO_FIELD_TYPES.get(call_name, "any")
                            fields.append({
                                "name": fname,
                                "type": ftype,
                                "pk": pk,
                                "fk_to": None,
                                "nullable": nullable,
                                "unique": unique,
                            })

            if not has_pk:
                fields.insert(0, {"name": "id", "type": "int", "pk": True, "fk_to": None, "nullable": False, "unique": True})

            tbl_id = f"tbl:{table_name}"
            model_to_table[node.name] = tbl_id
            short_model_counts[node.name] += 1
            model_to_table[f"{app_label}.{node.name}"] = tbl_id
            tables.append({
                "id": tbl_id,
                "name": table_name,
                "model_class": node.name,
                "node_id": f"cls:{rel}:{node.name}",
                "file_path": rel,
                "start_line": node.lineno,
                "end_line": getattr(node, "end_lineno", node.lineno),
                "fields": fields,
                "written_by": [],
                "read_by": [],
                "referenced_by": [],
            })

    # Resolve FK target_model -> tbl_id
    if any(rel["target_model"] == "auth.User" or (rel["target_model"] == "AUTH_USER_MODEL" and not auth_models)
           for rel in raw_relations) and "auth.User" not in model_to_table:
        origin = next(rel["source"] for rel in raw_relations if rel["target_model"] == "auth.User"
                      or (rel["target_model"] == "AUTH_USER_MODEL" and not auth_models))
        model_to_table["auth.User"] = "tbl:auth_user"
        tables.append({"id": "tbl:auth_user", "name": "auth_user", "model_class": "User",
                       "node_id": "cls:django.contrib.auth.models.User", "external": True, **origin,
                       "fields": [{"name": "id", "type": "int", "pk": True, "fk_to": None, "nullable": False, "unique": True}],
                       "written_by": [], "read_by": [], "referenced_by": []})
    relations: list[dict[str, Any]] = []
    tbl_by_id = {t["id"]: t for t in tables}
    for rel_item in raw_relations:
        target = rel_item["target_model"]
        if target == "AUTH_USER_MODEL":
            target = next(iter(auth_models)) if len(auth_models) == 1 else "auth.User"
        if "." in target:
            to_tbl = model_to_table.get(target)
        else:
            to_tbl = model_to_table.get(f"{rel_item['source_app']}.{target}")
            if not to_tbl and short_model_counts[target] == 1:
                to_tbl = model_to_table.get(target)
        if to_tbl and to_tbl in tbl_by_id:
            target_field = rel_item["to_field"] or next((field["name"] for field in tbl_by_id[to_tbl]["fields"] if field["pk"]), "id")
            relations.append({
                "from_table": rel_item["from_table"],
                "from_field": rel_item["from_field"],
                "to_table": to_tbl,
                "to_field": target_field,
                "cardinality": rel_item["cardinality"],
            })
            if rel_item["from_table"] not in tbl_by_id[to_tbl]["referenced_by"]:
                tbl_by_id[to_tbl]["referenced_by"].append(rel_item["from_table"])
            # Update fk_to on the field
            src_tbl = tbl_by_id.get(rel_item["from_table"])
            if src_tbl:
                for f in src_tbl["fields"]:
                    if f["name"] == rel_item["from_field"]:
                        f["fk_to"] = f"{to_tbl}.{target_field}"

    # Pass 2: Detect READS / WRITES in functions
    for rel, tree in parsed_files:
        mod_qname = rel.replace("/", ".").removesuffix(".py")
        for node in ast.walk(tree):
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            qname = f"{mod_qname}.{node.name}"
            ref = {"qualified_name": qname, "file_path": rel, "start_line": node.lineno}
            for sub in ast.walk(node):
                if isinstance(sub, ast.Call) and isinstance(sub.func, ast.Attribute):
                    method = sub.func.attr
                    if method not in WRITE_METHODS and method not in READ_METHODS:
                        continue
                    # Try to find Model.objects.<method>
                    val = sub.func.value
                    model_name = None
                    if isinstance(val, ast.Attribute) and val.attr == "objects" and isinstance(val.value, ast.Name):
                        model_name = val.value.id
                    if model_name and model_name in model_to_table:
                        tbl = tbl_by_id[model_to_table[model_name]]
                        if method in WRITE_METHODS:
                            if ref not in tbl["written_by"]:
                                tbl["written_by"].append(ref)
                        else:
                            if ref not in tbl["read_by"]:
                                tbl["read_by"].append(ref)

    return {"tables": tables, "relations": relations}
