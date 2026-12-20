# FRC 7526 Discord 機器人管理（隨校內伺服器安裝包一起安裝/更新）
# 用法：
#   .\scripts\discord-bot.ps1 -Action Setup    # 首次設定：引導填 .env（token 等），已填的保留不覆蓋
#   .\scripts\discord-bot.ps1 -Action Register # 註冊自動啟動排程 FRC7526DiscordBot（開機/登入啟動、掛掉重啟）
#   .\scripts\discord-bot.ps1 -Action Start|Stop|Restart|Status
# token 只存在這台電腦的 discord-bot\.env（ACL 收緊），不進安裝包、不進 repo。
param(
    [ValidateSet('Setup', 'Register', 'Start', 'Stop', 'Restart', 'Status')]
    [string]$Action = 'Status',
    [string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server'),
    [switch]$Yes,
    [switch]$IncludeSystem
)
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

$botDir = Join-Path $InstallPath 'discord-bot'
$envPath = Join-Path $botDir '.env'
$taskName = 'FRC7526DiscordBot'
$requiredKeys = @('DISCORD_TOKEN', 'BOT_SECRET', 'ANNOUNCEMENT_CHANNEL_ID', 'DISCORD_GUILD_ID')

function Read-EnvFile {
    $map = [ordered]@{}
    if (Test-Path $envPath) {
        foreach ($line in (Get-Content $envPath -Encoding UTF8)) {
            if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
                $map[$Matches[1]] = $Matches[2].Trim()
            }
        }
    }
    return $map
}

function Test-BotConfigured {
    $map = Read-EnvFile
    foreach ($k in $requiredKeys) {
        if (-not $map.Contains($k) -or [string]::IsNullOrWhiteSpace([string]$map[$k])) { return $false }
    }
    return $true
}

# 收緊 .env ACL（同 config.json 作法：停用繼承、只授目前使用者，SYSTEM 啟動時加 SYSTEM）
function Protect-EnvAcl {
    if (-not (Test-Path $envPath)) { return }
    try {
        $currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
        $removeSids = @('*S-1-1-0', '*S-1-5-11', '*S-1-5-32-545', '*S-1-5-32-544')
        if (-not $IncludeSystem) { $removeSids += '*S-1-5-18' }
        $icaclsArgs = @($envPath, '/inheritance:r', '/grant:r', "*${currentSid}:(R,W)")
        if ($IncludeSystem) { $icaclsArgs += @('/grant:r', '*S-1-5-18:(R,W)') }
        $icaclsArgs += '/remove:g'; $icaclsArgs += $removeSids; $icaclsArgs += '/Q'
        $out = & icacls.exe @icaclsArgs 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-Host "警告：.env ACL 收緊失敗（icacls exit code $LASTEXITCODE），請手動檢查權限，不要讓其他帳號讀到 token。" -ForegroundColor Yellow
        } else {
            Write-Host '已收緊 discord-bot\.env ACL（僅目前使用者' + $(if ($IncludeSystem) { '與 SYSTEM' } else { '' }) + '可讀寫）。'
        }
    } catch {
        Write-Host "警告：.env ACL 收緊失敗：$($_.Exception.Message)" -ForegroundColor Yellow
    }
}

