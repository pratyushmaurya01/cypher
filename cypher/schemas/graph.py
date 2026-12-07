"""Response schemas for graph retrieval endpoints."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class RepositoryOverview(BaseModel):
    """High-level statistics for a repository graph."""

    repository_id: str
    total_modules: int
    total_classes: int
    total_functions: int
    total_external_dependencies: int
    total_calls: int
    total_routes: int
    # Additive metrics — existing clients can ignore these fields.
    total_imports: int = 0
    total_inheritance: int = 0
    total_instantiations: int = 0
    total_nodes: int = 0
    total_relationships: int = 0
    total_files: int = 0


class RouteItem(BaseModel):
    """A single HTTP route and its handler."""

    source: str = Field(..., description="Qualified name of the URL module.")
    route: str | None = Field(None, description="URL pattern string.")
    http_methods: list[str] = Field(default_factory=list)
    url_name: str | None = None
    handler: str = Field(..., description="Qualified name of the handler function.")
    file: str | None = None


class FunctionDependency(BaseModel):
    """An entity called or instantiated by a function."""

    target: str = Field(..., description="Qualified name of the target entity.")
    kind: str | None = Field(None, description="'Function', 'Class', etc.")
    file: str | None = None
    depth: int = Field(..., description="Number of hops from the source function.")


class FunctionCaller(BaseModel):
    """A function that calls the queried function."""

    caller: str
    file: str | None = None
    depth: int


class ModuleDependencies(BaseModel):
    """Import relationships for a module (both directions)."""

    module_name: str
    imports: list[dict] = Field(default_factory=list)
    imported_by: list[dict] = Field(default_factory=list)


class ClassHierarchy(BaseModel):
    """Superclasses and subclasses for a class."""

    class_name: str
    superclasses: list[str] = Field(default_factory=list)
    subclasses: list[str] = Field(default_factory=list)


class DeadCodeCandidate(BaseModel):
    """A function that appears to be never called (heuristic)."""

    unused_function: str
    file: str | None = None
    line: int | None = None
    note: str = Field(
        default="Heuristic candidate: verified via static analysis, dynamic callers or external hooks may exist.",
        description="Explains that dead code detection is heuristic.",
    )


class EntityItem(BaseModel):
    """A graph entity node (Module, Class, Function, etc.)."""

    id: str
    repository_id: str | None = None
    name: str
    qualified_name: str
    kind: str
    file_path: str | None = None
    line: int | None = None
    end_line: int | None = None


class EntityDetail(BaseModel):
    """Detailed entity attributes and relationships."""

    entity: EntityItem
    incoming_relationships: list[dict] = Field(default_factory=list)
    outgoing_relationships: list[dict] = Field(default_factory=list)


class FileDependencies(BaseModel):
    """Import and call relationships between files."""

    repository_id: str
    file_path: str
    imported_files: list[str] = Field(default_factory=list)
    imported_by_files: list[str] = Field(default_factory=list)


class GraphNode(BaseModel):
    """A node in the repository knowledge graph visualisation."""

    id: str
    name: str
    qualified_name: str
    kind: str
    file_path: str | None = None
    line: int | None = None
    end_line: int | None = None
    is_external: bool = False
    is_method: bool = False
    docstring: str = ""


class GraphEdge(BaseModel):
    """A relationship in the repository knowledge graph visualisation."""

    id: str
    source: str
    target: str
    type: str
    properties: dict[str, Any] = Field(default_factory=dict)


class GraphVisualization(BaseModel):
    """Nodes and relationships for the interactive graph explorer."""

    repository_id: str
    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)
    truncated: bool = False
    node_limit: int = 0
    edge_limit: int = 0


class CircularDependencies(BaseModel):
    """Import cycles detected between internal modules."""

    repository_id: str
    cycles: list[list[str]] = Field(default_factory=list)
    truncated: bool = False
