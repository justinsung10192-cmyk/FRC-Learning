#!/bin/sh
# 在 Docker build 階段編譯 harness/ 產出 /out/harness.jar（見 Dockerfile）。
# 依序支援三種 harness 佈局：
#   1. harness/harness.jar 已存在（預先建置）→ 直接用
#   2. harness/build.sh 存在 → 執行它，預期產出 harness/harness.jar
#   3. harness/ 下有 .java 原始碼 → javac 全部編譯，自動偵測 main class 打包
set -eu
cd "$(dirname "$0")"
mkdir -p /out

if [ ! -d harness ]; then
  echo "ERROR: server/harness/ 不存在，無法建置 harness.jar" >&2
  exit 1
fi

if [ -f harness/harness.jar ]; then
  cp harness/harness.jar /out/harness.jar
  echo "harness: 使用預先建置的 harness/harness.jar"
  exit 0
fi

if [ -f harness/build.sh ]; then
  (cd harness && sh build.sh)
  cp harness/harness.jar /out/harness.jar
  echo "harness: build.sh 建置完成"
  exit 0
fi

# 純 javac 佈局：排除 starters/（學員範本，不是 harness 本體）與 test 類別目錄
SOURCES=$(find harness -name '*.java' \
  -not -path 'harness/starters/*' \
  -not -path '*/test/*' -not -path '*/tests/*')
if [ -z "$SOURCES" ]; then
  echo "ERROR: harness/ 下找不到 harness.jar、build.sh 或 .java 原始碼" >&2
  exit 1
fi

mkdir -p /tmp/harness-classes
# shellcheck disable=SC2086
javac -encoding UTF-8 -d /tmp/harness-classes $SOURCES

# 偵測含 public static void main 的類別（package + 類別名）
MAIN_FILE=$(grep -rl 'public[[:space:]]\+static[[:space:]]\+void[[:space:]]\+main' $SOURCES | head -n 1)
if [ -z "$MAIN_FILE" ]; then
  echo "ERROR: 找不到 main class" >&2
  exit 1
fi
PKG=$(sed -n 's/^package[[:space:]]\+\([A-Za-z0-9_.]*\);.*/\1/p' "$MAIN_FILE" | head -n 1)
CLS=$(basename "$MAIN_FILE" .java)
MAIN_CLASS="${PKG:+$PKG.}$CLS"
echo "harness: main class = $MAIN_CLASS"

jar --create --file /out/harness.jar --main-class "$MAIN_CLASS" -C /tmp/harness-classes .
echo "harness: javac 建置完成 -> /out/harness.jar"
