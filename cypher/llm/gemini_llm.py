"""LangChain-native Gemini client — query understanding + grounded answer generation.

Two distinct LangChain LCEL calls per chat request:
  Call 1: Query Understanding (ChatGoogleGenerativeAI -> JsonOutputParser)
  Call 2: Answer Generation (ChatGoogleGenerativeAI -> StrOutputParser)
"""

from __future__ import annotations

import json
import logging
import textwrap
from typing import Any

from cypher.config import get_settings

logger = logging.getLogger(__name__)

# Supported graph relationship types — prevents LLM hallucinations
_VALID_RELATIONSHIP_TYPES = frozenset({
    "CALLS", "DEFINES", "DEFINES_METHOD", "IMPORTS", "INHERITS",
    "INSTANTIATES", "ROUTES_TO", "INCLUDES", "CONTAINS",
})

_VALID_ENTITY_TYPES = frozenset({
    "Function", "Class", "Module", "Route", "ExternalDependency", "Repository",
})

_VALID_DIRECTIONS = frozenset({"incoming", "outgoing", "both"})
_MAX_DEPTH = 3


class GeminiLLMError(Exception):
    """Raised when Gemini LangChain calls fail."""


class GeminiClient:
    """LangChain-native Gemini client for Cypher RAG pipeline."""

    def __init__(self, api_key: str | None = None, model: str | None = None) -> None:
        settings = get_settings()

        self._api_key = api_key or settings.gemini_api_key
        self._model = model or settings.gemini_model

        if not self._api_key:
            raise GeminiLLMError("GEMINI_API_KEY is not configured in .env.")

        try:
            from langchain_google_genai import ChatGoogleGenerativeAI

            self._chat_llm = ChatGoogleGenerativeAI(
                model=self._model,
                google_api_key=self._api_key,
                temperature=0.1,
            )
            # Dedicated JSON-mode LLM for strictly guaranteed JSON blocks output
            self._json_llm = ChatGoogleGenerativeAI(
                model=self._model,
                google_api_key=self._api_key,
                temperature=0.1,
                response_mime_type="application/json",
            )
            logger.info("GeminiClient (LangChain) ready: model=%s (with native JSON mode)", self._model)
        except Exception as exc:
            raise GeminiLLMError(f"LangChain Gemini init failed: {exc}") from exc

    # ------------------------------------------------------------------
    # Call 1: Query Understanding
    # ------------------------------------------------------------------

    def understand_query(self, question: str, repository_summary: str = "") -> "QueryUnderstanding":
        """Parse user question into structured retrieval intent."""
        from cypher.schemas.rag import QueryUnderstanding
        from langchain_core.prompts import ChatPromptTemplate
        from langchain_core.output_parsers import StrOutputParser

        prompt_text = _build_understanding_prompt(question, repository_summary)
        prompt = ChatPromptTemplate.from_messages([
            ("system", "You are an expert code intelligence analyzer for Python codebases."),
            ("human", "{prompt}"),
        ])
        llm_to_use = getattr(self, "_json_llm", self._chat_llm)
        chain = prompt | llm_to_use | StrOutputParser()

        try:
            raw = chain.invoke({"prompt": prompt_text}).strip()
            # Clean markdown code block fences if returned
            if raw.startswith("```json"):
                raw = raw[7:]
            elif raw.startswith("```"):
                raw = raw[3:]
            if raw.endswith("```"):
                raw = raw[:-3]
            raw = raw.strip()

            data = json.loads(raw)
            understanding = QueryUnderstanding.model_validate(data)
            _sanitize_understanding(understanding)
            return understanding
        except Exception as exc:
            logger.error("LangChain understand_query failed: %s", exc)
            raise GeminiLLMError(f"Query understanding failed: {exc}") from exc

    # ------------------------------------------------------------------
    # Call 2: Final Answer Generation (Dynamic JSON Blocks)
    # ------------------------------------------------------------------

    def generate_answer(
        self,
        question: str,
        understanding: "QueryUnderstanding",
        evidence_context: str,
        citations: list[Any] | None = None,
    ) -> dict[str, Any]:
        """Generate dynamic UI blocks (markdown, code, diagram, table, chart, callout, sources)."""
        from langchain_core.prompts import ChatPromptTemplate
        from langchain_core.output_parsers import StrOutputParser

        prompt_text = _build_generation_prompt(question, understanding, evidence_context, citations)
        prompt = ChatPromptTemplate.from_messages([
            ("system", "You are Cypher, an expert code intelligence platform. You strictly output valid JSON with an ordered 'blocks' array."),
            ("human", "{prompt}"),
        ])
        llm_to_use = getattr(self, "_json_llm", self._chat_llm)
        chain = prompt | llm_to_use | StrOutputParser()

        try:
            raw = chain.invoke({"prompt": prompt_text}).strip()
            if not raw:
                raise GeminiLLMError("Gemini returned an empty answer.")

            blocks = _extract_json_blocks(raw)

            # If no structured blocks were parsed, fallback to markdown string
            if not blocks:
                blocks = [{"type": "markdown", "content": raw}]

            # Synthesize text answer for search indexing / fallback compatibility
            text_parts = []
            for b in blocks:
                b_type = b.get("type")
                if b_type == "markdown":
                    text_parts.append(b.get("content", ""))
                elif b_type == "code":
                    header = f"# {b.get('file_path', '')} (Lines {b.get('lines', '')})".strip()
                    text_parts.append(f"```{b.get('language', 'python')}\n{header}\n{b.get('code', '')}\n```")
                elif b_type == "callout":
                    text_parts.append(f"> **{b.get('title', 'Note')}**: {b.get('content', '')}")
                elif b_type == "diagram":
                    text_parts.append(f"```{b.get('diagram_type', 'mermaid')}\n{b.get('code', '')}\n```")
            
            final_text = "\n\n".join(part for part in text_parts if part) or raw

            return {
                "final_answer": final_text,
                "blocks": blocks,
            }
        except Exception as exc:
            logger.error("LangChain generate_answer failed: %s", exc)
            raise GeminiLLMError(f"Answer generation failed: {exc}") from exc


