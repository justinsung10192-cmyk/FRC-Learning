// WPILib 2026 專案匯出測試（任務 C）
// 用法：node scripts/test-wpilib-export.mjs
// 驗證：檔案清單完整、學員程式嵌入與同名去重、無學員程式骨架完整、
// zip 結構可解（手動解析 local header / central directory / EOCD 並驗 CRC）。
// Node >= 22.12 型別剝離直接 import .ts（同 test-robot-course.mjs 做法）。
import {
  buildWpilibProjectFiles,
  buildZipBytes,
  crc32,
} from "../src/lib/wpilib-export.ts";

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log("  ✓ " + name + (detail ? " — " + detail : ""));
  } else {
    failed += 1;
    failures.push(name);
    console.log("  ✗ " + name + (detail ? " — " + detail : ""));
  }
}

function byPath(files) {
  return new Map(files.map((f) => [f.path, f.content]));
}

const REQUIRED_PATHS = [
  "build.gradle",
  "settings.gradle",
  ".gitignore",
  ".wpilib/wpilib_preferences.json",
  "vendordeps/REVLib.json",
  "gradlew",
  "gradlew.bat",
  "gradle/wrapper/gradle-wrapper.jar",
  "gradle/wrapper/gradle-wrapper.properties",
  "src/main/java/frc/robot/Main.java",
  "src/main/java/frc/robot/Robot.java",
  "src/main/java/frc/robot/RobotContainer.java",
  "src/main/java/frc/robot/Constants.java",
  "src/main/java/frc/robot/subsystems/DriveSubsystem.java",
  "src/main/java/frc/robot/subsystems/IntakeSubsystem.java",
  "src/main/java/frc/robot/subsystems/ShooterSubsystem.java",
  "README-實機調整.md",
];

console.log("\n== 無學員程式：骨架完整 ==");
{
  const files = buildWpilibProjectFiles({}, "測試學員");
  const map = byPath(files);
  for (const p of REQUIRED_PATHS) check("存在 " + p, map.has(p));
  check("build.gradle 為 GradleRIO 2026", /edu\.wpi\.first\.GradleRIO' version '2026\./.test(map.get("build.gradle")));
  check("build.gradle 主類別 frc.robot.Main", map.get("build.gradle").includes("frc.robot.Main"));
  check("settings.gradle 含 frcmaven", map.get("settings.gradle").includes("frcmaven.wpi.edu"));
  const vendor = JSON.parse(map.get("vendordeps/REVLib.json"));
  check("REVLib.json 可解析且為 2026 版", vendor.name === "REVLib" && vendor.version.startsWith("2026."));
  check("REVLib javaDependencies 指向 maven.revrobotics.com", vendor.mavenUrls.includes("https://maven.revrobotics.com/"));
  const prefs = JSON.parse(map.get(".wpilib/wpilib_preferences.json"));
  check("wpilib_preferences 隊號 7526 / 2026", prefs.teamNumber === 7526 && prefs.projectYear === "2026");
  check("Robot.java TimedRobot + CommandScheduler",
    map.get("src/main/java/frc/robot/Robot.java").includes("extends TimedRobot") &&
    map.get("src/main/java/frc/robot/Robot.java").includes("CommandScheduler.getInstance().run()"));
  check("Main.java RobotBase.startRobot",
    map.get("src/main/java/frc/robot/Main.java").includes("RobotBase.startRobot(Robot::new)"));
  const container = map.get("src/main/java/frc/robot/RobotContainer.java");
  check("RobotContainer 建立三子系統 + CommandXboxController",
    container.includes("new DriveSubsystem()") &&
    container.includes("new IntakeSubsystem()") &&
    container.includes("new ShooterSubsystem()") &&
    container.includes("new CommandXboxController(0)"));
  check("RobotContainer 有預設指令與綁定骨架",
    container.includes("setDefaultCommand") && container.includes("whileTrue"));
  check("骨架子系統標 TODO 且用真 API 寫法（MotorType / getDouble 預設值）",
    map.get("src/main/java/frc/robot/subsystems/DriveSubsystem.java").includes("MotorType.kBrushless") &&
    map.get("src/main/java/frc/robot/subsystems/ShooterSubsystem.java").includes("getDouble(0.0)"));
  const readme = map.get("README-實機調整.md");
  for (const kw of ["CAN ID", "馬達型號", "感測器接線", "陀螺儀", "Limelight", "roboRIO", "測試學員"]) {
    check("README 含「" + kw + "」", readme.includes(kw));
  }
  check("路徑無重複", new Set(files.map((f) => f.path)).size === files.length);
  check("所有 content 為字串", files.every((f) => typeof f.content === "string"));
}

