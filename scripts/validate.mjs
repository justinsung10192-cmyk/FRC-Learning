// 完整性驗證（實戰主線改版）：5 階段、20 課（課 1-5 判題 14 題、課 6-20
// 模擬驗收 ROBOT_TASKS 15 課）、測驗答案與解說完整、教學細節完整、
// 全站出貨檔案不得出現禁止字樣。執行：node scripts/validate.mjs
// 需先 npm run build（bundle 檢查）。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
// Node 24 可直接 import 可抹除語法的 .ts。
import { LESSONS, STAGES, getLessonsByStage, isSimulationLesson } from "../src/data/robot-course.ts";
import { ROBOT_TASKS, ROBOT_TASK_ORDER } from "../src/lib/robot-sim.ts";
import { transpileStudentJava } from "../src/lib/sim-code.ts";
import { HARNESS_STARTERS, HARNESS_STARTER_ORDER } from "../src/data/harness-starters.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = [];
let checks = 0;
function check(ok, message) {
  checks += 1;
  if (ok) console.log("通過：" + message);
  else { failures.push(message); console.log("失敗：" + message); }
}

// ---- 課程結構：5 階段、20 課、課號 1-20、id 沿用舊課程對應進度 ----
check(STAGES.length === 5, "階段共 5 個（實際 " + STAGES.length + "）");
check(STAGES.map((s) => s.id).join(",") === "foundation,drivetrain,intake,shooter,integration",
  "階段 id 依序為 foundation/drivetrain/intake/shooter/integration");
check(STAGES.every((s) => s.title && s.description && s.subsystem), "每階段都有標題、說明與子系統名稱");
check(LESSONS.length === 20, "課程共 20 堂（實際 " + LESSONS.length + "）");
check(new Set(LESSONS.map((l) => l.id)).size === 20, "課程 id 不重複");
check(LESSONS.map((l) => l.number).join(",") === Array.from({ length: 20 }, (_, i) => i + 1).join(","),
  "課號 1-20 連續且依序");
const EXPECTED_IDS = ["java-1", "java-2", "java-3", "java-4", "git-1",
  "wpilib-2", "wpilib-3", "sensors-1", "sensors-3", "sensors-2",
  "ir-3", "command-1", "command-2",
  "ir-1", "command-3", "sensors-4", "ir-2",
  "wpilib-1", "git-2", "ir-4"];
check(LESSONS.map((l) => l.id).join(",") === EXPECTED_IDS.join(","),
  "20 課 id 與順序符合規格（舊 id 對應既有進度）");
const stageCounts = STAGES.map((s) => getLessonsByStage(s.id).length);
check(stageCounts.join(",") === "5,5,3,4,3", "各階段課數 5/5/3/4/3（實際 " + stageCounts.join("/") + "）");
check(LESSONS.every((l) => STAGES.some((s) => s.id === l.stageId)), "每堂課的 stageId 都對應到存在的階段");
check(LESSONS.every((l) => l.title && l.summary && l.taskIntro && l.content.length > 0),
  "每堂課都有標題、摘要、驗收任務說明與教學內容");
check(LESSONS.every((l) => l.content.length >= 8), "每堂課教學內容至少 8 段");
check(LESSONS.every((l) => l.content.every((c) => typeof c === "string" && c.trim().length > 0)),
  "每堂課教學內容段落皆非空字串");

// ---- 教學細節與測驗 ----
let detailsOk = true;
const DETAIL_KINDS = new Set(["concept", "why", "steps", "table", "mistake", "tip"]);
for (const lesson of LESSONS) {
  if (!lesson.details || lesson.details.length < 3 || lesson.details.length > 5) detailsOk = false;
  if (!lesson.details.every((d) => DETAIL_KINDS.has(d.kind) && d.title)) detailsOk = false;
  if (!lesson.details.some((d) => d.kind === "mistake")) detailsOk = false;
  for (const d of lesson.details || []) {
    const hasBody = (d.body && d.body.trim()) || (d.items && d.items.length > 0) ||
      (d.headers && d.rows && d.rows.length > 0);
    if (!hasBody) detailsOk = false;
  }
}
check(detailsOk, "每堂課有 3–5 個教學細節區塊（含常見錯誤、內容非空）");
let quizOk = true;
let quizCount = 0;
for (const lesson of LESSONS) {
  if (lesson.quiz.length < 3) quizOk = false;
  for (const q of lesson.quiz) {
    quizCount += 1;
    if (!q.question || !q.question.trim()) quizOk = false;
    if (!Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex >= q.options.length) quizOk = false;
    if (!q.explanation || !q.explanation.trim()) quizOk = false;
    if (q.options.length < 2) quizOk = false;
    if (new Set(q.options).size !== q.options.length) quizOk = false;
  }
}
check(quizOk, "全部 " + quizCount + " 題測驗（每課至少 3 題）answerIndex 在範圍內、選項不重複且每題有解說");

