# 組裝 FRC7526-Server-Windows 安裝包（下載 portable Node 22 / Temurin JDK 21 / cloudflared / ffmpeg essentials）
# 用法：.\build-package.ps1 [-DryRun]
param([switch]$DryRun)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location $PSScriptRoot

$NodeVersion = if ($env:NODE_VERSION) { $env:NODE_VERSION } else { '22.14.0' }
$JdkVersion  = if ($env:JDK_VERSION) { $env:JDK_VERSION } else { '21.0.6_7' }
$JdkTag      = if ($env:JDK_TAG) { $env:JDK_TAG } else { 'jdk-21.0.6%2B7' }
$CfVersion   = if ($env:CLOUDFLARED_VERSION) { $env:CLOUDFLARED_VERSION } else { '2025.2.1' }
$FfmpegVersion = if ($env:FFMPEG_VERSION) { $env:FFMPEG_VERSION } else { '9.1' }

$NodeZip = "node-v$NodeVersion-win-x64.zip"
$NodeUrl = "https://nodejs.org/dist/v$NodeVersion/$NodeZip"
$NodeShasumsUrl = "https://nodejs.org/dist/v$NodeVersion/SHASUMS256.txt"
$JdkZip = "OpenJDK21U-jdk_x64_windows_hotspot_$JdkVersion.zip"
$JdkUrl = "https://github.com/adoptium/temurin21-binaries/releases/download/$JdkTag/$JdkZip"
$JdkShaUrl = "$JdkUrl.sha256.txt"
$CfExe = 'cloudflared-windows-amd64.exe'
$CfUrl = "https://github.com/cloudflare/cloudflared/releases/download/$CfVersion/$CfExe"
$FfmpegZip = "ffmpeg-$FfmpegVersion-essentials_build.zip"
$FfmpegUrl = if ($env:FFMPEG_URL) { $env:FFMPEG_URL } else { "https://www.gyan.dev/ffmpeg/builds/packages/$FfmpegZip" }
$FfmpegShaUrl = "$FfmpegUrl.sha256"

$Dist = 'dist\FRC7526-Server-Windows'
$Cache = 'dist\.cache'

if ($DryRun) {
    Write-Host '[dry-run] 將下載：'
    Write-Host "  Node        $NodeUrl"
    Write-Host "              驗證 $NodeShasumsUrl"
    Write-Host "  Temurin JDK $JdkUrl"
    Write-Host "              驗證 $JdkShaUrl"
    Write-Host "  cloudflared $CfUrl"
    Write-Host "  ffmpeg      $FfmpegUrl"
    Write-Host "              驗證 $FfmpegShaUrl（gyan.dev essentials，只取 bin/ffmpeg.exe + LICENSE）"
    Write-Host '              （官方未提供 checksum 檔，將記錄 SHA256 到包內 SHA256SUMS.txt）'
    Write-Host "[dry-run] 組裝目標：$Dist\{app,runtime\node,runtime\jdk,runtime\cloudflared.exe,runtime\ffmpeg.exe,scripts,docs,README-安裝說明.md,config.example.json,install.ps1,start.cmd,precheck.cmd,...}"
    Write-Host '[dry-run] 壓縮：dist\FRC7526-Server-Windows.zip'
    foreach ($f in @('app\server.mjs', 'app\harness.jar', 'config.example.json', 'README-安裝說明.md', 'scripts\install.ps1', 'scripts\precheck.ps1', 'scripts\precheck.cmd')) {
        if (Test-Path $f) { Write-Host "  OK  $f" } else { Write-Host "  缺  $f" }
    }
    exit 0
}

New-Item -ItemType Directory -Force -Path $Cache | Out-Null
function Download($url, $dest) {
    if (Test-Path $dest) { Write-Host "使用快取 $dest"; return }
    Write-Host "下載 $url"
    Invoke-WebRequest -Uri $url -OutFile "$dest.part" -UseBasicParsing
    Move-Item "$dest.part" $dest -Force
}
function Sha256Of($path) { (Get-FileHash $path -Algorithm SHA256).Hash.ToLower() }

Download $NodeUrl "$Cache\$NodeZip"
Download $NodeShasumsUrl "$Cache\SHASUMS256.txt"
$expected = ((Get-Content "$Cache\SHASUMS256.txt") | Where-Object { $_ -match [regex]::Escape($NodeZip) } |
    Select-Object -First 1) -split '\s+' | Select-Object -First 1
if ($expected.ToLower() -ne (Sha256Of "$Cache\$NodeZip")) { throw 'Node zip SHA256 不符！' }
Write-Host 'Node SHA256 驗證通過'

Download $JdkUrl "$Cache\$JdkZip"
Download $JdkShaUrl "$Cache\$JdkZip.sha256.txt"
$expected = ((Get-Content "$Cache\$JdkZip.sha256.txt" -Raw) -split '\s+')[0]
if ($expected.ToLower() -ne (Sha256Of "$Cache\$JdkZip")) { throw 'JDK zip SHA256 不符！' }
Write-Host 'JDK SHA256 驗證通過'

Download $FfmpegUrl "$Cache\$FfmpegZip"
Download $FfmpegShaUrl "$Cache\$FfmpegZip.sha256"
$expectedFfmpeg = ((Get-Content "$Cache\$FfmpegZip.sha256" -Raw) -split '\s+')[0].ToLower()
if ($expectedFfmpeg -ne (Sha256Of "$Cache\$FfmpegZip")) { throw 'ffmpeg zip SHA256 不符！' }
Write-Host 'ffmpeg SHA256 驗證通過（gyan.dev 官方 .sha256）'

