// 機器人課程模擬驗收測試：每課參考解通過、典型錯誤程式不通過、
// starter 骨架不通過、介面（參數/欄位/感測器）齊全、draw 不拋錯。
// 用法：node scripts/test-robot-course.mjs
//
// Node 載入 TS 的方法（batch A1 確認）：本專案 Node >= 22.12，實際環境
// Node 24 內建型別剝離（type stripping），可直接 import .ts 檔，
// 不需 tsx/esbuild（esbuild 也不在 node_modules 頂層）。前提：
// robot-sim.ts / sim-code.ts 只用可剝離的型別語法（interface、型別註記），
// 不用 enum/namespace/參數屬性。既有 scripts/test-sim-code.mjs 已用同一方法。
// 學員程式在 Node 直接跑：transpileStudentJava 轉 JS 後 new Function 執行，
// 不經 Worker（Worker 隔離/無限迴圈由 test-sim-code.mjs 覆蓋）。
import { ROBOT_TASKS, ROBOT_TASK_ORDER, ROBOT_TICK_SEC } from "../src/lib/robot-sim.ts";
import { transpileStudentJava } from "../src/lib/sim-code.ts";
import { ROBOT_REFERENCE, ROBOT_ALTERNATIVE, ROBOT_WRONG, ROBOT_WRONG_DESCRIPTIONS } from "./robot-reference.mjs";
import { LESSONS } from "../src/data/robot-course.ts";
import { ROBOT_PROBLEMS } from "../worker/src/robot-problems.js";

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

// 逐 tick 驅動 task：sensors → calculate（依 sensorNames 順序）→
// snapshot 取 outputFields → step，直到 done 或超過 timeout 上限。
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
  return { ...result, ticks, state };
}

// 假 canvas ctx：所有方法回傳空函式、屬性可寫，驗證 draw 不拋錯。
function fakeCtx() {
  return new Proxy({}, {
    get: (_t, prop) => (prop === "canvas" ? { width: 640, height: 280 } : () => {}),
    set: () => true
  });
}

console.log("\n== 任務註冊與介面 ==");
check("ROBOT_TASK_ORDER 與 ROBOT_TASKS 一致",
  ROBOT_TASK_ORDER.every((id) => ROBOT_TASKS[id] && ROBOT_TASKS[id].lessonId === id) &&
  Object.keys(ROBOT_TASKS).length === ROBOT_TASK_ORDER.length,
  ROBOT_TASK_ORDER.join(", "));

for (const lessonId of ROBOT_TASK_ORDER) {
  const task = ROBOT_TASKS[lessonId];
  // starter 可轉換、參數順序與欄位齊全
  let starterOk = false;
  let starterDetail = "";
  try {
    const { params, fields } = transpileStudentJava(task.starter);
    starterOk = params.join(",") === task.sensorNames.join(",") &&
      task.outputFields.every((f) => fields.includes(f));
    starterDetail = "params=" + params.join(",") + " fields=" + fields.join(",");
  } catch (err) {
    starterDetail = String(err && err.message ? err.message : err);
  }
  check(lessonId + " starter 可轉換且簽名正確", starterOk, starterDetail);
  check(lessonId + " goal/apiDoc/hint/timeout 齊全",
    Boolean(task.goal && task.hint && task.apiDoc.length >= 3 && task.timeoutSec > 0));
  // sensors() 的 key 與 sensorNames 一致
  const state = task.create();
  const sensorKeys = Object.keys(state.sensors()).sort().join(",");
  check(lessonId + " sensors() 與 sensorNames 一致",
    sensorKeys === [...task.sensorNames].sort().join(","), sensorKeys);
  check(lessonId + " statusText 非空", typeof state.statusText() === "string" && state.statusText().length > 0);
  // draw 不拋錯（初始與跑幾 tick 後）
  let drawOk = true;
  try {
    state.draw(fakeCtx(), 640, 280);
    const zero = {};
    for (const f of task.outputFields) zero[f] = 0;
    for (let i = 0; i < 10; i++) state.step(zero);
    state.draw(fakeCtx(), 640, 280);
    state.draw(fakeCtx(), 320, 200);
  } catch (err) {
    drawOk = false;
    console.log("    draw 錯誤：" + (err && err.stack ? err.stack : err));
  }
  check(lessonId + " draw() 不拋錯", drawOk);
}