# ---------------------------------------------------------------------------
# Prompt builders
# ---------------------------------------------------------------------------

def _build_understanding_prompt(question: str, repo_summary: str) -> str:
    return textwrap.dedent(f"""
    Analyze the user's question and return structured JSON for retrieval from a Code Knowledge Graph (Neo4j) and Vector search (ChromaDB).

    ## Repository summary:
    {repo_summary or "No summary available."}

    ## User question:
    "{question}"

    ## Output format (respond ONLY with valid JSON):
    {{
      "intent": "<one of: locate_symbol | trace_calls | explain_model | find_route | impact_analysis | architecture_overview | debug_error | generic_search | greeting>",
      "language": "<detected language: english | hindi | hinglish>",
      "entities": ["<symbol names, class names, function names, or file names like views.py, urls.py mentioned>"],
      "keywords": ["<relevant technical keywords for semantic search>"],
      "search_queries": [
        "<rephrased search query 1 optimized for embedding search>",
        "<rephrased search query 2>"
      ],
      "retrieval": {{
        "vector": true,
        "graph": true
      }},
      "graph_search": {{
        "entity_types": ["<from: Function, Class, Module, Route>"],
        "relationship_types": ["<from: CALLS, DEFINES, IMPORTS, INHERITS, INSTANTIATES, ROUTES_TO>"],
        "direction": "<incoming | outgoing | both>",
        "max_depth": 2
      }},
      "is_deterministic": false
    }}

    Rules:
    - If user says a greeting (like 'hi', 'hello', 'hey', 'namaste'), set intent to 'greeting'.
    - If user asks about a specific file (e.g. 'views.py', 'models.py', 'urls.py'), put that file name in 'entities' and 'keywords', and search for functions/classes defined inside it.
    - If user asks for all URLs or routes, set intent to 'find_route' and include 'urls.py' in entities.
    - For impact analysis questions (what breaks if X changes), use direction: 'both' and max_depth: 3.
    - Return ONLY the JSON object. No explanation text.
    """).strip()


