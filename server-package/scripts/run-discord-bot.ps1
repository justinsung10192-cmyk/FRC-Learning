# FRC 7526 Discord 機器人啟動器（由排程工作 FRC7526DiscordBot 執行，勿手動關閉視窗）
# 用安裝包內建 Node 與 ffmpeg；輸出寫 logs\discord-bot.log（超過 5MB 輪替一份）。
param([string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server'))
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

$botDir = Join-Path $InstallPath 'discord-bot'
$logDir = Join-Path $InstallPath 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logPath = Join-Path $logDir 'discord-bot.log'
function Write-BotLog([string]$msg) {
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') [discord-bot] $msg"
    try {
        if ((Test-Path $logPath) -and (Get-Item $logPath).Length -gt 5MB) {
            Move-Item $logPath "$logPath.1" -Force -ErrorAction SilentlyContinue
        }
        Add-Content -Path $logPath -Value $line -Encoding UTF8
    } catch {}
}

if (-not (Test-Path (Join-Path $botDir 'index.js'))) {
    Write-BotLog '找不到 discord-bot\index.js，結束（請更新安裝包）。'
    exit 0
}
$envPath = Join-Path $botDir '.env'
$configured = $false
if (Test-Path $envPath) {
    $text = Get-Content $envPath -Raw -Encoding UTF8
    $configured = ($text -match '(?m)^DISCORD_TOKEN=\S+') -and ($text -match '(?m)^BOT_SECRET=\S+') -and
                  ($text -match '(?m)^ANNOUNCEMENT_CHANNEL_ID=\S+') -and ($text -match '(?m)^DISCORD_GUILD_ID=\S+')
}
if (-not $configured) {
    # 未設定就安靜結束，避免排程每分鐘重啟洗 log；設定完成後 watchdog/手動 Start 會拉起。
    Write-BotLog '尚未設定（.env 缺必要欄位），先不啟動。執行 scripts\discord-bot.ps1 -Action Setup 填寫。'
    exit 0
}

$nodeExe = Join-Path $InstallPath 'runtime\node\node.exe'
if (-not (Test-Path $nodeExe)) {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if ($nodeCmd) { $nodeExe = $nodeCmd.Source }
}
if (-not $nodeExe) { Write-BotLog '找不到 Node，結束。'; exit 1 }

$ffmpegExe = Join-Path $InstallPath 'runtime\ffmpeg.exe'
if (Test-Path $ffmpegExe) { $env:FFMPEG_PATH = $ffmpegExe }

Write-BotLog "啟動 Discord 機器人（node=$nodeExe）"
Push-Location $botDir
try {
    & $nodeExe 'index.js' 2>&1 | ForEach-Object { Write-BotLog ([string]$_) }
    $code = $LASTEXITCODE
} finally { Pop-Location }
Write-BotLog "Discord 機器人結束，exit code $code（排程/watchdog 會自動重啟）。"
exit $code
