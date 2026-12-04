@echo off
setlocal
set "BIND=127.0.0.1"
if /i "%~1"=="--lan" set "BIND=0.0.0.0"
set "UV=uv.exe"
if exist "%USERPROFILE%\.local\bin\uv.exe" set "UV=%USERPROFILE%\.local\bin\uv.exe"
"%UV%" --version >nul 2>nul
if errorlevel 1 goto missing_uv
if not exist "%~dp0backend\pyproject.toml" goto missing_project
if not exist "%~dp0frontend\dist\index.html" goto build

:run
pushd "%~dp0backend"
if errorlevel 1 goto failed
"%UV%" sync --locked
if errorlevel 1 goto failed
echo.
if "%BIND%"=="127.0.0.1" echo Open http://127.0.0.1:8000/ after the server starts.
if "%BIND%"=="0.0.0.0" echo Open the Wi-Fi address below on this computer to create classroom QR codes.
if "%BIND%"=="0.0.0.0" "%UV%" run --locked python -c "import socket; print(*['http://' + ip + ':8000/' for ip in socket.gethostbyname_ex(socket.gethostname())[2] if not ip.startswith('127.')], sep=chr(10))"
"%UV%" run --locked uvicorn app.main:app --host "%BIND%" --port 8000
if errorlevel 1 goto failed
popd
exit /b 0

:build
pushd "%~dp0frontend"
if errorlevel 1 goto failed
call npm ci
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
popd
goto run

:missing_uv
echo uv.exe was not found. See readme_run.md.
pause
exit /b 1

:missing_project
echo Extract the entire ZIP archive before running start.bat.
pause
exit /b 1

:failed
echo Startup failed. See the error above.
pause
exit /b 1
