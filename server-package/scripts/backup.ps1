# 備份：config.json + 檔案清單（meta.json 與清單文字檔）壓成 zip
# 用法：.\backup.ps1 -Destination D:\備份 [-IncludeData]（IncludeData 連檔案本體一起備份）
param(
    [string]$InstallPath = (Join-Path $env:USERPROFILE 'FRC7526Server'),
    [string]$Destination = '',
    [switch]$IncludeData,
    [int]$KeepCount = 8
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if (-not $Destination) {
    $Destination = Read-Host '備份 zip 要放到哪個資料夾？（例如 D:\FRC備份）'
}
if (-not $Destination) { throw '未指定備份目的地' }
New-Item -ItemType Directory -Force -Path $Destination | Out-Null

$configPath = Join-Path $InstallPath 'config.json'
if (-not (Test-Path $configPath)) { throw "找不到 $configPath，請確認安裝路徑" }
$config = Get-Content $configPath -Raw | ConvertFrom-Json
$storageDir = if ($config.storageDir) { $config.storageDir } else { Join-Path $InstallPath 'data' }

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$stage = Join-Path $env:TEMP "frc7526-backup-$stamp"
New-Item -ItemType Directory -Force -Path $stage | Out-Null
try {
    Copy-Item $configPath (Join-Path $stage 'config.json')
    # 檔案清單：每個檔案的 meta.json + 一份總清單
    $filesDir = Join-Path $storageDir 'files'
    $listLines = @("FRC 7526 檔案清單 備份時間：$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')", '')
    $count = 0; $totalBytes = 0
    if (Test-Path $filesDir) {
        foreach ($dir in Get-ChildItem $filesDir -Directory) {
            $metaPath = Join-Path $dir.FullName 'meta.json'
            $dataPath = Join-Path $dir.FullName 'data'
            $size = if (Test-Path $dataPath) { (Get-Item $dataPath).Length } else { 0 }
            $name = $dir.Name
            if (Test-Path $metaPath) {
                $metaDir = Join-Path $stage "meta\$($dir.Name)"
                New-Item -ItemType Directory -Force -Path $metaDir | Out-Null
                Copy-Item $metaPath (Join-Path $metaDir 'meta.json')
                try { $name = (Get-Content $metaPath -Raw | ConvertFrom-Json).name } catch {}
            }
            if ($IncludeData -and (Test-Path $dataPath)) {
                $dataDir = Join-Path $stage "files\$($dir.Name)"
                New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
                Copy-Item $dataPath (Join-Path $dataDir 'data')
                if (Test-Path $metaPath) { Copy-Item $metaPath (Join-Path $dataDir 'meta.json') }
                foreach ($variant in @('stream.mp4', 'thumb.jpg')) {
                    $variantPath = Join-Path $dir.FullName $variant
                    if (Test-Path $variantPath) { Copy-Item $variantPath (Join-Path $dataDir $variant) }
                }
            }
            $listLines += "$($dir.Name)`t$size bytes`t$name"
            $count++; $totalBytes += $size
        }
    }
    $listLines += ''
    $listLines += "共 $count 個檔案，合計 $totalBytes bytes"
    if (-not $IncludeData) { $listLines += '注意：此備份不含檔案本體（僅 config 與清單）。要連本體一起備份請加 -IncludeData。' }
    [IO.File]::WriteAllText((Join-Path $stage '檔案清單.txt'), ($listLines -join "`r`n"),
        (New-Object Text.UTF8Encoding($true)))

    $zipPath = Join-Path $Destination "FRC7526Server-備份-$stamp.zip"
    Compress-Archive -Path "$stage\*" -DestinationPath $zipPath -Force
    Write-Host "備份完成：$zipPath（$count 個檔案，合計 $totalBytes bytes）"
    # 保留最近 KeepCount 份，舊的自動刪除（每週自動備份才不會塞爆磁碟）
    if ($KeepCount -gt 0) {
        Get-ChildItem $Destination -Filter 'FRC7526Server-備份-*.zip' -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending | Select-Object -Skip $KeepCount |
            ForEach-Object { Remove-Item $_.FullName -Force; Write-Host "已刪除舊備份：$($_.Name)" }
    }
    Write-Host '注意：zip 內含 config.json 密鑰，請存放在安全位置，不要上傳公開空間。'
}
finally {
    Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
}
