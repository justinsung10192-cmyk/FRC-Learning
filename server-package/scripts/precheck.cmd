@echo off
chcp 65001 >nul
rem FRC 7526 school-network precheck (no install, no admin). Double-click to run.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0precheck.ps1" %*
echo.
echo Report: precheck-report.txt (in the package folder; the window above shows the exact path)
echo.
pause
