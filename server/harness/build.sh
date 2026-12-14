#!/usr/bin/env bash
# 打包 harness.jar（stub API + 情境 + CLI）。JAVA_HOME 可覆寫 JDK 路徑。
set -euo pipefail
cd "$(dirname "$0")"
if [ -z "${JAVA_HOME:-}" ]; then
  # 本機開發環境的 JDK 位置（專案外）；容器/CI 請設 JAVA_HOME 或把 java 放進 PATH
  if [ -x "../../../tools/jdk-21.0.13.1+2/bin/javac" ]; then
    JAVA_HOME="$(cd ../../../tools/jdk-21.0.13.1+2 && pwd)"
  fi
fi
JAVAC="${JAVA_HOME:+$JAVA_HOME/bin/}javac"
JAR="${JAVA_HOME:+$JAVA_HOME/bin/}jar"
rm -rf build/classes
mkdir -p build/classes
find src -name '*.java' > build/sources.txt
"$JAVAC" -encoding UTF-8 -d build/classes @build/sources.txt
printf 'Main-Class: harness.Main\n' > build/manifest.mf
"$JAR" cfm harness.jar build/manifest.mf -C build/classes .
echo "built harness.jar"
