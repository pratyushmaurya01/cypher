"""Insights pipeline — orchestrates stages 1..8 idempotently."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from cypher.insights.access_detector import detect_access_matrix
from cypher.insights.classify import classify_module
from cypher.insights.db_detector import detect_database
from cypher.insights.orm_extractor import extract_orm_models
from cypher.insights.store import get_insights_record, upsert_insights_record
from cypher.insights.summaries import generate_summaries
from cypher.insights.tour import build_tour

logger = logging.getLogger(__name__)


def run_insights_pipeline(
    repo_root: Path,
    repository_id: str,
    db: Session,
    *,
    version: int = 1,
    routes: list[dict[str, Any]] | None = None,
    llm_client: Any | None = None,
) -> dict[str, Any]:
    """Run all insights stages and persist results. Never raises to caller."""
    stages_done: list[str] = []
    failed_stage: str | None = None
    routes = routes or []

    existing = get_insights_record(db, repository_id)
    existing_hashes = existing.content_hashes if existing else {}
    existing_summaries = existing.summaries if existing else {}

    # Stage 1 & 2: Classify visible Python files
    visible_files: list[dict[str, Any]] = []
    try:
        for py_file in sorted(repo_root.rglob("*.py")):
            rel = py_file.relative_to(repo_root).as_posix()
            cls_info = classify_module(rel)
            if cls_info["layer"] == "test" or "/migrations/" in rel or py_file.name == "__init__.py":
                continue
            visible_files.append({
                "id": f"mod:{rel}",
                "label": py_file.name,
                "path": rel,
                "layer": cls_info["layer"],
                "group": cls_info["group"],
                "importance": 50,
                "content": py_file.read_text(encoding="utf-8", errors="ignore"),
                "symbols": [],
            })
        stages_done.extend(["classify", "score"])
    except Exception as exc:
        logger.warning("Insights classify/score failed: %s", exc)
        failed_stage = "classify"

    # Stage 3: ORM
    orm_data: dict[str, Any] = {"tables": [], "relations": []}
    try:
        orm_data = extract_orm_models(repo_root)
        stages_done.append("orm")
    except Exception as exc:
        logger.warning("Insights orm failed: %s", exc)
        failed_stage = failed_stage or "orm"

    # Stage 4: Database detection
    db_detection: dict[str, Any] = {"engine": "unknown", "family": "unknown", "orm": "unknown", "confidence": "low", "evidence": [], "not_found": [], "migrations": 0, "raw_sql": 0}
    try:
        db_detection = detect_database(repo_root)
        stages_done.append("database")
    except Exception as exc:
        logger.warning("Insights database failed: %s", exc)
        failed_stage = failed_stage or "database"

    # Stage 5: Access matrix
    access_matrix: dict[str, Any] = {"roles": [], "mechanisms": [], "summary": {"roles": 0, "endpoints": 0, "decided": 0, "unknown": 0}, "groups": []}
    try:
        access_matrix = detect_access_matrix(repo_root, routes)
        stages_done.append("access")
    except Exception as exc:
        logger.warning("Insights access failed: %s", exc)
        failed_stage = failed_stage or "access"

    # Stage 6: Flow (computed on-demand from routes + orm_data, mark stage done)
    stages_done.append("flow")

    # Stage 7: Summaries (optional LLM)
    sum_res: dict[str, Any] = {"file_summaries": {}, "content_hashes": {}, "overview": None}
    try:
        sum_res = generate_summaries(
            repo_root.name,
            visible_files,
            db_engine=db_detection.get("engine", "unknown"),
            orm=db_detection.get("orm", "unknown"),
            existing_hashes=existing_hashes,
            existing_summaries=existing_summaries,
            llm_client=llm_client,
        )
        stages_done.append("summaries")
    except Exception as exc:
        logger.warning("Insights summaries failed: %s", exc)
        failed_stage = failed_stage or "summaries"

    # Stage 8: Tour
    tour_data: dict[str, Any] = {"steps": []}
    try:
        tour_data = build_tour(visible_files)
        stages_done.append("tour")
    except Exception as exc:
        logger.warning("Insights tour failed: %s", exc)
        failed_stage = failed_stage or "tour"

    now = datetime.now(timezone.utc)
    stage_status = {
        "stage": "ready" if failed_stage is None else "failed",
        "stages_done": stages_done,
        "stage_running": None,
        "progress": round(len(stages_done) / 8.0, 2),
        "generated_at": now.isoformat(),
        "failed_stage": failed_stage,
    }

    db_blob = {**db_detection, "tables": orm_data["tables"], "relations": orm_data["relations"]}

    upsert_insights_record(
        db,
        repository_id,
        version=version,
        stage_status=stage_status,
        db_detection=db_blob,
        access_matrix=access_matrix,
        overview=sum_res.get("overview"),
        tour=tour_data,
        summaries=sum_res.get("file_summaries"),
        content_hashes=sum_res.get("content_hashes"),
        generated_at=now,
    )
    return stage_status
