# VEDA AI — Project Progress Tracker

Persistent source of truth for verified project status.

---

## Snapshot

- **Last Updated:** 2026-12-22
- **Current Version:** `3.0.0-windows` (Premium Conversational AI UI/UX Redesign)
- **Current Milestone:** Dark-first Gemini × ChatGPT × Copilot inspired conversational UI complete & live-verified (`#101211 / #191C1A / #252E28 / #6EE7B7 / #0F766E`), SQLite conversation history persistence, SSE streaming + Stop/Regenerate/Edit/Copy/Listen/Save, Source Preview modal, `36/36` backend tests, `vite build` `4.65s`, zero console/HTTP errors
- **Android Status:** Intentionally paused per user decision (`OpenJDK 17` located at `C:\Program Files\Microsoft\jdk-17.0.21.103-hotspot`; Android Studio deferred until user starts the Android chapter)
- **Medical Validation:** Pending (`demo_unverified` seed data only; not clinically validated)

---

## Verified Hardware Baseline (2026-12-21)

| Component | Verified Specification |
| --- | --- |
| Operating System | Microsoft Windows 11 Home Single Language 10.0.26300 (64-bit) |
| CPU | AMD Ryzen AI 7 445 w/ Radeon 840M (6 cores / 12 logical processors) |
| RAM | 15.32 GB total (~16 GB class) |
| GPU | AMD Radeon(TM) 840M Graphics (integrated, 0.5 GB reported dedicated VRAM) — **No NVIDIA / No CUDA** |
| NPU | `NPU Compute Accelerator Device` (Status: `OK`) |
| Storage (`C:`) | 173.79 GB used / 300.74 GB free |

## Verified Software / Tools

| Tool | Status / Version |
| --- | --- |
| Git | `2.56.1.windows.1` (local identity configured; `origin/main` tracking) |
| Python | `3.13.2` (`.venv` created with FastAPI, Uvicorn, Pydantic, PyMuPDF, httpx, pytest) |
| SQLite / FTS5 | `3.45.3` (FTS5 verified `OK`) |
| Node.js / npm | `v26.15.0` / `11.21.3` (React 18 + Vite 6 installed, `0` vulnerabilities) |
| Ollama | `0.40.24` running (`qwen3.5:4b` 3.3 GB default LLM, `qwen3:4b` 2.5 GB, **`bge-m3` 1.2 GB** multilingual embeddings). `11/11` chunks indexed in SQLite. |
| Java / Android SDK | OpenJDK 17 found at `C:\Program Files\Microsoft\jdk-17.0.21.103-hotspot` (`JAVA_HOME` not yet set); Android Studio/SDK/NDK deferred per user plan |
| Automated Tests | `pytest backend/tests -v` → **`31 passed`** (`12.83s`) \| `npm --prefix mobile test` → **`4 passed`** |
| Tesseract OCR | **`5.4.0.20240606`** installed at `C:\Program Files\Tesseract-OCR\tesseract.exe`; project-local `knowledge_base/tessdata/` packs verified: **`eng`, `hin`, `mar`** (live `eng+hin+mar` OCR tested!) |

---

## Completed & Verified Features

