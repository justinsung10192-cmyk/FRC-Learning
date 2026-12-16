// CSV 匯出欄位跳脫守衛測試（2026-12-16 持續優化）。
// 用法：node scripts/test-csv-escape-guard.mjs
// 問題：三處 CSV esc（出席率、全班進度、Worker 資料匯出）只擋
// 欄位第一字元為 = + - @，試算表會忽略前置空白，「 =2+2」仍可能
// 被當公式；且欄位含孤立 \r 時未加引號，部分解析器會誤斷列。
// 修法：公式字元前允許任意前置空白（\s*，含 tab/CR/LF）並補
// | % 兩種公式起頭；引號條件補 \r。
// 守衛：凡含 CSV 引號跳脫（replace(/"/g）之檔案，必須同時含
// 新版公式防護與 \r 引號條件，新增匯出漏防護會失敗。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return /\.(tsx?|js)$/.test(e.name) ? [p] : [];
  });
}

const FORMULA_GUARD = String.raw`/^\s*[=+\-@|%]/`;
const QUOTE_GUARD = String.raw`/[",\r\n]/`;
let guarded = 0;
for (const file of [...walk(join(root, "src")), ...walk(join(root, "worker/src"))]) {
  if (file.endsWith("robot-game.tsx")) continue;
  const src = readFileSync(file, "utf8");
  if (!src.includes(String.raw`replace(/"/g`)) continue;
  guarded += 1;
  const rel = file.slice(root.length);
  check(`${rel} 公式防護涵蓋前置空白與 | %`, src.includes(FORMULA_GUARD));
  check(`${rel} 引號條件涵蓋 \\r`, src.includes(QUOTE_GUARD));
}
check("至少找到一處 CSV 跳脫（守衛未失效）", guarded > 0, `共 ${guarded} 檔`);

// 行為驗證：以修法後的同一組規則跑代表性欄位。
const esc = (v) => {
  let s = v == null ? "" : String(v);
  if (/^\s*[=+\-@|%]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
check("前置空白公式被擋", esc(" =2+2") === "' =2+2");
check("tab 開頭公式被擋", esc("\t@SUM(A1)") === "'\t@SUM(A1)");
check("孤立 CR 欄位加引號", esc("甲\r乙") === '"甲\r乙"');
check("引號加倍跳脫", esc('a"b') === '"a""b"');
check("一般中文姓名不變", esc("王小明") === "王小明");
check("前置空白一般文字不變", esc("  王小明") === "  王小明");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
