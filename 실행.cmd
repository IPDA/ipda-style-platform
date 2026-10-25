@echo off
setlocal
cd /d "%~dp0frontend"
set "IPDA_NODE=C:\Users\jazzb\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if exist "%IPDA_NODE%" goto run
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 22.12 or later is required. See README.md.
  pause
  exit /b 1
)
set "IPDA_NODE=node"
:run
if not exist "dist\index.html" (
  echo Build files are missing. Run pnpm install and pnpm build in frontend.
  pause
  exit /b 1
)
"%IPDA_NODE%" --env-file-if-exists=.env scripts/launch.mjs
if errorlevel 1 pause
