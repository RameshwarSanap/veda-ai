# VEDA AI — Quick User Guide

> **Safety Notice:** VEDA AI is an educational/research healthcare knowledge assistant. It does **not** diagnose, prescribe medications, or replace qualified doctors. For emergencies (severe bleeding, chest pain, unconsciousness, breathing trouble, snake bite), immediately contact a qualified facility or call **`108`**.

## Tabs in VEDA AI

1. **Chat Assistant**
   - Ask questions in **English**, **Hindi (हिन्दी)**, or **Marathi (मराठी)** (`Auto-Detect` enabled by default).
   - Answers stream live from your local `qwen3.5:4b` model (or instant Extractive Evidence Mode if Ollama is stopped).
   - Click any **Citation card** (`Open Page X →`) to jump straight to that exact page in the Document Viewer.
   - Expand **Agentic Workflow Trace** to inspect every safety, retrieval, and grounding check executed.

2. **Search & Browse**
   - Fast offline SQLite FTS5 keyword/passage search filtered by healthcare category.

3. **Knowledge Base & Document Viewer**
   - Upload verified local **`.pdf`**, **`.txt`**, or **`.md`** files (automatic SHA-256 deduplication and FTS5 indexing).
   - Record reviewer approvals (`approved`, `pending_review`, `rejected`, `demo_unverified`).
   - Archive outdated documents so they stop appearing in active searches.
   - Export/Import versioned **`.vedapkg.json`** offline knowledge packages (SHA-256 tamper-checked).

4. **Evaluation**
   - Click **Run Live Benchmark** to measure `Recall@K`, `MRR`, language detection accuracy, emergency catch rate, prompt-injection block rate, abstention accuracy, and latency.

5. **Settings & Status**
   - Monitor SQLite, FTS5, Tesseract OCR, embedding count, and local Ollama health.
   - Toggle **Restrict answers to approved documents only** for production-style review discipline.
