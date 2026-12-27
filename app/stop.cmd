@echo off
cd /d "%~dp0"
if exist "runtime\hengzhun.sqlite" echo stop>"runtime\stop.request"
