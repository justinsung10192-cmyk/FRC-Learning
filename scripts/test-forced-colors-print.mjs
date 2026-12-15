// forced-colors（Windows 高對比）＋列印樣式盤點測試（2026-12-16 持續優化）。
// 原則：強制配色會移除 box-shadow/漸層/背景色，只靠這些傳達的狀態
// （焦點環、漸層文字、checked/active/selected、進度/滑桿填充）必須
// 改用系統色補回；不用 forced-color-adjust:none 硬保留品牌色。
// 列印：深色底、未捲到的 reveal、漸層透明文字、導覽/fixed 底欄
// 不得讓紙本缺字或重複。正常螢幕呈現不變。
// 用法：node scripts/test-forced-colors-print.mjs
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
const css = read("src/globals.css");
const fcStart = css.indexOf("@media (forced-colors: active)");
const fcEnd = css.indexOf("::selection", fcStart);
const fc = fcStart >= 0 ? css.slice(fcStart, fcEnd > fcStart ? fcEnd : undefined) : "";
const prStart = css.indexOf("@media print");
const pr = prStart >= 0 ? css.slice(prStart) : "";

console.log("\n== forced-colors ==");
check("globals.css 有 forced-colors 區塊", fcStart >= 0 && fc.length > 500);
check("焦點環 Highlight 且 !important（蓋過 outline-none，ring 陰影會被移除）",
  fc.includes("outline: 2px solid Highlight !important"));
check("漸層文字改 CanvasText 且移除背景圖（含 -webkit-text-fill-color）",
  fc.includes(".official-gradient-text, .official-gradient-text-ink")
  && fc.includes("color: CanvasText !important")
  && fc.includes("-webkit-text-fill-color: CanvasText"));
check("漸層描邊卡改實線邊界、裝飾 orb/glow 隱藏",
  fc.includes(".official-gradient-border") && fc.includes("border: 1px solid CanvasText")
  && fc.includes(".official-glow::after"));
check("選取狀態（radio/pressed/selected/highlighted）改 Highlight/HighlightText",
  fc.includes('[role="radio"][aria-checked="true"]')
  && fc.includes('[aria-pressed="true"]')
  && fc.includes('[aria-selected="true"]')
  && fc.includes("[data-highlighted]")
  && fc.includes("background: Highlight !important")
  && fc.includes("color: HighlightText !important"));
check("分頁 active 與側邊欄目前頁有 outline 區分（不只背景色）",
  fc.includes('[role="tab"][data-state="active"]')
  && fc.includes('[data-sidebar="menu-button"][data-active="true"]'));
check("switch/checkbox 勾選狀態用系統色（thumb 亦然）",
  fc.includes('button[role="switch"][data-state="checked"]')
  && fc.includes('button[role="switch"][data-state="checked"] > span')
  && fc.includes('button[role="checkbox"][data-state="checked"]'));
check("進度條有邊界且填充 Highlight",
  fc.includes('[role="progressbar"]') && fc.includes('[role="progressbar"] > div'));
check("滑桿 track/range/thumb 有系統色區分",
  fc.includes('div:has(> [role="slider"]) > span:first-child > span')
  && fc.includes('[role="slider"]'));
check("skeleton 補 GrayText 邊界、disabled 用 GrayText",
  fc.includes(".animate-pulse") && fc.includes("GrayText"));
check("全站未用 forced-color-adjust:none 硬保留品牌色",
  !all.some(([, t]) => t.includes("forced-color-adjust:")) && !css.includes("forced-color-adjust:"));
const radioChecked = all.reduce((n, [, t]) => n + (t.match(/aria-checked=/g) || []).length, 0);
check("aria-checked 用法存在且被全域選擇器覆蓋（新增用法自動涵蓋）", radioChecked >= 10, `${radioChecked} 處`);

console.log("\n== 列印 ==");
check("globals.css 有 @media print 且設定頁邊距", prStart >= 0 && pr.includes("@page { margin: 15mm; }"));
check("列印強制白底黑字、移除陰影/動畫（深色模式亦然）",
  pr.includes("background: #fff !important") && pr.includes("color: #000 !important")
  && pr.includes("box-shadow: none !important") && pr.includes("animation: none !important"));
check("未捲到的 reveal/hero-in 列印時可見",
  pr.includes(".official-reveal, .official-hero-in") && pr.includes("opacity: 1 !important"));
check("漸層文字列印不透明消失", pr.includes("-webkit-text-fill-color: #000"));
check("導覽/側邊欄/裝飾 marquee 列印隱藏",
  pr.includes("nav,") && pr.includes('[data-sidebar="sidebar"]') && pr.includes(".official-marquee"));
check("sticky 列印改 static、外連網址附印、表頭跨頁重複",
  pr.includes('[class*="sticky"] { position: static !important; }')
  && pr.includes('main a[href^="http"]::after')
  && pr.includes("thead { display: table-header-group; }"));
const fixedBars = all.filter(([, t]) => t.includes("fixed inset-x-0 bottom-0"));
check("fixed 底欄/離線橫幅皆 print:hidden",
  fixedBars.length >= 3 && fixedBars.every(([, t]) =>
    [...t.matchAll(/className="([^"]*fixed inset-x-0 bottom-0[^"]*)"/g)]
      .every((m) => m[1].includes("print:hidden"))),
  `${fixedBars.length} 檔`);
check("AppHeader 列印隱藏", read("src/components/layout/AppHeader.tsx").includes("print:hidden"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
