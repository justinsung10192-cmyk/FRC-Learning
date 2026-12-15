// CardTitle 標題層級測試（2026-12-16 持續優化，WCAG 1.3.1/2.4.6）。
// 用法：node scripts/test-card-title-levels.mjs
// 盤點結論：CardTitle 原固定 h3。全站 5 頁使用——Account、
// PublicProfilesAdmin、AdminAccounts 區段卡直接位於 h1 下（跳 h2）；
// AdminAccounts 三個統計數字被當 h3 標題（標題導覽出現純數字）；
// OjProblem 兩張卡與輸入/輸出說明 h2 同層卻是 h3（誤巢狀於範例下）；
// SiteContentAdmin 變更清單卡在 h2 之前（跳級）、文字欄位群組 h3
// 與其卡片標題 h3 同層（應 h4），其餘卡在 h2 之下 h3 正確。
// 修法：CardTitle 新增 as（h2/h3/h4/p，預設 h3 不變），逐頁依脈絡指定，
// 視覺由 className 決定、Tailwind preflight 重置標籤字級，畫面不變。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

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
const rel = (f) => f.split("/src/")[1];
const srcOf = new Map(files.map((f) => [rel(f), readFileSync(f, "utf8")]));

// 每個 CardTitle 用法的 as 值（null = 預設 h3），依原始碼順序。
const usagesOf = (t) =>
  [...t.matchAll(/<CardTitle(?:\s+as="([a-z0-9]+)")?[\s>]/g)].map((m) => m[1] ?? null);

console.log("\n== CardTitle 元件 ==");
const card = read("src/components/ui/card.tsx");
check("CardTitle 支援 as 且預設 h3",
  card.includes('as?: "h2" | "h3" | "h4" | "p"') &&
  card.includes('as: Tag = "h3"') && card.includes("<Tag"));
check("CardTitle 不再固定渲染 h3", !/<h3\s*\n\s*ref=/.test(card));

console.log("\n== 逐頁脈絡 ==");
// 直接位於 h1 之下（或與 h2 同層）的頁面：全部 as="h2"，不得留預設 h3 跳級。
for (const [page, count] of [
  ["pages/Account.tsx", 7],
  ["pages/admin/PublicProfilesAdmin.tsx", 2],
  ["pages/oj/OjProblem.tsx", 2],
]) {
  const u = usagesOf(srcOf.get(page));
  check(`${page} CardTitle 全為 h2（${count} 處）`,
    u.length === count && u.every((a) => a === "h2"), JSON.stringify(u));
}
// AdminAccounts：PageHeader 為 h1；統計數字非標題（p），區段卡為 h2。
const aa = usagesOf(srcOf.get("pages/AdminAccounts.tsx"));
check("AdminAccounts 統計數字 as=p、區段卡 as=h2",
  JSON.stringify(aa) === JSON.stringify(["p", "p", "p", "h2", "h2", "h2", "h2"]),
  JSON.stringify(aa));
// SiteContentAdmin：變更清單在 h2 之前故 h2；其餘（含 ListShell）都在
// h2 區段之下，維持預設 h3。ListShell 定義在檔案前段、實際渲染於 h2 後。
const scText = srcOf.get("pages/admin/SiteContentAdmin.tsx");
const sc = usagesOf(scText);
check("SiteContentAdmin 僅變更清單 as=h2、其餘預設 h3",
  sc.filter((a) => a === "h2").length === 1 &&
  sc.filter((a) => a === null).length === sc.length - 1 &&
  scText.includes('<CardTitle as="h2" className="text-lg">變更清單'),
  JSON.stringify(sc));
const h2Pos = scText.indexOf("<h2");
check("SiteContentAdmin ListShell 用法皆在 h2 之後",
  [...scText.matchAll(/<ListShell[\s>]/g)].every((m) => m.index > h2Pos));
check("SiteContentAdmin 文字群組標題為 h4（巢狀於卡片 h3 下）",
  scText.includes('<h4 className="font-black">{group}</h4>') &&
  !scText.includes("<h3"));

console.log("\n== 全站動態掃描（新增用法須先分類） ==");
const classified = new Set([
  "pages/Account.tsx", "pages/AdminAccounts.tsx", "pages/oj/OjProblem.tsx",
  "pages/admin/PublicProfilesAdmin.tsx", "pages/admin/SiteContentAdmin.tsx",
]);
const unclassified = [];
const badAs = [];
const numericHeading = [];
for (const [f, t] of srcOf) {
  if (f === "components/ui/card.tsx") continue;
  const u = usagesOf(t);
  if (u.length && !classified.has(f)) unclassified.push(f);
  for (const a of u) if (a && !["h2", "h3", "h4", "p"].includes(a)) badAs.push(`${f}:${a}`);
  // 純數字/計數表達式不得當標題（須 as="p"）。
  for (const m of t.matchAll(/<CardTitle([^>]*)>\{[^}]*?(?:\.length|Count)\}<\/CardTitle>/g)) {
    if (!m[1].includes('as="p"')) numericHeading.push(f);
  }
}
check("CardTitle 使用頁面皆已分類層級", unclassified.length === 0, unclassified.join(", "));
check("as 值皆在允許集合", badAs.length === 0, badAs.join(", "));
check("純數字統計不作標題", numericHeading.length === 0, numericHeading.join(", "));

// 標題序列不得跳級：依原始碼順序取 h1-h6 與 CardTitle 層級（p 略過、
// PageHeader 視為 h1）。SiteContentAdmin 跳過 ListShell 定義處的第一個
// CardTitle（渲染位置在 h2 後，已由上方檢查覆蓋）。
function headingSeq(page, { skipFirstCardTitle = false } = {}) {
  const t = srcOf.get(page);
  const seq = [];
  let skipped = false;
  for (const m of t.matchAll(/<h([1-6])[\s>]|<CardTitle(?:\s+as="([a-z0-9]+)")?[\s>]|<PageHeader[\s>]/g)) {
    if (m[0].startsWith("<PageHeader")) seq.push(1);
    else if (m[1]) seq.push(Number(m[1]));
    else if (skipFirstCardTitle && !skipped) skipped = true;
    else if (m[2] === "p") continue;
    else seq.push(m[2] ? Number(m[2][1]) : 3);
  }
  return seq;
}
for (const [page, opts] of [
  ["pages/Account.tsx", {}],
  ["pages/AdminAccounts.tsx", {}],
  ["pages/oj/OjProblem.tsx", {}],
  ["pages/admin/PublicProfilesAdmin.tsx", {}],
  ["pages/admin/SiteContentAdmin.tsx", { skipFirstCardTitle: true }],
]) {
  const seq = headingSeq(page, opts);
  const noSkip = seq.every((lvl, i) => i === 0 || lvl <= seq[i - 1] + 1);
  check(`${page} 標題序列不跳級`, seq[0] === 1 && noSkip, seq.join(">"));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
