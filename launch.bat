@echo off
setlocal
cd /d "%~dp0"

set "npm_config_manage_package_manager_versions=false"

echo ============================================
echo   Smart Robot Car - Local Launcher
echo ============================================
echo.

if not exist "node_modules" (
  echo [1/2] Installing dependencies with pnpm...
  call pnpm install
  if errorlevel 1 (
    echo [ERROR] pnpm install failed. Make sure Node.js and pnpm are installed.
    pause
    exit /b 1
  )
) else (
  echo [1/2] Dependencies already installed.
)

echo [2/2] Starting Next.js dev server at http://localhost:3000 ...
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"
call pnpm dev

pause
