# FRC 7526 校內伺服器「校園受限網路預檢」（免安裝、免管理員、雙擊 precheck.cmd 即可）
# 逐項檢查 DNS / HTTPS 443 / cloudflared tunnel 7844 / SMTP 587 / 系統時間 / 磁碟 /
# 安裝目錄可寫 / 排程工作權限 / 防毒跡象 / 代理跡象 / Tailscale（選配），
# 每項報告「通過 / 失敗 / 降級 / 未知 / 選配未啟用」與對應降級模式，
# 結果同時寫入 precheck-report.txt，可直接貼給學校資訊組看。
# 用法：powershell -ExecutionPolicy Bypass -File .\precheck.ps1 [-InstallPath <路徑>] [-WorkerUrl <網址>]
param(
    [string]$WorkerUrl = '',
    [string]$InstallPath = '',
    [string]$ReportPath = '',
    [int]$TimeoutSec = 8
)
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$scriptDir = Split-Path -Parent $PSCommandPath
$packageRoot = if ((Split-Path -Leaf $scriptDir) -eq 'scripts') { Split-Path -Parent $scriptDir } else { $scriptDir }
if (-not $InstallPath) {
    $profileDir = if ($env:USERPROFILE) { $env:USERPROFILE } else { $HOME }
    $InstallPath = Join-Path $profileDir 'FRC7526Server'
}
if (-not $WorkerUrl) {
    foreach ($candidate in @((Join-Path $InstallPath 'config.json'), (Join-Path $packageRoot 'config.json'), (Join-Path $scriptDir 'config.json'))) {
        if (Test-Path $candidate) {
            try {
                $cfgJson = Get-Content $candidate -Raw | ConvertFrom-Json
                if ($cfgJson.workerUrl) { $WorkerUrl = [string]$cfgJson.workerUrl; break }
            } catch {}
        }
    }
}
if (-not $WorkerUrl) { $WorkerUrl = 'https://frc-learning-api.justinsung1019-2.workers.dev' }
$WorkerUrl = $WorkerUrl.TrimEnd('/')
$workerHost = ([Uri]$WorkerUrl).Host

$script:lines = New-Object System.Collections.ArrayList
$script:counts = @{ PASS = 0; FAIL = 0; WARN = 0; UNKNOWN = 0; OPTIONAL = 0 }
function Add-Line([string]$text) { [void]$script:lines.Add($text) }
function Add-Result([string]$name, [string]$status, [string]$detail, [string]$degradation) {
    $labels = @{ PASS = '通過'; FAIL = '失敗'; WARN = '降級'; UNKNOWN = '未知'; OPTIONAL = '選配未啟用' }
    $colors = @{ PASS = 'Green'; FAIL = 'Red'; WARN = 'Yellow'; UNKNOWN = 'Gray'; OPTIONAL = 'Gray' }
    $script:counts[$status] = $script:counts[$status] + 1
    $line = "[$($labels[$status])] $name：$detail"
    Write-Host $line -ForegroundColor $colors[$status]
    Add-Line $line
    if ($degradation) {
        $dline = "       -> 降級/建議：$degradation"
        Write-Host $dline -ForegroundColor DarkYellow
        Add-Line $dline
    }
}

function Test-Tcp([string]$hostName, [int]$port, [int]$timeoutMs) {
    $client = New-Object Net.Sockets.TcpClient
    $sw = [Diagnostics.Stopwatch]::StartNew()
    try {
        $async = $client.BeginConnect($hostName, $port, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne($timeoutMs, $false)) {
            return @{ Ok = $false; Error = "逾時（${timeoutMs}ms 內無回應）"; Ms = $sw.ElapsedMilliseconds }
        }
        $client.EndConnect($async)
        return @{ Ok = $true; Error = ''; Ms = $sw.ElapsedMilliseconds }
    } catch {
        return @{ Ok = $false; Error = $_.Exception.Message; Ms = $sw.ElapsedMilliseconds }
    } finally {
        try { $client.Close() } catch {}
    }
}

