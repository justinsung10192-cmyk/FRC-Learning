// 文字間距覆寫盤點測試（2026-12-16 持續優化，WCAG 1.4.12 Text Spacing）。
// 原則：使用者以書籤工具/擴充套件套用 line-height 1.5、段落間距 2em、
// 字距 0.12em、詞距 0.16em（皆 !important）時，內容不遺失、不被裁切、
// 不重疊。失敗模式是固定 height 裝文字、overflow-hidden/truncate/
// line-clamp 裁切、絕對定位文字互相蓋住、flex 圖示被壓扁；修法是
// min-h 取代 h-、文字可換行長高、數字徽章 nowrap 擴寬而非換行。
// 刻意取捨（摘要 line-clamp、品牌/姓名 truncate、跑馬燈/水印、
// 分頁 nowrap 靠列捲動、白板便條 textarea 內捲）以受控清單計數守住，
// 新增未盤點的裁切會失敗。真瀏覽器套用覆寫實測不在此測試範圍。
// 用法：node scripts/test-text-spacing.mjs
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

// --- 全域防護（globals.css） ---
check("互動元素內圖示 flex-shrink:0（字距變寬時不被壓扁、文字改換行）",
  css.includes('button svg, a svg, label svg, [role="menuitem"] svg,')
  && css.includes('[role="tab"] svg, [role="radio"] svg { flex-shrink: 0; }'));
check("既有區塊未移除：reflow clip/break-word、forced-colors、prefers-contrast、reduced-motion、print",
  css.includes("overflow-x: clip;") && css.includes("overflow-wrap: break-word;")
  && css.includes("@media (forced-colors: active)")
  && css.includes("@media (prefers-contrast: more)")
  && css.includes("@media (prefers-reduced-motion: reduce)")
  && css.includes("@media print"));

// --- 共用 ui 元件：固定高度改 min-h、移除文字裁切 ---
check("Input min-h-11（非固定 h-11）",
  byPath["src/components/ui/input.tsx"].includes('"flex min-h-11 w-full'));
const select = byPath["src/components/ui/select.tsx"];
check("SelectTrigger min-h-11 且選取值可換行（無 line-clamp-1 裁切）、箭頭 shrink-0",
  select.includes('"flex min-h-11 w-full')
  && select.includes("[&>span]:min-w-0 [&>span]:break-words")
  && !select.includes("line-clamp-1")
  && select.includes('<ChevronDown className="h-4 w-4 shrink-0 opacity-50" />'));
check("Badge 可換行置中且不超出容器（max-w-full/whitespace-normal/break-words）",
  byPath["src/components/ui/badge.tsx"].includes(
    "inline-flex max-w-full items-center justify-center whitespace-normal break-words"));
check("TableHead h-12 加 py-2（th 高度為最小值，表頭換行時列長高不裁切）",
  byPath["src/components/ui/table.tsx"].includes('"h-12 px-4 py-2 text-left align-middle'));
const sidebar = byPath["src/components/ui/sidebar.tsx"];
check("SidebarMenuButton min-h-11/min-h-12、標籤不 truncate（overflow-hidden 只剩收合 icon 模式）",
  sidebar.includes('default: "min-h-11 text-sm"')
  && sidebar.includes('lg: "min-h-12 text-sm')
  && !sidebar.includes("[&>span:last-child]:truncate")
  && sidebar.includes("group-data-[collapsible=icon]:overflow-hidden")
  && count(sidebar, "overflow-hidden") === 2); // 收合選單鈕 + SidebarContent 收合
check("SidebarGroupLabel/MenuSubButton/MenuBadge/Input 皆 min-h（非固定 h-）",
  sidebar.includes("flex min-h-8 shrink-0 items-center")
  && sidebar.includes('"flex min-h-7 min-w-0')
  && sidebar.includes("flex min-h-5 min-w-5 items-center justify-center whitespace-nowrap")
  && sidebar.includes('"min-h-8 w-full bg-background shadow-none'));

// --- header 與固定 h-11 文字按鈕 ---
check("AppHeader/官網 header min-h-16+py-2（按鈕換行時 header 長高不重疊）",
  byPath["src/components/layout/AppHeader.tsx"].includes("flex min-h-16 print:hidden items-center")
  && byPath["src/pages/public/OfficialSite.tsx"].includes(
    "mx-auto flex min-h-16 w-full max-w-6xl items-center gap-2 py-2 sm:gap-3 pl-[max(0.75rem,env(safe-area-inset-left))]"));
check("官網桌機導覽列 min-w-0+overflow-x-auto（nowrap 標籤字距變寬時列內捲動、不推擠按鈕）",
  byPath["src/pages/public/OfficialSite.tsx"].includes(
    'className="relative ml-1 hidden min-w-0 items-center gap-0.5 overflow-x-auto xl:flex px-1 py-1"'));
check("白板模式/工具/匯出文字鈕 min-h-11（非固定 h-11）",
  count(byPath["src/pages/Whiteboards.tsx"], 'className="min-h-11 rounded-lg"') >= 2
  && count(byPath["src/components/whiteboard-canvas.tsx"], 'className="min-h-11 rounded-xl px-2.5"') === 3);
check("官網 header 文字鈕 min-h-11（語言/進入平台/登入，icon 選單鈕維持 h-11 w-11）",
  count(byPath["src/pages/public/OfficialSite.tsx"], 'className="min-h-11 rounded-full px-3') === 4);

