#!/usr/bin/env bash
# 組裝 FRC7526-Server-Windows 安裝包（下載 portable Node 22 / Temurin JDK 21 / cloudflared / ffmpeg essentials）
# 用法：./build-package.sh [--dry-run]
set -euo pipefail
cd "$(dirname "$0")"

NODE_VERSION="${NODE_VERSION:-22.14.0}"
JDK_VERSION="${JDK_VERSION:-21.0.6_7}"          # Temurin 21.0.6+7
JDK_TAG="${JDK_TAG:-jdk-21.0.6%2B7}"
CLOUDFLARED_VERSION="${CLOUDFLARED_VERSION:-2025.2.1}"
FFMPEG_VERSION="${FFMPEG_VERSION:-9.1}"   # gyan.dev essentials win64，可用 FFMPEG_VERSION / FFMPEG_URL 覆寫

NODE_ZIP="node-v${NODE_VERSION}-win-x64.zip"
NODE_URL="https://nodejs.org/dist/v${NODE_VERSION}/${NODE_ZIP}"
NODE_SHASUMS_URL="https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt"
JDK_ZIP="OpenJDK21U-jdk_x64_windows_hotspot_${JDK_VERSION}.zip"
JDK_URL="https://github.com/adoptium/temurin21-binaries/releases/download/${JDK_TAG}/${JDK_ZIP}"
JDK_SHA_URL="${JDK_URL}.sha256.txt"
CF_EXE="cloudflared-windows-amd64.exe"
CF_URL="https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/${CF_EXE}"
FFMPEG_ZIP="ffmpeg-${FFMPEG_VERSION}-essentials_build.zip"
FFMPEG_URL="${FFMPEG_URL:-https://www.gyan.dev/ffmpeg/builds/packages/${FFMPEG_ZIP}}"
FFMPEG_SHA_URL="${FFMPEG_URL}.sha256"

DIST="dist/FRC7526-Server-Windows"
CACHE="dist/.cache"

if [[ "${1:-}" == "--dry-run" ]]; then
  echo "[dry-run] 將下載："
  echo "  Node        $NODE_URL"
  echo "              驗證 $NODE_SHASUMS_URL"
  echo "  Temurin JDK $JDK_URL"
  echo "              驗證 $JDK_SHA_URL"
  echo "  cloudflared $CF_URL"
  echo "              （官方未提供 checksum 檔，將記錄 SHA256 到包內 SHA256SUMS.txt）"
  echo "  ffmpeg      $FFMPEG_URL"
  echo "              驗證 $FFMPEG_SHA_URL（gyan.dev essentials，只取 bin/ffmpeg.exe + LICENSE）"
  echo "[dry-run] 組裝目標：$DIST/{app,runtime/node,runtime/jdk,runtime/cloudflared.exe,runtime/ffmpeg.exe,scripts,docs,README-安裝說明.md,config.example.json,install.ps1,start.cmd,precheck.cmd,...}"
  echo "[dry-run] 壓縮：dist/FRC7526-Server-Windows.zip"
  echo "[dry-run] 來源檢查："
  for f in app/server.mjs app/harness.jar config.example.json README-安裝說明.md scripts/install.ps1 scripts/precheck.ps1 scripts/precheck.cmd; do
    [[ -f "$f" ]] && echo "  OK  $f" || echo "  缺  $f"
  done
  exit 0
fi

mkdir -p "$CACHE"
download() { # url dest
  if [[ -f "$2" ]]; then echo "使用快取 $2"; else echo "下載 $1"; curl -fL --retry 3 -o "$2.part" "$1" && mv "$2.part" "$2"; fi
}
sha256_of() { sha256sum "$1" | awk '{print $1}'; }

download "$NODE_URL" "$CACHE/$NODE_ZIP"
download "$NODE_SHASUMS_URL" "$CACHE/SHASUMS256.txt"
expected=$(grep "  ${NODE_ZIP}\$" "$CACHE/SHASUMS256.txt" | awk '{print $1}')
actual=$(sha256_of "$CACHE/$NODE_ZIP")
[[ "$expected" == "$actual" ]] || { echo "Node zip SHA256 不符！預期 $expected 實際 $actual" >&2; exit 1; }
echo "Node SHA256 驗證通過"

download "$JDK_URL" "$CACHE/$JDK_ZIP"
download "$JDK_SHA_URL" "$CACHE/$JDK_ZIP.sha256.txt"
expected=$(awk '{print $1}' "$CACHE/$JDK_ZIP.sha256.txt")
actual=$(sha256_of "$CACHE/$JDK_ZIP")
[[ "$expected" == "$actual" ]] || { echo "JDK zip SHA256 不符！預期 $expected 實際 $actual" >&2; exit 1; }
echo "JDK SHA256 驗證通過"

download "$FFMPEG_URL" "$CACHE/$FFMPEG_ZIP"
download "$FFMPEG_SHA_URL" "$CACHE/$FFMPEG_ZIP.sha256"
expected=$(awk '{print $1}' "$CACHE/$FFMPEG_ZIP.sha256" | tr 'A-F' 'a-f')
actual=$(sha256_of "$CACHE/$FFMPEG_ZIP")
[[ "$expected" == "$actual" ]] || { echo "ffmpeg zip SHA256 不符！預期 $expected 實際 $actual" >&2; exit 1; }
echo "ffmpeg SHA256 驗證通過（gyan.dev 官方 .sha256）"

