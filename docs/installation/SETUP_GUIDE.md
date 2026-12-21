# VEDA AI — Setup & Installation Guide (Windows)

## Prerequisites

- Windows 10/11 (64-bit)
- Python 3.12+ (verified on `3.13.2`)
- Node.js 20+ & npm (verified on `v26.15.0` / `11.21.3`)
- Git
- Optional: [Ollama](https://ollama.com) for local generative LLM answers (`qwen3.5:4b` verified)
- Optional: Tesseract OCR (`eng`, `hin`, `mar` language packs) for scanned image-only PDFs

## Quick Setup

```powershell
# 1. Clone repository
git clone https://github.com/RameshwarSanap/veda-ai.git
cd veda-ai

# 2. Create Python virtual environment & install backend dependencies
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt

# 3. Install frontend dependencies & build production bundle
npm --prefix frontend install
npm --prefix frontend run build

# 4. Run VEDA AI offline server (API + React UI on http://127.0.0.1:8000)
.\scripts\start_veda.ps1
```

## Optional Local AI Models (Ollama)

```powershell
# Verified primary local LLM (clean grounded EN/HI/MR answers with think=False)
ollama pull qwen3.5:4b

# Optional multilingual embedding model for full semantic + FTS5 RRF retrieval
ollama pull bge-m3
```

After pulling an embedding model, open **Settings & Status** in VEDA AI and click **Reindex Local Embeddings (Ollama)**. Newly uploaded documents are also auto-embedded when Ollama is running.

## Batch-Ingesting Official Healthcare PDFs

To ingest an entire folder of verified MoHFW / NHM / WHO / ICMR `.pdf`, `.txt`, or `.md` files (with SHA-256 deduplication and auto `bge-m3` embeddings):

```powershell
# Preview files first
.\.venv\Scripts\python.exe scripts/ingest_folder.py --dir "C:\path\to\pdfs" --dry-run

# Ingest & auto-embed (saved as pending_review until verified by a reviewer)
.\.venv\Scripts\python.exe scripts/ingest_folder.py `
    --dir "C:\path\to\pdfs" `
    --source-org "MoHFW / NHM India" `
    --category "Maternal healthcare" `
    --review-status pending_review
```

## Running Automated Tests

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```
