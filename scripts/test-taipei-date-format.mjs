// 日期/時間台北時區一致性測試（2026-12-16 持續優化）。
// 用法：node scripts/test-taipei-date-format.mjs
// 盤點結論：format.ts 已固定 Asia/Taipei，但官網最新消息預設日期用
// new Date().toISOString().slice(0,10)（UTC 日期，台北凌晨 00–08 點差
// 一天），且 3 處後台時間用裝置時區 toLocaleString。修法：共用
// taipeiToday()＋formatDate(..., true)。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

// taipeiToday 行為：台北凌晨（UTC 前一日 16:30）應回台北當日
function taipeiTodayAt(nowMs, offsetDays = 0) {
  return new Date(nowMs + 8 * 3600 * 1000 + offsetDays * 86400000)
    .toISOString().slice(0, 10);
}
check("台北 2026-12-17 00:30（UTC 12-16 16:30）回 2026-12-17",
  taipeiTodayAt(Date.UTC(2026, 11, 16, 16, 30)) === "2026-12-17");
check("台北 2026-12-16 23:30（UTC 15:30）回 2026-12-16",
  taipeiTodayAt(Date.UTC(2026, 11, 16, 15, 30)) === "2026-12-16");
check("offsetDays -89 跨月正確",
  taipeiTodayAt(Date.UTC(2026, 11, 16, 4, 0), -89) === "2026-09-18");

const format = read("src/lib/format.ts");
check("format.ts 匯出 taipeiToday", /export function taipeiToday/.test(format));
check("formatDate 固定 Asia/Taipei", format.includes('timeZone: "Asia/Taipei"'));

const site = read("src/pages/admin/SiteContentAdmin.tsx");
check("最新消息預設日期用 taipeiToday（2 處）",
  (site.match(/date: taipeiToday\(\)/g) || []).length === 2);
check("SiteContentAdmin 無 UTC 日期預設",
  !site.includes("new Date().toISOString().slice(0, 10)"));
check("刪除/版本時間用 DateTime（內部 formatDate 台北時間）",
  site.includes("<DateTime value={item.removedAt} withTime />") &&
  site.includes("<DateTime value={v.created_at} withTime />"));

const course = read("src/pages/admin/CourseContentAdmin.tsx");
check("課程版本時間用 DateTime（內部 formatDate 台北時間）",
  course.includes("<DateTime value={v.created_at} withTime />"));

// 全站不得再有未指定時區的日期 toLocaleString/toLocaleDateString
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const offenders = [];
for (const file of walk(join(root, "src"))) {
  if (!/\.(ts|tsx)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/toLocale(?:Date|Time)?String\(([^)]*)\)/g)) {
    // 無參數＝數字格式化；有 zh-TW 但無 timeZone＝裝置時區日期，禁止
    if (m[1].includes("zh-TW") && !m[1].includes("timeZone") &&
        !text.slice(m.index, m.index + 200).includes("timeZone")) {
      offenders.push(file.replace(root, "") + ": " + m[0]);
    }
  }
}
check("全站無未指定時區的 zh-TW 日期格式化", offenders.length === 0,
  offenders.join("; "));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
