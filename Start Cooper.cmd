@echo off
title Cooper local server
cd /d "%~dp0"
where python >nul 2>&1
if errorlevel 1 (
  echo Python was not found on PATH.
  echo Install Python 3.10+ or add it to PATH, then run this launcher again.
  pause
  exit /b 1
)
echo Starting Cooper from %CD%...
python -B "%~dp0server.py" --free-port --open
echo.
echo Cooper stopped. Close this window only when you are finished.
pause