def _build_generation_prompt(
    question: str,
    understanding: "QueryUnderstanding",
    evidence_context: str,
    citations: list[Any] | None = None,
) -> str:
    if understanding.intent == "greeting":
        return (
            "The user has sent a greeting: \"" + question + "\".\n"
            "Respond warmly and concisely in " + understanding.language + ".\n"
            "Introduce yourself as Cypher, their codebase assistant.\n"
            "Output valid JSON with a single markdown block:\n"
            "{\n"
            "  \"blocks\": [\n"
            "    {\n"
            "      \"type\": \"markdown\",\n"
            "      \"content\": \"Hello! I am **Cypher**, your codebase intelligence assistant. How can I help you explore your repository today?\"\n"
            "    }\n"
            "  ]\n"
            "}\n"
            "Respond strictly with the JSON object."
        )

    template = textwrap.dedent("""
    You are Cypher, an expert code intelligence platform for Python repositories.
    Answer the user's question with technical precision, grounded ONLY in the retrieved code evidence.

<<<<<<< HEAD
    ## Instructions
    - Directly answer the user's question using the retrieved code evidence below in clear, easy-to-understand natural language.
    - Do NOT include raw source code or markdown code blocks unless the user explicitly asks for code (e.g. "show me the code", "code dikhao", "write the code").
    - Mention the relevant file names, function/class names, and line numbers as references without dumping code.
    - Clearly state which file and which lines contain each relevant piece of code.
    - Do NOT output unrelated files or unrelated symbols. Stay strictly focused on the user's specific question.
    - Respond in the user's language ({understanding.language}). If they asked in Hinglish or Hindi, respond naturally in Hinglish or Hindi with clear technical terms.
=======
    ## STRICT OUTPUT FORMAT:
    You MUST return ONLY a JSON object with an ordered "blocks" array:
    {
      "blocks": [
        ...
      ]
    }

    ## 7 SUPPORTED BLOCK TYPES:
    1. "markdown":
       Used for written explanations, section titles, bullet lists, bold highlights.
       Schema: { "type": "markdown", "content": "Markdown text..." }

    2. "code":
       Used when displaying exact source code snippets from the repository.
       Schema: { "type": "code", "language": "python", "file_path": "path/file.py", "lines": "10-25", "code": "source code here..." }

    3. "diagram":
       Used when visualizing architecture, database schema, or execution flow.
       ONLY generate a diagram when it provides genuine visual clarity (e.g. models relationship, system architecture, call pipeline).
       Schema: { "type": "diagram", "diagram_type": "mermaid", "title": "Diagram Title", "code": "erDiagram\\n    USER ||--o{ TODO : \\"owns\\"\\n    USER {\\n        int id PK\\n    }\\n    TODO {\\n        int id PK\\n        int user_id FK\\n    }" }
       (Supported mermaid types: erDiagram, graph TD, graph LR, sequenceDiagram, classDiagram)

    ## MERMAID DIAGRAM SYNTAX RULES (CRITICAL):
    When generating a "diagram" block:
    - For Database ER diagrams, use "erDiagram" with strict Mermaid syntax.
      NEVER attach attribute blocks to relationship lines (e.g. "USER ||--o{ TODO : owns {" is INVALID).
      ALWAYS declare relationships and entities on SEPARATE lines:
      erDiagram
          USER ||--o{ TODO : "owns"
          USER {
              int id PK
              string username
              string email
          }
          TODO {
              int id PK
              string title
              boolean is_done
              datetime created_at
              int user_id FK
          }
    - For Architecture & Flow diagrams, use "graph LR" or "graph TD" with clean labeled nodes:
      IMPORTANT: For node labels inside the diagram code string, use single quotes like Node['Label'] so you never create invalid unescaped double quotes in JSON:
      graph LR
          Trigger['Trigger'] -.-> Orch['Orchestrator']
          Orch --> Res['Research']
          Orch --> Sup['Support']
          Orch --> Fin['Finance']
          Res -.-> DB['Daily brief']
          Sup -.-> DB
          Fin -.-> DB

    4. "table":
       Used when comparing items, listing model fields, routes, or configurations in a structured tabular way.
       Schema: { "type": "table", "title": "Table Title", "headers": ["Column 1", "Column 2"], "rows": [["val 1", "val 2"]] }

    5. "chart":
       Used ONLY when quantitative distribution or metrics are genuinely relevant (e.g., file types, function counts).
       Schema: { "type": "chart", "chart_type": "bar", "title": "Chart Title", "data": [{"label": "Item A", "value": 10}] }

    6. "callout":
       Used for key takeaways, architectural caveats, breaking change warnings, or tips.
       Schema: { "type": "callout", "variant": "info", "title": "Important Note", "content": "Key takeaway..." }
       (Variants: "info" | "warning" | "tip" | "note")

    7. "sources":
       Used to explicitly cite the exact files and lines from the repository that were referenced.
       Schema: { "type": "sources", "title": "Referenced Code Locations", "items": [{"file_path": "path/file.py", "lines": "10-25", "symbol": "SymbolName", "type": "Class"}] }

    ## CRITICAL RULES FOR GENERATION:
    - SELECTIVITY: ONLY generate blocks that have genuine utility for this specific question. Do NOT generate unnecessary diagrams, charts, or tables if they don't add real value.
    - FLEXIBLE SEQUENCE: The structure is dynamic. You choose which blocks to generate and their logical sequence. For example:
      - Architecture question: Markdown -> Diagram -> Markdown -> Code -> Sources
      - Database question: Markdown -> Diagram (erDiagram) -> Table (fields) -> Code -> Callout -> Sources
      - Simple function query: Markdown -> Code -> Sources
      - General question: Markdown -> Sources
    - GROUNDING: Never hallucinate or invent code, files, or relationships. Only use the retrieved code evidence.
    - LANGUAGE: Respond in the user's language (__LANGUAGE__). If they asked in Hinglish or Hindi, respond naturally in Hinglish or Hindi with clear technical terms.
    - VALID JSON ONLY: Return ONLY the valid JSON object. Do not include any text outside the JSON object.
>>>>>>> f596bdf79fd8cf3e01d4fad869e44f4c64a5f896

    ## User question:
    __QUESTION__

    ## Detected intent:
    __INTENT__

    ## Retrieved code evidence:
    __EVIDENCE__
    """).strip()

    return (
        template
        .replace("__LANGUAGE__", str(understanding.language))
        .replace("__QUESTION__", question)
        .replace("__INTENT__", str(understanding.intent))
        .replace("__EVIDENCE__", evidence_context)
    )


