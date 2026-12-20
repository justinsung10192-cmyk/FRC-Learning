# FRC 7526 校內伺服器 watchdog：由排程工作 FRC7526Watchdog 每 5 分鐘執行
# 檢查 http://127.0.0.1:<port>/health，掛了就重啟排程工作（或直接啟動 node），
# 仍救不回來且 config 有 discordWebhookUrl 時推 Discord（最多每小時一次，避免洗版）。
# 手動停止（stop.ps1）會建立 watchdog-paused.flag，watchdog 看到旗標就不重啟；
# start.cmd / install.ps1 啟動時會移除旗標。
param(
    [string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server')
)
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

$logDir = Join-Path $InstallPath 'logs'
try { New-Item -ItemType Directory -Force -Path $logDir | Out-Null } catch {}
function Write-WatchdogLog([string]$msg) {
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') [watchdog] $msg"
    Write-Host $line
    try { Add-Content -Path (Join-Path $logDir 'watchdog.log') -Value $line -Encoding UTF8 } catch {}
}

if (Test-Path (Join-Path $InstallPath 'watchdog-paused.flag')) {
    Write-WatchdogLog '偵測到 watchdog-paused.flag（手動停止），不重啟。'
    exit 0
}

$port = 8787
$discordWebhookUrl = ''
$configPath = Join-Path $InstallPath 'config.json'
if (Test-Path $configPath) {
    try {
        $cfg = Get-Content $configPath -Raw | ConvertFrom-Json
        if ($cfg.port) { $port = [int]$cfg.port }
        if ($cfg.discordWebhookUrl) { $discordWebhookUrl = [string]$cfg.discordWebhookUrl }
    } catch {}
}
$healthUrl = "http://127.0.0.1:$port/health"

function Test-Health {
    try {
        $h = Invoke-RestMethod $healthUrl -TimeoutSec 5
        return [bool]$h.ok
    } catch { return $false }
}

function Send-Discord([string]$message) {
    if (-not $discordWebhookUrl) { return }
    if ($discordWebhookUrl -notmatch '^https://(discord\.com|discordapp\.com)/api/webhooks/') { return }
    # 節流：同狀態最多每小時通知一次（狀態檔記錄上次通知時間）
    $statePath = Join-Path $logDir 'watchdog-notified.txt'
    try {
        if (Test-Path $statePath) {
            $last = [DateTime]::Parse((Get-Content $statePath -Raw).Trim())
            if ((Get-Date) - $last -lt (New-TimeSpan -Hours 1)) { return }
        }
    } catch {}
    try {
        $body = @{ content = "[FRC 7526 校內伺服器] $message" } | ConvertTo-Json
        Invoke-RestMethod -Uri $discordWebhookUrl -Method Post -ContentType 'application/json' `
            -Body $body -TimeoutSec 10 | Out-Null
        [IO.File]::WriteAllText($statePath, (Get-Date).ToString('o'))
    } catch {
        Write-WatchdogLog "Discord 通知失敗：$($_.Exception.Message)"
    }
}

# Discord 機器人檢查：已設定但狀態回報逾時（>2 分鐘）就拉起排程（未設定不吵）
function Test-BotAndRestart {
    $botDir = Join-Path $InstallPath 'discord-bot'
    $envPath = Join-Path $botDir '.env'
    if (-not (Test-Path $envPath)) { return }
    $text = Get-Content $envPath -Raw -Encoding UTF8 -ErrorAction SilentlyContinue
    if (-not (($text -match '(?m)^DISCORD_TOKEN=\S+') -and ($text -match '(?m)^BOT_SECRET=\S+'))) { return }
    $fresh = $false
    try {
        $s = Get-Content (Join-Path $botDir 'bot-status.json') -Raw | ConvertFrom-Json
        $fresh = $s.online -and (((Get-Date) - [DateTime]::Parse($s.updatedAt)).TotalSeconds -lt 120)
    } catch {}
    if ($fresh) { return }
    Write-WatchdogLog 'Discord 機器人無新鮮狀態回報，嘗試啟動排程 FRC7526DiscordBot...'
    try {
        Start-ScheduledTask -TaskName 'FRC7526DiscordBot' -ErrorAction Stop
        Write-WatchdogLog '已啟動 Discord 機器人排程。'
    } catch {
        $helper = Join-Path $InstallPath 'scripts\discord-bot.ps1'
        if (Test-Path $helper) {
            & powershell -NoProfile -ExecutionPolicy Bypass -File $helper -Action Register -InstallPath $InstallPath | Out-Null
            try { Start-ScheduledTask -TaskName 'FRC7526DiscordBot' -ErrorAction Stop; Write-WatchdogLog '已註冊並啟動 Discord 機器人排程。' }
            catch { Write-WatchdogLog "Discord 機器人啟動失敗：$($_.Exception.Message)" }
        }
    }
}
Test-BotAndRestart

if (Test-Health) { exit 0 }

Write-WatchdogLog "健康檢查失敗（$healthUrl 無回應），嘗試重啟..."
$restarted = $false
try {
    Stop-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    Start-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction Stop
    $restarted = $true
    Write-WatchdogLog '已透過排程工作 FRC7526Server 重啟。'
} catch {
    Write-WatchdogLog "排程重啟失敗（$($_.Exception.Message)），改直接啟動 node..."
    $nodeExe = Join-Path $InstallPath 'runtime\node\node.exe'
    if (-not (Test-Path $nodeExe)) {
        $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
        if ($nodeCmd) { $nodeExe = $nodeCmd.Source }
    }
    if ($nodeExe -and (Test-Path (Join-Path $InstallPath 'app\server.mjs'))) {
        Start-Process $nodeExe -ArgumentList 'app\server.mjs' -WorkingDirectory $InstallPath -WindowStyle Hidden
        $restarted = $true
    }
}

foreach ($i in 1..15) {
    Start-Sleep -Seconds 2
    if (Test-Health) {
        Write-WatchdogLog '重啟後健康檢查通過。'
        Send-Discord '伺服器曾無回應，watchdog 已自動重啟並恢復。'
        exit 0
    }
}
Write-WatchdogLog '重啟後仍無回應，請查看 logs 最新 log。'
Send-Discord '伺服器無回應且 watchdog 重啟失敗，請到校內電腦查看狀態頁與 logs。'
exit 1
