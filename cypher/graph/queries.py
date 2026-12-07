"""Predefined Cypher queries and query helper functions for codebase analysis."""

from __future__ import annotations

from typing import Any

from cypher.graph.neo4j_client import Neo4jClient


# ---------------------------------------------------------------------------
# Predefined Cypher Query Templates
# ---------------------------------------------------------------------------

FUNCTION_DEPENDENCIES_QUERY = """
MATCH (f:Function {qualified_name: $qualified_name})
WHERE ($repository_id IS NULL OR f.repository_id = $repository_id)
MATCH path = (f)-[:CALLS|INSTANTIATES*1..3]->(target:Entity)
RETURN DISTINCT target.qualified_name AS target,
       [lbl IN labels(target) WHERE lbl <> 'Entity'][0] AS kind,
       target.file_path AS file,
       length(path) AS depth
ORDER BY depth, target
"""

FUNCTION_CALLERS_QUERY = """
MATCH (target:Function {qualified_name: $qualified_name})
WHERE ($repository_id IS NULL OR target.repository_id = $repository_id)
MATCH path = (caller:Function)-[:CALLS*1..3]->(target)
RETURN DISTINCT caller.qualified_name AS caller,
       caller.file_path AS file,
       length(path) AS depth
ORDER BY depth, caller
"""

ALL_ROUTES_QUERY = """
MATCH (source:Entity)-[r:ROUTES_TO]->(target:Function)
WHERE ($repository_id IS NULL OR r.repository_id = $repository_id)
RETURN source.qualified_name AS source,
       r.route AS route,
       r.http_methods AS http_methods,
       r.url_name AS url_name,
       target.qualified_name AS handler,
       target.file_path AS file
ORDER BY route, handler
"""

MODULE_IMPORTS_QUERY = """
MATCH (m:Module {qualified_name: $module_name})-[r:IMPORTS]->(imported:Module)
WHERE ($repository_id IS NULL OR m.repository_id = $repository_id)
RETURN imported.qualified_name AS imported_module,
       imported.file_path AS file_path,
       r.confidence AS confidence
ORDER BY imported_module
"""

MODULE_REVERSE_IMPORTS_QUERY = """
MATCH (importer:Module)-[r:IMPORTS]->(m:Module {qualified_name: $module_name})
WHERE ($repository_id IS NULL OR m.repository_id = $repository_id)
RETURN importer.qualified_name AS importing_module,
       importer.file_path AS file_path
ORDER BY importing_module
"""

CLASS_HIERARCHY_QUERY = """
MATCH (c:Class {qualified_name: $class_name})
WHERE ($repository_id IS NULL OR c.repository_id = $repository_id)
OPTIONAL MATCH (c)-[:INHERITS*1..5]->(super:Entity)
OPTIONAL MATCH (sub:Class)-[:INHERITS*1..5]->(c)
RETURN c.qualified_name AS class,
       collect(DISTINCT super.qualified_name) AS superclasses,
       collect(DISTINCT sub.qualified_name) AS subclasses
"""

DEAD_CODE_CANDIDATES_QUERY = """
MATCH (f:Function:Entity)
WHERE NOT (f.is_external)
  AND ($repository_id IS NULL OR f.repository_id = $repository_id)
  AND NOT (:Entity)-[:CALLS]->(f)
  AND NOT (:Entity)-[:ROUTES_TO]->(f)
  AND NOT f.name STARTS WITH 'test_'
  AND NOT f.name STARTS WITH '__'
RETURN f.qualified_name AS unused_function,
       f.file_path AS file,
       f.line AS line
ORDER BY file, line
"""

