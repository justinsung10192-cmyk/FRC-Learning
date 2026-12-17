// 模擬「寫程式控制」測試：Java 子集轉換器/白名單、Worker 隔離與無限迴圈中斷、
// 課 6-24 模擬驗收任務（ROBOT_TASKS 19 課）starter 簽名與未填不通過。
// 每課參考解通過／典型錯誤不通過由 scripts/test-robot-course.mjs 覆蓋。
// 用法：node scripts/test-sim-code.mjs
import { Worker } from "node:worker_threads";
import { ROBOT_TASKS, ROBOT_TASK_ORDER, ROBOT_TICK_SEC } from "../src/lib/robot-sim.ts";
import {
  SIM_CODE_TASKS,
  buildSimCodeWorkerSource,
  transpileStudentJava
} from "../src/lib/sim-code.ts";

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; failures.push(name); console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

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
  // 課 6-20 共 15 個驗收任務，starter 都要能通過轉換且參數/欄位齊全
  check("ROBOT_TASKS 共 19 課", Object.keys(ROBOT_TASKS).length === 19 && ROBOT_TASK_ORDER.length === 19);
  for (const lessonId of ROBOT_TASK_ORDER) {
    const task = ROBOT_TASKS[lessonId];
    const { params, fields } = transpileStudentJava(task.starter);
    const okParams = params.join(",") === task.sensorNames.join(",");
    const okFields = task.outputFields.every((f) => fields.includes(f));
    check(lessonId + " starter 可轉換且簽名正確", okParams && okFields,
      "params=" + params.join(",") + " fields=" + fields.join(","));
  }
}

console.log("\n== Worker 隔離與無限迴圈中斷 ==");
{
  // 網路/逃逸入口中和（比照 harness-fallback）：先綁定 postMessage 再清全域，
  // 學員程式即使繞過白名單也拿不到 fetch/importScripts 等入口。
  const src = buildSimCodeWorkerSource("return { calculate: function(){ return 0; }, snapshot: function(){ return {}; } };");
  check("Worker 原始碼不使用 eval/new Function（CSP 相容）",
    !/new Function|\beval\s*\(/.test(src));
  check("Worker 先綁定 postMessage 再中和網路全域",
    src.indexOf("self.postMessage.bind(self)") >= 0 &&
    src.indexOf("self.postMessage.bind(self)") < src.indexOf("Object.defineProperty(self, k"));
  for (const k of ["fetch", "importScripts", "XMLHttpRequest", "WebSocket", "Worker", "EventSource"]) {
    check("Worker 中和全域 " + k, src.includes('"' + k + '"'));
  }
  check("Worker 回訊息走已綁定的 __post", (src.match(/__post\(\{/g) || []).length === 3);
}
async function workerRoundTrip(js, inputs, timeoutMs) {
  // 用 node worker_threads 跑與瀏覽器相同的 Worker 原始碼（self/postMessage shim）。
  const shim = `
    const { parentPort } = require("node:worker_threads");
    globalThis.self = globalThis;
    globalThis.postMessage = (m) => parentPort.postMessage(m);
    parentPort.on("message", (m) => { if (globalThis.onmessage) globalThis.onmessage({ data: m }); });
  `;
  const worker = new Worker(shim + buildSimCodeWorkerSource(js), { eval: true });
  const waitFor = (pred) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    const onMsg = (m) => { if (pred(m)) { clearTimeout(timer); worker.off("message", onMsg); resolve(m); } };
    worker.on("message", onMsg);
    // 嵌入式原始碼語法錯誤 -> worker error 事件（瀏覽器走 onerror）
    worker.once("error", (err) => { clearTimeout(timer); resolve({ type: "error", message: String(err && err.message ? err.message : err) }); });
  });
  try {
    worker.postMessage({ type: "init" });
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

console.log("\n== 課 6-20 模擬驗收：starter（未填）達不成 ==");
function runTask(task, source) {
  const { student } = compile(source);
  const state = task.create();
  const maxTicks = Math.ceil(task.timeoutSec / ROBOT_TICK_SEC) + 50;
  let result = { done: false, passed: false, message: "超過測試 tick 上限" };
  let ticks = 0;
  while (ticks < maxTicks) {
    const sensors = state.sensors();
    const inputs = task.sensorNames.map((n) => sensors[n] ?? 0);
    student.calculate(...inputs);
    const fields = student.snapshot();
    const output = {};
    for (const f of task.outputFields) output[f] = fields[f] ?? 0;
    result = state.step(output);
    ticks += 1;
    if (result.done) break;
  }
  return { ...result, ticks };
}
for (const lessonId of ROBOT_TASK_ORDER) {
  const task = ROBOT_TASKS[lessonId];
  const starter = runTask(task, task.starter);
  check(lessonId + " starter（未填）達不成", starter.done && !starter.passed, starter.message);
  // 全零輸出（什麼都不做）也必須不通過，避免空白程式蒙混
  const zeroFields = task.outputFields.map((f) => "double " + f + " = 0;").join(" ");
  const zeroSrc = zeroFields + " double calculate(" +
    task.sensorNames.map((n) => "double " + n).join(", ") + ") { return 0; }";
  const zero = runTask(task, zeroSrc);
  check(lessonId + " 全零輸出達不成", zero.done && !zero.passed, zero.message);
}

console.log("\n== 五種模擬寫程式任務（SIM_CODE_TASKS）starter 簽名 ==");
for (const type of ["chassis", "flywheel", "autonomous", "shooter", "limelight"]) {
  const task = SIM_CODE_TASKS[type];
  const { params, fields } = transpileStudentJava(task.starter);
  check(type + " starter 參數=感測器順序", params.join(",") === task.sensorNames.join(","));
  check(type + " starter 含輸出欄位",
    (task.outputFields || []).every((f) => fields.includes(f)));
}

console.log("\n================ 結果 ================");
console.log("通過 " + passed + " 項，失敗 " + failed + " 項");
if (failed > 0) {
  console.log("失敗項目：" + failures.join("、"));
  process.exit(1);
}
console.log("ALL SIM CODE TESTS PASSED");
