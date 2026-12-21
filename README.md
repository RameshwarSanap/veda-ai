# VEDA AI

**Verified Evidence-driven Digital Assistant**  
*Healthcare Knowledge. Beyond Connectivity.*

An offline-first, multilingual (English, Hindi, Marathi) Retrieval-Augmented Generation (RAG) healthcare knowledge assistance prototype designed for frontline healthcare workers (ASHA, ANM, and community health workers) in low-connectivity areas.

> **Disclaimer:** VEDA AI is an educational and research healthcare knowledge assistance prototype. It is **not** a medical diagnosis tool, prescription system, or replacement for qualified medical professionals. Seeded documents are labeled `demo_unverified` placeholders until replaced with reviewed official MoHFW/NHM/WHO guidelines. Clinical validation has not been performed.

## What Works Today (Verified on Windows)

- **FastAPI Offline Backend (`backend/app/main.py`)** bound to `127.0.0.1:8000`
- **Normalized SQLite + SQLite FTS5 Database (`backend/app/database/db.py`)** with WAL mode, foreign keys, audit log, settings persistence, and 8 multi-page `demo_unverified` seed documents
- **Document Ingestion Pipeline (`backend/app/ingestion/pipeline.py`)**: upload `.pdf` (PyMuPDF), `.txt`, or `.md` with SHA-256 checksum deduplication, Unicode NFC normalization, page-aware chunking, and automatic FTS5 indexing
- **Hybrid-Ready Retrieval Engine (`backend/app/retrieval/engine.py`)**: SQLite FTS5 BM25 + Unicode overlap fallback (Devanagari-safe) + cosine vector search hook + Reciprocal Rank Fusion (`RRF`)
- **Local-Only Ollama Integration (`backend/app/inference/ollama_client.py`)**: verified default model **`qwen3.5:4b`** (`think=False`, SSE live streaming), strict localhost-only guard, grounded prompt builder, and automatic **Extractive Evidence Mode** fallback
- **Bounded Agentic Workflow (`backend/app/agents/workflow.py`)**: deterministic state graph (`MAX_RETRIEVAL_ATTEMPTS=2`) with expandable trace UI
- **Grounding & Safety (`backend/app/safety/`)**: EN/HI/MR emergency referral gate (`108`), prompt-injection block, prescription scope warning, invalid `[N]` citation sanitizer, cross-lingual aware grounding check, and safe abstention
- **Versioned Offline Packages (`backend/app/packages/manager.py`)**: `.vedapkg.json` export/import with SHA-256 tamper protection + document review & archive workflow
- **Evaluation Benchmark (`benchmarks/eval_dataset.json`, `backend/app/evaluation/runner.py`)**: live Recall@K, MRR, language accuracy, safety catch, and abstention metrics
- **GitHub Actions CI (`.github/workflows/ci.yml`)**: automated Python `pytest` + Node `vite build` checks
- **React + Vite Web Frontend (`frontend/`)**: Chat (live SSE streaming + trace), Search & Browse, Knowledge Base (upload/review/archive/export/import + page viewer), Evaluation, and Settings & Status
- **Automated Test Suite (`backend/tests/`)**: `26/26` passing (`pytest` + `unittest`)
- **Legacy V0.1 CLI (`backend/app/cli.py`)**: zero-dependency offline terminal prototype

## Quick Start (Windows PowerShell)

```powershell
# 1. Start the unified offline server (API + compiled React UI)
.\scripts\start_veda.ps1
```

Open **`http://127.0.0.1:8000`** in your browser. API documentation is at `http://127.0.0.1:8000/docs`.

### Optional: Enable Local Generative LLM (Ollama)

When Ollama is installed and running locally:

```powershell
ollama pull qwen3:4b
```

Without Ollama running, VEDA AI automatically runs in **Extractive Evidence Mode** (returns exact verified passages with document/page citations and zero hallucinations).

### Running Tests & Rebuilding Frontend

```powershell
# Backend tests (15 tests)
.\.venv\Scripts\python.exe -m pytest backend/tests -v

# Rebuild frontend bundle after UI changes
npm --prefix frontend run build
```

## Honest Current Limitations / Remaining Future Work

- **Android APK (`mobile/`):** Not built yet — Java JDK, Android SDK, and NDK are not currently installed on this PC.
- **Official Verified Corpus:** Replace `demo_unverified` seed records with reviewed MoHFW/NHM/WHO/ICMR PDFs using the Knowledge Base upload page.
- **OCR for Scanned PDFs:** Scanned image-only PDFs require Tesseract OCR before ingestion.
- **Semantic Vector Embeddings:** RRF fusion and vector search are wired in `retrieval/engine.py`, waiting on a local embedding model (`intfloat/multilingual-e5-small` / Ollama embeddings) and FAISS index generation.
- **LangGraph Agentic Workflow:** Not yet added; current RAG pipeline uses deterministic, bounded Python orchestration.
- **Clinical Validation:** Not performed.

## Docs

- [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Setup & Installation Guide](docs/installation/SETUP_GUIDE.md)
- [User Guide](docs/user_guide/USER_GUIDE.md)
- [Project Progress Tracker](docs/PROJECT_PROGRESS.md)
- [Architecture Decision Records](docs/architecture/DECISIONS.md)
