"""Stateless Streamable HTTP tools for a repository approved by its owner."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from secrets import token_urlsafe
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from cypher.api.deps import get_current_user, verify_repository_access
from cypher.api.v1.insights import get_static_flow, load_system_map
from cypher.db.models import RepositoryMcpGrant, User
from cypher.db.session import get_db
from cypher.services.source_code_service import SourceCodeError, SourceCodeService

router = APIRouter(tags=["Connect AI"])
PROTOCOLS = ("2025-03-26", "2025-06-18", "2025-11-25")
SECRET_LINE = re.compile(
    r"-----BEGIN .*PRIVATE KEY-----|(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*['\"]|"
    r"\b(?:gh[pousr]_|github_pat_|sk-live-|AKIA)[a-zA-Z0-9_-]{8,}|://[^/@\s]+:[^/@\s]+@",
    re.I,
)


class GrantInput(BaseModel):
    name: str = Field(default="AI client", min_length=1, max_length=80)
    days: int = Field(default=7, ge=1, le=30)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _grant_view(grant: RepositoryMcpGrant) -> dict:
    return {"id": grant.id, "name": grant.name,
            "created_at": grant.created_at.replace(tzinfo=timezone.utc),
            "expires_at": grant.expires_at.replace(tzinfo=timezone.utc)}


@router.get("/repository/{repository_id}/mcp-grants")
def list_grants(repository_id: str, db: Annotated[Session, Depends(get_db)],
                user: Annotated[User, Depends(get_current_user)]):
    verify_repository_access(repository_id, user, db)
    rows = db.query(RepositoryMcpGrant).filter_by(repository_id=repository_id, owner_id=user.id)
    return [_grant_view(item) for item in rows.order_by(RepositoryMcpGrant.created_at.desc()).limit(100)]


@router.post("/repository/{repository_id}/mcp-grants", status_code=201)
def create_grant(repository_id: str, body: GrantInput, db: Annotated[Session, Depends(get_db)],
                 user: Annotated[User, Depends(get_current_user)], response: Response):
    verify_repository_access(repository_id, user, db)
    active = db.query(RepositoryMcpGrant).filter_by(repository_id=repository_id, owner_id=user.id)
    if active.filter(RepositoryMcpGrant.expires_at > _now()).count() >= 20:
        raise HTTPException(409, "This repository already has 20 active AI connections.")
    token = "cypher_mcp_" + token_urlsafe(32)
    grant = RepositoryMcpGrant(id=str(uuid4()), repository_id=repository_id, owner_id=user.id,
                               name=body.name.strip() or "AI client", token_digest=_digest(token),
                               expires_at=_now() + timedelta(days=body.days))
    db.add(grant)
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return {**_grant_view(grant), "token": token}


@router.delete("/repository/{repository_id}/mcp-grants/{grant_id}", status_code=204)
def revoke_grant(repository_id: str, grant_id: str, db: Annotated[Session, Depends(get_db)],
                 user: Annotated[User, Depends(get_current_user)]) -> Response:
    verify_repository_access(repository_id, user, db)
    grant = db.query(RepositoryMcpGrant).filter_by(id=grant_id, repository_id=repository_id, owner_id=user.id).first()
    if grant is None:
        raise HTTPException(404, "AI connection not found.")
    db.delete(grant)
    db.commit()
    return Response(status_code=204)


def _authenticate(request: Request, db: Session) -> tuple[RepositoryMcpGrant, User]:
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer ") and len(auth) < 160:
        token = auth.split(" ", 1)[1]
        if token.startswith("cypher_mcp_"):
            grant = db.query(RepositoryMcpGrant).filter_by(token_digest=_digest(token)).first()
            if grant and grant.expires_at.replace(tzinfo=timezone.utc) > _now():
                user = db.get(User, grant.owner_id)
                if user and user.is_active:
                    verify_repository_access(grant.repository_id, user, db)
                    return grant, user
    raise HTTPException(401, "A valid repository MCP credential is required.",
                        headers={"WWW-Authenticate": "Bearer"})


def _tool(name: str, description: str, properties: dict, required: list[str]) -> dict:
    return {"name": name, "description": description,
            "inputSchema": {"type": "object", "properties": properties, "required": required, "additionalProperties": False},
            "annotations": {"readOnlyHint": True, "destructiveHint": False, "openWorldHint": False}}


TOOLS = [
    _tool("get_repository_overview", "Read the authorized repository’s architecture, entry points, and flow IDs.", {}, []),
    _tool("trace_repository_flow", "Read the same static flow and source evidence displayed in Cypher.",
          {"flow_id": {"type": "string", "maxLength": 40}}, ["flow_id"]),
    _tool("search_repository_source", "Find source files and symbols by name within the authorized repository.",
          {"query": {"type": "string", "maxLength": 120}}, ["query"]),
    _tool("read_repository_source", "Read up to 40 indexed source lines with repository and version evidence.",
          {"path": {"type": "string", "maxLength": 500}, "start_line": {"type": "integer", "minimum": 1},
           "lines": {"type": "integer", "minimum": 1, "maximum": 40}}, ["path", "start_line"]),
]


def _read_source(root: Path | None, guide: dict, args: dict) -> dict:
    path, start, count = args.get("path"), args.get("start_line"), args.get("lines", 20)
    if root is None or not isinstance(path, str) or path not in guide["file_components"]:
        raise ValueError("Path is outside indexed repository source.")
    if Path(path).suffix.lower() not in {".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"}:
        raise ValueError("Source excerpts are available for indexed code files.")
    if type(start) is not int or type(count) is not int or not (1 <= start <= 1_000_000 and 1 <= count <= 40):
        raise ValueError("Supply a valid starting line and up to 40 lines.")
    service = SourceCodeService()
    # Check the full source for private key blocks even when the selected lines are in the middle.
    source = service.get_file_content(root, path)
    if re.search(r"-----BEGIN .*PRIVATE KEY-----", source["content"]):
        raise ValueError("This file contains private key material and cannot be served by MCP.")
    if start > source["total_lines"]:
        raise ValueError("The requested starting line is beyond the end of the file.")
    lines = source["content"].splitlines()[start - 1:start - 1 + count]
    return {"file_path": path, "start_line": start,
            "lines": ["[redacted credential-like line]" if SECRET_LINE.search(line) else line[:1200] for line in lines]}


def _execute_tool(request: Request, db: Session, grant: RepositoryMcpGrant, user: User,
                  name: str, args: dict) -> dict:
    client, overview, root = load_system_map(request, grant.repository_id, db, user)
    guide = overview["guide"]
    result = {"repository_id": grant.repository_id, "version": guide["version"]}
    if name == "get_repository_overview":
        result.update(summary=guide["summary"], entries=guide["entries"], flows=guide["flows"][:60],
                      components=[{k: item[k] for k in ("id", "label", "kind")} for item in guide["components"]],
                      connections=[{**edge, "evidence": edge["evidence"][:1]} for edge in guide["connections"][:100]],
                      limited=guide["limited"] or len(guide["connections"]) > 100 or len(guide["flows"]) > 60)
    elif name == "trace_repository_flow":
        flow_id = args.get("flow_id")
        if not isinstance(flow_id, str) or not re.fullmatch(r"(?:route|entry)-[a-f0-9]{18,20}", flow_id):
            raise ValueError("Use a flow ID returned by get_repository_overview.")
        result.update(get_static_flow(client, grant.repository_id, overview, root, flow_id))
    elif name == "search_repository_source":
        query = args.get("query")
        if not isinstance(query, str) or not 1 <= len(query.strip()) <= 120:
            raise ValueError("Supply a search term between 1 and 120 characters.")
        word = query.strip().casefold()
        hits = {}
        for path in guide["file_components"]:
            if word in path.casefold():
                hits[(path, 1, "")] = {"file_path": path, "start_line": 1}
        for edge in guide["call_edges"]:
            for side in ("source", "target"):
                symbol = edge.get(side + "_name") or ""
                path = edge.get("src" if side == "source" else "dst")
                if path in guide["file_components"] and word in symbol.casefold():
                    line = edge.get(side + "_line") or 1
                    hits[(path, line, symbol)] = {"file_path": path, "start_line": line, "qualified_name": symbol}
        result.update(matches=list(hits.values())[:30], limited=len(hits) > 30)
    else:
        result.update(_read_source(root, guide, args))
    return result


def _rpc_error(id_value, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": id_value, "error": {"code": code, "message": message}}


def _dispatch(request: Request, db: Session, body):
    grant, user = _authenticate(request, db)
    if not isinstance(body, dict) or body.get("jsonrpc") != "2.0" or not isinstance(body.get("method"), str):
        return JSONResponse(_rpc_error(None, -32600, "Invalid request"))
    id_value = body.get("id")
    if "id" not in body:
        return Response(status_code=202)
    if type(id_value) not in (int, str):
        return JSONResponse(_rpc_error(None, -32600, "Invalid request ID"))
    method = body["method"]
    params = body.get("params", {})
    if not isinstance(params, dict):
        return JSONResponse(_rpc_error(id_value, -32602, "Invalid params"))
    if method == "initialize":
        version = params.get("protocolVersion")
        result = {"protocolVersion": version if version in PROTOCOLS else PROTOCOLS[-1],
                  "capabilities": {"tools": {}}, "serverInfo": {"name": "cypher", "version": "1.0.0"}}
    elif method == "ping":
        result = {}
    elif method == "tools/list":
        result = {"tools": TOOLS}
    elif method == "tools/call":
        name, args = params.get("name"), params.get("arguments", {})
        spec = next((tool for tool in TOOLS if tool["name"] == name), None)
        if spec is None or not isinstance(args, dict):
            return JSONResponse(_rpc_error(id_value, -32602, "Unknown tool or invalid arguments"))
        props = spec["inputSchema"]
        if set(args) - set(props["properties"]) or not set(props["required"]).issubset(args):
            return JSONResponse(_rpc_error(id_value, -32602, "Invalid tool arguments"))
        try:
            data = _execute_tool(request, db, grant, user, name, args)
            result = {"content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}],
                      "structuredContent": data}
        except (HTTPException, ValueError, SourceCodeError, OSError) as exc:
            message = exc.detail if isinstance(exc, HTTPException) else (
                str(exc) if isinstance(exc, ValueError) else "Requested source is unavailable."
            )
            result = {"content": [{"type": "text", "text": str(message)}], "isError": True}
    else:
        return JSONResponse(_rpc_error(id_value, -32601, "Method not found"))
    return JSONResponse({"jsonrpc": "2.0", "id": id_value, "result": result},
                        headers={"Cache-Control": "no-store"})


@router.post("/mcp")
async def mcp_endpoint(request: Request, db: Annotated[Session, Depends(get_db)]):
    version = request.headers.get("mcp-protocol-version")
    if version and version not in PROTOCOLS:
        raise HTTPException(400, "Unsupported MCP protocol version.")
    if request.headers.get("origin"):
        # This endpoint accepts credentials from direct MCP clients.
        raise HTTPException(403, "Browser-origin requests are unavailable for this MCP endpoint.")
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > 32_768:
            raise HTTPException(413, "MCP request is too large.")
        payload.extend(chunk)
    try:
        message = json.loads(payload)
    except (ValueError, UnicodeError, RecursionError):
        return JSONResponse(_rpc_error(None, -32700, "Parse error"))
    return await run_in_threadpool(_dispatch, request, db, message)