download "$CF_URL" "$CACHE/$CF_EXE"
if [[ -n "${CLOUDFLARED_SHA256:-}" ]]; then
  actual=$(sha256_of "$CACHE/$CF_EXE")
  [[ "$CLOUDFLARED_SHA256" == "$actual" ]] || { echo "cloudflared SHA256 不符！" >&2; exit 1; }
  echo "cloudflared SHA256 驗證通過"
fi

rm -rf "$DIST"
mkdir -p "$DIST/runtime/node" "$DIST/runtime/jdk"
cp -R app scripts docs "$DIST/"
cp README-安裝說明.md config.example.json "$DIST/"
cp scripts/install.ps1 scripts/start.cmd scripts/stop.ps1 scripts/uninstall.ps1 scripts/backup.ps1 scripts/update.ps1 scripts/precheck.ps1 scripts/precheck.cmd scripts/watchdog.ps1 scripts/firewall-isolation.ps1 scripts/discord-bot.ps1 scripts/run-discord-bot.ps1 "$DIST/"

# Discord 機器人：來源在 repo 根目錄 discord-bot/，打包 Windows 版 node_modules（校內電腦免 npm install）
BOT_SRC="../discord-bot"
mkdir -p "$DIST/discord-bot"
cp "$BOT_SRC/index.js" "$BOT_SRC/meeting.js" "$BOT_SRC/package.json" "$BOT_SRC/package-lock.json" "$BOT_SRC/.env.example" "$BOT_SRC/README.md" "$DIST/discord-bot/"
cp -R "$BOT_SRC/docs" "$DIST/discord-bot/"
(cd "$DIST/discord-bot" && npm ci --os=win32 --cpu=x64 --ignore-scripts --no-audit --no-fund)
# @discordjs/opus 原生模組：抓 Windows x64 / Node 22 (ABI 127) 預編譯包（ignore-scripts 不會自動抓）
OPUS_VERSION=$(python3 -c "import json;print(json.load(open('$DIST/discord-bot/package-lock.json'))['packages']['node_modules/@discordjs/opus']['version'])")
OPUS_TGZ="opus-v${OPUS_VERSION}-node-v127-napi-v3-win32-x64-unknown-unknown.tar.gz"
download "https://github.com/discordjs/opus/releases/download/v${OPUS_VERSION}/${OPUS_TGZ}" "$CACHE/$OPUS_TGZ"
mkdir -p "$DIST/discord-bot/node_modules/@discordjs/opus/prebuild/node-v127-napi-v3-win32-x64-unknown-unknown"
tar -xzf "$CACHE/$OPUS_TGZ" --strip-components=1 -C "$DIST/discord-bot/node_modules/@discordjs/opus/prebuild/node-v127-napi-v3-win32-x64-unknown-unknown"
test -f "$DIST/discord-bot/node_modules/@discordjs/opus/prebuild/node-v127-napi-v3-win32-x64-unknown-unknown/opus.node" || { echo 'opus.node 缺失，建包失敗' >&2; exit 1; }
echo "Discord 機器人已打包（含 Windows node_modules 與 opus 預編譯）"

python3 - "$CACHE/$NODE_ZIP" "$DIST/runtime/node" "$CACHE/$JDK_ZIP" "$DIST/runtime/jdk" <<'PY'
import sys, zipfile, pathlib
for zip_path, dest in [(sys.argv[1], sys.argv[2]), (sys.argv[3], sys.argv[4])]:
    with zipfile.ZipFile(zip_path) as z:
        for info in z.infolist():
            parts = info.filename.split('/', 1)
            if len(parts) < 2 or not parts[1]:
                continue
            target = pathlib.Path(dest) / parts[1]
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(z.read(info))
    print(f"解壓 {zip_path} -> {dest}")
PY
cp "$CACHE/$CF_EXE" "$DIST/runtime/cloudflared.exe"

python3 - "$CACHE/$FFMPEG_ZIP" "$DIST/runtime" <<'PY'
import sys, zipfile, pathlib
zip_path, runtime = sys.argv[1], pathlib.Path(sys.argv[2])
with zipfile.ZipFile(zip_path) as z:
    names = z.namelist()
    exe = next(n for n in names if n.endswith('/bin/ffmpeg.exe'))
    (runtime / 'ffmpeg.exe').write_bytes(z.read(exe))
    lic = next((n for n in names if n.endswith('/LICENSE')), None)
    if lic:
        (runtime / 'ffmpeg-LICENSE.txt').write_bytes(z.read(lic))
print("取出 ffmpeg.exe -> runtime/ffmpeg.exe（含 GPL LICENSE）")
PY

{
  echo "# FRC7526-Server-Windows 內容雜湊（建包時記錄）"
  echo "node $NODE_VERSION $(sha256_of "$CACHE/$NODE_ZIP")"
  echo "temurin-jdk $JDK_VERSION $(sha256_of "$CACHE/$JDK_ZIP")"
  echo "cloudflared $CLOUDFLARED_VERSION $(sha256_of "$CACHE/$CF_EXE")"
  echo "ffmpeg $FFMPEG_VERSION $(sha256_of "$CACHE/$FFMPEG_ZIP")"
  echo "ffmpeg.exe $(sha256_of "$DIST/runtime/ffmpeg.exe")"
  echo "discord-bot-opus $OPUS_VERSION $(sha256_of "$CACHE/$OPUS_TGZ")"
} > "$DIST/SHA256SUMS.txt"

python3 - "$DIST" "dist/FRC7526-Server-Windows.zip" <<'PY'
import sys, zipfile, pathlib
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(sys.argv[2])
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(src.rglob('*')):
        if p.is_file():
            z.write(p, p.relative_to(src.parent))
print(f"完成：{out}（{out.stat().st_size/1024/1024:.1f} MB）")
PY
