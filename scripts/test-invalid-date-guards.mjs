// 無效日期解析防護測試（2026-12-16 持續優化）。
// 用法：node scripts/test-invalid-date-guards.mjs
// 盤點結論：target=_blank rel、console 殘留、interval/listener 清理、
// 圖片 alt/loading、http 連結皆已齊全；真缺口在無效日期——
// formatDate 純日期分支不驗真實曆日（2026-02-30 照樣顯示）、
// SignoffForm 直接 toLocaleString 會顯示英文 Invalid Date、
// Meetings 編輯遇損壞 meeting_date 時 toISOString() 拋 RangeError
// 使對話框打不開。修法見 src/lib/format.ts、SignoffForm、Meetings。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { formatDate } from "../src/lib/format.ts";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

// formatDate 行為（直接 import 真實模組）
check("合法純日期照常顯示", formatDate("2026-12-16") === "2026/12/16");
check("閏日 2024-02-29 合法", formatDate("2024-02-29") === "2024/02/29");
check("2026-02-30 非真實曆日回 —", formatDate("2026-02-30") === "—");
check("2026-13-01 月份越界回 —", formatDate("2026-13-01") === "—");
check("2026-00-10 月份為 0 回 —", formatDate("2026-00-10") === "—");
check("2025-02-29 非閏年回 —", formatDate("2025-02-29") === "—");
check("損壞字串回 —", formatDate("garbage", true) === "—");
check("null/undefined 回 —", formatDate(null) === "—" && formatDate(undefined) === "—");
check("合法 ISO 轉台北時間",
  formatDate("2026-12-16T12:00:00Z", true).includes("2026/12/16") &&
  formatDate("2026-12-16T12:00:00Z", true).includes("20:00"));

// SignoffForm 不得再直接格式化未驗證日期
const signoff = read("src/pages/learn/SignoffForm.tsx");
check("SignoffForm 改走 formatDate",
  signoff.includes("formatDate(submission.createdAt, true)") &&
  signoff.includes("formatDate(submission.reviewedAt, true)"));
check("SignoffForm 無未防護 toLocaleString",
  !signoff.includes("toLocaleString"));

// Meetings 編輯：損壞日期留空、不拋錯
const meetings = read("src/pages/Meetings.tsx");
check("Meetings openEdit 有 NaN 防護",
  meetings.includes("Number.isNaN(ms)"));
check("Meetings 不再直接對未驗證日期 toISOString",
  !meetings.includes("new Date(meeting.meeting_date).getTime() + 8"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
