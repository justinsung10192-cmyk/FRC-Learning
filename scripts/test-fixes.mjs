// FRC 教學網站 bug 修復驗證測試（B1–B16 實測）——整併版
// 用法：node scripts/test-fixes.mjs
// 整併版說明：教學程式改寫為 React＋TS，檢查函式改從 src/lib/teaching.ts
// 直接 import（stripJavaComments、runChecks 與 escapeHtml 皆為具名匯出）；
// 前端接線檢查改對 src/pages、src/context、src/lib/api.ts、src/App.tsx
// 與 index.html（Vite 殼）；後端 SQL 檢查由 scripts/test-worker-local.mjs
//（本機 node:sqlite 跑真的 Worker）取代已無對應物的 test-backend.py。
// 2026-12-14：舊 simulations.ts（前端零引用）已刪，其 B5/B6/B13/B15
// 模擬實測段一併移除；現行模擬驗收由 robot-sim.ts＋test-robot-course 覆蓋。

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { LESSONS, STAGES } from "../src/data/robot-course.ts";
import { ROBOT_TASKS, ROBOT_TASK_ORDER } from "../src/lib/robot-sim.ts";
import { transpileStudentJava } from "../src/lib/sim-code.ts";
// 測的是上線的程式（src/lib/teaching.ts 的具名匯出），不是複製品。
import { stripJavaComments, runChecks } from "../src/lib/teaching.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(root, rel), "utf8");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; failures.push(name); console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

const teachingSrc = read("src/lib/teaching.ts");
const lessonPageSrc = read("src/pages/learn/LessonPage.tsx");
const learnIndexSrc = read("src/pages/learn/LearnIndex.tsx");
const learnAssignmentsSrc = read("src/pages/learn/LearnAssignments.tsx");
const teachingAdminSrc = read("src/pages/admin/TeachingAdmin.tsx");
const profileCtxSrc = read("src/context/ProfileContext.tsx");
const apiSrc = read("src/lib/api.ts");
const appSrc = read("src/App.tsx");
const htmlSrc = read("index.html");
const workerSrc = read("worker/src/index.js");
const readmeSrc = read("README.md");
const assignmentsSrc = read("src/pages/Assignments.tsx");
const brainstormingSrc = read("src/pages/Brainstorming.tsx");

console.log("\n== B4 程式檢查：註解不算分（runChecks 迴歸，合成規則） ==");
// 實戰主線改版後課程不再用 regex checks 驗收（課 1-5 判題、課 6-20 模擬），
// 但 teaching.ts 的 runChecks/stripJavaComments 仍保留；以合成規則驗證
// 「註解不算分、正確解答全過、區間/Math.abs 寫法都過」的 B4 修復不退化。
const syntheticChecks = [
  { id: "c1", label: "宣告 ballCount", pattern: "int\\s+ballCount\\s*=\\s*3", hint: "int ballCount = 3;" },
  { id: "c2", label: "宣告 shooterSpeed", pattern: "double\\s+shooterSpeed\\s*=\\s*0\\.8", hint: "double shooterSpeed = 0.8;" },
  { id: "c3", label: "印出 ballCount", pattern: "System\\.out\\.println\\(\\s*ballCount\\s*\\)", hint: "System.out.println(ballCount);" }
];
const cheatLine = `public class X {
  // int ballCount = 3;
  // double shooterSpeed = 0.8;
  // System.out.println(ballCount);
}`;
check("行註解作弊不通過", runChecks(cheatLine, { checks: syntheticChecks }).results.every((r) => !r.passed));
const cheatBlock = `public class X {
  /* int ballCount = 3;
     double shooterSpeed = 0.8;
     System.out.println(ballCount); */
}`;
check("區塊註解作弊不通過", runChecks(cheatBlock, { checks: syntheticChecks }).results.every((r) => !r.passed));
check("stripJavaComments 移除行與區塊註解",
  !stripJavaComments(cheatLine).includes("ballCount") && !stripJavaComments(cheatBlock).includes("ballCount"));
const syntheticSolution = `public class X {
  public static void main(String[] args) {
    int ballCount = 3;
    double shooterSpeed = 0.8;
    System.out.println(ballCount);
  }
}`;
check("正確解答 3/3", runChecks(syntheticSolution, { checks: syntheticChecks }).results.every((r) => r.passed));
const intervalChecks = [
  { id: "ready", label: "就緒區間", pattern: "(currentRpm\\s*>=\\s*targetRpm\\s*-\\s*50|Math\\.abs\\(\\s*currentRpm\\s*-\\s*targetRpm\\s*\\)\\s*<=\\s*50)", hint: "區間或 Math.abs" }
];
check("區間比較寫法通過（B4 偽陰性修復）",
  runChecks("return currentRpm >= targetRpm - 50 && currentRpm <= targetRpm + 50;", { checks: intervalChecks }).results.every((r) => r.passed));
