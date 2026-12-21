"""Application configuration loaded from environment variables with safe local defaults."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
BACKEND_DIR = PROJECT_ROOT / "backend"
DEFAULT_DB_PATH = PROJECT_ROOT / "knowledge_base" / "veda_ai.db"
DEFAULT_DOCS_DIR = PROJECT_ROOT / "knowledge_base" / "documents"
DEFAULT_DEMO_SEED_PATH = BACKEND_DIR / "app" / "data" / "demo_documents.json"
DEFAULT_FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings for the local offline backend."""

    app_name: str = "VEDA AI"
    app_tagline: str = "Healthcare Knowledge. Beyond Connectivity."
    app_version: str = "1.0.0-dev"
    host: str = os.getenv("VEDA_HOST", "127.0.0.1")
    port: int = int(os.getenv("VEDA_PORT", "8000"))
    db_path: Path = Path(os.getenv("VEDA_DB_PATH", str(DEFAULT_DB_PATH)))
    docs_dir: Path = Path(os.getenv("VEDA_DOCS_DIR", str(DEFAULT_DOCS_DIR)))
    demo_seed_path: Path = Path(os.getenv("VEDA_SEED_PATH", str(DEFAULT_DEMO_SEED_PATH)))
    frontend_dist_dir: Path = Path(os.getenv("VEDA_FRONTEND_DIST", str(DEFAULT_FRONTEND_DIST)))
    ollama_base_url: str = os.getenv("VEDA_OLLAMA_URL", "http://127.0.0.1:11434")
    ollama_model: str = os.getenv("VEDA_OLLAMA_MODEL", "qwen3.5:4b")
    ollama_embed_model: str = os.getenv("VEDA_EMBED_MODEL", "bge-m3")
    ollama_timeout_seconds: float = float(os.getenv("VEDA_OLLAMA_TIMEOUT", "60"))
    max_upload_bytes: int = int(os.getenv("VEDA_MAX_UPLOAD_BYTES", str(25 * 1024 * 1024)))
    allowed_extensions: tuple[str, ...] = (".pdf", ".txt", ".md")
    default_top_k: int = int(os.getenv("VEDA_TOP_K", "4"))


def get_settings() -> Settings:
    """Return runtime settings instance."""
    return Settings()
