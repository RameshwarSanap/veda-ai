<#
.SYNOPSIS
  Starts the offline-first VEDA AI local server (serves API + built React UI on 127.0.0.1:8000).
#>
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$PythonExe = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    throw "Virtual environment not found at $PythonExe. Run: python -m venv .venv"
}

Write-Host "Starting VEDA AI offline backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop." -ForegroundColor Gray
$env:PYTHONPATH = Join-Path $ProjectRoot "backend"
& $PythonExe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
