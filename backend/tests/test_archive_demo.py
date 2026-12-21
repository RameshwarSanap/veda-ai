"""Tests for scripts/archive_demo_docs.py safety guardrails."""

from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for p in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.database.db import get_connection, init_database  # noqa: E402
from app.ingestion.pipeline import ingest_document_bytes  # noqa: E402
import archive_demo_docs  # noqa: E402


def test_archive_demo_refuses_when_no_real_docs_exist(tmp_path: Path) -> None:
    db_path = tmp_path / "only_demo.db"
    init_database(db_path, BACKEND_DIR / "app" / "data" / "demo_documents.json")

    assert archive_demo_docs.archive_demo_documents(db_path, dry_run=True) == 0
    # Must refuse without --force when zero real documents exist
    assert archive_demo_docs.archive_demo_documents(db_path, dry_run=False, force=False) == 1

    with get_connection(db_path) as conn:
        active = int(conn.execute("SELECT COUNT(*) FROM documents WHERE supersession_status = 'active'").fetchone()[0])
    assert active == 8


def test_archive_demo_archives_only_demo_when_real_doc_exists(tmp_path: Path) -> None:
    db_path = tmp_path / "mixed.db"
    docs_dir = tmp_path / "docs"
    init_database(db_path, BACKEND_DIR / "app" / "data" / "demo_documents.json")

    ingest_document_bytes(
        db_path=db_path,
        docs_dir=docs_dir,
        file_name="official_guide.txt",
        raw_bytes=b"Official MoHFW maternal health guideline excerpt.",
        title="Official Guide",
        source_org="MoHFW India",
        category="Maternal healthcare",
        review_status="approved",
        auto_embed=False,
    )

    assert archive_demo_docs.archive_demo_documents(db_path, dry_run=False, force=False) == 0

    with get_connection(db_path) as conn:
        active_ids = [
            str(r["doc_id"])
            for r in conn.execute("SELECT doc_id FROM documents WHERE supersession_status = 'active'").fetchall()
        ]
        fts_demo = int(conn.execute("SELECT COUNT(*) FROM chunks_fts WHERE doc_id LIKE 'DEMO-%'").fetchone()[0])

    assert len(active_ids) == 1
    assert not active_ids[0].startswith("DEMO-")
    assert fts_demo == 0
