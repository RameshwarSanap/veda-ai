"""Deterministic state-graph workflow for VEDA AI (no uncontrolled LLM agent loops)."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterator

from app.core.config import Settings
from app.database.db import get_connection
from app.embeddings.service import detect_available_embed_model, embed_text_local
from app.inference.ollama_client import (
    build_grounded_prompt,
    check_ollama_status,
    generate_with_ollama,
    stream_with_ollama,
)
from app.multilingual.language import detect_language, normalize_text
from app.retrieval.engine import RetrievedChunk, retrieve_chunks
from app.safety.grounding import evaluate_answer_grounding
from app.safety.validator import (
    check_query_safety,
    get_abstention_message,
    get_disclaimer,
    verify_citations,
)
from app.schemas.api import ChatRequest, ChatResponse, Citation, WorkflowStep

MAX_RETRIEVAL_ATTEMPTS = 2


@dataclass
class WorkflowState:
    """Mutable state passed sequentially through bounded workflow nodes."""

    request: ChatRequest
    settings: Settings
    db_path: Path
    retrieval_mode: str
    ollama_model: str
    embedding_model: str
    cleaned_query: str = ""
    detected_language: str = "en"
    safety_status: str = "ok"
    safety_warning: str | None = None
    blocked_message: str | None = None
    chunks: list[RetrievedChunk] = field(default_factory=list)
    executed_mode: str = "fts5_bm25"
    retrieval_attempts: int = 0
    answer_text: str = ""
    engine: str = "extractive_evidence_mode"
    abstained: bool = False
    citations: list[Citation] = field(default_factory=list)
    groundedness_score: float | None = None
    invalid_refs: list[int] = field(default_factory=list)
    trace: list[WorkflowStep] = field(default_factory=list)

    def record(self, node: str, status: str, detail: str, start_time: float) -> None:
        ms = round((time.perf_counter() - start_time) * 1000, 2)
        self.trace.append(WorkflowStep(node=node, status=status, detail=detail, duration_ms=ms))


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
    headers = {
        "en": "Based on the local reference passages retrieved below:",
        "hi": "नीचे प्राप्त स्थानीय संदर्भ अंशों के आधार पर:",
        "mr": "खालील स्थानिक संदर्भ उताऱ्यांच्या आधारावर:",
    }
    lines = [headers.get(language, headers["en"])]
    for idx, chunk in enumerate(chunks, start=1):
        lines.append(f"\n[{idx}] {chunk.content} ({chunk.doc_id}, Page {chunk.page_number})")
    return "\n".join(lines)


def _node_validate(state: WorkflowState) -> bool:
    t0 = time.perf_counter()
    state.cleaned_query = normalize_text(state.request.query)
    if not state.cleaned_query:
        state.abstained = True
        state.safety_status = "scope_warning"
        state.blocked_message = "Please enter a non-empty healthcare question."
        state.record("validate_input", "blocked", "Empty query after normalization.", t0)
        return False
    state.record("validate_input", "ok", f"Normalized length={len(state.cleaned_query)} chars.", t0)
    return True


def _node_detect_language(state: WorkflowState) -> None:
    t0 = time.perf_counter()
    hint = None if state.request.language == "auto" else state.request.language
    state.detected_language = detect_language(state.cleaned_query, hint=hint)
    state.record("detect_language", "ok", f"language={state.detected_language}", t0)


def _node_safety_gate(state: WorkflowState) -> bool:
    t0 = time.perf_counter()
    safety = check_query_safety(state.cleaned_query, language=state.detected_language)
    state.safety_status = safety.status
    state.safety_warning = safety.warning
    if not safety.allowed:
        state.abstained = True
        state.blocked_message = safety.message or get_abstention_message(state.detected_language)
        state.engine = "deterministic_safety_gate"
        state.executed_mode = "skipped"
        state.record("safety_gate", "blocked", f"status={safety.status}", t0)
        return False
    state.record("safety_gate", "ok" if safety.status == "ok" else "warning", f"status={safety.status}", t0)
    return True


def _get_query_embedding(state: WorkflowState) -> list[float] | None:
    if state.retrieval_mode != "hybrid":
        return None
    with get_connection(state.db_path) as conn:
        has_embeddings = int(
            conn.execute(
                "SELECT COUNT(*) FROM document_chunks WHERE embedding_json IS NOT NULL"
            ).fetchone()[0]
        ) > 0
    if not has_embeddings:
        return None
    embed_tag = detect_available_embed_model(
        state.settings.ollama_base_url,
        preferred=state.embedding_model,
        timeout=0.8,
    )
    if not embed_tag:
        return None
    return embed_text_local(state.settings.ollama_base_url, embed_tag, state.cleaned_query, timeout=10.0)


def _node_retrieve_bounded(state: WorkflowState) -> None:
    """Retrieve evidence with at most MAX_RETRIEVAL_ATTEMPTS (widens category filter once if empty)."""
    t0 = time.perf_counter()
    query_embedding = _get_query_embedding(state)
    active_category = state.request.category or None

    while state.retrieval_attempts < MAX_RETRIEVAL_ATTEMPTS:
        state.retrieval_attempts += 1
        chunks, mode = retrieve_chunks(
            db_path=state.db_path,
            query=state.cleaned_query,
            category=active_category,
            top_k=state.request.top_k,
            mode=state.retrieval_mode,
            approved_only=state.request.approved_only,
            query_embedding=query_embedding,
        )
        state.executed_mode = mode
        if chunks:
            state.chunks = chunks
            state.record(
                "hybrid_retrieve",
                "ok",
                f"attempt={state.retrieval_attempts}, hits={len(chunks)}, mode={mode}, category={active_category or 'all'}",
                t0,
            )
            return
        if active_category:
            # Bounded retry: relax category filter once without relaxing approved_only safety policy.
            active_category = None
        else:
            break

    state.record(
        "hybrid_retrieve",
        "empty",
        f"attempt={state.retrieval_attempts}, hits=0, mode={state.executed_mode}",
        t0,
    )


def _node_evidence_gate(state: WorkflowState) -> bool:
    t0 = time.perf_counter()
    if not state.chunks:
        state.abstained = True
        state.answer_text = get_abstention_message(state.detected_language)
        state.engine = "evidence_sufficiency_gate"
        state.record("evidence_gate", "abstained", "Insufficient supporting evidence.", t0)
        return False
    state.record("evidence_gate", "ok", f"Passed with {len(state.chunks)} supporting passage(s).", t0)
    return True


def _node_verify_and_finalize(state: WorkflowState) -> None:
    t0 = time.perf_counter()
    retrieved_ids = {c.chunk_id for c in state.chunks}
    raw_citations = [_to_citation(c) for c in state.chunks]
    valid_ids, _invalid = verify_citations((c.chunk_id for c in raw_citations), retrieved_ids)
    state.citations = [c for c in raw_citations if c.chunk_id in valid_ids]

    grounding = evaluate_answer_grounding(state.answer_text, state.chunks)
    state.answer_text = grounding.cleaned_text
    state.groundedness_score = grounding.groundedness_score
    state.invalid_refs = grounding.invalid_inline_refs
    if grounding.low_grounding_warning:
        state.safety_warning = (
            f"{state.safety_warning} | {grounding.low_grounding_warning}"
            if state.safety_warning
            else grounding.low_grounding_warning
        )
    state.record(
        "verify_grounding",
        "ok" if not grounding.invalid_inline_refs else "warning",
        f"score={grounding.groundedness_score}, invalid_refs={grounding.invalid_inline_refs}, citations={len(state.citations)}",
        t0,
    )


def _state_to_response(state: WorkflowState, total_start: float) -> ChatResponse:
    elapsed = round((time.perf_counter() - total_start) * 1000, 2)
    return ChatResponse(
        query=state.request.query,
        detected_language=state.detected_language,
        safety_status=state.safety_status,
        safety_warning=state.safety_warning,
        abstained=state.abstained,
        answer=state.blocked_message or state.answer_text,
        disclaimer=get_disclaimer(state.detected_language),
        citations=state.citations,
        engine=state.engine,
        retrieval_mode=state.executed_mode,
        latency_ms=elapsed,
        groundedness_score=state.groundedness_score,
        invalid_citations_removed=state.invalid_refs,
        workflow_trace=state.trace,
    )


def execute_workflow(
    request: ChatRequest,
    settings: Settings,
    db_path: Path | None = None,
    retrieval_mode: str = "hybrid",
    ollama_model: str | None = None,
    embedding_model: str = "",
) -> ChatResponse:
    """Run the full synchronous bounded workflow and return a traced ChatResponse."""
    total_start = time.perf_counter()
    state = WorkflowState(
        request=request,
        settings=settings,
        db_path=db_path or settings.db_path,
        retrieval_mode=retrieval_mode,
        ollama_model=ollama_model or settings.ollama_model,
        embedding_model=embedding_model,
    )

    if not _node_validate(state):
        return _state_to_response(state, total_start)
    _node_detect_language(state)
    if not _node_safety_gate(state):
        return _state_to_response(state, total_start)

    _node_retrieve_bounded(state)
    if not _node_evidence_gate(state):
        return _state_to_response(state, total_start)

    t_gen = time.perf_counter()
    generated: str | None = None
    if state.request.use_llm:
        ollama_state = check_ollama_status(state.settings.ollama_base_url, state.ollama_model, timeout=1.0)
        if ollama_state.reachable and ollama_state.model_ready:
            prompt = build_grounded_prompt(state.cleaned_query, state.chunks, state.detected_language)
            generated = generate_with_ollama(
                state.settings.ollama_base_url,
                state.ollama_model,
                prompt,
                timeout=state.settings.ollama_timeout_seconds,
            )
            if generated:
                state.engine = f"ollama:{state.ollama_model}"

    if generated:
        state.answer_text = generated
        state.record("generate_response", "ok", f"engine={state.engine}", t_gen)
    else:
        state.answer_text = _build_extractive_answer(state.chunks, state.detected_language)
        state.engine = "extractive_evidence_mode"
        state.record("generate_response", "fallback", "engine=extractive_evidence_mode", t_gen)

    _node_verify_and_finalize(state)
    return _state_to_response(state, total_start)


def stream_workflow_events(
    request: ChatRequest,
    settings: Settings,
    db_path: Path | None = None,
    retrieval_mode: str = "hybrid",
    ollama_model: str | None = None,
    embedding_model: str = "",
) -> Iterator[dict[str, object]]:
    """Yield SSE-friendly dict events: 'meta', 'token', and final 'done'."""
    total_start = time.perf_counter()
    state = WorkflowState(
        request=request,
        settings=settings,
        db_path=db_path or settings.db_path,
        retrieval_mode=retrieval_mode,
        ollama_model=ollama_model or settings.ollama_model,
        embedding_model=embedding_model,
    )

    if not _node_validate(state):
        yield {"event": "done", "data": _state_to_response(state, total_start).model_dump()}
        return
    _node_detect_language(state)
    if not _node_safety_gate(state):
        yield {"event": "done", "data": _state_to_response(state, total_start).model_dump()}
        return

    _node_retrieve_bounded(state)
    if not _node_evidence_gate(state):
        yield {"event": "done", "data": _state_to_response(state, total_start).model_dump()}
        return

    retrieved_ids = {c.chunk_id for c in state.chunks}
    state.citations = [_to_citation(c) for c in state.chunks if c.chunk_id in retrieved_ids]
    yield {
        "event": "meta",
        "data": {
            "detected_language": state.detected_language,
            "retrieval_mode": state.executed_mode,
            "citations": [c.model_dump() for c in state.citations],
            "workflow_trace": [s.model_dump() for s in state.trace],
        },
    }

    t_gen = time.perf_counter()
    streamed_parts: list[str] = []
    used_ollama = False
    if state.request.use_llm:
        ollama_state = check_ollama_status(state.settings.ollama_base_url, state.ollama_model, timeout=1.0)
        if ollama_state.reachable and ollama_state.model_ready:
            prompt = build_grounded_prompt(state.cleaned_query, state.chunks, state.detected_language)
            for token in stream_with_ollama(
                state.settings.ollama_base_url,
                state.ollama_model,
                prompt,
                timeout=state.settings.ollama_timeout_seconds,
            ):
                used_ollama = True
                streamed_parts.append(token)
                yield {"event": "token", "data": {"token": token}}

    if used_ollama and "".join(streamed_parts).strip():
        state.engine = f"ollama:{state.ollama_model}"
        state.answer_text = "".join(streamed_parts)
        state.record("generate_response", "ok", f"streamed via {state.engine}", t_gen)
    else:
        state.engine = "extractive_evidence_mode"
        state.answer_text = _build_extractive_answer(state.chunks, state.detected_language)
        state.record("generate_response", "fallback", "streamed extractive_evidence_mode", t_gen)
        yield {"event": "token", "data": {"token": state.answer_text}}

    _node_verify_and_finalize(state)
    yield {"event": "done", "data": _state_to_response(state, total_start).model_dump()}
