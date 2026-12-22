"""FastAPI routes covering chat RAG, search, documents, ingestion, settings, and health."""

from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, StreamingResponse

from app.agents.workflow import stream_workflow_events

from app.core.config import Settings
from app.database.db import (
    check_fts5_health,
    get_connection,
    get_settings_map,
    update_settings_map,
    utc_now_iso,
)
from app.embeddings.service import (
    detect_available_embed_model,
    embed_text_local,
    reindex_all_chunks,
)
from app.evaluation.runner import format_eval_markdown, resolve_eval_dataset, run_evaluation
from app.inference.ollama_client import check_ollama_status
from app.ingestion.ocr import is_tesseract_available
from app.ingestion.pipeline import ingest_document_bytes
from app.multilingual.language import detect_language
from app.packages.manager import export_knowledge_package, import_knowledge_package
from app.rag.pipeline import run_rag_query
from app.retrieval.engine import retrieve_chunks
from app.schemas.api import (
    ArchiveResponse,
    AuditLogItem,
    CategoryItem,
    ChatRequest,
    ChatResponse,
    ConversationCreateRequest,
    ConversationDetail,
    ConversationMessageCreate,
    ConversationMessageItem,
    ConversationSummary,
    ConversationUpdateRequest,
    DocumentDetail,
    DocumentSummary,
    DocumentVersionItem,
    EvalSummary,
    HealthResponse,
    PackageImportResponse,
    PageDetail,
    ReindexResponse,
    ReviewHistoryItem,
    ReviewRequest,
    ReviewResponse,
    SearchResponse,
    SearchResultItem,
    SettingsPayload,
    UploadResponse,
)

router = APIRouter(prefix="/api", tags=["veda-ai"])


def _settings(request: Request) -> Settings:
    return request.app.state.settings


@router.get("/conversations", response_model=list[ConversationSummary])
def list_conversations(
    request: Request,
    q: str = Query(default="", max_length=200),
) -> list[ConversationSummary]:
    settings = _settings(request)
    search = q.strip()
    where = ""
    params: list[object] = []
    if search:
        where = "WHERE c.title LIKE ? OR EXISTS (SELECT 1 FROM conversation_messages m2 WHERE m2.conv_id = c.conv_id AND m2.content LIKE ?)"
        pat = f"%{search}%"
        params.extend([pat, pat])

    with get_connection(settings.db_path) as conn:
        rows = conn.execute(
            f"""
            SELECT c.conv_id, c.title, c.is_pinned, c.language, c.model_tag,
                   c.created_at, c.updated_at,
                   (SELECT COUNT(*) FROM conversation_messages m WHERE m.conv_id = c.conv_id) AS msg_count
            FROM conversations c
            {where}
            ORDER BY c.is_pinned DESC, c.updated_at DESC
            LIMIT 100
            """,
            params,
        ).fetchall()
    return [
        ConversationSummary(
            conv_id=str(r["conv_id"]),
            title=str(r["title"]),
            is_pinned=bool(r["is_pinned"]),
            language=str(r["language"]),
            model_tag=str(r["model_tag"] or ""),
            message_count=int(r["msg_count"]),
            created_at=str(r["created_at"]),
            updated_at=str(r["updated_at"]),
        )
        for r in rows
    ]


@router.post("/conversations", response_model=ConversationSummary)
def create_conversation(payload: ConversationCreateRequest, request: Request) -> ConversationSummary:
    settings = _settings(request)
    conv_id = f"conv-{uuid.uuid4().hex[:12]}"
    now = utc_now_iso()
    title = payload.title.strip() or "New conversation"
    with get_connection(settings.db_path) as conn:
        conn.execute(
            """
            INSERT INTO conversations (conv_id, title, is_pinned, language, model_tag, created_at, updated_at)
            VALUES (?, ?, 0, ?, ?, ?, ?)
            """,
            (conv_id, title, payload.language, payload.model_tag, now, now),
        )
    return ConversationSummary(
        conv_id=conv_id,
        title=title,
        is_pinned=False,
        language=payload.language,
        model_tag=payload.model_tag,
        message_count=0,
        created_at=now,
        updated_at=now,
    )


