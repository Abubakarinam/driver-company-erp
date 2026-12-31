@echo off
title Driver Company ERP
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed yet. The download page will open now.
  echo Install the LTS version with all default options, then double-click this file again.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
fc /b package-lock.json node_modules\.installed-lock >nul 2>nul
if errorlevel 1 (
  echo Installing. This takes a few minutes the first time and after an update...
  call npm install
  if errorlevel 1 (
    echo Install failed. Scroll up for the error.
    pause
    exit /b 1
  )
  copy /y package-lock.json node_modules\.installed-lock >nul
)
node scripts\run-local.mjs %*
pause