function Invoke-Setup {
    if (-not (Test-Path (Join-Path $botDir 'index.js'))) {
        Write-Host "找不到 $botDir\index.js，bot 尚未安裝（請先更新安裝包）。" -ForegroundColor Yellow
        return $false
    }
    $map = Read-EnvFile
    if ((Test-BotConfigured) -and -not $Yes) {
        Write-Host 'Discord 機器人已設定完成（.env 必要欄位齊全），保留原設定不覆蓋。'
        Protect-EnvAcl
        return $true
    }
    if ($Yes) {
        if (Test-BotConfigured) { Protect-EnvAcl; return $true }
        Write-Host 'Discord 機器人尚未設定（.env 缺必要欄位）。之後執行 .\scripts\discord-bot.ps1 -Action Setup 填寫即可，不影響伺服器其他功能。' -ForegroundColor Yellow
        return $false
    }
    Write-Host ''
    Write-Host '=== Discord 機器人首次設定 ===' -ForegroundColor Cyan
    Write-Host '需要四項：bot token、與網站共用的 BOT_SECRET、公告頻道 ID、伺服器 ID。'
    Write-Host '取得方式見 discord-bot\docs\meeting-ai-discord-setup.md（中文介面步驟）。'
    Write-Host '已填過的欄位直接按 Enter 保留；token 輸入不會顯示。'
    $prompts = @(
        @{ Key = 'DISCORD_TOKEN'; Label = 'Discord 機器人 Token（開發者後台 → 機器人 → 重設 Token）'; Secret = $true },
        @{ Key = 'BOT_SECRET'; Label = 'BOT_SECRET（須與 Cloudflare Worker 的 BOT_SECRET 完全相同）'; Secret = $true },
        @{ Key = 'ANNOUNCEMENT_CHANNEL_ID'; Label = '公告頻道 ID（開發者模式開啟後，右鍵頻道 → 複製頻道 ID）'; Secret = $false },
        @{ Key = 'DISCORD_GUILD_ID'; Label = 'Discord 伺服器 ID（右鍵伺服器圖示 → 複製伺服器 ID）'; Secret = $false },
        @{ Key = 'MEETING_VOICE_CHANNEL_ID'; Label = '預設會議語音頻道 ID（選填，網站開始錄音未指定頻道時用，跳過留空）'; Secret = $false }
    )
    foreach ($p in $prompts) {
        $existing = if ($map.Contains($p.Key)) { [string]$map[$p.Key] } else { '' }
        $hint = if ($existing) { '（已設定，直接按 Enter 保留）' } else { '' }
        if ($p.Secret) {
            $secure = Read-Host "$($p.Label)$hint" -AsSecureString
            $value = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
                [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
        } else {
            $value = Read-Host "$($p.Label)$hint"
        }
        $value = ([string]$value).Trim()
        if ($value) { $map[$p.Key] = $value }
        elseif (-not $map.Contains($p.Key)) { $map[$p.Key] = '' }
    }
    if (-not $map.Contains('API_BASE_URL') -or -not $map['API_BASE_URL']) {
        $map['API_BASE_URL'] = 'https://frc-learning-api.frcteam7526.workers.dev'
    }
    if (-not $map.Contains('MEETING_RETENTION_DAYS') -or -not $map['MEETING_RETENTION_DAYS']) { $map['MEETING_RETENTION_DAYS'] = '30' }
    if (-not $map.Contains('MEETING_SEGMENT_MINUTES') -or -not $map['MEETING_SEGMENT_MINUTES']) { $map['MEETING_SEGMENT_MINUTES'] = '10' }
    $lines = @('# FRC 7526 Discord 機器人設定（含 token，不要分享、不要上傳 GitHub）')
    foreach ($k in $map.Keys) { $lines += "$k=$($map[$k])" }
    [IO.File]::WriteAllText($envPath, ($lines -join "`r`n") + "`r`n", (New-Object Text.UTF8Encoding($false)))
    Protect-EnvAcl
    if (Test-BotConfigured) {
        Write-Host 'Discord 機器人設定完成。' -ForegroundColor Green
        return $true
    }
    Write-Host '仍有必要欄位未填，機器人先不啟動；補齊後再跑一次 -Action Setup。' -ForegroundColor Yellow
    return $false
}

function Get-ServerTaskPrincipal {
    # 與 FRC7526Server 排程用同一啟動身分（SYSTEM 開機啟動或目前使用者登入啟動）
    try {
        $task = Get-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction Stop
        $userId = [string]$task.Principal.UserId
        if ($userId -match '^(SYSTEM|NT AUTHORITY\\SYSTEM|S-1-5-18)$') {
            return @{ Principal = (New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest)
                      Triggers = @((New-ScheduledTaskTrigger -AtStartup), (New-ScheduledTaskTrigger -AtLogOn))
                      IncludeSystem = $true }
        }
    } catch {}
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    return @{ Principal = (New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive)
              Triggers = @((New-ScheduledTaskTrigger -AtLogOn -User $identity.Name))
              IncludeSystem = $false }
}

function Invoke-Register {
    $runner = Join-Path $InstallPath 'scripts\run-discord-bot.ps1'
    if (-not (Test-Path $runner)) { $runner = Join-Path $PSScriptRoot 'run-discord-bot.ps1' }
    $info = Get-ServerTaskPrincipal
    if ($info.IncludeSystem) { $script:IncludeSystem = $true }
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' `
        -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`" -InstallPath `"$InstallPath`""
    $settings = New-ScheduledTaskSettingsSet -RestartCount 999 `
        -RestartInterval (New-TimeSpan -Minutes 1) `
        -ExecutionTimeLimit (New-TimeSpan -Seconds 0) `
        -MultipleInstances IgnoreNew `
        -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    try {
        Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $info.Triggers `
            -Settings $settings -Principal $info.Principal -Force `
            -Description 'FRC 7526 Discord 機器人（公告推播 + 會議錄音）' | Out-Null
        Write-Host "已註冊排程工作 $taskName：開機/登入自動啟動，掛掉每分鐘自動重啟。"
        return $true
    } catch {
        Write-Host "排程工作 $taskName 註冊失敗：$($_.Exception.Message)（watchdog 仍會嘗試拉起 bot）" -ForegroundColor Yellow
        return $false
    }
}

function Stop-BotProcesses {
    try { Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue } catch {}
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -match 'discord-bot[\\/]index\.js' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

function Invoke-Start {
    if (-not (Test-BotConfigured)) {
        Write-Host 'Discord 機器人尚未設定，先執行 .\scripts\discord-bot.ps1 -Action Setup。' -ForegroundColor Yellow
        return $false
    }
    try {
        Start-ScheduledTask -TaskName $taskName -ErrorAction Stop
        Write-Host 'Discord 機器人已啟動（排程工作）。在 Discord 打 /meeting status 確認在線。'
        return $true
    } catch {
        $runner = Join-Path $InstallPath 'scripts\run-discord-bot.ps1'
        if (Test-Path $runner) {
            Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`" -InstallPath `"$InstallPath`"" -WindowStyle Hidden
            Write-Host 'Discord 機器人已直接啟動（排程不存在）。在 Discord 打 /meeting status 確認在線。'
            return $true
        }
        Write-Host "Discord 機器人啟動失敗：$($_.Exception.Message)" -ForegroundColor Yellow
        return $false
    }
}

switch ($Action) {
    'Setup' {
        $ok = Invoke-Setup
        if ($ok) { [void](Invoke-Register); [void](Invoke-Start) }
    }
    'Register' { [void](Invoke-Register) }
    'Start' { [void](Invoke-Start) }
    'Stop' { Stop-BotProcesses; Write-Host 'Discord 機器人已停止（watchdog 暫停旗標存在時不會自動拉起；手動停止整台伺服器請用 stop.ps1）。' }
    'Restart' { Stop-BotProcesses; Start-Sleep -Seconds 2; [void](Invoke-Start) }
    'Status' {
        $statusPath = Join-Path $botDir 'bot-status.json'
        Write-Host "安裝：$(if (Test-Path (Join-Path $botDir 'index.js')) { '已安裝' } else { '未安裝' })；設定：$(if (Test-BotConfigured) { '已設定' } else { '未設定（跑 -Action Setup）' })"
        if (Test-Path $statusPath) {
            try {
                $s = Get-Content $statusPath -Raw | ConvertFrom-Json
                $age = [int]((Get-Date) - [DateTime]::Parse($s.updatedAt)).TotalSeconds
                Write-Host "在線：$($s.online)；帳號：$($s.userTag)；錄音中：$($s.recording)；最近回報：$($s.updatedAt)（$age 秒前）"
            } catch { Write-Host '狀態檔讀取失敗。' }
        } else { Write-Host '尚無狀態回報（bot 未啟動過）。' }
        try {
            $t = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
            Write-Host "排程工作 $taskName：$($t.State)"
        } catch { Write-Host "排程工作 $taskName：未註冊（跑 -Action Register）" }
    }
}
