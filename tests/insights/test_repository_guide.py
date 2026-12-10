"""Repository guide and owner-approved MCP access regression tests."""

import io
import zipfile
from unittest.mock import MagicMock

import httpx
import pytest
from fastapi.testclient import TestClient

from cypher.insights.repository_guide import build_guide_flow, build_repository_guide
from cypher.main import create_app


FILES = {
    "README.md": "# Notes\n\nA workspace for drafting, saving, and organizing notes.",
    "index.html": '<script type="module" src="/src/main.tsx"></script>',
    "package.json": '{"dependencies":{"next":"*"}}',
    "src/main.tsx": 'import { run } from "./client"\nrun()\n',
    "src/client.ts": 'export const run = () => fetch("/api/notes/7")\nconst api_key = "example-sensitive-value"\n',
    "app/api/notes/[id]/route.ts": "export async function GET() { return Response.json({id: 7}) }\n",
    ".env": "PRIVATE_VALUE=excluded",
}
MAP = "/api/v1/graph/insights/system-map"


def _archive(files):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for path, text in files.items():
            archive.writestr(path, text)
    return buffer.getvalue()


@pytest.fixture
def guide_client():
    with TestClient(create_app()) as client:
        mock = MagicMock()
        mock.execute_query.return_value = []
        mock.verify_connectivity.return_value = True
        client.app.state.neo4j_client = mock
        yield client


def _account(client, label):
    credentials = {"email": f"{label}@example.com", "password": "Fixture-password-26"}
    assert client.post("/api/v1/auth/signup", json=credentials).status_code == 201
    result = client.post("/api/v1/auth/login", json=credentials)
    assert result.status_code == 200
    return {"Authorization": "Bearer " + result.json()["access_token"]}


def _upload(client, auth):
    response = client.post("/api/v1/repository/upload-and-analyze", headers=auth,
                           files={"file": ("notes.zip", _archive(FILES), "application/zip")})
    assert response.status_code == 200, response.text
    return response.json()["repository_id"]


def _rpc(client, headers, method, **params):
    response = client.post("/api/v1/mcp", headers=headers,
                           json={"jsonrpc": "2.0", "id": 7, "method": method, "params": params})
    assert response.status_code == 200, response.text
    return response.json()


def test_django_behavior_map_works_without_neo4j_and_preserves_ownership(guide_client):
    client = guide_client
    owner = _account(client, "behavior-owner")
    other = _account(client, "behavior-other")
    archive = _archive({
        "urls.py": 'from django.urls import path\nfrom views import create\nurlpatterns = [path("records/", create)]\n',
        "views.py": 'from django.views.decorators.http import require_POST\nfrom models import Record\n'
                    '@require_POST\ndef create(request):\n    return Record.objects.create()\n',
        "models.py": 'from django.db import models\nclass Record(models.Model):\n    title = models.CharField(max_length=80)\n',
    })
    uploaded = client.post("/api/v1/repository/upload-and-analyze", headers=owner,
                           files={"file": ("records.zip", archive, "application/zip")})
    assert uploaded.status_code == 200, uploaded.text
    params = {"repository_id": uploaded.json()["repository_id"]}
    client.app.state.neo4j_client = None
    assert client.get(MAP, params=params, headers=other).status_code == 403
    response = client.get(MAP, params=params, headers=owner)
    assert response.status_code == 200, response.text
    action, = response.json()["guide"]["behavior"]["actions"]
    assert (action["method"], action["path"], action["operations"][0]["model"]) == ("POST", "/records/", "Record")


def test_javascript_zip_and_mcp_use_same_flow_with_enforced_scope(guide_client):
    client = guide_client
    owner = _account(client, "guide-owner")
    other = _account(client, "guide-other")
    repo_id = _upload(client, owner)
    params = {"repository_id": repo_id}
    overview = client.get(MAP, headers=owner, params=params)
    assert overview.status_code == 200
    guide = overview.json()["guide"]
    assert guide["summary"].startswith("A workspace for")
    assert guide["entries"][0]["file_path"] == "src/main.tsx"
    flow = next(item for item in guide["flows"] if item.get("endpoint_id"))
    web = client.get(MAP, params={**params, "flow_id": flow["id"]}, headers=owner).json()
    assert flow["description"] == "GET /api/notes/{id}"
    assert web["steps"][0]["source"]["file_path"] == "src/client.ts"
    assert web["steps"][0]["target"]["file_path"] == "app/api/notes/[id]/route.ts"
    assert client.get(MAP, params=params, headers=other).status_code == 403

    grants = f"/api/v1/repository/{repo_id}/mcp-grants"
    assert client.post(grants, headers=other, json={}).status_code == 403
    issued = client.post(grants, headers=owner, json={"name": "Test client", "days": 1})
    assert issued.status_code == 201, issued.text
    token = issued.json()["token"]
    assert token not in client.get(grants, headers=owner).text
    connection = {"Authorization": "Bearer " + token}
    assert _rpc(client, connection, "initialize", protocolVersion="2025-11-25")["result"]["protocolVersion"] == "2025-11-25"
    ready = client.post("/api/v1/mcp", headers=connection,
                        json={"jsonrpc": "2.0", "method": "notifications/initialized"})
    assert ready.status_code == 202
    assert len(_rpc(client, connection, "tools/list")["result"]["tools"]) == 4
    shared = _rpc(client, connection, "tools/call", name="trace_repository_flow", arguments={"flow_id": flow["id"]})
    assert shared["result"]["structuredContent"]["steps"] == web["steps"]
    escaped = _rpc(client, connection, "tools/call", name="get_repository_overview", arguments={"repository_id": "some-other-repo"})
    assert escaped["error"]["code"] == -32602
    secret = _rpc(client, connection, "tools/call", name="read_repository_source",
                  arguments={"path": ".env", "start_line": 1})
    assert secret["result"]["isError"]
    excerpt = _rpc(client, connection, "tools/call", name="read_repository_source",
                   arguments={"path": "src/client.ts", "start_line": 1})
    assert "example-sensitive-value" not in str(excerpt)
    assert excerpt["result"]["structuredContent"]["lines"][-1] == "[redacted credential-like line]"
    assert client.get(MAP, params=params, headers=connection).status_code == 401
    assert client.delete(grants + "/" + issued.json()["id"], headers=owner).status_code == 204
    revoked = client.post("/api/v1/mcp", headers=connection, json={"jsonrpc": "2.0", "id": 7, "method": "tools/list"})
    assert revoked.status_code == 401


