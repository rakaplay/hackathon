@echo off
chcp 65001 >nul
setlocal

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"

echo === School Helper: запуск серверов ===

if not exist "%BACKEND%\.venv" (
    echo [Backend] Установка зависимостей (uv sync)...
    pushd "%BACKEND%"
    uv sync
    popd
)

if not exist "%FRONTEND%\node_modules" (
    echo [Frontend] Установка зависимостей (npm install)...
    pushd "%FRONTEND%"
    call npm install
    popd
)

echo [Backend] Запуск на http://127.0.0.1:8000 ...
start "School Helper - Backend" cmd /k "cd /d ""%BACKEND%"" && uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000"

echo [Frontend] Запуск на http://localhost:5173 ...
start "School Helper - Frontend" cmd /k "cd /d ""%FRONTEND%"" && npm run dev"

echo.
echo Готово! Серверы запущены в отдельных окнах:
echo   Frontend: http://localhost:5173/
echo   Backend:  http://127.0.0.1:8000/docs
echo.
pause
