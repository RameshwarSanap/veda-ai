"""SQLite FTS5 BM25 keyword retrieval + optional vector cosine search + RRF."""

from __future__ import annotations

import json
import math
import sqlite3
from dataclasses import dataclass
from pathlib import Path
from typing import Sequence

from app.database.db import get_connection
from app.multilingual.language import normalize_text, tokenize


@dataclass(frozen=True)
class RetrievedChunk:
    """Single retrieved passage with provenance metadata and ranking signals."""

    chunk_id: str
    doc_id: str
    title: str
    source_org: str
    category: str
    language: str
    version: str
    page_number: int
    section_heading: str
    review_status: str
    content: str
    score: float
    bm25_rank: int | None = None
    vector_rank: int | None = None


def _build_fts_query(query: str) -> str:
    """Safely convert user text to an OR-joined FTS5 MATCH expression."""
    tokens = tokenize(query, drop_stopwords=True)
    if not tokens:
        tokens = tokenize(query, drop_stopwords=False)
    safe_terms: list[str] = []
    for tok in tokens[:16]:
        escaped = tok.replace('"', '""')
        safe_terms.append(f'"{escaped}"*')
    return " OR ".join(safe_terms)


def _cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    """Compute cosine similarity between two equal-length float vectors."""
    if len(vec_a) != len(vec_b) or not vec_a:
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def _row_to_chunk(
    row: sqlite3.Row,
    score: float,
    bm25_rank: int | None = None,
    vector_rank: int | None = None,
) -> RetrievedChunk:
    return RetrievedChunk(
        chunk_id=str(row["chunk_id"]),
        doc_id=str(row["doc_id"]),
        title=str(row["title"]),
        source_org=str(row["source_org"]),
        category=str(row["category"]),
        language=str(row["language"]),
        version=str(row["version"]),
        page_number=int(row["page_number"]),
        section_heading=str(row["section_heading"] or ""),
        review_status=str(row["review_status"]),
        content=str(row["content"]),
        score=round(score, 6),
        bm25_rank=bm25_rank,
        vector_rank=vector_rank,
    )


def _fts_search(
    conn: sqlite3.Connection,
    query: str,
    category: str | None,
    approved_only: bool,
    candidate_limit: int,
) -> list[tuple[sqlite3.Row, float]]:
    """Run SQLite FTS5 BM25 search with parameterized metadata filters."""
    fts_expr = _build_fts_query(query)
    if not fts_expr:
        return []

    where_clauses = ["chunks_fts MATCH ?", "d.supersession_status = 'active'", "dv.is_current = 1"]
    params: list[object] = [fts_expr]

    if category:
        where_clauses.append("hc.name = ?")
        params.append(category)
    if approved_only:
        where_clauses.append("dv.review_status = 'approved'")

    params.append(candidate_limit)
    sql = f"""
        SELECT
            c.chunk_id,
            c.doc_id,
            d.title,
            so.name AS source_org,
            hc.name AS category,
            d.language,
            dv.version,
            c.page_number,
            c.section_heading,
            dv.review_status,
            c.content,
            bm25(chunks_fts, 0.0, 0.0, 3.0, 2.0, 2.0, 4.0, 1.0) AS rank_score
        FROM chunks_fts
        JOIN document_chunks c ON c.chunk_id = chunks_fts.chunk_id
        JOIN documents d ON d.doc_id = c.doc_id
        JOIN document_versions dv ON dv.id = c.version_id
        JOIN source_organizations so ON so.id = d.source_org_id
        JOIN healthcare_categories hc ON hc.id = d.category_id
        WHERE {' AND '.join(where_clauses)}
        ORDER BY rank_score ASC
        LIMIT ?
    """
    try:
        rows = conn.execute(sql, params).fetchall()
    except sqlite3.OperationalError:
        return []
    # Lower BM25 value means better match in SQLite FTS5; invert sign to positive relevance.
    return [(row, max(0.01, -float(row["rank_score"]))) for row in rows]


def _unicode_fallback_search(
    conn: sqlite3.Connection,
    query: str,
    category: str | None,
    approved_only: bool,
    candidate_limit: int,
) -> list[tuple[sqlite3.Row, float]]:
    """Fallback overlap search useful for Devanagari tokens where FTS5 prefixing misses inflections."""
    query_tokens = set(tokenize(query, drop_stopwords=True))
    normalized_q = normalize_text(query).lower()
    if not query_tokens and not normalized_q:
        return []

    where_clauses = ["d.supersession_status = 'active'", "dv.is_current = 1"]
    params: list[object] = []
    if category:
        where_clauses.append("hc.name = ?")
        params.append(category)
    if approved_only:
        where_clauses.append("dv.review_status = 'approved'")

    rows = conn.execute(
        f"""
        SELECT
            c.chunk_id,
            c.doc_id,
            d.title,
            so.name AS source_org,
            hc.name AS category,
            d.language,
            dv.version,
            c.page_number,
            c.section_heading,
            dv.review_status,
            c.content,
            c.keywords
        FROM document_chunks c
        JOIN documents d ON d.doc_id = c.doc_id
        JOIN document_versions dv ON dv.id = c.version_id
        JOIN source_organizations so ON so.id = d.source_org_id
        JOIN healthcare_categories hc ON hc.id = d.category_id
        WHERE {' AND '.join(where_clauses)}
        """,
        params,
    ).fetchall()

    scored: list[tuple[sqlite3.Row, float]] = []
    for row in rows:
        keywords = normalize_text(str(row["keywords"] or "")).lower()
        title = normalize_text(str(row["title"])).lower()
        content = normalize_text(str(row["content"])).lower()
        cat = normalize_text(str(row["category"])).lower()

        score = 0.0
        for tok in query_tokens:
            if tok in keywords:
                score += 4.0
            if tok in title:
                score += 2.5
            if tok in cat:
                score += 2.0
            if tok in content:
                score += 1.0
        if score > 0:
            scored.append((row, score))

    scored.sort(key=lambda item: -item[1])
    return scored[:candidate_limit]


