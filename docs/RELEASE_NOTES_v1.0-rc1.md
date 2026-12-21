# VEDA AI — Release Notes (`v1.0.0-rc1`)

**Release Date:** 2026-12-21  
**Target Platform:** Windows 10/11 (64-bit, Offline-First)  
**Verified Hardware:** AMD Ryzen AI 7 445 (6C/12T), `15.32 GB` RAM, Radeon 840M iGPU (CPU fallback baseline, no CUDA required)

> **Medical Disclaimer:** VEDA AI is an educational and research healthcare knowledge assistance prototype. It is **not** a medical diagnosis system, prescription tool, or replacement for qualified medical professionals. Clinical validation has **not** been performed.

---

## Highlights in `v1.0.0-rc1`

- **Offline-First Windows Full-Stack App:** FastAPI backend bound strictly to `127.0.0.1:8000` serving a React 18 + Vite 6 single-page interface (`frontend/dist/`).
- **True Multilingual Hybrid RRF Retrieval:** SQLite FTS5 BM25 + local **`bge-m3`** cosine vector embeddings + Reciprocal Rank Fusion (`RRF`) with calibrated `cosine >= 0.45` semantic relevance gate.
- **Local Generative AI (Zero Paid Cloud APIs):** Verified **`ollama:qwen3.5:4b`** (`think=False`) generating clean grounded English and Marathi answers with inline `[1]`/`[2]` citations and live Server-Sent Events (`SSE`) token streaming — plus automatic **Extractive Evidence Mode** fallback when Ollama is offline.
- **Bounded Agentic Workflow:** Deterministic state graph (`MAX_RETRIEVAL_ATTEMPTS=2`) with expandable **Agentic Workflow Trace** in Chat UI.
- **Deterministic Healthcare Safety:** EN/HI/MR emergency referral gate (`108` / PHC/CHC), prompt-injection block, prescription scope warning, invalid `[N]` citation sanitizer, cross-lingual grounding guard, and safe abstention.
- **Document Ingestion & Knowledge Lifecycle:**
  - Single-file upload (`.pdf`, `.txt`, `.md`) via UI and batch folder ingestion CLI (`scripts/ingest_folder.py`) with SHA-256 deduplication and auto `bge-m3` embedding.
  - Reviewer approval workflow (`approved`, `pending_review`, `rejected`, `demo_unverified`) and `approved_only` filter.
  - Document archive/supersession removing obsolete docs from active FTS5 search.
  - Versioned **`.vedapkg.json`** offline knowledge package export/import with SHA-256 tamper rejection.
  - Optional Tesseract OCR hook (`eng+hin+mar`) for scanned image-only PDFs.
- **Evaluation, CI & Diagnostics:**
  - Balanced 90-question EN/HI/MR benchmark (`benchmarks/eval_dataset_90.json`) + starter 24-question dataset + Markdown/JSON report export UI.
  - Environment doctor (`scripts/doctor.ps1`), launcher (`scripts/start_veda.ps1`), `.env.example`, and GitHub Actions CI (`.github/workflows/ci.yml`).

---

## Verified Test & Benchmark Summary

| Check | Measured Result |
| --- | --- |
| Automated Test Suite (`pytest backend/tests -v`) | **`29 passed`** |
| Production Frontend Build (`npm --prefix frontend run build`) | Built cleanly (`1.47s`) |
| 90-Case EN/HI/MR Benchmark (`hybrid_rrf`, `top_k=3`) | **`Recall@3: 1.0000`**, **`MRR: 0.9808`**, **Lang: `100.0%`**, **Emergency: `100.0%`**, **Injection Block: `100.0%`**, **Abstention: `100.0%`** (`325.55 ms` avg) |
| Live `ollama:qwen3.5:4b` EN RAG | `20.6s`, `GROUNDING: 0.857`, `INVALID_REFS: []` |
| Live `ollama:qwen3.5:4b` MR RAG (cross-lingual) | `20.8s`, fluent cited Marathi answer (`DEMO-IMM-004` p.1) |

*(Benchmarks measured on the 8 `demo_unverified` seed documents; not clinically validated.)*

---

## Known Limitations (Honest Disclosure)

1. **Android Application (`mobile/`):** Not built yet — Java JDK, Android SDK, and NDK are not installed on the current development PC.
2. **Official Healthcare Knowledge Base:** Seeded database contains 8 `demo_unverified` placeholder records; replace/supplement with reviewed official MoHFW/NHM/WHO/ICMR PDFs using `scripts/ingest_folder.py` or the Knowledge Base UI.
3. **Scanned PDF OCR:** Requires local Tesseract OCR (`eng+hin+mar` traineddata) installed on Windows PATH.
4. **Scale & Evaluation:** Full 300-question official-corpus evaluation and independent medical/clinical validation have not been performed.
5. **CPU Inference Latency:** `qwen3.5:4b` answers take ~`20s` on CPU (mitigated by live SSE streaming and instant Extractive Mode fallback).
