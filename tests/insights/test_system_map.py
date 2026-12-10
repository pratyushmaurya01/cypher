from pathlib import Path

from cypher.analyzer.engine import analyze_repository
from cypher.graph.graph_builder import GraphBuilder
from cypher.insights.db_detector import detect_database
from cypher.insights.orm_extractor import extract_orm_models
from cypher.insights.system_map import build_system_map, build_system_map_detail
from cypher.main import create_app


class GraphFixture:
    """Expose the query row shapes using the real analyzer and graph builder."""

    def __init__(self, root):
        payload = GraphBuilder().build_payload(analyze_repository(root), repository_id="test")
        self.modules = payload["nodes"]["modules"]
        self.nodes = {node["id"]: node for nodes in payload["nodes"].values() for node in nodes}
        self.relationships = payload["relationships"]

    def execute_query(self, query, params):
        assert params["rid"] == "test"
        if "AS prefixes" in query:
            routes = []
            for edge in self.relationships["ROUTES_TO"]:
                source = self.nodes[edge["source_id"]]
                handler = self.nodes[edge["target_id"]]
                props = edge["properties"]
                prefixes = [
                    [include["properties"]["route"]] for include in self.relationships["INCLUDES"]
                    if include["target_id"] == source["id"] and include["properties"]["method"] == "django_include"
                ]
                routes.append({
                    "id": props["id"], "path": props["route"], "methods": props["http_methods"],
                    "resolver": props["method"], "prefixes": prefixes,
                    "url_file": source["file_path"], "url_line": props["line"],
                    "handler_id": handler["id"], "handler": handler["qualified_name"],
                    "handler_file": handler["file_path"], "start_line": handler["line"],
                    "end_line": handler["end_line"],
                })
            return routes
        if "AS depth" in query:
            seen = {params["handler"]}
            targets = set(seen)
            refs = []
            for _ in range(4):
                targets = {
                    edge["target_id"] for kind in ["CALLS", "DEFINES_METHOD"]
                    for edge in self.relationships[kind] if edge["source_id"] in targets
                } - seen
                seen.update(targets)
                for node_id in sorted(targets):
                    node = self.nodes[node_id]
                    if not node["is_external"]:
                        refs.append({
                            "file_path": node["file_path"], "qualified_name": node["qualified_name"],
                            "start_line": node["line"], "end_line": node.get("end_line"),
                        })
            return refs
        if "AS src" in query:
            return [{"src": self.nodes[e["source_id"]]["file_path"], "dst": self.nodes[e["target_id"]]["file_path"]}
                    for e in self.relationships["CALLS"]]
        assert "MATCH (m:Module" in query
        return self.modules


def _write(root: Path, name: str, source: str):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(source, encoding="utf-8")


def test_django_notes_has_real_routes_and_follows_calls_to_orm(tmp_path):
    _write(tmp_path, "settings.py", 'DATABASES={"default":{"ENGINE":"django.db.backends.sqlite3"}}\n')
    _write(tmp_path, "urls.py", 'from django.urls import include, path\nurlpatterns=[path("api/", include("notes.urls"))]\n')
    _write(tmp_path, "notes/__init__.py", "")
    _write(tmp_path, "notes/urls.py", 'from django.urls import path\nfrom .views import create_note\nurlpatterns=[path("notes/", create_note)]\n')
    _write(tmp_path, "notes/models.py", 'from django.db import models\nclass Note(models.Model):\n    title = models.CharField(max_length=100)\n')
    _write(tmp_path, "notes/views.py",
           'from django.views.decorators.http import require_POST\nfrom django.http import JsonResponse\n'
           'from .services import create\n'
           '@require_POST\ndef create_note(request):\n    title = request.POST.get("title")\n'
           '    note = create()\n    return JsonResponse({"id": note.pk}, status=201)\n')
    _write(tmp_path, "notes/services.py",
           'from .models import Note\ndef create():\n    Note.objects.filter(title="fixture").first()\n'
           '    return Note.objects.create(title="fixture")\n')
    _write(tmp_path, "package.json", '{"dependencies":{"react":"*"}}')

    client = GraphFixture(tmp_path)
    db = {**detect_database(tmp_path), **extract_orm_models(tmp_path)}
    overview = build_system_map(client, "test", db, tmp_path)
    assert overview["frameworks"] == ["Django"]
    assert overview["database"]["engine"] == "sqlite"
    assert not overview["frontend"]["files"]
    assert not overview["frontend"]["unresolved_calls"]
    endpoint, = overview["endpoints"]
    assert (endpoint["method"], endpoint["path"]) == ("POST", "/api/notes/")
    assert endpoint["route_source"]["file_path"] == "notes/urls.py"
    detail = build_system_map_detail(client, "test", overview, endpoint, tmp_path)
    assert {op["operation"] for op in detail["operations"]} == {"READ", "CREATE"}
    assert {op["table"] for op in detail["operations"]} == {"notes_note"}
    assert all(op["source"]["file_path"] == "notes/services.py" for op in detail["operations"])
    assert detail["request_fields"] == [{"name": "title", "type": "Unresolved", "location": "Form"}]
    assert detail["response_fields"] == [{"name": "id", "type": "Unresolved"}]
    assert detail["response_status"] == 201