// ---- 階段一判題：課 1-5 共 14 題 rb-，且 worker 題庫真的有這些題 ----
const judgeLessons = LESSONS.filter((l) => l.judgeProblemIds.length > 0);
const allJudgeIds = judgeLessons.flatMap((l) => l.judgeProblemIds);
check(judgeLessons.map((l) => l.number).join(",") === "1,2,3,4,5",
  "判題課為課 1-5（實際 " + judgeLessons.map((l) => l.number).join(",") + "）");
check(allJudgeIds.length === 14, "階段一判題共 14 題（實際 " + allJudgeIds.length + "）");
check(new Set(allJudgeIds).size === 14, "判題題目 id 不重複");
check(allJudgeIds.every((id) => /^rb-[a-z0-9-]+$/.test(id)), "判題題目 id 皆為 rb- 前綴");
const robotProblemsSrc = readFileSync(join(root, "worker/src/robot-problems.js"), "utf8");
check(allJudgeIds.every((id) => robotProblemsSrc.includes('"' + id + '"')),
  "14 道判題題目都存在於 worker/src/robot-problems.js 題庫");

// ---- 課 6-20 模擬驗收：ROBOT_TASKS 15 課、starter 簽名正確 ----
const simLessons = LESSONS.filter((l) => isSimulationLesson(l));
check(simLessons.length === 15, "模擬驗收課程共 15 堂（課 6-20，實際 " + simLessons.length + "）");
check(simLessons.map((l) => l.number).join(",") ===
  Array.from({ length: 15 }, (_, i) => i + 6).join(","), "模擬驗收課號為 6-20");
check(Object.keys(ROBOT_TASKS).length === 15 && ROBOT_TASK_ORDER.length === 15,
  "ROBOT_TASKS 共 15 課");
check(ROBOT_TASK_ORDER.join(",") === simLessons.map((l) => l.id).join(","),
  "ROBOT_TASK_ORDER 與課 6-20 id 順序一致");
let tasksOk = true;
for (const lessonId of ROBOT_TASK_ORDER) {
  const task = ROBOT_TASKS[lessonId];
  if (!task || task.lessonId !== lessonId) tasksOk = false;
  if (!task.goal || !task.hint || !task.apiDoc || task.apiDoc.length === 0) tasksOk = false;
  if (!task.sensorNames.length || !task.outputFields.length) tasksOk = false;
  if (!(task.timeoutSec > 0)) tasksOk = false;
  if (typeof task.create !== "function") tasksOk = false;
  try {
    const { params, fields } = transpileStudentJava(task.starter);
    if (params.join(",") !== task.sensorNames.join(",")) tasksOk = false;
    if (!task.outputFields.every((f) => fields.includes(f))) tasksOk = false;
  } catch { tasksOk = false; }
  const state = task.create();
  const sensors = state.sensors();
  if (!task.sensorNames.every((n) => typeof sensors[n] === "number")) tasksOk = false;
}
check(tasksOk, "15 課驗收任務介面齊全（goal/apiDoc/hint/timeout、starter 簽名、sensors 完整）");

// harness starter 單一來源同步：src/data/harness-starters.ts 必須與
// server/harness/starters/<lessonId>.java 逐字一致（由
// scripts/gen-harness-starters.mjs 產生，勿手改）。
check(HARNESS_STARTER_ORDER.join(",") === ROBOT_TASK_ORDER.join(","),
  "HARNESS_STARTER_ORDER 與 ROBOT_TASK_ORDER 一致");
let startersSync = true;
for (const lessonId of ROBOT_TASK_ORDER) {
  try {
    const source = readFileSync(
      join(root, "server", "harness", "starters", lessonId + ".java"), "utf8");
    if (HARNESS_STARTERS[lessonId] !== source) startersSync = false;
  } catch { startersSync = false; }
}
check(startersSync,
  "harness-starters.ts 與 server/harness/starters/*.java 同步（15 課逐字一致）");
