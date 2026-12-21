"""Tests for VEDA AI v1.7: auto-embedding on upload and batch folder ingestion CLI."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = PROJECT_ROOT / "backend"
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
for path_str in (str(BACKEND_DIR), str(SCRIPTS_DIR)):
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

from app.core.config import Settings  # noqa: E402
from app.database.db import get_connection  # noqa: E402
from app.ingestion import pipeline as ing_pipeline  # noqa: E402
from app.main import create_app  # noqa: E402
import ingest_folder  # noqa: E402


def test_auto_embed_on_ingest_stores_vectors(tmp_path: Path, monkeypatch) -> None:
    db_path = tmp_path / "auto_embed.db"
    docs_dir = tmp_path / "docs"

    monkeypatch.setattr(ing_pipeline, "detect_available_embed_model", lambda *_a, **_kw: "bge-m3:latest")
    monkeypatch.setattr(ing_pipeline, "embed_text_local", lambda *_a, **_kw: [0.1, 0.2, 0.3])

    cfg = Settings(
        db_path=db_path,
        docs_dir=docs_dir,
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=tmp_path / "no_dist",
    )
    with TestClient(create_app(cfg)) as client:
        resp = client.post(
            "/api/documents/upload",
            files={"file": ("heatwave_note.txt", b"Heatwave Safety\nDrink ORS and stay hydrated.", "text/plain")},
            data={"title": "Heatwave Note", "category": "Community health awareness"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["embedded_chunks"] == body["chunk_count"]
        assert body["embedding_model"] == "bge-m3:latest"

        with get_connection(db_path) as conn:
            row = conn.execute(
                "SELECT embedding_json FROM document_chunks WHERE doc_id = ?",
                (body["doc_id"],),
            ).fetchone()
            assert json.loads(row["embedding_json"]) == [0.1, 0.2, 0.3]


def test_auto_embed_skips_gracefully_when_ollama_offline(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(ing_pipeline, "detect_available_embed_model", lambda *_a, **_kw: None)
    cfg = Settings(
        db_path=tmp_path / "no_ollama.db",
        docs_dir=tmp_path / "docs",
        demo_seed_path=BACKEND_DIR / "app" / "data" / "demo_documents.json",
        frontend_dist_dir=tmp_path / "no_dist",
    )
    with TestClient(create_app(cfg)) as client:
        resp = client.post(
            "/api/documents/upload",
            files={"file": ("note.md", b"# Hygiene\nWash hands with soap.", "text/markdown")},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["embedded_chunks"] == 0
        assert body["chunk_count"] >= 1


def test_batch_ingest_folder_cli_dry_run_and_dedup(tmp_path: Path, monkeypatch) -> None:
    folder = tmp_path / "pdfs"
    folder.mkdir()
    (folder / "doc_a.txt").write_text("Maternal health regular ANC visits.", encoding="utf-8")
    (folder / "doc_b.md").write_text("# Sanitation\nSafe water storage.", encoding="utf-8")
    (folder / "ignored.csv").write_text("a,b\n1,2\n", encoding="utf-8")

    # Dry-run should find only supported files and exit 0
    assert ingest_folder.main(["--dir", str(folder), "--dry-run"]) == 0

    cfg = Settings(
        db_path=tmp_path / "batch.db",
        docs_dir=tmp_path / "stored_docs",
        demo_seed_path=tmp_path / "no_seed.json",
        frontend_dist_dir=tmp_path / "no_dist",
    )
    monkeypatch.setattr(ingest_folder, "get_settings", lambda: cfg)

    assert ingest_folder.main(["--dir", str(folder), "--no-embed", "--source-org", "Test NHM"]) == 0
    # Running again should skip both as SHA-256 duplicates without error
    assert ingest_folder.main(["--dir", str(folder), "--no-embed", "--source-org", "Test NHM"]) == 0

    with get_connection(cfg.db_path) as conn:
        count = int(conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0])
    assert count == 2
