"""Document ingestion: PyMuPDF page extraction, chunking, dedup, and FTS5 indexing."""

from __future__ import annotations

import json
import re
import uuid
from dataclasses import dataclass
from pathlib import Path

from app.core.logging import get_logger
from app.database.db import (
    _get_or_create_category,
    _get_or_create_org,
    get_connection,
    sha256_bytes,
    utc_now_iso,
)
from app.embeddings.service import detect_available_embed_model, embed_text_local
from app.ingestion.ocr import is_tesseract_available, ocr_pdf_page_image
from app.multilingual.language import detect_language, normalize_document_text, normalize_text

logger = get_logger(__name__)


@dataclass(frozen=True)
class ExtractedPage:
    """Normalized text extracted from a single document page."""

    page_number: int
    section_heading: str
    content: str


@dataclass(frozen=True)
class IngestionResult:
    """Summary returned after attempting to ingest a local file."""

    doc_id: str
    title: str
    file_name: str
    checksum: str
    duplicate: bool
    page_count: int
    chunk_count: int
    review_status: str
    message: str
    embedded_chunks: int = 0
    embedding_model: str | None = None


def _detect_heading(text: str, default_label: str) -> str:
    """Extract a concise heading from the first short line or markdown header."""
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("#"):
            return normalize_text(stripped.lstrip("#").strip())[:120]
        if 3 <= len(stripped) <= 90:
            return normalize_text(stripped)
        break
    return default_label


def extract_pages_from_bytes(file_name: str, raw_bytes: bytes) -> list[ExtractedPage]:
    """Extract page-aware normalized text from PDF, TXT, or Markdown bytes."""
    ext = Path(file_name).suffix.lower()
    pages: list[ExtractedPage] = []

    if ext == ".pdf":
        try:
            import pymupdf
        except ImportError as exc:
            raise RuntimeError(
                "PyMuPDF (pymupdf) is required to ingest PDF files. Run pip install pymupdf."
            ) from exc

        doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
        try:
            for idx, page in enumerate(doc, start=1):
                raw_text = page.get_text("text") or ""
                if not raw_text.strip() and is_tesseract_available():
                    # Attempt local Tesseract OCR for scanned image-only PDF pages.
                    pix = page.get_pixmap(dpi=200)
                    raw_text = ocr_pdf_page_image(pix.tobytes("png"))
                cleaned = normalize_document_text(raw_text)
                if not cleaned:
                    continue
                heading = _detect_heading(raw_text, f"Page {idx}")
                pages.append(ExtractedPage(page_number=idx, section_heading=heading, content=cleaned))
        finally:
            doc.close()
    elif ext in (".txt", ".md"):
        decoded = raw_bytes.decode("utf-8", errors="replace")
        # Split on explicit form-feed page markers when present.
        raw_sections = decoded.split("\f") if "\f" in decoded else [decoded]
        for idx, section in enumerate(raw_sections, start=1):
            cleaned = normalize_document_text(section)
            if not cleaned:
                continue
            heading = _detect_heading(section, f"Section {idx}")
            pages.append(ExtractedPage(page_number=idx, section_heading=heading, content=cleaned))
    else:
        raise ValueError(f"Unsupported file type '{ext}'. Allowed: .pdf, .txt, .md")

    if not pages:
        raise ValueError(
            "No extractable text found in document. Scanned PDFs require OCR before ingestion."
        )
    return pages


def chunk_text(text: str, max_words: int = 180, overlap_words: int = 35) -> list[str]:
    """Split text into overlapping word-bounded chunks preserving reading order."""
    words = text.split()
    if not words:
        return []
    if len(words) <= max_words:
        return [" ".join(words)]

    chunks: list[str] = []
    step = max(1, max_words - overlap_words)
    start = 0
    while start < len(words):
        window = words[start : start + max_words]
        chunks.append(" ".join(window))
        if start + max_words >= len(words):
            break
        start += step
    return chunks


def _sanitize_filename(name: str) -> str:
    """Keep only a safe single filename component to prevent path traversal."""
    base = Path(name).name
    safe = re.sub(r"[^A-Za-z0-9._\-\u0900-\u097F]+", "_", base).strip("._")
    return safe or f"document_{uuid.uuid4().hex[:8]}.txt"