check("Math.abs 寫法通過",
  runChecks("return Math.abs(currentRpm - targetRpm) <= 50;", { checks: intervalChecks }).results.every((r) => r.passed));

console.log("\n== 實戰主線課程結構：24 課、判題 14 題、模擬驗收 19 課 ==");
check("6 個階段", STAGES.length === 6, STAGES.map((x) => x.id).join(","));
check("24 堂課", LESSONS.length === 24);
for (const lesson of LESSONS) {
  check(lesson.id + " 教學細節 3–5 個且含常見錯誤",
    lesson.details.length >= 3 && lesson.details.length <= 5 && lesson.details.some((d) => d.kind === "mistake"));
  check(lesson.id + " 測驗至少 3 題且答案合法",
    lesson.quiz.length >= 3 && lesson.quiz.every((q) =>
      Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < q.options.length &&
      q.explanation && q.explanation.trim()));
  check(lesson.id + " 恰有一種驗收方式",
    (lesson.judgeProblemIds.length > 0) !== Boolean(ROBOT_TASKS[lesson.id]),
    lesson.judgeProblemIds.length ? "判題 " + lesson.judgeProblemIds.join(",") : "模擬驗收");
}
const judgeIds = LESSONS.flatMap((l) => l.judgeProblemIds);
check("階段一判題共 14 題且不重複", judgeIds.length === 14 && new Set(judgeIds).size === 14, judgeIds.join(","));
check("ROBOT_TASKS 共 19 課（課 6-24）",
  Object.keys(ROBOT_TASKS).length === 19 && ROBOT_TASK_ORDER.length === 19 &&
  ROBOT_TASK_ORDER.join(",") === LESSONS.filter((l) => l.number >= 6).map((l) => l.id).join(","));
for (const lessonId of ROBOT_TASK_ORDER) {
  const task = ROBOT_TASKS[lessonId];
  let sigOk = false;
  try {
    const { params, fields } = transpileStudentJava(task.starter);
    sigOk = params.join(",") === task.sensorNames.join(",") &&
      task.outputFields.every((f) => fields.includes(f));
  } catch { sigOk = false; }
  check(lessonId + " starter 簽名正確且含 TODO 提示", sigOk && task.starter.includes("TODO"));
}
check("前端有判題區（judgeProblemIds＋/api/oj/submit）",
  lessonPageSrc.includes("lesson.judgeProblemIds") && lessonPageSrc.includes("/api/oj/submit"));
check("前端有行為判題驗收（harness starter＋/api/sim/run＋瀏覽器備援）",
  lessonPageSrc.includes("ROBOT_TASKS[lesson.id]") &&
  lessonPageSrc.includes("HARNESS_STARTERS") &&
  lessonPageSrc.includes("/api/sim/run") &&
  lessonPageSrc.includes("runHarnessFallback") &&
  lessonPageSrc.includes("伺服器真編譯") &&
  lessonPageSrc.includes("瀏覽器備援"));
check("前端每次嘗試保存 robot-code（putRobotCodeAttempt）",
  lessonPageSrc.includes("putRobotCodeAttempt(lesson.id"));
check("前端有教學細節渲染（lesson.details）", lessonPageSrc.includes("lesson.details"));
check("前端積木式匯出完整 WPILib 專案",
  (lessonPageSrc.includes("downloadBlockProject") || lessonPageSrc.includes("downloadWpilibProject")) &&
  lessonPageSrc.includes("WPILib"));
check("課程總覽 24 堂課、6 個階段與「我的機器人」",
  learnIndexSrc.includes("24 堂課") && learnIndexSrc.includes("6 個階段") && learnIndexSrc.includes("我的機器人"));
check("管理員機器人總覽（robot-overview＋robot-student）",
  teachingAdminSrc.includes("/api/admin/robot-overview") && teachingAdminSrc.includes("/api/admin/robot-student/"));

