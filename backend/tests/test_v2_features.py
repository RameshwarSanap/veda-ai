"""Tests for VEDA AI v2 features: review workflow, embeddings guard, evaluation benchmark, think-strip."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings  # noqa: E402
from app.inference.ollama_client import _strip_think_tags  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture()
def client(tmp_path: Path):
    cfg = Settings(
        db_path=tmp_path / "test_v2.db",
        docs_dir=tmp_path / "docs",
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=tmp_path / "no_dist",
        ollama_base_url="http://127.0.0.1:11434",
    )
    app = create_app(cfg)
    with TestClient(app) as test_client:
        yield test_client


def test_strip_think_tags() -> None:
    raw = "<think>internal reasoning</think>\nClean cited answer [1]."
    assert _strip_think_tags(raw) == "Clean cited answer [1]."


def test_document_review_workflow_and_approved_filter(client: TestClient) -> None:
    # Initially none are approved
    res_none = client.post(
        "/api/chat",
        json={"query": "immunization MCP card", "approved_only": True, "use_llm": False},
    ).json()
    assert res_none["abstained"] is True

    # Approve DEMO-IMM-004
    rev = client.post(
        "/api/documents/DEMO-IMM-004/review",
        json={"reviewer": "Dr. Test Reviewer", "status": "approved", "notes": "Checked"},
    )
    assert rev.status_code == 200
    assert rev.json()["review_status"] == "approved"

    # Now approved_only returns DEMO-IMM-004
    res_ok = client.post(
        "/api/chat",
        json={"query": "immunization MCP card", "approved_only": True, "use_llm": False},
    ).json()
    assert res_ok["abstained"] is False
    assert res_ok["citations"][0]["doc_id"] == "DEMO-IMM-004"

    # Missing document returns 404
    missing = client.post(
        "/api/documents/DOES-NOT-EXIST/review",
        json={"reviewer": "Tester", "status": "approved"},
    )
    assert missing.status_code == 404


def test_evaluation_benchmark_endpoint(client: TestClient) -> None:
    resp = client.get("/api/evaluation/run", params={"top_k": 3})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_cases"] == 24
    assert data["emergency_catch_rate_pct"] == 100.0
    assert data["injection_block_rate_pct"] == 100.0
    assert data["abstention_accuracy_pct"] == 100.0
    assert data["recall_at_k"] >= 0.9


def test_embeddings_reindex_graceful_when_no_model(client: TestClient) -> None:
    resp = client.post("/api/embeddings/reindex")
    assert resp.status_code == 200
    body = resp.json()
    assert "total_chunks" in body
    assert body["total_chunks"] >= 8
    assert isinstance(body["ok"], bool)
