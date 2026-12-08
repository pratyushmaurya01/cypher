# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Software engineers, CS/B.Tech students, and technical teams who need to understand, audit, and navigate unfamiliar Python repositories (FastAPI, Flask, Django) quickly without manually reading every file.

## Product Purpose

Cypher is a Python Code Intelligence & Knowledge Graph Platform. It parses Python repositories via static AST analysis, builds a Neo4j knowledge graph + ChromaDB vector index, and lets users explore repository structure, dependencies, call graphs, and ask natural-language questions grounded in real code evidence.

## Positioning

Combines deterministic AST + Neo4j graph traversal with hybrid vector-graph RAG and visual architecture diagrams in a single cohesive workspace—eliminating AI hallucinations about symbols, imports, and execution flows.

## Operating Context

- Desktop and mobile web browsers (360px to 1440px+).
- Dark-first developer workspace with optional light mode.
- Local development (Vite + FastAPI) and cloud-deployed frontend (Vercel) connected to FastAPI backend.

## Capabilities and Constraints

- Preserve all existing backend APIs, JWT auth, and repository/chat/graph functionality.
- Do not modify backend logic, APIs, or authentication during frontend refinement.
- Support both the multi-page dashboard (`/app`, `/app/graph`, `/app/explorer`, `/app/dependencies`, `/app/repositories`) and the `/chat` workspace.

## Brand Commitments

- Name: **CYPHER**
- Technical, precise, minimal developer-tool identity using Inter Variable (sans) and JetBrains Mono Variable (mono).

## Product Principles

1. Clarity over ornament: technical data, graphs, and code must lead without visual clutter.
2. Consistent tokens across every surface: one unified palette, spacing scale, and component language.
3. Responsive everywhere: every page, sidebar, table, and modal must work cleanly from 360px mobile to 1440px+ desktop.