console.log("\n== 靜態接線檢查（B1/B2/B3/B7/B8/B9/B10/B11/B14/B16） ==");
function has(src, needle, name) { check(name, src.includes(needle)); }
has(teachingAdminSrc, 'apiGet("/api/profiles")', "B2：管理後台載入時 GET profiles");
has(teachingAdminSrc, 'apiGet("/api/assignments")', "B2：管理後台載入時 GET assignments");
has(teachingAdminSrc, 'apiGet("/api/submissions")', "B2：管理後台載入時 GET submissions");
has(teachingAdminSrc, 'apiGet("/api/progress")', "B2：管理後台載入時 GET progress");
has(teachingAdminSrc, 'apiGet("/api/settings")', "B2：管理後台載入時 GET settings");
has(learnAssignmentsSrc, 'apiGet("/api/assignments")', "B2：學員作業頁 GET assignments");
has(learnAssignmentsSrc, 'apiGet("/api/submissions")', "B2：學員作業頁 GET submissions");
has(learnIndexSrc, "fetchMyRobotCode()", "B2：課程總覽依登入帳號取 robot-code 進度");
has(profileCtxSrc, "沿用本機快取", "B2：離線備援（後端連不上沿用本機帳號）");
has(lessonPageSrc, "quizScore: s", "B1：測驗送出只帶 quizScore、不覆蓋驗收完成狀態");
has(profileCtxSrc, 'apiPost<AuthResult>("/api/auth/login"', "B3：登入走後端 /api/auth/login");
has(profileCtxSrc, 'apiPost<AuthResult>("/api/auth/register"', "B3：註冊走後端 /api/auth/register（驗證碼）");
has(lessonPageSrc, "lessonId: lesson.id, profileId, quizScore: s", "B8：進度依 profile id 分開儲存");
has(lessonPageSrc, "abortRef.current?.abort()", "B9：切換課程／卸載時中止備援 Worker 驗收");
has(lessonPageSrc, "controller.signal.aborted", "B9：停止中止驗收且不保存嘗試");
has(teachingAdminSrc, "只有管理員或幹部可以進入教學管理", "B10：非幹部顯示拒絕訊息、不清空容器");
check("B10：管理後台不以 innerHTML 清空容器", !teachingAdminSrc.includes('innerHTML = ""'));
has(apiSrc, 'headers["Authorization"] = `Bearer ${token}`', "B11：前端請求帶 Bearer token");
has(teachingAdminSrc, "賽季日曆、帳號管理與環境設定限管理員", "B11：教學管理標示管理員專屬分頁");
has(apiSrc, "upgrade_required", "B11：api.ts 處理舊帳號更新導向");
has(lessonPageSrc, "const isCorrect = quizPassed && oi === q.answer", "B14：通過才公布答案（quizPassed 守門，題庫版答錯只給提示）");
has(lessonPageSrc, "setAnswers((prev) => ({ ...prev, [qi]: oi }))", "B14：點選只記錄、不標對錯");
has(profileCtxSrc, "沿用本機快取", "B16：後端連線失敗有清楚備援說明");
has(apiSrc, "請求失敗（HTTP", "B16：api() 失敗顯示清楚提示");
has(workerSrc, 'errorResponse("找不到這筆繳交。", 404, request)', "B16：grade 不存在回 404");
has(workerSrc, 'errorResponse("找不到這個帳號。", 404, request)', "B16：role 目標不存在回 404");
has(workerSrc, "requireAdmin(request, env)", "B11：後端 role 端點以 token 檢查管理者");
check("B11：後端不再接受 X-Profile-Id", !workerSrc.includes('headers.get("X-Profile-Id")'));
has(workerSrc, "不能把全站最後一位可用管理者降級", "最後一位管理者防護");
has(workerSrc, "INSERT OR IGNORE INTO lesson_progress", "B1：後端 progress 先建列、completed 預設 0");
check("B6：新版課程頁無舊飛輪參數輸入框（改寫程式驗收）", !lessonPageSrc.includes("max={5676}"));
check("B12：部署指南已從網站移除", !htmlSrc.includes("部署指南") && !appSrc.includes("deploy") && !lessonPageSrc.includes("部署指南"));
check("B7：管理後台逐人計算進度（stats[p.id]）", teachingAdminSrc.includes("stats[p.id]"));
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
// 整併版用 React JSX（預設跳脫插值），不再以字串拼接 innerHTML 寫 id；
// （舊 shadcn chart 元件已於 2026-12-14 死碼移除時刪除。）
has(teachingSrc, "export function escapeHtml", "資安：escapeHtml 仍保留供字串拼接處使用");
check("資安：頁面程式不以 dangerouslySetInnerHTML 寫使用者資料",
  !lessonPageSrc.includes("dangerouslySetInnerHTML") &&
  !teachingAdminSrc.includes("dangerouslySetInnerHTML") &&
  !assignmentsSrc.includes("dangerouslySetInnerHTML") &&
  !brainstormingSrc.includes("dangerouslySetInnerHTML"));

// 匯出入口一致性（2026-12-16）：LessonPage 第 20 課起顯示 ExportSection，
// LearnIndex 文案須寫第 20–24 課，不得只寫 20／24 誤導學員。
has(lessonPageSrc, "lesson.number >= 20", "匯出：LessonPage 第 20 課起顯示匯出區");
check("匯出：LearnIndex 文案與實際入口一致（20–24 課）",
  learnIndexSrc.includes("第 20–24 課") && !learnIndexSrc.includes("20／24"));

console.log("\n================ 結果 ================");
console.log("通過 " + passed + " 項，失敗 " + failed + " 項");
if (failed > 0) {
  console.log("失敗項目：" + failures.join("、"));
  process.exit(1);
}
console.log("ALL FIX TESTS PASSED");
