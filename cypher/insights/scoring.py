"""Stage 2: Deterministic importance scoring and noise hiding."""

from __future__ import annotations

import math
import os
from pathlib import PurePosixPath
from typing import Any

INSIGHTS_IMPORTANCE_THRESHOLD = int(os.getenv("INSIGHTS_IMPORTANCE_THRESHOLD", "3"))


def compute_raw_score(
    *,
    is_route_handler: bool = False,
    is_orm_model: bool = False,
    callers_from_other_folders: int = 0,
    callees_to_other_folders: int = 0,
    lines: int = 1,
) -> float:
    """Compute raw importance score using cross-file facts."""
    return (
        3.0 * (1 if is_route_handler else 0)
        + 3.0 * (1 if is_orm_model else 0)
        + 2.0 * callers_from_other_folders
        + 1.0 * callees_to_other_folders
        + 0.5 * math.log(max(lines, 0) + 1)
    )


def normalize_scores(raw_scores: dict[str, float]) -> dict[str, int]:
    """Normalize raw scores to 0..100 integers."""
    if not raw_scores:
        return {}
    max_val = max(raw_scores.values())
    if max_val <= 0:
        return {k: 0 for k in raw_scores}
    return {k: min(100, max(0, round((v / max_val) * 100))) for k, v in raw_scores.items()}


def determine_hidden_reason(
    *,
    file_path: str,
    name: str = "",
    kind: str = "module",
    lines: int = 10,
    is_route_handler: bool = False,
    is_orm_model: bool = False,
    is_empty_init: bool = False,
    all_callers_same_file: bool = False,
    raw_score: float = 0.0,
    on_path_to_db: bool = False,
    threshold: int = INSIGHTS_IMPORTANCE_THRESHOLD,
) -> str | None:
    """Return hidden_reason in precedence order, or None if visible."""
    norm = file_path.replace("\\", "/").lower()
    parts = PurePosixPath(norm).parts
    fname = PurePosixPath(norm).name

    # 1. test
    if (
        "tests" in parts
        or "test" in parts
        or fname.startswith("test_")
        or fname.endswith("_test.py")
        or fname == "conftest.py"
        or name.startswith("test_")
    ):
        return "test"

    # 2. migration
    if "migrations" in parts or "alembic" in parts:
        return "migration"

    # 3. init_file
    if fname == "__init__.py" and (kind == "module" or is_empty_init):
        return "init_file"

    # 4. admin_boilerplate
    if fname == "admin.py":
        return "admin_boilerplate"

    # 5. dunder
    if name.startswith("__") and name.endswith("__") and name != "__init__":
        return "dunder"

    # 6. trivial_function
    if (
        kind == "function"
        and lines <= 5
        and all_callers_same_file
        and not is_route_handler
        and not is_orm_model
    ):
        return "trivial_function"

    # Visibility check: visible if score >= threshold OR on_path_to_db
    if raw_score < threshold and not on_path_to_db and kind == "function":
        return "trivial_function"

    return None
