"""End-to-end offline RAG workflow with safety checks, citations, and abstention."""

from __future__ import annotations

import time
from pathlib import Path

from app.core.config import Settings
from app.database.db import get_connection
from app.embeddings.service import detect_available_embed_model, embed_text_local
from app.inference.ollama_client import (
    build_grounded_prompt,
    check_ollama_status,
    generate_with_ollama,
)
from app.multilingual.language import detect_language
from app.retrieval.engine import RetrievedChunk, retrieve_chunks
from app.safety.grounding import evaluate_answer_grounding
from app.safety.validator import (
    check_query_safety,
    get_abstention_message,
    get_disclaimer,
    verify_citations,
)
from app.schemas.api import ChatRequest, ChatResponse, Citation


def _to_citation(chunk: RetrievedChunk) -> Citation:
    excerpt = chunk.content if len(chunk.content) <= 280 else f"{chunk.content[:277]}..."
    return Citation(
        chunk_id=chunk.chunk_id,
        doc_id=chunk.doc_id,
        title=chunk.title,
        source_org=chunk.source_org,
        category=chunk.category,
        language=chunk.language,
        version=chunk.version,
        page_number=chunk.page_number,
        section_heading=chunk.section_heading,
        review_status=chunk.review_status,
        excerpt=excerpt,
        score=chunk.score,
    )


def _build_extractive_answer(chunks: list[RetrievedChunk], language: str) -> str:
    """Grounded, hallucination-free fallback synthesizing top retrieved excerpts directly."""
    headers = {
        "en": "Based on the local reference passages retrieved below:",
        "hi": "नीचे प्राप्त स्थानीय संदर्भ अंशों के आधार पर:",
        "mr": "खालील स्थानिक संदर्भ उताऱ्यांच्या आधारावर:",
    }
    lines = [headers.get(language, headers["en"])]
    for idx, chunk in enumerate(chunks, start=1):
        lines.append(
            f"\n[{idx}] {chunk.content} "
            f"({chunk.doc_id}, Page {chunk.page_number})"
        )
    return "\n".join(lines)


def run_rag_query(
    request: ChatRequest,
    settings: Settings,
    db_path: Path | None = None,
    retrieval_mode: str = "hybrid",
    ollama_model: str | None = None,
    embedding_model: str = "",
) -> ChatResponse:
    """Execute the controlled offline RAG pipeline."""
    start = time.perf_counter()
    active_db = db_path or settings.db_path
    active_model = ollama_model or settings.ollama_model

    detected_lang = detect_language(
        request.query,
        hint=None if request.language == "auto" else request.language,
    )
    disclaimer = get_disclaimer(detected_lang)

    # Step 1: Deterministic safety, emergency, and prompt-injection validation
    safety = check_query_safety(request.query, language=detected_lang)
    if not safety.allowed:
        elapsed = round((time.perf_counter() - start) * 1000, 2)
        return ChatResponse(
            query=request.query,
            detected_language=detected_lang,
            safety_status=safety.status,
            safety_warning=safety.warning,
            abstained=True,
            answer=safety.message or get_abstention_message(detected_lang),
            disclaimer=disclaimer,
            citations=[],
            engine="deterministic_safety_gate",
            retrieval_mode="skipped",
            latency_ms=elapsed,
        )

    # Step 2: Hybrid / FTS5 retrieval from local SQLite knowledge base
    query_embedding: list[float] | None = None
    if retrieval_mode == "hybrid":
        with get_connection(active_db) as conn:
            has_embeddings = int(
                conn.execute(
                    "SELECT COUNT(*) FROM document_chunks WHERE embedding_json IS NOT NULL"
                ).fetchone()[0]
            ) > 0
        if has_embeddings:
            embed_tag = detect_available_embed_model(
                settings.ollama_base_url,
                preferred=embedding_model,
                timeout=0.8,
            )
            if embed_tag:
                query_embedding = embed_text_local(
                    settings.ollama_base_url,
                    embed_tag,
                    request.query,
                    timeout=10.0,
                )

    chunks, executed_mode = retrieve_chunks(
        db_path=active_db,
        query=request.query,
        category=request.category or None,
        top_k=request.top_k,
        mode=retrieval_mode,
        approved_only=request.approved_only,
        query_embedding=query_embedding,
    )

    # Step 3: Evidence sufficiency gate — abstain cleanly if no matching evidence exists
    if not chunks:
        elapsed = round((time.perf_counter() - start) * 1000, 2)
        return ChatResponse(
            query=request.query,
            detected_language=detected_lang,
            safety_status=safety.status,
            safety_warning=safety.warning,
            abstained=True,
            answer=get_abstention_message(detected_lang),
            disclaimer=disclaimer,
            citations=[],
            engine="evidence_sufficiency_gate",
            retrieval_mode=executed_mode,
            latency_ms=elapsed,
        )

    # Step 4: Generate grounded response via local Ollama (if enabled & ready) else extractive mode
    answer_text: str | None = None
    engine_name = "extractive_evidence_mode"
    if request.use_llm:
        ollama_state = check_ollama_status(settings.ollama_base_url, active_model, timeout=1.0)
        if ollama_state.reachable and ollama_state.model_ready:
            prompt = build_grounded_prompt(request.query, chunks, detected_lang)
            answer_text = generate_with_ollama(
                settings.ollama_base_url,
                active_model,
                prompt,
                timeout=settings.ollama_timeout_seconds,
            )
            if answer_text:
                engine_name = f"ollama:{active_model}"

    if not answer_text:
        answer_text = _build_extractive_answer(chunks, detected_lang)

    # Step 5: Verify every attached citation exists & evaluate lexical grounding
    retrieved_ids = {c.chunk_id for c in chunks}
    raw_citations = [_to_citation(c) for c in chunks]
    valid_ids, _invalid = verify_citations((c.chunk_id for c in raw_citations), retrieved_ids)
    verified_citations = [c for c in raw_citations if c.chunk_id in valid_ids]

    grounding = evaluate_answer_grounding(answer_text, chunks)
    combined_warning = safety.warning
    if grounding.low_grounding_warning:
        combined_warning = (
            f"{combined_warning} | {grounding.low_grounding_warning}"
            if combined_warning
            else grounding.low_grounding_warning
        )

    elapsed = round((time.perf_counter() - start) * 1000, 2)
    return ChatResponse(
        query=request.query,
        detected_language=detected_lang,
        safety_status=safety.status,
        safety_warning=combined_warning,
        abstained=False,
        answer=grounding.cleaned_text,
        disclaimer=disclaimer,
        citations=verified_citations,
        engine=engine_name,
        retrieval_mode=executed_mode,
        latency_ms=elapsed,
        groundedness_score=grounding.groundedness_score,
        invalid_citations_removed=grounding.invalid_inline_refs,
    )
