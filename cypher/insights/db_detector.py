"""Stage 4: Evidence-based database and ORM detection."""

from __future__ import annotations

import ast
import re
from pathlib import Path
from typing import Any

DB_PACKAGES: dict[str, tuple[str, str]] = {
    "psycopg2": ("postgresql", "rdbms"),
    "psycopg2-binary": ("postgresql", "rdbms"),
    "psycopg": ("postgresql", "rdbms"),
    "asyncpg": ("postgresql", "rdbms"),
    "mysqlclient": ("mysql", "rdbms"),
    "pymysql": ("mysql", "rdbms"),
    "aiomysql": ("mysql", "rdbms"),
    "cx_oracle": ("oracle", "rdbms"),
    "pymongo": ("mongodb", "document"),
    "motor": ("mongodb", "document"),
    "redis": ("redis", "keyvalue"),
}

ORM_PACKAGES = {"django", "sqlalchemy", "peewee", "tortoise-orm", "tortoise"}

CHECKED_TECHS = ["postgresql", "mysql", "sqlite", "mongodb", "redis", "raw_sql"]


def _rel(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def detect_database(repo_root: Path) -> dict[str, Any]:
    """Detect database engine, family, ORM, evidence, not_found, migrations, raw_sql."""
    evidence: list[dict[str, Any]] = []
    detected_engines: set[str] = set()
    engine = "unknown"
    family = "unknown"
    orm = "unknown"
    confidence = "low"

    # 1. Dependency files
    dep_files = list(repo_root.glob("requirements*.txt")) + [
        repo_root / "pyproject.toml",
        repo_root / "Pipfile",
        repo_root / "setup.cfg",
    ]
    for dep_file in dep_files:
        if not dep_file.is_file():
            continue
        rel = _rel(dep_file, repo_root)
        for lineno, line in enumerate(dep_file.read_text(encoding="utf-8", errors="ignore").splitlines(), start=1):
            clean = line.strip().lower()
            if not clean or clean.startswith("#"):
                continue
            pkg = re.split(r"[=<>!~\[\s;]", clean)[0]
            if pkg in DB_PACKAGES:
                eng, fam = DB_PACKAGES[pkg]
                detected_engines.add(eng)
                engine = eng
                family = fam
                confidence = "high"
                evidence.append({"kind": "dependency", "detail": pkg, "file_path": rel, "line": lineno})
            if pkg in ORM_PACKAGES:
                orm = "django" if pkg == "django" else ("sqlalchemy" if pkg == "sqlalchemy" else pkg)

    # 2. Django settings.py DATABASES
    for settings_file in repo_root.rglob("settings*.py"):
        rel = _rel(settings_file, repo_root)
        text = settings_file.read_text(encoding="utf-8", errors="ignore")
        if "dj_database_url" in text:
            evidence.append({
                "kind": "setting",
                "detail": "dj_database_url.parse (configured via environment)",
                "file_path": rel,
                "line": 1,
            })
            if engine == "unknown":
                engine = "unknown (configured via environment)"
        try:
            tree = ast.parse(text, filename=rel)
            for node in ast.walk(tree):
                if isinstance(node, ast.Assign):
                    for t in node.targets:
                        if isinstance(t, ast.Name) and t.id == "DATABASES" and isinstance(node.value, ast.Dict):
                            raw_str = ast.dump(node.value)
                            for eng_key, eng_name in [
                                ("postgresql", "postgresql"),
                                ("postgres", "postgresql"),
                                ("mysql", "mysql"),
                                ("sqlite3", "sqlite"),
                                ("oracle", "oracle"),
                            ]:
                                if eng_key in raw_str.lower():
                                    detected_engines.add(eng_name)
                                    engine = eng_name
                                    family = "rdbms"
                                    orm = "django" if orm == "unknown" else orm
                                    confidence = "high"
                                    evidence.append({
                                        "kind": "setting",
                                        "detail": f"DATABASES['default']['ENGINE'] -> {eng_name}",
                                        "file_path": rel,
                                        "line": node.lineno,
                                    })
                                    break
        except SyntaxError:
            pass

    # 3. Migrations count
    migrations = 0
    for mig in repo_root.rglob("migrations/*.py"):
        if mig.name != "__init__.py":
            migrations += 1
    for mig in repo_root.rglob("alembic/versions/*.py"):
        if mig.name != "__init__.py":
            migrations += 1

    # 4. Raw SQL count
    raw_sql = 0
    sql_pattern = re.compile(r"\b(cursor\.execute|text\(|\.raw\()\b")
    for py_file in repo_root.rglob("*.py"):
        text = py_file.read_text(encoding="utf-8", errors="ignore")
        raw_sql += len(sql_pattern.findall(text))

    not_found = [t for t in CHECKED_TECHS if t not in detected_engines and not (t == "raw_sql" and raw_sql > 0)]

    return {
        "engine": engine,
        "family": family,
        "orm": orm,
        "confidence": confidence,
        "evidence": evidence,
        "not_found": not_found,
        "migrations": migrations,
        "raw_sql": raw_sql,
    }