@router.get("/conversations/{conv_id}", response_model=ConversationDetail)
def get_conversation(conv_id: str, request: Request) -> ConversationDetail:
    settings = _settings(request)
    with get_connection(settings.db_path) as conn:
        row = conn.execute(
            """
            SELECT conv_id, title, is_pinned, language, model_tag, created_at, updated_at
            FROM conversations WHERE conv_id = ?
            """,
            (conv_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        msgs = conn.execute(
            """
            SELECT id, conv_id, role, content, citations_json, safety_status, safety_warning,
                   disclaimer, detected_language, engine, latency_ms, abstained, created_at
            FROM conversation_messages
            WHERE conv_id = ?
            ORDER BY id ASC
            """,
            (conv_id,),
        ).fetchall()

    items: list[ConversationMessageItem] = []
    for m in msgs:
        try:
            raw_cits = json.loads(str(m["citations_json"] or "[]"))
        except ValueError:
            raw_cits = []
        items.append(
            ConversationMessageItem(
                id=int(m["id"]),
                conv_id=str(m["conv_id"]),
                role=str(m["role"]),
                content=str(m["content"]),
                citations=raw_cits,
                safety_status=str(m["safety_status"] or "ok"),
                safety_warning=m["safety_warning"],
                disclaimer=str(m["disclaimer"] or ""),
                detected_language=str(m["detected_language"] or "en"),
                engine=str(m["engine"] or ""),
                latency_ms=float(m["latency_ms"] or 0.0),
                abstained=bool(m["abstained"]),
                created_at=str(m["created_at"]),
            )
        )
    return ConversationDetail(
        conv_id=str(row["conv_id"]),
        title=str(row["title"]),
        is_pinned=bool(row["is_pinned"]),
        language=str(row["language"]),
        model_tag=str(row["model_tag"] or ""),
        message_count=len(items),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
        messages=items,
    )


@router.patch("/conversations/{conv_id}", response_model=ConversationSummary)
def update_conversation(
    conv_id: str,
    payload: ConversationUpdateRequest,
    request: Request,
) -> ConversationSummary:
    settings = _settings(request)
    now = utc_now_iso()
    with get_connection(settings.db_path) as conn:
        row = conn.execute(
            "SELECT conv_id, title, is_pinned, language, model_tag, created_at FROM conversations WHERE conv_id = ?",
            (conv_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        new_title = payload.title.strip() if payload.title is not None else str(row["title"])
        new_pinned = int(payload.is_pinned) if payload.is_pinned is not None else int(row["is_pinned"])
        conn.execute(
            "UPDATE conversations SET title = ?, is_pinned = ?, updated_at = ? WHERE conv_id = ?",
            (new_title, new_pinned, now, conv_id),
        )
        msg_count = int(
            conn.execute("SELECT COUNT(*) FROM conversation_messages WHERE conv_id = ?", (conv_id,)).fetchone()[0]
        )
    return ConversationSummary(
        conv_id=conv_id,
        title=new_title,
        is_pinned=bool(new_pinned),
        language=str(row["language"]),
        model_tag=str(row["model_tag"] or ""),
        message_count=msg_count,
        created_at=str(row["created_at"]),
        updated_at=now,
    )


@router.delete("/conversations/{conv_id}")
def delete_conversation(conv_id: str, request: Request):
    settings = _settings(request)
    with get_connection(settings.db_path) as conn:
        cur = conn.execute("DELETE FROM conversations WHERE conv_id = ?", (conv_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "conv_id": conv_id}


@router.post("/conversations/{conv_id}/messages", response_model=ConversationMessageItem)
def append_conversation_message(
    conv_id: str,
    payload: ConversationMessageCreate,
    request: Request,
) -> ConversationMessageItem:
    settings = _settings(request)
    now = utc_now_iso()
    citations_json = json.dumps([c.model_dump() for c in payload.citations], ensure_ascii=False)
    with get_connection(settings.db_path) as conn:
        row = conn.execute("SELECT conv_id FROM conversations WHERE conv_id = ?", (conv_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        cur = conn.execute(
            """
            INSERT INTO conversation_messages
                (conv_id, role, content, citations_json, safety_status, safety_warning,
                 disclaimer, detected_language, engine, latency_ms, abstained, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                conv_id,
                payload.role,
                payload.content,
                citations_json,
                payload.safety_status,
                payload.safety_warning,
                payload.disclaimer,
                payload.detected_language,
                payload.engine,
                payload.latency_ms,
                1 if payload.abstained else 0,
                now,
            ),
        )
        msg_id = int(cur.lastrowid)
        conn.execute("UPDATE conversations SET updated_at = ? WHERE conv_id = ?", (now, conv_id))
    return ConversationMessageItem(
        id=msg_id,
        conv_id=conv_id,
        role=payload.role,
        content=payload.content,
        citations=payload.citations,
        safety_status=payload.safety_status,
        safety_warning=payload.safety_warning,
        disclaimer=payload.disclaimer,
        detected_language=payload.detected_language,
        engine=payload.engine,
        latency_ms=payload.latency_ms,
        abstained=payload.abstained,
        created_at=now,
    )


@router.get("/admin/logs", response_model=list[AuditLogItem])
def get_admin_logs(
    request: Request,
    limit: int = Query(default=100, ge=1, le=500),
) -> list[AuditLogItem]:
    """Return non-sensitive administrative audit records for the Admin panel."""
    settings = _settings(request)
    with get_connection(settings.db_path) as conn:
        rows = conn.execute(
            """
            SELECT id, event_type, detail, created_at
            FROM audit_records
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [
        AuditLogItem(
            id=int(row["id"]),
            event_type=str(row["event_type"]),
            detail=str(row["detail"]),
            created_at=str(row["created_at"]),
        )
        for row in rows
    ]


@router.get("/health", response_model=HealthResponse)
def health(request: Request) -> HealthResponse:
    settings = _settings(request)
    persisted = get_settings_map(settings.db_path)
    database_ok = False
    doc_count = 0
    chunk_count = 0
    embedded_count = 0
    try:
        with get_connection(settings.db_path) as conn:
            doc_count = int(conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0])
            chunk_count = int(conn.execute("SELECT COUNT(*) FROM document_chunks").fetchone()[0])
            embedded_count = int(
                conn.execute(
                    "SELECT COUNT(*) FROM document_chunks WHERE embedding_json IS NOT NULL"
                ).fetchone()[0]
            )
            database_ok = True
    except Exception:
        database_ok = False

    ollama = check_ollama_status(
        settings.ollama_base_url,
        persisted.get("ollama_model", settings.ollama_model),
        timeout=1.0,
    )
    return HealthResponse(
        status="ok" if database_ok else "degraded",
        app_name=settings.app_name,
        version=settings.app_version,
        offline_mode=True,
        database_ok=database_ok,
        fts5_ok=check_fts5_health(settings.db_path),
        document_count=doc_count,
        chunk_count=chunk_count,
        embedded_chunk_count=embedded_count,
        tesseract_ok=is_tesseract_available(),
        ollama=ollama,
        privacy_note="Local-only processing on localhost. No patient-identifiable data or cloud API calls.",
    )


@router.post("/chat", response_model=ChatResponse)
def chat(payload: ChatRequest, request: Request) -> ChatResponse:
    settings = _settings(request)
    persisted = get_settings_map(settings.db_path)
    use_llm = payload.use_llm and persisted.get("use_local_llm", "true").lower() == "true"
    selected_model = payload.model or persisted.get("ollama_model", settings.ollama_model)
    effective_req = payload.model_copy(update={"use_llm": use_llm})
    return run_rag_query(
        request=effective_req,
        settings=settings,
        retrieval_mode=persisted.get("retrieval_mode", "hybrid"),
        ollama_model=selected_model,
        embedding_model=persisted.get("embedding_model", settings.ollama_embed_model),
    )


@router.post("/chat/stream")
def chat_stream(payload: ChatRequest, request: Request):
    """Stream Server-Sent Events ('meta', 'token', 'done') for live offline responses."""
    settings = _settings(request)
    persisted = get_settings_map(settings.db_path)
    use_llm = payload.use_llm and persisted.get("use_local_llm", "true").lower() == "true"
    selected_model = payload.model or persisted.get("ollama_model", settings.ollama_model)
    effective_req = payload.model_copy(update={"use_llm": use_llm})

    def _event_generator():
        for evt in stream_workflow_events(
            request=effective_req,
            settings=settings,
            retrieval_mode=persisted.get("retrieval_mode", "hybrid"),
            ollama_model=selected_model,
            embedding_model=persisted.get("embedding_model", settings.ollama_embed_model),
        ):
            name = evt["event"]
            body = json.dumps(evt["data"], ensure_ascii=False)
            yield f"event: {name}\ndata: {body}\n\n"

    return StreamingResponse(
        _event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/search", response_model=SearchResponse)
def search(
    request: Request,
    q: str = Query(..., min_length=1, max_length=500),
    category: str | None = Query(default=None),
    language: str = Query(default="auto"),
    top_k: int = Query(default=6, ge=1, le=20),
    approved_only: bool = Query(default=False),
) -> SearchResponse:
    settings = _settings(request)
    persisted = get_settings_map(settings.db_path)
    detected_lang = detect_language(q, hint=None if language == "auto" else language)
    active_mode = persisted.get("retrieval_mode", "hybrid")
    query_embedding: list[float] | None = None
    if active_mode == "hybrid":
        with get_connection(settings.db_path) as conn:
            has_embeddings = int(
                conn.execute(
                    "SELECT COUNT(*) FROM document_chunks WHERE embedding_json IS NOT NULL"
                ).fetchone()[0]
            ) > 0
        if has_embeddings:
            embed_tag = detect_available_embed_model(
                settings.ollama_base_url,
                preferred=persisted.get("embedding_model", settings.ollama_embed_model),
                timeout=0.8,
            )
            if embed_tag:
                query_embedding = embed_text_local(
                    settings.ollama_base_url,
                    embed_tag,
                    q,
                    timeout=10.0,
                )

    chunks, executed_mode = retrieve_chunks(
        db_path=settings.db_path,
        query=q,
        category=category or None,
        top_k=top_k,
        mode=active_mode,
        approved_only=approved_only,
        query_embedding=query_embedding,
    )
    items = [
        SearchResultItem(
            chunk_id=c.chunk_id,
            doc_id=c.doc_id,
            title=c.title,
            source_org=c.source_org,
            category=c.category,
            language=c.language,
            page_number=c.page_number,
            section_heading=c.section_heading,
            review_status=c.review_status,
            content=c.content,
            score=c.score,
            bm25_rank=c.bm25_rank,
            vector_rank=c.vector_rank,
        )
        for c in chunks
    ]
    return SearchResponse(
        query=q,
        detected_language=detected_lang,
        retrieval_mode=executed_mode,
        total=len(items),
        results=items,
    )


@router.get("/categories", response_model=list[CategoryItem])
def list_categories(request: Request) -> list[CategoryItem]:
    settings = _settings(request)
    with get_connection(settings.db_path) as conn:
        rows = conn.execute(
            """
            SELECT hc.id, hc.name, hc.description, COUNT(d.doc_id) AS doc_count
            FROM healthcare_categories hc
            LEFT JOIN documents d ON d.category_id = hc.id
            GROUP BY hc.id
            ORDER BY hc.name ASC
            """
        ).fetchall()
    return [
        CategoryItem(
            id=int(r["id"]),
            name=str(r["name"]),
            description=str(r["description"] or ""),
            document_count=int(r["doc_count"]),
        )
        for r in rows
    ]


@router.get("/documents", response_model=list[DocumentSummary])
def list_documents(
    request: Request,
    category: str | None = Query(default=None),
) -> list[DocumentSummary]:
    settings = _settings(request)
    where = "WHERE dv.is_current = 1 AND d.supersession_status = 'active'"
    params: list[object] = []
    if category:
        where += " AND hc.name = ?"
        params.append(category)

    with get_connection(settings.db_path) as conn:
        rows = conn.execute(
            f"""
            SELECT
                d.doc_id,
                d.title,
                so.name AS source_org,
                hc.name AS category,
                d.language,
                d.source_url,
                dv.version,
                dv.publication_date,
                dv.review_status,
                dv.checksum,
                dv.file_name,
                d.created_at,
                (SELECT COUNT(*) FROM document_pages p WHERE p.version_id = dv.id) AS page_count,
                (SELECT COUNT(*) FROM document_chunks c WHERE c.version_id = dv.id) AS chunk_count
            FROM documents d
            JOIN document_versions dv ON dv.doc_id = d.doc_id
            JOIN source_organizations so ON so.id = d.source_org_id
            JOIN healthcare_categories hc ON hc.id = d.category_id
            {where}
            ORDER BY d.created_at DESC, d.doc_id ASC
            """,
            params,
        ).fetchall()

    return [
        DocumentSummary(
            doc_id=str(r["doc_id"]),
            title=str(r["title"]),
            source_org=str(r["source_org"]),
            category=str(r["category"]),
            language=str(r["language"]),
            version=str(r["version"]),
            publication_date=str(r["publication_date"] or ""),
            review_status=str(r["review_status"]),
            checksum=str(r["checksum"]),
            page_count=int(r["page_count"]),
            chunk_count=int(r["chunk_count"]),
            file_name=r["file_name"],
            source_url=str(r["source_url"] or ""),
            created_at=str(r["created_at"]),
        )
        for r in rows
    ]


@router.get("/documents/{doc_id}", response_model=DocumentDetail)
def get_document(doc_id: str, request: Request) -> DocumentDetail:
    settings = _settings(request)
    with get_connection(settings.db_path) as conn:
        row = conn.execute(
            """
            SELECT
                d.doc_id,
                d.title,
                so.name AS source_org,
                hc.name AS category,
                d.language,
                d.source_url,
                dv.id AS version_id,
                dv.version,
                dv.publication_date,
                dv.review_status,
                dv.checksum,
                dv.file_name,
                d.created_at,
                (SELECT COUNT(*) FROM document_pages p WHERE p.version_id = dv.id) AS page_count,
                (SELECT COUNT(*) FROM document_chunks c WHERE c.version_id = dv.id) AS chunk_count
            FROM documents d
            JOIN document_versions dv ON dv.doc_id = d.doc_id AND dv.is_current = 1
            JOIN source_organizations so ON so.id = d.source_org_id
            JOIN healthcare_categories hc ON hc.id = d.category_id
            WHERE d.doc_id = ?
            """,
            (doc_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")

        page_rows = conn.execute(
            """
            SELECT page_number, printed_page, section_heading, content
            FROM document_pages
            WHERE version_id = ?
            ORDER BY page_number ASC
            """,
            (int(row["version_id"]),),
        ).fetchall()

    return DocumentDetail(
        doc_id=str(row["doc_id"]),
        title=str(row["title"]),
        source_org=str(row["source_org"]),
        category=str(row["category"]),
        language=str(row["language"]),
        version=str(row["version"]),
        publication_date=str(row["publication_date"] or ""),
        review_status=str(row["review_status"]),
        checksum=str(row["checksum"]),
        page_count=int(row["page_count"]),
        chunk_count=int(row["chunk_count"]),
        file_name=row["file_name"],
        source_url=str(row["source_url"] or ""),
        created_at=str(row["created_at"]),
        pages=[
            PageDetail(
                page_number=int(p["page_number"]),
                printed_page=p["printed_page"],
                section_heading=str(p["section_heading"] or ""),
                content=str(p["content"]),
            )
            for p in page_rows
        ],
    )


@router.post("/documents/upload", response_model=UploadResponse)
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    source_org: str = Form(default="User Uploaded Local Document"),
    category: str = Form(default="Community health awareness"),
    language: str = Form(default="auto"),
    version: str = Form(default="1.0"),
    publication_date: str = Form(default=""),
    source_url: str = Form(default=""),
) -> UploadResponse:
    settings = _settings(request)
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size ({settings.max_upload_bytes // (1024 * 1024)} MB).",
        )

    safe_source_url = source_url.strip()
    if safe_source_url and not (
        safe_source_url.startswith("https://") or safe_source_url.startswith("http://")
    ):
        raise HTTPException(status_code=400, detail="Source URL must start with http:// or https://.")

    persisted = get_settings_map(settings.db_path)
    try:
        result = ingest_document_bytes(
            db_path=settings.db_path,
            docs_dir=settings.docs_dir,
            file_name=file.filename,
            raw_bytes=raw_bytes,
            title=title,
            source_org=source_org,
            category=category,
            language=language,
            version=version,
            publication_date=publication_date,
            source_url=safe_source_url,
            auto_embed=True,
            ollama_base_url=settings.ollama_base_url,
            preferred_embed_model=persisted.get("embedding_model", settings.ollama_embed_model),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return UploadResponse(
        doc_id=result.doc_id,
        title=result.title,
        file_name=result.file_name,
        checksum=result.checksum,
        duplicate=result.duplicate,
        page_count=result.page_count,
        chunk_count=result.chunk_count,
        review_status=result.review_status,
        message=result.message,
        embedded_chunks=result.embedded_chunks,
        embedding_model=result.embedding_model,
    )


@router.get("/settings", response_model=SettingsPayload)
def read_settings(request: Request) -> SettingsPayload:
    settings = _settings(request)
    raw = get_settings_map(settings.db_path)
    return SettingsPayload(
        default_language=raw.get("default_language", "auto"),
        retrieval_mode=raw.get("retrieval_mode", "hybrid"),
        top_k=int(raw.get("top_k", str(settings.default_top_k))),
        use_local_llm=raw.get("use_local_llm", "true").lower() == "true",
        ollama_model=raw.get("ollama_model", settings.ollama_model),
        embedding_model=raw.get("embedding_model", settings.ollama_embed_model),
        approved_only=raw.get("approved_only", "false").lower() == "true",
    )


@router.put("/settings", response_model=SettingsPayload)
def save_settings(payload: SettingsPayload, request: Request) -> SettingsPayload:
    settings = _settings(request)
    raw = update_settings_map(
        settings.db_path,
        {
            "default_language": payload.default_language,
            "retrieval_mode": payload.retrieval_mode,
            "top_k": str(payload.top_k),
            "use_local_llm": "true" if payload.use_local_llm else "false",
            "ollama_model": payload.ollama_model,
            "embedding_model": payload.embedding_model,
            "approved_only": "true" if payload.approved_only else "false",
        },
    )
    return SettingsPayload(
        default_language=raw["default_language"],
        retrieval_mode=raw["retrieval_mode"],
        top_k=int(raw["top_k"]),
        use_local_llm=raw["use_local_llm"].lower() == "true",
        ollama_model=raw["ollama_model"],
        embedding_model=raw.get("embedding_model", ""),
        approved_only=raw["approved_only"].lower() == "true",
    )


@router.post("/documents/{doc_id}/review", response_model=ReviewResponse)
def review_document(doc_id: str, payload: ReviewRequest, request: Request) -> ReviewResponse:
    settings = _settings(request)
    now = utc_now_iso()
    with get_connection(settings.db_path) as conn:
        ver = conn.execute(
            "SELECT id FROM document_versions WHERE doc_id = ? AND is_current = 1",
            (doc_id,),
        ).fetchone()
        if not ver:
            raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
        version_id = int(ver["id"])
        conn.execute(
            "UPDATE document_versions SET review_status = ? WHERE id = ?",
            (payload.status, version_id),
        )
        conn.execute(
            """
            INSERT INTO document_reviews (version_id, reviewer, status, notes, reviewed_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (version_id, payload.reviewer.strip(), payload.status, payload.notes.strip(), now),
        )
        conn.execute(
            "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
            ("document_reviewed", f"doc_id={doc_id}, status={payload.status}, reviewer={payload.reviewer.strip()}", now),
        )
    return ReviewResponse(
        doc_id=doc_id,
        review_status=payload.status,
        reviewer=payload.reviewer.strip(),
        reviewed_at=now,
    )


@router.get("/documents/{doc_id}/versions", response_model=list[DocumentVersionItem])
def get_document_versions(doc_id: str, request: Request) -> list[DocumentVersionItem]:
    settings = _settings(request)
    with get_connection(settings.db_path) as conn:
        exists = conn.execute("SELECT 1 FROM documents WHERE doc_id = ?", (doc_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
        rows = conn.execute(
            """
            SELECT id, version, publication_date, checksum, file_name, review_status, is_current, created_at
            FROM document_versions
            WHERE doc_id = ?
            ORDER BY id DESC
            """,
            (doc_id,),
        ).fetchall()
    return [
        DocumentVersionItem(
            id=int(r["id"]),
            version=str(r["version"]),
            publication_date=str(r["publication_date"] or ""),
            checksum=str(r["checksum"]),
            file_name=r["file_name"],
            review_status=str(r["review_status"]),
            is_current=bool(r["is_current"]),
            created_at=str(r["created_at"]),
        )
        for r in rows
    ]


@router.get("/documents/{doc_id}/file")
def get_document_file(doc_id: str, request: Request):
    """Serve stored original local document (PDF/TXT/MD) safely for the built-in viewer."""
    settings = _settings(request)
    with get_connection(settings.db_path) as conn:
        row = conn.execute(
            "SELECT file_name FROM document_versions WHERE doc_id = ? AND is_current = 1",
            (doc_id,),
        ).fetchone()
    if not row or not row["file_name"]:
        raise HTTPException(status_code=404, detail="Original file is not stored for this document.")

    docs_root = settings.docs_dir.resolve()
    target = (docs_root / str(row["file_name"])).resolve()
    if not str(target).startswith(str(docs_root)) or not target.is_file():
        raise HTTPException(status_code=404, detail="Original file not found on disk.")

    media_type = "application/pdf" if target.suffix.lower() == ".pdf" else "text/plain; charset=utf-8"
    return FileResponse(target, media_type=media_type, filename=target.name)


@router.get("/documents/{doc_id}/reviews", response_model=list[ReviewHistoryItem])
def get_document_reviews(doc_id: str, request: Request) -> list[ReviewHistoryItem]:
    settings = _settings(request)
    with get_connection(settings.db_path) as conn:
        exists = conn.execute("SELECT 1 FROM documents WHERE doc_id = ?", (doc_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
        rows = conn.execute(
            """
            SELECT r.id, r.reviewer, r.status, r.notes, r.reviewed_at
            FROM document_reviews r
            JOIN document_versions dv ON dv.id = r.version_id
            WHERE dv.doc_id = ?
            ORDER BY r.id DESC
            """,
            (doc_id,),
        ).fetchall()
    return [
        ReviewHistoryItem(
            id=int(row["id"]),
            reviewer=str(row["reviewer"]),
            status=str(row["status"]),
            notes=str(row["notes"] or ""),
            reviewed_at=str(row["reviewed_at"]),
        )
        for row in rows
    ]


@router.post("/embeddings/reindex", response_model=ReindexResponse)
def reindex_embeddings(request: Request) -> ReindexResponse:
    settings = _settings(request)
    persisted = get_settings_map(settings.db_path)
    result = reindex_all_chunks(
        db_path=settings.db_path,
        base_url=settings.ollama_base_url,
        preferred_model=persisted.get("embedding_model", settings.ollama_embed_model),
    )
    return ReindexResponse(
        model=result.model,
        indexed=result.indexed,
        total_chunks=result.total_chunks,
        skipped=result.skipped,
        ok=result.ok,
        message=result.message,
    )


@router.get("/evaluation/run", response_model=EvalSummary)
def run_benchmark(
    request: Request,
    dataset: str = Query(default="starter", pattern="^(starter|full90)$"),
    top_k: int = Query(default=3, ge=1, le=10),
) -> EvalSummary:
    settings = _settings(request)
    persisted = get_settings_map(settings.db_path)
    try:
        return run_evaluation(
            db_path=settings.db_path,
            eval_path=resolve_eval_dataset(dataset),
            retrieval_mode=persisted.get("retrieval_mode", "hybrid"),
            top_k=top_k,
            ollama_base_url=settings.ollama_base_url,
            embedding_model=persisted.get("embedding_model", settings.ollama_embed_model),
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/evaluation/export")
def export_benchmark(
    request: Request,
    dataset: str = Query(default="full90", pattern="^(starter|full90)$"),
    fmt: str = Query(default="md", pattern="^(md|json)$"),
    top_k: int = Query(default=3, ge=1, le=10),
):
    settings = _settings(request)
    persisted = get_settings_map(settings.db_path)
    try:
        summary = run_evaluation(
            db_path=settings.db_path,
            eval_path=resolve_eval_dataset(dataset),
            retrieval_mode=persisted.get("retrieval_mode", "hybrid"),
            top_k=top_k,
            ollama_base_url=settings.ollama_base_url,
            embedding_model=persisted.get("embedding_model", settings.ollama_embed_model),
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    if fmt == "json":
        return JSONResponse(
            content=summary.model_dump(),
            headers={"Content-Disposition": f'attachment; filename="veda_eval_{dataset}.json"'},
        )
    return PlainTextResponse(
        content=format_eval_markdown(summary),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="veda_eval_{dataset}.md"'},
    )


@router.get("/packages/export")
def export_package(
    request: Request,
    name: str = Query(default="veda-ai-local-kb", max_length=80),
    version: str = Query(default="1.0.0", max_length=30),
):
    settings = _settings(request)
    pkg = export_knowledge_package(settings.db_path, package_name=name, package_version=version)
    filename = f"{name}-{version}.vedapkg.json"
    return JSONResponse(
        content=pkg,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/packages/import", response_model=PackageImportResponse)
async def import_package(request: Request, file: UploadFile = File(...)) -> PackageImportResponse:
    settings = _settings(request)
    raw = await file.read()
    if not raw or len(raw) > settings.max_upload_bytes:
        raise HTTPException(status_code=400, detail="Package file is empty or exceeds size limit.")
    try:
        payload = json.loads(raw.decode("utf-8"))
        summary = import_knowledge_package(settings.db_path, payload)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid JSON package: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return PackageImportResponse(
        package_name=summary.package_name,
        package_version=summary.package_version,
        checksum_verified=summary.checksum_verified,
        imported_documents=summary.imported_documents,
        skipped_duplicates=summary.skipped_duplicates,
        message=summary.message,
    )


@router.post("/documents/{doc_id}/archive", response_model=ArchiveResponse)
def archive_document(doc_id: str, request: Request) -> ArchiveResponse:
    settings = _settings(request)
    now = utc_now_iso()
    with get_connection(settings.db_path) as conn:
        row = conn.execute("SELECT doc_id FROM documents WHERE doc_id = ?", (doc_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
        conn.execute(
            "UPDATE documents SET supersession_status = 'superseded' WHERE doc_id = ?",
            (doc_id,),
        )
        conn.execute("DELETE FROM chunks_fts WHERE doc_id = ?", (doc_id,))
        conn.execute(
            "INSERT INTO audit_records (event_type, detail, created_at) VALUES (?, ?, ?)",
            ("document_archived", f"doc_id={doc_id}, status=superseded", now),
        )
    return ArchiveResponse(
        doc_id=doc_id,
        supersession_status="superseded",
        message=f"Document '{doc_id}' archived and removed from active FTS5 search index.",
    )
