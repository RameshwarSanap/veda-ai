"""Normalized SQLite + FTS5 database layer for VEDA AI."""

from __future__ import annotations

import hashlib
import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from app.core.logging import get_logger
from app.multilingual.language import normalize_text

logger = get_logger(__name__)

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS source_organizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    country TEXT DEFAULT 'India',
    website_url TEXT DEFAULT '',
    notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS healthcare_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS documents (
    doc_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    source_org_id INTEGER NOT NULL,
    category_id INTEGER NOT NULL,
    language TEXT NOT NULL DEFAULT 'en',
    source_url TEXT DEFAULT '',
    supersession_status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    FOREIGN KEY (source_org_id) REFERENCES source_organizations(id),
    FOREIGN KEY (category_id) REFERENCES healthcare_categories(id)
);

CREATE TABLE IF NOT EXISTS document_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_id TEXT NOT NULL,
    version TEXT NOT NULL,
    publication_date TEXT DEFAULT '',
    checksum TEXT NOT NULL UNIQUE,
    file_name TEXT,
    review_status TEXT NOT NULL DEFAULT 'pending_review',
    is_current INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    FOREIGN KEY (doc_id) REFERENCES documents(doc_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_id TEXT NOT NULL,
    version_id INTEGER NOT NULL,
    page_number INTEGER NOT NULL,
    printed_page TEXT,
    section_heading TEXT DEFAULT '',
    content TEXT NOT NULL,
    UNIQUE(doc_id, version_id, page_number),
    FOREIGN KEY (doc_id) REFERENCES documents(doc_id) ON DELETE CASCADE,
    FOREIGN KEY (version_id) REFERENCES document_versions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_chunks (
    chunk_id TEXT PRIMARY KEY,
    doc_id TEXT NOT NULL,
    version_id INTEGER NOT NULL,
    page_number INTEGER NOT NULL,
    chunk_index INTEGER NOT NULL,
    section_heading TEXT DEFAULT '',
    content TEXT NOT NULL,
    keywords TEXT DEFAULT '',
    embedding_json TEXT,
    FOREIGN KEY (doc_id) REFERENCES documents(doc_id) ON DELETE CASCADE,
    FOREIGN KEY (version_id) REFERENCES document_versions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL,
    reviewer TEXT NOT NULL,
    status TEXT NOT NULL,
    notes TEXT DEFAULT '',
    reviewed_at TEXT NOT NULL,
    FOREIGN KEY (version_id) REFERENCES document_versions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS knowledge_packages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    package_name TEXT NOT NULL,
    package_version TEXT NOT NULL,
    checksum TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
    conv_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    language TEXT NOT NULL DEFAULT 'auto',
    model_tag TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversation_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conv_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    citations_json TEXT DEFAULT '[]',
    safety_status TEXT DEFAULT 'ok',
    safety_warning TEXT,
    disclaimer TEXT DEFAULT '',
    detected_language TEXT DEFAULT 'en',
    engine TEXT DEFAULT '',
    latency_ms REAL DEFAULT 0,
    abstained INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (conv_id) REFERENCES conversations(conv_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_conv_messages_conv_id ON conversation_messages(conv_id);
CREATE INDEX IF NOT EXISTS idx_conversations_updated ON conversations(is_pinned DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON document_chunks(doc_id);
CREATE INDEX IF NOT EXISTS idx_pages_doc_id ON document_pages(doc_id);
CREATE INDEX IF NOT EXISTS idx_versions_doc_id ON document_versions(doc_id);

CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
    chunk_id UNINDEXED,
    doc_id UNINDEXED,
    title,
    category,
    section_heading,
    keywords,
    content,
    tokenize = 'unicode61'
);
"""

DEFAULT_CATEGORIES: tuple[tuple[str, str], ...] = (
    ("ASHA worker responsibilities", "Roles, home visits, outreach, and community coordination."),
    ("Maternal healthcare", "Antenatal care (ANC), safe delivery awareness, and postnatal care."),
    ("Child healthcare", "Newborn care, growth monitoring, and common childhood illness awareness."),
    ("Immunization", "Routine immunization schedule awareness and MCP card mobilization."),
    ("Nutrition", "Balanced family nutrition, iron/anemia awareness, and feeding practices."),
    ("Hygiene and sanitation", "Handwashing, safe drinking water, and household sanitation."),
    ("Disease prevention", "Awareness of communicable and vector-borne disease prevention."),
    ("Government healthcare schemes", "Public health entitlements and community support schemes."),
    ("Community health awareness", "Health education sessions and preventive outreach."),
    ("Referral guidelines", "Warning sign escalation and PHC/CHC/hospital referral pathways."),
)

DEFAULT_SETTINGS: dict[str, str] = {
    "default_language": "auto",
    "retrieval_mode": "hybrid",
    "top_k": "4",
    "use_local_llm": "true",
    "ollama_model": "qwen3.5:4b",
    "embedding_model": "bge-m3",
    "approved_only": "false",
}


def utc_now_iso() -> str:
    """Return current UTC ISO timestamp."""
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def sha256_text(text: str) -> str:
    """Compute SHA-256 hex digest for UTF-8 text."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def sha256_bytes(data: bytes) -> str:
    """Compute SHA-256 hex digest for raw file bytes."""
    return hashlib.sha256(data).hexdigest()


def connect_db(db_path: Path) -> sqlite3.Connection:
    """Open SQLite connection with row factory and foreign keys enabled."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def get_connection(db_path: Path) -> Iterator[sqlite3.Connection]:
    """Context manager yielding a committed/rolled-back SQLite connection."""
    conn = connect_db(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _get_or_create_org(conn: sqlite3.Connection, name: str, notes: str = "") -> int:
    row = conn.execute("SELECT id FROM source_organizations WHERE name = ?", (name,)).fetchone()
    if row:
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO source_organizations (name, notes) VALUES (?, ?)",
        (name, notes),
    )
    return int(cur.lastrowid)


def _get_or_create_category(conn: sqlite3.Connection, name: str, description: str = "") -> int:
    row = conn.execute("SELECT id FROM healthcare_categories WHERE name = ?", (name,)).fetchone()
    if row:
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO healthcare_categories (name, description) VALUES (?, ?)",
        (name, description),
    )
    return int(cur.lastrowid)


def init_database(db_path: Path, demo_seed_path: Path | None = None) -> None:
    """Create schema, default categories/settings, and load demo seed once if DB is empty."""
    with get_connection(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        for cat_name, desc in DEFAULT_CATEGORIES:
            _get_or_create_category(conn, cat_name, desc)
        now = utc_now_iso()
        for key, value in DEFAULT_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)",
                (key, value, now),
            )
        doc_count = conn.execute("SELECT COUNT(*) AS cnt FROM documents").fetchone()["cnt"]
        if doc_count == 0 and demo_seed_path and demo_seed_path.exists():
            seed_demo_documents(conn, demo_seed_path)


def seed_demo_documents(conn: sqlite3.Connection, seed_path: Path) -> int:
    """Insert clearly marked DEMO placeholder documents for initial offline verification."""
    with seed_path.open("r", encoding="utf-8") as handle:
        items = json.load(handle)

    now = utc_now_iso()
    inserted = 0
    for item in items:
        doc_id = str(item["doc_id"])
        title = str(item["title"])
        source_org = str(item["source_org"])
        category = str(item["category"])
        language = str(item.get("language", "en"))
        version = str(item.get("version", "1.0-demo"))
        pub_date = str(item.get("publication_date", "2026-01-01"))
        review_status = str(item.get("review_status", "demo_unverified"))
        pages = item.get("pages", [])

        combined_text = "\n".join(str(p.get("content", "")) for p in pages)
        checksum = sha256_text(f"{doc_id}|{version}|{combined_text}")

        org_id = _get_or_create_org(
            conn,
            source_org,
            notes="Seeded DEMO placeholder organization; replace with verified official sources.",
        )
        cat_id = _get_or_create_category(conn, category)

        conn.execute(
            """
            INSERT OR IGNORE INTO documents
                (doc_id, title, source_org_id, category_id, language, source_url, supersession_status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
            """,
            (doc_id, title, org_id, cat_id, language, str(item.get("source_url", "")), now),
        )
        cur = conn.execute(
            """
            INSERT INTO document_versions
                (doc_id, version, publication_date, checksum, file_name, review_status, is_current, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (doc_id, version, pub_date, checksum, item.get("file_name"), review_status, now),
        )
        version_id = int(cur.lastrowid)

        for page in pages:
            page_num = int(page["page_number"])
            section = normalize_text(str(page.get("section_heading", "")))
            content = normalize_text(str(page.get("content", "")))
            keywords = normalize_text(" ".join(page.get("keywords", [])))
            conn.execute(
                """
                INSERT INTO document_pages
                    (doc_id, version_id, page_number, printed_page, section_heading, content)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (doc_id, version_id, page_num, str(page_num), section, content),
            )
            chunk_id = f"{doc_id}-v1-p{page_num}-c0"
            conn.execute(
                """
                INSERT INTO document_chunks
                    (chunk_id, doc_id, version_id, page_number, chunk_index, section_heading, content, keywords)
                VALUES (?, ?, ?, ?, 0, ?, ?, ?)
                """,
                (chunk_id, doc_id, version_id, page_num, section, content, keywords),
            )
            conn.execute(
                """
                INSERT INTO chunks_fts
                    (chunk_id, doc_id, title, category, section_heading, keywords, content)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (chunk_id, doc_id, title, category, section, keywords, content),
            )
        inserted += 1

    conn.execute(
        "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
        ("seed_demo_kb", f"Seeded {inserted} demo_unverified placeholder documents.", now),
    )
    logger.info("Seeded %d demo documents into SQLite knowledge base.", inserted)
    return inserted


def get_settings_map(db_path: Path) -> dict[str, str]:
    """Load persisted settings dictionary."""
    with get_connection(db_path) as conn:
        rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
    result = dict(DEFAULT_SETTINGS)
    for row in rows:
        result[str(row["key"])] = str(row["value"])
    return result


def update_settings_map(db_path: Path, updates: dict[str, str]) -> dict[str, str]:
    """Persist setting updates and record an audit row."""
    now = utc_now_iso()
    with get_connection(db_path) as conn:
        for key, value in updates.items():
            conn.execute(
                """
                INSERT INTO app_settings (key, value, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
                """,
                (key, str(value), now),
            )
        conn.execute(
            "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
            ("settings_updated", f"Updated keys: {sorted(updates.keys())}", now),
        )
    return get_settings_map(db_path)


def check_fts5_health(db_path: Path) -> bool:
    """Verify FTS5 virtual table is queryable."""
    try:
        with get_connection(db_path) as conn:
            conn.execute("SELECT count(*) FROM chunks_fts").fetchone()
        return True
    except sqlite3.Error:
        return False