console.log("\n== 學員程式嵌入與同名去重 ==");
{
  const driveV1 = [
    "package frc.robot.subsystems;",
    "import edu.wpi.first.wpilibj2.command.SubsystemBase;",
    "public class DriveSubsystem extends SubsystemBase {",
    "  // DRIVE_V1_MARKER",
    "}",
  ].join("\n");
  const driveV2 = [
    "package wrong.pkg;",
    "import edu.wpi.first.wpilibj2.command.SubsystemBase;",
    "public class DriveSubsystem extends SubsystemBase {",
    "  // DRIVE_V2_MARKER",
    "  public void arcadeDrive(double x, double z) {}",
    "}",
  ].join("\n");
  const shooter = [
    "package frc.robot.subsystems;",
    "public class ShooterSubsystem extends edu.wpi.first.wpilibj2.command.SubsystemBase {",
    "  // SHOOTER_MARKER",
    "}",
  ].join("\n");
  const fragment = "double integral = 0;\ndouble calculate(double t) { return t; }";
  const files = buildWpilibProjectFiles(
    {
      "wpilib-2": driveV1,
      "sensors-2": driveV2,
      "ir-1": shooter,
      "git-2": fragment,
      "ir-4": "   ",
    },
    "小明",
  );
  const map = byPath(files);
  const drive = map.get("src/main/java/frc/robot/subsystems/DriveSubsystem.java");
  check("同名類別取最後一課版本", drive.includes("DRIVE_V2_MARKER") && !drive.includes("DRIVE_V1_MARKER"));
  check("package 正規化為 frc.robot.subsystems",
    drive.includes("package frc.robot.subsystems;") && !drive.includes("wrong.pkg"));
  check("學員程式本體逐字保留", drive.includes("public void arcadeDrive(double x, double z) {}"));
  const history = map.get("docs/student-history/wpilib-2-DriveSubsystem.java.txt");
  check("較早版本存入 history 且原文保留", !!history && history.includes("DRIVE_V1_MARKER"));
  check("Shooter 學員版嵌入",
    map.get("src/main/java/frc/robot/subsystems/ShooterSubsystem.java").includes("SHOOTER_MARKER"));
  check("缺課子系統仍有骨架（Intake）",
    map.get("src/main/java/frc/robot/subsystems/IntakeSubsystem.java").includes("TODO"));
  const fragPath = [...map.keys()].find((p) => p.includes("Git2Program.java"));
  check("無 class 片段包成 Git2Program", !!fragPath && map.get(fragPath).includes("double calculate(double t)"));
  check("README 列出嵌入來源與 history",
    map.get("README-實機調整.md").includes("sensors-2") &&
    map.get("README-實機調整.md").includes("docs/student-history/wpilib-2-DriveSubsystem.java.txt"));
  check("空白程式不產生檔案", ![...map.keys()].some((p) => p.includes("ir-4")));
}

console.log("\n== 學員 RobotContainer 優先 ==");
{
  const files = buildWpilibProjectFiles({
    "git-2": "package frc.robot;\npublic class RobotContainer {\n  // MY_CONTAINER\n}",
  });
  const map = byPath(files);
  check("使用學員 RobotContainer",
    map.get("src/main/java/frc/robot/RobotContainer.java").includes("MY_CONTAINER"));
  check("核心子系統骨架仍補齊",
    map.has("src/main/java/frc/robot/subsystems/DriveSubsystem.java"));
}

