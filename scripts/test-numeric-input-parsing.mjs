// 數字輸入解析 NaN/空值防護測試（2026-12-16 持續優化）。
// 用法：node scripts/test-numeric-input-parsing.mjs
// 盤點結論：模擬判定（withinTolerance/withinPct 有 isFinite、期望值非 0）、
// 入學年份（isInteger 擋 NaN）、環境設定（<=0 擋空值）、range/select 皆安全；
// 真缺口有二：(1) 批改分數 Number("")===0，未填被當 0 分送出（前後端皆然）；
// (2) 新增課程標題全空白／長度負數或小數，要等 Drive 上傳完才被後端退件、
// 檔案被補償刪除。修法：批改空值轉 NaN 擋下（明填 0 合法）、課程上傳前驗證。
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

// 行為複刻：批改分數解析（前端）
const parseGrade = (raw) => (raw.trim() === "" ? NaN : Number(raw));
const gradeOk = (raw) => { const s = parseGrade(raw); return Number.isFinite(s) && s >= 0 && s <= 100; };
check("批改未填分數被擋（不再變 0 分）", !gradeOk("") && !gradeOk("   "));
check("批改明填 0 合法", gradeOk("0"));
check("批改 85.5 合法、101/-1/abc 被擋", gradeOk("85.5") && !gradeOk("101") && !gradeOk("-1") && !gradeOk("abc"));

// 行為複刻：批改分數解析（Worker）
const parseWorkerScore = (raw) =>
  typeof raw === "number" || (typeof raw === "string" && raw.trim() !== "") ? Number(raw) : NaN;
check("Worker 缺分數（null/undefined/空字串/布林）皆 NaN",
  [null, undefined, "", "  ", true].every((v) => Number.isNaN(parseWorkerScore(v))));
check("Worker 明填 0 與數字字串合法", parseWorkerScore(0) === 0 && parseWorkerScore("90") === 90);

// 行為複刻：課程長度上傳前驗證
const parseDuration = (raw) => { const t = raw.trim(); return t === "" ? null : Number(t); };
const durationOk = (raw) => { const d = parseDuration(raw); return d === null || (Number.isInteger(d) && d >= 0); };
check("課程長度留空/45/0 合法", durationOk("") && durationOk("45") && durationOk("0"));
check("課程長度 -5/45.5/abc 被擋（上傳前）", !durationOk("-5") && !durationOk("45.5") && !durationOk("abc"));

// 原始碼檢查：修正確實落地且順序正確
const teaching = read("src/pages/admin/TeachingAdmin.tsx");
check("TeachingAdmin 批改空值轉 NaN", teaching.includes('g.score.trim() === "" ? NaN : Number(g.score)'));
const worker = read("worker/src/index.js");
check("Worker 批改拒絕缺分數", worker.includes("const rawScore = body && body.score;") &&
  worker.includes('typeof rawScore === "string" && rawScore.trim() !== ""'));
const courses = read("src/pages/Courses.tsx");
const validateAt = courses.indexOf("上傳前先驗證");
// Drive 已移除（2026-12-17），上傳改校內伺服器 startFileUpload；
// 驗證仍須在開始上傳之前，避免白傳一次才被退件。
const uploadAt = courses.indexOf("startFileUpload(");
check("Courses 驗證在檔案上傳之前", validateAt !== -1 && uploadAt !== -1 && validateAt < uploadAt);
check("Courses 送出用已驗證的 durationMinutes", courses.includes("durationMinutes,") &&
  !courses.includes("Number(form.duration_minutes)"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
