@echo off
cd /d "%~dp0REFLECT"
where node >nul 2>&1 || (echo Install Node.js 24 and try again. & pause & exit /b 1)
if not exist node_modules\phaser (
 call npm ci
 if errorlevel 1 goto failed
)
call npm run build
if errorlevel 1 goto failed
echo Open http://127.0.0.1:4173 in your browser once the server is ready.
call npm run dev
exit /b
:failed
echo Build failed. See the error above.
pause
exit /b 1
