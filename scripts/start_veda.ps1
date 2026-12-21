<#
.SYNOPSIS
  Starts the offline-first VEDA AI local server (API + compiled React UI on 127.0.0.1:8000).
#>
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$PythonExe = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    throw "Virtual environment not found at $PythonExe. Run: python -m venv .venv"
}

$DistIndex = Join-Path $ProjectRoot "frontend\dist\index.html"
if (-not (Test-Path $DistIndex)) {
    Write-Host "[WARN] frontend\dist not found. Run 'npm --prefix frontend run build' to enable the web UI." -ForegroundColor Yellow
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " VEDA AI - Healthcare Knowledge. Beyond Connectivity." -ForegroundColor Cyan
Write-Host " Web UI   : http://127.0.0.1:8000" -ForegroundColor Green
Write-Host " API Docs : http://127.0.0.1:8000/docs" -ForegroundColor Gray
Write-Host " Mode     : Offline-first (localhost only, zero cloud APIs)" -ForegroundColor Gray
Write-Host " Press Ctrl+C to stop." -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor Cyan

$env:PYTHONPATH = Join-Path $ProjectRoot "backend"
& $PythonExe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
