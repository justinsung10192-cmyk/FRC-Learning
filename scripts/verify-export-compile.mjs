// 匯出真編譯驗證（2026-12-19 階段 5）：全零件參考解組裝匯出專案，
// 以真 WPILib 2026.2.2 + REVLib 2026.0.5 jar 用 javac 編譯。
// 驗證兩層：(1) 19 課參考解逐一 javac；(2) buildWpilibProjectFiles
// 組裝後的全部 .java 一起 javac。GradleRIO 完整 build/deploy 不在此
// 驗證範圍（課程環境無 GradleRIO 工具鏈，誠實標示）。
// 前置：jar 在 ~/workspace/tools/wpilib-jars/、JDK 在
// ~/workspace/tools/jdk-21.0.13.1+2/（同 server/compat/check-compat.sh，
// 可用 WPILIB_JARS / JAVA_HOME 覆寫）。缺前置時明確報 skip 並 exit 2。
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { HARNESS_STARTERS } from "../src/data/harness-starters.ts";
import { buildWpilibProjectFiles, WPILIB_LESSON_ORDER } from "../src/lib/wpilib-export.ts";

// 每課參考解 periodic 本體（依 starter 欄位/API，與模擬驗收同邏輯量級）。
const BODIES = {
  "wpilib-2": `
    double distance = SmartDashboard.getNumber("DistanceToTarget", 0);
    double speed = SmartDashboard.getNumber("Speed", 0);
    double power = MathUtil.clamp(distance * 0.55 - speed * 0.12, -0.85, 0.85);
    drive.arcadeDrive(power, 0, false);`,
  "wpilib-3": `
    double y = MathUtil.applyDeadband(-controller.getLeftY(), 0.05);
    double x = MathUtil.applyDeadband(controller.getRightX(), 0.05);
    drive.arcadeDrive(y, x, true);`,
  "sensors-1": `
    double target = SmartDashboard.getNumber("TargetMeters", 2.5);
    double traveled = encoder.get() * Math.PI * 0.1524 / (2048 * 8.45);
    double power = MathUtil.clamp((target - traveled) * 0.8, -0.7, 0.7);
    drive.arcadeDrive(power, 0, false);`,
  "sensors-3": `
    double target = SmartDashboard.getNumber("TargetAngle", 0);
    double error = target - gyro.getAngle();
    while (error > 180) error -= 360;
    while (error < -180) error += 360;
    drive.arcadeDrive(0, MathUtil.clamp(error * 0.02, -0.6, 0.6), false);`,
  "sensors-2": `
    double target = SmartDashboard.getNumber("TargetMeters", 4);
    double error = target - encoder.getDistance();
    integral = MathUtil.clamp(integral + error * 0.02, -1, 1);
    double power = MathUtil.clamp(0.35 * error + 0.08 * integral, -0.85, 0.85);
    drive.arcadeDrive(power, 0, false);`,
  "ir-3": `
    boolean hasBall = hasBallSensor.get();
    intakeMotor.set(hasBall ? 0 : 0.8);
    indexerMotor.set(hasBall ? 0 : 0.5);
    drive.arcadeDrive(0, 0, false);`,
  "command-1": `
    boolean now = incomingSensor.get();
    if (now && !prevSensor && ballCount < 5) ballCount++;
    prevSensor = now;
    boolean full = ballCount >= 5;
    intakeMotor.set(full ? 0 : 0.8);
    indexerMotor.set(full ? 0 : 0.6);`,
  "command-2": `
    if (state == 0) state = 1;
    if (state == 1 && hasBallAtIntakeSensor.get()) state = 2;
    if (state == 2 && sensorA.get()) { ballCount++; state = ballCount >= 5 ? 3 : 1; }
    intakeMotor.set(state == 1 ? 0.8 : 0);
    indexerMotor.set(state == 2 ? 0.7 : 0);`,
  "ir-1": `
    double target = SmartDashboard.getNumber("TargetRpm", 3500);
    double error = target - flywheelMotor.getEncoder().getVelocity();
    integral = MathUtil.clamp(integral + error * 0.02, -200, 200);
    flywheelMotor.setVoltage(MathUtil.clamp(target / 473 + error * 0.004 + integral * 0.00001, 0, 12));
    indexerMotor.set(0);`,
  "command-3": `
    double target = SmartDashboard.getNumber("TargetRpm", 3500);
    double balls = SmartDashboard.getNumber("BallsRemaining", 0);
    double error = target - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(target / 473 + error * 0.004, 0, 12));
    indexerMotor.set(Math.abs(error) <= 50 && balls > 0 ? 0.8 : 0);`,
  "sensors-4": `
    double tv = limelight.getEntry("tv").getDouble(0);
    double tx = limelight.getEntry("tx").getDouble(0);
    double error = 3500 - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));
    drive.arcadeDrive(0, tv > 0.5 ? MathUtil.clamp(-tx * 0.04, -0.6, 0.6) : 0, false);
    indexerMotor.set(tv > 0.5 && Math.abs(tx) < 0.7 && Math.abs(error) <= 50 ? 0.8 : 0);`,
  "ir-2": `
    double distanceM = SmartDashboard.getNumber("DistanceM", 0);
    double targetRpm = MathUtil.clamp(2200 + 400 * distanceM, 2000, 5000);
    double tx = limelight.getEntry("tx").getDouble(0);
    double error = targetRpm - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(targetRpm / 473 + error * 0.004, 0, 12));
    drive.arcadeDrive(0, MathUtil.clamp(-tx * 0.04, -0.6, 0.6), false);
    indexerMotor.set(Math.abs(tx) < 0.7 && Math.abs(error) <= 50 ? 0.8 : 0);`,
  "wpilib-1": `
    double waypoint = SmartDashboard.getNumber("WaypointIndex", 0);
    double distance = SmartDashboard.getNumber("Distance", 0);
    double headingError = SmartDashboard.getNumber("HeadingError", 0);
    double balls = SmartDashboard.getNumber("BallsStored", 0);
    double error = 3500 - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));
    if (waypoint == 0 || waypoint == 2) {
      double throttle = MathUtil.clamp(distance * 0.45, 0, 0.75);
      if (Math.abs(headingError) > 25) throttle = Math.min(throttle, 0.15);
      drive.arcadeDrive(throttle, MathUtil.clamp(headingError * 0.02, -0.6, 0.6), false);
      intakeMotor.set(waypoint == 2 ? 0.8 : 0);
      indexerMotor.set(0);
    } else if (waypoint == 1) {
      drive.arcadeDrive(0, 0, false);
      intakeMotor.set(0);
      indexerMotor.set(Math.abs(error) <= 50 && balls > 0 ? 0.8 : 0);
    } else {
      drive.arcadeDrive(0, 0, false);
      intakeMotor.set(0);
      indexerMotor.set(0);
    }`,
  "git-2": `
    if (state == 0 && controller.getAButton()) state = 1;
    if (state == 1 && hasBallSensor.get()) state = 2;
    if (state == 2 && controller.getBButton()) state = 3;
    double tx = limelight.getEntry("tx").getDouble(0);
    double error = 3500 - flywheelMotor.getEncoder().getVelocity();
    if (state == 1) {
      intakeMotor.set(0.8);
      indexerMotor.set(0.8);
    } else if (state == 3) {
      intakeMotor.set(0);
      drive.arcadeDrive(0, MathUtil.clamp(-tx * 0.04, -0.6, 0.6), false);
      flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));
      indexerMotor.set(Math.abs(tx) < 0.7 && Math.abs(error) <= 50 ? 0.8 : 0);
    } else {
      intakeMotor.set(0);
      indexerMotor.set(0);
    }`,
  "ir-4": `
    double waypoint = SmartDashboard.getNumber("WaypointIndex", 0);
    double distance = SmartDashboard.getNumber("Distance", 0);
    double headingError = SmartDashboard.getNumber("HeadingError", 0);
    double balls = SmartDashboard.getNumber("BallsStored", 0);
    if (waypoint != lastWaypoint) { shootLatch = false; lastWaypoint = waypoint; }
    if (controller.getBButton()) shootLatch = true;
    double tx = limelight.getEntry("tx").getDouble(0);
    double error = 3500 - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));
    if (waypoint == 0 || waypoint == 2 || waypoint == 4) {
      double throttle = MathUtil.clamp(distance * 0.45, 0, 0.75);
      if (Math.abs(headingError) > 25) throttle = Math.min(throttle, 0.15);
      drive.arcadeDrive(throttle, MathUtil.clamp(headingError * 0.02, -0.6, 0.6), false);
      boolean collect = waypoint == 2 || waypoint == 4;
      intakeMotor.set(collect ? 0.8 : 0);
      indexerMotor.set(collect ? 0.8 : 0);
    } else if (waypoint == 1 || waypoint == 3 || waypoint == 5) {
      drive.arcadeDrive(0, MathUtil.clamp(-tx * 0.04, -0.6, 0.6), false);
      intakeMotor.set(0);
      boolean allowed = waypoint == 1 || shootLatch;
      indexerMotor.set(allowed && Math.abs(tx) < 0.7 && Math.abs(error) <= 50 && balls > 0 ? 0.8 : 0);
    } else {
      drive.arcadeDrive(0, 0, false);
      intakeMotor.set(0);
      indexerMotor.set(0);
    }`,
  "router-1": `
    double rotations = SmartDashboard.getNumber("Rotations", 0);
    double targetColor = SmartDashboard.getNumber("TargetColor", -1);
    Color seen = colorSensor.getColor();
    double power = targetColor < 0
        ? (rotations < 2.6 ? 0.55 : rotations < 3.05 ? 0.18 : 0)
        : 0.16;
    if (seen.red > 0.9 && targetColor >= 0) power = 0;
    routerMotor.set(MathUtil.clamp(power, -1, 1));`,
  "climber-1": `
    double heightM = SmartDashboard.getNumber("HeightM", 0);
    if (state == 0) { armMotor.set(0.7); state = 1; }
    double power = heightM < 1.0 ? 0.55 : heightM < 1.18 ? 0.35 : 0.22;
    leftWinchMotor.set(power);
    rightWinchMotor.set(power);`,
  "vision-2": `
    double tv = limelight.getEntry("tv").getDouble(0);
    double tx = limelight.getEntry("tx").getDouble(0);
    double ty = limelight.getEntry("ty").getDouble(0);
    double targetRpm = 3500;
    if (tv > 0.5) {
      double distance = 2.0 / Math.tan(Math.toRadians(25 + ty));
      targetRpm = MathUtil.clamp(2200 + 400 * distance, 2000, 5000);
    }
    double error = targetRpm - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(targetRpm / 473 + error * 0.004, 0, 12));
    drive.arcadeDrive(0, tv > 0.5 ? MathUtil.clamp(-tx * 0.04, -0.6, 0.6) : 0, false);
    indexerMotor.set(tv > 0.5 && Math.abs(tx) < 0.7 && Math.abs(error) <= 50 ? 0.8 : 0);`,
  "turret-1": `
    double tx = limelight.getEntry("tx").getDouble(0);
    double angle = SmartDashboard.getNumber("TurretAngle", 0);
    double power = MathUtil.clamp(-tx * 0.02, -0.5, 0.5);
    if (angle > 115 && power > 0) power = 0;
    if (angle < -115 && power < 0) power = 0;
    turretMotor.set(power);
    double error = 3500 - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));
    indexerMotor.set(Math.abs(tx) < 0.7 && Math.abs(error) <= 50 ? 0.8 : 0);`,
};

