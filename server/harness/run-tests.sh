#!/usr/bin/env bash
# 15 課 × 3 份測試程式（reference/alt 應通過、wrong 應不通過）+ starter 應可編譯。
# JAVA_HOME 可覆寫 JDK 路徑。
set -uo pipefail
cd "$(dirname "$0")"
if [ -z "${JAVA_HOME:-}" ] && [ -x "../../../tools/jdk-21.0.13.1+2/bin/java" ]; then
  JAVA_HOME="$(cd ../../../tools/jdk-21.0.13.1+2 && pwd)"
fi
JAVA="${JAVA_HOME:+$JAVA_HOME/bin/}java"
export JAVA_HOME="${JAVA_HOME:-}"

./build.sh >/dev/null || { echo "BUILD FAILED"; exit 1; }

LESSONS="wpilib-2 wpilib-3 sensors-1 sensors-3 sensors-2 ir-3 command-1 command-2 ir-1 command-3 sensors-4 ir-2 wpilib-1 git-2 ir-4"
pass=0; fail=0; starter_ok=0; starter_total=0
for lesson in $LESSONS; do
  for kind in reference alt wrong; do
    out="$("$JAVA" -jar harness.jar run --lesson "$lesson" --code "tests/$lesson/$kind.java" 2>/dev/null)"
    # 只看 JSON 開頭的 ok/passed（斷言裡也有 passed 欄位，不能誤判）
    head2="$(printf '%s' "$out" | grep -o '^{"ok":[a-z]*,"passed":[a-z]*' | head -1)"
    ok="$(printf '%s' "$head2" | grep -o '"ok":true')"
    passed="$(printf '%s' "$head2" | grep -o '"passed":true')"
    expect_pass=1; [ "$kind" = "wrong" ] && expect_pass=0
    if [ -n "$ok" ] && { { [ "$expect_pass" = 1 ] && [ -n "$passed" ]; } || { [ "$expect_pass" = 0 ] && [ -z "$passed" ]; }; }; then
      echo "PASS $lesson/$kind (passed=$([ -n "$passed" ] && echo true || echo false), expected=$([ "$expect_pass" = 1 ] && echo true || echo false))"
      pass=$((pass+1))
    else
      echo "FAIL $lesson/$kind (ok=$([ -n "$ok" ] && echo true || echo false) passed=$([ -n "$passed" ] && echo true || echo false), expected passed=$([ "$expect_pass" = 1 ] && echo true || echo false))"
      printf '%s\n' "$out" | head -c 600; echo
      fail=$((fail+1))
    fi
  done
  starter_total=$((starter_total+1))
  out="$("$JAVA" -jar harness.jar run --lesson "$lesson" --code "starters/$lesson.java" 2>/dev/null)"
  if printf '%s' "$out" | grep -q '^{"ok":true'; then
    starter_ok=$((starter_ok+1))
  else
    echo "STARTER COMPILE/RUN FAIL $lesson"
    printf '%s\n' "$out" | head -c 600; echo
  fi
done
echo "----"
echo "tests: $pass passed, $fail failed (expected 45/0); starters compile+run: $starter_ok/$starter_total"
[ "$fail" = 0 ] && [ "$starter_ok" = "$starter_total" ]
