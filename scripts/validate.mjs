// 完整性驗證：課程 20 堂、模擬 5 種、檢查 regex 可編譯、測驗答案與解說完整、
// 實作題與逐行說明完整、全站檔案不得出現禁止字樣。執行：node scripts/validate.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
// 教學移植已完成，import 指整併版目標路徑（Node 24 可直接 import 可抹除語法的 .ts）。
// 檢查邏輯一字未改。
import { LESSONS, STAGES } from "../src/data/curriculum.ts";
import { SIMULATION_TYPES, flywheelSettlesNearTarget } from "../src/lib/simulations.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = [];
let checks = 0;
function check(ok, message) {
  checks += 1;
  if (ok) console.log("通過：" + message);
  else { failures.push(message); console.log("失敗：" + message); }
}

check(STAGES.length === 5, "階段共 5 個（實際 " + STAGES.length + "）");
check(LESSONS.length === 20, "課程共 20 堂（實際 " + LESSONS.length + "）");
check(new Set(LESSONS.map((l) => l.id)).size === 20, "課程 id 不重複");
const ORIGINAL_IDS = ["java-1", "java-2", "java-3", "wpilib-1", "wpilib-2", "command-1", "command-2", "sensors-1", "sensors-2", "ir-1", "ir-2"];
check(ORIGINAL_IDS.every((id) => LESSONS.some((l) => l.id === id)), "原本 11 堂課的 id 全部保留（舊學員進度不斷）");
check(LESSONS.every((l) => l.stageId && l.title && l.summary && l.content.length > 0), "每堂課都有階段、標題、摘要與教學內容");
check(LESSONS.every((l) => l.content.length >= 8), "每堂課教學內容至少 8 段");
check(LESSONS.every((l) => l.starterCode && (l.starterCode.includes("// 練習：") || l.starterCode.includes("# 練習："))), "每堂課起始程式都有「練習：」提示（Java 用 //、Shell 用 #）");
check(LESSONS.every((l) => l.checks.length >= 3), "每堂課至少 3 項程式檢查");
let detailsOk = true;
let exerciseOk = true;
let annotatedOk = true;
const DETAIL_KINDS = new Set(["concept", "why", "steps", "table", "mistake", "tip"]);
for (const lesson of LESSONS) {
  if (!lesson.details || lesson.details.length < 3 || lesson.details.length > 5) detailsOk = false;
  if (!lesson.details.every((d) => DETAIL_KINDS.has(d.kind) && d.title)) detailsOk = false;
  if (!lesson.details.some((d) => d.kind === "mistake")) detailsOk = false;
  if (!lesson.exercises || lesson.exercises.length < 2) exerciseOk = false;
  for (const ex of lesson.exercises || []) {
    if (!ex.exampleCode || !ex.exampleNote || !ex.solution) exerciseOk = false;
    if (!ex.starterCode || !(ex.starterCode.includes("// 練習：") || ex.starterCode.includes("# 練習："))) exerciseOk = false;
    if (!ex.checks || ex.checks.length < 2) exerciseOk = false;
    for (const c of ex.checks) {
      try { new RegExp(c.pattern); } catch { exerciseOk = false; }
      if (!c.hint) exerciseOk = false;
    }
  }
  const ae = lesson.annotatedExample;
  if (!ae || !ae.code || !ae.lines || ae.lines.length !== ae.code.split("\n").length) annotatedOk = false;
  if (!ae || !ae.lines.every((x) => x.note && x.note.trim())) annotatedOk = false;
  if (!ae || !ae.functions || ae.functions.length === 0 || !ae.functions.every((f) => f.name && f.summary)) annotatedOk = false;
}
check(detailsOk, "每堂課有 3–5 個教學細節區塊（含常見錯誤）");
check(exerciseOk, "每堂課至少 2 道實作題（範例＋空白＋檢查規則＋參考答案）");
check(annotatedOk, "每堂課範例程式碼每一行都有逐行說明且有函式說明");
let regexOk = true;
let regexCount = 0;
for (const lesson of LESSONS) {
  for (const c of lesson.checks) {
    regexCount += 1;
    try { new RegExp(c.pattern); } catch { regexOk = false; console.log("失敗：regex 無法編譯：" + lesson.id + " / " + c.id + " / " + c.pattern); }
    if (!c.hint) regexOk = false;
  }
}
check(regexOk, "全部 " + regexCount + " 條檢查規則 regex 皆可編譯且有提示");
let quizOk = true;
let quizCount = 0;
for (const lesson of LESSONS) {
  if (lesson.quiz.length < 2) quizOk = false;
  for (const q of lesson.quiz) {
    quizCount += 1;
    if (!Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex >= q.options.length) quizOk = false;
    if (!q.explanation || !q.explanation.trim()) quizOk = false;
    if (q.options.length < 2) quizOk = false;
  }
}
check(quizOk, "全部 " + quizCount + " 題測驗的 answerIndex 都在選項範圍內且每題有解說");
const simLessons = LESSONS.filter((l) => l.simulation);
check(simLessons.length === 6, "含模擬的課程共 6 堂（實際 " + simLessons.length + "）");
check(new Set(simLessons.map((l) => l.simulation)).size === 5, "5 種模擬齊全：" + [...new Set(simLessons.map((l) => l.simulation))].join("、"));
check(SIMULATION_TYPES.length === 5, "模擬種類共 5 種");

const settled = flywheelSettlesNearTarget(3500, 400);
check(settled > 3000 && settled < 4000 && Number.isFinite(settled), "飛輪目標 3500 RPM 收斂到 " + settled.toFixed(0) + " RPM（合理範圍 3000–4000，無天文數字）");

// 禁止字樣檢查：只掃出貨的程式碼與設定（src/、worker/、migrations/、
// scripts/、index.html、public/），不掃 .source-b/ 參考來源、計畫文件、
// dist/ 建置產物與 node_modules。
// 「Google Drive」是課程上傳的合法功能名稱（非 Google 登入），檢查前先剔除；
// OAuth 仍全禁（整併版不做 Google／OAuth 登入）。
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
    // 跳過檢查器本身：它為了檢查必然要在程式碼與註解裡寫出被禁字樣
    //（與 banned 清單用字串拼接避開自我命中同一道理）。
    if (file.endsWith("scripts/validate.mjs")) continue;
    let text = readFileSync(file, "utf8");
    // 允許「Google Drive」功能名稱（與「Google 雲端硬碟」中文寫法）
    text = text.replaceAll("Google Drive", "").replaceAll("Google 雲端硬碟", "");
    for (const word of banned) {
      if (text.includes(word)) bannedFound.push(file.replace(root + "/", "") + " 含有「" + word + "」");
    }
  }
}
check(bannedFound.length === 0, bannedFound.length === 0 ? "出貨程式碼皆無禁止字樣（Google Drive 功能名稱除外）" : bannedFound.join("；"));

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
