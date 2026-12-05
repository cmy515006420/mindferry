@echo off
rem Double-click to open MindFerry on Windows.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo MindFerry needs Node.js ^(free^). Opening nodejs.org - install the LTS version, then double-click this file again.
  start "" https://nodejs.org/
  pause
  exit /b 1
)
node bin\mindferry.mjs
pause
