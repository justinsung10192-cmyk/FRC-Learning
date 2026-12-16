// 焦點不被遮擋盤點測試（2026-12-16 持續優化，WCAG 2.4.11 Focus
// Not Obscured）。原則：鍵盤 Tab、錨點跳轉、scrollIntoView 把元素
// 捲入視窗時，sticky header/工具列與 fixed 底欄（官網手機 CTA、
// CMS 儲存列、離線橫幅、toast）不得蓋住焦點元素。修法是
// scroll-padding 補償（globals.css 以 :has() 只在固定層存在時
// 加大，正常版面不變）＋頁尾 padding 保證最後元素捲得出來。
// 刻意取捨：modal（Dialog/Sheet/AlertDialog/Drawer、全螢幕預覽）焦點鎖在
// 內部、搜尋下拉是使用者開啟的浮層、進度條 h-1 裝飾、側欄桌面
// fixed 靠左且內容有 inset、白板/模擬器畫布絕對定位屬二維內容。
// 新增 sticky/fixed 層未補償會在此失敗。真瀏覽器 Tab 實測不在範圍。
// 用法：node scripts/test-focus-not-obscured.mjs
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
const count = (s, sub) => s.split(sub).length - 1;

// --- 全域補償（globals.css） ---
check("html scroll-padding-top calc(5rem+safe-area) 覆蓋 sticky header（min-h-16=64px+上緣 inset）",
  css.includes("scroll-padding-top: calc(5rem + env(safe-area-inset-top));"));
const padBottom = [...css.matchAll(
  /html:has\(\[([a-z-]+)\]\) \{ scroll-padding-bottom: calc\(([\d.]+)rem \+ env\(safe-area-inset-bottom\)\); \}/g)]
  .map((m) => [m[1], parseFloat(m[2])]);
check("固定底欄 scroll-padding-bottom 補償規則齊全（離線/toast/官網CTA/CMS儲存列）",
  JSON.stringify(padBottom.map(([k]) => k)) === JSON.stringify(
    ["data-offline-banner", "data-sonner-toast",
     "data-official-mobile-cta", "data-cms-bottom-bar"]),
  padBottom.map(([k, v]) => `${k}=${v}rem`).join(" "));
check("補償值由小到大排列（多層同時存在取較大者）且皆 ≥5.5rem",
  padBottom.every(([, v], i) => v >= 5.5 && (i === 0 || v >= padBottom[i - 1][1])));
check("CMS 工具列 scroll-padding-top 以量測變數補償、未量測保守 14rem",
  css.includes("html:has([data-cms-toolbar])")
  && css.includes("scroll-padding-top: calc(var(--cms-scroll-pad-top, 14rem) + env(safe-area-inset-top));"));

// --- 動態掃描：fixed 底欄必須有標記且有對應補償 ---
const fixedBottom = [];
for (const [f, s] of all) {
  const lines = s.split("\n");
  lines.forEach((line, i) => {
    if (/\bfixed\b/.test(line) && line.includes("bottom-0"))
      fixedBottom.push([f, lines.slice(Math.max(0, i - 2), i + 1).join(" ")]);
  });
}
// 2026-12-16 盤點修正：另有 2 處 fixed bottom-0 不需 scroll-padding 補償，
// 明列例外、其餘新增仍失敗——drawer.tsx 是 vaul modal（焦點鎖在內部，
// 同 Dialog/Sheet 取捨）；toast.tsx 是 Radix Toast viewport，目前未掛載
// （App 掛的是 sonner，已有 data-sonner-toast 補償），若日後掛載須比照
// sonner 加 data 標記與 :has 補償並移出例外清單。
const fixedBottomExceptions = [
  "src/components/ui/drawer.tsx", "src/components/ui/toast.tsx"];
const fixedBottomCompensated = fixedBottom.filter(
  ([f]) => !fixedBottomExceptions.includes(f));
check("fixed bottom-0 固定層恰 3 處需補償（官網CTA/CMS儲存列/離線橫幅）+2 處明列例外（drawer modal/未掛載 radix toast），新增未盤點會失敗",
  fixedBottomCompensated.length === 3
  && fixedBottom.length === 3 + fixedBottomExceptions.length
  && fixedBottomExceptions.every((f) => fixedBottom.some(([g]) => g === f)),
  fixedBottom.map(([f]) => f).join(" "));
check("每處需補償 fixed 底欄都帶 data 標記且 globals.css 有對應 :has 補償",
  fixedBottomCompensated.every(([, line]) => {
    const m = line.match(/data-[a-z-]+/);
    return m && padBottom.some(([k]) => k === m[0]);
  }));

// --- 動態掃描：sticky 層清單受控 ---
const stickyLines = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (/\bsticky\b/.test(line) && line.includes("className"))
      stickyLines.push([f, line.trim()]);