function Test-DnsName([string]$hostName) {
    try {
        if (Get-Command Resolve-DnsName -ErrorAction SilentlyContinue) {
            $records = Resolve-DnsName -Name $hostName -Type A -ErrorAction Stop |
                Where-Object { $_.IPAddress } | Select-Object -First 3
            if ($records) {
                $ips = ($records | ForEach-Object { $_.IPAddress }) -join ', '
                return @{ Ok = $true; Detail = "解析到 $ips" }
            }
        }
        $addrs = [Net.Dns]::GetHostAddresses($hostName) | Select-Object -First 3
        if ($addrs) {
            $ips = ($addrs | ForEach-Object { $_.IPAddressToString }) -join ', '
            return @{ Ok = $true; Detail = "解析到 $ips" }
        }
        return @{ Ok = $false; Detail = '查無 A 記錄' }
    } catch {
        return @{ Ok = $false; Detail = $_.Exception.Message }
    }
}

function Invoke-NativeTimeout([string]$exe, [string]$arguments, [int]$timeoutMs) {
    $psi = New-Object Diagnostics.ProcessStartInfo
    $psi.FileName = $exe
    $psi.Arguments = $arguments
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.CreateNoWindow = $true
    $proc = New-Object Diagnostics.Process
    $proc.StartInfo = $psi
    try {
        [void]$proc.Start()
        $outTask = $proc.StandardOutput.ReadToEndAsync()
        $errTask = $proc.StandardError.ReadToEndAsync()
        if (-not $proc.WaitForExit($timeoutMs)) {
            try { $proc.Kill() } catch {}
            return @{ Ok = $false; TimedOut = $true; ExitCode = $null; Output = ''; Error = "逾時（${timeoutMs}ms）" }
        }
        $output = $outTask.Result
        $errText = $errTask.Result
        return @{ Ok = ($proc.ExitCode -eq 0); TimedOut = $false; ExitCode = $proc.ExitCode; Output = $output; Error = $errText }
    } catch {
        return @{ Ok = $false; TimedOut = $false; ExitCode = $null; Output = ''; Error = $_.Exception.Message }
    } finally {
        try { $proc.Dispose() } catch {}
    }
}

$header = @(
    'FRC 7526 校內伺服器 - 校園受限網路預檢報告',
    "時間：$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')（本機時間）",
    "電腦：$env:COMPUTERNAME / 使用者：$env:USERNAME",
    "Worker：$WorkerUrl",
    "預定安裝目錄：$InstallPath",
    '說明：本工具免安裝、免管理員，只做對外連線探測，不開任何入站 port，不改系統設定',
    '      （排程權限測試會建立一個暫時排程工作，測完立即刪除）。探測結果是當下網路的快照，',
    '      不能 100% 保證正式運作，取決於校方政策；有失敗項目請先看降級模式，再決定是否申請放行。',
    ''
)
foreach ($h in $header) { Write-Host $h; Add-Line $h }

# ---------- 1. DNS ----------
$dnsWorker = Test-DnsName $workerHost
if ($dnsWorker.Ok) { Add-Result "DNS 解析（Worker 網域 $workerHost）" 'PASS' $dnsWorker.Detail '' }
else { Add-Result "DNS 解析（Worker 網域 $workerHost）" 'FAIL' $dnsWorker.Detail 'Worker 連不上就無法領判題/寄信工作（佇列模式的前提是 Worker 通）。請資訊組確認 DNS 未封鎖 workers.dev，或改用自有網域的 Worker 網址。' }

$dnsSmtp = Test-DnsName 'smtp.gmail.com'
if ($dnsSmtp.Ok) { Add-Result 'DNS 解析（smtp.gmail.com）' 'PASS' $dnsSmtp.Detail '' }
else { Add-Result 'DNS 解析（smtp.gmail.com）' 'WARN' $dnsSmtp.Detail 'Gmail SMTP 寄信不可用；可改用 HTTPS 443 寄信 API（config mailApi，Brevo/Resend）。' }

