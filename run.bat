@echo off
TITLE TwinMind AI - Autonomous Digital Twin Intelligence Platform
COLOR 0B

echo ==============================================================================
echo   TwinMind AI - Autonomous Digital Twin Intelligence Platform
echo ==============================================================================
echo.

cd /d "%~dp0"

IF NOT EXIST ".venv\Scripts\python.exe" (
    echo [!] Virtual environment not found. Creating .venv...
    python -m venv .venv
    echo [*] Installing dependencies...
    .venv\Scripts\pip.exe install -r requirements.txt
)

echo [*] Activating Python Virtual Environment...
call .venv\Scripts\activate.bat

echo [*] Starting FastAPI Server and Digital Twin Simulation Engine...
echo [*] Web Dashboard will automatically open in your default browser at http://localhost:8000
echo.

python run.py

pause
