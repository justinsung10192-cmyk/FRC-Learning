// 模擬「寫程式控制」測試：Java 子集轉換器/白名單、Worker 隔離與無限迴圈中斷、
// 5 個模擬以參考控制程式達成目標、寫錯程式達不成。
// 用法：node scripts/test-sim-code.mjs
import { Worker } from "node:worker_threads";
import { createSimulation } from "../src/lib/simulations.ts";
import {
  SIM_CODE_TASKS,
  SIM_CODE_WORKER_SOURCE,
  transpileStudentJava
} from "../src/lib/sim-code.ts";

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; failures.push(name); console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

// ---- 假 Canvas / window（與 test-fixes 相同做法）----
function fakeCanvas() {
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  return { width: 640, height: 280, getContext: () => ctx };
}
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.window = { addEventListener: () => {}, removeEventListener: () => {} };

function compile(source) {
  const { js, params, fields } = transpileStudentJava(source);
  const student = new Function(js)();
  return { student, params, fields };
}

console.log("\n== 轉換器與白名單 ==");
{
  const { student, params, fields } = compile(`
    double integral = 0;
    double calculate(double targetRpm, double currentRpm) {
      double error = targetRpm - currentRpm;
      integral += error * 0.02;
      return targetRpm / 473 + 0.002 * error + 0.00005 * integral;
    }`);
  check("正確程式可編譯", typeof student.calculate === "function");
  check("參數解析", params.join(",") === "targetRpm,currentRpm");
  check("欄位解析", fields.join(",") === "integral");
  const v1 = student.calculate(3500, 0);
  const snap1 = student.snapshot().integral;
  student.calculate(3500, 0);
  const snap2 = student.snapshot().integral;
  check("狀態跨 tick 保存（integral 累積）", snap1 === 70 && snap2 === 140, snap1 + " -> " + snap2);
  check("回傳值合理", v1 > 12, v1.toFixed(2) + " V（未夾取）");
}
for (const [name, src] of [
  ["fetch", `double calculate(double x) { return fetch(x); }`],
  ["document", `double calculate(double x) { return document.title; }`],
  ["eval", `double calculate(double x) { return eval(x); }`],
  ["constructor 逃逸", `double calculate(double x) { return x.constructor; }`],
  ["__proto__", `double calculate(double x) { return x.__proto__; }`],
  ["陣列存取", `double calculate(double x) { return x[0]; }`],
  ["字串", `double calculate(double x) { return "hi"; }`],
  ["非 Math 點號存取", `double calculate(double x) { return x.abs; }`],
  ["setTimeout", `double calculate(double x) { setTimeout(x); return x; }`],
  ["缺 calculate", `double x = 1;`],
  ["欄位區放敘述", `double x = 1; x = 2; double calculate(double y) { return y; }`]
]) {
  let caught = false;
  try { transpileStudentJava(src); } catch { caught = true; }
  check("擋下：" + name, caught);
}
{
  let caught = false;
  try { compile(`double calculate(double x) { return x + ; }`); } catch { caught = true; }
  check("語法錯誤在編譯時報錯", caught);
}
{
  // starter 範本都要能通過轉換且參數/欄位齊全
  for (const type of Object.keys(SIM_CODE_TASKS)) {
    const task = SIM_CODE_TASKS[type];
    const { params, fields } = transpileStudentJava(task.starter);
    const okParams = params.length === task.sensorNames.length;
    const okFields = !task.outputFields || task.outputFields.every((f) => fields.includes(f));
    check(type + " 範本可轉換且簽名正確", okParams && okFields);
  }
}

console.log("\n== Worker 隔離與無限迴圈中斷 ==");
async function workerRoundTrip(js, inputs, timeoutMs) {
  // 用 node worker_threads 跑與瀏覽器相同的 Worker 原始碼（self/postMessage shim）。
  const shim = `
    const { parentPort } = require("node:worker_threads");
    globalThis.self = globalThis;
    globalThis.postMessage = (m) => parentPort.postMessage(m);
    parentPort.on("message", (m) => { if (globalThis.onmessage) globalThis.onmessage({ data: m }); });
  `;
  const worker = new Worker(shim + SIM_CODE_WORKER_SOURCE, { eval: true });
  const waitFor = (pred) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    const onMsg = (m) => { if (pred(m)) { clearTimeout(timer); worker.off("message", onMsg); resolve(m); } };
    worker.on("message", onMsg);
  });
  try {
    worker.postMessage({ type: "init", js });
    const ready = await waitFor((m) => m.type === "ready" || m.type === "error");
    if (ready.type === "error") return { error: ready.message };
    worker.postMessage({ type: "tick", id: 1, inputs });
    const out = await waitFor((m) => m.type === "output" || m.type === "error");
    return out;
  } finally {
    await worker.terminate();
  }
}
{
  const { js } = transpileStudentJava(`double calculate(double tx) { return tx * 0.04; }`);
  const out = await workerRoundTrip(js, [18], 2000);
  check("Worker 正常 tick 回傳", out.type === "output" && Math.abs(out.value - 0.72) < 1e-9);
}
{
  const { js } = transpileStudentJava(`double calculate(double x) { return x + ; }`);
  const out = await workerRoundTrip(js, [1], 2000);
  check("Worker 回報編譯錯誤", typeof out.error === "string" && out.error.length > 0, out.error);
}
{
  const { js } = transpileStudentJava(
    `double calculate(double x) { while (x > 0) { x = x + 1; } return x; }`
  );
  const started = Date.now();
  let timedOut = false;
  try { await workerRoundTrip(js, [1], 400); } catch { timedOut = true; }
  check("無限迴圈逾時且可 terminate 中斷", timedOut && Date.now() - started < 3000,
    "耗時 " + (Date.now() - started) + "ms");
}

