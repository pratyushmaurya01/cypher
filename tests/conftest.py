"""Keep application-lifespan tests away from the developer's services."""

import pytest

from cypher.config import get_settings
from cypher.db import session
from cypher.graph.neo4j_client import Neo4jClient
from cypher.insights.store import _RESPONSE_CACHE


@pytest.fixture(autouse=True)
def isolated_application_services(tmp_path, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{(tmp_path / 'application.db').as_posix()}")
    monkeypatch.setattr(settings, "storage_dir", str(tmp_path / "repositories"))
    monkeypatch.setattr(settings, "chroma_persist_dir", str(tmp_path / "chroma"))
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "app_env", "development")
    monkeypatch.setattr(settings, "allow_anonymous_dev_access", True)
    monkeypatch.setattr(session, "_engine", None)
    monkeypatch.setattr(session, "_session_factory", None)
    monkeypatch.setattr(Neo4jClient, "connect", lambda self: None)
    _RESPONSE_CACHE.clear()
    yield
    _RESPONSE_CACHE.clear()
    if session._engine is not None:
        session._engine.dispose()
