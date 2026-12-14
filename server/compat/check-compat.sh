#!/usr/bin/env bash
# WPILib 2026 真編譯相容驗證（任務 C）
# 用法：bash server/compat/check-compat.sh
# 前置：jar 放在 ~/workspace/tools/wpilib-jars/（不進 repo），JDK 21 在
#       ~/workspace/tools/jdk-21.0.13.1+2/；可用 WPILIB_JARS / JAVA_HOME 覆寫。
# 下載來源與版本見 COMPATIBILITY.md。只編譯、不執行（真 jar 需 native 函式庫）。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JARS_DIR="${WPILIB_JARS:-$HOME/workspace/tools/wpilib-jars}"
if [ -n "${JAVA_HOME:-}" ]; then
  JAVAC="$JAVA_HOME/bin/javac"
elif [ -x "$HOME/workspace/tools/jdk-21.0.13.1+2/bin/javac" ]; then
  JAVAC="$HOME/workspace/tools/jdk-21.0.13.1+2/bin/javac"
else
  JAVAC="javac"
fi

shopt -s nullglob
JARS=("$JARS_DIR"/*.jar)
if [ "${#JARS[@]}" -eq 0 ]; then
  echo "找不到 jar：$JARS_DIR（下載方式見 COMPATIBILITY.md）" >&2
  exit 1
fi
CP="$(IFS=:; echo "${JARS[*]}")"
echo "javac: $JAVAC"
"$JAVAC" -version
echo "jars:"
printf '  %s\n' "${JARS[@]}"

OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
mapfile -t SOURCES < <(find "$SCRIPT_DIR/src" -name '*.java' | sort)
echo "sources:"
printf '  %s\n' "${SOURCES[@]}"

"$JAVAC" -encoding UTF-8 -cp "$CP" -d "$OUT" "${SOURCES[@]}"
echo "OK: ${#SOURCES[@]} 支代表程式以真 WPILib/REVLib jar 編譯通過"
find "$OUT" -name '*.class' | sort

# 反向探針：以下三種「簡化寫法」在真 API 不存在，必須編譯失敗。
# harness stub 若提供這些寫法，學員程式匯出到真專案會編不過——stub 應比照真 API 拒絕。
cat > "$OUT/NegativeProbe.java" <<'EOF'
import com.revrobotics.spark.SparkMax;
import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
public class NegativeProbe {
  SparkMax m = new SparkMax(1);
  double a = SmartDashboard.getNumber("TargetRpm");
  double b = NetworkTableInstance.getDefault().getTable("limelight").getEntry("tx").getDouble();
}
EOF
if "$JAVAC" -cp "$CP" -d "$OUT" "$OUT/NegativeProbe.java" 2>"$OUT/neg.log"; then
  echo "FAIL: 反向探針竟然編譯通過（真 API 簽名可能已改變，請更新 COMPATIBILITY.md）" >&2
  exit 1
fi
echo "OK: 反向探針如預期編譯失敗（SparkMax 需 MotorType、getNumber/getDouble 需預設值）"
grep -c "error:" "$OUT/neg.log" | sed 's/^/  預期錯誤數: /'
