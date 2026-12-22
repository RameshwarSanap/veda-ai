"""Tests for formatted document preservation and review history audit API."""

from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings  # noqa: E402
from app.ingestion.pipeline import extract_pages_from_bytes  # noqa: E402
from app.main import create_app  # noqa: E402


def test_markdown_ingestion_preserves_headings_lists_and_tables() -> None:
    md = (
        "# Immunization Guide\n\n"
        "Routine tracking keeps children protected.\n\n"
        "- Check MCP card\n"
        "- Visit VHSND session\n\n"
        "| Visit | Purpose |\n"
        "| --- | --- |\n"
        "| Birth | Newborn screening |\n"
    )
    pages = extract_pages_from_bytes("guide.md", md.encode("utf-8"))
    assert len(pages) == 1
    content = pages[0].content
    assert "# Immunization Guide" in content
    assert "\n\n" in content
    assert "- Check MCP card" in content
    assert "| Visit | Purpose |" in content


def test_review_history_endpoint_records_reviewer_and_notes(tmp_path: Path) -> None:
    cfg = Settings(
        db_path=tmp_path / "rev.db",
        docs_dir=tmp_path / "docs",
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=tmp_path / "no_dist",
    )
    with TestClient(create_app(cfg)) as client:
        post = client.post(
            "/api/documents/DEMO-IMM-004/review",
            json={
                "reviewer": "Dr. A. Kulkarni",
                "status": "approved",
                "notes": "[Medical Officer] Checklist verified.",
            },
        )
        assert post.status_code == 200

        hist = client.get("/api/documents/DEMO-IMM-004/reviews")
        assert hist.status_code == 200
        rows = hist.json()
        assert len(rows) == 1
        assert rows[0]["reviewer"] == "Dr. A. Kulkarni"
        assert rows[0]["status"] == "approved"
        assert "Checklist verified" in rows[0]["notes"]

        missing = client.get("/api/documents/NO-SUCH-DOC/reviews")
        assert missing.status_code == 404


def test_admin_logs_endpoint_returns_audit_trail(tmp_path: Path) -> None:
    cfg = Settings(
        db_path=tmp_path / "logs.db",
        docs_dir=tmp_path / "docs",
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=tmp_path / "no_dist",
    )
    with TestClient(create_app(cfg)) as client:
        resp = client.get("/api/admin/logs", params={"limit": 20})
        assert resp.status_code == 200
        rows = resp.json()
        assert len(rows) >= 1
        assert rows[0]["event_type"] == "seed_demo_kb"


def test_document_versions_file_and_source_url(tmp_path: Path) -> None:
    import pymupdf

    cfg = Settings(
        db_path=tmp_path / "kb_meta.db",
        docs_dir=tmp_path / "docs",
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=tmp_path / "no_dist",
    )
    pdf_doc = pymupdf.open()
    page = pdf_doc.new_page()
    page.insert_text((72, 72), "Sample Guideline Page 1\nVerify source URL and versions.")
    pdf_bytes = pdf_doc.tobytes()
    pdf_doc.close()

    with TestClient(create_app(cfg)) as client:
        # Unsafe URL scheme must be rejected
        bad = client.post(
            "/api/documents/upload",
            files={"file": ("unsafe.pdf", pdf_bytes, "application/pdf")},
            data={"title": "Unsafe", "source_url": "javascript:alert(1)"},
        )
        assert bad.status_code == 400

        # Valid upload with https source_url
        ok = client.post(
            "/api/documents/upload",
            files={"file": ("sample.pdf", pdf_bytes, "application/pdf")},
            data={
                "title": "Sample Official PDF",
                "source_org": "MoHFW India",
                "source_url": "https://nhm.gov.in/sample.pdf",
                "version": "2.0",
            },
        )
        assert ok.status_code == 200
        doc_id = ok.json()["doc_id"]

        detail = client.get(f"/api/documents/{doc_id}")
        assert detail.status_code == 200
        assert detail.json()["source_url"] == "https://nhm.gov.in/sample.pdf"

        vers = client.get(f"/api/documents/{doc_id}/versions")
        assert vers.status_code == 200
        v_rows = vers.json()
        assert len(v_rows) == 1
        assert v_rows[0]["version"] == "2.0"
        assert v_rows[0]["is_current"] is True

        file_resp = client.get(f"/api/documents/{doc_id}/file")
        assert file_resp.status_code == 200
        assert file_resp.headers["content-type"].startswith("application/pdf")
        assert file_resp.content.startswith(b"%PDF")
