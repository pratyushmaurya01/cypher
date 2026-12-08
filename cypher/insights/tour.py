"""Stage 8: Deterministic reading-order tour."""

from __future__ import annotations

from typing import Any

TOUR_ORDER = [
    ("config", "Configuration & entry points", "Sets up application settings, database, and middleware."),
    ("url", "URL routing", "Maps incoming HTTP paths to view handlers."),
    ("view", "Views & request handlers", "Handles HTTP requests, validates input, and returns responses."),
    ("form", "Forms & schemas", "Validates and serializes request/response payloads."),
    ("service", "Service layer", "Implements core business logic and orchestrates models."),
    ("model", "Data models", "Defines database tables, fields, and relationships."),
    ("test", "Tests", "Verifies behaviour and edge cases."),
]


def build_tour(visible_files: list[dict[str, Any]]) -> dict[str, Any]:
    """Build deterministic reading-order tour from classified files."""
    by_layer: dict[str, list[dict[str, Any]]] = {}
    for f in visible_files:
        by_layer.setdefault(f.get("layer", "util"), []).append(f)

    steps: list[dict[str, Any]] = []
    order = 1
    for layer, title, why in TOUR_ORDER:
        candidates = sorted(
            by_layer.get(layer, []),
            key=lambda x: x.get("importance", 0),
            reverse=True,
        )
        if not candidates:
            continue
        top = candidates[0]
        steps.append({
            "order": order,
            "title": title,
            "narration": None,
            "view": "map",
            "node_ids": [top["id"]],
            "file_path": top["path"],
            "why": why,
            "generated_by": None,
        })
        order += 1

    return {"steps": steps}
