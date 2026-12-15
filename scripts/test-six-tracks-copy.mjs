// 六主線文案一致性測試（2026-12-16）。
// 背景：新增配電與氣動／比賽實務／公關行政後，官網種子與備援文案
// 仍寫「三主線」，加工導覽仍寫舊 10 課（含機具操作）。
// 注意：線上 CMS 已發布內容不在此測試範圍，需幹部在後台同步更新。
// 用法：node scripts/test-six-tracks-copy.mjs
import { readFileSync } from "node:fs";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const seed = read("src/lib/site-content.ts");
const fallback = read("src/pages/public/OfficialSite.tsx");
const guide = read("docs/網站導覽說明.md");
const machining = read("src/data/machining-course.ts");

const STALE = /三條同等主線|Three equal learning tracks|程式、繪圖、加工技能主線|程式、繪圖、加工）配合|programming, CAD, and machining tracks/;
check("官網種子無三主線舊文案", !STALE.test(seed));
check("官網備援無三主線舊文案", !STALE.test(fallback));
for (const [name, text] of [["種子", seed], ["備援", fallback]]) {
  check(name + " platformDesc 寫六條主線", /六條同等主線/.test(text) && /Six equal learning tracks/.test(text));
  check(name + " 列出三條新主線", ["配電與氣動", "比賽實務", "公關行政"].every((t) => text.includes(t)));
  check(name + " platformTags 含六主線標籤", ["配電與氣動主線", "比賽實務主線", "公關行政主線"].every((t) => text.includes(t)));
}
check("導覽加工組為 9 課原理版", guide.includes("加工 9 課（原理版") && guide.includes("**加工組（9 課，原理版）**"));
check("導覽無加工舊 10 課/機具操作敘述", !/加工組（10 課）|車床／銑床/.test(guide));
check("加工課程資料實際 9 課", (machining.match(/^\s+number: \d+,/gm) || []).length === 9);
check("導覽加工順序與課程資料一致", guide.includes("安全原理（必過）→ 度量衡 → 測量工具") && guide.includes("切割原理 → 孔加工原理 → 公差管理"));

console.log(`\ntest-six-tracks-copy: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
