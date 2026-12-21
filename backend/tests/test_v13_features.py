"""Tests for VEDA AI v1.3: agentic workflow trace, bounded retry, SSE streaming, and OCR hook."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402


def _make_client(tmp_path: Path) -> TestClient:
    cfg = Settings(
        db_path=tmp_path / "v13.db",
        docs_dir=tmp_path / "docs",
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=tmp_path / "no_dist",
    )
    return TestClient(create_app(cfg))


def test_workflow_trace_and_bounded_category_retry(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        # Ask an immunization question inside a wrong category -> workflow retries once across all categories.
        resp = client.post(
            "/api/chat",
            json={
                "query": "immunization MCP card",
                "category": "Nutrition",
                "use_llm": False,
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["abstained"] is False
        assert data["citations"][0]["doc_id"] == "DEMO-IMM-004"

        nodes = [step["node"] for step in data["workflow_trace"]]
        assert "validate_input" in nodes
        assert "safety_gate" in nodes
        assert "hybrid_retrieve" in nodes
        assert "verify_grounding" in nodes
        retrieve_step = next(s for s in data["workflow_trace"] if s["node"] == "hybrid_retrieve")
        assert "attempt=2" in retrieve_step["detail"]


def test_sse_chat_stream_emits_meta_token_done(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        with client.stream(
            "POST",
            "/api/chat/stream",
            json={"query": "handwashing soap", "use_llm": False},
        ) as stream_resp:
            assert stream_resp.status_code == 200
            body = "".join(stream_resp.iter_text())

        assert "event: meta" in body
        assert "event: token" in body
        assert "event: done" in body
        assert "DEMO-HYG-006" in body


def test_health_exposes_tesseract_flag(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        health = client.get("/api/health").json()
        assert "tesseract_ok" in health
        assert isinstance(health["tesseract_ok"], bool)