def test_github_import_records_immutable_source_and_zip_replacement_clears_it(guide_client, monkeypatch):
    client = guide_client
    owner = _account(client, "github-guide")
    archive = _archive(FILES)
    sha = "a" * 40
    fetched = []

    def fetch(request):
        fetched.append(str(request.url))
        if request.url.path == "/repos/example/notes":
            return httpx.Response(200, json={"default_branch": "development"})
        if request.url.path.endswith("/commits/development"):
            return httpx.Response(200, json={"sha": sha})
        if request.url.host == "codeload.github.com" and request.url.path.endswith(sha):
            return httpx.Response(200, content=archive)
        return httpx.Response(404)

    async_client = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **args: async_client(transport=httpx.MockTransport(fetch), **args))
    result = client.post("/api/v1/repository/upload-github", headers=owner,
                         json={"github_url": "https://github.com/example/notes"})
    assert result.status_code == 200, result.text
    repo_id = result.json()["repository_id"]
    overview = client.get(MAP, headers=owner, params={"repository_id": repo_id}).json()
    assert overview["guide"]["github"] == {"slug": "example/notes", "commit": sha}
    assert fetched[-1].endswith("/zip/" + sha)
    upload = client.post("/api/v1/repository/upload-and-analyze", headers=owner, data={"name": "notes"},
                         files={"file": ("notes.zip", archive, "application/zip")})
    assert upload.json()["repository_id"] == repo_id
    updated = client.get(MAP, headers=owner, params={"repository_id": repo_id}).json()
    assert updated["guide"]["version"] == 2
    assert "github" not in updated["guide"]


def test_source_edges_build_ordered_python_trace_and_distinct_datastores(tmp_path):
    for path, text in {
        "main.py": "from fastapi import FastAPI\nfrom api import router as routes\napp = FastAPI()\napp.include_router(routes, prefix='/api/v1')\n",
        "api.py": "from fastapi import APIRouter\nrouter = APIRouter(prefix='/repository')\n@router.post('/upload-and-analyze')\ndef upload():\n    ingest()\n",
        "engine.py": "def ingest():\n    execute_write()\n",
        "graph.py": "driver = GraphDatabase.driver(uri)\ndef execute_write():\n    pass\n",
        "vectors.py": "client = chromadb.PersistentClient(path=location)\n",
    }.items():
        (tmp_path / path).write_text(text, encoding="utf-8")
    client = MagicMock()
    client.execute_query.return_value = [
        {"src": "api.py", "dst": "engine.py", "line": 5, "kind": "CALLS",
         "source_name": "api.upload", "target_name": "engine.ingest", "target_line": 1},
        {"src": "engine.py", "dst": "graph.py", "line": 2, "kind": "CALLS",
         "source_name": "engine.ingest", "target_name": "graph.execute_write", "target_line": 2},
    ]
    endpoint = {"id": "a" * 20, "path": "/upload-and-analyze", "method": "POST", "framework": "FastAPI",
                "handler": {"file_path": "api.py", "start_line": 3, "qualified_name": "api.upload"},
                "route_source": {"file_path": "api.py", "start_line": 2}, "callers": []}
    request = {"file_path": "src/client.js", "start_line": 2, "method": "POST",
               "path": "/api/v1/repository/upload-and-analyze", "status": "Unresolved"}
    data = {"endpoints": [endpoint], "frontend": {"unresolved_calls": [request]}, "tables": []}
    guide = build_repository_guide(client, "repo", tmp_path, data, 1)
    stores = {item["label"] for item in guide["components"] if item["kind"] == "store"}
    assert stores == {"Neo4j", "ChromaDB"}
    resolved = data["endpoints"][0]
    assert resolved["path"] == request["path"]
    assert resolved["callers"][0]["file_path"] == request["file_path"]
    assert data["frontend"]["unresolved_calls"] == []
    flow = build_guide_flow(guide, guide["flows"][0], resolved, None)
    calls = [item for item in flow["steps"] if item["depth"] > 0 and item["target"]]
    assert [item["source"]["file_path"] for item in calls] == ["api.py", "engine.py"]
    assert [item["source"]["start_line"] for item in calls] == [5, 2]
    assert [item["description"] for item in flow["steps"] if item["label"] == "Uses datastore"] == ["Neo4j"]