// 2026-12-17 重新盤點：12-16 遊戲獨立頁新增 GamePage sticky 工具列（第 6 處）。
// 一般模式文件捲動、html scroll-padding-top 5rem 適用；全螢幕時 GamePage 根
// 容器成為捲動容器，另以 scroll-pt calc(7rem+safe-area) 補償換行後工具列高度（約 113px）。
check("sticky 層恰 6 處（AppHeader/官網header/CMS工具列/區塊nav/預覽aside/遊戲工具列），新增須重新盤點",
  stickyLines.length === 6, stickyLines.map(([f]) => f).join(" "));
check("sticky top-0 恰 4 處且皆有補償（全域 5rem、CMS 量測變數或遊戲容器 scroll-pt calc）",
  stickyLines.filter(([, l]) => l.includes("sticky top-0")).length === 4
  && byPath["src/components/layout/AppHeader.tsx"].includes("sticky top-0 z-20")
  && byPath["src/pages/public/OfficialSite.tsx"].includes("sticky top-0 z-40")
  && byPath["src/pages/admin/SiteContentAdmin.tsx"].includes("data-cms-toolbar")
  && byPath["src/pages/public/GamePage.tsx"].includes("sticky top-0 z-40")
  && byPath["src/pages/public/GamePage.tsx"].includes("scroll-pt-[calc(7rem+env(safe-area-inset-top))] overflow-y-auto"));
check("官網草稿預覽橫幅非 sticky（不再蓋住 sticky header 與其焦點）",
  !byPath["src/pages/public/OfficialSite.tsx"].includes("sticky top-0 z-50")
  && byPath["src/pages/public/OfficialSite.tsx"].includes("bg-amber-400 px-4 py-2"));
check("CMS 工具列高度量測寫入 --cms-scroll-pad-top 並在卸載時移除",
  byPath["src/pages/admin/SiteContentAdmin.tsx"].includes("toolbarRef")
  && byPath["src/pages/admin/SiteContentAdmin.tsx"].includes('"--cms-scroll-pad-top", `${el.offsetHeight + 16}px`')
  && byPath["src/pages/admin/SiteContentAdmin.tsx"].includes('removeProperty("--cms-scroll-pad-top")'));

// --- 錨點落點 ---
const official = byPath["src/pages/public/OfficialSite.tsx"];
check("官網錨點區塊 scroll-mt-20 覆蓋（≥15 處）",
  count(official, "scroll-mt-20") >= 15, `${count(official, "scroll-mt-20")} 處`);
const anchorIds = new Set();
for (const [, s] of all)
  for (const m of s.matchAll(/href="#([a-z-]+)"/g)) anchorIds.add(m[1]);
const allSrc = all.map(([, s]) => s).join("\n");
check("站內錨點目標 id 皆存在（top/join/sponsors/main-content/programming-track）",
  [...anchorIds].every((id) => allSrc.includes(`id="${id}"`)),
  [...anchorIds].join(" "));
check("跳到主要內容目標可聚焦（main tabIndex=-1）且 skip link z 高於 header",
  byPath["src/components/layout/AppLayout.tsx"].includes('id="main-content" tabIndex={-1}')
  && byPath["src/components/layout/AppLayout.tsx"].includes("focus:z-50")
  && official.includes("focus:z-[60]"));

// --- 頁尾捲得出（最後焦點元素不被底欄永久蓋住） ---
check("官網頁尾 CTA 淨空 data 屬性（globals calc(6rem+safe-area)）/ CMS 頁面 pb-36（儲存列）",
  official.includes("data-footer-cta-clearance")
  && byPath["src/pages/admin/SiteContentAdmin.tsx"].includes("pb-36"));
check("CMS 預覽捲動容器 scroll-pt-20（內嵌官網 sticky header 不蓋焦點）",
  count(byPath["src/pages/admin/SiteContentAdmin.tsx"], "scroll-pt-20") === 2);
check("離線橫幅/官網CTA/CMS儲存列標記齊全",
  byPath["src/components/OfflineBanner.tsx"].includes("data-offline-banner")
  && official.includes("data-official-mobile-cta")
  && byPath["src/pages/admin/SiteContentAdmin.tsx"].includes("data-cms-bottom-bar"));
check("官網捲動進度條為裝飾（aria-hidden、h-1）不列入遮擋補償",
  official.includes('aria-hidden\n          className="fixed left-0 top-0 z-50 h-1')
  || official.includes("fixed left-0 top-0 z-50 h-1"));
check("既有區塊未移除：reflow clip、forced-colors、prefers-contrast、reduced-motion、print、圖示 flex-shrink",
  css.includes("overflow-x: clip;")
  && css.includes("@media (forced-colors: active)")
  && css.includes("@media (prefers-contrast: more)")
  && css.includes("prefers-reduced-motion")
  && css.includes('[class*="sticky"] { position: static !important; }')
  && css.includes("flex-shrink: 0;"));

console.log(`\ntest-focus-not-obscured: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