def _vector_search(
    conn: sqlite3.Connection,
    query_embedding: Sequence[float] | None,
    category: str | None,
    approved_only: bool,
    candidate_limit: int,
) -> list[tuple[sqlite3.Row, float]]:
    """Cosine similarity search over locally stored chunk embeddings when available."""
    if not query_embedding:
        return []

    where_clauses = [
        "c.embedding_json IS NOT NULL",
        "d.supersession_status = 'active'",
        "dv.is_current = 1",
    ]
    params: list[object] = []
    if category:
        where_clauses.append("hc.name = ?")
        params.append(category)
    if approved_only:
        where_clauses.append("dv.review_status = 'approved'")

    rows = conn.execute(
        f"""
        SELECT
            c.chunk_id,
            c.doc_id,
            d.title,
            so.name AS source_org,
            hc.name AS category,
            d.language,
            dv.version,
            c.page_number,
            c.section_heading,
            dv.review_status,
            c.content,
            c.embedding_json
        FROM document_chunks c
        JOIN documents d ON d.doc_id = c.doc_id
        JOIN document_versions dv ON dv.id = c.version_id
        JOIN source_organizations so ON so.id = d.source_org_id
        JOIN healthcare_categories hc ON hc.id = d.category_id
        WHERE {' AND '.join(where_clauses)}
        """,
        params,
    ).fetchall()

    scored: list[tuple[sqlite3.Row, float]] = []
    for row in rows:
        try:
            vec = json.loads(str(row["embedding_json"]))
        except (TypeError, ValueError):
            continue
        sim = _cosine_similarity(query_embedding, vec)
        # Calibrated against measured bge-m3 scores on local KB:
        # unsupported queries peaked at ~0.309 while supported EN/HI/MR queries scored 0.624-0.698.
        if sim >= 0.45:
            scored.append((row, sim))
    scored.sort(key=lambda item: -item[1])
    return scored[:candidate_limit]


def reciprocal_rank_fusion(
    bm25_hits: list[tuple[sqlite3.Row, float]],
    vector_hits: list[tuple[sqlite3.Row, float]],
    rrf_k: int = 60,
    top_k: int = 4,
) -> list[RetrievedChunk]:
    """Combine keyword and semantic rankings using Reciprocal Rank Fusion (RRF)."""
    by_id: dict[str, sqlite3.Row] = {}
    scores: dict[str, float] = {}
    bm25_ranks: dict[str, int] = {}
    vector_ranks: dict[str, int] = {}

    for rank, (row, _raw_score) in enumerate(bm25_hits, start=1):
        cid = str(row["chunk_id"])
        by_id[cid] = row
        bm25_ranks[cid] = rank
        scores[cid] = scores.get(cid, 0.0) + 1.0 / (rrf_k + rank)

    for rank, (row, _raw_score) in enumerate(vector_hits, start=1):
        cid = str(row["chunk_id"])
        by_id[cid] = row
        vector_ranks[cid] = rank
        scores[cid] = scores.get(cid, 0.0) + 1.0 / (rrf_k + rank)

    ranked_ids = sorted(scores.keys(), key=lambda cid: (-scores[cid], cid))
    return [
        _row_to_chunk(
            by_id[cid],
            score=scores[cid],
            bm25_rank=bm25_ranks.get(cid),
            vector_rank=vector_ranks.get(cid),
        )
        for cid in ranked_ids[:top_k]
    ]


def retrieve_chunks(
    db_path: Path,
    query: str,
    category: str | None = None,
    top_k: int = 4,
    mode: str = "hybrid",
    approved_only: bool = False,
    query_embedding: Sequence[float] | None = None,
) -> tuple[list[RetrievedChunk], str]:
    """Retrieve ranked evidence chunks and report the actual retrieval mode executed."""
    candidate_limit = max(top_k * 3, 12)
    with get_connection(db_path) as conn:
        bm25_hits = _fts_search(conn, query, category, approved_only, candidate_limit)
        if not bm25_hits:
            bm25_hits = _unicode_fallback_search(conn, query, category, approved_only, candidate_limit)
            base_mode = "unicode_overlap"
        else:
            base_mode = "fts5_bm25"

        vector_hits: list[tuple[sqlite3.Row, float]] = []
        if mode == "hybrid" and query_embedding:
            vector_hits = _vector_search(conn, query_embedding, category, approved_only, candidate_limit)

    if mode == "hybrid" and query_embedding:
        if not vector_hits:
            # Semantic relevance gate: reject spurious single-word keyword collisions
            # (e.g., "graphics card" -> "MCP card") when no chunk passes cosine >= 0.45.
            return [], "hybrid_semantic_gate"
        fused = reciprocal_rank_fusion(bm25_hits, vector_hits, top_k=top_k)
        return fused, "hybrid_rrf"

    if not bm25_hits:
        return [], base_mode

    results = [
        _row_to_chunk(row, score=raw_score, bm25_rank=idx)
        for idx, (row, raw_score) in enumerate(bm25_hits[:top_k], start=1)
    ]
    return results, base_mode