$dnsTunnel = Test-DnsName 'trycloudflare.com'
if ($dnsTunnel.Ok) { Add-Result 'DNS 解析（trycloudflare.com）' 'PASS' "$($dnsTunnel.Detail)（注意：根網域解析成功不保證 quick tunnel 子網域一定可用）" '' }
else { Add-Result 'DNS 解析（trycloudflare.com）' 'WARN' $dnsTunnel.Detail 'quick tunnel 可能不可用；降級為佇列模式（判題/寄信正常、影片上傳停用），或改 named tunnel / Tailscale Funnel 備援。' }

# ---------- 2. 對外 HTTPS 443（Worker /api/health）+ 取得 Date header ----------
$workerDate = $null
$healthUrl = "$WorkerUrl/api/health"
try {
    $resp = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec $TimeoutSec -Method Get
    $dateHeader = $resp.Headers['Date']
    if ($dateHeader -is [array]) { $dateHeader = $dateHeader[0] }
    if ($dateHeader) { $workerDate = [string]$dateHeader }
    if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 300) {
        Add-Result '對外 HTTPS 443（Worker /api/health）' 'PASS' "HTTP $($resp.StatusCode)" ''
    } else {
        Add-Result '對外 HTTPS 443（Worker /api/health）' 'WARN' "443/TLS 連通但回 HTTP $($resp.StatusCode)" '網路層是通的，可能是 Worker 版本或路徑問題；請確認 Worker 已部署最新版。'
    }
} catch {
    $httpResp = $null
    try { $httpResp = $_.Exception.Response } catch {}
    if ($httpResp) {
        $code = [int]$httpResp.StatusCode
        try {
            $dateHeader = $httpResp.Headers['Date']
            if ($dateHeader) { $workerDate = [string]$dateHeader }
        } catch {}
        Add-Result '對外 HTTPS 443（Worker /api/health）' 'WARN' "443/TLS 連通但回 HTTP $code" '網路層是通的，可能是 Worker 版本或路徑問題；請確認 Worker 已部署最新版。'
    } else {
        Add-Result '對外 HTTPS 443（Worker /api/health）' 'FAIL' $_.Exception.Message '這是最關鍵的一項：Worker 443 不通，判題/寄信派工也無法運作（佇列模式救不了）。常見原因：代理/SSL 檢查、封鎖 workers.dev。請資訊組放行對外 TCP 443 到 Worker 網域並排除 SSL 檢查，或改用自有網域。'
    }
}

# ---------- 3. cloudflared tunnel 連通（TCP/UDP 7844 + http2 備援） ----------
# cloudflared 連 Cloudflare edge：region1/region2.v2.argotunnel.com，QUIC 走 UDP 7844、http2 走 TCP 7844。
$tunnelTcpOk = $false
$tunnelTcpDetail = @()
foreach ($edge in @('region1.v2.argotunnel.com', 'region2.v2.argotunnel.com')) {
    $r = Test-Tcp $edge 7844 ($TimeoutSec * 1000)
    if ($r.Ok) { $tunnelTcpOk = $true; $tunnelTcpDetail += "$edge`:7844 通（$($r.Ms)ms）" }
    else { $tunnelTcpDetail += "$edge`:7844 不通（$($r.Error)）" }
}
if ($tunnelTcpOk) {
    Add-Result 'cloudflared tunnel TCP 7844' 'PASS' ($tunnelTcpDetail -join '；') 'TCP 通代表 http2 備援可用：QUIC（UDP）被擋時程式會自動改 --protocol http2。'
} else {
    Add-Result 'cloudflared tunnel TCP 7844' 'WARN' ($tunnelTcpDetail -join '；') 'tunnel 可能連不上，降級為佇列模式：判題/寄信照常、影片上傳停用。請資訊組放行對外 TCP/UDP 7844 到 region1/region2.v2.argotunnel.com。'
}

