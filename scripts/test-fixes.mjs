// FRC 教學網站 bug 修復驗證測試（B1–B16 實測）
// 用法：node scripts/test-fixes.mjs
// 會同時呼叫 scripts/test-backend.py（本機 SQLite＋同一份 migration 驗證後端 SQL）。

import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { LESSONS } from "../frontend/curriculum.js";
import {
  createSimulation,
  flywheelSettlesNearTarget,
  createChassisSim,
  createFlywheelSim,
  createAutonomousSim,
  createShooterSim
} from "../frontend/simulations.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(root, rel), "utf8");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; failures.push(name); console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
function near(actual, expected, tolerance) { return Math.abs(actual - expected) <= tolerance; }

// ---- 從 app.js 實際程式碼取出檢查函式（測的是上線的程式，不是複製品）----
function extractFn(src, name) {
  const m = src.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}`));
  if (!m) throw new Error("app.js 裡找不到 " + name);
  return m[0];
}
const appSrc = read("frontend/app.js");
const { stripJavaComments, runChecks } = new Function(
  extractFn(appSrc, "stripJavaComments") + "\n" + extractFn(appSrc, "runChecks") +
  "\nreturn { stripJavaComments, runChecks };"
)();

console.log("\n== B4 程式檢查：註解不算分，骨架給定的部分除外 ==");
// 骨架本來就給定的部分（實碼，非註解）會通過，屬於預期內：
// wpilib-1：4 個覆寫方法簽名都在骨架裡；wpilib-2：getX/getY 在骨架裡；
// command-1：extends/execute/isFinished 簽名在骨架裡；command-2：extends＋import 的 ParallelCommandGroup；
// sensors-1：無（起始碼 return 0 不再通過）；sensors-2：無（起始碼只有註解裡的 calculate 呼叫）；
// ir-1：3500＋isReadyToShoot 方法宣告；ir-2：只剩 extends（ShootCommand 完整名稱不再被 Shooter 型別誤觸）。
// 新增的 7 堂課（java-4、wpilib-3、command-3、sensors-3、sensors-4、ir-3、ir-4）與 Git 兩堂課（git-1、git-2）起始程式皆為 0 通過，
// 是刻意設計：骨架只給類別外框，方法內容全部留空讓學員寫。
const expectedStarter = {
  "java-1": 0, "java-2": 0, "java-3": 0, "java-4": 0, "wpilib-1": 4, "wpilib-2": 2, "wpilib-3": 0,
  "command-1": 3, "command-2": 2, "command-3": 0, "sensors-1": 0, "sensors-3": 0, "sensors-2": 0, "sensors-4": 0, "ir-1": 2, "ir-3": 0, "ir-2": 1, "ir-4": 0, "git-1": 0, "git-2": 0
};
for (const lesson of LESSONS) {
  const results = runChecks(lesson.starterCode, lesson);
  const got = results.filter((r) => r.passed).length;
  check(
    lesson.id + " 未修改起始程式：" + got + "/" + results.length,
    got === expectedStarter[lesson.id],
    "預期 " + expectedStarter[lesson.id] + "/" + results.length
  );
}
const cheatLine = `public class X {
  // int ballCount = 3;
  // double shooterSpeed = 0.8;
  // System.out.println(ballCount);
}`;
check("行註解作弊不通過", runChecks(cheatLine, LESSONS[0]).every((r) => !r.passed));
const cheatBlock = `public class X {
  /* int ballCount = 3;
     double shooterSpeed = 0.8;
     System.out.println(ballCount); */
}`;
check("區塊註解作弊不通過", runChecks(cheatBlock, LESSONS[0]).every((r) => !r.passed));

console.log("\n== B4 正確解答要全部通過 ==");
const java1Solution = LESSONS[0].starterCode.replace(
  "    }\n}",
  "        int ballCount = 3;\n        double shooterSpeed = 0.8;\n        System.out.println(ballCount);\n        System.out.println(shooterSpeed);\n    }\n}"
);
check("java-1 正確解答 3/3", runChecks(java1Solution, LESSONS[0]).every((r) => r.passed));
const ir1Interval = `public class InfiniteRechargeShooter {
    private double targetRpm = 3500;
    private double currentRpm = 0;
    public boolean isReadyToShoot() {
        return currentRpm >= targetRpm - 50 && currentRpm <= targetRpm + 50;
    }
    public void shoot() {
        if (isReadyToShoot()) {
            System.out.println("發射！得分");
        }
    }
}`;
const ir1 = LESSONS.find((l) => l.id === "ir-1");
check("ir-1 區間比較寫法 3/3（B4 偽陰性修復）", runChecks(ir1Interval, ir1).every((r) => r.passed));
const ir1Abs = ir1Interval.replace(
  "return currentRpm >= targetRpm - 50 && currentRpm <= targetRpm + 50;",
  "return Math.abs(currentRpm - targetRpm) <= 50;"
);
check("ir-1 Math.abs 寫法 3/3", runChecks(ir1Abs, ir1).every((r) => r.passed));
const sensors2Solution = `import edu.wpi.first.math.controller.PIDController;
public class FlywheelPID {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);
    private double currentRpm = 0;
    public double update(double targetRpm, double measuredRpm) {
        double output = pid.calculate(measuredRpm, targetRpm);
        return Math.max(0, Math.min(12, output));
    }
}`;
const sensors2 = LESSONS.find((l) => l.id === "sensors-2");
check("sensors-2 正確解答 3/3", runChecks(sensors2Solution, sensors2).every((r) => r.passed));

console.log("\n== 課程升級：實作題（解答全過、空白全不過）與逐行說明 ==");
let exTotal = 0;
for (const lesson of LESSONS) {
  check(lesson.id + " 至少 2 道實作題", lesson.exercises.length >= 2);
  check(lesson.id + " 教學細節 3–5 個且含常見錯誤",
    lesson.details.length >= 3 && lesson.details.length <= 5 && lesson.details.some((d) => d.kind === "mistake"));
  check(lesson.id + " 逐行說明覆蓋全部程式行",
    lesson.annotatedExample.lines.length === lesson.annotatedExample.code.split("\n").length &&
    lesson.annotatedExample.lines.every((x) => x.note && x.note.trim()) &&
    lesson.annotatedExample.functions.length > 0);
  for (const ex of lesson.exercises) {
    exTotal += 1;
    check(lesson.id + "/" + ex.id + " 解答全過、空白全不過",
      runChecks(ex.solution, { checks: ex.checks }).every((r) => r.passed) &&
      runChecks(ex.starterCode, { checks: ex.checks }).every((r) => !r.passed));
  }
}
check("實作題共 56 道", exTotal === 56);
check("前端有逐行說明互動（renderAnnotatedExample／showLineNote）",
  appSrc.includes("function renderAnnotatedExample") && appSrc.includes("function showLineNote") && appSrc.includes("code-line"));
check("前端有實作題互動（renderExercises）", appSrc.includes("function renderExercises") && appSrc.includes("data-ex-check"));
check("前端有教學細節渲染（renderDetails）", appSrc.includes("function renderDetails"));
{
  const htmlSrc = read("frontend/index.html");
  check("課程頁有逐行說明與實作題容器", htmlSrc.includes('id="annotated-code"') && htmlSrc.includes('id="exercise-list"') && htmlSrc.includes('id="lesson-details"'));
  check("課程總覽改為 20 堂", htmlSrc.includes("20 堂課") && htmlSrc.includes("0 / 20 堂"));
}

// ---- 假 Canvas / rAF / window，實測模擬 ----
function fakeCtx() {
  const calls = { fillText: [] };
  const ctx = new Proxy({}, {
    get(_t, prop) {
      if (prop === "fillText") return (...args) => calls.fillText.push(args);
      return () => {};
    },
    set() { return true; }
  });
  return { calls, ctx };
}
function fakeCanvas() {
  const { calls, ctx } = fakeCtx();
  return { calls, canvas: { width: 640, height: 280, getContext: () => ctx } };
}
let rafCb = null;
globalThis.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
globalThis.cancelAnimationFrame = () => { rafCb = null; };
const listeners = {};
globalThis.window = {
  addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
  removeEventListener: (type, fn) => { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); }
};
function statusEl() { return { textContent: "" }; }

console.log("\n== B6 飛輪：3500 收斂約 3488，目標上限 5676 ==");
const settled3500 = flywheelSettlesNearTarget(3500);
check("3500 RPM 收斂", near(settled3500, 3488, 5), "實測 " + settled3500.toFixed(1) + " RPM");
const settled5676 = flywheelSettlesNearTarget(5676);
check("5676 RPM 可達就緒範圍", Math.abs(settled5676 - 5676) <= 50, "實測 " + settled5676.toFixed(1) + " RPM");
{
  const { canvas } = fakeCanvas();
  const status = statusEl();
  const sim = createFlywheelSim(canvas, status);
  sim.setTarget(6000);
  sim.start();
  rafCb(16);
  const m = status.textContent.match(/目標 (\d+) RPM/);
  check("setTarget(6000) 夾取為 5676", m && Number(m[1]) === 5676, status.textContent);
  sim.setTarget(3500);
  let ts = 16;
  for (let i = 0; i < 400; i++) { ts += 16.7; rafCb(ts); }
  const rpm = Number(status.textContent.match(/目前 (\d+) RPM/)[1]);
  check("畫面飛輪 3500 收斂約 3488", near(rpm, 3488, 10), "實測 " + rpm + " RPM");
  check("收斂後顯示已就緒", status.textContent.includes("已就緒"));
  sim.stop();
}

console.log("\n== B5 射手：3 顆球得 9 分 ==");
{
  const { canvas } = fakeCanvas();
  const status = statusEl();
  const sim = createShooterSim(canvas, status);
  sim.start();
  let ts = 0;
  for (let i = 0; i < 400; i++) { ts += 16.7; rafCb(ts); }
  check("400 幀內射出 3 球", status.textContent.includes("已射 3 球"), status.textContent);
  check("3 顆球得分 9 分", status.textContent.includes("得分 9 分"), status.textContent);
  sim.stop();
  const simSrc = read("frontend/simulations.js");
  check("state.ticks 初始為 0（第一幀即可射球）", simSrc.includes("ticks: 0"));
  check("球用拋物線（vy -5.6、重力 +0.1）", simSrc.includes("vy: -5.6") && simSrc.includes("ball.vy += 0.1"));
}

console.log("\n== B15 自動模式：整數幀數判斷，不跳拍 ==");
{
  const { canvas } = fakeCanvas();
  const status = statusEl();
  const sim = createAutonomousSim(canvas, status);
  sim.start();
  const transitions = {};
  for (let i = 1; i <= 300; i++) {
    rafCb();
    const m = status.textContent.match(/階段：(.+?)，得分/);
    if (m && !transitions[m[1]]) transitions[m[1]] = i;
  }
  check("285 幀左右完成、得分 23 分", status.textContent.includes("階段：完成") && status.textContent.includes("得分 23 分"), status.textContent);
  check("階段觸發幀數正確", near(transitions["移動到射擊點"] || 0, 70, 2) && near(transitions["瞄準"] || 0, 160, 2) && near(transitions["射球得分"] || 0, 210, 2) && near(transitions["完成"] || 0, 285, 2), JSON.stringify(transitions));
  sim.stop();
  const simSrc = read("frontend/simulations.js");
  check("無浮點數取餘判斷", !/state\.t\s*%/.test(simSrc) && !/% 1/.test(simSrc));
}

console.log("\n== B13 底盤：方向鍵與 WASD 都能駕駛 ==");
{
  const { calls, canvas } = fakeCanvas();
  const sim = createChassisSim(canvas);
  sim.start();
  listeners.keydown[0]({ key: "ArrowUp", preventDefault() {} });
  for (let i = 0; i < 30; i++) rafCb();
  const lastText = calls.fillText[calls.fillText.length - 1][0];
  const speed = Number(lastText.match(/速度 (-?[\d.]+)/)[1]);
  check("方向鍵 ArrowUp 前進", speed > 0, "速度 " + speed);
  sim.stop();
  check("stop() 移除鍵盤監聽", (listeners.keydown || []).length === 0);
  const sim2 = createChassisSim(canvas);
  sim2.start();
  listeners.keydown[0]({ key: "w", preventDefault() {} });
  for (let i = 0; i < 30; i++) rafCb();
  const speed2 = Number(calls.fillText[calls.fillText.length - 1][0].match(/速度 (-?[\d.]+)/)[1]);
  check("WASD 的 W 仍可前進", speed2 > 0, "速度 " + speed2);
  sim2.stop();
}

console.log("\n== 靜態接線檢查（B1/B2/B3/B7/B8/B9/B10/B11/B14/B16） ==");
const simSrc = read("frontend/simulations.js");
const htmlSrc = read("frontend/index.html");
const workerSrc = read("worker/src/index.js");
const readmeSrc = read("README.md");
function has(src, needle, name) { check(name, src.includes(needle)); }
has(appSrc, 'apiGet("/api/profiles")', "B2：載入時 GET profiles");
has(appSrc, 'apiGet("/api/assignments")', "B2：載入時 GET assignments");
has(appSrc, 'apiGet("/api/submissions")', "B2：載入時 GET submissions");
has(appSrc, 'apiGet("/api/progress")', "B2：載入時 GET progress");
has(appSrc, 'apiGet("/api/settings")', "B2：載入時 GET settings");
has(htmlSrc, 'id="offline-banner"', "B2：離線備援提示元素");
has(appSrc, "quizScore: score, completed", "B1：測驗送出時帶 completed");
has(appSrc, "currentProfile = created.profile", "B3：建立帳號用後端回傳的 profile");
has(appSrc, "currentProfile = found", "B3：登入用後端回傳的 profile");
has(appSrc, "progressOwnerId", "B8：進度依 profile id 分開儲存");
has(appSrc, 'if (name !== "lesson" && currentSim)', "B9：切換畫面停止模擬");
has(appSrc, "currentSim.stop(); currentSim.start()", "B9：開始模擬前先停舊迴圈");
has(appSrc, "admin-denied", "B10：非管理者用顯示／隱藏，不清空容器");
check("B10：renderAdmin 不再清空 #admin-overview", !appSrc.includes('getElementById("admin-overview").innerHTML = ""'));
has(appSrc, '"X-Profile-Id": currentProfile.id', "B11：前端 role 呼叫帶管理者 id");
has(appSrc, "function revealQuiz", "B14：送出後才公布答案（revealQuiz）");
{
  // 點選處理器（renderQuiz 內）只標示已選，不應把 correct／wrong 標上去；
  // 對錯標示只出現在 revealQuiz 內。（remove("correct","wrong") 只是清除舊標示，不算公布。）
  const renderQuizSrc = extractFn(appSrc, "renderQuiz");
  const revealQuizSrc = extractFn(appSrc, "revealQuiz");
  check("B14：點選只記錄、不標對錯", !renderQuizSrc.includes('toggle("correct"') && !renderQuizSrc.includes('toggle("wrong"') && renderQuizSrc.includes('toggle("selected"'));
  check("B14：對錯只在送出後公布", revealQuizSrc.includes('"correct"') && revealQuizSrc.includes('"wrong"'));
}
has(appSrc, "後端連線失敗，已改用本機儲存", "B16：api() 失敗顯示清楚提示");
has(workerSrc, 'errorResponse("找不到這筆繳交。", 404, request)', "B16：grade 不存在回 404");
has(workerSrc, 'errorResponse("找不到這個帳號。", 404, request)', "B16：role 目標不存在回 404");
has(workerSrc, 'request.headers.get("X-Profile-Id")', "B11：後端 role 端點檢查 X-Profile-Id");
has(workerSrc, "不能把全站最後一位管理者降級", "最後一位管理者防護");
has(workerSrc, "INSERT OR IGNORE INTO lesson_progress", "B1：後端 progress 先建列、completed 預設 0");
has(htmlSrc, 'max="5676"', "B6：飛輪輸入框上限 5676");
check("B12：部署指南已從網站移除", !htmlSrc.includes("部署指南") && !htmlSrc.includes('id="view-deploy"') && !htmlSrc.includes('data-view="deploy"') && !appSrc.includes('"deploy"'));
check("B12：index.html 不再寫 worker/ 執行 npm install", !htmlSrc.includes("在 <code>worker/</code> 執行"));
has(readmeSrc, "僅供教學／小班內使用，請勿放敏感資料", "B11：README 安全提醒");
has(htmlSrc, "僅供教學／小班內使用，請勿放敏感資料", "B11：管理後台畫面安全提醒");
check("B7：管理後台逐人計算進度（progressStatsByProfile）", appSrc.includes("progressStatsByProfile") && appSrc.includes("stats[p.id]"));
check("B5/B15：createSimulation 仍可建立 5 種模擬", ["chassis", "flywheel", "autonomous", "shooter", "limelight"].every((t) => {
  const { canvas } = fakeCanvas();
  return createSimulation(t, canvas, statusEl()) !== null;
}));

console.log("\n== 後端 SQL：本機 SQLite＋同一份 migration ==");
try {
  const out = execFileSync("python3", [join(root, "scripts/test-backend.py")], { encoding: "utf8" });
  console.log(out.replace(/\n$/, ""));
  check("test-backend.py 全部通過", /ALL BACKEND TESTS PASSED/.test(out));
} catch (err) {
  failed += 1;
  failures.push("test-backend.py");
  console.log((err.stdout || "") + (err.stderr || err.message));
}

console.log("\n== 後端端到端：本機 node:sqlite 跑真的 Worker ==");
try {
  const out = execFileSync("node", [join(root, "scripts/test-worker-local.mjs")], { encoding: "utf8" });
  console.log(out.replace(/\n$/, ""));
  check("test-worker-local.mjs 全部通過", /ALL WORKER LOCAL TESTS PASSED/.test(out));
} catch (err) {
  failed += 1;
  failures.push("test-worker-local.mjs");
  console.log((err.stdout || "") + (err.stderr || err.message));
}

// 壓力／邊緣／資安修補的靜態接線檢查
has(workerSrc, "frc-learning.pages.dev", "資安：CORS 只允許正式前端網域");
has(workerSrc, "請至少提供一項設定", "資安：設定空請求回 400");
has(workerSrc, "找不到這份作業", "邊緣：繳交先查作業存在");
has(workerSrc, "UNIQUE constraint failed", "邊緣：重複資料回 409、不洩漏細節");
has(appSrc, "escapeHtml(a.id)", "資安：作業 id 插值先跳脫");
has(appSrc, "escapeHtml(s.id)", "資安：繳交 id 插值先跳脫");
has(appSrc, "escapeHtml(p.id)", "資安：帳號 id 插值先跳脫");

console.log("\n================ 結果 ================");
console.log("通過 " + passed + " 項，失敗 " + failed + " 項");
if (failed > 0) {
  console.log("失敗項目：" + failures.join("、"));
  process.exit(1);
}
console.log("ALL FIX TESTS PASSED");
