@echo off
setlocal
cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel%==0 (
    set PYTHON_CMD=python
) else (
    set PYTHON_CMD=py -3
)

echo Running EPL 2024-2025 Analysis Pipeline with %PYTHON_CMD%...
%PYTHON_CMD% run.py --skip-scrape
if errorlevel 1 exit /b 1
echo.
echo Starting Flask API server in a new window...
start "EPL 2024-2025 API Server" cmd /k "%PYTHON_CMD% api/app.py"
echo.
echo Example lookup command:
echo   %PYTHON_CMD% api/lookup.py --name "Mohamed Salah" --export
pause
