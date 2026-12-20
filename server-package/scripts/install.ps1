# FRC 7526 校內伺服器安裝精靈（Windows PowerShell 5.1+）
# 用法：在解壓後的資料夾，右鍵 install.ps1 → 以 PowerShell 執行（免管理員即可；預設裝到 %USERPROFILE%\FRC7526Server）
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Write-Step($msg) { Write-Host "`n=== $msg ===" -ForegroundColor Cyan }
function Ask($prompt, $default) {
    if ($default) { $v = Read-Host "$prompt（直接按 Enter 使用：$default）" }
    else { $v = Read-Host $prompt }
    if ([string]::IsNullOrWhiteSpace($v)) { return $default }
    return $v.Trim()
}
function Ask-YesNo($prompt, $defaultYes) {
    $hint = if ($defaultYes) { 'Y/n' } else { 'y/N' }
    $v = Read-Host "$prompt [$hint]"
    if ([string]::IsNullOrWhiteSpace($v)) { return $defaultYes }
    return $v -match '^[Yy]'
}

# 收緊 config.json 的 ACL：config 內含 secret、SMTP/寄信 API 金鑰、tunnel token 與
# Discord webhook，不能讓同機其他帳號讀到。作法：停用繼承、只授目前使用者讀寫
# （排程改 SYSTEM 啟動時再加 SYSTEM 讀寫），並移除 Everyone / Authenticated Users /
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

