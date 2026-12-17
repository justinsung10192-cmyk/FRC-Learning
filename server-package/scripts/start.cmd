@echo off
chcp 65001 >nul
rem FRC 7526 校內伺服器手動啟動（前景執行，關閉視窗即停止；正式運作請用排程工作）
cd /d "%~dp0"
if exist "..\app\server.mjs" cd ..
rem 恢復 watchdog 自動重啟（stop.ps1 會建立暫停旗標）
if exist "watchdog-paused.flag" del "watchdog-paused.flag"
echo 啟動 FRC 7526 校內伺服器... 狀態頁 http://127.0.0.1:8787/
if exist "runtime\node\node.exe" (
  "runtime\node\node.exe" app\server.mjs
) else (
  node app\server.mjs
)
echo.
echo 伺服器已停止。按任意鍵關閉視窗。
pause >nul
