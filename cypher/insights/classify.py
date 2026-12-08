"""Stage 1: Deterministic layer classification for modules and classes."""

from __future__ import annotations

from pathlib import PurePosixPath
from typing import Any


def _norm_path(path: str) -> str:
    return path.replace("\\", "/").lstrip("./")


def compute_group(file_path: str) -> str:
    """Return the owning app/package (first meaningful path segment)."""
    norm = _norm_path(file_path)
    parts = [p for p in PurePosixPath(norm).parts if p not in ("", ".")]
    if not parts:
        return "root"
    if len(parts) == 1:
        return PurePosixPath(parts[0]).stem
    # Skip common top-level wrapper folders if present
    if parts[0] in ("src", "app", "backend") and len(parts) > 2:
        return parts[1]
    return parts[0]


def classify_module(
    file_path: str,
    *,
    has_routes: bool = False,
    has_urlpatterns: bool = False,
    has_router_reg: bool = False,
    has_view_class: bool = False,
    has_form_or_serializer: bool = False,
    has_orm_model: bool = False,
    has_celery_task: bool = False,
    imported_by_views: bool = False,
    imports_models: bool = False,
) -> dict[str, Any]:
    """Classify a module into a primary layer with evidence and confidence."""
    norm = _norm_path(file_path).lower()
    name = PurePosixPath(norm).name
    parts = PurePosixPath(norm).parts

    evidence: list[str] = []
    secondary_layers: list[str] = []

    def _result(layer: str, conf: str, reason: str) -> dict[str, Any]:
        evidence.append(reason)
        return {
            "layer": layer,
            "confidence": conf,
            "layer_evidence": evidence,
            "secondary_layers": secondary_layers,
            "group": compute_group(file_path),
        }

    # 1. Test
    if (
        "tests" in parts
        or "test" in parts
        or name.startswith("test_")
        or name.endswith("_test.py")
        or name == "conftest.py"
    ):
        return _result("test", "high", f"test path/filename: {name}")

    # 2. Config
    if (
        name in ("settings.py", "config.py", "wsgi.py", "asgi.py", "manage.py")
        or "settings" in parts
    ):
        return _result("config", "high", f"config filename/path: {name}")

    # 3. URL
    if name == "urls.py" or has_urlpatterns or has_router_reg:
        return _result("url", "high", "URL routing module")

    # 4. View
    if has_routes or has_view_class or name in ("views.py", "viewsets.py"):
        if has_form_or_serializer:
            secondary_layers.append("form")
        return _result("view", "high", "contains route handlers or view classes")

    # 5. Form / Serializer / Schema
    if has_form_or_serializer or name in ("forms.py", "serializers.py", "schemas.py"):
        return _result("form", "high", "contains forms, serializers, or schemas")

    # 6. Model
    if has_orm_model or name == "models.py" or "models" in parts:
        return _result("model", "high", "contains ORM models")

    # 7. Repository / DAO
    if (
        name in ("repository.py", "repositories.py", "dao.py", "crud.py")
        or "repositories" in parts
        or "dao" in parts
    ):
        return _result("repository", "high", f"repository/DAO module: {name}")

    # 8. Service
    if (
        name in ("services.py", "service.py", "usecases.py", "managers.py")
        or "services" in parts
        or "usecases" in parts
        or (imported_by_views and imports_models)
    ):
        conf = "high" if ("service" in norm or "usecase" in norm) else "medium"
        return _result("service", conf, "service/business-logic module")

    # 9. Task
    if has_celery_task or name in ("tasks.py", "celery.py") or "management" in parts:
        return _result("task", "high", "background task or management command")

    # 10. Util (default)
    return _result("util", "medium" if "util" in norm or "helper" in norm else "low", "utility/helper module")
