"""Strict Pydantic schemas shared across API routes and services."""

from __future__ import annotations

from pydantic import BaseModel, Field


class Citation(BaseModel):
    """Verified citation referencing an exact stored document chunk and page."""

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
    excerpt: str
    score: float


class ChatRequest(BaseModel):
    """Incoming user chat / RAG query."""

    query: str = Field(..., min_length=1, max_length=2000)
    language: str = Field(default="auto", pattern="^(auto|en|hi|mr)$")
    category: str | None = Field(default=None, max_length=120)
    top_k: int = Field(default=4, ge=1, le=10)
    use_llm: bool = Field(default=True)
    approved_only: bool = Field(default=False)
    model: str | None = Field(default=None, max_length=120)


class WorkflowStep(BaseModel):
    """Single executed node inside the bounded agentic workflow."""

    node: str
    status: str
    detail: str
    duration_ms: float


class ChatResponse(BaseModel):
    """Structured RAG response with grounded citations and safety flags."""

    query: str
    detected_language: str
    safety_status: str
    safety_warning: str | None = None
    abstained: bool
    answer: str
    disclaimer: str
    citations: list[Citation] = Field(default_factory=list)
    engine: str
    retrieval_mode: str
    latency_ms: float
    groundedness_score: float | None = None
    invalid_citations_removed: list[int] = Field(default_factory=list)
    workflow_trace: list[WorkflowStep] = Field(default_factory=list)


class SearchResultItem(BaseModel):
    """Single passage returned by keyword/hybrid search."""

    chunk_id: str
    doc_id: str
    title: str
    source_org: str
    category: str
    language: str
    page_number: int
    section_heading: str
    review_status: str
    content: str
    score: float
    bm25_rank: int | None = None
    vector_rank: int | None = None


class SearchResponse(BaseModel):
    """Response wrapper for search endpoint."""

    query: str
    detected_language: str
    retrieval_mode: str
    total: int
    results: list[SearchResultItem]


class CategoryItem(BaseModel):
    """Healthcare category metadata."""

    id: int
    name: str
    description: str
    document_count: int


class DocumentSummary(BaseModel):
    """High-level registered document record."""

    doc_id: str
    title: str
    source_org: str
    category: str
    language: str
    version: str
    publication_date: str
    review_status: str
    checksum: str
    page_count: int
    chunk_count: int
    file_name: str | None = None
    source_url: str = ""
    created_at: str


class PageDetail(BaseModel):
    """Single extracted page for the Document Viewer."""

    page_number: int
    printed_page: str | None = None
    section_heading: str
    content: str


class DocumentDetail(DocumentSummary):
    """Full document record including page contents."""

    pages: list[PageDetail] = Field(default_factory=list)


class UploadResponse(BaseModel):
    """Result returned after ingesting a local PDF, TXT, or Markdown file."""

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


class SettingsPayload(BaseModel):
    """Persistent user-configurable local application settings."""

    default_language: str = Field(default="auto", pattern="^(auto|en|hi|mr)$")
    retrieval_mode: str = Field(default="hybrid", pattern="^(hybrid|keyword)$")
    top_k: int = Field(default=4, ge=1, le=10)
    use_local_llm: bool = Field(default=True)
    ollama_model: str = Field(default="qwen3.5:4b", min_length=1, max_length=120)
    embedding_model: str = Field(default="", max_length=120)
    approved_only: bool = Field(default=False)


class ReviewRequest(BaseModel):
    """Admin review status update for a document version."""

    reviewer: str = Field(..., min_length=1, max_length=120)
    status: str = Field(..., pattern="^(approved|pending_review|rejected|demo_unverified)$")
    notes: str = Field(default="", max_length=500)


class ReviewResponse(BaseModel):
    """Confirmation after recording a document review."""

    doc_id: str
    review_status: str
    reviewer: str
    reviewed_at: str


class DocumentVersionItem(BaseModel):
    """Historical version entry for a registered healthcare document."""

    id: int
    version: str
    publication_date: str
    checksum: str
    file_name: str | None = None
    review_status: str
    is_current: bool
    created_at: str