console.log("\n== 參考解通過 / 典型錯誤與 starter 不通過 ==");
for (const lessonId of ROBOT_TASK_ORDER) {
  const task = ROBOT_TASKS[lessonId];
  check(lessonId + " 有參考解、替代解與錯誤程式",
    typeof ROBOT_REFERENCE[lessonId] === "string" && typeof ROBOT_ALTERNATIVE[lessonId] === "string" && typeof ROBOT_WRONG[lessonId] === "string");
  if (!ROBOT_REFERENCE[lessonId] || !ROBOT_ALTERNATIVE[lessonId] || !ROBOT_WRONG[lessonId]) continue;

  const ref = runTask(task, ROBOT_REFERENCE[lessonId]);
  check(lessonId + " 參考解通過", ref.done && ref.passed,
    ref.message + "（" + (ref.ticks * ROBOT_TICK_SEC).toFixed(1) + " 秒，metrics=" +
    JSON.stringify(ref.metrics || {}) + "）");
  check(lessonId + " 參考解 metrics 含 timeSec",
    Boolean(ref.metrics && typeof ref.metrics.timeSec === "number"));

  const alt = runTask(task, ROBOT_ALTERNATIVE[lessonId]);
  check(lessonId + " 替代解（不同增益/策略）通過", alt.done && alt.passed, alt.message);

  const wrong = runTask(task, ROBOT_WRONG[lessonId]);
  check(lessonId + " 典型錯誤不通過（" + (ROBOT_WRONG_DESCRIPTIONS[lessonId] || "") + "）",
    wrong.done && !wrong.passed, wrong.message);

  const starter = runTask(task, task.starter);
  check(lessonId + " starter（未填 TODO）不通過", starter.done && !starter.passed, starter.message);
}


console.log("\n== 課 11-15 專項：額外典型錯誤不通過 ==");
// 每課再驗一種常見錯誤寫法（主錯誤程式在 robot-reference.mjs）。
const EXTRA_WRONG = {
  // 課 11：intake 符號寫反（吐球方向），吸不到球還把球推走。
  "ir-3": ["intake 符號寫反", `
double intakePower = 0;
double drivePower = 0;
double calculate(double ballDistance, double hasBall) {
  intakePower = -0.8;
  double d = ballDistance * 0.55;
  if (d > 0.65) d = 0.65;
  if (d < -0.4) d = -0.4;
  drivePower = d;
  return 0;
}`],
  // 課 12：indexer 從不開啟，球卡在 sensorA 進不了儲存槽。
  "command-1": ["indexer 從不開啟", `
double indexerPower = 0;
double intakePower = 0;
double calculate(double sensorA, double ballsStored, double incoming) {
  indexerPower = 0;
  if (ballsStored < 5) {
    intakePower = 0.8;
  } else {
    intakePower = 0;
  }
  return 0;
}`],
  // 課 13：等 sensorA 亮才開 indexer——球還沒送過去 sensorA 不會亮，卡球。
  "command-2": ["等 sensorA 才開 indexer", `
double intakePower = 0;
double indexerPower = 0;
double calculate(double hasBallAtIntake, double ballsStored, double sensorA) {
  intakePower = 0.8;
  if (sensorA > 0.5) {
    indexerPower = 0.8;
  } else {
    indexerPower = 0;
  }
  return 0;
}`],
  // 課 14：固定 12V 全開，轉速衝過頭永遠不穩定在 ±50 內。
  "ir-1": ["固定 12V 全開", `
double voltage = 0;
double calculate(double targetRpm, double currentRpm) {
  voltage = 12;
  return 0;
}`],
  // 課 15：feed 門檻太鬆（|誤差| <= 300 就射），第一球就打偏浪費。
  "command-3": ["feed 門檻太鬆提早射", `
double voltage = 0;
double feed = 0;
double calculate(double targetRpm, double currentRpm, double ballsRemaining) {
  double error = targetRpm - currentRpm;
  double v = targetRpm / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (Math.abs(error) <= 300) {
    feed = 1;
  } else {
    feed = 0;
  }
  return 0;
}`]
};
for (const [lessonId, [desc, source]] of Object.entries(EXTRA_WRONG)) {
  const r = runTask(ROBOT_TASKS[lessonId], source);
  check(lessonId + " 額外錯誤不通過（" + desc + "）", r.done && !r.passed, r.message);
}