// starter 缺的狀態欄位（參考解補上，學員寫法同理）。
const EXTRA_FIELDS = {
  "command-1": "  private boolean prevSensor = false;\n  private int ballCount = 0;\n",
  "command-2": "  private int state = 0;\n  private int ballCount = 0;\n",
};

export function referenceSolution(lessonId) {
  const starter = HARNESS_STARTERS[lessonId];
  if (!starter || !BODIES[lessonId]) throw new Error(`缺參考解 ${lessonId}`);
  const fields = EXTRA_FIELDS[lessonId] ?? "";
  // starter periodic 本體只有 TODO 註解，整段換成參考解本體。
  return starter.replace(
    /(@Override\s*\n\s*public void periodic\(\) \{)[\s\S]*?(\n\s*\}\s*\n\})/,
    `$1${BODIES[lessonId]}$2`,
  ).replace(/(\n\s*@Override\s*\n\s*public void periodic)/, `\n${fields}$1`);
}

const jarsDir = process.env.WPILIB_JARS || join(homedir(), "workspace/tools/wpilib-jars");
const javac = process.env.JAVA_HOME
  ? join(process.env.JAVA_HOME, "bin/javac")
  : join(homedir(), "workspace/tools/jdk-21.0.13.1+2/bin/javac");
if (!existsSync(javac) || !existsSync(jarsDir)) {
  console.error(`SKIP: 缺 javac（${javac}）或 jars（${jarsDir}），未驗證編譯`);
  process.exit(2);
}
const jars = readdirSync(jarsDir).filter((f) => f.endsWith(".jar")).map((f) => join(jarsDir, f));
const cp = jars.join(":");
console.log(`javac: ${javac}\njars: ${jars.length} 支`);