# UDP 探測（誠實標示限制）：送一個非 QUIC 探測封包，伺服器本來就不會回應，
# 所以「沒回應」無法證明 UDP 通或被擋；只有收到 ICMP 不可達（SocketException）才算被擋跡象。
$udpStatus = 'UNKNOWN'
$udpDetail = ''
$udp = $null
try {
    $udp = New-Object Net.Sockets.UdpClient
    $udp.Connect('region1.v2.argotunnel.com', 7844)
    $udp.Client.ReceiveTimeout = 2000
    $payload = [byte[]](1..16)
    [void]$udp.Send($payload, $payload.Length)
    $remote = New-Object Net.IPEndPoint([Net.IPAddress]::Any, 0)
    try {
        [void]$udp.Receive([ref]$remote)
        $udpStatus = 'PASS'
        $udpDetail = '收到 UDP 回應封包（探測方法：送出非 QUIC 探測封包並等待回應）'
    } catch [Net.Sockets.SocketException] {
        if ($_.Exception.SocketErrorCode -eq [Net.Sockets.SocketError]::ConnectionReset -or
            $_.Exception.SocketErrorCode -eq [Net.Sockets.SocketError]::HostUnreachable -or
            $_.Exception.SocketErrorCode -eq [Net.Sockets.SocketError]::NetworkUnreachable) {
            $udpStatus = 'WARN'
            $udpDetail = "收到 ICMP 不可達跡象（$($_.Exception.SocketErrorCode)），UDP 7844 可能被擋（探測方法：送出非 QUIC 探測封包）"
        } else {
            $udpStatus = 'UNKNOWN'
            $udpDetail = "UDP 探測無結論（$($_.Exception.SocketErrorCode)；探測封包非 QUIC handshake，沒回應不代表被擋）"
        }
    }
} catch {
    $udpStatus = 'UNKNOWN'
    $udpDetail = "UDP 探測無法進行：$($_.Exception.Message)"
} finally {
    if ($udp) { try { $udp.Close() } catch {} }
}
Add-Result 'cloudflared tunnel UDP 7844（QUIC）' $udpStatus $udpDetail 'QUIC 被擋不致命：config tunnel.protocol=auto 時，連續失敗會自動改 --protocol http2（TCP）。UDP 是否真通以 cloudflared 啟動 log 為準。'

$edge443 = Test-Tcp 'region1.v2.argotunnel.com' 443 ($TimeoutSec * 1000)
if ($tunnelTcpOk) {
    Add-Result 'tunnel http2 備援' 'PASS' 'TCP 7844 通，http2 備援可用' ''
} elseif ($edge443.Ok) {
    Add-Result 'tunnel http2 備援' 'WARN' 'edge 443 通、但 TCP 7844 不通' '誠實說明：http2 主要走 TCP 7844，不能保證只靠 443 就能承載 tunnel。請申請放行 TCP 7844；未放行前走佇列模式（判題/寄信正常、影片上傳停用），或評估 Tailscale Funnel 備援。'
} else {
    Add-Result 'tunnel http2 備援' 'WARN' "edge 443 也不通（$($edge443.Error)）" 'tunnel 無法連通，走佇列模式（判題/寄信正常、影片上傳停用）；請資訊組放行對外 443 與 TCP/UDP 7844。'
}

# ---------- 4. Gmail SMTP 587 ----------
$smtpTcp = Test-Tcp 'smtp.gmail.com' 587 ($TimeoutSec * 1000)
if ($smtpTcp.Ok) {
    Add-Result 'Gmail SMTP TCP 587' 'PASS' "smtp.gmail.com:587 通（$($smtpTcp.Ms)ms）" ''
} else {
    Add-Result 'Gmail SMTP TCP 587' 'WARN' "smtp.gmail.com:587 不通（$($smtpTcp.Error)）" '學校常擋 587。降級：改用 HTTPS 443 寄信 API（config mailApi 填 Brevo/Resend 的 apiKey+from），SMTP 失敗會自動改走 API；或請資訊組放行 smtp.gmail.com:587。'
}