console.log("\n== 課 11-15 專項：參考解 metrics 與完成狀態 draw ==");
const refMetrics = {};
for (const lessonId of ["ir-3", "command-1", "command-2", "ir-1", "command-3"]) {
  const r = runTask(ROBOT_TASKS[lessonId], ROBOT_REFERENCE[lessonId]);
  refMetrics[lessonId] = r.metrics || {};
  let drawOk = true;
  try {
    r.state.draw(fakeCtx(), 640, 280);
    r.state.draw(fakeCtx(), 320, 200);
  } catch (err) {
    drawOk = false;
    console.log("    draw 錯誤：" + (err && err.stack ? err.stack : err));
  }
  check(lessonId + " 完成狀態 draw() 不拋錯", drawOk);
}
check("ir-3 參考解 hasBall=1", refMetrics["ir-3"].hasBall === 1);
check("command-1 參考解存滿 5 且未溢出",
  refMetrics["command-1"].ballsStored === 5 && refMetrics["command-1"].overflow === 0);
check("command-2 參考解 sensorA 邊緣 5 次且未卡球",
  refMetrics["command-2"].sensorEdges === 5 && refMetrics["command-2"].maxJamSec <= 2,
  "sensorEdges=" + refMetrics["command-2"].sensorEdges +
  " maxJamSec=" + refMetrics["command-2"].maxJamSec);
check("ir-1 參考解誤差在 ±50 內", Math.abs(refMetrics["ir-1"].error) <= 50,
  "error=" + refMetrics["ir-1"].error);
check("command-3 參考解 3 射 3 中",
  refMetrics["command-3"].hits === 3 && refMetrics["command-3"].shots === 3);

