"""Response schemas for repository upload and analysis endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class UploadResponse(BaseModel):
    """Returned when a ZIP file is successfully uploaded and unpacked."""

    repository_id: str = Field(..., description="Stable ID derived from the repository path.")
    name: str = Field(..., description="Human-readable repository name.")
    files_found: int = Field(..., description="Number of Python files discovered.")
    message: str


class AnalysisSummary(BaseModel):
    """Counts of entities and relationships produced by analysis."""

    total_entities: int
    entities_by_kind: dict[str, int]
    total_relationships: int
    relationships_by_type: dict[str, int]
    unresolved_calls: int
    external_calls: int
    validation_errors: int


class IngestionSummary(BaseModel):
    """Counts of nodes and relationships written to Neo4j."""

    nodes_total: int
    nodes_by_label: dict[str, int]
    relationships_total: int
    relationships_by_type: dict[str, int]


class AnalysisResponse(BaseModel):
    """Returned when analysis and Neo4j ingestion complete successfully."""

    repository_id: str
    name: str
    analysis: AnalysisSummary
    ingestion: IngestionSummary
    message: str


class RepositoryListItem(BaseModel):
    """Metadata item for an owned repository."""

    model_config = ConfigDict(from_attributes=True)

    repository_id: str
    name: str
    status: str
    current_version: int = 1
    storage_path: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class RepositoryFileItem(BaseModel):
    """A Python source file discovered in a repository snapshot."""

    path: str
    module_name: str
    size_bytes: int
    total_lines: int


class RepositoryFilesResponse(BaseModel):
    """List of Python files inside a repository snapshot."""

    repository_id: str
    files: list[RepositoryFileItem] = Field(default_factory=list)
    total: int = 0


class SnapshotItem(BaseModel):
    """A stored immutable snapshot version of a repository."""

    version: int
    created_at: datetime | None = None
    file_count: int = 0
    is_current: bool = False


class SnapshotListResponse(BaseModel):
    """Snapshot history for a repository."""

    repository_id: str
    current_version: int
    snapshots: list[SnapshotItem] = Field(default_factory=list)


class ReportTotals(BaseModel):
    """Aggregate numbers used by the analysis report."""

    files_total: int = 0
    files_analyzed: int = 0
    files_parsed: int = 0
    parsing_failures: int = 0
    modules: int = 0
    classes: int = 0
    functions: int = 0
    imports: int = 0
    calls: int = 0
    inheritance: int = 0
    instantiations: int = 0
    api_routes: int = 0
    external_dependencies: int = 0
    graph_nodes: int = 0
    graph_relationships: int = 0
    circular_dependencies: int = 0
    dead_code_candidates: int = 0


class ParsingFailureItem(BaseModel):
    """A file that could not be parsed by the Python AST parser."""

    file_path: str
    line: int | None = None
    message: str


class ReportIssue(BaseModel):
    """A severity-tagged finding surfaced in an analysis report."""

    id: str
    severity: str = Field(..., description="high | medium | low | info")
    category: str
    title: str
    description: str
    count: int = 0


class ReportRouteItem(BaseModel):
    """HTTP route included in an analysis report."""

    route: str | None = None
    methods: list[str] = Field(default_factory=list)
    handler: str = ""
    file: str | None = None
    url_name: str | None = None


class ReportDeadCodeItem(BaseModel):
    """A dead-code candidate included in an analysis report."""

    qualified_name: str
    file_path: str | None = None
    line: int | None = None
    confidence: str = "low"


class AnalysisReport(BaseModel):
    """Complete, evidence-backed analysis report for one repository."""

    repository_id: str
    name: str
    status: str
    snapshot_version: int = 1
    generated_at: datetime
    last_analyzed_at: datetime | None = None
    totals: ReportTotals
    issues: list[ReportIssue] = Field(default_factory=list)
    parsing_failures: list[ParsingFailureItem] = Field(default_factory=list)
    circular_dependencies: list[list[str]] = Field(default_factory=list)
    dead_code: list[ReportDeadCodeItem] = Field(default_factory=list)
    routes: list[ReportRouteItem] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)
