// 200%/400% 縮放 reflow 盤點測試（2026-12-16 持續優化，WCAG 1.4.10）。
// 原則：320 CSS px 寬（1280px 螢幕 400% 縮放）無整頁水平捲動、內容
// 不被固定高度裁切；表格/示意圖等二維內容只在自身捲動容器內橫捲。
// 靜態掃描原始碼計數＋斷言關鍵防護存在，新增超寬固定寬度/未包裹
// 表格/nowrap 溢出時會失敗。真瀏覽器縮放實測不在此測試範圍。
// 用法：node scripts/test-reflow-zoom.mjs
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
const count = (s, re) => (s.match(re) || []).length;

// --- 全域防護（globals.css） ---
check("body overflow-x: clip（擋裝飾溢出整頁橫捲、不破壞 sticky）",
  /body \{[^}]*overflow-x: clip;/.test(css));
check("html/body 未用 overflow-x: hidden（會破壞 position: sticky）",
  !/(^|\n)\s*(html|body)[^{]*\{[^}]*overflow-x: hidden/.test(css));
check("body overflow-wrap: break-word（長 Email/URL/檔名可斷行）且 pre 維持 normal",
  /body \{[^}]*overflow-wrap: break-word;/.test(css)
  && css.includes("pre { overflow-wrap: normal; }"));
check("媒體 max-width: 100%（img/video/canvas/iframe/svg）",
  css.includes("img, video, canvas, iframe, svg { max-width: 100%; }"));
check("表單控制項 max-width: 100%（原生 select/input 固有寬度不溢出）",
  css.includes("input, select, textarea { max-width: 100%; }"));

// --- viewport 不封鎖縮放 ---
const indexHtml = read("index.html");
check("viewport width=device-width 且未封鎖縮放（無 maximum-scale/user-scalable=no）",
  indexHtml.includes('content="width=device-width, initial-scale=1.0, viewport-fit=cover"')
  && !/maximum-scale|user-scalable\s*=\s*no/.test(indexHtml));

// --- 表格皆在捲動容器內 ---
let tables = 0; const bareTables = [];
for (const [f, t] of all) {
  for (const m of t.matchAll(/<table\b/g)) {
    tables += 1;
    const before = t.slice(Math.max(0, m.index - 500), m.index);
    if (!/overflow-(x-)?auto/.test(before)) bareTables.push(f);
  }
}
check("所有 <table> 前方皆有 overflow-x-auto/overflow-auto 包裹",
  tables >= 10 && bareTables.length === 0, `${tables} 張表，未包裹：${bareTables.join(",") || "無"}`);

// --- 超寬固定寬度只允許在捲動容器內的表格/示意圖 ---
const wideBad = [];
for (const [f, t] of all) {
  for (const m of t.matchAll(/(?<![\w:-])(min-w|w)-\[(\d+(?:\.\d+)?)px\]/g)) {
    const px = parseFloat(m[2]);
    if (px <= 320) continue;
    const before = t.slice(Math.max(0, m.index - 120), m.index);
    const isTable = before.includes("<table");
    const isSimSvg = px <= 340 && /<svg/.test(t.slice(Math.max(0, m.index - 300), m.index));
    if (!isTable && !isSimSvg) wideBad.push(`${f}:${m[0]}`);
  }
}
check("w-/min-w-[>320px] 只出現在捲動容器內的表格或模擬器示意圖（≤340px）",
  wideBad.length === 0, wideBad.join(",") || "無違規");
const decoWide = [];
for (const [f, t] of all) {
  for (const line of t.split("\n")) {
    if (/(?<![\w:-])w-(80|96)\b/.test(line) && !line.includes("aria-hidden"))
      decoWide.push(f);
  }
}
check("Tailwind w-80/w-96 只用於 aria-hidden 裝飾（官網光暈，section overflow-hidden）",
  decoWide.length === 0, decoWide.join(",") || "無違規");

// --- whitespace-nowrap 只剩受控情境 ---
const nowrapFiles = all.filter(([, t]) => /[\s"]whitespace-nowrap[\s"]/.test(t)).map(([f]) => f);
const nowrapTotal = all.reduce((n, [, t]) => n + count(t, /[\s"]whitespace-nowrap[\s"]/g), 0);
// 2026-12-16 text-spacing 輪新增 3 處數字徽章 nowrap（鈴鐺/側欄未讀數、
// SidebarMenuBadge）：數字不換行改擴寬，屬受控情境，上限 6→8（原 5 處
// 受控 + 3 處徽章；button 仍禁止 nowrap，斷言未弱化）。
check("whitespace-nowrap 只剩水印/跑馬燈/xl 導覽/分頁/表格日期/數字徽章等受控情境（≤8 處）",
  nowrapTotal <= 8 && !byPath["src/components/ui/button.tsx"].includes("gap-2 whitespace-nowrap"),
  `${nowrapTotal} 處：${nowrapFiles.join(", ")}`);

// --- 元件層修正 ---
const button = byPath["src/components/ui/button.tsx"];
check("Button 標籤可換行（whitespace-normal/max-w-full）且高度 min-h-11、icon shrink-0",
  button.includes("max-w-full items-center justify-center gap-2 whitespace-normal")
  && button.includes('default: "min-h-11 px-4 py-2"')
  && button.includes('icon: "h-11 w-11 shrink-0"'));
const tabs = byPath["src/components/ui/tabs.tsx"];
check("TabsList max-w-full + overflow-x-auto + justify-start（溢出時左端可達）",
  tabs.includes("max-w-full items-center justify-start overflow-x-auto"));
check("SidebarInset min-w-0（flex-1 不被寬內容撐出視窗）",
  byPath["src/components/ui/sidebar.tsx"].includes(
    '"relative flex min-h-svh min-w-0 flex-1 flex-col bg-background"'));
const popoverMaxW = all.reduce((n, [, t]) => n + count(t, /max-w-\[calc\(100vw-2rem\)\]/g), 0);
check("dropdown/select/tooltip 浮層 max-w-[calc(100vw-2rem)]（共 ≥4 處）",
  popoverMaxW >= 4, `${popoverMaxW} 處`);
check("dropdown 浮層 max-h-[calc(100dvh-2rem)] + overflow-y-auto（矮視窗可捲）",
  count(byPath["src/components/ui/dropdown-menu.tsx"],
    /max-h-\[calc\(100dvh-2rem\)\][^"]*overflow-y-auto/g) === 2);
check("Sheet max-h-[100dvh] + overflow-y-auto；Dialog/AlertDialog max-h-[90dvh] 可捲",
  byPath["src/components/ui/sheet.tsx"].includes("max-h-[100dvh] gap-4 overflow-y-auto")
  && byPath["src/components/ui/dialog.tsx"].includes("max-h-[90dvh] w-[calc(100%-2rem)]")
  && byPath["src/components/ui/alert-dialog.tsx"].includes("max-h-[90dvh] w-[calc(100%-2rem)]"));

// --- pre/code 可捲或可折行 ---
let pres = 0; const barePres = [];
for (const [f, t] of all) {
  for (const m of t.matchAll(/<pre\b[^>]*>/g)) {
    pres += 1;
    if (!/overflow-(x-)?auto|whitespace-pre-wrap/.test(m[0])) barePres.push(f);
  }
}
check("所有 <pre> 皆可水平捲動或折行（overflow-x-auto/overflow-auto/pre-wrap）",
  pres >= 8 && barePres.length === 0, `${pres} 處，未處理：${barePres.join(",") || "無"}`);

// --- 逐處修正 ---
const att = byPath["src/pages/AttendanceReport.tsx"];
check("AttendanceReport 趨勢列 flex-wrap + 條 min-w-[6rem]（320px 不溢出）",
  att.includes('className="flex flex-wrap items-center gap-3 text-sm"')
  && att.includes('className="h-4 min-w-[6rem] flex-1 overflow-hidden'));
check("AttendanceReport 捲動只包表格（搜尋/排序控制項不跟著橫捲）",
  att.includes('<section className="rounded-2xl border p-4">')
  && att.indexOf('id="report-search"') < att.indexOf('aria-label="個人出席率表（可左右捲動）"')
  && att.includes('<div className="overflow-x-auto" tabIndex={0} role="region" aria-label="個人出席率表（可左右捲動）">\n            <table className="w-full min-w-[640px]'));
const cms = byPath["src/pages/admin/SiteContentAdmin.tsx"];
check("CMS 側邊預覽 overflow-auto（電腦版 1100×0.4 窄容器可橫捲不裁切）",
  cms.includes('className="h-[70vh] scroll-pt-20 overflow-auto rounded-2xl border')
  && count(cms, /overflow-x-hidden/g) === 1);
check("OfflineBanner max-h-[50dvh] 可捲（矮視窗不蓋滿內容）",
  byPath["src/components/OfflineBanner.tsx"].includes("max-h-[50dvh]")
  && byPath["src/components/OfflineBanner.tsx"].includes("overflow-y-auto"));
check("固定底欄有 padding 補償（官網 CTA 頁尾淨空 data 屬性、CMS 工具列 pb-36）",
  byPath["src/pages/public/OfficialSite.tsx"].includes("data-footer-cta-clearance")
  && cms.includes("pb-36"));

// --- 100vw/w-screen/grid 固定欄 ---
const wScreen = all.reduce((n, [, t]) => n + count(t, /w-screen/g), 0);
const vwTotal = all.reduce((n, [, t]) => n + count(t, /100vw/g), 0);
check("無 w-screen；100vw 只出現在浮層 max-w-[calc(100vw-2rem)]",
  wScreen === 0 && vwTotal === popoverMaxW, `w-screen ${wScreen}、100vw ${vwTotal}`);
const gridBad = [];
for (const [f, t] of all) {
  for (const m of t.matchAll(/(?<![\w:-])((?:sm:|md:|lg:|xl:)?grid-cols-\[[^\]]*\d+px[^\]]*\])/g)) {
    if (!/^(sm|md|lg|xl):/.test(m[1])) gridBad.push(`${f}:${m[1]}`);
  }
}
check("grid-cols-[固定px欄] 只在 sm 以上斷點啟用（窄寬單欄堆疊）",
  gridBad.length === 0, gridBad.join(",") || "無違規");

// --- 媒體覆蓋面與既有區塊未被移除 ---
const mediaTags = all.reduce((n, [, t]) =>
  n + count(t, /<(img|iframe|canvas|video)\b/g), 0);
check("媒體標籤覆蓋面存在（img/iframe/canvas/video 由全域 max-width 涵蓋）",
  mediaTags >= 20, `${mediaTags} 個`);
check("既有 forced-colors/prefers-contrast/reduced-motion/print 區塊未被移除",
  css.includes("@media (forced-colors: active)")
  && css.includes("@media (prefers-contrast: more)")
  && css.includes("@media (prefers-reduced-motion: reduce)")
  && css.includes("@media print"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
