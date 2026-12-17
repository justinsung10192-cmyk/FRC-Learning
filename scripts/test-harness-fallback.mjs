// 瀏覽器備援執行器測試：15 課 reference 應通過、wrong 應不通過、
// alt（另一種正確寫法）應通過、starter（未填）應不通過；
// starters 產生檔與 server/harness/starters 逐字同步；
// 白名單擋逃逸寫法；Worker 來源可在 worker_threads 隔離執行。
// 用法：node scripts/test-harness-fallback.mjs
// 學員程式以 runHarnessFallbackInProcess 在本程序執行（Node 無瀏覽器
// Worker）；瀏覽器端 runHarnessFallback 走同一映射/判定、Worker 隔離，
// Worker 來源本身在下方以 node:worker_threads 驗證 init/tick 協定。
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { ROBOT_TASKS, ROBOT_TASK_ORDER } from "../src/lib/robot-sim.ts";
import {
  buildHarnessFallbackWorkerSource,
  HARNESS_STUDENT_PARAM_NAMES,
  runHarnessFallbackInProcess,
  transpileHarnessJava,
} from "../src/lib/harness-fallback.ts";
import {
  HARNESS_STARTERS,
  HARNESS_STARTER_ORDER,
} from "../src/data/harness-starters.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; failures.push(name); console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

console.log("\n== starters 單一來源同步 ==");
check("HARNESS_STARTER_ORDER 與 ROBOT_TASK_ORDER 一致",
  HARNESS_STARTER_ORDER.join(",") === ROBOT_TASK_ORDER.join(","));
for (const lessonId of ROBOT_TASK_ORDER) {
  const source = readFileSync(
    join(root, "server/harness/starters", lessonId + ".java"), "utf8");
  check(lessonId + " starter 產生檔與來源逐字同步",
    HARNESS_STARTERS[lessonId] === source);
  let transpileOk = false;
  let detail = "";
  try {
    const { className } = transpileHarnessJava(HARNESS_STARTERS[lessonId]);
    transpileOk = Boolean(className);
    detail = className;
  } catch (err) {
    detail = String(err && err.message ? err.message : err);
  }
  check(lessonId + " starter 可轉換（備援子集）", transpileOk, detail);
}

console.log("\n== 備援模式行為判題（reference 通過 / wrong 不通過 / alt 通過） ==");
for (const lessonId of ROBOT_TASK_ORDER) {
  const task = ROBOT_TASKS[lessonId];
  for (const [kind, expectPassed] of [
    ["reference", true],
    ["wrong", false],
    ["alt", true],
  ]) {
    const code = readFileSync(
      join(root, "server/harness/tests", lessonId, kind + ".java"), "utf8");
    const result = await runHarnessFallbackInProcess(task, code);
    const shapeOk =
      result.mode === "fallback" &&
      Array.isArray(result.assertions) && result.assertions.length > 0 &&
      Array.isArray(result.trajectory) && result.trajectory.length > 1 &&
      result.trajectory.every((f) =>
        ["t", "x", "y", "headingDeg", "ballsStored", "rpm", "tx", "score", "phase"]
          .every((k) => typeof f[k] === "number")) &&
      typeof result.dashboard === "object" &&
      Array.isArray(result.log);
    check(
      lessonId + " " + kind + (expectPassed ? " 通過" : " 不通過"),
      result.ok && result.passed === expectPassed && shapeOk,
      result.message +
        (result.compileError ? " | compileError: " + result.compileError : ""),
    );
  }
  const starterResult = await runHarnessFallbackInProcess(
    task, HARNESS_STARTERS[lessonId]);
  check(lessonId + " starter（未填）不通過",
    starterResult.ok && !starterResult.passed, starterResult.message);
}