check(LESSONS.every((l) => (l.judgeProblemIds.length > 0) !== Boolean(ROBOT_TASKS[l.id])),
  "每堂課恰有一種驗收方式（判題或模擬，不重疊不遺漏）");

// 禁止字樣檢查：只掃出貨的程式碼與設定（src/、worker/、migrations/、
// scripts/、index.html、public/），不掃 .source-b/ 參考來源、計畫文件、
// dist/ 建置產物與 node_modules。
// 「Google Drive」是課程上傳的合法功能名稱（非 Google 登入），檢查前先剔除；
// OAuth 仍全禁（整併版不做 Google／OAuth 登入）。
// TODO：學員 starter 與匯出範本刻意以 TODO 標示待填處（規格要求），
// 僅下列學生面範本檔豁免 TODO 一字，其餘檔案與其他禁字照常全禁。
const TODO_ALLOWED = new Set([
  "src/lib/robot-sim.ts",       // 課 6-20 starter 的 TODO 提示
  "src/lib/robot-export.ts",    // 匯出 Robot.java 範本的 TODO 註解
  "src/pages/learn/LessonPage.tsx", // 匯出說明文字提到 TODO 標示
  "scripts/test-robot-course.mjs",  // 測試名稱「starter（未填 TODO）」
  "src/data/robot-course.ts",       // 課 20 內容說明匯出檔以 TODO 標示未完成段落
  "scripts/test-fixes.mjs",         // 斷言 starter 含 TODO 提示
  "src/data/harness-starters.ts",   // 產生的 harness starter 含 TODO 提示
  "src/lib/wpilib-export.ts",       // 匯出專案骨架的 TODO 註解
  "scripts/test-wpilib-export.mjs"  // 斷言匯出骨架含 TODO 標示
]);
const SHIPPED = ["src", "worker", "migrations", "scripts", "index.html", "public"];
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "dist") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}
const banned = ["TO" + "DO", "Goo" + "gle", "OAu" + "th"];
let bannedFound = [];
for (const rel of SHIPPED) {
  const target = join(root, rel);
  const files = statSync(target).isDirectory() ? walk(target) : [target];
  for (const file of files) {
    const relPath = file.replace(root + "/", "");
    // 跳過檢查器本身：它為了檢查必然要在程式碼與註解裡寫出被禁字樣
    //（與 banned 清單用字串拼接避開自我命中同一道理）。
    if (relPath === "scripts/validate.mjs") continue;
    let text = readFileSync(file, "utf8");
    // 允許「Google Drive」功能名稱（與「Google 雲端硬碟」中文寫法）
    text = text.replaceAll("Google Drive", "").replaceAll("Google 雲端硬碟", "").replaceAll("Google AI Studio", "");
    for (const word of banned) {
      if (word === "TO" + "DO" && TODO_ALLOWED.has(relPath)) continue;
      if (text.includes(word)) bannedFound.push(relPath + " 含有「" + word + "」");
    }
  }
}
check(bannedFound.length === 0, bannedFound.length === 0
  ? "出貨程式碼皆無禁止字樣（Google Drive 功能名稱、學生範本 TODO 除外）"
  : bannedFound.join("；"));

// 迴歸檢查（2026-12-11 事故）：正式建置的 JS bundle 必須含有正式 Worker
// 網址，否則前端會打相對路徑、被 SPA fallback 回傳 index.html，整個 API
// 靜默失效。需先 npm run build 再跑本驗證。
const WORKER_HOST = "frc-learning-api.justinsung1019-2.workers.dev";
let bundleOk = false;
let bundleNote = "";
try {
  const assetDir = join(root, "dist", "assets");
  const jsFiles = readdirSync(assetDir).filter((n) => n.endsWith(".js"));
  bundleOk = jsFiles.some((n) => readFileSync(join(assetDir, n), "utf8").includes(WORKER_HOST));
  bundleNote = jsFiles.length ? "dist/assets 共 " + jsFiles.length + " 個 JS" : "dist/assets 沒有 JS 檔案";
} catch {
  bundleNote = "找不到 dist/assets，請先 npm run build";
}
check(bundleOk, "dist JS bundle 含有正式 Worker 網址 " + WORKER_HOST + "（" + bundleNote + "）");

console.log("\n共檢查 " + checks + " 項，" + (failures.length ? "失敗 " + failures.length + " 項" : "全部通過") + "。");
if (failures.length) process.exit(1);