console.log("\n== 5 個模擬：參考程式達成目標、寫錯達不成 ==");
const REFERENCES = {
  flywheel: `
    double integral = 0;
    double calculate(double targetRpm, double currentRpm) {
      double error = targetRpm - currentRpm;
      integral += error * 0.02;
      double voltage = targetRpm / 473 + 0.002 * error + 0.00005 * integral;
      if (voltage > 12) voltage = 12;
      if (voltage < 0) voltage = 0;
      return voltage;
    }`,
  chassis: `
    double throttle = 0;
    double turn = 0;
    double calculate(double distance, double headingError, double speed) {
      turn = headingError * 0.03;
      if (turn > 1) turn = 1;
      if (turn < -1) turn = -1;
      if (Math.abs(headingError) > 60) {
        throttle = 0;
      } else {
        throttle = distance / 200;
        if (throttle > 1) throttle = 1;
        if (throttle < 0) throttle = 0;
      }
      return 0;
    }`,
  autonomous: `
    double throttle = 0;
    double turn = 0;
    double calculate(double distance, double headingError, double waypointIndex) {
      turn = headingError * 0.04;
      if (turn > 1) turn = 1;
      if (turn < -1) turn = -1;
      if (Math.abs(headingError) > 70) {
        throttle = 0;
      } else {
        throttle = distance / 120;
        if (throttle > 1) throttle = 1;
        if (throttle < 0.25) throttle = 0.25;
      }
      return 0;
    }`,
  shooter: `
    double integral = 0;
    double shoot = 0;
    double calculate(double targetRpm, double currentRpm, double ballsRemaining) {
      double error = targetRpm - currentRpm;
      integral += error * 0.02;
      double voltage = targetRpm / 473 + 0.002 * error + 0.00005 * integral;
      if (voltage > 12) voltage = 12;
      if (voltage < 0) voltage = 0;
      if (Math.abs(error) < 50) { shoot = 1; } else { shoot = 0; }
      return voltage;
    }`,
  limelight: `
    double calculate(double tx) {
      if (Math.abs(tx) < 0.5) return 0;
      double turn = tx * 0.04;
      if (turn > 1) turn = 1;
      if (turn < -1) turn = -1;
      return turn;
    }`
};
const WRONG = {
  flywheel: `double calculate(double targetRpm, double currentRpm) {
    return 0.002 * (currentRpm - targetRpm); }`,
  chassis: `
    double throttle = 0; double turn = 0;
    double calculate(double distance, double headingError, double speed) {
      throttle = 0; turn = 0; return 0; }`,
  autonomous: `
    double throttle = 0; double turn = 0;
    double calculate(double distance, double headingError, double waypointIndex) {
      throttle = 0; turn = 0; return 0; }`,
  shooter: `
    double shoot = 0;
    double calculate(double targetRpm, double currentRpm, double ballsRemaining) {
      shoot = 1; return 12; }`,
  limelight: `double calculate(double tx) { return -0.04 * tx; }`
};

function runSim(type, source) {
  const sim = createSimulation(type, fakeCanvas(), { textContent: "" });
  const task = SIM_CODE_TASKS[type];
  const { student } = compile(source);
  let sensors = sim.codeReset();
  let ticks = 0;
  while (ticks < 5000) {
    const inputs = task.sensorNames.map((n) => sensors[n] ?? 0);
    const value = student.calculate(...inputs);
    const fields = student.snapshot();
    const res = sim.codeStep({ value, fields });
    sensors = res.sensors;
    ticks += 1;
    if (res.done) return { ...res, ticks };
  }
  return { done: false, success: false, detail: "超過測試 tick 上限", ticks };
}

for (const type of Object.keys(REFERENCES)) {
  const ref = runSim(type, REFERENCES[type]);
  check(type + " 參考程式達成目標", ref.success,
    ref.detail + "（" + (ref.ticks * 0.02).toFixed(1) + " 秒）");
  const wrong = runSim(type, WRONG[type]);
  check(type + " 寫錯程式達不成", wrong.done && !wrong.success, wrong.detail);
  const starter = runSim(type, SIM_CODE_TASKS[type].starter);
  check(type + " 範本（未填 待完成）達不成", starter.done && !starter.success, starter.detail);
}

console.log("\n================ 結果 ================");
console.log("通過 " + passed + " 項，失敗 " + failed + " 項");
if (failed > 0) {
  console.log("失敗項目：" + failures.join("、"));
  process.exit(1);
}
console.log("ALL SIM CODE TESTS PASSED");
