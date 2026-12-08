"""Stage 7: Optional LLM summaries with content-hash caching and static fallback."""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timezone
from typing import Any

logger = logging.getLogger(__name__)


def compute_content_hash(file_content: str, layer: str, symbols: list[str]) -> str:
    payload = f"{layer}|{'|'.join(sorted(symbols))}|{file_content}"
    return hashlib.sha256(payload.encode("utf-8", errors="ignore")).hexdigest()


def generate_summaries(
    repo_name: str,
    visible_files: list[dict[str, Any]],
    *,
    db_engine: str = "unknown",
    orm: str = "unknown",
    existing_hashes: dict[str, str] | None = None,
    existing_summaries: dict[str, Any] | None = None,
    llm_client: Any | None = None,
) -> dict[str, Any]:
    """Generate file summaries and repo overview. Never raises on LLM failure."""
    existing_hashes = existing_hashes or {}
    existing_summaries = existing_summaries or {}
    file_summaries: dict[str, str] = {}
    new_hashes: dict[str, str] = {}

    for f in visible_files:
        path = f["path"]
        chash = compute_content_hash(f.get("content", ""), f.get("layer", "util"), f.get("symbols", []))
        new_hashes[path] = chash
        if existing_hashes.get(path) == chash and path in existing_summaries:
            file_summaries[path] = existing_summaries[path]
        elif llm_client is not None:
            # Optional LLM call; fall back to None on any error
            try:
                prompt = (
                    f"Describe what {path} (layer: {f.get('layer')}) does in <= 25 words. "
                    f"Symbols: {', '.join(f.get('symbols', [])[:20])}. "
                    "Do not invent behaviour not in the symbols."
                )
                resp = llm_client.generate(prompt)
                if isinstance(resp, str) and resp.strip():
                    file_summaries[path] = " ".join(resp.strip().split()[:25])
            except Exception as exc:
                logger.warning("LLM summary failed for %s: %s", path, exc)

    tech_stack: list[dict[str, str]] = []
    if orm != "unknown":
        tech_stack.append({"name": orm.title(), "kind": "framework"})
    if db_engine != "unknown":
        tech_stack.append({"name": db_engine.title(), "kind": "database"})

    folders_seen: dict[str, str] = {}
    for f in visible_files:
        grp = f.get("group") or "root"
        folder_path = f"{grp}/"
        if folder_path not in folders_seen:
            folders_seen[folder_path] = f"Contains {grp} modules."

    overview = {
        "title": repo_name,
        "one_liner": f"{repo_name} codebase with {len(visible_files)} core modules.",
        "tech_stack": tech_stack,
        "entry_points": [
            {"label": f["label"], "file_path": f["path"], "line": 1}
            for f in visible_files
            if f.get("layer") in ("config", "url")
        ][:5],
        "folders": [{"path": k, "summary": v} for k, v in sorted(folders_seen.items())],
        "generated_by": "llm" if (llm_client is not None and file_summaries) else "static",
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

    return {
        "file_summaries": file_summaries,
        "content_hashes": new_hashes,
        "overview": overview,
        "skipped": llm_client is None,
    }
