@echo off
setlocal
cd /d "%~dp0"
if exist "tools\node.exe" (
  "tools\node.exe" --no-warnings launch.mjs
) else (
  node launch.mjs
)
if errorlevel 1 pause
