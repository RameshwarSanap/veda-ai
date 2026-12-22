"""Tests for VEDA AI v3.0 persistent local SQLite conversation history API."""

from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402


def test_conversations_crud_pin_rename_search_and_delete(tmp_path: Path) -> None:
    cfg = Settings(
        db_path=tmp_path / "conv.db",
        docs_dir=tmp_path / "docs",
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=tmp_path / "no_dist",
    )
    with TestClient(create_app(cfg)) as client:
        # Create two conversations
        c1 = client.post("/api/conversations", json={"title": "ORS guidance", "language": "en"}).json()
        c2 = client.post("/api/conversations", json={"title": "Maternal checkup", "language": "mr"}).json()

        # Persist messages into c1
        m_u = client.post(
            f"/api/conversations/{c1['conv_id']}/messages",
            json={"role": "user", "content": "What is ORS?"},
        )
        assert m_u.status_code == 200
        m_a = client.post(
            f"/api/conversations/{c1['conv_id']}/messages",
            json={
                "role": "assistant",
                "content": "ORS stands for Oral Rehydration Salts.",
                "safety_status": "ok",
            },
        )
        assert m_a.status_code == 200

        # Pin and rename c1
        upd = client.patch(
            f"/api/conversations/{c1['conv_id']}",
            json={"title": "Understanding ORS", "is_pinned": True},
        )
        assert upd.status_code == 200
        assert upd.json()["is_pinned"] is True
        assert upd.json()["title"] == "Understanding ORS"

        # List should put pinned c1 first
        listed = client.get("/api/conversations").json()
        assert listed[0]["conv_id"] == c1["conv_id"]
        assert listed[0]["message_count"] == 2

        # Search should match message content
        found = client.get("/api/conversations", params={"q": "Oral Rehydration"}).json()
        assert len(found) == 1
        assert found[0]["conv_id"] == c1["conv_id"]

        # Load full detail
        detail = client.get(f"/api/conversations/{c1['conv_id']}").json()
        assert len(detail["messages"]) == 2
        assert detail["messages"][1]["content"] == "ORS stands for Oral Rehydration Salts."

        # Delete c2
        deleted = client.delete(f"/api/conversations/{c2['conv_id']}")
        assert deleted.status_code == 200
        assert client.get(f"/api/conversations/{c2['conv_id']}").status_code == 404
