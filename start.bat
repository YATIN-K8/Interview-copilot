@echo off
setlocal
cd /d "%~dp0"
if not exist ".next\BUILD_ID" if exist "build\next\BUILD_ID" set "INTERVIEW_BUILD_DIR=build/next"
echo ===================================================
echo     Starting Antifirm (Fast Production Mode)
echo ===================================================
echo.

echo [1/2] Launching the Web Server (Port 3000)...
start "Antifirm Web Server" cmd /k "npm start"

echo [2/2] Launching the AI Interview Voice Relay (Port 8767)...
start "Antifirm Voice Relay" cmd /k "npm run dev:interview-voice"

echo.
echo Waiting a few seconds for servers to boot...
timeout /t 3 /nobreak >nul

echo Opening browser...
start http://localhost:3000

echo.
echo ===================================================
echo DONE! The application is running.
echo ===================================================
echo (You can close this specific terminal window now, the others will stay open!)
pause
