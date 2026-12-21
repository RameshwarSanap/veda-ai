# VEDA AI — System Architecture

## Overview

VEDA AI uses an **Offline-First Modular Monolith** architecture. All document ingestion, indexing, retrieval, safety checks, and local AI inference run locally without paid cloud APIs or continuous internet connectivity.

## Implemented Windows Architecture (`v1.4.0-dev`)

```mermaid
flowchart TD
    UI["React + Vite Frontend\n(Chat / Search / Knowledge Base / Eval / Settings)"]
    API["FastAPI Backend\n(127.0.0.1:8000)"]
    WF["Bounded Agentic Workflow\n(backend/app/agents/workflow.py)"]
    VAL["1. Input Validation & Normalization"]
    LANG["2. Language Detection\n(EN / HI / MR)"]
    SAFE["3. Safety Gate\n(108 Emergency / Prompt Injection / Scope)"]
    RET["4. Hybrid Retrieval\n(SQLite FTS5 BM25 + Cosine Vector + RRF\nMAX_RETRIEVAL_ATTEMPTS = 2)"]
    EV["5. Evidence Sufficiency Gate\n(Abstain if empty)"]
    GEN["6. Local Generation\n(Ollama qwen3.5:4b SSE Stream\nor Extractive Evidence Fallback)"]
    GRD["7. Citation & Grounding Verifier\n(Strip invalid [N], cross-lingual check)"]
    DB[("SQLite + FTS5\n(knowledge_base/veda_ai.db)")]
    ING["Ingestion Pipeline\n(PyMuPDF + Optional Tesseract OCR\n+ SHA-256 Dedup)"]
    PKG["Offline Knowledge Packages\n(.vedapkg.json + SHA-256 Manifest)"]

    UI <-->|"REST + SSE Stream"| API
    API --> WF
    WF --> VAL --> LANG --> SAFE --> RET --> EV --> GEN --> GRD --> API
    RET <--> DB
    ING --> DB
    PKG <--> DB
```

## Planned Android Architecture (Pending SDK/NDK Setup)

- **UI Layer:** React Native
- **Native Layer:** Kotlin + Android NDK (`C++` / `llama.cpp`)
- **Adaptive Modes:**
  - **Full AI Mode:** Local quantized LLM (`Qwen3 1.7B Q4_K_M`) + local embeddings + SQLite FTS5
  - **Lite Mode:** SQLite FTS5 keyword search + cited passages + offline document viewer (no generative LLM required)

## Security & Privacy Defaults

- Backend binds strictly to `127.0.0.1` (localhost).
- Ollama client enforces a strict localhost allowlist (`127.0.0.1`, `localhost`, `::1`) — refuses external cloud URLs.
- No patient-identifiable data or sensitive conversation logs are persisted.
- Retrieved documents are wrapped inside `<EVIDENCE>` blocks and treated as untrusted data.
- Knowledge packages require SHA-256 integrity verification before import.
