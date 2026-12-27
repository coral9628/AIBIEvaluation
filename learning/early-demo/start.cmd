@echo off
cd /d "%~dp0"
set "BI_DEMO_PORT=18764"
if not "%~1"=="" set "BI_DEMO_PORT=%~1"
java -Dfile.encoding=UTF-8 --add-modules jdk.httpserver server\Main.java "%BI_DEMO_PORT%"
if errorlevel 1 pause
