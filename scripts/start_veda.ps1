<#
.SYNOPSIS
  Starts the offline-first VEDA AI local server (API + compiled React UI on 127.0.0.1:8010).
#>
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$Port = if ($env:VEDA_PORT) { [int]$env:VEDA_PORT } else { 8010 }

$PythonExe = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    throw "Virtual environment not found at $PythonExe. Run: python -m venv .venv"
}

$DistIndex = Join-Path $ProjectRoot "frontend\dist\index.html"
if (-not (Test-Path $DistIndex)) {
    Write-Host "[WARN] frontend\dist not found. Run 'npm --prefix frontend run build' to enable the web UI." -ForegroundColor Yellow
}

$existing = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalAddress -eq "127.0.0.1" }
if ($existing) {
    $oldPid = $existing[0].OwningProcess
    $oldProc = Get-CimInstance Win32_Process -Filter "ProcessId = $oldPid" -ErrorAction SilentlyContinue
    if ($oldProc -and $oldProc.CommandLine -match "uvicorn|app\.main") {
        Write-Host "[INFO] Stopping old VEDA AI server (PID $oldPid) so latest code loads..." -ForegroundColor Yellow
        Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 800
    } else {
        Write-Host "[WARN] Port 127.0.0.1:$Port is already in use by PID $oldPid." -ForegroundColor Yellow
    }
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " VEDA AI - Healthcare Knowledge. Beyond Connectivity." -ForegroundColor Cyan
Write-Host " Web UI   : http://127.0.0.1:$Port" -ForegroundColor Green
Write-Host " API Docs : http://127.0.0.1:$Port/docs" -ForegroundColor Gray
Write-Host " Mode     : Offline-first (localhost only, zero cloud APIs)" -ForegroundColor Gray
Write-Host " Press Ctrl+C to stop." -ForegroundColor Gray
Write-Host "============================================================" -ForegroundColor Cyan

$env:PYTHONPATH = Join-Path $ProjectRoot "backend"
& $PythonExe -m uvicorn app.main:app --host 127.0.0.1 --port $Port