try {
    Write-Host 'FRC 7526 校內伺服器安裝精靈' -ForegroundColor Green
    Write-Host '全程只需要回答幾個問題；不確定的項目可以直接按 Enter 跳過，之後可改 config.json。'
    Write-Host '免管理員安裝：預設裝到使用者目錄、排程以目前使用者登入時啟動；不需要開任何防火牆入站 port。'
    Write-Host '省心自動化：自動產生密鑰、自動偵測最大磁碟建議儲存路徑、自動註冊開機啟動 + watchdog（每 5 分鐘健康檢查、掛了重啟）+ 每週自動備份、影片自動轉 720p 串流版。'
    $quickInstall = Ask-YesNo '快速安裝（只問必要項：網域/Gmail/Tailscale 先跳過，之後可改 config.json）嗎？' $true

    # ---- 1. 管理員權限 ----
    Write-Step '步驟 1/9：檢查權限'
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    $isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if ($isAdmin) {
        Write-Host '目前是系統管理員身分。預設仍以目前使用者登入時啟動（AtLogOn）；最後一步可選擇改 SYSTEM/開機啟動。'
    } else {
        Write-Host '目前不是系統管理員身分，沒關係：本安裝免管理員，排程工作以目前使用者登入時啟動（AtLogOn）。'
    }
    Write-Host '不需要開防火牆入站：伺服器只監聽本機 127.0.0.1，對外全部是主動連出（outbound）。'

    # 來源資料夾：腳本在 scripts\ 底下時，套件根目錄是上一層
    $scriptDir = Split-Path -Parent $PSCommandPath
    $sourceRoot = if ((Split-Path -Leaf $scriptDir) -eq 'scripts') { Split-Path -Parent $scriptDir } else { $scriptDir }

    # ---- 2. 安裝路徑與預檢 ----
    Write-Step '步驟 2/9：安裝路徑與校園網路預檢'
    $profileDir = if ($env:USERPROFILE) { $env:USERPROFILE } else { $HOME }
    $installPath = Ask '安裝到哪個資料夾？（使用者目錄下免管理員）' (Join-Path $profileDir 'FRC7526Server')
    New-Item -ItemType Directory -Force -Path $installPath | Out-Null
    Write-Host "安裝路徑：$installPath"
    Write-Host '安裝前先跑一次校園受限網路預檢（DNS/HTTPS/tunnel/SMTP/時間/磁碟/排程/防毒/Tailscale 選配）...'
    $precheckPath = $null
    foreach ($candidate in @((Join-Path $sourceRoot 'scripts\precheck.ps1'), (Join-Path $scriptDir 'precheck.ps1'), (Join-Path $sourceRoot 'precheck.ps1'))) {
        if (Test-Path $candidate) { $precheckPath = $candidate; break }
    }
    if ($precheckPath) {
        & powershell -NoProfile -ExecutionPolicy Bypass -File $precheckPath `
            -InstallPath $installPath -ReportPath (Join-Path $installPath 'precheck-report.txt')
        if ($LASTEXITCODE -ne 0) {
            Write-Host '預檢有失敗項目：多數可以降級模式運作（佇列模式/寄信 API/http2），請看上方每項的降級說明。' -ForegroundColor Yellow
        }
        Write-Host "預檢報告：$(Join-Path $installPath 'precheck-report.txt')（可貼給資訊組申請放行）"
        if (-not (Ask-YesNo '要繼續安裝嗎？' $true)) {
            Write-Host '已取消安裝。處理完預檢失敗項目後，重新執行 install.ps1 即可。'
            exit 0
        }
    } else {
        Write-Host '找不到 precheck.ps1，略過預檢（建議先手動跑 scripts\precheck.cmd 確認校園網路）。' -ForegroundColor Yellow
    }

    # ---- 3. 自有網域（可跳過）----
    Write-Step '步驟 3/9：自有網域（沒有可直接按 Enter 跳過）'
    $domain = ''; $tunnelMode = 'quick'; $tunnelToken = ''; $publicUrl = ''
    if ($quickInstall) {
        Write-Host '快速安裝：跳過網域，使用免費 quick tunnel（之後買網域再改 config.json，見 docs\自訂網域切換清單.md）。'
    } else {
    Write-Host '若已購買網域（例如 frc7526.com），伺服器可用固定網址 https://server.<你的網域>（named tunnel）。'
    Write-Host '若還沒有網域，會使用免費 quick tunnel（網址每次重啟會變，網站會自動登記新網址，不影響使用）。'
    $domain = Ask '你的網域（例如 frc7526.com，沒有就留空）' ''
    $domain = $domain -replace '^https?://', '' -replace '/.*$', ''
    $tunnelMode = 'quick'; $tunnelToken = ''; $publicUrl = ''
    if ($domain) {
        Write-Host "`n偵測到網域 $domain，將使用 named tunnel（固定網址）。" -ForegroundColor Green
        Write-Host '請先在 Cloudflare Zero Trust 後台建立 tunnel 並取得 token，步驟見 docs\自訂網域切換清單.md。'
        Write-Host '（還沒建立也沒關係：token 留空會先用 quick tunnel，之後改 config.json 即可。）'
        $tunnelToken = Ask '貼上 named tunnel token（沒有就留空）' ''
        $publicUrl = Ask '伺服器固定網址' "https://server.$domain"
        if ($tunnelToken) { $tunnelMode = 'named' }
        else { Write-Host '未填 token：先以 quick tunnel 啟動，publicUrl 已先存好，之後填 token 並把 mode 改 named 即可。' -ForegroundColor Yellow }
    }
    }

    # ---- 4. 密鑰 ----
    Write-Step '步驟 4/9：產生密鑰'
    $configPath = Join-Path $installPath 'config.json'
    $secret = $null
    if (Test-Path $configPath) {
        try {
            $old = Get-Content $configPath -Raw | ConvertFrom-Json
            if ($old.secret -and (Ask-YesNo '偵測到既有 config.json，要沿用舊密鑰嗎？（沿用就不用重貼 Cloudflare）' $true)) {
                $secret = $old.secret
            }
        } catch { Write-Host '既有 config.json 讀取失敗，將產生新密鑰。' -ForegroundColor Yellow }
    }
    if (-not $secret) {
        $bytes = New-Object byte[] 32
        $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        $rng.GetBytes($bytes); $rng.Dispose()
        $secret = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
        Write-Host '已自動產生隨機密鑰（安裝完成時會顯示為「一次性設定碼」，貼到 Cloudflare 後不要再外流）。'
    } else { Write-Host '沿用既有密鑰。' }

    # ---- 5. Gmail 寄信（可跳過）----
    Write-Step '步驟 5/9：寄信設定（可跳過）'
    Write-Host '網站寄驗證信需要 Gmail 帳號 +「應用程式密碼」（不是登入密碼，申請步驟見 README）。'
    Write-Host '直接按 Enter 跳過的話，寄信功能會關閉（capabilities.mail=false），其他功能不受影響。'
    Write-Host '若預檢顯示 SMTP 587 被學校擋下，可先跳過，之後在 config.json 設定 mailApi（Brevo/Resend，走 HTTPS 443）當寄信備援。'
    $smtpUser = ''
    if ($quickInstall) {
        Write-Host '快速安裝：跳過 Gmail（寄信先關閉，之後改 config.json 的 smtp 或 mailApi 即可開啟）。'
    } else {
        $smtpUser = Ask 'Gmail 帳號（例如 yourteam@gmail.com，跳過留空）' ''
    }
    $smtpPass = ''; $smtpFrom = ''
    if ($smtpUser) {
        $secure = Read-Host 'Gmail 應用程式密碼（16 碼，輸入不會顯示）' -AsSecureString
        $smtpPass = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
            [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
        $smtpPass = $smtpPass -replace '\s', ''
        $defaultFrom = if ($domain) { "noreply@$domain" } else { $smtpUser }
        $smtpFrom = Ask '寄件者地址（用自有網域需先完成 Gmail 代寄驗證或 SPF/DKIM，見 README）' $defaultFrom
    }

    $discordWebhookUrl = Ask 'Discord webhook URL（健康異常通知，跳過留空；建立方式見 README）' ''
    if ($discordWebhookUrl -and $discordWebhookUrl -notmatch '^https://(discord\.com|discordapp\.com)/api/webhooks/') {
        Write-Host 'Discord webhook URL 格式不正確，已清除（之後可改 config.json 的 discordWebhookUrl）。' -ForegroundColor Yellow
        $discordWebhookUrl = ''
    }
    $updateCheckUrl = ''
    # Discord 機器人（公告推播 + 會議錄音）：隨安裝包一起裝，開機/登入自動啟動。
    # 快速安裝也問一次（預設設定），可跳過之後再跑 scripts\discord-bot.ps1 -Action Setup。
    $setupBot = Ask-YesNo '要設定 Discord 機器人嗎？（公告推播 + 會議 AI 錄音；需 bot token 等四項，跳過可之後再設）' $true
    if (-not $quickInstall) {
        $updateCheckUrl = Ask '更新檢查來源 URL（回 JSON {version}，跳過留空=關閉）' ''
    }

    # ---- 6. 儲存路徑與配額 ----
    Write-Step '步驟 6/9：檔案儲存（自動偵測最大可用磁碟）'
    $suggestedStorage = Join-Path $installPath 'data'
    $suggestedQuotaGb = 10.0
    try {
        # 只看固定磁碟（DriveType=3），避免建議到隨身碟/外接碟
        $drives = @()
        try {
            $drives = Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' -ErrorAction Stop |
                Where-Object { $null -ne $_.FreeSpace } |
                ForEach-Object { [PSCustomObject]@{ Name = $_.DeviceID.TrimEnd(':'); Free = [int64]$_.FreeSpace } } |
                Sort-Object Free -Descending
        } catch {}
        if (-not $drives) {
            $drives = Get-PSDrive -PSProvider FileSystem -ErrorAction Stop |
                Where-Object { $null -ne $_.Free } |
                ForEach-Object { [PSCustomObject]@{ Name = $_.Name; Free = [int64]$_.Free } } |
                Sort-Object Free -Descending
        }
        foreach ($d in $drives) {
            Write-Host ("  磁碟 {0}:\ 剩餘 {1:N1} GB" -f $d.Name, ($d.Free / 1GB))
        }
        $bestDrive = $drives | Select-Object -First 1
        if ($bestDrive) {
            $systemDriveLetter = ($env:SystemDrive -replace ':', '')
            if ($bestDrive.Name -ne $systemDriveLetter) {
                $suggestedStorage = "$($bestDrive.Name):\FRC7526Data"
            }
            $suggestedQuotaGb = [Math]::Max(1.0, [Math]::Min(10.0, [Math]::Floor(($bestDrive.Free / 1GB) * 0.5)))
            Write-Host "建議儲存路徑：$suggestedStorage（最大可用磁碟 $($bestDrive.Name):），建議配額 $suggestedQuotaGb GB。"
        }
    } catch {
        Write-Host '磁碟偵測失敗，使用安裝資料夾下的 data。' -ForegroundColor Yellow
    }
    if ($quickInstall) {
        $storageDir = $suggestedStorage
        $quotaGb = $suggestedQuotaGb
        Write-Host '快速安裝：直接使用建議儲存路徑與配額。'
    } else {
        $storageDir = Ask '上傳檔案存放在哪個資料夾？' $suggestedStorage
        $quotaGbText = Ask '儲存配額（GB）' ([string]$suggestedQuotaGb)
        $quotaGb = $suggestedQuotaGb
        if (-not [double]::TryParse($quotaGbText, [ref]$quotaGb) -or $quotaGb -le 0) { $quotaGb = $suggestedQuotaGb }
    }
    $quotaBytes = [int64]($quotaGb * 1GB)
    New-Item -ItemType Directory -Force -Path $storageDir | Out-Null
    Write-Host "儲存路徑：$storageDir，配額：$quotaGb GB"

    # ---- 7. Tailscale 管理通道選配（預設關閉，不改預設架構） ----
    Write-Step '步驟 7/9：Tailscale 管理通道（選配，可直接按 Enter 跳過）'
    Write-Host '選配用途：遠端維護這台電腦（SSH 登入；狀態頁只綁本機，經 SSH 連接埠轉發 -L 8787:127.0.0.1:8787 查看），以及 Cloudflare Tunnel 連不上時的 Funnel 備援。'
    Write-Host '預設仍是 Cloudflare Tunnel；不裝 Tailscale 完全不影響判題/寄信/影片。'
    Write-Host '連線方式：Tailscale 只需對外連線（outbound）；UDP 被擋時會走 DERP relay（HTTPS 443），管理可用但較慢。'
    Write-Host '帳號歸屬提醒：請用隊伍帳號登入，不要綁個人帳號，畢業交接時才不會卡住（傳承）。'
    if (-not $quickInstall -and (Ask-YesNo '要設定 Tailscale 管理通道選配嗎？' $false)) {
        $tailscaleExe = $null
        $tsCmd = Get-Command tailscale -ErrorAction SilentlyContinue
        if ($tsCmd) { $tailscaleExe = $tsCmd.Source }
        elseif ($env:ProgramFiles -and (Test-Path (Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'))) {
            $tailscaleExe = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'
        }
        if (-not $tailscaleExe) {
            Write-Host '尚未安裝 Tailscale。請到 https://tailscale.com/download/windows 下載安裝（安裝程式可能需要管理員權限，請資訊組協助）。'
            if (Ask-YesNo '現在開啟 Tailscale 下載頁嗎？' $true) {
                Start-Process 'https://tailscale.com/download/windows'
            }
            [void](Read-Host '安裝完成後按 Enter 繼續（不想裝、或裝不起來，直接按 Enter 跳過選配）')
            $tsCmd = Get-Command tailscale -ErrorAction SilentlyContinue
            if ($tsCmd) { $tailscaleExe = $tsCmd.Source }
            elseif ($env:ProgramFiles -and (Test-Path (Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'))) {
                $tailscaleExe = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'
            }
        }
        if ($tailscaleExe) {
            Write-Host "已偵測到 Tailscale：$tailscaleExe"
            if (Ask-YesNo '現在執行 tailscale up 登入嗎？（會開瀏覽器，請用隊伍帳號）' $false) {
                try { Start-Process $tailscaleExe -ArgumentList 'up' -Wait } catch {
                    Write-Host "tailscale up 啟動失敗：$($_.Exception.Message)，可稍後手動執行。" -ForegroundColor Yellow
                }
            } else {
                Write-Host '稍後手動執行 tailscale up 登入即可（用隊伍帳號）。'
            }
            Write-Host 'Funnel 備援說明：把 tunnel 模式改成 funnel 後，程式會執行 tailscale funnel 對外提供檔案服務，'
            Write-Host '需先在 Tailscale 管理後台啟用 HTTPS 憑證與 Funnel 權限。Funnel 頻寬不適合多人同時看大影片，只定位備援/管理。'
            if (Ask-YesNo '要改用 Tailscale Funnel 當 tunnel 嗎？（預設否，維持 Cloudflare Tunnel）' $false) {
                if ($tunnelMode -eq 'named') {
                    Write-Host '注意：你已設定 named tunnel，改 Funnel 會覆蓋它（之後可改 config.json 切回）。' -ForegroundColor Yellow
                }
                $tunnelMode = 'funnel'
                Write-Host '已設定 tunnel.mode=funnel。請確認 Tailscale 後台已啟用 Funnel，否則檔案服務會走佇列模式。' -ForegroundColor Yellow
            }
        } else {
            Write-Host '未偵測到 Tailscale，跳過選配（預設架構不受影響，之後想用再依 README 設定）。' -ForegroundColor Yellow
        }
    }

    # ---- 8. 複製檔案 + 寫 config.json ----
    Write-Step '步驟 8/9：複製程式並寫入設定'
    if ([IO.Path]::GetFullPath($sourceRoot) -ne [IO.Path]::GetFullPath($installPath)) {
        foreach ($item in @('app', 'runtime', 'scripts', 'docs', 'discord-bot')) {
            $src = Join-Path $sourceRoot $item
            if (Test-Path $src) {
                Copy-Item $src (Join-Path $installPath $item) -Recurse -Force
                Write-Host "已複製 $item\"
            }
        }
        foreach ($file in @('README-安裝說明.md', 'config.example.json', 'install.ps1', 'start.cmd', 'stop.ps1', 'uninstall.ps1', 'backup.ps1', 'update.ps1', 'precheck.ps1', 'precheck.cmd', 'watchdog.ps1', 'discord-bot.ps1', 'run-discord-bot.ps1')) {
            $src = Join-Path $sourceRoot $file
            if (-not (Test-Path $src)) { $src = Join-Path $sourceRoot "scripts\$file" }
            if (Test-Path $src) { Copy-Item $src (Join-Path $installPath $file) -Force }
        }
    } else {
        Write-Host '來源與安裝路徑相同，略過複製。'
    }
    New-Item -ItemType Directory -Force -Path (Join-Path $installPath 'logs') | Out-Null

    $config = [ordered]@{
        secret     = $secret
        workerUrl  = 'https://frc-learning-api.frcteam7526.workers.dev'
        domain     = $domain
        allowedOrigins = @()
        driveDownloadBaseUrl = 'https://drive.google.com'
        port       = 8787
        storageDir = $storageDir
        quotaBytes = $quotaBytes
        smtp       = [ordered]@{
            host = 'smtp.gmail.com'; port = 587
            user = $smtpUser; pass = $smtpPass; from = $smtpFrom
            secureStartTls = $true
        }
        transcode  = [ordered]@{ enabled = $true; maxHeight = 720; ffmpegPath = '' }
        discordWebhookUrl = $discordWebhookUrl
        updateCheckUrl = $updateCheckUrl
        mailApi    = [ordered]@{
            provider = ''; apiKey = ''; from = ''; baseUrl = ''
        }
        tunnel     = [ordered]@{
            mode = $tunnelMode; protocol = 'auto'; token = $tunnelToken
            publicUrl = $publicUrl; cloudflaredPath = ''; tailscalePath = ''
        }
        javaHome   = ''
        rateLimitPerMinute = 1200
    }
    $json = $config | ConvertTo-Json -Depth 5
    [IO.File]::WriteAllText($configPath, $json, (New-Object Text.UTF8Encoding($false)))
    Write-Host "已寫入 $configPath（內含密鑰，請勿外流或上傳公開 repo）"
    # 立刻收緊 ACL（重裝覆寫既有 config 時也一樣）。此時還沒決定排程要用目前使用者
    # 還是 SYSTEM，先一併授 SYSTEM，避免舊的 SYSTEM 排程在安裝中途重啟讀不到 config；
    # 步驟 9 決定啟動身分後會再套用一次最終版（選目前使用者時會移除 SYSTEM）。
    $configAclOk = Protect-ConfigFileAcl -Path $configPath -IncludeSystem

    # ---- 9. 排程工作 + 立即啟動 ----
    Write-Step '步驟 9/9：註冊自動啟動並立即啟動'
    $nodeExe = Join-Path $installPath 'runtime\node\node.exe'
    if (-not (Test-Path $nodeExe)) {
        $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
        if ($nodeCmd) { $nodeExe = $nodeCmd.Source }
        else { throw '找不到 Node：runtime\node\node.exe 不存在，系統也沒有 node。請確認解壓完整，或先安裝 Node 22。' }
    }
    $action = New-ScheduledTaskAction -Execute $nodeExe `
        -Argument 'app\server.mjs' -WorkingDirectory $installPath
    $settings = New-ScheduledTaskSettingsSet -RestartCount 999 `
        -RestartInterval (New-TimeSpan -Minutes 1) `
        -ExecutionTimeLimit (New-TimeSpan -Seconds 0) `
        -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    $useSystemTask = $false
    if ($isAdmin) {
        $useSystemTask = Ask-YesNo '要用 SYSTEM 帳號開機啟動嗎？（預設否：目前使用者登入後啟動 AtLogOn，免管理員、維護較單純）' $false
    }
    if ($useSystemTask) {
        $triggers = @(
            (New-ScheduledTaskTrigger -AtStartup),
            (New-ScheduledTaskTrigger -AtLogOn)
        )
        $principalTask = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
        $taskModeText = 'SYSTEM（開機自動啟動，不需登入）'
    } else {
        $triggers = @((New-ScheduledTaskTrigger -AtLogOn -User $identity.Name))
        $principalTask = New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive
        $taskModeText = "目前使用者 $($identity.Name) 登入後啟動（AtLogOn，免管理員）"
    }
    Write-Host '不用開防火牆入站：伺服器只監聽 127.0.0.1，對外靠 tunnel/HTTPS 主動連出。'
    # 依最終啟動身分套用 config.json ACL 最終版：SYSTEM 啟動才保留 SYSTEM 權限，
    # 目前使用者啟動則移除 SYSTEM，只剩目前使用者可讀寫。失敗只警告、不中斷安裝。
    if ($useSystemTask) {
        $configAclOk = Protect-ConfigFileAcl -Path $configPath -IncludeSystem
    } else {
        $configAclOk = Protect-ConfigFileAcl -Path $configPath
    }
    $taskRegistered = $false
    $manualShortcut = $null
    try {
        Register-ScheduledTask -TaskName 'FRC7526Server' -Action $action -Trigger $triggers `
            -Settings $settings -Principal $principalTask -Force `
            -Description 'FRC 7526 校內伺服器（判題/模擬/檔案/寄信）' | Out-Null
        $taskRegistered = $true
        Write-Host "已註冊排程工作 FRC7526Server：$taskModeText，失敗每分鐘重啟。"
    } catch {
        Write-Host "排程工作註冊失敗（可能被群組原則擋下）：$($_.Exception.Message)" -ForegroundColor Yellow
        Write-Host '降級：建立桌面手動啟動捷徑，之後每次登入 Windows 後點一下捷徑啟動伺服器。'
        $desktopDir = [Environment]::GetFolderPath('Desktop')
        try {
            $manualShortcut = Join-Path $desktopDir 'FRC7526Server-手動啟動.lnk'
            $shell = New-Object -ComObject WScript.Shell
            $shortcut = $shell.CreateShortcut($manualShortcut)
            $shortcut.TargetPath = Join-Path $installPath 'start.cmd'
            $shortcut.WorkingDirectory = $installPath
            $shortcut.Description = 'FRC 7526 校內伺服器手動啟動（登入後點此啟動）'
            $shortcut.Save()
        } catch {
            $manualShortcut = Join-Path $desktopDir 'FRC7526Server-手動啟動.cmd'
            $launcher = "@echo off`r`ncd /d `"$installPath`"`r`ncall start.cmd`r`n"
            [IO.File]::WriteAllText($manualShortcut, $launcher, (New-Object Text.UTF8Encoding($false)))
        }
        Write-Host "手動啟動捷徑：$manualShortcut" -ForegroundColor Yellow
    }

    # watchdog（每 5 分鐘健康檢查，掛了重啟）+ 每週自動備份（週日 03:00，保留 8 份）
    $auxSettings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Hours 1) `
        -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    $watchdogRegistered = $false
    $backupRegistered = $false
    try {
        $watchdogAction = New-ScheduledTaskAction -Execute 'powershell.exe' `
            -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$installPath\scripts\watchdog.ps1`" -InstallPath `"$installPath`""
        $watchdogTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) `
            -RepetitionInterval (New-TimeSpan -Minutes 5) `
            -RepetitionDuration (New-TimeSpan -Days 3650)
        Register-ScheduledTask -TaskName 'FRC7526Watchdog' -Action $watchdogAction `
            -Trigger $watchdogTrigger -Settings $auxSettings -Principal $principalTask -Force `
            -Description 'FRC 7526 watchdog：每 5 分鐘健康檢查，掛了自動重啟' | Out-Null
        $watchdogRegistered = $true
        Write-Host '已註冊 watchdog 排程 FRC7526Watchdog（每 5 分鐘檢查 /health，掛了重啟）。'
    } catch {
        Write-Host "watchdog 排程註冊失敗：$($_.Exception.Message)（伺服器本身仍可運作，少了自動重啟）" -ForegroundColor Yellow
    }
    try {
        $backupAction = New-ScheduledTaskAction -Execute 'powershell.exe' `
            -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$installPath\scripts\backup.ps1`" -InstallPath `"$installPath`" -Destination `"$installPath\backups`""
        $backupTrigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At '03:00'
        Register-ScheduledTask -TaskName 'FRC7526Backup' -Action $backupAction `
            -Trigger $backupTrigger -Settings $auxSettings -Principal $principalTask -Force `
            -Description 'FRC 7526 每週自動備份（config + 檔案清單，保留 8 份）' | Out-Null
        $backupRegistered = $true
        Write-Host "已註冊每週自動備份 FRC7526Backup（週日 03:00，備份到 $installPath\backups，保留 8 份；內含密鑰請妥善保管）。"
    } catch {
        Write-Host "自動備份排程註冊失敗：$($_.Exception.Message)（可手動跑 backup.ps1）" -ForegroundColor Yellow
    }
    try { Remove-Item (Join-Path $installPath 'watchdog-paused.flag') -Force -ErrorAction SilentlyContinue } catch {}

    # 若舊程序還在跑先停掉，避免 port 衝突
    try { Stop-ScheduledTask -TaskName 'FRC7526Server' -ErrorAction SilentlyContinue } catch {}
    Start-Sleep -Seconds 1
    if ($taskRegistered) {
        Start-ScheduledTask -TaskName 'FRC7526Server'
    } else {
        Write-Host '排程未註冊：先以隱藏視窗直接啟動伺服器做健康檢查；重開機後請點桌面捷徑啟動。'
        Start-Process $nodeExe -ArgumentList 'app\server.mjs' -WorkingDirectory $installPath -WindowStyle Hidden
    }

    Write-Host '等待伺服器啟動（最多 30 秒）...'
    $healthy = $false
    foreach ($i in 1..30) {
        Start-Sleep -Seconds 1
        try {
            $h = Invoke-RestMethod 'http://127.0.0.1:8787/health' -TimeoutSec 2
            if ($h.ok) { $healthy = $true; break }
        } catch {}
    }
    if ($healthy) { Write-Host '伺服器已啟動，健康檢查通過。' -ForegroundColor Green }
    else { Write-Host '伺服器尚未回應，請查看 logs 資料夾的最新 log，或稍等後開狀態頁確認。' -ForegroundColor Yellow }

    Write-Host "`n============================================================" -ForegroundColor Green
    Write-Host '安裝完成！還差最後一步：把一次性設定碼貼到 Cloudflare' -ForegroundColor Green
    Write-Host '------------------------------------------------------------'
    Write-Host '一次性設定碼（安裝時顯示這一次，貼完不要再外流；它就是 SCHOOL_SERVER_SECRET）：'
    Write-Host $secret -ForegroundColor Yellow
    try { Set-Clipboard -Value $secret; Write-Host '（已複製到剪貼簿，可直接貼上）' } catch {}
    Write-Host '------------------------------------------------------------'
    Write-Host '貼上步驟：Cloudflare 後台 → Workers & Pages → frc-learning-api →'
    Write-Host 'Settings → Variables and Secrets → 新增 Secret：'
    Write-Host '  名稱 SCHOOL_SERVER_SECRET，值貼上上面那串，儲存後重新部署 Worker。'
    Write-Host '貼完後狀態頁 heartbeat 顯示成功，就全部完成了，之後不用再管它。'
    if ($domain) {
        Write-Host "`n自有網域 $domain：固定網址 $publicUrl（named tunnel）。"
        Write-Host 'DNS / Pages / Worker / SPF·DKIM 等完整切換步驟見 docs\自訂網域切換清單.md。'
    }
    Write-Host "`n自動啟動：$(if ($taskRegistered) { $taskModeText } else { '排程註冊失敗，請用桌面捷徑手動啟動：' + $manualShortcut })"
    Write-Host "Watchdog：$(if ($watchdogRegistered) { '已啟用（每 5 分鐘健康檢查，掛了自動重啟）' } else { '未註冊' })；每週自動備份：$(if ($backupRegistered) { '已啟用（週日 03:00）' } else { '未註冊' })"
    Write-Host "影片轉檔：已啟用（上傳後背景產生 720p 串流版+縮圖）；Discord 異常通知：$(if ($discordWebhookUrl) { '已設定' } else { '未設定' })"
    Write-Host "儲存：$storageDir（配額 $quotaGb GB）"
    if ($configAclOk) {
        Write-Host "config.json 權限：已收緊（$(if ($useSystemTask) { '目前使用者與 SYSTEM' } else { '僅目前使用者' })可讀寫）。"
    } else {
        Write-Host 'config.json 權限：ACL 收緊未完成，請依 README「十四、資安」手動補做後再離開這台電腦。' -ForegroundColor Yellow
    }
    Write-Host "預檢報告：$(Join-Path $installPath 'precheck-report.txt')"
    if ($tunnelMode -eq 'funnel') {
        Write-Host 'Tunnel：Tailscale Funnel 備援模式（頻寬不適合多人看大影片；預設主力仍建議 Cloudflare Tunnel）。'
    }
    # Discord 機器人：引導填 .env（已填保留）、註冊自動啟動排程並立即啟動
    $botHelper = Join-Path $installPath 'scripts\discord-bot.ps1'
    if (Test-Path $botHelper) {
        if ($setupBot) {
            & powershell -NoProfile -ExecutionPolicy Bypass -File $botHelper -Action Setup -InstallPath $installPath $(if ($useSystemTask) { '-IncludeSystem' })
        } else {
            & powershell -NoProfile -ExecutionPolicy Bypass -File $botHelper -Action Register -InstallPath $installPath
            Write-Host 'Discord 機器人已安裝並註冊自動啟動，尚未設定：之後執行 .\scripts\discord-bot.ps1 -Action Setup 填 token 等四項即可。'
        }
    }
    Write-Host "`n狀態頁：http://127.0.0.1:8787/ （僅本機可看；遠端維護請用 Tailscale + SSH 轉發）"
    Write-Host '============================================================'
    if (Ask-YesNo '現在開啟狀態頁嗎？' $true) { Start-Process 'http://127.0.0.1:8787/' }
}
catch {
    Write-Host "`n安裝失敗：$($_.Exception.Message)" -ForegroundColor Red
    Write-Host '請對照 README-安裝說明.md 的「常見錯誤表」排查；已完成的步驟不會遺失，重跑 install.ps1 即可續裝。'
    exit 1
}