def test_full_stack_matches_literal_calls_and_keeps_unknowns(tmp_path):
    _write(tmp_path, "main.py",
           'from fastapi import FastAPI\nfrom pydantic import BaseModel\napp = FastAPI()\n'
           'class Note(BaseModel):\n    title: str\n'
           '@app.post("/api/notes/{note_id}", response_model=Note, status_code=201)\n'
           'def create(note_id: int, note: Note):\n    return note\n')
    _write(tmp_path, "frontend/package.json", '{"dependencies":{"react":"*"},"devDependencies":{"vite":"*"}}')
    _write(tmp_path, "frontend/Notes.tsx",
           'export function submit(id: number) {\n'
           '  // fetch("/ignored")\n'
           '  fetch(`/api/notes/${id}`, {method: "POST"});\n'
           '  fetch("/api/notes/1");\n'
           '}\n')

    client = GraphFixture(tmp_path)
    overview = build_system_map(client, "test", {}, tmp_path)
    assert overview["frameworks"] == ["FastAPI"]
    assert overview["frontend"]["technologies"] == ["React", "Vite"]
    assert len(overview["frontend"]["unresolved_calls"]) == 1
    assert overview["database"] is None
    endpoint, = overview["endpoints"]
    caller, = endpoint["callers"]
    assert caller["start_line"] == 3
    detail = build_system_map_detail(client, "test", overview, endpoint, tmp_path)
    assert detail["path_parameters"] == ["note_id"]
    assert {field["name"]: field["location"] for field in detail["request_fields"]} == {
        "note_id": "Path", "note.title": "Body",
    }
    assert detail["response_fields"] == [{"name": "title", "type": "str"}]
    assert detail["response_status"] == 201


def test_same_analysis_has_independent_graph_ids_per_repository(tmp_path):
    _write(tmp_path, "module.py", "def helper():\n    return True\n\ndef main():\n    return helper()\n")
    analysis = analyze_repository(tmp_path)
    builder = GraphBuilder()
    first = builder.build_payload(analysis, repository_id="first")
    second = builder.build_payload(analysis, repository_id="second")
    ids = lambda payload: {node["id"] for nodes in payload["nodes"].values() for node in nodes}
    assert ids(first).isdisjoint(ids(second))
    for payload in (first, second):
        calls = payload["relationships"]["CALLS"]
        assert calls
        assert all(call["source_id"] in ids(payload) and call["target_id"] in ids(payload) for call in calls)


def test_only_architecture_visualization_is_registered():
    paths = create_app().openapi()["paths"]
    assert {path for path in paths if path.startswith("/api/v1/graph/insights")} == {
        "/api/v1/graph/insights/status",
        "/api/v1/graph/insights/system-map",
    }
    assert "/api/v1/graph/visualization" not in paths
    assert "/api/v1/graph/entities" in paths
    assert "/api/v1/chat/{repository_id}/sessions" in paths
