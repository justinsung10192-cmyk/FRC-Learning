# 解除安裝 FRC 7526 校內伺服器（可保留資料與設定）
param([string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server'))
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host '解除安裝 FRC 7526 校內伺服器'
$pathInput = Read-Host "安裝路徑（直接按 Enter 使用：$InstallPath）"
if ($pathInput) { $InstallPath = $pathInput.Trim() }

$keep = Read-Host '要保留上傳檔案與 config.json 嗎？保留後重裝可沿用密鑰與資料 [Y/n]'
$keepData = $keep -notmatch '^[Nn]'

foreach ($taskName in @('FRC7526Server', 'FRC7526Watchdog', 'FRC7526Backup', 'FRC7526DiscordBot')) {
    try { Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue } catch {}
    try {
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction Stop
        Write-Host "已移除排程工作 $taskName。"
    } catch { Write-Host "排程工作 $taskName 不存在，略過。" }
}
foreach ($shortcutName in @('FRC7526Server-手動啟動.lnk', 'FRC7526Server-手動啟動.cmd')) {
    $shortcutPath = Join-Path ([Environment]::GetFolderPath('Desktop')) $shortcutName
    if (Test-Path $shortcutPath) { Remove-Item $shortcutPath -Force; Write-Host "已移除桌面捷徑 $shortcutName。" }
}

Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match 'app[\\/]server\.mjs|cloudflared|discord-bot[\\/]index\.js' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

if (-not (Test-Path $InstallPath)) {
    Write-Host "安裝路徑 $InstallPath 不存在，完成。"
    exit 0
}
if ($keepData) {
    foreach ($item in @('app', 'runtime', 'scripts', 'docs', 'logs', 'discord-bot')) {
        $p = Join-Path $InstallPath $item
        if (Test-Path $p) { Remove-Item $p -Recurse -Force }
    }
    foreach ($file in @('install.ps1', 'start.cmd', 'stop.ps1', 'uninstall.ps1', 'backup.ps1', 'update.ps1', 'precheck.ps1', 'precheck.cmd', 'watchdog.ps1', 'discord-bot.ps1', 'run-discord-bot.ps1', 'watchdog-paused.flag', 'precheck-report.txt', 'README-安裝說明.md', 'config.example.json')) {
        $p = Join-Path $InstallPath $file
        if (Test-Path $p) { Remove-Item $p -Force }
    }
    Write-Host "已移除程式，保留 $InstallPath 內的 data（檔案）與 config.json。"
    Write-Host '若確定不要了，手動刪除整個資料夾即可。'
} else {
    $confirm = Read-Host "將刪除整個 $InstallPath（含所有上傳檔案，無法復原）。確定請輸入 DELETE"
    if ($confirm -eq 'DELETE') {
        Remove-Item $InstallPath -Recurse -Force
        Write-Host '已完全移除。'
    } else {
        Write-Host '未輸入 DELETE，取消刪除檔案（排程工作已移除）。'
    }
}
Write-Host '提醒：Cloudflare 後台的 SCHOOL_SERVER_SECRET 可保留，重裝沿用同一把密鑰就不用改。'
