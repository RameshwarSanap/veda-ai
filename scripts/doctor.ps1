<#
.SYNOPSIS
  Verifies VEDA AI Windows local environment readiness (offline-first, no external cloud calls).
#>
$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "=== VEDA AI Environment Doctor ===" -ForegroundColor Cyan

# 1. Python venv
$PythonExe = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (Test-Path $PythonExe) {
    $pyVer = & $PythonExe --version 2>&1
    Write-Host "[OK]   Python venv: $pyVer" -ForegroundColor Green
} else {
    Write-Host "[MISS] Python venv (.venv) not found. Run: python -m venv .venv" -ForegroundColor Red
}

# 2. Core Python packages & SQLite FTS5
if (Test-Path $PythonExe) {
    $pkgCheck = & $PythonExe -c "import fastapi, uvicorn, pydantic, pymupdf, httpx, pytest, sqlite3; c=sqlite3.connect(':memory:'); c.execute('CREATE VIRTUAL TABLE t USING fts5(x)'); print('SQLite ' + sqlite3.sqlite_version + ' + FTS5 OK')" 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK]   Backend deps: $pkgCheck" -ForegroundColor Green
    } else {
        Write-Host "[MISS] Backend deps check failed: $pkgCheck" -ForegroundColor Red
    }
}

# 3. Frontend production bundle
$DistIndex = Join-Path $ProjectRoot "frontend\dist\index.html"
if (Test-Path $DistIndex) {
    Write-Host "[OK]   Frontend build: frontend\dist\index.html found" -ForegroundColor Green
} else {
    Write-Host "[WARN] Frontend build missing. Run: npm --prefix frontend run build" -ForegroundColor Yellow
}

# 4. SQLite Knowledge Base & Embeddings
$DbPath = Join-Path $ProjectRoot "knowledge_base\veda_ai.db"
if ((Test-Path $DbPath) -and (Test-Path $PythonExe)) {
    $dbScript = "import sqlite3; c=sqlite3.connect(r'$DbPath'); status='active'; docs=c.execute('SELECT COUNT(*) FROM documents WHERE supersession_status=?', (status,)).fetchone()[0]; ch=c.execute('SELECT COUNT(*) FROM document_chunks').fetchone()[0]; emb=c.execute('SELECT COUNT(*) FROM document_chunks WHERE embedding_json IS NOT NULL').fetchone()[0]; print(f'{docs} active docs, {ch} chunks, {emb} embedded')"
    $dbInfo = & $PythonExe -c $dbScript 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK]   Local DB: $dbInfo" -ForegroundColor Green
    } else {
        Write-Host "[WARN] Local DB check: $dbInfo" -ForegroundColor Yellow
    }
} else {
    Write-Host "[INFO] Local DB will auto-initialize & seed demo docs on first launch." -ForegroundColor Gray
}

# 5. Ollama models
if (Get-Command ollama -ErrorAction SilentlyContinue) {
    $ollamaOut = ollama list 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK]   Ollama daemon reachable:" -ForegroundColor Green
        $ollamaOut | ForEach-Object { Write-Host "       $_" }
    } else {
        Write-Host "[WARN] Ollama installed but daemon unreachable (Extractive Mode fallback still works)." -ForegroundColor Yellow
    }
} else {
    Write-Host "[WARN] Ollama not installed (Extractive Evidence Mode fallback still works)." -ForegroundColor Yellow
}

# 6. Optional Tesseract OCR
if ((Get-Command tesseract -ErrorAction SilentlyContinue) -or (Test-Path "C:\Program Files\Tesseract-OCR\tesseract.exe")) {
    $tdPath = Join-Path $ProjectRoot "knowledge_base\tessdata"
    if (Test-Path $tdPath) {
        $langs = (Get-ChildItem $tdPath -Filter "*.traineddata" | ForEach-Object { $_.BaseName }) -join ", "
        Write-Host "[OK]   Tesseract OCR installed (local packs: $langs)." -ForegroundColor Green
    } else {
        Write-Host "[OK]   Tesseract OCR installed (scanned PDFs supported)." -ForegroundColor Green
    }
} else {
    Write-Host "[WARN] Tesseract OCR not installed (optional — only needed for scanned image-only PDFs)." -ForegroundColor Yellow
}

# 7. Free disk space on C:
$drive = Get-PSDrive -Name C -ErrorAction SilentlyContinue
if ($drive) {
    $freeGb = [math]::Round($drive.Free / 1GB, 2)
    Write-Host "[INFO] C: free storage: $freeGb GB" -ForegroundColor Gray
}

Write-Host "==================================" -ForegroundColor Cyan
