# VEDA AI — Project Progress Tracker

Persistent source of truth for verified project status.

---

## Snapshot

- **Last Updated:** 2026-12-21
- **Current Version:** `1.0.0-dev` (Full-stack offline Windows prototype)
- **Current Milestone:** Complete working Windows full-stack offline RAG application built, built with Vite, and verified end-to-end
- **GitHub Remote:** `https://github.com/RameshwarSanap/veda-ai.git` (`main` pushed at `d9036dc`; new full-stack changes ready to commit)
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
| Ollama | client `0.40.24` (daemon not running during check; extractive fallback active) |
| Java / Android SDK | **Not installed** (Android APK build pending SDK setup) |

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
- [x] Automated tests: `pytest backend/tests -v` → **15 passed**
- [x] Production frontend build: `npm --prefix frontend run build` → **built cleanly (`1.05s`)**

## Remaining Gaps / Future Enhancements (Honest Status)

- [ ] Commit & push current full-stack implementation to `origin/main`
- [ ] Start Ollama daemon & pull `qwen3:4b` to enable generative LLM responses alongside extractive mode
- [ ] Ingest verified official MoHFW/NHM/WHO/ICMR documents (replace `demo_unverified` placeholders)
- [ ] Add OCR (Tesseract) for scanned image-only PDFs
- [ ] Integrate local multilingual embedding model (`intfloat/multilingual-e5-small`) + FAISS index for active semantic RRF
- [ ] Add LangGraph controlled agentic orchestration and 300-question multilingual evaluation suite
- [ ] Install Java JDK + Android Studio/SDK/NDK and implement standalone React Native + Kotlin + `llama.cpp` Android app (`Full AI` / `Lite` modes)
- [ ] Clinical validation by qualified medical reviewers
