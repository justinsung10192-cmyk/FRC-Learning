// 焦點可見複查測試（2026-12-16 持續優化，WCAG 2.4.7 Focus Visible）。
// 與 01:33 的 2.4.13（焦點外觀：粗細/對比/裁切）分工：本支只驗
// 「鍵盤焦點一定有指示」——全域 :focus-visible 環存在、任何
// outline-none 必有 ring-2 替代（無例外）、無其他移除預設 outline
// 的寫法、skip link 本身與其程式化焦點目標（兩個 main）皆有指示。
// 2026-12-16 盤點：全站 82 tsx 僅 AppLayout main 與 OfficialSite
// MainTag 兩處裸 outline-none（skip link/換頁移焦點目標，鍵盤啟用
// 後焦點落在整頁容器卻無任何指示），補 focus-visible inset 環
// （inset 不被 sticky header/版面邊緣裁切、滑鼠換頁不顯示、正常
// 視覺不變）；其餘 outline-none 皆已有 ring-2，原生 button/a/input/
// select/textarea/summary/video/iframe 靠全域環，皆未重做。
// 新增裸 outline-none、focus:outline-none、CSS 移除 outline 會失敗。
// 真瀏覽器鍵盤實測不在範圍。用：node scripts/test-focus-visible.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
function tsxFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(join(root, p)).isDirectory()) return tsxFiles(p);
    return n.endsWith(".tsx") ? [p] : [];
  });
}
const all = tsxFiles("src").map((f) => [f, read(f)]);
const byPath = Object.fromEntries(all);
const css = read("src/globals.css");

// --- 全域焦點環：未自帶樣式的互動元素靠它 ---
check("全域 :focus-visible outline 2px + offset 2px 存在",
  /:focus-visible \{\s*outline: 2px solid hsl\(var\(--ring\)\);\s*outline-offset: 2px;/.test(css));
check("forced-colors 焦點環 !important（蓋過 outline-none）",
  css.includes("outline: 2px solid Highlight !important;"));

// --- 動態掃描：outline-none 必有 ring-2 替代，無任何例外 ---
const bareOutline = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (line.includes("outline-none") && !line.includes("ring-2"))
      bareOutline.push(`${f}: ${line.trim().slice(0, 80)}`);
check("所有 outline-none 同行皆有 ring-2 替代（主地標亦不例外）",
  bareOutline.length === 0, bareOutline.join(" | "));

// --- 動態掃描：其他移除焦點指示的寫法 ---
const removal = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (/focus:outline-none|focus-visible:ring-0|focus:ring-0|outline-hidden/.test(line))
      removal.push(`${f}: ${line.trim().slice(0, 80)}`);
check("無 focus:outline-none / ring-0 / outline-hidden",
  removal.length === 0, removal.join(" | "));
const cssRemoval = css.split("\n").filter((l) =>
  /outline:\s*(none|0)\b/.test(l) && !l.trim().startsWith("*") && !l.trim().startsWith("/*"));
check("globals.css 無 outline: none/0 移除全域環",
  cssRemoval.length === 0, cssRemoval.join(" | "));

// --- 動態掃描：focus-visible:ring-2 必帶 ring 色 token（無色環可能看不見；
// 非焦點的選取狀態 ring-2 如 ring-primary 不在此列） ---
const ringNoColor = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (line.includes("focus-visible:ring-2") && !/ring-(ring|sidebar-ring)/.test(line))
      ringNoColor.push(`${f}: ${line.trim().slice(0, 80)}`);
check("所有 focus-visible:ring-2 同行皆有 ring-ring/ring-sidebar-ring 色",
  ringNoColor.length === 0, ringNoColor.join(" | "));

// --- 程式化焦點目標（skip link / 換頁移焦點）：inset 環 ---
check("AppLayout main 有 focus-visible inset 環",
  byPath["src/components/layout/AppLayout.tsx"].includes(
    'id="main-content" tabIndex={-1} className="flex-1 px-4 py-6 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'));
check("OfficialSite MainTag 有 focus-visible inset 環",
  byPath["src/pages/public/OfficialSite.tsx"].includes(
    'id="top" tabIndex={-1} className="flex flex-col outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"'));

// --- skip link 本身聚焦時可見 ---
check("AppLayout skip link focus 現形 + ring-2",
  byPath["src/components/layout/AppLayout.tsx"].includes("focus:not-sr-only")
  && byPath["src/components/layout/AppLayout.tsx"].includes("focus:ring-2 focus:ring-ring"));
const officialSkip = byPath["src/pages/public/OfficialSite.tsx"].split("\n")
  .find((l) => l.includes('href="#top"') && l.includes("sr-only")) || "";
check("OfficialSite skip link focus 現形且未移除 outline（靠全域環）",
  officialSkip.includes("focus:not-sr-only") && !officialSkip.includes("outline-none"));

// --- 原生可聚焦元素未被移除指示（summary/video/iframe 靠全域環） ---
const nativeBare = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (/<(summary|video|iframe)\b/.test(line) && line.includes("outline-none"))
      nativeBare.push(f);
check("summary/video/iframe 無 outline-none（全域環適用）",
  nativeBare.length === 0, nativeBare.join(" "));

// --- tabIndex=0 自訂互動元素必有環（白板便條把手） ---
check("Whiteboards 便條把手 tabIndex=0 有 inset 環",
  byPath["src/pages/Whiteboards.tsx"].includes(
    "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"));

// --- SidebarRail tabIndex=-1（滑鼠拖曳軌）未移除 outline，鍵盤替代存在 ---
const sidebar = byPath["src/components/ui/sidebar.tsx"];
const rail = sidebar.slice(sidebar.indexOf("SidebarRail ="), sidebar.indexOf("SidebarInset ="));
check("SidebarRail 未移除 outline 且有 SidebarTrigger 鍵盤替代",
  !rail.includes("outline-none") && sidebar.includes("SidebarTrigger"));

console.log(`\ntest-focus-visible: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
