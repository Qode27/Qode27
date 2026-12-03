@echo off
REM Runs the auto-apply pipeline with saved settings (used by Windows Task Scheduler).
cd /d "%~dp0"
".venv\Scripts\python.exe" -m autoapply.runner %* >> "data\autoapply\runner.log" 2>&1