// --- 數字徽章：nowrap 擴寬，不換行不被 flex 壓縮 ---
check("未讀徽章（鈴鐺絕對定位/側欄 ml-auto）whitespace-nowrap，側欄另 shrink-0",
  byPath["src/components/notification-bell.tsx"].includes(
    "absolute -right-0.5 -top-0.5 whitespace-nowrap rounded-full")
  && byPath["src/components/layout/AppSidebar.tsx"].includes(
    "ml-auto shrink-0 whitespace-nowrap rounded-full bg-primary"));

// --- 檔名/標題 truncate 改換行（短內容外觀不變） ---
check("檔名/路徑/會議標題改 break-all/break-words 換行（上傳進度/作業/課程/首頁）",
  byPath["src/components/upload-progress.tsx"].includes('className="min-w-0 flex-1 break-all font-medium"')
  && byPath["src/pages/Assignments.tsx"].includes('<span className="min-w-0 break-all">{file.path}</span>')
  && byPath["src/pages/Courses.tsx"].includes('<span className="min-w-0 break-all">{course.file_name}</span>')
  && byPath["src/pages/Index.tsx"].includes('<p className="break-words text-sm font-semibold">{m.title}</p>'));

// --- 動態掃描：固定高度只允許圖示/媒體/骨架/滑桿等非文字容器 ---
// 逐 class 字串檢查 standalone h-11/12/14/16（非 min-h/max-h）：
// 同字串有等寬 w-*（圖示方塊）、或屬受控清單（表頭 th、range、
// logo 圖、骨架）才放行；新增固定高度裝文字會失敗。
const fixedH = [];
for (const [f, t] of all) {
  for (const m of t.matchAll(/"([^"\n]*)"|`([^`\n]*)`/g)) {
    const cls = m[1] ?? m[2] ?? "";
    const h = cls.match(/(?<![-\w])h-(11|12|14|16)\b/);
    if (!h) continue;
    if (new RegExp(`(?<![-\\w])w-${h[1]}\\b`).test(cls)) continue; // 方形圖示/頭像/照片
    fixedH.push([f, cls.trim().slice(0, 90)]);
  }
}
const fixedAllowed = ([f, cls]) =>
  (f === "src/components/ui/table.tsx" && cls.startsWith("h-12 px-4 py-2")) || // th 高度為最小值
  cls.includes("accent-blue-600") || // range 滑桿（無文字）
  cls.includes("object-contain") || cls.includes("object-cover") || // logo/照片圖（無文字）
  cls.includes("animate-pulse") || cls.startsWith("h-10") ||
  f === "src/pages/Leaderboard.tsx"; // Skeleton
const fixedBad = fixedH.filter((x) => !fixedAllowed(x));
check("固定 h-11/12/14/16 只剩圖示方塊/表頭/range/logo/骨架（無固定高度裝文字）",
  fixedBad.length === 0,
  `掃描 ${fixedH.length} 處受控，未盤點：${fixedBad.map(([f, c]) => `${f}:${c}`).join(" | ") || "無"}`);

// --- 動態掃描：line-clamp/truncate/nowrap 受控清單 ---
const clampLines = all.flatMap(([f, t]) =>
  t.split("\n").filter((l) => l.includes("line-clamp")).map((l) => [f, l.trim()]));
check("line-clamp 只剩 4 處摘要段落 <p>（設計取捨，點進詳情看全文）",
  clampLines.length === 4 && clampLines.every(([, l]) => l.includes("<p")),
  clampLines.map(([f]) => f).join(", "));
const truncateLines = all.flatMap(([f, t]) =>
  t.split("\n").filter((l) => /(?<![\w.])truncate\b/.test(l) && l.includes("className"))
    .map((l) => [f, l.trim()]));
check("truncate 只剩 7 處受控（成員/校友名有 title、品牌列、使用者名/隊名側欄）",
  truncateLines.length === 7
  && truncateLines.every(([f]) => [
    "src/pages/public/OfficialSite.tsx",
    "src/pages/public/legacy-sections.tsx",
    "src/components/layout/AppHeader.tsx",
    "src/components/layout/AppSidebar.tsx",
  ].includes(f)),
  truncateLines.map(([f]) => f).join(", "));
const nowrapLines = all.flatMap(([f, t]) =>
  t.split("\n").filter((l) => l.includes("whitespace-nowrap") && !l.trim().startsWith("//"))
    .map((l) => [f, l.trim()]));
check("whitespace-nowrap 只剩 8 處受控（裝飾水印/跑馬燈、捲動列導覽/分頁、日期欄、數字徽章）",
  nowrapLines.length === 8,
  nowrapLines.map(([f]) => f).join(", "));

// --- leading-none 不得與固定高度同框（標題/徽章無固定高，覆寫行高可長高） ---
const leadingBad = all.flatMap(([f, t]) =>
  t.split("\n").filter((l) => l.includes("leading-none") && /(?<![-\w])h-\d/.test(l))
    .map((l) => f));
check("leading-none 處皆無固定高度（Card/Dialog 標題、Label、徽章、裝飾水印）",
  leadingBad.length === 0, leadingBad.join(", ") || "無");

// --- 覆蓋面計數：min-h-11 慣例持續擴大 ---
const minH11 = all.reduce((n, [, s]) => n + count(s, "min-h-11"), 0);
check("全站 min-h-11 覆蓋 >=220 處", minH11 >= 220, String(minH11));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
