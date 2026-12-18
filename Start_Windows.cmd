@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
    python start_phone.py
) else (
    py -3 start_phone.py
)
pause