Download $CfUrl "$Cache\$CfExe"
if ($env:CLOUDFLARED_SHA256 -and $env:CLOUDFLARED_SHA256.ToLower() -ne (Sha256Of "$Cache\$CfExe")) {
    throw 'cloudflared SHA256 不符！'
}

if (Test-Path $Dist) { Remove-Item $Dist -Recurse -Force }
New-Item -ItemType Directory -Force -Path "$Dist\runtime\node", "$Dist\runtime\jdk" | Out-Null
Copy-Item app, scripts, docs $Dist -Recurse
Copy-Item 'README-安裝說明.md', 'config.example.json' $Dist
Copy-Item scripts\install.ps1, scripts\start.cmd, scripts\stop.ps1, scripts\uninstall.ps1, scripts\backup.ps1, scripts\update.ps1, scripts\precheck.ps1, scripts\precheck.cmd, scripts\watchdog.ps1, scripts\firewall-isolation.ps1, scripts\discord-bot.ps1, scripts\run-discord-bot.ps1 $Dist

# 解壓並去掉 zip 內最上層資料夾
function Expand-StripTop($zip, $dest) {
    $tmp = Join-Path $env:TEMP ("frc-expand-" + [guid]::NewGuid().ToString('N'))
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $top = Get-ChildItem $tmp -Directory | Select-Object -First 1
    Copy-Item "$($top.FullName)\*" $dest -Recurse -Force
    Remove-Item $tmp -Recurse -Force
    Write-Host "解壓 $zip -> $dest"
}
Expand-StripTop "$Cache\$NodeZip" "$Dist\runtime\node"
Expand-StripTop "$Cache\$JdkZip" "$Dist\runtime\jdk"
Copy-Item "$Cache\$CfExe" "$Dist\runtime\cloudflared.exe"

# Discord 機器人：來源在 repo 根目錄 discord-bot/，打包 Windows 版 node_modules（校內電腦免 npm install）
$BotSrc = '..\discord-bot'
New-Item -ItemType Directory -Force -Path "$Dist\discord-bot" | Out-Null
Copy-Item "$BotSrc\index.js", "$BotSrc\meeting.js", "$BotSrc\package.json", "$BotSrc\package-lock.json", "$BotSrc\.env.example", "$BotSrc\README.md" "$Dist\discord-bot"
Copy-Item "$BotSrc\docs" "$Dist\discord-bot" -Recurse
$npmCli = "$Dist\runtime\node\node_modules\npm\bin\npm-cli.js"
Push-Location "$Dist\discord-bot"
try { & "$Dist\runtime\node\node.exe" $npmCli ci --os=win32 --cpu=x64 --ignore-scripts --no-audit --no-fund } finally { Pop-Location }
$opusVersion = (Get-Content "$Dist\discord-bot\package-lock.json" -Raw | ConvertFrom-Json).packages.'node_modules/@discordjs/opus'.version
$opusTgz = "opus-v$opusVersion-node-v127-napi-v3-win32-x64-unknown-unknown.tar.gz"
Download "https://github.com/discordjs/opus/releases/download/v$opusVersion/$opusTgz" "$Cache\$opusTgz"
$opusDest = "$Dist\discord-bot\node_modules\@discordjs\opus\prebuild\node-v127-napi-v3-win32-x64-unknown-unknown"
New-Item -ItemType Directory -Force -Path $opusDest | Out-Null
tar -xzf "$Cache\$opusTgz" --strip-components=1 -C $opusDest
if (-not (Test-Path "$opusDest\opus.node")) { throw 'opus.node 缺失，建包失敗' }
Write-Host 'Discord 機器人已打包（含 Windows node_modules 與 opus 預編譯）'

# ffmpeg essentials zip 只取 bin\ffmpeg.exe + LICENSE（GPL）
$ffmpegTmp = Join-Path $env:TEMP ("frc-ffmpeg-" + [guid]::NewGuid().ToString('N'))
Expand-Archive -Path "$Cache\$FfmpegZip" -DestinationPath $ffmpegTmp -Force
$ffmpegExe = Get-ChildItem $ffmpegTmp -Recurse -Filter 'ffmpeg.exe' | Select-Object -First 1
if (-not $ffmpegExe) { throw 'ffmpeg zip 內找不到 bin\ffmpeg.exe' }
Copy-Item $ffmpegExe.FullName "$Dist\runtime\ffmpeg.exe"
$ffmpegLicense = Get-ChildItem $ffmpegTmp -Recurse -Filter 'LICENSE' | Select-Object -First 1
if ($ffmpegLicense) { Copy-Item $ffmpegLicense.FullName "$Dist\runtime\ffmpeg-LICENSE.txt" }
Remove-Item $ffmpegTmp -Recurse -Force
Write-Host '取出 ffmpeg.exe -> runtime\ffmpeg.exe（含 GPL LICENSE）'

@(
    '# FRC7526-Server-Windows 內容雜湊（建包時記錄）'
    "node $NodeVersion $(Sha256Of "$Cache\$NodeZip")"
    "temurin-jdk $JdkVersion $(Sha256Of "$Cache\$JdkZip")"
    "cloudflared $CfVersion $(Sha256Of "$Cache\$CfExe")"
    "ffmpeg $FfmpegVersion $(Sha256Of "$Cache\$FfmpegZip")"
    "ffmpeg.exe $(Sha256Of "$Dist\runtime\ffmpeg.exe")"
) | Set-Content "$Dist\SHA256SUMS.txt" -Encoding UTF8

$zipOut = 'dist\FRC7526-Server-Windows.zip'
if (Test-Path $zipOut) { Remove-Item $zipOut -Force }
Compress-Archive -Path $Dist -DestinationPath $zipOut
$sizeMb = [math]::Round((Get-Item $zipOut).Length / 1MB, 1)
Write-Host "完成：$zipOut（$sizeMb MB）"
