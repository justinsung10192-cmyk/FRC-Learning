// 標題與標籤描述性測試（2026-12-16 持續優化，WCAG 2.4.6）。
// 用法：node scripts/test-headings-labels.mjs
// 盤點結論：全站標題多已描述主題（課程/作業/審計等），表單標籤多為
// 包裹式 label 或 aria-label 且具上下文，公告/作業等清單動作已有
// 「編輯公告：標題」式 aria-label。本輪補：ShowMore 顯示更多帶單位、
// 公開資料管理清單動作帶人名、OJ 篩選 select 補標籤（placeholder
// 不算標籤）、留言刪除帶作者/日期、CMS 手機編輯/預覽標籤與自訂
// 搜尋欄 Esc 清除（改共用 SearchField 會縮窄工具列搜尋並破壞下拉
// 定位，屬版面調整，未做）。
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
const srcOf = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));

console.log("\n== 本輪接線 ==");
check("ShowMore 顯示更多帶單位標籤",
  read("src/components/page-header.tsx").includes("aria-label={`顯示更多${unit}`}"));
const pp = read("src/pages/admin/PublicProfilesAdmin.tsx");
for (const label of ["編輯指導老師：${m.name}", "刪除指導老師：${m.name}",
  "儲存屆次：${m.name}", "下架公開個人資料：${m.name}"]) {
  check(`公開資料管理標籤 ${label.split("：")[0]}`, pp.includes(label));
}
const oj = read("src/pages/oj/OjIndex.tsx");
check("OJ 分類/難度篩選 select 有標籤",
  oj.includes('，依題目分類篩選`}') && oj.includes('，依題目難度篩選`}'));
const bs = read("src/pages/Brainstorming.tsx");
check("留言刪除標籤帶日期/作者、無重複模糊標籤",
  !bs.includes('aria-label="刪除這則留言"') &&
  bs.includes("刪除留言 ${cIdx + 1}（${formatDate(c.created_at, true)}）：${c.content.slice(0, 30)}") &&
  bs.includes("刪除留言 ${cIdx + 1}（${c.author_name ?? \"成員\"}，${formatDate(c.created_at, true)}）：${c.content.slice(0, 30)}"));
const sc = read("src/pages/admin/SiteContentAdmin.tsx");
check("CMS 手機編輯/預覽標籤描述目的",
  sc.includes('aria-label="編輯官網內容"') && sc.includes('aria-label="即時預覽官網"'));
check("CMS 自訂搜尋欄 Esc 清除（對齊 SearchField）",
  sc.includes('if (e.key === "Escape" && searchQ) setSearchQ("")') &&
  sc.includes('if (e.key === "Escape" && textSearch) setTextSearch("")'));

console.log("\n== 全站動態掃描（新增模糊標籤會失敗） ==");
// 清單型模糊動作文字（編輯/刪除/下架/顯示更多）所在按鈕須有 aria-label 上下文。
const vague = [];
for (const [f, t] of srcOf) {
  for (const m of t.matchAll(/<(?:Button|button)\b([^>]*)>([\s\S]{0,200}?)<\/(?:Button|button)>/g)) {
    const text = m[2].replace(/<[^>]+>/g, "").replace(/\{[^}]*\}/g, "").trim();
    if (["編輯", "刪除", "下架", "顯示更多", "查看", "更多"].includes(text) &&
        !m[1].includes("aria-label")) {
      vague.push(`${f.split("/src/")[1]}:${text}`);
    }
  }
}
check("模糊動作按鈕皆有 aria-label 上下文", vague.length === 0, vague.join(", "));
// Radix SelectTrigger 須有 aria-label 或 id（對應 Label htmlFor），placeholder 不算。
const unlabeledSelect = [];
for (const [f, t] of srcOf) {
  if (f.endsWith("components/ui/select.tsx")) continue;
  for (const m of t.matchAll(/<SelectTrigger\b([^>]*)>/g)) {
    if (!m[1].includes("aria-label") && !m[1].includes("id=")) {
      unlabeledSelect.push(f.split("/src/")[1]);
    }
  }
}
check("SelectTrigger 皆有標籤或對應 id", unlabeledSelect.length === 0, unlabeledSelect.join(", "));
// 靜態標題不得為空或純模糊詞。
const badHeading = [];
for (const [f, t] of srcOf) {
  for (const m of t.matchAll(/<h[1-6][^>]*>([^<{]+)<\/h[1-6]>/g)) {
    const text = m[1].trim();
    if (!text || ["更多", "詳情", "內容", "資訊", "其他"].includes(text)) {
      badHeading.push(`${f.split("/src/")[1]}:${text}`);
    }
  }
}
check("靜態標題皆描述主題（非空/非模糊詞）", badHeading.length === 0, badHeading.join(", "));
// aria-label 不得為純模糊詞。
const badAria = [];
for (const [f, t] of srcOf) {
  for (const m of t.matchAll(/aria-label="(更多|查看|編輯|詳情|操作|動作|開啟|前往)"/g)) {
    badAria.push(`${f.split("/src/")[1]}:${m[1]}`);
  }
}
check("aria-label 無純模糊詞", badAria.length === 0, badAria.join(", "));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