# ---------- 5. 系統時間偏差（比對 Worker Date header） ----------
if ($workerDate) {
    try {
        $serverTime = [DateTimeOffset]::Parse($workerDate, [Globalization.CultureInfo]::InvariantCulture)
        $diffMinutes = [Math]::Abs(([DateTimeOffset]::UtcNow - $serverTime).TotalMinutes)
        $diffText = '{0:N1}' -f $diffMinutes
        if ($diffMinutes -gt 5) {
            Add-Result '系統時間偏差' 'FAIL' "與 Worker 時間差約 $diffText 分鐘（>5 分鐘）" '時間差太大會讓 HMAC 簽章驗證失敗，heartbeat/poll 會被拒。請開啟 Windows「自動設定時間」，或請資訊組放行 NTP（UDP 123）/協助校時後再安裝。'
        } elseif ($diffMinutes -gt 2) {
            Add-Result '系統時間偏差' 'WARN' "與 Worker 時間差約 $diffText 分鐘" '接近 5 分鐘門檻，建議先校時（Windows 設定 > 時間與語言 > 立即同步）。'
        } else {
            Add-Result '系統時間偏差' 'PASS' "與 Worker 時間差約 $diffText 分鐘（含網路延遲，屬正常範圍）" ''
        }
    } catch {
        Add-Result '系統時間偏差' 'UNKNOWN' "Worker Date header 無法解析：$workerDate" '請手動確認本機時間正確；差超過 5 分鐘 HMAC 會失敗。'
    }
} else {
    Add-Result '系統時間偏差' 'UNKNOWN' '拿不到 Worker 回應的 Date header（HTTPS 檢查未成功）' '請手動確認本機時間正確；差超過 5 分鐘 HMAC 簽章會失敗。'
}

# ---------- 6. 磁碟剩餘空間 ----------
try {
    $fullInstall = [IO.Path]::GetFullPath($InstallPath)
    $driveRoot = [IO.Path]::GetPathRoot($fullInstall)
    $drive = New-Object IO.DriveInfo($driveRoot)
    $freeGb = $drive.AvailableFreeSpace / 1GB
    $freeText = '{0:N1}' -f $freeGb
    if ($freeGb -lt 2) {
        Add-Result '磁碟剩餘空間' 'FAIL' "$driveRoot 只剩 $freeText GB" '程式與 runtime 約需 1GB，請清出空間或改裝到其他磁碟。'
    } elseif ($freeGb -lt 12) {
        Add-Result '磁碟剩餘空間' 'WARN' "$driveRoot 剩 $freeText GB" '裝得下程式，但檔案配額預設 10GB 會放不滿；安裝時把配額調小，或清出空間。'
    } else {
        Add-Result '磁碟剩餘空間' 'PASS' "$driveRoot 剩 $freeText GB" ''
    }
} catch {
    Add-Result '磁碟剩餘空間' 'UNKNOWN' $_.Exception.Message '請手動確認安裝磁碟至少有 2GB（建議 12GB 以上含檔案配額）。'
}

# ---------- 7. 安裝目錄可寫 ----------
try {
    $testDir = $InstallPath
    while ($testDir -and -not (Test-Path $testDir)) { $testDir = Split-Path -Parent $testDir }
    if (-not $testDir) { throw '找不到存在的上層目錄' }
    $tmpFile = Join-Path $testDir ('.frc-precheck-' + [Guid]::NewGuid().ToString('N') + '.tmp')
    [IO.File]::WriteAllText($tmpFile, 'precheck')
    Remove-Item $tmpFile -Force
    if ($testDir -eq $InstallPath) {
        Add-Result '安裝目錄可寫' 'PASS' "$InstallPath 可寫入（免管理員）" ''
    } else {
        Add-Result '安裝目錄可寫' 'PASS' "安裝目錄尚不存在，將在安裝時建立；上層目錄 $testDir 可寫入（免管理員）" ''
    }
} catch {
    Add-Result '安裝目錄可寫' 'FAIL' $_.Exception.Message '請改用使用者目錄下的路徑（預設 %USERPROFILE%\FRC7526Server），或請資訊組協助權限；不要裝在 Program Files。'
}