def ingest_document_bytes(
    db_path: Path,
    docs_dir: Path,
    file_name: str,
    raw_bytes: bytes,
    title: str | None = None,
    source_org: str = "User Uploaded Local Document",
    category: str = "Community health awareness",
    language: str = "auto",
    version: str = "1.0",
    publication_date: str = "",
    review_status: str = "pending_review",
    source_url: str = "",
    auto_embed: bool = False,
    ollama_base_url: str = "http://127.0.0.1:11434",
    preferred_embed_model: str = "bge-m3",
) -> IngestionResult:
    """Validate, deduplicate, save, extract, chunk, and FTS5-index a local document."""
    safe_name = _sanitize_filename(file_name)
    checksum = sha256_bytes(raw_bytes)

    with get_connection(db_path) as conn:
        existing = conn.execute(
            """
            SELECT dv.doc_id, d.title, dv.review_status,
                   (SELECT COUNT(*) FROM document_pages p WHERE p.version_id = dv.id) AS page_cnt,
                   (SELECT COUNT(*) FROM document_chunks c WHERE c.version_id = dv.id) AS chunk_cnt
            FROM document_versions dv
            JOIN documents d ON d.doc_id = dv.doc_id
            WHERE dv.checksum = ?
            """,
            (checksum,),
        ).fetchone()
        if existing:
            return IngestionResult(
                doc_id=str(existing["doc_id"]),
                title=str(existing["title"]),
                file_name=safe_name,
                checksum=checksum,
                duplicate=True,
                page_count=int(existing["page_cnt"]),
                chunk_count=int(existing["chunk_cnt"]),
                review_status=str(existing["review_status"]),
                message="Duplicate document detected (identical SHA-256 checksum). Skipped re-ingestion.",
            )

    pages = extract_pages_from_bytes(safe_name, raw_bytes)
    sample_text = " ".join(p.content[:300] for p in pages[:2])
    resolved_lang = detect_language(sample_text, hint=None if language == "auto" else language)
    resolved_title = normalize_text(title or Path(safe_name).stem.replace("_", " ").replace("-", " "))
    doc_id = f"DOC-{checksum[:10].upper()}"
    now = utc_now_iso()

    docs_dir.mkdir(parents=True, exist_ok=True)
    stored_path = docs_dir / f"{doc_id}_{safe_name}"
    stored_path.write_bytes(raw_bytes)

    total_chunks = 0
    inserted_chunks: list[tuple[str, str, str]] = []
    with get_connection(db_path) as conn:
        org_id = _get_or_create_org(conn, normalize_text(source_org) or "User Uploaded Local Document")
        cat_id = _get_or_create_category(conn, normalize_text(category) or "Community health awareness")

        conn.execute(
            """
            INSERT INTO documents
                (doc_id, title, source_org_id, category_id, language, source_url, supersession_status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
            """,
            (doc_id, resolved_title, org_id, cat_id, resolved_lang, source_url, now),
        )
        cur = conn.execute(
            """
            INSERT INTO document_versions
                (doc_id, version, publication_date, checksum, file_name, review_status, is_current, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (doc_id, version, publication_date, checksum, stored_path.name, review_status, now),
        )
        version_id = int(cur.lastrowid)

        for page in pages:
            conn.execute(
                """
                INSERT INTO document_pages
                    (doc_id, version_id, page_number, printed_page, section_heading, content)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (doc_id, version_id, page.page_number, str(page.page_number), page.section_heading, page.content),
            )
            page_chunks = chunk_text(page.content)
            for idx, chunk in enumerate(page_chunks):
                chunk_id = f"{doc_id}-v1-p{page.page_number}-c{idx}"
                conn.execute(
                    """
                    INSERT INTO document_chunks
                        (chunk_id, doc_id, version_id, page_number, chunk_index, section_heading, content, keywords)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (chunk_id, doc_id, version_id, page.page_number, idx, page.section_heading, chunk, ""),
                )
                conn.execute(
                    """
                    INSERT INTO chunks_fts
                        (chunk_id, doc_id, title, category, section_heading, keywords, content)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (chunk_id, doc_id, resolved_title, category, page.section_heading, "", chunk),
                )
                inserted_chunks.append((chunk_id, page.section_heading, chunk))
                total_chunks += 1

        conn.execute(
            "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
            ("document_ingested", f"doc_id={doc_id}, pages={len(pages)}, chunks={total_chunks}", now),
        )

    embedded_count = 0
    used_embed_model: str | None = None
    if auto_embed and inserted_chunks:
        used_embed_model = detect_available_embed_model(
            ollama_base_url,
            preferred=preferred_embed_model,
            timeout=1.0,
        )
        if used_embed_model:
            with get_connection(db_path) as conn:
                for chunk_id, heading, chunk_body in inserted_chunks:
                    combined = f"{resolved_title} — {heading}\n{chunk_body}"
                    vec = embed_text_local(ollama_base_url, used_embed_model, combined)
                    if vec:
                        conn.execute(
                            "UPDATE document_chunks SET embedding_json = ? WHERE chunk_id = ?",
                            (json.dumps(vec), chunk_id),
                        )
                        embedded_count += 1
            logger.info(
                "Auto-embedded %d/%d chunks for doc_id=%s using %s.",
                embedded_count,
                total_chunks,
                doc_id,
                used_embed_model,
            )

    logger.info("Ingested doc_id=%s (%d pages, %d chunks).", doc_id, len(pages), total_chunks)
    msg = "Document ingested, chunked, and indexed into SQLite FTS5."
    if embedded_count > 0 and used_embed_model:
        msg += f" Auto-embedded {embedded_count}/{total_chunks} chunk(s) with '{used_embed_model}'."
    elif auto_embed and not used_embed_model:
        msg += " Local embedding model unavailable; FTS5 keyword index is ready."

    return IngestionResult(
        doc_id=doc_id,
        title=resolved_title,
        file_name=stored_path.name,
        checksum=checksum,
        duplicate=False,
        page_count=len(pages),
        chunk_count=total_chunks,
        review_status=review_status,
        message=msg,
        embedded_chunks=embedded_count,
        embedding_model=used_embed_model,
    )
