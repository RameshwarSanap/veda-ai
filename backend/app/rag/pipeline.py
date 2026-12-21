"""End-to-end offline RAG pipeline delegating to the bounded agentic workflow."""

from __future__ import annotations

from pathlib import Path

from app.agents.workflow import execute_workflow
from app.core.config import Settings
from app.schemas.api import ChatRequest, ChatResponse


def run_rag_query(
    request: ChatRequest,
    settings: Settings,
    db_path: Path | None = None,
    retrieval_mode: str = "hybrid",
    ollama_model: str | None = None,
    embedding_model: str = "",
) -> ChatResponse:
    """Execute the controlled offline RAG workflow."""
    return execute_workflow(
        request=request,
        settings=settings,
        db_path=db_path,
        retrieval_mode=retrieval_mode,
        ollama_model=ollama_model,
        embedding_model=embedding_model,
    )
