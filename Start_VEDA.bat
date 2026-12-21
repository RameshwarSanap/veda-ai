@echo off
title VEDA AI — Offline Healthcare Knowledge Assistant
cd /d "%~dp0"
echo Starting VEDA AI offline server on http://127.0.0.1:8010 ...
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://127.0.0.1:8010"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_veda.ps1"
pause
