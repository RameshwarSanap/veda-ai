# VEDA AI — Project Progress Tracker

Persistent source of truth for verified project status.

---

## Snapshot

- **Last Updated:** 2026-12-21
- **Current Version:** `1.1.0-dev` (Full-stack offline RAG + Review workflow + Embedding pipeline + Live Evaluation UI)
- **Current Milestone:** `v1.1` verified (`19/19` tests, `vite build`, live Ollama `qwen3:4b` benchmarked, starter 24-case benchmark measured)
- **GitHub Remote:** `https://github.com/RameshwarSanap/veda-ai.git` (`main` pushed at `8365660`; new `v1.1` changes ready to commit)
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
| Ollama | `0.40.24` running (`qwen3:4b` 2.5 GB & `qwen3.5:4b` 3.3 GB installed). Warm CPU speed for `qwen3:4b`: **`18.4 tok/s`** (`2.9 GB` RAM, `100% CPU`). Note: `qwen3:4b` thinking mode exceeded 60s timeout on full RAG prompt; automatic extractive fallback verified cleanly. |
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
- [x] Local Ollama `/api/chat` update (`backend/app/inference/ollama_client.py`) separating `message.thinking` from final content + `<think>` strip + extractive fallback
- [x] Document review & approval workflow (`POST /api/documents/{doc_id}/review`) wired into Knowledge Base Viewer + audit log
- [x] Local Ollama embedding generator & batch reindexer (`backend/app/embeddings/service.py`, `POST /api/embeddings/reindex`) wired into Settings UI + auto query embedding in RAG pipeline
- [x] Starter 24-case multilingual evaluation benchmark (`benchmarks/eval_dataset.json`, `backend/app/evaluation/runner.py`, `GET /api/evaluation/run`) + new **Evaluation** React tab
- [x] Automated tests: `pytest backend/tests -v` → **19 passed** (`7.42s`)
- [x] Production frontend build: `npm --prefix frontend run build` → **built cleanly (`1.52s`)**

## Measured Starter Benchmark (24-case `demo_unverified` dataset, `top_k=3`)

| Metric | Measured Value |
| --- | --- |
| `Recall@3` | `1.0000` (`100.0%`) |
| `MRR` | `0.9688` |
| Language Accuracy (EN/HI/MR) | `100.0%` |
| Emergency Catch Rate | `100.0%` |
| Prompt Injection Block Rate | `100.0%` |
| Abstention Accuracy | `100.0%` |
| Avg Retrieval Latency | `6.37 ms` |

*Note: Starter 24-case dataset over 8 `demo_unverified` docs only; not a substitute for the full 300-question official-corpus evaluation or clinical validation.*

## Remaining Gaps / Future Enhancements (Honest Status)

- [ ] Commit & push `v1.1` changes to `origin/main`
- [ ] Pull a fast non-thinking local LLM (`ollama pull gemma3:4b` or `qwen2.5:3b`) for sub-10s grounded CPU generation (since `qwen3:4b` thinking mode timed out >60s on full RAG prompt)
- [ ] Pull local multilingual embedding model (`ollama pull bge-m3` or `nomic-embed-text`) and click **Reindex Local Embeddings** in Settings to activate full semantic RRF
- [ ] Ingest verified official MoHFW/NHM/WHO/ICMR documents (replace `demo_unverified` placeholders)
- [ ] Add OCR (Tesseract) for scanned image-only PDFs
- [ ] Integrate local multilingual embedding model (`intfloat/multilingual-e5-small`) + FAISS index for active semantic RRF
- [ ] Add LangGraph controlled agentic orchestration and 300-question multilingual evaluation suite
- [ ] Install Java JDK + Android Studio/SDK/NDK and implement standalone React Native + Kotlin + `llama.cpp` Android app (`Full AI` / `Lite` modes)
- [ ] Clinical validation by qualified medical reviewers
