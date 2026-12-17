# 更新：用新版解壓資料夾覆蓋程式，保留 config.json / data / logs
# 用法：在新版解壓資料夾執行 .\update.ps1（或 scripts\update.ps1）
param(
    [string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server'),
    [switch]$Yes
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $PSCommandPath
$sourceRoot = if ((Split-Path -Leaf $scriptDir) -eq 'scripts') { Split-Path -Parent $scriptDir } else { $scriptDir }

Write-Host 'FRC 7526 校內伺服器更新（一鍵更新：備份 -> 停機 -> 覆蓋程式 -> 重啟健康檢查，保留 config/資料）'
if (-not $Yes) {
    $pathInput = Read-Host "目前安裝路徑（直接按 Enter 使用：$InstallPath）"
    if ($pathInput) { $InstallPath = $pathInput.Trim() }
}
if (-not (Test-Path (Join-Path $InstallPath 'config.json'))) {
    throw "在 $InstallPath 找不到 config.json，這看起來不是既有安裝；請改跑 install.ps1。"
}
if ([IO.Path]::GetFullPath($sourceRoot) -eq [IO.Path]::GetFullPath($InstallPath)) {
    throw '請先把新版 zip 解壓到別的資料夾，再從那裡執行 update.ps1，不要直接覆蓋自己。'
}

Write-Host '1/4 先備份 config 與檔案清單...'
& (Join-Path $sourceRoot 'scripts\backup.ps1') -InstallPath $InstallPath `
    -Destination (Join-Path $InstallPath 'backups') -ErrorAction SilentlyContinue
if (-not $?) { Write-Host '備份失敗（繼續更新，但請留意）。' -ForegroundColor Yellow }

# 更新期間暫停 watchdog，避免它在覆蓋程式途中把舊版拉起來
try { [IO.File]::WriteAllText((Join-Path $InstallPath 'watchdog-paused.flag'), 'update.ps1 更新中') } catch {}
Write-Host '2/4 停止伺服器...'
try { Stop-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction SilentlyContinue } catch {}
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match 'app[\\/]server\.mjs|cloudflared' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 2

Write-Host '3/4 覆蓋程式（保留 config.json、data、logs）...'
foreach ($item in @('app', 'runtime', 'scripts', 'docs')) {
    $src = Join-Path $sourceRoot $item
    if (Test-Path $src) { Copy-Item $src (Join-Path $InstallPath $item) -Recurse -Force }
}
foreach ($file in @('README-安裝說明.md', 'config.example.json', 'install.ps1', 'start.cmd', 'stop.ps1', 'uninstall.ps1', 'backup.ps1', 'update.ps1', 'precheck.ps1', 'precheck.cmd', 'watchdog.ps1')) {
    $src = Join-Path $sourceRoot $file
    if (-not (Test-Path $src)) { $src = Join-Path $sourceRoot "scripts\$file" }
    if (Test-Path $src) { Copy-Item $src (Join-Path $InstallPath $file) -Force }
}

Write-Host '4/4 重新啟動並健康檢查...'
try { Remove-Item (Join-Path $InstallPath 'watchdog-paused.flag') -Force -ErrorAction SilentlyContinue } catch {}
try {
    Start-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction Stop
} catch {
    Write-Host '排程工作不存在，改直接啟動 node（手動模式）。' -ForegroundColor Yellow
    $nodeExe = Join-Path $InstallPath 'runtime\node\node.exe'
    if (-not (Test-Path $nodeExe)) {
        $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
        if ($nodeCmd) { $nodeExe = $nodeCmd.Source }
    }
    if ($nodeExe) { Start-Process $nodeExe -ArgumentList 'app\server.mjs' -WorkingDirectory $InstallPath -WindowStyle Hidden }
}
$healthy = $false
foreach ($i in 1..30) {
    Start-Sleep -Seconds 1
    try {
        $h = Invoke-RestMethod 'http://127.0.0.1:8787/health' -TimeoutSec 2
        if ($h.ok) { $healthy = $true; Write-Host "更新完成，版本 $($h.version)，健康檢查通過。" -ForegroundColor Green; break }
    } catch {}
}
if (-not $healthy) {
    Write-Host '伺服器尚未回應，請查看 logs 最新 log；需要還原時用 backups 內的 zip 與舊版程式。' -ForegroundColor Yellow
}
