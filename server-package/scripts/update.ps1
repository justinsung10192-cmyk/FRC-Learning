# 更新：用新版解壓資料夾覆蓋程式，保留 config.json / data / logs
# 用法：在新版解壓資料夾執行 .\update.ps1（或 scripts\update.ps1）
param(
    [string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server'),
    [switch]$Yes
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# 收緊 config.json 的 ACL：config 內含 secret、SMTP/寄信 API 金鑰、tunnel token 與
# Discord webhook，不能讓同機其他帳號讀到。作法：停用繼承、只授目前使用者讀寫
# （排程以 SYSTEM 啟動時再加 SYSTEM 讀寫），並移除 Everyone / Authenticated Users /
# Users / Administrators 的允許權限。全部用 SID 指定，不受 Windows 語言與帳號改名影響：
#   目前使用者 = 本人 SID；SYSTEM = S-1-5-18；Everyone = S-1-1-0；
#   Authenticated Users = S-1-5-11；Users = S-1-5-32-545；Administrators = S-1-5-32-544。
# 失敗（例如檔案擁有者是別人、群組原則限制）只警告、不中斷安裝/更新；
# 請依 README「十四、資安」的手動指令以擁有者或管理員身分補做。
function Protect-ConfigFileAcl {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [switch]$IncludeSystem
    )
    $previousErrorActionPreference = $ErrorActionPreference
    try {
        if (-not (Test-Path -LiteralPath $Path)) {
            Write-Host "警告：找不到 $Path，略過 config.json ACL 收緊。" -ForegroundColor Yellow
            return $false
        }
        $currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
        $removeSids = @('*S-1-1-0', '*S-1-5-11', '*S-1-5-32-545', '*S-1-5-32-544')
        if (-not $IncludeSystem) { $removeSids += '*S-1-5-18' }
        $icaclsArgs = @($Path, '/inheritance:r', '/grant:r', "*${currentSid}:(R,W)")
        if ($IncludeSystem) { $icaclsArgs += @('/grant:r', '*S-1-5-18:(R,W)') }
        $icaclsArgs += '/remove:g'
        $icaclsArgs += $removeSids
        $icaclsArgs += '/Q'
        # icacls 是原生程式：暫時放寬 ErrorActionPreference，避免它寫 stderr 時
        # 在 PowerShell 5.1 被當成終止錯誤而中斷安裝；成敗改看 exit code。
        $ErrorActionPreference = 'Continue'
        $icaclsOutput = & icacls.exe @icaclsArgs 2>&1
        $icaclsExitCode = $LASTEXITCODE
        if ($icaclsExitCode -ne 0) {
            Write-Host "警告：config.json ACL 收緊失敗（icacls exit code $icaclsExitCode），安裝/更新繼續，但請儘快手動補做（見 README「十四、資安」）。" -ForegroundColor Yellow
            if ($icaclsOutput) { Write-Host ($icaclsOutput | Out-String).Trim() -ForegroundColor Yellow }
            return $false
        }
        # 複查：確認 Everyone / Authenticated Users / Users 沒有殘留的允許權限
        try {
            $broadSids = @('S-1-1-0', 'S-1-5-11', 'S-1-5-32-545')
            $leftover = @()
            foreach ($rule in (Get-Acl -LiteralPath $Path).Access) {
                if ($rule.AccessControlType -ne 'Allow') { continue }
                $ruleSid = $null
                try { $ruleSid = $rule.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value } catch {}
                if ($ruleSid -and $broadSids -contains $ruleSid) { $leftover += $ruleSid }
            }
            if ($leftover.Count -gt 0) {
                Write-Host "警告：config.json 仍有廣泛群組的允許權限（$($leftover -join ', ')），請依 README「十四、資安」手動檢查 icacls 輸出。" -ForegroundColor Yellow
                return $false
            }
        } catch {
            Write-Host "提醒：config.json ACL 已套用，但複查失敗（$($_.Exception.Message)）；可用 icacls `"$Path`" 人工確認。" -ForegroundColor Yellow
        }
        $who = if ($IncludeSystem) { '目前使用者與 SYSTEM' } else { '僅目前使用者' }
        Write-Host "已收緊 config.json ACL：$who 可讀寫，已移除 Everyone/Users 等廣泛群組權限並停用繼承。"
        return $true
    } catch {
        Write-Host "警告：config.json ACL 收緊失敗（$($_.Exception.Message)），安裝/更新繼續，但請儘快手動補做（見 README「十四、資安」）。" -ForegroundColor Yellow
        return $false
    } finally {
        $ErrorActionPreference = $previousErrorActionPreference
    }
}

$scriptDir = Split-Path -Parent $PSCommandPath
$sourceRoot = if ((Split-Path -Leaf $scriptDir) -eq 'scripts') { Split-Path -Parent $scriptDir } else { $scriptDir }

Write-Host 'FRC 7526 校內伺服器更新（一鍵更新：備份 -> 停機 -> 覆蓋程式 -> 重啟健康檢查，保留 config/資料）'
if (-not $Yes) {
    $pathInput = Read-Host "目前安裝路徑（直接按 Enter 使用：$InstallPath）"
    if ($pathInput) { $InstallPath = $pathInput.Trim() }
}
$configPath = Join-Path $InstallPath 'config.json'
if (-not (Test-Path $configPath)) {
    throw "在 $InstallPath 找不到 config.json，這看起來不是既有安裝；請改跑 install.ps1。"
}
if ([IO.Path]::GetFullPath($sourceRoot) -eq [IO.Path]::GetFullPath($InstallPath)) {
    throw '請先把新版 zip 解壓到別的資料夾，再從那裡執行 update.ps1，不要直接覆蓋自己。'
}

# 更新不覆寫 config，但仍重新套用 ACL 收緊（舊版安裝的 config 可能還留著
# Everyone/Users 可讀的繼承權限）。是否保留 SYSTEM 權限看既有排程的啟動身分；
# 查不到排程時保守保留 SYSTEM，避免更新後 SYSTEM 排程讀不到 config 而起不來。
$includeSystemAcl = $true
try {
    $existingTask = Get-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction Stop
    $taskUserId = [string]$existingTask.Principal.UserId
    if ($taskUserId -and $taskUserId -notmatch '^(SYSTEM|NT AUTHORITY\\SYSTEM|S-1-5-18)$') {
        $includeSystemAcl = $false
        Write-Host "既有排程以使用者 $taskUserId 啟動，config.json ACL 只保留目前使用者。"
        $taskUserLeaf = ($taskUserId -split '\\')[-1]
        if ($taskUserLeaf -ne $env:USERNAME) {
            Write-Host "警告：目前登入帳號（$env:USERNAME）與排程啟動帳號（$taskUserId）不同。ACL 收緊後排程帳號可能讀不到 config.json；請改用排程帳號登入再執行 update.ps1。" -ForegroundColor Yellow
        }
    } elseif ($taskUserId) {
        Write-Host '既有排程以 SYSTEM 啟動，config.json ACL 保留目前使用者與 SYSTEM。'
    }
} catch {
    Write-Host '查不到既有排程 FRC7526Server 的啟動身分，config.json ACL 保守保留 SYSTEM 權限（確認是手動/目前使用者啟動後，可依 README「十四、資安」移除）。' -ForegroundColor Yellow
}
[void](Protect-ConfigFileAcl -Path $configPath -IncludeSystem:$includeSystemAcl)

Write-Host '1/4 先備份 config 與檔案清單...'
& (Join-Path $sourceRoot 'scripts\backup.ps1') -InstallPath $InstallPath `
    -Destination (Join-Path $InstallPath 'backups') -ErrorAction SilentlyContinue
if (-not $?) { Write-Host '備份失敗（繼續更新，但請留意）。' -ForegroundColor Yellow }

# 更新期間暫停 watchdog，避免它在覆蓋程式途中把舊版拉起來
try { [IO.File]::WriteAllText((Join-Path $InstallPath 'watchdog-paused.flag'), 'update.ps1 更新中') } catch {}
Write-Host '2/4 停止伺服器與 Discord 機器人...'
try { Stop-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction SilentlyContinue } catch {}
try { Stop-ScheduledTask -TaskName 'FRC7526DiscordBot' -ErrorAction SilentlyContinue } catch {}
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match 'app[\\/]server\.mjs|cloudflared|discord-bot[\\/]index\.js' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 2

Write-Host '3/4 覆蓋程式（保留 config.json、data、logs）...'
foreach ($item in @('app', 'runtime', 'scripts', 'docs')) {
    $src = Join-Path $sourceRoot $item
    if (Test-Path $src) { Copy-Item $src (Join-Path $InstallPath $item) -Recurse -Force }
}
# Discord 機器人：覆蓋程式與 node_modules，但保留 .env（token）、pending-meetings（待重傳錄音）、bot-status.json
$botSrc = Join-Path $sourceRoot 'discord-bot'
if (Test-Path $botSrc) {
    $botDst = Join-Path $InstallPath 'discord-bot'
    New-Item -ItemType Directory -Force -Path $botDst | Out-Null
    Get-ChildItem $botSrc -Force | Where-Object { $_.Name -notin @('.env', 'pending-meetings', 'bot-status.json') } |
        ForEach-Object { Copy-Item $_.FullName (Join-Path $botDst $_.Name) -Recurse -Force }
    Write-Host '已更新 Discord 機器人程式（.env 設定與待重傳錄音保留）。'
}
foreach ($file in @('README-安裝說明.md', 'config.example.json', 'install.ps1', 'start.cmd', 'stop.ps1', 'uninstall.ps1', 'backup.ps1', 'update.ps1', 'precheck.ps1', 'precheck.cmd', 'watchdog.ps1', 'discord-bot.ps1', 'run-discord-bot.ps1')) {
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
# Discord 機器人：未設定時引導填 .env（-Yes 時只提示不問），註冊自動啟動並啟動
$botHelper = Join-Path $InstallPath 'scripts\discord-bot.ps1'
if (Test-Path $botHelper) {
    $botArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $botHelper, '-Action', 'Setup', '-InstallPath', $InstallPath)
    if ($Yes) { $botArgs += '-Yes' }
    if ($includeSystemAcl) { $botArgs += '-IncludeSystem' }
    & powershell @botArgs
}
