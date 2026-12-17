// 全站搜尋正規化守衛測試（2026-12-16 持續優化）。
// 用法：node scripts/test-search-normalize-guard.mjs
// 問題：課程搜尋（teaching.ts normalizeSearch）有全形轉半形＋多關鍵字
// AND，但全站共用 matchesQuery（page-header.tsx，15 頁使用）只有
// trim＋toLowerCase 子字串比對：中文輸入法打出的「ＷＰＩＬｉｂ」
// 「７５２６」、全形空白、或跨欄位多關鍵字（如「王小明 gmail」
// 同時比對姓名與信箱）都搜不到。另有兩處自寫篩選繞過 matchesQuery
// （SiteContentAdmin 編輯器搜尋、TeachingAdmin 學生搜尋）。
// 修法：matchesQuery 改 NFKC 正規化＋空白拆 token 全欄位 AND；
// 兩處自寫篩選改用 matchesQuery。
// 守衛：page-header 必須含 NFKC 與 token.every；src 內不得再出現
// 自寫 toLowerCase().includes 搜尋比對（teaching.ts 提示關鍵字抽取
// 非使用者搜尋，除外）；行為案例以同一組規則驗證。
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

// --- 原始碼守衛 ---
const header = readFileSync(join(root, "src/components/page-header.tsx"), "utf8");
check("page-header normalizeSearchText 使用 NFKC", header.includes('.normalize("NFKC")'));
check("matchesQuery 多關鍵字 AND（tokens.every）", header.includes("tokens.every"));
check("matchesQuery 空查詢通過", header.includes("tokens.length === 0"));

const ALLOWLIST = new Set(["src/lib/teaching.ts"]); // hintTiers 概念關鍵字抽取，非使用者搜尋
let bypasses = [];
for (const file of walk(join(root, "src"))) {
  if (file.endsWith("robot-game.tsx")) continue;
  const rel = file.slice(root.length);
  if (ALLOWLIST.has(rel)) continue;
  const src = readFileSync(file, "utf8");
  if (src.includes("toLowerCase().includes(")) bypasses.push(rel);
}
check("無自寫 toLowerCase().includes 搜尋比對繞過 matchesQuery",
  bypasses.length === 0, bypasses.join(", ") || "0 處");

// course-checklist 跨主線課程搜尋為純 lib 自行複刻同一規則，須含 NFKC
// 且不得退回 toLowerCase().includes 自寫比對（上方全站掃描已涵蓋後者）。
const checklist = readFileSync(join(root, "src/lib/course-checklist.ts"), "utf8");
check("course-checklist 課程搜尋使用 NFKC 正規化",
  checklist.includes('.normalize("NFKC")') && checklist.includes("tokens.every"));

for (const rel of ["src/pages/admin/SiteContentAdmin.tsx", "src/pages/admin/TeachingAdmin.tsx"]) {
  const src = readFileSync(join(root, rel), "utf8");
  check(`${rel} 使用 matchesQuery`, src.includes("matchesQuery("));
}

// --- 行為案例（與 page-header 相同規則） ---
const normalizeSearchText = (text) =>
  text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const matchesQuery = (query, fields) => {
  const tokens = normalizeSearchText(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return true;
  const haystacks = fields.map((f) => normalizeSearchText(f ?? ""));
  return tokens.every((token) => haystacks.some((h) => h.includes(token)));
};

check("空查詢通過", matchesQuery("  ", ["王小明"]) === true);
check("全形英文搜得到半形欄位", matchesQuery("ＷＰＩＬｉｂ", ["WPILib 2026 課程"]) === true);
check("全形數字搜得到學號", matchesQuery("７５２６", ["7526", "王小明"]) === true);
check("半形查詢搜得到全形欄位", matchesQuery("7526", ["７５２６ 隊"]) === true);
check("全形空白拆關鍵字", matchesQuery("王小明　gmail", ["王小明", "wang@gmail.com"]) === true);
check("跨欄位多關鍵字 AND", matchesQuery("王小明 gmail", ["王小明", "wang@gmail.com"]) === true);
check("多關鍵字缺一不通過", matchesQuery("王小明 yahoo", ["王小明", "wang@gmail.com"]) === false);
check("單一關鍵字子字串行為不變", matchesQuery("射球", ["射球機構教學"]) === true);
check("不相關查詢不通過", matchesQuery("吊掛", ["射球機構教學"]) === false);
check("null 欄位不爆", matchesQuery("王", [null, undefined, "王小明"]) === true);
check("連續空白與大小寫", matchesQuery("  FRC   7526 ", ["frc team 7526"]) === true);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
