// 完整性驗證：課程 11 堂、模擬 5 個、檢查 regex 可編譯、測驗答案與解說完整、
// 全站檔案不得出現禁止字樣。執行：node scripts/validate.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { LESSONS, STAGES } from "../frontend/curriculum.js";
import { SIMULATION_TYPES, flywheelSettlesNearTarget } from "../frontend/simulations.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = [];
let checks = 0;
function check(ok, message) {
  checks += 1;
  if (ok) console.log("通過：" + message);
  else { failures.push(message); console.log("失敗：" + message); }
}

check(STAGES.length === 5, "階段共 5 個（實際 " + STAGES.length + "）");
check(LESSONS.length === 11, "課程共 11 堂（實際 " + LESSONS.length + "）");
check(new Set(LESSONS.map((l) => l.id)).size === 11, "課程 id 不重複");
check(LESSONS.every((l) => l.stageId && l.title && l.summary && l.content.length > 0), "每堂課都有階段、標題、摘要與教學內容");
check(LESSONS.every((l) => l.starterCode && l.starterCode.includes("// 練習：")), "每堂課起始程式都有「// 練習：」提示");
check(LESSONS.every((l) => l.checks.length >= 3), "每堂課至少 3 項程式檢查");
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
check(simLessons.length === 5, "含模擬的課程共 5 堂（實際 " + simLessons.length + "）");
check(new Set(simLessons.map((l) => l.simulation)).size === 5, "5 種模擬各不相同：" + simLessons.map((l) => l.simulation).join("、"));
check(SIMULATION_TYPES.length === 5, "模擬種類共 5 種");

const settled = flywheelSettlesNearTarget(3500, 400);
check(settled > 3000 && settled < 4000 && Number.isFinite(settled), "飛輪目標 3500 RPM 收斂到 " + settled.toFixed(0) + " RPM（合理範圍 3000–4000，無天文數字）");

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}
const banned = ["TO" + "DO", "Goo" + "gle", "OAu" + "th"];
let bannedFound = [];
for (const file of walk(root)) {
  const text = readFileSync(file, "utf8");
  for (const word of banned) {
    if (text.includes(word)) bannedFound.push(file.replace(root + "/", "") + " 含有「" + word + "」");
  }
}
check(bannedFound.length === 0, bannedFound.length === 0 ? "全站檔案皆無禁止字樣" : bannedFound.join("；"));

console.log("\n共檢查 " + checks + " 項，" + (failures.length ? "失敗 " + failures.length + " 項" : "全部通過") + "。");
if (failures.length) process.exit(1);
