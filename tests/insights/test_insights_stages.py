"""Unit and API tests for the insights layer."""

from __future__ import annotations

from pathlib import Path

from cypher.insights.access_detector import detect_access_matrix
from cypher.insights.classify import classify_module
from cypher.insights.db_detector import detect_database
from cypher.insights.flow_tracer import trace_route_flow
from cypher.insights.orm_extractor import extract_orm_models
from cypher.insights.scoring import compute_raw_score, determine_hidden_reason
from cypher.insights.summaries import generate_summaries
from cypher.insights.tour import build_tour


def test_classify_module_layers():
    assert classify_module("appointments/tests/test_views.py")["layer"] == "test"
    assert classify_module("hospital/settings.py")["layer"] == "config"
    assert classify_module("appointments/urls.py")["layer"] == "url"
    assert classify_module("appointments/views.py", has_routes=True)["layer"] == "view"
    assert classify_module("appointments/forms.py")["layer"] == "form"
    assert classify_module("appointments/models.py", has_orm_model=True)["layer"] == "model"
    assert classify_module("appointments/services.py")["layer"] == "service"
    assert classify_module("appointments/repository.py")["layer"] == "repository"


def test_scoring_and_hiding():
    s1 = compute_raw_score(is_route_handler=True, callers_from_other_folders=2, lines=30)
    assert s1 > 3.0
    assert determine_hidden_reason(file_path="tests/test_a.py", name="test_x") == "test"
    assert determine_hidden_reason(file_path="app/migrations/0001_initial.py", name="Migration") == "migration"
    assert determine_hidden_reason(file_path="app/__init__.py", name="__init__", kind="module") == "init_file"
    assert determine_hidden_reason(file_path="app/admin.py", name="admin.py") == "admin_boilerplate"
    assert determine_hidden_reason(file_path="app/views.py", name="helper", kind="function", lines=3, all_callers_same_file=True) == "trivial_function"
    assert determine_hidden_reason(file_path="app/views.py", name="book", kind="function", lines=25, is_route_handler=True, raw_score=s1) is None


def test_orm_and_db_detection(tmp_path: Path):
    (tmp_path / "requirements.txt").write_text("django>=4.2\npsycopg2-binary==2.9.9\n", encoding="utf-8")
    app = tmp_path / "appointments"
    app.mkdir()
    (app / "models.py").write_text(
        "from django.db import models\n"
        "class Doctor(models.Model):\n"
        "    name = models.CharField(max_length=100)\n"
        "class Appointment(models.Model):\n"
        "    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE)\n"
        "    slot = models.DateTimeField()\n",
        encoding="utf-8",
    )
    orm = extract_orm_models(tmp_path)
    assert len(orm["tables"]) == 2
    assert len(orm["relations"]) == 1
    assert orm["relations"][0]["cardinality"] == "many_to_one"

    db = detect_database(tmp_path)
    assert db["engine"] == "postgresql"
    assert db["family"] == "rdbms"
    assert "mongodb" in db["not_found"]
    assert "redis" in db["not_found"]


def test_access_flow_summaries_tour(tmp_path: Path):
    app = tmp_path / "appointments"
    app.mkdir()
    (app / "views.py").write_text(
        "from django.contrib.auth.decorators import login_required\n"
        "@login_required\n"
        "def book(request):\n"
        "    return {}\n",
        encoding="utf-8",
    )
    routes = [{"route_id": "rt:POST:/book/", "method": "POST", "path": "/book/", "app": "appointments", "handler": "appointments.views.book", "handler_file": "appointments/views.py"}]
    access = detect_access_matrix(tmp_path, routes)
    assert access["summary"]["decided"] == 1
    assert access["groups"][0]["routes"][0]["allowed"]["anonymous"] == "no"

    flow = trace_route_flow(routes[0], db_engine="postgresql")
    assert flow["steps"][0]["kind"] == "client"
    assert flow["steps"][1]["kind"] == "view"

    sums = generate_summaries("sample", [{"id": "mod:appointments/views.py", "label": "views.py", "path": "appointments/views.py", "layer": "view", "group": "appointments", "content": "", "symbols": []}], llm_client=None)
    assert sums["skipped"] is True
    assert sums["overview"]["generated_by"] == "static"

    tour = build_tour([{"id": "mod:appointments/views.py", "path": "appointments/views.py", "layer": "view", "importance": 80}])
    assert len(tour["steps"]) == 1