console.log("\n== zip 結構（手動解析 + CRC） ==");
function parseZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  // EOCD 在最後 22 bytes（無 comment）
  const eocd = bytes.length - 22;
  if (view.getUint32(eocd, true) !== 0x06054b50) throw new Error("EOCD signature 不符");
  const count = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (centralOffset + centralSize !== eocd) throw new Error("central directory 範圍不符");
  const entries = [];
  let pos = centralOffset;
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(pos, true) !== 0x02014b50) throw new Error("central signature 不符 @" + pos);
    const flags = view.getUint16(pos + 8, true);
    const method = view.getUint16(pos + 10, true);
    const crc = view.getUint32(pos + 16, true);
    const size = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    // 回到 local header 取資料
    if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("local signature 不符 " + name);
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const data = bytes.subarray(dataStart, dataStart + size);
    entries.push({ name, flags, method, crc, size, data, text: decoder.decode(data) });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
{
  const files = buildWpilibProjectFiles(
    { "wpilib-2": "package frc.robot.subsystems;\npublic class DriveSubsystem {}\n" },
    "小明",
  );
  const bytes = buildZipBytes(files);
  check("zip magic PK\\x03\\x04", bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4);
  const entries = parseZip(bytes);
  check("zip 檔案數與清單一致", entries.length === files.length, entries.length + " files");
  check("zip 路徑集合與清單一致",
    JSON.stringify(entries.map((e) => e.name).sort()) ===
      JSON.stringify(files.map((f) => f.path).sort()));
  check("中文檔名正確解碼", entries.some((e) => e.name === "README-實機調整.md"));
  check("UTF-8 flag 已設定", entries.every((e) => (e.flags & 0x0800) !== 0));
  check("store-only（method 0）", entries.every((e) => e.method === 0));
  const map = byPath(files);
  const bytesMap = new Map(files.map((f) => [f.path, f.bytes]));
  check("每檔內容逐字一致且 CRC 正確",
    entries.every((e) => {
      const raw = bytesMap.get(e.name);
      const same = raw
        ? e.data.length === raw.length && e.data.every((b, i) => b === raw[i])
        : e.text === map.get(e.name);
      return same && crc32(e.data) === e.crc;
    }));
  check("gradlew 在 zip 標記執行權限",
    files.find((f) => f.path === "gradlew")?.executable === true);
  check("crc32 已知值（\"123456789\" = 0xCBF43926）",
    crc32(new TextEncoder().encode("123456789")) === 0xcbf43926);
  const empty = parseZip(buildZipBytes([]));
  check("空清單 zip 可解析（0 檔）", empty.length === 0);
}

console.log("\n== RobotProgram 整合模式：不重複實例化子系統 ==");
{
  const sub = (cls, marker) =>
    "package frc.robot.subsystems;\nimport edu.wpi.first.wpilibj2.command.SubsystemBase;\n" +
    "public class " + cls + " extends SubsystemBase { // " + marker + "\n}\n";
  const files = buildWpilibProjectFiles({
    "sensors-2": sub("DriveSubsystem", "DRIVE_MARKER"),
    "command-2": sub("IntakeSubsystem", "INTAKE_MARKER"),
    "command-3": sub("ShooterSubsystem", "SHOOTER_MARKER"),
    "ir-4": sub("RobotProgram", "FULL_MATCH_MARKER"),
  }, "測試學員");
  const map = byPath(files);
  const container = map.get("src/main/java/frc/robot/RobotContainer.java");
  check("RobotContainer 只實例化 RobotProgram",
    container.includes("new RobotProgram()") &&
    !container.includes("new DriveSubsystem()") &&
    !container.includes("new IntakeSubsystem()") &&
    !container.includes("new ShooterSubsystem()"));
  check("子系統檔仍保留學員原文",
    map.get("src/main/java/frc/robot/subsystems/DriveSubsystem.java").includes("DRIVE_MARKER") &&
    map.get("src/main/java/frc/robot/subsystems/RobotProgram.java").includes("FULL_MATCH_MARKER"));
  check("README 說明整合程式模式",
    map.get("README-實機調整.md").includes("整合程式模式"));
  check("Constants 含 CAN ID 與換算常數",
    map.get("src/main/java/frc/robot/Constants.java").includes("FLYWHEEL_CAN_ID = 5") &&
    map.get("src/main/java/frc/robot/Constants.java").includes("METERS_PER_TICK"));
  check("README 列尚未通過課次",
    map.get("README-實機調整.md").includes("尚未通過驗收的課次") &&
    map.get("README-實機調整.md").includes("`wpilib-2`"));
  const noProgram = byPath(buildWpilibProjectFiles({
    "sensors-2": sub("DriveSubsystem", "DRIVE_MARKER"),
  }, "測試學員"));
  const c2 = noProgram.get("src/main/java/frc/robot/RobotContainer.java");
  check("無 RobotProgram 時照常實例化三子系統",
    c2.includes("new DriveSubsystem()") && c2.includes("new IntakeSubsystem()") &&
    c2.includes("new ShooterSubsystem()"));
}

console.log("\n結果：" + passed + " 通過、" + failed + " 失敗");
if (failed > 0) {
  console.log("失敗項目：" + failures.join("；"));
  process.exit(1);
}
