"""Export and import integrity-checked .vedapkg.json offline knowledge bundles."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.database.db import (
    _get_or_create_category,
    _get_or_create_org,
    get_connection,
    sha256_text,
    utc_now_iso,
)
from app.multilingual.language import normalize_text

PACKAGE_FORMAT_VERSION = "1.0"


@dataclass(frozen=True)
class ImportSummary:
    """Outcome summary after verifying and importing an offline knowledge package."""

    package_name: str
    package_version: str
    checksum_verified: bool
    imported_documents: int
    skipped_duplicates: int
    message: str


def _canonical_payload_hash(documents: list[dict[str, Any]]) -> str:
    canonical = json.dumps(documents, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return sha256_text(canonical)


def export_knowledge_package(
    db_path: Path,
    package_name: str = "veda-ai-local-kb",
    package_version: str = "1.0.0",
) -> dict[str, Any]:
    """Export all active documents, pages, and chunks with a SHA-256 integrity manifest."""
    docs_payload: list[dict[str, Any]] = []
    with get_connection(db_path) as conn:
        doc_rows = conn.execute(
            """
            SELECT d.doc_id, d.title, so.name AS source_org, hc.name AS category,
                   d.language, d.source_url, dv.id AS version_id, dv.version,
                   dv.publication_date, dv.checksum, dv.file_name, dv.review_status
            FROM documents d
            JOIN document_versions dv ON dv.doc_id = d.doc_id AND dv.is_current = 1
            JOIN source_organizations so ON so.id = d.source_org_id
            JOIN healthcare_categories hc ON hc.id = d.category_id
            WHERE d.supersession_status = 'active'
            ORDER BY d.doc_id ASC
            """
        ).fetchall()

        for row in doc_rows:
            ver_id = int(row["version_id"])
            pages = [
                {
                    "page_number": int(p["page_number"]),
                    "printed_page": p["printed_page"],
                    "section_heading": str(p["section_heading"] or ""),
                    "content": str(p["content"]),
                }
                for p in conn.execute(
                    "SELECT page_number, printed_page, section_heading, content FROM document_pages WHERE version_id = ? ORDER BY page_number ASC",
                    (ver_id,),
                ).fetchall()
            ]
            chunks = [
                {
                    "chunk_id": str(c["chunk_id"]),
                    "page_number": int(c["page_number"]),
                    "chunk_index": int(c["chunk_index"]),
                    "section_heading": str(c["section_heading"] or ""),
                    "content": str(c["content"]),
                    "keywords": str(c["keywords"] or ""),
                }
                for c in conn.execute(
                    "SELECT chunk_id, page_number, chunk_index, section_heading, content, keywords FROM document_chunks WHERE version_id = ? ORDER BY page_number ASC, chunk_index ASC",
                    (ver_id,),
                ).fetchall()
            ]
            docs_payload.append(
                {
                    "doc_id": str(row["doc_id"]),
                    "title": str(row["title"]),
                    "source_org": str(row["source_org"]),
                    "category": str(row["category"]),
                    "language": str(row["language"]),
                    "source_url": str(row["source_url"] or ""),
                    "version": str(row["version"]),
                    "publication_date": str(row["publication_date"] or ""),
                    "checksum": str(row["checksum"]),
                    "file_name": row["file_name"],
                    "review_status": str(row["review_status"]),
                    "pages": pages,
                    "chunks": chunks,
                }
            )

        manifest_hash = _canonical_payload_hash(docs_payload)
        now = utc_now_iso()
        conn.execute(
            "INSERT INTO knowledge_packages (package_name, package_version, checksum, created_at) VALUES (?, ?, ?, ?)",
            (package_name, package_version, manifest_hash, now),
        )
        conn.execute(
            "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
            ("package_exported", f"name={package_name}, version={package_version}, docs={len(docs_payload)}", now),
        )

    return {
        "format_version": PACKAGE_FORMAT_VERSION,
        "package_name": package_name,
        "package_version": package_version,
        "exported_at": now,
        "document_count": len(docs_payload),
        "integrity_sha256": manifest_hash,
        "documents": docs_payload,
    }


def import_knowledge_package(db_path: Path, package: dict[str, Any]) -> ImportSummary:
    """Verify SHA-256 integrity checksum and safely import non-duplicate documents."""
    if not isinstance(package, dict) or "documents" not in package or "integrity_sha256" not in package:
        raise ValueError("Invalid knowledge package format. Missing 'documents' or 'integrity_sha256'.")

    docs = package["documents"]
    if not isinstance(docs, list):
        raise ValueError("Invalid knowledge package: 'documents' must be a list.")

    expected_hash = str(package["integrity_sha256"]).strip().lower()
    computed_hash = _canonical_payload_hash(docs).lower()
    if expected_hash != computed_hash:
        raise ValueError(
            "Package integrity verification failed (SHA-256 mismatch). Refusing to import tampered data."
        )

    pkg_name = normalize_text(str(package.get("package_name", "imported-package")))
    pkg_ver = normalize_text(str(package.get("package_version", "1.0.0")))
    now = utc_now_iso()
    imported = 0
    skipped = 0

    with get_connection(db_path) as conn:
        for item in docs:
            checksum = str(item["checksum"])
            exists = conn.execute(
                "SELECT 1 FROM document_versions WHERE checksum = ?",
                (checksum,),
            ).fetchone()
            if exists:
                skipped += 1
                continue

            doc_id = str(item["doc_id"])
            title = str(item["title"])
            category = str(item["category"])
            org_id = _get_or_create_org(conn, str(item["source_org"]))
            cat_id = _get_or_create_category(conn, category)

            conn.execute(
                """
                INSERT OR IGNORE INTO documents
                    (doc_id, title, source_org_id, category_id, language, source_url, supersession_status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
                """,
                (doc_id, title, org_id, cat_id, str(item.get("language", "en")), str(item.get("source_url", "")), now),
            )
            cur = conn.execute(
                """
                INSERT INTO document_versions
                    (doc_id, version, publication_date, checksum, file_name, review_status, is_current, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (
                    doc_id,
                    str(item.get("version", "1.0")),
                    str(item.get("publication_date", "")),
                    checksum,
                    item.get("file_name"),
                    str(item.get("review_status", "pending_review")),
                    now,
                ),
            )
            version_id = int(cur.lastrowid)

            for page in item.get("pages", []):
                conn.execute(
                    """
                    INSERT OR IGNORE INTO document_pages
                        (doc_id, version_id, page_number, printed_page, section_heading, content)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        doc_id,
                        version_id,
                        int(page["page_number"]),
                        page.get("printed_page"),
                        str(page.get("section_heading", "")),
                        str(page["content"]),
                    ),
                )

            for chunk in item.get("chunks", []):
                chunk_id = str(chunk["chunk_id"])
                conn.execute(
                    """
                    INSERT OR IGNORE INTO document_chunks
                        (chunk_id, doc_id, version_id, page_number, chunk_index, section_heading, content, keywords)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        chunk_id,
                        doc_id,
                        version_id,
                        int(chunk["page_number"]),
                        int(chunk.get("chunk_index", 0)),
                        str(chunk.get("section_heading", "")),
                        str(chunk["content"]),
                        str(chunk.get("keywords", "")),
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO chunks_fts
                        (chunk_id, doc_id, title, category, section_heading, keywords, content)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        chunk_id,
                        doc_id,
                        title,
                        category,
                        str(chunk.get("section_heading", "")),
                        str(chunk.get("keywords", "")),
                        str(chunk["content"]),
                    ),
                )
            imported += 1

        conn.execute(
            "INSERT INTO knowledge_packages (package_name, package_version, checksum, created_at) VALUES (?, ?, ?, ?)",
            (pkg_name, pkg_ver, computed_hash, now),
        )
        conn.execute(
            "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
            ("package_imported", f"name={pkg_name}, imported={imported}, skipped={skipped}", now),
        )

    return ImportSummary(
        package_name=pkg_name,
        package_version=pkg_ver,
        checksum_verified=True,
        imported_documents=imported,
        skipped_duplicates=skipped,
        message=f"SHA-256 verified. Imported {imported} document(s), skipped {skipped} duplicate(s).",
    )
