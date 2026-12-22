"""FastAPI application entry point for VEDA AI (localhost offline backend)."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router as api_router
from app.core.config import Settings, get_settings
from app.core.logging import get_logger
from app.database.db import init_database

logger = get_logger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the local VEDA AI FastAPI app."""
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_database(cfg.db_path, cfg.demo_seed_path)
        logger.info("VEDA AI backend ready (db=%s).", cfg.db_path)
        yield

    app = FastAPI(
        title=cfg.app_name,
        description=f"{cfg.app_tagline} — Offline-first RAG healthcare knowledge assistant API.",
        version=cfg.app_version,
        lifespan=lifespan,
    )
    app.state.settings = cfg

    # Restrict CORS strictly to local development origins.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://127.0.0.1:5173",
            "http://localhost:5173",
            "http://127.0.0.1:8010",
            "http://localhost:8010",
        ],
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type"],
    )

    app.include_router(api_router)

    # Serve compiled React frontend if frontend/dist exists.
    dist_dir = Path(cfg.frontend_dist_dir)
    assets_dir = dist_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            return {"detail": "Not found"}
        candidate = (dist_dir / full_path).resolve()
        if dist_dir.is_dir() and candidate.is_file() and str(candidate).startswith(str(dist_dir.resolve())):
            return FileResponse(candidate)
        index_file = dist_dir / "index.html"
        if index_file.is_file():
            return FileResponse(index_file)
        return {
            "app": cfg.app_name,
            "tagline": cfg.app_tagline,
            "version": cfg.app_version,
            "api_docs": "/docs",
            "note": "Frontend build not found yet. Run npm run build inside frontend/ or start Vite dev server.",
        }

    return app


app = create_app()