console.log("\n== 課 16-20 專項：額外典型錯誤不通過 ==");
// 每課再驗一種常見錯誤寫法（主錯誤程式在 robot-reference.mjs）。
const EXTRA_WRONG_16_20 = {
  // 課 16：turn 符號寫反，tx 越轉越大，永遠對不準（feed 條件等不到）。
  "sensors-4": ["turn 符號寫反", `
double turn = 0;
double voltage = 0;
double feed = 0;
double calculate(double tx, double ty, double currentRpm) {
  double t = -tx * 0.04;
  if (t > 0.6) t = 0.6;
  if (t < -0.6) t = -0.6;
  turn = t;
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50) {
    feed = 1;
  } else {
    feed = 0;
  }
  return 0;
}`],
  // 課 17：距離公式符號寫反（越遠轉速越低），第一球就打偏。
  "ir-2": ["距離公式符號寫反", `
double turn = 0;
double voltage = 0;
double feed = 0;
double calculate(double distanceM, double currentRpm, double tx) {
  double targetRpm = 2200 - 400 * distanceM;
  double t = tx * 0.04;
  if (t > 0.6) t = 0.6;
  if (t < -0.6) t = -0.6;
  turn = t;
  double error = targetRpm - currentRpm;
  double v = targetRpm / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50) {
    feed = 1;
  } else {
    feed = 0;
  }
  return 0;
}`],
  // 課 18：飛輪不預轉、進射球段不等到速就 feed，球打偏得分未達標。
  "wpilib-1": ["不預轉且不等到速就射", `
double throttle = 0;
double turn = 0;
double intakePower = 0;
double voltage = 0;
double feed = 0;
double calculate(double distance, double headingError, double waypointIndex,
                 double ballsStored, double currentRpm) {
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (waypointIndex != 1) voltage = 0;
  feed = 0;
  intakePower = 0;
  if (waypointIndex == 0 || waypointIndex == 2) {
    double th = distance * 0.45;
    if (th > 0.75) th = 0.75;
    if (th < 0) th = 0;
    if (Math.abs(headingError) > 25 && th > 0.15) th = 0.15;
    throttle = th;
    double t = headingError * 0.02;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    if (waypointIndex == 2) intakePower = 0.8;
  } else if (waypointIndex == 1) {
    throttle = 0;
    turn = 0;
    feed = 1;
  } else {
    throttle = 0;
    turn = 0;
  }
  return 0;
}`],
  // 課 19：沒 latch，只在按鈕按住的 0.5 秒輸出，吸球序列做不完。
  "git-2": ["沒 latch 只在按住時輸出", `
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;
double turn = 0;
double calculate(double buttonIntake, double buttonShoot, double hasBall,
                 double currentRpm, double tx) {
  intakePower = 0;
  indexerPower = 0;
  voltage = 0;
  feed = 0;
  turn = 0;
  if (buttonIntake > 0.5) {
    intakePower = 0.8;
    indexerPower = 0.8;
  }
  if (buttonShoot > 0.5) {
    double t = tx * 0.04;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    double error = 3500 - currentRpm;
    double v = 3500 / 473 + error * 0.004;
    if (v > 12) v = 12;
    if (v < 0) v = 0;
    voltage = v;
    if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50 && hasBall > 0.5) feed = 1;
  }
  return 0;
}`],
  // 課 20：流程都跑但射球段不瞄準（turn = 0），球全偏、總分未達標。
  "ir-4": ["完整比賽不瞄準就射", `
double shootLatch = 0;
double lastWaypoint = -1;
double throttle = 0;
double turn = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;
double calculate(double phase, double distance, double headingError,
                 double waypointIndex, double ballsStored, double currentRpm,
                 double tx, double buttonShoot) {
  if (waypointIndex != lastWaypoint) {
    shootLatch = 0;
    lastWaypoint = waypointIndex;
  }
  if (buttonShoot > 0.5) shootLatch = 1;
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  feed = 0;
  intakePower = 0;
  indexerPower = 0;
  if (waypointIndex == 0 || waypointIndex == 2 || waypointIndex == 4) {
    double th = distance * 0.45;
    if (th > 0.75) th = 0.75;
    if (th < 0) th = 0;
    if (Math.abs(headingError) > 25 && th > 0.15) th = 0.15;
    throttle = th;
    double t = headingError * 0.02;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    if (waypointIndex == 2 || waypointIndex == 4) {
      intakePower = 0.8;
      indexerPower = 0.8;
    }
  } else if (waypointIndex == 1 || waypointIndex == 3 || waypointIndex == 5) {
    throttle = 0;
    turn = 0;
    if ((waypointIndex == 1 || shootLatch > 0.5) &&
        Math.abs(error) <= 50 && ballsStored > 0) {
      feed = 1;
    }
  } else {
    throttle = 0;
    turn = 0;
  }
  return 0;
}`]
};
for (const [lessonId, [desc, source]] of Object.entries(EXTRA_WRONG_16_20)) {
  const r = runTask(ROBOT_TASKS[lessonId], source);
  check(lessonId + " 額外錯誤不通過（" + desc + "）", r.done && !r.passed, r.message);
}

console.log("\n== 課 16-20 專項：參考解 metrics 與完成狀態 draw ==");
check("課 6-24 共 19 個任務且順序正確",
  ROBOT_TASK_ORDER.join(",") ===
  "wpilib-2,wpilib-3,sensors-1,sensors-3,sensors-2,ir-3,command-1,command-2,ir-1,command-3,sensors-4,ir-2,wpilib-1,git-2,ir-4,router-1,climber-1,vision-2,turret-1",
  ROBOT_TASK_ORDER.join(","));
const refMetrics1620 = {};
for (const lessonId of ["sensors-4", "ir-2", "wpilib-1", "git-2", "ir-4"]) {
  const r = runTask(ROBOT_TASKS[lessonId], ROBOT_REFERENCE[lessonId]);
  refMetrics1620[lessonId] = r.metrics || {};
  let drawOk = true;
  try {
    r.state.draw(fakeCtx(), 640, 280);
    r.state.draw(fakeCtx(), 320, 200);
  } catch (err) {
    drawOk = false;
    console.log("    draw 錯誤：" + (err && err.stack ? err.stack : err));
  }
  check(lessonId + " 完成狀態 draw() 不拋錯", drawOk);
}
check("sensors-4 參考解 2 射 2 中且射出時 |tx| < 1",
  refMetrics1620["sensors-4"].hits === 2 && refMetrics1620["sensors-4"].shots === 2 &&
  Math.abs(refMetrics1620["sensors-4"].lastShotTx) < 1,
  "lastShotTx=" + refMetrics1620["sensors-4"].lastShotTx);