# ---------- 8. 排程工作註冊權限（免管理員路徑） ----------
if (-not (Get-Command Register-ScheduledTask -ErrorAction SilentlyContinue)) {
    Add-Result '排程工作註冊權限' 'UNKNOWN' '此系統找不到 Register-ScheduledTask 指令' '可能無法自動啟動；安裝程式會改建桌面手動啟動捷徑，登入後點捷徑啟動。'
} else {
    $testTaskName = 'FRC7526Precheck-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)
    try {
        $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
        $action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c exit'
        $trigger = New-ScheduledTaskTrigger -AtLogOn -User $identity.Name
        $principalTask = New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive
        Register-ScheduledTask -TaskName $testTaskName -Action $action -Trigger $trigger `
            -Principal $principalTask -Description 'FRC 7526 預檢暫時工作（測完即刪）' | Out-Null
        Add-Result '排程工作註冊權限' 'PASS' '目前使用者可註冊 AtLogOn 排程工作（免管理員，暫時工作已刪除）' ''
    } catch {
        Add-Result '排程工作註冊權限' 'WARN' $_.Exception.Message '可能被群組原則擋下。降級：安裝程式會建立桌面手動啟動捷徑（start.cmd），每次登入後點一下啟動；或請資訊組協助註冊排程。'
    } finally {
        try { Unregister-ScheduledTask -TaskName $testTaskName -Confirm:$false -ErrorAction SilentlyContinue } catch {}
    }
}

# ---------- 9. 防毒跡象（Windows Defender） ----------
try {
    if (-not (Get-Command Get-MpComputerStatus -ErrorAction SilentlyContinue)) { throw '找不到 Get-MpComputerStatus' }
    $mp = Get-MpComputerStatus -ErrorAction Stop
    $mpDetail = "AntivirusEnabled=$($mp.AntivirusEnabled)，RealTimeProtectionEnabled=$($mp.RealTimeProtectionEnabled)，AMRunningMode=$($mp.AMRunningMode)"
    if ($mp.RealTimeProtectionEnabled) {
        Add-Result '防毒跡象（Windows Defender）' 'WARN' $mpDetail '即時保護開啟是好事，但可能攔截未簽章的 node.exe/cloudflared.exe 或隔離檔案。若安裝/啟動被攔，請資訊組把安裝資料夾加入排除清單；AppLocker 擋未簽章程式時需資訊組放行（見 README）。'
    } else {
        Add-Result '防毒跡象（Windows Defender）' 'PASS' $mpDetail ''
    }
} catch {
    Add-Result '防毒跡象（Windows Defender）' 'UNKNOWN' "查不到 Defender 狀態（可能使用第三方防毒、權限不足或群組原則限制）：$($_.Exception.Message)" '無法確認防毒是否會攔截；若安裝被攔，請資訊組把安裝資料夾加入防毒排除清單。'
}

# ---------- 10. 代理跡象 ----------
$proxyVars = @('HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy') |
    Where-Object { [Environment]::GetEnvironmentVariable($_) }
$winHttpProxy = ''
try {
    $netsh = Invoke-NativeTimeout 'netsh.exe' 'winhttp show proxy' 5000
    if ($netsh.Output -match 'Proxy Server\(s\)\s*:\s*(.+)') { $winHttpProxy = $Matches[1].Trim() }
    elseif ($netsh.Output -notmatch 'Direct access|直接存取' -and $netsh.Output -match ':\s*(\S+:\d+)') { $winHttpProxy = $Matches[1].Trim() }
} catch {}
if ($proxyVars -or $winHttpProxy) {
    $proxyDetail = @()
    if ($proxyVars) { $proxyDetail += "環境變數代理：$($proxyVars -join ', ')" }
    if ($winHttpProxy) { $proxyDetail += "WinHTTP 代理：$winHttpProxy" }
    Add-Result '代理跡象' 'WARN' ($proxyDetail -join '；') '本程式（Node/cloudflared）預設直連、不自動走系統代理。若學校規定只能經代理上網，請資訊組給這台電腦直連（NAT）放行，或提供可用的代理設定方式；SSL 檢查代理還可能讓 TLS 連線失敗。'
} else {
    Add-Result '代理跡象' 'PASS' '未偵測到環境變數/WinHTTP 代理（不保證沒有透明代理或 SSL 檢查）' ''
}

# ---------- 11. Tailscale（選配管理通道 / Funnel 備援） ----------
$tailscaleExe = $null
$tsCmd = Get-Command tailscale -ErrorAction SilentlyContinue
if ($tsCmd) { $tailscaleExe = $tsCmd.Source }
elseif ($env:ProgramFiles -and (Test-Path (Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'))) {
    $tailscaleExe = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'
}
if (-not $tailscaleExe) {
    Add-Result 'Tailscale（選配）' 'OPTIONAL' '未安裝' '選配未啟用，不算失敗：預設 Cloudflare Tunnel 不受影響。想用遠端維護（狀態頁/SSH）或 Funnel 備援時，再依 README 安裝 Tailscale（建議用隊伍帳號，勿綁個人帳號以利傳承）。'
} else {
    $statusResult = Invoke-NativeTimeout $tailscaleExe 'status --json' 10000
    $tsStatus = $null
    if ($statusResult.Output) {
        try { $tsStatus = $statusResult.Output | ConvertFrom-Json } catch {}
    }
    if (-not $tsStatus) {
        Add-Result 'Tailscale（選配）' 'UNKNOWN' "已安裝（$tailscaleExe）但 status 查詢失敗：$($statusResult.Error)" '選配功能狀態不明，不影響預設架構；請手動執行 tailscale status 確認。'
    } elseif ($tsStatus.BackendState -ne 'Running') {
        Add-Result 'Tailscale（選配）' 'WARN' "已安裝但狀態為 $($tsStatus.BackendState)（未登入或未啟動）" '選配降級：遠端維護/Funnel 暫不可用，預設架構不受影響。執行 tailscale up 登入（建議隊伍帳號）後再測。'
    } else {
        $selfIps = ''
        if ($tsStatus.Self -and $tsStatus.Self.TailscaleIPs) { $selfIps = ($tsStatus.Self.TailscaleIPs -join ', ') }
        $directCount = 0; $relayCount = 0; $peerCount = 0
        if ($tsStatus.Peer) {
            foreach ($peerProp in $tsStatus.Peer.PSObject.Properties) {
                $peerCount++
                if ($peerProp.Value.CurAddr) { $directCount++ }
                elseif ($peerProp.Value.Relay) { $relayCount++ }
            }
        }
        Add-Result 'Tailscale（選配）' 'PASS' "已連通，本機 Tailscale IP：$selfIps；peer $peerCount 台（直連跡象 $directCount、DERP relay 跡象 $relayCount）" ''
        $netcheck = Invoke-NativeTimeout $tailscaleExe 'netcheck' 20000
        $udpLine = ''
        $derpLine = ''
        foreach ($line in ($netcheck.Output -split "`n")) {
            if ($line -match '^\s*\*\s*UDP:\s*(.+)') { $udpLine = $Matches[1].Trim() }
            if ($line -match 'Nearest DERP:\s*(.+)') { $derpLine = $Matches[1].Trim() }
        }
        if ($udpLine -match '^true') {
            Add-Result 'Tailscale DERP/直連跡象' 'PASS' "netcheck UDP=true，Nearest DERP：$derpLine" 'UDP 可用，peer 之間有機會直連，遠端維護速度較好。'
        } elseif ($udpLine -match '^false') {
            Add-Result 'Tailscale DERP/直連跡象' 'WARN' "netcheck UDP=false，Nearest DERP：$derpLine" 'UDP 被擋時 Tailscale 會走 DERP relay（HTTPS 443），管理通道仍可用但較慢；Funnel/大檔案傳輸不適合當主力。'
        } else {
            Add-Result 'Tailscale DERP/直連跡象' 'UNKNOWN' 'netcheck 無法判讀 UDP/DERP 狀態' '不影響預設架構；需要時手動執行 tailscale netcheck 查看。'
        }
    }
}

