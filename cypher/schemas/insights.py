"""Pydantic v2 schemas for the Insights API (04_API_CONTRACT_V2.md)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

Layer = Literal[
    "url",
    "view",
    "service",
    "repository",
    "model",
    "form",
    "task",
    "config",
    "util",
    "test",
    "database",
    "external",
]
Confidence = Literal["high", "medium", "low"]
GeneratedBy = Literal["static", "llm"]


class Evidence(BaseModel):
    kind: str
    detail: str
    file_path: str | None = None
    line: int | None = None


class CodeRef(BaseModel):
    qualified_name: str | None = None
    file_path: str
    start_line: int | None = None
    end_line: int | None = None


# ---------------------------------------------------------------------------
# 0. Status
# ---------------------------------------------------------------------------


class InsightsStatusResponse(BaseModel):
    stage: Literal["pending", "running", "ready", "failed"]
    stages_done: list[str] = Field(default_factory=list)
    stage_running: str | None = None
    progress: float = 0.0
    generated_at: str | None = None
    failed_stage: str | None = None


# ---------------------------------------------------------------------------
# 1. Architecture (Repo Map)
# ---------------------------------------------------------------------------


class ArchitectureSummary(BaseModel):
    total_entities: int = 0
    total_relations: int = 0
    visible_nodes: int = 0
    visible_edges: int = 0
    hidden: dict[str, int] = Field(default_factory=dict)


class ArchitectureLayer(BaseModel):
    id: str
    label: str
    order: int


class ArchitectureNode(BaseModel):
    id: str
    kind: str
    label: str
    path: str | None = None
    layer: Layer
    group: str = ""
    row: int = 0
    importance: int = 0
    metrics: dict[str, int] = Field(default_factory=dict)
    badges: list[str] = Field(default_factory=list)
    summary: str | None = None
    expandable: bool = False
    on_path_to_db: bool = False


class ArchitectureEdge(BaseModel):
    id: str
    source: str
    target: str
    type: Literal["routes_to", "calls", "orm", "imports", "inherits", "stored_in"]
    weight: int = 1


class ArchitectureResponse(BaseModel):
    repository_id: str
    level: Literal["layers", "files"] = "files"
    summary: ArchitectureSummary
    layers: list[ArchitectureLayer]
    nodes: list[ArchitectureNode]
    edges: list[ArchitectureEdge]


# ---------------------------------------------------------------------------
# 2. Expand a card
# ---------------------------------------------------------------------------


class ExpandNode(BaseModel):
    id: str
    kind: str
    label: str
    path: str | None = None
    start_line: int | None = None
    end_line: int | None = None
    importance: int = 0
    badges: list[str] = Field(default_factory=list)


class ExpandEdge(BaseModel):
    id: str
    source: str
    target: str
    type: str = "calls"
    weight: int = 1


class ExpandResponse(BaseModel):
    parent_id: str
    nodes: list[ExpandNode] = Field(default_factory=list)
    edges: list[ExpandEdge] = Field(default_factory=list)
    hidden_count: int = 0


# ---------------------------------------------------------------------------
# 3. Node detail
# ---------------------------------------------------------------------------


class NodeDetailConnectionItem(BaseModel):
    id: str
    label: str
    count: int = 1
    type: str


class NodeDetailConnections(BaseModel):
    called_by: list[NodeDetailConnectionItem] = Field(default_factory=list)
    calls: list[NodeDetailConnectionItem] = Field(default_factory=list)
    uses_models: list[NodeDetailConnectionItem] = Field(default_factory=list)


class NodeDetailRoute(BaseModel):
    route_id: str
    method: str
    path: str


class NodeDetailSource(BaseModel):
    file_path: str
    start_line: int = 1
    end_line: int = 1


class NodeDetailResponse(BaseModel):
    id: str
    kind: str
    label: str
    path: str | None = None
    layer: Layer
    summary: str | None = None
    generated_by: GeneratedBy = "static"
    generated_at: str | None = None
    stats: dict[str, int] = Field(default_factory=dict)
    connections: NodeDetailConnections = Field(default_factory=NodeDetailConnections)
    routes: list[NodeDetailRoute] = Field(default_factory=list)
    source: NodeDetailSource | None = None


# ---------------------------------------------------------------------------
# 4. Request flow
# ---------------------------------------------------------------------------


class FlowRouteAuth(BaseModel):
    required: bool = False
    mechanism: str | None = None
    confidence: Confidence = "medium"


class FlowRouteItem(BaseModel):
    route_id: str
    method: str
    path: str
    app: str = ""
    handler: str = ""
    auth: FlowRouteAuth = Field(default_factory=FlowRouteAuth)


class FlowRoutesResponse(BaseModel):
    routes: list[FlowRouteItem] = Field(default_factory=list)


class FlowStep(BaseModel):
    index: int
    kind: str
    title: str
    file_path: str | None = None
    start_line: int | None = None
    end_line: int | None = None
    description: str = ""
    generated_by: GeneratedBy | None = None


class FlowShapeField(BaseModel):
    name: str
    type: str = "any"
    required: bool = True


class FlowShape(BaseModel):
    source: str
    confidence: Confidence = "medium"
    fields: list[FlowShapeField] = Field(default_factory=list)


class FlowDbOperation(BaseModel):
    op: Literal["INSERT", "UPDATE", "DELETE", "SELECT"]
    table: str


class FlowDetailResponse(BaseModel):
    route: dict[str, str]
    auth: FlowRouteAuth
    steps: list[FlowStep] = Field(default_factory=list)
    request_shape: FlowShape | None = None
    response_shape: FlowShape | None = None
    db_operations: list[FlowDbOperation] = Field(default_factory=list)
    truncated: bool = False
    alternatives: list[list[FlowStep]] | None = None


# ---------------------------------------------------------------------------
# 5. Data model
# ---------------------------------------------------------------------------


class DatabaseDetection(BaseModel):
    engine: str = "unknown"
    family: Literal["rdbms", "document", "keyvalue", "unknown"] = "unknown"
    orm: str = "unknown"
    confidence: Confidence = "low"
    evidence: list[Evidence] = Field(default_factory=list)
    not_found: list[str] = Field(default_factory=list)
    migrations: int = 0
    raw_sql: int = 0


class TableField(BaseModel):
    name: str
    type: str = "any"
    pk: bool = False
    fk_to: str | None = None
    nullable: bool = True
    unique: bool = False


class TableInfo(BaseModel):
    id: str
    name: str
    model_class: str
    node_id: str
    file_path: str
    start_line: int = 1
    end_line: int = 1
    fields: list[TableField] = Field(default_factory=list)
    written_by: list[CodeRef] = Field(default_factory=list)
    read_by: list[CodeRef] = Field(default_factory=list)
    referenced_by: list[str] = Field(default_factory=list)


class TableRelation(BaseModel):
    from_table: str
    from_field: str
    to_table: str
    to_field: str
    cardinality: Literal["many_to_one", "one_to_one", "many_to_many"] = "many_to_one"


class DataModelResponse(BaseModel):
    database: DatabaseDetection
    tables: list[TableInfo] = Field(default_factory=list)
    relations: list[TableRelation] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 6. Access and roles
# ---------------------------------------------------------------------------


class RoleInfo(BaseModel):
    id: str
    label: str
    source: str
    evidence: Evidence | None = None


class MechanismInfo(BaseModel):
    name: str
    count: int


class AccessSummary(BaseModel):
    roles: int = 0
    endpoints: int = 0
    decided: int = 0
    unknown: int = 0


class AccessRoute(BaseModel):
    route_id: str
    method: str
    path: str
    allowed: dict[str, Literal["yes", "no", "unknown"]] = Field(default_factory=dict)
    confidence: Confidence = "medium"
    evidence: list[Evidence] = Field(default_factory=list)


class AccessGroup(BaseModel):
    name: str
    routes: list[AccessRoute] = Field(default_factory=list)


class AccessResponse(BaseModel):
    roles: list[RoleInfo] = Field(default_factory=list)
    mechanisms: list[MechanismInfo] = Field(default_factory=list)
    summary: AccessSummary = Field(default_factory=AccessSummary)
    groups: list[AccessGroup] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 7. Overview & Tour
# ---------------------------------------------------------------------------


class TechStackItem(BaseModel):
    name: str
    kind: str


class EntryPointItem(BaseModel):
    label: str
    file_path: str
    line: int = 1


class FolderSummary(BaseModel):
    path: str
    summary: str


class OverviewResponse(BaseModel):
    title: str
    one_liner: str
    tech_stack: list[TechStackItem] = Field(default_factory=list)
    entry_points: list[EntryPointItem] = Field(default_factory=list)
    folders: list[FolderSummary] = Field(default_factory=list)
    generated_by: GeneratedBy = "static"
    generated_at: str | None = None


class TourStep(BaseModel):
    order: int
    title: str
    narration: str | None = None
    view: str = "map"
    node_ids: list[str] = Field(default_factory=list)
    file_path: str | None = None
    why: str = ""
    generated_by: GeneratedBy | None = None


class TourResponse(BaseModel):
    steps: list[TourStep] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 8. Simplification report
# ---------------------------------------------------------------------------


class SimplificationCounts(BaseModel):
    nodes: int = 0
    edges: int = 0


class SimplificationRule(BaseModel):
    rule: str
    verdict: Literal["keep", "collapse", "merge", "drop"]
    count: int = 0
    title: str
    description: str


class SimplificationResponse(BaseModel):
    raw: SimplificationCounts
    visible: SimplificationCounts
    entities: list[SimplificationRule] = Field(default_factory=list)
    relations: list[SimplificationRule] = Field(default_factory=list)
    score_formula: str
    threshold: int = 3


# ---------------------------------------------------------------------------
# 9. Chat highlight
# ---------------------------------------------------------------------------


class ChatHighlight(BaseModel):
    node_ids: list[str] = Field(default_factory=list)
    edge_ids: list[str] = Field(default_factory=list)
    view: str = "map"
