@echo off
title VEDA AI — Offline Healthcare Knowledge Assistant
cd /d "%~dp0"
echo Starting VEDA AI offline server...
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://127.0.0.1:8000"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_veda.ps1"
pause