const work = join(tmpdir(), `frc7526-export-verify-${process.pid}`);
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
try {
  // (1) 19 課參考解逐一編譯
  const codes = {};
  for (const lessonId of WPILIB_LESSON_ORDER) {
    codes[lessonId] = referenceSolution(lessonId);
    const cls = codes[lessonId].match(/public class (\w+)/)[1];
    const dir = join(work, "single", lessonId, "frc/robot/subsystems");
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${cls}.java`);
    writeFileSync(file, codes[lessonId]);
    execFileSync(javac, ["-encoding", "UTF-8", "-cp", cp, "-d", join(work, "out-single", lessonId), file],
      { stdio: "pipe" });
    console.log(`ok - 參考解 ${lessonId} (${cls}) javac 通過`);
  }
  // (2) 組裝匯出專案全部 .java 一起編譯
  const files = buildWpilibProjectFiles(codes, "驗證學員");
  const javaFiles = [];
  for (const f of files) {
    const dest = join(work, "project", f.path);
    mkdirSync(join(dest, ".."), { recursive: true });
    writeFileSync(dest, f.bytes ? Buffer.from(f.bytes) : f.content);
    if (f.path.endsWith(".java")) javaFiles.push(dest);
  }
  execFileSync(javac, ["-encoding", "UTF-8", "-cp", cp, "-d", join(work, "out-project"), ...javaFiles],
    { stdio: "pipe" });
  const readme = files.find((f) => f.path === "README-實機調整.md").content;
  for (const kw of ["新序 33 ir-4a", "新序 34 ir-4", "CAN ID", "情境注入"])
    if (!readme.includes(kw)) throw new Error(`README 缺 ${kw}`);
  console.log(`ok - 組裝專案 ${files.length} 檔、${javaFiles.length} 支 .java javac 全部通過`);
  console.log("注意：GradleRIO 完整 build/deploy 未在此驗證（無工具鏈），首次用 WPILib VS Code build。");
} finally {
  rmSync(work, { recursive: true, force: true });
}