def _repair_mermaid_syntax(code: str) -> str:
    """Auto-repair common LLM Mermaid syntax mistakes (e.g. malformed erDiagram relations)."""
    import re
    cleaned = re.sub(r"^```(?:mermaid)?\s*", "", code.strip(), flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()

    # Fix erDiagram where attributes block is appended directly to relationship line
    # e.g.: USER ||--o{ TODO : owns { -> USER ||--o{ TODO : "owns"\n    TODO {
    def fix_er_line(match):
        ent1 = match.group(1)
        rel = match.group(2).strip()
        ent2 = match.group(3)
        label = match.group(4).strip().strip('"\'')
        return f'{ent1} {rel} {ent2} : "{label}"\n    {ent2} {{'

    pattern = re.compile(r'([A-Za-z0-9_]+)\s+([|o\{\}\.\-]+)\s+([A-Za-z0-9_]+)\s*:\s*([^\{\n]+)\s*\{')
    cleaned = pattern.sub(fix_er_line, cleaned)
    return cleaned


def _repair_json_string(s: str) -> str:
    """Fix common LLM JSON syntax mistakes such as unescaped quotes in Mermaid nodes."""
    import re
    # Fix unescaped double quotes inside Mermaid nodes or bracket labels: ["..."] -> ['...']
    fixed = re.sub(r'\["([^"\]\n\r]+)"\]', r"['\1']", s)
    # Fix unescaped double quotes inside parentheses: ("...") -> ('...')
    fixed = re.sub(r'\("([^"\)\n\r]+)"\)', r"('\1')", fixed)
    return fixed


def _extract_json_blocks(raw: str) -> list[dict[str, Any]]:
    """Robustly extract and parse blocks array from Gemini output."""
    import re
    cleaned = raw.strip()

    # 1. Match code fence ```json ... ``` or ``` ... ```
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned, re.IGNORECASE)
    if fence_match:
        candidate = fence_match.group(1).strip()
    else:
        first_brace = cleaned.find('{')
        last_brace = cleaned.rfind('}')
        if first_brace != -1 and last_brace != -1:
            candidate = cleaned[first_brace : last_brace + 1].strip()
        else:
            candidate = cleaned

    # Pre-repair unescaped quotes in mermaid node labels
    candidate_repaired = _repair_json_string(candidate)

    for text_to_try in (candidate_repaired, candidate):
        try:
            data = json.loads(text_to_try)
            if isinstance(data, dict) and "blocks" in data and isinstance(data["blocks"], list):
                return _sanitize_blocks(data["blocks"])
        except Exception:
            pass

        try:
            data = json.loads(text_to_try, strict=False)
            if isinstance(data, dict) and "blocks" in data and isinstance(data["blocks"], list):
                return _sanitize_blocks(data["blocks"])
        except Exception:
            pass

    logger.warning("All JSON parsing strategies failed for Gemini output.")
    return []