class ReviewHistoryItem(BaseModel):
    """Single historical medical/content review audit entry."""

    id: int
    reviewer: str
    status: str
    notes: str
    reviewed_at: str


class ReindexResponse(BaseModel):
    """Summary returned after computing local chunk embeddings."""

    model: str
    indexed: int
    total_chunks: int
    skipped: int
    ok: bool
    message: str


class EvalCaseResult(BaseModel):
    """Single evaluated question outcome."""

    id: str
    query: str
    case_type: str
    expected_language: str
    detected_language: str
    expected_doc_id: str | None = None
    actual_top_doc_id: str | None = None
    passed: bool
    latency_ms: float
    note: str


class EvalSummary(BaseModel):
    """Aggregate strictly measured evaluation metrics."""

    dataset_name: str
    total_cases: int
    recall_at_k: float
    mrr: float
    language_accuracy_pct: float
    emergency_catch_rate_pct: float
    injection_block_rate_pct: float
    abstention_accuracy_pct: float
    avg_latency_ms: float
    top_k: int
    cases: list[EvalCaseResult] = Field(default_factory=list)


class PackageImportResponse(BaseModel):
    """Result returned after importing an offline .vedapkg.json knowledge bundle."""

    package_name: str
    package_version: str
    checksum_verified: bool
    imported_documents: int
    skipped_duplicates: int
    message: str


class ArchiveResponse(BaseModel):
    """Result returned after archiving/superseding a document."""

    doc_id: str
    supersession_status: str
    message: str


class AuditLogItem(BaseModel):
    """Non-sensitive administrative audit record."""

    id: int
    event_type: str
    detail: str
    created_at: str


class ConversationSummary(BaseModel):
    """Persistent local conversation metadata for the collapsible sidebar."""

    conv_id: str
    title: str
    is_pinned: bool = False
    language: str = "auto"
    model_tag: str = ""
    message_count: int = 0
    created_at: str
    updated_at: str


class ConversationMessageItem(BaseModel):
    """Single persisted chat message inside a conversation."""

    id: int
    conv_id: str
    role: str
    content: str
    citations: list[Citation] = Field(default_factory=list)
    safety_status: str = "ok"
    safety_warning: str | None = None
    disclaimer: str = ""
    detected_language: str = "en"
    engine: str = ""
    latency_ms: float = 0.0
    abstained: bool = False
    created_at: str


class ConversationDetail(ConversationSummary):
    """Full conversation including ordered message history."""

    messages: list[ConversationMessageItem] = Field(default_factory=list)


class ConversationCreateRequest(BaseModel):
    """Payload to create a new persistent conversation."""

    title: str = Field(default="New conversation", min_length=1, max_length=120)
    language: str = Field(default="auto", pattern="^(auto|en|hi|mr)$")
    model_tag: str = Field(default="", max_length=120)


class ConversationUpdateRequest(BaseModel):
    """Rename or pin/unpin an existing conversation."""

    title: str | None = Field(default=None, min_length=1, max_length=120)
    is_pinned: bool | None = None


class ConversationMessageCreate(BaseModel):
    """Persist a user or assistant message."""

    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., max_length=20000)
    citations: list[Citation] = Field(default_factory=list)
    safety_status: str = Field(default="ok", max_length=40)
    safety_warning: str | None = None
    disclaimer: str = ""
    detected_language: str = "en"
    engine: str = ""
    latency_ms: float = 0.0
    abstained: bool = False


class OllamaStatus(BaseModel):
    """Local Ollama runtime availability snapshot."""

    reachable: bool
    base_url: str
    configured_model: str
    available_models: list[str] = Field(default_factory=list)
    model_ready: bool = False
    error: str | None = None


class HealthResponse(BaseModel):
    """Backend health, offline status, and knowledge base statistics."""

    status: str
    app_name: str
    version: str
    offline_mode: bool
    database_ok: bool
    fts5_ok: bool
    document_count: int
    chunk_count: int
    embedded_chunk_count: int = 0
    tesseract_ok: bool = False
    ollama: OllamaStatus
    privacy_note: str