REPOSITORY_OVERVIEW_QUERY = """
MATCH (r:Repository {id: $repository_id})
OPTIONAL MATCH (m:Module {repository_id: r.id})
WITH r, count(DISTINCT m) AS total_modules
OPTIONAL MATCH (c:Class {repository_id: r.id})
WITH r, total_modules, count(DISTINCT c) AS total_classes
OPTIONAL MATCH (f:Function {repository_id: r.id})
WITH r, total_modules, total_classes, count(DISTINCT f) AS total_functions
OPTIONAL MATCH (x:ExternalDependency {repository_id: r.id})
WITH r, total_modules, total_classes, total_functions, count(DISTINCT x) AS total_externals
OPTIONAL MATCH ()-[rel:CALLS {repository_id: r.id}]->()
WITH r, total_modules, total_classes, total_functions, total_externals,
     count(DISTINCT rel) AS total_calls
OPTIONAL MATCH ()-[route:ROUTES_TO {repository_id: r.id}]->()
WITH r, total_modules, total_classes, total_functions, total_externals,
     total_calls, count(DISTINCT route) AS total_routes
OPTIONAL MATCH ()-[imp:IMPORTS {repository_id: r.id}]->()
WITH r, total_modules, total_classes, total_functions, total_externals,
     total_calls, total_routes, count(DISTINCT imp) AS total_imports
OPTIONAL MATCH ()-[inh:INHERITS {repository_id: r.id}]->()
WITH r, total_modules, total_classes, total_functions, total_externals,
     total_calls, total_routes, total_imports, count(DISTINCT inh) AS total_inheritance
OPTIONAL MATCH ()-[ins:INSTANTIATES {repository_id: r.id}]->()
WITH r, total_modules, total_classes, total_functions, total_externals,
     total_calls, total_routes, total_imports, total_inheritance,
     count(DISTINCT ins) AS total_instantiations
OPTIONAL MATCH (n:Entity {repository_id: r.id})
WITH r, total_modules, total_classes, total_functions, total_externals,
     total_calls, total_routes, total_imports, total_inheritance,
     total_instantiations, count(DISTINCT n) AS entity_nodes
OPTIONAL MATCH (a:Entity {repository_id: r.id})-[relationship]->(b:Entity {repository_id: r.id})
WITH r, total_modules, total_classes, total_functions, total_externals,
     total_calls, total_routes, total_imports, total_inheritance,
     total_instantiations, entity_nodes, count(DISTINCT relationship) AS entity_relationships
RETURN total_modules,
       total_classes,
       total_functions,
       total_externals,
       total_calls,
       total_routes,
       total_imports,
       total_inheritance,
       total_instantiations,
       entity_nodes + 1 AS total_nodes,
       entity_relationships AS total_relationships,
       coalesce(r.files_count, 0) AS total_files
"""

GRAPH_NODES_QUERY = """
MATCH (n:Entity {repository_id: $repository_id})
WHERE n:Module OR n:Class OR n:Function OR n:ExternalDependency
RETURN n.id AS id,
       coalesce(n.name, '') AS name,
       coalesce(n.qualified_name, '') AS qualified_name,
       [lbl IN labels(n) WHERE lbl IN ['Module', 'Class', 'Function', 'ExternalDependency']][0] AS kind,
       n.file_path AS file_path,
       n.line AS line,
       n.end_line AS end_line,
       coalesce(n.is_external, false) AS is_external,
       coalesce(n.is_method, false) AS is_method,
       coalesce(n.docstring, '') AS docstring
ORDER BY kind, qualified_name
LIMIT $limit
"""

GRAPH_EDGES_QUERY = """
MATCH (a:Entity {repository_id: $repository_id})-[r]->(b:Entity {repository_id: $repository_id})
WHERE type(r) IN ['CALLS', 'IMPORTS', 'INHERITS', 'INSTANTIATES', 'ROUTES_TO', 'DEFINES', 'DEFINES_METHOD']
RETURN r.id AS id,
       a.id AS source,
       b.id AS target,
       type(r) AS type,
       properties(r) AS properties
ORDER BY type
LIMIT $limit
"""

MODULE_IMPORT_CYCLES_QUERY = """
MATCH (a:Module {repository_id: $repository_id})-[r:IMPORTS]->(b:Module {repository_id: $repository_id})
WHERE a.id <> b.id
RETURN DISTINCT a.qualified_name AS source,
       b.qualified_name AS target
ORDER BY source, target
LIMIT $limit
"""

MODULE_IMPORT_EDGES_QUERY = """
MATCH (a:Module {repository_id: $repository_id})-[r:IMPORTS]->(b:Module {repository_id: $repository_id})
WHERE a.id <> b.id
RETURN a.qualified_name AS source,
       b.qualified_name AS target,
       a.file_path AS source_file,
       b.file_path AS target_file,
       coalesce(r.confidence, 'high') AS confidence
ORDER BY source, target
LIMIT $limit
"""


# ---------------------------------------------------------------------------
# High-Level Helper Functions
# ---------------------------------------------------------------------------

def find_function_dependencies(
    client: Neo4jClient, qualified_name: str, repository_id: str | None = None
) -> list[dict[str, Any]]:
    """Return all functions and classes called or instantiated by `qualified_name`."""
    return client.execute_query(
        FUNCTION_DEPENDENCIES_QUERY,
        {"qualified_name": qualified_name, "repository_id": repository_id},
    )


def find_function_callers(
    client: Neo4jClient, qualified_name: str, repository_id: str | None = None
) -> list[dict[str, Any]]:
    """Return all functions calling `qualified_name` directly or transitively."""
    return client.execute_query(
        FUNCTION_CALLERS_QUERY,
        {"qualified_name": qualified_name, "repository_id": repository_id},
    )


