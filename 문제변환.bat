@echo off
chcp 65001 > nul
cd /d "%~dp0"
node tools\csv-to-js.js
echo.
pause
