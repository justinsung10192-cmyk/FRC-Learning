# 停止 FRC 7526 校內伺服器（排程工作 + 殘留程序）
# 會建立 watchdog-paused.flag，避免 watchdog 每 5 分鐘把伺服器又拉起來；
# 之後用 start.cmd 或 install.ps1 啟動時會自動移除旗標、恢復 watchdog。
param([string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server'))
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

try {
    if (Test-Path $InstallPath) {
        [IO.File]::WriteAllText((Join-Path $InstallPath 'watchdog-paused.flag'),
            "手動停止於 $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')，watchdog 暫停重啟。")
        Write-Host '已暫停 watchdog 自動重啟（start.cmd 啟動時自動恢復）。'
    }
} catch {}
try { Stop-ScheduledTask -TaskName 'FRC7526DiscordBot' -ErrorAction SilentlyContinue; Write-Host '已停止排程工作 FRC7526DiscordBot。' } catch {}
try {
    Stop-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction Stop
    Write-Host '已停止排程工作 FRC7526Server。'
} catch {
    Write-Host '排程工作未在執行（或不存在）。'
}
# 清掉手動啟動留下的 node / cloudflared（只殺命令列含本程式路徑者）
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match 'app[\\/]server\.mjs|cloudflared|discord-bot[\\/]index\.js' } |
    ForEach-Object {
        Write-Host "結束程序 PID $($_.ProcessId)：$($_.Name)"
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }
Write-Host '停止完成。重新啟動：Start-ScheduledTask -TaskName FRC7526Server，或執行 start.cmd。'
