// 語意日期 <time dateTime> 守衛（2026-12-17 夜間優化）。
// 全站原本只有官網新聞 1 處 <time>（且 dateTime 未驗真實曆日，
// CMS 填 2026-02-30 會輸出無效 dateTime），公告/作業截止/簽到/
// 會議/通知/白板/後台版本等 33 處日期皆純文字，輔助科技與
// 瀏覽器無機器可讀值。修法：共用 <DateTime>（顯示文字與既有
// formatDate 台北時間完全相同）＋ dateTimeAttr() 驗證/正規化；
// 值損壞時不輸出 <time>（無 dateTime 的 time 內容須為合法日期）。
// aria-label 與 CSV 匯出內的日期字串維持純文字（非元素內容）。
// 用法：node scripts/test-semantic-datetime.mjs
import { readFileSync, readdirSync } from "node:fs";
import { dateTimeAttr, formatDate } from "../src/lib/format.ts";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

// dateTimeAttr 行為（直接 import 真實模組）
check("合法純日期原值回傳", dateTimeAttr("2026-12-17") === "2026-12-17");
check("非真實曆日回 undefined", dateTimeAttr("2026-02-30") === undefined
  && dateTimeAttr("2026-13-01") === undefined);
check("ISO 時間正規化含時區",
  dateTimeAttr("2026-12-17T12:00:00+08:00") === "2026-12-17T04:00:00.000Z",
  dateTimeAttr("2026-12-17T12:00:00+08:00"));
check("損壞/空值回 undefined", dateTimeAttr("garbage") === undefined
  && dateTimeAttr(null) === undefined && dateTimeAttr(undefined) === undefined
  && dateTimeAttr("") === undefined);
check("顯示文字不變（formatDate 台北時間）",
  formatDate("2026-12-17T12:00:00+08:00", true).includes("2026/12/17")
  && formatDate("2026-12-17T12:00:00+08:00", true).includes("12:00"));

// 元件：損壞值不得輸出 <time>，合法值輸出 dateTime
const comp = read("src/components/date-time.tsx");
check("DateTime 合法值輸出 <time dateTime={attr}>",
  comp.includes("<time dateTime={attr}"));
check("DateTime 損壞值退回純文字（不輸出 time）",
  comp.includes("if (!attr) return <>{text}</>;"));

// 全站盤點：<DateTime> 33 處 / 15 檔
function tsxFiles(dir) {
  return readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tsxFiles(dir + e.name + "/")
      : e.name.endsWith(".tsx") ? [dir + e.name] : []);
}
const files = tsxFiles("src/");
const sources = new Map(files.map((f) => [f, read(f)]));
const uses = [...sources.values()]
  .reduce((n, s) => n + (s.match(/<DateTime /g) || []).length, 0);
const useFiles = [...sources].filter(([, s]) => s.includes("<DateTime ")).length;
check("<DateTime> 盤點 33 處", uses === 33, `實際 ${uses}`);
check("<DateTime> 分布 15 檔", useFiles === 15, `實際 ${useFiles}`);

// 殘留 formatDate/formatDateTime 呼叫只能在 aria-label、條件標籤、
// <DateTime> children、CSV 匯出或本地函式定義，不得再直接當 JSX 文字
const allowed = /aria-label|Label = |<DateTime [^>]*>\{formatDate|function formatDate|formatDateTime\(st\.lastActivity\) : ""/;
const stray = [];
for (const [file, src] of sources) {
  if (file === "src/components/date-time.tsx") continue;
  for (const line of src.split("\n")) {
    if (/formatDate(Time)?\(/.test(line) && !allowed.test(line)) {
      stray.push(`${file}: ${line.trim()}`);
    }
  }
}
check("無未包 <time> 的日期 JSX 文字殘留", stray.length === 0, stray.join(" | "));

// 官網新聞：dateTime 先經 dateTimeAttr 驗真實曆日
const official = read("src/pages/public/OfficialSite.tsx");
check("官網新聞 dateTime 經 dateTimeAttr 驗證",
  official.includes("dateTime={dateTimeAttr(n.date.slice(0, 10))}")
  && !official.includes("dateTime={n.date.slice(0, 10)}"));

console.log(`\ntest-semantic-datetime: ${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
