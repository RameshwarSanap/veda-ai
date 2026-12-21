"""Tests for VEDA AI v1.2: grounding verification, knowledge packages, and archive."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.retrieval.engine import RetrievedChunk  # noqa: E402
from app.safety.grounding import evaluate_answer_grounding  # noqa: E402


def _make_client(db_path: Path, docs_dir: Path, dist_dir: Path) -> TestClient:
    cfg = Settings(
        db_path=db_path,
        docs_dir=docs_dir,
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=dist_dir,
        ollama_base_url="http://127.0.0.1:11434",
    )
    return TestClient(create_app(cfg))


def test_grounding_removes_invalid_inline_citations() -> None:
    chunk = RetrievedChunk(
        chunk_id="C1",
        doc_id="DOC-1",
        title="Immunization",
        source_org="Test",
        category="Immunization",
        language="en",
        version="1.0",
        page_number=1,
        section_heading="MCP",
        review_status="approved",
        content="The MCP card tracks routine immunization dates.",
        score=1.0,
    )
    report = evaluate_answer_grounding(
        "The MCP card tracks immunization dates [1] [99].",
        [chunk],
    )
    assert "[1]" in report.cleaned_text
    assert "[99]" not in report.cleaned_text
    assert report.invalid_inline_refs == [99]
    assert report.groundedness_score >= 0.7


def test_cross_lingual_grounding_skips_false_warning_but_checks_refs() -> None:
    chunk = RetrievedChunk(
        chunk_id="C1",
        doc_id="DOC-1",
        title="Immunization",
        source_org="Test",
        category="Immunization",
        language="en",
        version="1.0",
        page_number=1,
        section_heading="MCP",
        review_status="approved",
        content="The MCP card tracks routine immunization dates.",
        score=1.0,
    )
    report = evaluate_answer_grounding(
        "लसीकरण कार्ड नियमित लसीकरणाच्या तारखा तपासण्यासाठी वापरले जाते [1] [7].",
        [chunk],
    )
    assert report.cross_lingual is True
    assert report.groundedness_score is None
    assert report.invalid_inline_refs == [7]
    assert "[7]" not in report.cleaned_text


def test_knowledge_package_export_import_and_tamper_rejection(tmp_path: Path) -> None:
    with _make_client(tmp_path / "src.db", tmp_path / "d1", tmp_path / "no1") as src:
        export = src.get("/api/packages/export", params={"name": "test-pkg", "version": "1.2.0"})
        assert export.status_code == 200
        pkg = export.json()
        assert pkg["document_count"] == 8
        assert len(pkg["integrity_sha256"]) == 64

        # Re-importing into same DB skips duplicates cleanly
        reimp = src.post(
            "/api/packages/import",
            files={"file": ("pkg.vedapkg.json", json.dumps(pkg).encode("utf-8"), "application/json")},
        )
        assert reimp.status_code == 200
        assert reimp.json()["imported_documents"] == 0
        assert reimp.json()["skipped_duplicates"] == 8

        # Tampered package must be rejected (SHA-256 mismatch)
        tampered = json.loads(json.dumps(pkg))
        tampered["documents"][0]["title"] = "Tampered Title"
        bad = src.post(
            "/api/packages/import",
            files={"file": ("bad.json", json.dumps(tampered).encode("utf-8"), "application/json")},
        )
        assert bad.status_code == 400
        assert "SHA-256 mismatch" in bad.json()["detail"]

    # Importing into a fresh DB restores all documents cleanly
    fresh_cfg = Settings(
        db_path=tmp_path / "fresh.db",
        docs_dir=tmp_path / "d2",
        demo_seed_path=tmp_path / "missing_seed.json",
        frontend_dist_dir=tmp_path / "no2",
    )
    with TestClient(create_app(fresh_cfg)) as dst:
        imp = dst.post(
            "/api/packages/import",
            files={"file": ("pkg.vedapkg.json", json.dumps(pkg).encode("utf-8"), "application/json")},
        )
        assert imp.status_code == 200
        assert imp.json()["imported_documents"] == 8
        assert dst.get("/api/documents").json()


def test_archive_document_removes_from_active_search(tmp_path: Path) -> None:
    with _make_client(tmp_path / "arch.db", tmp_path / "d3", tmp_path / "no3") as client:
        arch = client.post("/api/documents/DEMO-DIS-007/archive")
        assert arch.status_code == 200
        assert arch.json()["supersession_status"] == "superseded"

        docs = client.get("/api/documents").json()
        assert all(d["doc_id"] != "DEMO-DIS-007" for d in docs)

        hit = client.get("/api/search", params={"q": "dengue mosquito"}).json()
        assert all(r["doc_id"] != "DEMO-DIS-007" for r in hit["results"])

        missing = client.post("/api/documents/NOPE/archive")
        assert missing.status_code == 404