def find_all_routes(
    client: Neo4jClient, repository_id: str | None = None
) -> list[dict[str, Any]]:
    """Return all HTTP endpoints and their handler functions."""
    return client.execute_query(ALL_ROUTES_QUERY, {"repository_id": repository_id})


def find_module_dependencies(
    client: Neo4jClient, module_name: str, repository_id: str | None = None
) -> dict[str, list[dict[str, Any]]]:
    """Return both outgoing and incoming module imports for `module_name`."""
    outgoing = client.execute_query(
        MODULE_IMPORTS_QUERY,
        {"module_name": module_name, "repository_id": repository_id},
    )
    incoming = client.execute_query(
        MODULE_REVERSE_IMPORTS_QUERY,
        {"module_name": module_name, "repository_id": repository_id},
    )
    return {"imports": outgoing, "imported_by": incoming}


def find_class_hierarchy(
    client: Neo4jClient, class_name: str, repository_id: str | None = None
) -> list[dict[str, Any]]:
    """Return superclasses and subclasses for `class_name`."""
    return client.execute_query(
        CLASS_HIERARCHY_QUERY,
        {"class_name": class_name, "repository_id": repository_id},
    )


def find_uncalled_functions(
    client: Neo4jClient, repository_id: str | None = None
) -> list[dict[str, Any]]:
    """Return functions that are never called internally or connected to routes."""
    return client.execute_query(
        DEAD_CODE_CANDIDATES_QUERY, {"repository_id": repository_id}
    )


def delete_repository_graph(client: Neo4jClient, repository_id: str) -> None:
    """Detach and delete all nodes and relationships belonging to repository_id."""
    # Delete all entities and relationships tagged with repository_id
    cypher_entities = """
    MATCH (n {repository_id: $repo_id})
    DETACH DELETE n
    """
    client.execute_write(cypher_entities, {"repo_id": repository_id})

    # Delete the root repository node itself if present
    cypher_repo = """
    MATCH (r:Repository {id: $repo_id})
    DETACH DELETE r
    """
    client.execute_write(cypher_repo, {"repo_id": repository_id})


