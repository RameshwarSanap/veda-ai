r"""Safely archive DEMO-* (demo_unverified) placeholder docs after real PDFs are ingested.

Usage:
  .\.venv\Scripts\python.exe scripts/archive_demo_docs.py --dry-run
  .\.venv\Scripts\python.exe scripts/archive_demo_docs.py
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings  # noqa: E402
from app.database.db import get_connection, init_database, utc_now_iso  # noqa: E402


def archive_demo_documents(db_path: Path, dry_run: bool = False, force: bool = False) -> int:
    with get_connection(db_path) as conn:
        demo_rows = conn.execute(
            """
            SELECT d.doc_id, d.title
            FROM documents d
            JOIN document_versions dv ON dv.doc_id = d.doc_id AND dv.is_current = 1
            WHERE d.supersession_status = 'active'
              AND (d.doc_id LIKE 'DEMO-%' OR dv.review_status = 'demo_unverified')
            ORDER BY d.doc_id ASC
            """
        ).fetchall()
        real_count = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM documents d
                JOIN document_versions dv ON dv.doc_id = d.doc_id AND dv.is_current = 1
                WHERE d.supersession_status = 'active'
                  AND d.doc_id NOT LIKE 'DEMO-%'
                  AND dv.review_status != 'demo_unverified'
                """
            ).fetchone()[0]
        )

    if not demo_rows:
        print("No active demo_unverified placeholder documents found.")
        return 0

    print(f"Active non-demo documents: {real_count}")
    print(f"Active demo_unverified documents to archive: {len(demo_rows)}")
    for row in demo_rows:
        print(f"  - {row['doc_id']} | {row['title']}")

    if dry_run:
        print("\n[DRY-RUN] No changes made.")
        return 0

    if real_count == 0 and not force:
        print(
            "\nRefusing to archive all demo docs because no real documents are active yet.\n"
            "Ingest official PDFs first with scripts/ingest_folder.py (or pass --force).",
            file=sys.stderr,
        )
        return 1

    now = utc_now_iso()
    with get_connection(db_path) as conn:
        for row in demo_rows:
            doc_id = str(row["doc_id"])
            conn.execute(
                "UPDATE documents SET supersession_status = 'superseded' WHERE doc_id = ?",
                (doc_id,),
            )
            conn.execute("DELETE FROM chunks_fts WHERE doc_id = ?", (doc_id,))
        conn.execute(
            "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
            ("demo_docs_archived", f"Archived {len(demo_rows)} demo_unverified docs.", now),
        )

    print(f"\nArchived {len(demo_rows)} demo document(s) and removed them from active FTS5 search.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Archive DEMO-* placeholder documents safely.")
    parser.add_argument("--dry-run", action="store_true", help="Preview documents without modifying DB.")
    parser.add_argument(
        "--force",
        action="store_true",
        help="Allow archiving demo docs even if zero real documents exist.",
    )
    args = parser.parse_args(argv)

    settings = get_settings()
    init_database(settings.db_path, settings.demo_seed_path)
    return archive_demo_documents(settings.db_path, dry_run=args.dry_run, force=args.force)


if __name__ == "__main__":
    raise SystemExit(main())