console.log("\n== 白名單與不支援寫法（中文錯誤 + 伺服器提示） ==");
const starterHead = (body) => `
package frc.robot.subsystems;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  public void periodic() { ${body} }
}`;
for (const [name, code] of [
  ["fetch", starterHead("fetch(1);")],
  ["window", starterHead("window.alert(1);")],
  ["eval", starterHead("eval(1);")],
  ["constructor 逃逸", starterHead("leftMotor.constructor;")],
  ["陣列", starterHead("double[] gains = null;")],
  ["未知 API", starterHead("leftMotor.setSpeed(0.5);")],
  ["未知類別", starterHead("Units.metersToInches(1);")],
  ["java.util import", "import java.util.*;\n" + starterHead("")],
  ["calculate 舊版", "double calculate(double x) { return x; }"],
  ["未 extends SubsystemBase",
    "public class DriveSubsystem { public void periodic() {} }"],
]) {
  let message = "";
  try {
    transpileHarnessJava(code);
  } catch (err) {
    message = String(err && err.message ? err.message : err);
  }
  check("擋下：" + name, message.length > 0, message.slice(0, 80));
}
{
  // SmartDashboard put + System.out.println 進 dashboard/log。
  const code = `
package frc.robot.subsystems;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private int ticks = 0;
  public DriveSubsystem() { rightMotor.setInverted(true); }
  public void periodic() {
    ticks++;
    SmartDashboard.putNumber("MyTicks", ticks);
    if (ticks == 1) System.out.println("hello fallback");
    leftMotor.set(0);
    rightMotor.set(0);
  }
}`;
  const result = await runHarnessFallbackInProcess(ROBOT_TASKS["wpilib-2"], code);
  check("dashboard/log 收集 SmartDashboard.putNumber 與 System.out.println",
    result.dashboard.MyTicks > 0 && result.log.includes("hello fallback"),
    "MyTicks=" + result.dashboard.MyTicks + " log=" + JSON.stringify(result.log));
}

console.log("\n== Worker 來源隔離執行（node:worker_threads 模擬瀏覽器 Worker） ==");
{
  // 瀏覽器 Worker 全域是 self/postMessage/onmessage；Node 以 parentPort 橋接。
  const prelude = `
    const { parentPort } = require("node:worker_threads");
    globalThis.self = globalThis;
    self.postMessage = (msg) => parentPort.postMessage(msg);
    Object.defineProperty(globalThis, "onmessage", {
      set(fn) { parentPort.on("message", (data) => fn({ data })); },
      configurable: true,
    });
  `;
  const code = readFileSync(
    join(root, "server/harness/tests/wpilib-2/reference.java"), "utf8");
  const { js } = transpileHarnessJava(code);
  const workerSource = buildHarnessFallbackWorkerSource(js);
  check("Worker 原始碼不使用 eval/new Function（CSP script-src 'self' 相容）",
    !/new Function|\beval\s*\(/.test(workerSource));
  {
    // 參數遮蔽清單兩份必須同序：builder 匯出清單 vs runtime 內 paramNames。
    const srcText = readFileSync(join(root, "src/lib/harness-fallback.ts"), "utf8");
    const m = srcText.match(/var paramNames = \[([\s\S]*?)\];/);
    const runtimeNames = [...m[1].matchAll(/"([A-Za-z_$][\w$]*)"/g)].map((x) => x[1]);
    check("學員 factory 參數清單 builder/runtime 同序一致",
      runtimeNames.join(",") === HARNESS_STUDENT_PARAM_NAMES.join(","),
      runtimeNames.length + " vs " + HARNESS_STUDENT_PARAM_NAMES.length);
  }
  const worker = new Worker(prelude + workerSource, {
    eval: true,
  });
  try {
    const world = {
      timeSec: 0,
      dashboard: { TargetDistance: 3 },
      networkTables: {},
      digital: {},
      encoders: { 0: { ticks: 0, rateTicks: 0 } },
      gyro: { angle: 0, rate: 0 },
      axes: { 0: [0, 0, 0, 0, 0, 0] },
      buttons: { 0: new Array(16).fill(false) },
      motorEncoders: {},
    };
    const reply = (msg) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("worker 回覆逾時")), 5000);
      const onMessage = (data) => {
        clearTimeout(timer);
        worker.off("message", onMessage);
        resolve(data);
      };
      worker.on("message", onMessage);
      worker.postMessage(msg);
    });
    const ready = await reply({ type: "init", world });
    const output = await reply({ type: "tick", id: 1, world });
    check("Worker init/tick 協定與馬達輸出",
      ready.type === "ready" && output.type === "output" &&
        output.snapshot.motors["1"].value > 0 &&
        output.snapshot.motors["2"].inverted === true,
      JSON.stringify(output.snapshot && output.snapshot.motors));
  } finally {
    await worker.terminate();
  }
}

console.log("\n共 " + (passed + failed) + " 項，通過 " + passed +
  "、失敗 " + failed + (failures.length ? "：" + failures.join("；") : "") + "。");
if (failed) process.exit(1);