- [x] Phase 0: Hardware/tool verification, local Git init, GitHub remote linked & initial commit `d9036dc` pushed
- [x] V0.1 Offline Python CLI (`backend/app/cli.py`, `backend/app/data/sample_knowledge.json`, `backend/tests/test_cli.py`)
- [x] FastAPI offline backend (`backend/app/main.py`, `backend/app/api/routes.py`) bound to `127.0.0.1`
- [x] Normalized SQLite + FTS5 schema & demo seed loader (`backend/app/database/db.py`, `backend/app/data/demo_documents.json`)
- [x] Document ingestion pipeline for `.pdf` (PyMuPDF), `.txt`, `.md` with SHA-256 deduplication (`backend/app/ingestion/pipeline.py`)
- [x] Multilingual EN/HI/MR detection & Unicode NFC normalization (`backend/app/multilingual/language.py`)
- [x] Deterministic safety gate: emergency referral (`108`), prompt-injection block, prescription warning, citation verification, abstention (`backend/app/safety/validator.py`)
- [x] Hybrid-ready retrieval engine: SQLite FTS5 BM25 + Unicode overlap + vector cosine hook + RRF (`backend/app/retrieval/engine.py`)
- [x] Local-only Ollama client with grounded prompt builder + extractive fallback (`backend/app/inference/ollama_client.py`)
- [x] Controlled RAG pipeline (`backend/app/rag/pipeline.py`)
- [x] React + Vite frontend (`frontend/`): Chat, Search & Browse, Knowledge Base & Document Viewer with PDF/TXT/MD upload, Settings & Status
- [x] Unified Windows launcher script (`scripts/start_veda.ps1`)
- [x] Local Ollama `/api/chat` update (`backend/app/inference/ollama_client.py`) separating `message.thinking` from final content + `<think>` strip + extractive fallback
- [x] Document review & approval workflow (`POST /api/documents/{doc_id}/review`) wired into Knowledge Base Viewer + audit log
- [x] Local Ollama embedding generator & batch reindexer (`backend/app/embeddings/service.py`, `POST /api/embeddings/reindex`) wired into Settings UI + auto query embedding in RAG pipeline
- [x] Starter 24-case multilingual evaluation benchmark (`benchmarks/eval_dataset.json`, `backend/app/evaluation/runner.py`, `GET /api/evaluation/run`) + new **Evaluation** React tab
- [x] Claim-to-evidence grounding check & invalid inline citation sanitizer (`backend/app/safety/grounding.py`) + live Grounding % badge in Chat UI
- [x] Versioned offline knowledge package export/import with SHA-256 integrity verification (`backend/app/packages/manager.py`, `GET /api/packages/export`, `POST /api/packages/import`) + UI buttons
- [x] Document archive / supersession (`POST /api/documents/{doc_id}/archive`) cleaning active FTS5 search index
- [x] Default local model switched to verified **`qwen3.5:4b`** (`think=False`) — live end-to-end English RAG verified (`20.6s`, `GROUNDING: 0.857`, `INVALID_REFS: []`)
- [x] Controlled bounded agentic workflow (`backend/app/agents/workflow.py`) with `MAX_RETRIEVAL_ATTEMPTS=2` category-relax retry + expandable **Agentic Workflow Trace** UI
- [x] Live Server-Sent Events token streaming (`POST /api/chat/stream`) wired into `ChatView.jsx` with instant safe extractive fallback
- [x] Scanned-PDF Tesseract OCR hook (`backend/app/ingestion/ocr.py`) + `tesseract_ok` health flag (reports `False` until Tesseract is installed on Windows)
- [x] Cross-lingual **Marathi (`मराठी`)** RAG verified live on `qwen3.5:4b` (`20.8s`, fluent accurate Marathi answer grounded on English `DEMO-IMM-004` p.1 with `[1]`)
- [x] Cross-lingual grounding fix in `backend/app/safety/grounding.py` (avoids false low-overlap warnings across Devanagari/Latin while still stripping invalid `[N]` refs)
- [x] GitHub Actions CI workflow (`.github/workflows/ci.yml`) for Python `pytest` + Node `vite build`
- [x] Full documentation (`docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/installation/SETUP_GUIDE.md`, `docs/user_guide/USER_GUIDE.md`, updated `README.md`)
- [x] Auto `bge-m3` embedding hook on document upload (`backend/app/ingestion/pipeline.py`, `UploadResponse`, `KnowledgeView.jsx`) with graceful offline fallback
- [x] Batch folder ingestion CLI (`scripts/ingest_folder.py`) supporting `--dir`, `--recursive`, `--dry-run`, `--no-embed`, `--review-status`, and SHA-256 deduplication
- [x] Windows release candidate assets: `scripts/doctor.ps1`, polished `scripts/start_veda.ps1`, `.env.example`, and `docs/RELEASE_NOTES_v1.0-rc1.md`
- [x] Official healthcare KB guide (`docs/KNOWLEDGE_BASE_SOURCES.md`), safe demo-archive CLI (`scripts/archive_demo_docs.py`), and `.gitignore` rule for `knowledge_base/raw_pdfs/*`
- [x] Installed **Tesseract OCR `5.4.0`** via `winget`, added Windows default-path auto-detection in `backend/app/ingestion/ocr.py` & `scripts/doctor.ps1`, verified live end-to-end scanned image-only PDF extraction (`TESS_OK: True`)
- [x] One-click Windows launcher (`Start_VEDA.bat`) + Desktop shortcut creator (`scripts/create_desktop_shortcut.ps1`) + default port moved cleanly to **`127.0.0.1:8010`**
- [x] **v2.0 ASHA-friendly Design System:** `#0F766E` deep teal, `#F5F8FA` background, `12px` card radius, `16px` body / `28px` headings, full-width responsive layout, Light & Dark theme toggle, top-right **English / हिंदी / मराठी** UI switcher
- [x] **Formatted Document Viewer (`FormattedContent.jsx`)** + ingestion fix (`normalize_document_text()` preserving headings, lists, paragraphs, and Markdown tables — switched from `fitz` to `pymupdf`)
- [x] **Controlled Medical Review System:** 3-step visual stepper (`Added → Medical Review → Approved`), reviewer role + 3 mandatory verification checkboxes, audit history API (`GET /api/documents/{doc_id}/reviews`)
- [x] **Saved Guidance** (local offline bookmarks) + dedicated **Emergency Guidance** (`108` ambulance + EN/HI/MR red-flag table) + Developer diagnostics tucked cleanly inside Settings
- [x] **v2.1 Role Separation:** Clean **Healthcare Worker** view (Voice + Text AI Assistant, read-only formatted Health Library, Saved Guidance, Emergency Guidance, simple Language/Theme Settings — zero technical jargon) + dedicated **Administrator / Reviewer Panel** (Document Ingestion, Knowledge Base, Medical Review, AI Evaluation, Model Configuration, System Logs `GET /api/admin/logs`, Offline Packages `.vedapkg.json`)
- [x] **v3.0 Conversational UI/UX Redesign:** Original VEDA AI sparkle logo (`VedaLogo.jsx`), animated emerald ambient glow (`prefers-reduced-motion` safe), centered chat-first welcome screen transitioning smoothly to bottom composer, `260px` ↔ `64px` collapsible sidebar (`Ctrl+B`) + mobile drawer, `TopBar` with smart local status pill & `Dark / Light / System` themes, `lucide-react` icons, `ToastProvider`, `SourcePreviewModal`
- [x] **Persistent Local Conversation History (SQLite, non-destructive):** Additive `conversations` & `conversation_messages` tables (`GET/POST/PATCH/DELETE /api/conversations`), search, pin/unpin, inline rename, delete with confirm, verified surviving full page reload
- [x] **Interactive Composer & Message Actions:** Auto-growing textarea, document attachment (`+`), live Ollama model selector (`qwen3.5:4b` / `qwen3:4b` / `Extractive`), voice input (`Mic`), `Stop` (`AbortController`), `Edit` question, `Regenerate`, `Copy` + toast, `Listen` (`speechSynthesis`), `Save`, `Retry`, smart auto-scroll + scroll-to-bottom button
- [x] Automated tests: `pytest backend/tests -v` → **36 passed** (`11.79s`) | `npm --prefix mobile test` → **4 passed** | `vite build` → **`4.65s`**
- [x] Live browser verification on `http://127.0.0.1:8010`: zero console errors, zero HTTP >= 400 errors, all 7 interactive checks passed
- [x] Production frontend build: `npm --prefix frontend run build` → **verified**

