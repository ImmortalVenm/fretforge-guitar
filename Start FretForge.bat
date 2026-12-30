@echo off
title FretForge Studio
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed on this computer, or Windows cannot find it.
  echo Install the LTS version from https://nodejs.org then run this file again.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\vite.cmd" (
  echo First run: downloading the parts the app needs...
  call npm ci
  if errorlevel 1 (
    echo Setup failed. Copy the messages above and send them to Claude.
    pause
    exit /b 1
  )
)
echo Starting FretForge. Keep this window open while you play. Close it to quit.
call npm run dev -- --open
pause
