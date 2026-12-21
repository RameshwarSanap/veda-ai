"""Local-only Ollama embedding generator and batch chunk reindexer."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import httpx

from app.core.logging import get_logger
from app.database.db import get_connection, utc_now_iso
from app.inference.ollama_client import _ensure_local_url

logger = get_logger(__name__)

CANDIDATE_EMBED_MODELS: tuple[str, ...] = (
    "bge-m3",
    "nomic-embed-text",
    "mxbai-embed-large",
    "all-minilm",
)


@dataclass(frozen=True)
class ReindexResult:
    """Result summary after generating local chunk embeddings."""

    model: str
    indexed: int
    total_chunks: int
    skipped: int
    ok: bool
    message: str


def detect_available_embed_model(base_url: str, preferred: str = "", timeout: float = 1.5) -> str | None:
    """Return an installed local Ollama embedding model tag if one exists."""
    try:
        safe_url = _ensure_local_url(base_url)
        with httpx.Client(timeout=timeout) as client:
            resp = client.get(f"{safe_url}/api/tags")
            resp.raise_for_status()
            names = [str(m.get("name", "")) for m in resp.json().get("models", []) if m.get("name")]
    except Exception:
        return None

    if preferred:
        for name in names:
            if name == preferred or name.startswith(f"{preferred}:"):
                return name

    for candidate in CANDIDATE_EMBED_MODELS:
        for name in names:
            if name == candidate or name.startswith(f"{candidate}:"):
                return name
    return None


def embed_text_local(
    base_url: str,
    model: str,
    text: str,
    timeout: float = 30.0,
) -> list[float] | None:
    """Generate a single embedding vector using strictly localhost Ollama."""
    if not model or not text.strip():
        return None
    try:
        safe_url = _ensure_local_url(base_url)
    except ValueError:
        return None

    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(
                f"{safe_url}/api/embed",
                json={"model": model, "input": text},
            )
            if resp.status_code == 404:
                # Compatibility fallback for older Ollama /api/embeddings route.
                resp = client.post(
                    f"{safe_url}/api/embeddings",
                    json={"model": model, "prompt": text},
                )
            resp.raise_for_status()
            data = resp.json()
            if "embeddings" in data and data["embeddings"]:
                return [float(x) for x in data["embeddings"][0]]
            if "embedding" in data and data["embedding"]:
                return [float(x) for x in data["embedding"]]
    except Exception as exc:
        logger.warning("Local embedding request failed (%s).", type(exc).__name__)
    return None


def reindex_all_chunks(
    db_path: Path,
    base_url: str,
    preferred_model: str = "",
) -> ReindexResult:
    """Compute and store embedding vectors for all current document chunks."""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT c.chunk_id, d.title, c.section_heading, c.content
            FROM document_chunks c
            JOIN documents d ON d.doc_id = c.doc_id
            JOIN document_versions dv ON dv.id = c.version_id
            WHERE dv.is_current = 1
            """
        ).fetchall()

    total = len(rows)
    active_model = detect_available_embed_model(base_url, preferred=preferred_model)
    if not active_model:
        return ReindexResult(
            model=preferred_model or "none",
            indexed=0,
            total_chunks=total,
            skipped=total,
            ok=False,
            message=(
                "No local Ollama embedding model found. Run 'ollama pull bge-m3' "
                "(multilingual EN/HI/MR) or 'ollama pull nomic-embed-text', then retry."
            ),
        )

    indexed = 0
    skipped = 0
    with get_connection(db_path) as conn:
        for row in rows:
            combined = f"{row['title']} — {row['section_heading']}\n{row['content']}"
            vec = embed_text_local(base_url, active_model, combined)
            if vec:
                conn.execute(
                    "UPDATE document_chunks SET embedding_json = ? WHERE chunk_id = ?",
                    (json.dumps(vec), str(row["chunk_id"])),
                )
                indexed += 1
            else:
                skipped += 1
        conn.execute(
            "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
            ("embeddings_reindexed", f"model={active_model}, indexed={indexed}, skipped={skipped}", utc_now_iso()),
        )

    return ReindexResult(
        model=active_model,
        indexed=indexed,
        total_chunks=total,
        skipped=skipped,
        ok=indexed > 0,
        message=f"Indexed {indexed}/{total} chunk embeddings using local model '{active_model}'.",
    )