check("ir-2 參考解三距離 3 射 3 中（最後 5.0m 目標 4200 RPM）",
  refMetrics1620["ir-2"].hits === 3 && refMetrics1620["ir-2"].shots === 3 &&
  refMetrics1620["ir-2"].distanceM === 5 && refMetrics1620["ir-2"].targetRpm === 4200);
check("wpilib-1 參考解滿分 21、射進 3、撿 2、流程完成",
  refMetrics1620["wpilib-1"].score === 21 && refMetrics1620["wpilib-1"].hits === 3 &&
  refMetrics1620["wpilib-1"].collected === 2 && refMetrics1620["wpilib-1"].ballsStored === 2 &&
  refMetrics1620["wpilib-1"].waypointIndex === 3,
  "timeSec=" + refMetrics1620["wpilib-1"].timeSec);
check("git-2 參考解按鈕腳本各觸發 1 次且 1 射 1 中",
  refMetrics1620["git-2"].buttonIntakePresses === 1 &&
  refMetrics1620["git-2"].buttonShootPresses === 1 &&
  refMetrics1620["git-2"].hits === 1 && refMetrics1620["git-2"].shots === 1);
check("ir-4 參考解滿分 25（自動 3 中 + 手動 4 中）、流程完成",
  refMetrics1620["ir-4"].score === 25 && refMetrics1620["ir-4"].autoHits === 3 &&
  refMetrics1620["ir-4"].teleopHits === 4 && refMetrics1620["ir-4"].shots === 7 &&
  refMetrics1620["ir-4"].waypointIndex === 6 && refMetrics1620["ir-4"].phase === 1,
  "timeSec=" + refMetrics1620["ir-4"].timeSec);


console.log("\n== 課程題目完整性（判題題庫 / 提示 / 測驗） ==");
check("38 課齊全且編號連續（原 24 綜合課＋14 觀念課）", LESSONS.length === 38 &&
  LESSONS.every((l, i) => l.number === i + 1));
const problemIds = ROBOT_PROBLEMS.map((p) => p.id);
check("階段一判題題 id 唯一", new Set(problemIds).size === problemIds.length,
  problemIds.join(", "));
const courseJudgeIds = LESSONS.flatMap((l) => l.judgeProblemIds);
check("課程 judgeProblemIds 與題庫一致",
  courseJudgeIds.length === problemIds.length &&
  courseJudgeIds.every((id) => problemIds.includes(id)));
for (const lesson of LESSONS) {
  for (const id of lesson.judgeProblemIds) {
    check(id + " 提示非空且對應課程",
      Boolean(lesson.judgeHints[id]) &&
      ROBOT_PROBLEMS.find((p) => p.id === id)?.lessonId === lesson.id);
  }
}
for (const p of ROBOT_PROBLEMS) {
  check(p.id + " 敘述/範例/測資/參考解齊全",
    Boolean(p.statement && p.inputSpec && p.outputSpec && p.constraints && p.solution) &&
    p.samples.length >= 2 && p.tests.length >= 5 &&
    p.samples.every((t) => t.input !== undefined && t.output) &&
    p.tests.every((t) => t.input !== undefined && t.output));
}
let quizTotal = 0;
const answerDist = [0, 0, 0, 0];
let quizOk = true;
for (const lesson of LESSONS) {
  for (const q of lesson.quiz) {
    quizTotal += 1;
    answerDist[q.answerIndex] += 1;
    if (q.options.length !== 4 || new Set(q.options).size !== 4 ||
        q.answerIndex < 0 || q.answerIndex > 3 || !q.question || !q.explanation) {
      quizOk = false;
      console.log("    測驗題異常：" + lesson.id + " " + q.question);
    }
  }
}
check("測驗題格式正確（每題 4 個不重複選項、答案索引合法）", quizOk,
  "共 " + quizTotal + " 題");
check("測驗答案位置不偏重單一選項（任一位置 ≤ 40%）",
  answerDist.every((n) => n <= quizTotal * 0.4),
  "分布 A/B/C/D = " + answerDist.join("/"));

console.log("\n================ 結果 ================");
console.log("通過 " + passed + " 項，失敗 " + failed + " 項");
if (failed > 0) {
  console.log("失敗項目：" + failures.join("、"));
  process.exit(1);
}
console.log("ALL ROBOT COURSE TESTS PASSED");
