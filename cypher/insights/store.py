"""Persistence and in-memory caching for RepositoryInsights."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from cypher.db.models import RepositoryInsights

# In-memory response cache keyed by (repository_id, version, key)
_RESPONSE_CACHE: dict[tuple[str, int, str], Any] = {}


def get_cached_response(repository_id: str, version: int, key: str) -> Any | None:
    return _RESPONSE_CACHE.get((repository_id, version, key))


def set_cached_response(repository_id: str, version: int, key: str, value: Any) -> None:
    _RESPONSE_CACHE[(repository_id, version, key)] = value


def invalidate_cache(repository_id: str) -> None:
    keys = [k for k in _RESPONSE_CACHE if k[0] == repository_id]
    for k in keys:
        _RESPONSE_CACHE.pop(k, None)


def get_insights_record(db: Session, repository_id: str) -> RepositoryInsights | None:
    return (
        db.query(RepositoryInsights)
        .filter(RepositoryInsights.repository_id == repository_id)
        .first()
    )


def upsert_insights_record(
    db: Session,
    repository_id: str,
    *,
    version: int = 1,
    stage_status: dict[str, Any] | None = None,
    db_detection: dict[str, Any] | None = None,
    access_matrix: dict[str, Any] | None = None,
    overview: dict[str, Any] | None = None,
    tour: dict[str, Any] | None = None,
    summaries: dict[str, Any] | None = None,
    content_hashes: dict[str, Any] | None = None,
    generated_at: datetime | None = None,
) -> RepositoryInsights:
    record = get_insights_record(db, repository_id)
    if record is None:
        record = RepositoryInsights(
            repository_id=repository_id,
            version=version,
        )
        db.add(record)

    record.version = version
    if stage_status is not None:
        record.stage_status = stage_status
    if db_detection is not None:
        record.db_detection = db_detection
    if access_matrix is not None:
        record.access_matrix = access_matrix
    if overview is not None:
        record.overview = overview
    if tour is not None:
        record.tour = tour
    if summaries is not None:
        record.summaries = summaries
    if content_hashes is not None:
        record.content_hashes = content_hashes
    if generated_at is not None:
        record.generated_at = generated_at
    elif record.generated_at is None:
        record.generated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(record)
    invalidate_cache(repository_id)
    return record


def delete_insights_record(db: Session, repository_id: str) -> None:
    record = get_insights_record(db, repository_id)
    if record is not None:
        db.delete(record)
        db.commit()
    invalidate_cache(repository_id)