def _sanitize_blocks(blocks: list[Any]) -> list[dict[str, Any]]:
    """Ensure every block has a valid supported type and required fields."""
    valid_types = {"markdown", "code", "diagram", "table", "chart", "callout", "sources"}
    sanitized = []

    for b in blocks:
        if not isinstance(b, dict):
            continue
        b_type = b.get("type", "").strip().lower()
        if b_type not in valid_types:
            continue

        if b_type == "markdown":
            content = str(b.get("content", "")).strip()
            if content:
                sanitized.append({"type": "markdown", "content": content})

        elif b_type == "code":
            code = str(b.get("code", "")).strip()
            if code:
                sanitized.append({
                    "type": "code",
                    "language": str(b.get("language", "python")),
                    "file_path": str(b.get("file_path", "")),
                    "lines": str(b.get("lines", "")),
                    "code": code,
                })

        elif b_type == "diagram":
            raw_code = str(b.get("code", "")).strip()
            if raw_code:
                sanitized.append({
                    "type": "diagram",
                    "diagram_type": str(b.get("diagram_type", "mermaid")),
                    "title": str(b.get("title", "")),
                    "code": _repair_mermaid_syntax(raw_code),
                })

        elif b_type == "table":
            headers = b.get("headers", [])
            rows = b.get("rows", [])
            if isinstance(headers, list) and isinstance(rows, list) and headers:
                sanitized.append({
                    "type": "table",
                    "title": str(b.get("title", "")),
                    "headers": [str(h) for h in headers],
                    "rows": [[str(cell) for cell in row] if isinstance(row, list) else [str(row)] for row in rows],
                })

        elif b_type == "chart":
            data = b.get("data", [])
            if isinstance(data, list) and data:
                sanitized.append({
                    "type": "chart",
                    "chart_type": str(b.get("chart_type", "bar")),
                    "title": str(b.get("title", "")),
                    "data": [
                        {"label": str(item.get("label", "")), "value": float(item.get("value", 0))}
                        for item in data if isinstance(item, dict)
                    ],
                })

        elif b_type == "callout":
            content = str(b.get("content", "")).strip()
            if content:
                sanitized.append({
                    "type": "callout",
                    "variant": str(b.get("variant", "info")).lower(),
                    "title": str(b.get("title", "Note")),
                    "content": content,
                })

        elif b_type == "sources":
            items = b.get("items", [])
            if isinstance(items, list) and items:
                sanitized.append({
                    "type": "sources",
                    "title": str(b.get("title", "Referenced Sources")),
                    "items": [
                        {
                            "file_path": str(item.get("file_path", "")),
                            "lines": str(item.get("lines", "")),
                            "symbol": str(item.get("symbol", "")),
                            "type": str(item.get("type", "")),
                        }
                        for item in items if isinstance(item, dict)
                    ],
                })

    return sanitized


def _sanitize_understanding(u: "QueryUnderstanding") -> None:
    """Enforce safe bounds on what the LLM returned."""
    if u.graph_search:
        u.graph_search.max_depth = min(u.graph_search.max_depth, _MAX_DEPTH)
        u.graph_search.relationship_types = [
            r for r in u.graph_search.relationship_types if r in _VALID_RELATIONSHIP_TYPES
        ]
        u.graph_search.entity_types = [
            e for e in u.graph_search.entity_types if e in _VALID_ENTITY_TYPES
        ]
        if u.graph_search.direction not in _VALID_DIRECTIONS:
            u.graph_search.direction = "both"

    u.search_queries = u.search_queries[:5]
    u.entities = u.entities[:10]
    u.keywords = u.keywords[:10]
