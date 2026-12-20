# 主機防火牆隔離：學校無法提供獨立 VLAN/訪客網段時的替代方案。
#
# 用法（需以系統管理員身分執行 PowerShell）：
#   套用：  .\firewall-isolation.ps1
#   寄信走 Gmail SMTP 時加開 587： .\firewall-isolation.ps1 -AllowMail587
#   Discord 機器人語音需 UDP 50000-65535 出站（預設放行 node；不用錄音可加 -NoDiscordVoice 關閉）
#   只看將套用的規則不執行： .\firewall-isolation.ps1 -WhatIf
#   還原（移除本腳本建立的全部規則）： .\firewall-isolation.ps1 -Remove
#
# 設計原則（避免弄斷整台電腦的網路與遠端管理）：
#   - 規則只綁「伺服器程序」（安裝目錄 runtime 內的 node.exe / cloudflared.exe /
#     ffmpeg.exe / JDK 的 java.exe、javaw.exe），不改 Windows 防火牆的系統預設，
#     不影響其他程式、瀏覽器、Windows Update。
#   - 入站：伺服器程序全部封鎖（狀態頁只聽 127.0.0.1，loopback 不受影響）。
#     本腳本「不」封鎖遠端桌面（RDP）/WinRM 等系統服務——那些要不要關請依
#     README「十四、資安」與資訊組政策決定；若平常靠 RDP 維護這台電腦，
#     本腳本不會弄斷它。
#   - 出站：伺服器程序連向私有網段（10/8、172.16/12、192.168/16、IPv6 ULA）
#     全部封鎖，但自動偵測並保留預設閘道與 DNS 伺服器（區段切割排除，
#     避免斷網）；可用 -Gateway / -DnsServer 手動指定例外。
#   - 出站連接埠：伺服器程序只允許 DNS 53、HTTPS 443（cloudflared 另允許
#     tunnel 專用 7844；寄信 SMTP 587 需加 -AllowMail587），其餘連接埠封鎖。
#     注意：Windows 防火牆封鎖規則優先於允許規則，所以「只允許」是用
#     「封鎖其他所有連接埠區段」實現，不另外建允許規則。
#   - 所有規則名稱以 FRC7526- 開頭，-Remove 一次清乾淨；重跑套用會先移除
#     舊的 FRC7526- 規則再重建（冪等）。
param(
    [string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server'),
    [switch]$AllowMail587,
    [switch]$NoDiscordVoice,
    [string[]]$Gateway = @(),
    [string[]]$DnsServer = @(),
    [switch]$Remove,
    [switch]$Yes,
    [switch]$WhatIf
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$RulePrefix = 'FRC7526-'

function Test-IsAdmin {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function ConvertTo-Ipv4UInt32 {
    param([Parameter(Mandatory = $true)][string]$Ip)
    $bytes = [Net.IPAddress]::Parse($Ip).GetAddressBytes()
    if ($bytes.Length -ne 4) { throw "不是 IPv4 位址：$Ip" }
    return [uint32](([uint32]$bytes[0] -shl 24) -bor ([uint32]$bytes[1] -shl 16) -bor ([uint32]$bytes[2] -shl 8) -bor [uint32]$bytes[3])
}

function ConvertFrom-Ipv4UInt32 {
    param([Parameter(Mandatory = $true)][uint32]$Value)
    return ('{0}.{1}.{2}.{3}' -f (($Value -shr 24) -band 0xFF), (($Value -shr 16) -band 0xFF), (($Value -shr 8) -band 0xFF), ($Value -band 0xFF))
}

# 把 [Start, End] 區段挖掉例外 IP，回傳剩餘子區段字串陣列（"a-b" 或單一 IP）。
# Windows 防火牆封鎖規則沒有例外機制，只能靠區段切割保留閘道/DNS。
function Get-RangesExcluding {
    param(
        [Parameter(Mandatory = $true)][uint32]$Start,
        [Parameter(Mandatory = $true)][uint32]$End,
        [uint32[]]$Exclude = @()
    )
    $points = @($Exclude | Where-Object { $_ -ge $Start -and $_ -le $End } | Sort-Object -Unique)
    $ranges = @()
    $cursor = [uint64]$Start
    foreach ($point in $points) {
        if ([uint64]$point -gt $cursor) {
            $ranges += , @([uint32]$cursor, [uint32]([uint64]$point - 1))
        }
        $cursor = [uint64]$point + 1
    }
    if ($cursor -le [uint64]$End) {
        $ranges += , @([uint32]$cursor, $End)
    }
    $result = @()
    foreach ($range in $ranges) {
        if ($range[0] -eq $range[1]) { $result += (ConvertFrom-Ipv4UInt32 $range[0]) }
        else { $result += ('{0}-{1}' -f (ConvertFrom-Ipv4UInt32 $range[0]), (ConvertFrom-Ipv4UInt32 $range[1])) }
    }
    return $result
}

# 連接埠「只允許清單」轉成要封鎖的區段字串陣列。
function Get-BlockedPortRanges {
    # AllowedPorts 可含單一埠（53）或區段字串（'50000-65535'，Discord 語音 UDP）
    param([Parameter(Mandatory = $true)][object[]]$AllowedPorts)
    $intervals = @()
    foreach ($item in $AllowedPorts) {
        if ([string]$item -match '^(\d+)-(\d+)$') { $intervals += , @([int]$Matches[1], [int]$Matches[2]) }
        else { $intervals += , @([int]$item, [int]$item) }
    }
    $intervals = @($intervals | Sort-Object { $_[0] })
    $ranges = @()
    $cursor = 1
    foreach ($iv in $intervals) {
        if ($iv[0] -gt $cursor) {
            if ($iv[0] - 1 -eq $cursor) { $ranges += "$cursor" }
            else { $ranges += "$cursor-$($iv[0] - 1)" }
        }
        if ($iv[1] + 1 -gt $cursor) { $cursor = $iv[1] + 1 }
    }
    if ($cursor -le 65535) { $ranges += "$cursor-65535" }
    return $ranges
}

function Get-ExistingFrcRules {
    return @(Get-NetFirewallRule -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -like "$RulePrefix*" })
}

function Remove-FrcRules {
    $existing = Get-ExistingFrcRules
    foreach ($rule in $existing) {
        if ($WhatIf) {
            Write-Host "[WhatIf] 將移除規則：$($rule.DisplayName)"
        } else {
            Remove-NetFirewallRule -Name $rule.Name -ErrorAction Stop
            Write-Host "已移除規則：$($rule.DisplayName)"
        }
    }
    return $existing.Count
}

if (-not (Test-IsAdmin)) {
    throw '需要系統管理員權限：請在 PowerShell 圖示上按右鍵「以系統管理員身分執行」，再重新執行本腳本。'
}
if (-not (Get-Command Get-NetFirewallRule -ErrorAction SilentlyContinue)) {
    throw '找不到 Windows 防火牆管理模組（NetSecurity），無法套用規則。'
}

if ($Remove) {
    Write-Host '還原：移除本腳本建立的全部 FRC7526- 防火牆規則（不影響其他規則與系統預設）。'
    $count = Remove-FrcRules
    if ($count -eq 0) { Write-Host '沒有找到 FRC7526- 規則，無需還原。' }
    else { Write-Host "還原完成，共移除 $count 條規則。" }
    return
}

# ---- 偵測閘道與 DNS（私有網段封鎖的例外，避免斷網）----
$exceptionIps = @()
if ($Gateway.Count -gt 0) {
    $exceptionIps += $Gateway
} else {
    try {
        $defaultRoutes = @(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction Stop |
            Where-Object { $_.NextHop -and $_.NextHop -ne '0.0.0.0' } |
            Sort-Object RouteMetric)
        foreach ($route in $defaultRoutes) { $exceptionIps += [string]$route.NextHop }
    } catch {
        Write-Host "警告：自動偵測預設閘道失敗（$($_.Exception.Message)）。若閘道在私有網段內，套用後可能斷網；請改用 -Gateway 手動指定。" -ForegroundColor Yellow
    }
}
if ($DnsServer.Count -gt 0) {
    $exceptionIps += $DnsServer
} else {
    try {
        $dnsAddresses = @(Get-DnsClientServerAddress -AddressFamily IPv4 -ErrorAction Stop |
            ForEach-Object { $_.ServerAddresses } | Where-Object { $_ })
        $exceptionIps += $dnsAddresses
    } catch {
        Write-Host "警告：自動偵測 DNS 伺服器失敗（$($_.Exception.Message)）。若 DNS 在私有網段內，套用後可能無法解析網域名稱；請改用 -DnsServer 手動指定。" -ForegroundColor Yellow
    }
}
$exceptionUInt32 = @()
foreach ($ip in (@($exceptionIps) | Sort-Object -Unique)) {
    try { $exceptionUInt32 += (ConvertTo-Ipv4UInt32 $ip) }
    catch { Write-Host "警告：略過無法解析的例外位址：$ip" -ForegroundColor Yellow }
}
$exceptionList = @($exceptionIps | Sort-Object -Unique)

# ---- 伺服器程序清單（規則只綁這些程序）----
$programSpecs = @(
    @{ Label = 'node';        Path = (Join-Path $InstallPath 'runtime\node\node.exe'); AllowedPorts = @(53, 443) },
    @{ Label = 'cloudflared'; Path = (Join-Path $InstallPath 'runtime\cloudflared.exe'); AllowedPorts = @(53, 443, 7844) },
    @{ Label = 'ffmpeg';      Path = (Join-Path $InstallPath 'runtime\ffmpeg.exe'); AllowedPorts = @(53, 443) }
)
# JDK 路徑依版本目錄而定，掃描 runtime\jdk 下的 java.exe / javaw.exe（判題/模擬用）
$jdkBin = Join-Path $InstallPath 'runtime\jdk\bin'
foreach ($exeName in @('java.exe', 'javaw.exe')) {
    $candidate = Join-Path $jdkBin $exeName
    if (Test-Path -LiteralPath $candidate) {
        $programSpecs += @{ Label = ($exeName -replace '\.exe$', ''); Path = $candidate; AllowedPorts = @(53, 443) }
    }
}
if ($AllowMail587) {
    foreach ($spec in $programSpecs) {
        if ($spec.Label -eq 'node') { $spec.AllowedPorts = @(53, 443, 587) }
    }
}
$missing = @($programSpecs | Where-Object { -not (Test-Path -LiteralPath $_.Path) })
foreach ($spec in $missing) {
    Write-Host "警告：找不到程序 $($spec.Path)，該程序的規則仍會建立（檔案補上後自動生效），但請確認 InstallPath 正確：$InstallPath" -ForegroundColor Yellow
}

# ---- 私有網段封鎖區段（挖掉閘道/DNS 例外）----
$privateRanges = @(
    @{ Name = '10';     Start = (ConvertTo-Ipv4UInt32 '10.0.0.0');     End = (ConvertTo-Ipv4UInt32 '10.255.255.255') },
    @{ Name = '172-16'; Start = (ConvertTo-Ipv4UInt32 '172.16.0.0');   End = (ConvertTo-Ipv4UInt32 '172.31.255.255') },
    @{ Name = '192-168'; Start = (ConvertTo-Ipv4UInt32 '192.168.0.0'); End = (ConvertTo-Ipv4UInt32 '192.168.255.255') }
)
$blockedPrivateAddresses = @()
foreach ($range in $privateRanges) {
    $blockedPrivateAddresses += @(Get-RangesExcluding -Start $range.Start -End $range.End -Exclude $exceptionUInt32)
}
# IPv6 ULA（fc00::/7）整段封鎖；link-local fe80::/10 不封，避免影響本機網卡基本運作。
$blockedPrivateAddresses += 'fc00::/7'

# ---- 組出將套用的規則清單 ----
$plannedRules = @()
foreach ($spec in $programSpecs) {
    $plannedRules += @{
        DisplayName = "$RulePrefix$($spec.Label)-inbound-block"
        Direction = 'Inbound'; Action = 'Block'; Program = $spec.Path
        Protocol = 'Any'; RemoteAddress = 'Any'; RemotePort = 'Any'
        Description = 'FRC7526 校內伺服器主機防火牆隔離：伺服器程序入站全擋（狀態頁 127.0.0.1 不受影響）'
    }
    $plannedRules += @{
        DisplayName = "$RulePrefix$($spec.Label)-outbound-private-block"
        Direction = 'Outbound'; Action = 'Block'; Program = $spec.Path
        Protocol = 'Any'; RemoteAddress = $blockedPrivateAddresses; RemotePort = 'Any'
        Description = 'FRC7526 校內伺服器主機防火牆隔離：伺服器程序不得連向校內私有網段（閘道/DNS 例外）'
    }
    $plannedRules += @{
        DisplayName = "$RulePrefix$($spec.Label)-outbound-ports-block"
        Direction = 'Outbound'; Action = 'Block'; Program = $spec.Path
        Protocol = 'TCP'; RemoteAddress = 'Any'; RemotePort = @(Get-BlockedPortRanges -AllowedPorts $spec.AllowedPorts)
        Description = "FRC7526 校內伺服器主機防火牆隔離：伺服器程序出站 TCP 只允許 $($spec.AllowedPorts -join '/')"
    }
    # UDP 出站只允許 DNS 53（cloudflared QUIC 走 UDP 7844；node 另放行 Discord 語音 50000-65535）
    $udpAllowed = if ($spec.Label -eq 'cloudflared') { @(53, 7844) }
                  elseif ($spec.Label -eq 'node' -and -not $NoDiscordVoice) { @(53, '50000-65535') }
                  else { @(53) }
    $plannedRules += @{
        DisplayName = "$RulePrefix$($spec.Label)-outbound-udp-ports-block"
        Direction = 'Outbound'; Action = 'Block'; Program = $spec.Path
        Protocol = 'UDP'; RemoteAddress = 'Any'; RemotePort = @(Get-BlockedPortRanges -AllowedPorts $udpAllowed)
        Description = "FRC7526 校內伺服器主機防火牆隔離：伺服器程序出站 UDP 只允許 $($udpAllowed -join '/')"
    }
}

Write-Host ''
Write-Host '=== FRC 7526 主機防火牆隔離：將套用的規則 ==='
Write-Host "安裝路徑：$InstallPath"
Write-Host "私有網段例外（閘道/DNS，不封鎖）：$(if ($exceptionList.Count) { $exceptionList -join ', ' } else { '（無偵測到，請確認不會斷網）' })"
Write-Host "寄信 587：$(if ($AllowMail587) { '允許（node）' } else { '不允許（寄信請改走 HTTPS 寄信 API，或重跑加 -AllowMail587）' })"
Write-Host "Discord 語音 UDP 50000-65535：$(if ($NoDiscordVoice) { '不允許（-NoDiscordVoice，會議錄音會連不上語音）' } else { '允許（node，會議錄音用）' })"
Write-Host '注意：規則只綁伺服器程序，不改系統預設；遠端桌面（RDP）/WinRM 等系統服務不受影響，'
Write-Host '      若平常靠 RDP 維護這台電腦，本腳本不會弄斷它（要不要關 RDP 請依資安章節與資訊組政策）。'
Write-Host ''
foreach ($rule in $plannedRules) {
    $addressText = if ($rule.RemoteAddress -is [array]) { "$($rule.RemoteAddress.Count) 個區段" } else { $rule.RemoteAddress }
    $portText = if ($rule.RemotePort -is [array]) { $rule.RemotePort -join ',' } else { $rule.RemotePort }
    Write-Host ("- {0}  {1} {2}  程序={3}  協定={4}  遠端位址={5}  遠端連接埠={6}" -f `
        $rule.DisplayName, $rule.Direction, $rule.Action, $rule.Program, $rule.Protocol, $addressText, $portText)
}
Write-Host ''
Write-Host '還原方式：以系統管理員身分執行 .\firewall-isolation.ps1 -Remove（移除全部 FRC7526- 規則）。'

if ($WhatIf) {
    Write-Host ''
    Write-Host '[WhatIf] 只顯示計畫，未套用任何規則。'
    return
}
if (-not $Yes) {
    $answer = Read-Host '確認套用以上規則？[y/N]'
    if ($answer -notmatch '^[yY]') {
        Write-Host '已取消，未套用任何規則。'
        return
    }
}

# 冪等：先移除舊的 FRC7526- 規則再重建
[void](Remove-FrcRules)
foreach ($rule in $plannedRules) {
    $params = @{
        DisplayName = $rule.DisplayName
        Direction = $rule.Direction
        Action = $rule.Action
        Program = $rule.Program
        Protocol = $rule.Protocol
        Profile = 'Any'
        Description = $rule.Description
        Enabled = 'True'
    }
    if ($rule.RemoteAddress -ne 'Any') { $params.RemoteAddress = $rule.RemoteAddress }
    if ($rule.RemotePort -ne 'Any') { $params.RemotePort = $rule.RemotePort }
    New-NetFirewallRule @params | Out-Null
    Write-Host "已建立規則：$($rule.DisplayName)"
}
Write-Host ''
Write-Host '套用完成。請立刻確認：(1) 狀態頁 heartbeat 正常；(2) 檔案上傳/下載正常；'
Write-Host '(3) 若寄信走 SMTP 且未加 -AllowMail587，寄信會失敗，請重跑加該參數或改走寄信 API。'
Write-Host '若網路異常，還原：.\firewall-isolation.ps1 -Remove'