# ---------- 總結 ----------
Add-Line ''
Write-Host ''
$summary = "總結：通過 $($script:counts.PASS)、失敗 $($script:counts.FAIL)、降級 $($script:counts.WARN)、未知 $($script:counts.UNKNOWN)、選配未啟用 $($script:counts.OPTIONAL)"
Write-Host $summary -ForegroundColor Cyan
Add-Line $summary
if ($script:counts.FAIL -gt 0) {
    $conclusion = '結論：有失敗項目，請先看上方降級/建議。Worker HTTPS、時間偏差、磁碟、可寫目錄這幾項失敗時，建議先處理（或找資訊組）再安裝；其餘失敗多半能以降級模式運作。'
} elseif (-not $tunnelTcpOk) {
    $conclusion = '結論：可安裝，但 tunnel 可能連不上，將走佇列模式（判題/寄信正常、影片上傳停用）。想恢復影片上傳，請資訊組放行 TCP/UDP 7844。'
} elseif (-not $smtpTcp.Ok) {
    $conclusion = '結論：可安裝；SMTP 587 不通，寄信請改用 HTTPS 寄信 API（mailApi），或請資訊組放行 smtp.gmail.com:587。'
} else {
    $conclusion = '結論：基本條件通過，可安裝並以完整模式運作（仍不能 100% 保證，取決於校方政策與當下網路）。'
}
Write-Host $conclusion
Add-Line $conclusion
Add-Line ''
Add-Line '給資訊組的放行需求（只需對外 outbound，不開入站 port、不需固定 IP）：'
Add-Line '  - TCP 443：Worker 網域、api.brevo.com / api.resend.com（寄信 API 備援）、Cloudflare edge'
Add-Line '  - TCP/UDP 7844：region1.v2.argotunnel.com、region2.v2.argotunnel.com（cloudflared tunnel）'
Add-Line '  - TCP 587：smtp.gmail.com（寄信；改用寄信 API 時可免）'
Add-Line '  用途：FRC 教學判題/行為模擬、影片上傳下載、驗證碼信。詳見 README「學校網路限制與預檢」。'

# ---------- 寫報告 ----------
$reportCandidates = @()
if ($ReportPath) { $reportCandidates += $ReportPath }
$reportCandidates += (Join-Path $packageRoot 'precheck-report.txt')
$reportCandidates += (Join-Path $scriptDir 'precheck-report.txt')
$reportCandidates += (Join-Path $env:TEMP 'precheck-report.txt')
$writtenReport = $null
foreach ($candidate in $reportCandidates) {
    try {
        $parent = Split-Path -Parent $candidate
        if ($parent -and -not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
        ($script:lines -join "`r`n") | Set-Content -Path $candidate -Encoding UTF8
        $writtenReport = $candidate
        break
    } catch {}
}
if ($writtenReport) { Write-Host "`n報告已寫入：$writtenReport（可貼給資訊組）" -ForegroundColor Green }
else { Write-Host "`n警告：報告寫入失敗，請截圖上方結果。" -ForegroundColor Yellow }

if ($script:counts.FAIL -gt 0) { exit 1 } else { exit 0 }