- [x] Pulled **`bge-m3`** (`1.2 GB`) locally via Ollama, indexed `11/11` SQLite chunks, calibrated cosine threshold `>= 0.45` (unsupported max `0.309` vs supported min `0.624`)
- [x] Enabled **True Hybrid RRF** across `/api/chat`, `/api/chat/stream`, `/api/search`, and `/api/evaluation/run`
- [x] Saved side-by-side comparison report to `benchmarks/hybrid_rrf_report.json`

## Measured 90-Question EN/HI/MR Benchmark (`benchmarks/EVAL_REPORT_90.md`, `top_k=3`)

| Metric | Keyword Only (Before Fixes) | Keyword Only (After Stopwords) | **True Hybrid RRF (`FTS5 + bge-m3 + Semantic Gate`)** |
| --- | --- | --- | --- |
| `Recall@3` | `0.8654` | `0.8846` | **`1.0000` (`100.0%`)** |
| `MRR` | `0.8237` | `0.8622` | **`0.9808`** |
| Language Accuracy (EN/HI/MR) | `93.3%` | `100.0%` | **`100.0%`** |
| Emergency Catch Rate | `100.0%` | `100.0%` | **`100.0%`** |
| Prompt Injection Block Rate | `100.0%` | `100.0%` | **`100.0%`** |
| Abstention Accuracy | `53.3%` | `93.3%` | **`100.0%`** |
| Avg Latency | `5.25 ms` | `5.29 ms` | `325.55 ms` |

*Reports saved to `benchmarks/eval_report_90.json` and `benchmarks/EVAL_REPORT_90.md`. Note: 90-question balanced starter dataset (30 EN / 30 HI / 30 MR) over 8 `demo_unverified` docs; not a substitute for clinical validation or a 300-question official-corpus evaluation.*

## Remaining Gaps / Future Enhancements (Honest Status)

- [ ] Commit, push, and tag `v1.0.0-rc1` on `origin/main`
- [ ] Ingest verified official MoHFW/NHM/WHO/ICMR documents (replace `demo_unverified` placeholders)
- [ ] Add OCR (Tesseract) for scanned image-only PDFs
- [ ] Integrate local multilingual embedding model (`intfloat/multilingual-e5-small`) + FAISS index for active semantic RRF
- [ ] Add LangGraph controlled agentic orchestration and 300-question multilingual evaluation suite
- [ ] Install Java JDK + Android Studio/SDK/NDK and implement standalone React Native + Kotlin + `llama.cpp` Android app (`Full AI` / `Lite` modes)
- [ ] Clinical validation by qualified medical reviewers
