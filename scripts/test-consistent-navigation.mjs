// 一致性導覽/辨識測試（2026-12-16 持續優化，WCAG 3.2.3/3.2.4）。
// 用法：node scripts/test-consistent-navigation.mjs
// 盤點結論：官網 nav/頁尾同源 t.nav、外部連結 NewWindowHint、搜尋欄
// SearchField、刪除 Trash2/新增 Plus/取消/載入中… 等已一致；本輪補
// 課程上下課 nav 標籤與上一課/下一課辨識、側欄同圖示多功能去重、
// 分頁標題對齊側欄名稱、重新整理圖示、新增按鈕圖示、送出/儲存用詞。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { titleForPath } from "../src/lib/route-meta.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const root = new URL("../src", import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".tsx")) files.push(p);
  }
})(root);
const srcOf = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));

console.log("\n== 重複導覽標籤（3.2.3） ==");
const unlabeledNav = [];
for (const [f, t] of srcOf) {
  for (const m of t.matchAll(/<nav\b[^>]*>/gs)) {
    if (!m[0].includes("aria-label")) unlabeledNav.push(f.split("/src/")[1]);
  }
}
check("全站 <nav> 皆有 aria-label", unlabeledNav.length === 0, unlabeledNav.join(", "));
for (const f of ["src/pages/learn/LessonPage.tsx", "src/pages/learn/TrackLessonPage.tsx"]) {
  const t = read(f);
  check(`${f} 上下課導覽標籤＋上一課/下一課辨識`,
    t.includes('aria-label="課程上下課導覽"')
    && t.includes('<span className="sr-only">上一課：</span>')
    && t.includes('<span className="sr-only">下一課：</span>'));
}
check("OJ 上下題導覽標籤仍在（對照組）",
  read("src/pages/oj/OjProblem.tsx").includes('aria-label="題目上下題導覽"'));
const official = read("src/pages/public/OfficialSite.tsx");
check("官網桌機/手機 nav 與頁尾同源 t.nav（順序名稱一致）",
  (official.match(/\{t\.nav\.map\(/g) || []).length === 3
  && official.includes('aria-label={L(lang, "官網導覽"')
  && official.includes('"頁尾導覽"'));

console.log("\n== 同功能同辨識（3.2.4） ==");
const sidebar = read("src/components/layout/AppSidebar.tsx");
const navBlock = sidebar.slice(sidebar.indexOf("const NAV_ITEMS"), sidebar.indexOf("];", sidebar.indexOf("const NAV_ITEMS")));
const navIcons = [...navBlock.matchAll(/icon: (\w+)/g)].map((m) => m[1]);
check("側欄主選單圖示不重複（一圖示一功能）",
  new Set(navIcons).size === navIcons.length, navIcons.join(","));
const adminIcons = [...sidebar.matchAll(/tooltip="[^"]+"[\s\S]{0,300}?<(\w+) \/>/g)].map((m) => m[1]);
check("側欄幹部/管理圖示不與主選單重複",
  adminIcons.every((i) => !navIcons.includes(i)) && new Set(adminIcons).size === adminIcons.length,
  adminIcons.join(","));
check("公關行政主線不再與站內公告共用 Megaphone", sidebar.includes("icon: HeartHandshake"));
check("公開資料管理頁首圖示與側欄一致（ContactRound）",
  read("src/pages/admin/PublicProfilesAdmin.tsx").includes("<ContactRound"));
check("首頁快捷卡名稱對齊側欄（繪圖主線（Fusion））",
  read("src/pages/Index.tsx").includes('title: "繪圖主線（Fusion）"'));
check("分頁標題對齊側欄：出席率報表", titleForPath("/attendance-report").startsWith("出席率報表"));
check("分頁標題對齊側欄：主線簽核與總覽", titleForPath("/admin/tracks").startsWith("主線簽核與總覽"));
check("簽核頁標題單一名稱（無技能主線簽核與總覽變體）",
  !read("src/pages/admin/TracksAdmin.tsx").includes('title="技能主線簽核與總覽"'));

console.log("\n== 全站動態掃描：用詞與圖示一致 ==");
const all = [...srcOf.values()].join("\n");
check("無全形＋新增按鈕（統一 Plus 圖示）", !all.includes("＋ 新增") && !all.includes("＋ {addLabel}"));
check("模擬送出用詞統一（無提交品檢結果）", !all.includes("提交品檢結果") && all.includes("送出品檢結果"));
check("草稿用詞統一自動儲存（無自動保存草稿）", !all.includes("自動保存草稿") && all.includes("自動儲存草稿"));
check("錯誤重試標籤統一重新載入（無重新載入清單變體）", !all.includes("重新載入清單"));
const refreshNoIcon = [];
for (const [f, t] of srcOf) {
  const hasRefreshBtn = />\s*重新整理\s*</.test(t) || t.includes(': "重新整理"}');
  if (hasRefreshBtn && !t.includes("RefreshCcw")) refreshNoIcon.push(f.split("/src/")[1]);
}
check("重新整理按鈕皆有 RefreshCcw 圖示", refreshNoIcon.length === 0, refreshNoIcon.join(", "));
const extNoHint = [];
for (const [f, t] of srcOf) {
  if (t.includes('target="_blank"') && !t.includes("NewWindowHint")) extNoHint.push(f.split("/src/")[1]);
}
check("另開新視窗連結皆有 NewWindowHint", extNoHint.length === 0, extNoHint.join(", "));
check("掃描涵蓋全站 tsx", files.length > 50, `${files.length} 檔`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