def find_entities(
    client: Neo4jClient,
    repository_id: str,
    *,
    kind: str | None = None,
    file_path: str | None = None,
    skip: int = 0,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """Return paginated entity nodes filtered by kind and file_path."""
    cypher = """
    MATCH (e:Entity {repository_id: $repo_id})
    WHERE ($kind IS NULL OR $kind IN labels(e))
      AND ($file_path IS NULL OR e.file_path = $file_path)
    RETURN e.id AS id,
           e.repository_id AS repository_id,
           e.name AS name,
           e.qualified_name AS qualified_name,
           [lbl IN labels(e) WHERE lbl <> 'Entity'][0] AS kind,
           e.file_path AS file_path,
           e.line AS line,
           e.end_line AS end_line
    ORDER BY e.qualified_name
    SKIP $skip LIMIT $limit
    """
    return client.execute_query(
        cypher,
        {
            "repo_id": repository_id,
            "kind": kind,
            "file_path": file_path,
            "skip": skip,
            "limit": limit,
        },
    )


def get_entity_detail(
    client: Neo4jClient,
    repository_id: str,
    entity_id: str,
) -> dict[str, Any] | None:
    """Return an entity node along with its incoming and outgoing relationships."""
    node_cypher = """
    MATCH (e:Entity {repository_id: $repo_id, id: $entity_id})
    RETURN e.id AS id,
           e.repository_id AS repository_id,
           e.name AS name,
           e.qualified_name AS qualified_name,
           [lbl IN labels(e) WHERE lbl <> 'Entity'][0] AS kind,
           e.file_path AS file_path,
           e.line AS line,
           e.end_line AS end_line
    LIMIT 1
    """
    nodes = client.execute_query(node_cypher, {"repo_id": repository_id, "entity_id": entity_id})
    if not nodes:
        return None
    entity = nodes[0]

    incoming_cypher = """
    MATCH (src:Entity)-[r]->(e:Entity {repository_id: $repo_id, id: $entity_id})
    RETURN type(r) AS type,
           src.id AS source_id,
           src.qualified_name AS source_name,
           properties(r) AS properties
    LIMIT 200
    """
    incoming = client.execute_query(incoming_cypher, {"repo_id": repository_id, "entity_id": entity_id})

    outgoing_cypher = """
    MATCH (e:Entity {repository_id: $repo_id, id: $entity_id})-[r]->(dst:Entity)
    RETURN type(r) AS type,
           dst.id AS target_id,
           dst.qualified_name AS target_name,
           properties(r) AS properties
    LIMIT 200
    """
    outgoing = client.execute_query(outgoing_cypher, {"repo_id": repository_id, "entity_id": entity_id})

    return {
        "entity": entity,
        "incoming_relationships": incoming,
        "outgoing_relationships": outgoing,
    }


def find_file_dependencies(
    client: Neo4jClient,
    repository_id: str,
    file_path: str,
) -> dict[str, Any]:
    """Find files imported by and files importing the given file."""
    outgoing_cypher = """
    MATCH (m:Module {repository_id: $repo_id, file_path: $file_path})-[:IMPORTS]->(imp:Module)
    WHERE imp.file_path IS NOT NULL AND imp.file_path <> $file_path
    RETURN DISTINCT imp.file_path AS file
    ORDER BY file
    """
    incoming_cypher = """
    MATCH (src:Module {repository_id: $repo_id})-[:IMPORTS]->(m:Module {repository_id: $repo_id, file_path: $file_path})
    WHERE src.file_path IS NOT NULL AND src.file_path <> $file_path
    RETURN DISTINCT src.file_path AS file
    ORDER BY file
    """
    out_files = client.execute_query(outgoing_cypher, {"repo_id": repository_id, "file_path": file_path})
    in_files = client.execute_query(incoming_cypher, {"repo_id": repository_id, "file_path": file_path})

    return {
        "repository_id": repository_id,
        "file_path": file_path,
        "imported_files": [r["file"] for r in out_files if "file" in r],
        "imported_by_files": [r["file"] for r in in_files if "file" in r],
    }


def get_repository_overview(
    client: Neo4jClient, repository_id: str | None = None
) -> dict[str, Any]:
    """Return aggregated statistics on repository entities and relationships."""
    res = client.execute_query(
        REPOSITORY_OVERVIEW_QUERY, {"repository_id": repository_id}
    )
    return res[0] if res else {}


def get_graph_visualization(
    client: Neo4jClient,
    repository_id: str,
    *,
    node_limit: int = 1200,
    edge_limit: int = 4000,
) -> dict[str, Any]:
    """Return nodes and edges for the interactive knowledge graph.

    The limits are applied independently. Callers should treat the result as a
    bounded, read-only projection of the graph rather than a full export.
    """
    nodes = client.execute_query(
        GRAPH_NODES_QUERY,
        {"repository_id": repository_id, "limit": node_limit},
    )
    edges = client.execute_query(
        GRAPH_EDGES_QUERY,
        {"repository_id": repository_id, "limit": edge_limit},
    )
    return {"nodes": nodes, "edges": edges}


def find_module_import_edges(
    client: Neo4jClient,
    repository_id: str,
    *,
    limit: int = 10000,
) -> list[dict[str, Any]]:
    """Return internal module-to-module IMPORTS edges."""
    return client.execute_query(
        MODULE_IMPORT_EDGES_QUERY,
        {"repository_id": repository_id, "limit": limit},
    )


def find_module_import_cycles(
    client: Neo4jClient,
    repository_id: str,
    *,
    max_cycles: int = 25,
    limit: int = 10000,
) -> tuple[list[list[str]], bool]:
    """Detect import cycles between internal modules.

    Returns a tuple of ``(cycles, truncated)`` where each cycle is a list of
    qualified module names with the starting module repeated at the end.
    """
    edges = find_module_import_edges(client, repository_id, limit=limit)
    adjacency: dict[str, list[str]] = {}
    for edge in edges:
        source = edge.get("source")
        target = edge.get("target")
        if not source or not target:
            continue
        adjacency.setdefault(source, []).append(target)
        adjacency.setdefault(target, [])

    cycles: list[list[str]] = []
    seen: set[frozenset[str]] = set()
    truncated = False

    def _canonical_cycle(path: list[str]) -> frozenset[str]:
        return frozenset(path[:-1])

    def _walk(start: str, node: str, path: list[str], on_path: set[str], depth: int) -> None:
        nonlocal truncated
        if len(cycles) >= max_cycles:
            truncated = True
            return
        for neighbour in adjacency.get(node, []):
            if neighbour == start and len(path) >= 2:
                key = _canonical_cycle(path + [start])
                if key not in seen:
                    seen.add(key)
                    cycles.append(path + [start])
                    if len(cycles) >= max_cycles:
                        truncated = True
                        return
            elif neighbour not in on_path and depth < 12:
                on_path.add(neighbour)
                path.append(neighbour)
                _walk(start, neighbour, path, on_path, depth + 1)
                path.pop()
                on_path.remove(neighbour)

    for start in sorted(adjacency):
        _walk(start, start, [start], {start}, 1)
        if len(cycles) >= max_cycles:
            break

    return cycles, truncated

