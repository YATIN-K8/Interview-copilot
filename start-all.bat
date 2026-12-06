@echo off
setlocal

echo ============================================================
echo     Antifirm  ^|  Unified Startup (All Services)
echo ============================================================
echo.
echo   [0] Docker Desktop Check
echo   [1] Supabase Local Backend       ^>^>  http://127.0.0.1:64321
echo   [2] Antifirm Web Server (dev)    ^>^>  http://localhost:3000
echo   [3] Antifirm Voice Relay         ^>^>  ws://localhost:8767
echo   [4] Antifirm Interviewer UI      ^>^>  http://localhost:5173
echo   [5] Antifirm FastAPI Backend     ^>^>  http://localhost:8000
echo.
echo ============================================================
echo.

REM ── [0] Ensure Docker Desktop is running ──────────────────────────────────────
echo [0/5] Checking Docker Desktop...
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo   Docker Desktop is not running. Attempting to start it...
    start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    echo   Waiting 30 seconds for Docker to initialise...
    timeout /t 30 /nobreak >nul
    docker info >nul 2>&1
    if %errorlevel% neq 0 (
        echo.
        echo   ERROR: Docker Desktop did not start in time.
        echo   Please start Docker Desktop manually and re-run this script.
        pause
        exit /b 1
    )
)
echo   Docker is running.
echo.

REM ── [1] Start Supabase local stack ────────────────────────────────────────────
echo [1/5] Starting Supabase local stack (port 64321)...
cd /d %~dp0
call npx supabase start
if %errorlevel% neq 0 (
    echo.
    echo   WARNING: Supabase may already be running or failed to start.
    echo   Continuing anyway — check the output above if auth is broken.
    echo.
)
echo.

REM ── [2] Antifirm Next.js dev server ──────────────────────────────────────────
echo [2/5] Starting Antifirm Web Server in dev mode (port 3000)...
start "Antifirm Web Server" cmd /k "cd /d %~dp0 && npm run dev"

REM ── [3] Antifirm AI Interview Voice Relay ──────────────────────────────────────────
echo [3/5] Starting AI Interview Voice Relay (port 8767)...
start "Antifirm Voice Relay" cmd /k "cd /d %~dp0 && npm run dev:interview-voice"

REM ── [4] Antifirm Interviewer Vite frontend ────────────────────────────────────
echo [4/5] Starting Antifirm Interviewer UI (port 5173)...
start "Antifirm UI" cmd /k "cd /d %~dp0Interviewer\frontend && npm run dev"

REM ── [5] Antifirm FastAPI backend ─────────────────────────────────────────────
echo [5/5] Starting Antifirm FastAPI Backend (port 8000)...
start "Antifirm API" cmd /k "cd /d %~dp0Interviewer\backend && venv\Scripts\activate && uvicorn app.main:app --reload --port 8000"

echo.
echo Waiting for services to boot...
timeout /t 8 /nobreak >nul

echo Opening Antifirm in browser...
start http://localhost:3000

echo.
echo ============================================================
echo  ALL SERVICES RUNNING
echo ============================================================
echo.
echo  Supabase Studio   ^>^>  http://127.0.0.1:64323
echo  Antifirm          ^>^>  http://localhost:3000
echo  Human Interview   ^>^>  http://localhost:3000/human-interview
echo  Antifirm API      ^>^>  http://localhost:8000/docs
echo.
echo  (Close this window — the service terminals will stay open)
pause
