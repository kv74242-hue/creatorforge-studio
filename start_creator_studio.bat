@echo off
cd /d "%~dp0"
echo Starting CreatorForge Studio on http://127.0.0.1:8765 ...
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" (
  "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" run.py
) else (
  py -3.12 run.py || python run.py
)
pause
