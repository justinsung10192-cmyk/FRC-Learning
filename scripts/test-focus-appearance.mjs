// 焦點可見強化盤點測試（2026-12-16 持續優化，WCAG 2.4.13 Focus
// Appearance）。原則：焦點指示至少 2px 厚、與相鄰色對比 ≥3:1、
// 不被 overflow 容器裁切、outline-none 必有替代環、:focus-visible
// 一致（滑鼠點擊不顯示環，skip link 例外——任何聚焦都要現形）。
// 2026-12-16 修：淺色 --sidebar-ring 70% 對側欄底僅 2.72:1 改 60%
// （3.97:1）；dropdown/select 選項原只有 focus:bg-accent（對 popover
// 僅 1.09:1）補 inset 環（inset 避免 overflow-y-auto 裁切）；
// TabsTrigger ring-offset-2+ring-2=4px 與 TabsList p-1 齊平易被裁，
// 改 offset-1；藍/綠底按鈕 ring 與底色同色系（對比 1.25:1）補
// ring-offset 以背景色隔開；官網橫向捲動 nav/季節列補 4px padding
// 讓全域 outline（offset2+2px）不被裁；dialog/sheet/select/badge/
// OJ textarea 的 focus: 環統一 focus-visible:。
// 新增 outline-none 無替代、薄環、彩底無 offset 會在此失敗。
// 真瀏覽器鍵盤實測不在範圍。用：node scripts/test-focus-appearance.mjs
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

// --- 對比計算（HSL token → 相對亮度） ---
function lum([h, s, l]) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
}
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
function token(block, name) {
  const m = block.match(new RegExp(`--${name}:\\s*([\\d.]+) ([\\d.]+)% ([\\d.]+)%`));
  return m ? [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])] : null;
}
const light = css.split(".dark {")[0];
const dark = css.split(".dark {")[1].split("}")[0];
for (const [label, block, bgName] of [
  ["淺色 --ring 對 --background", light, "background"],
  ["淺色 --sidebar-ring 對 --sidebar-background", light, "sidebar-background"],
  ["深色 --ring 對 --background", dark, "background"],
  ["深色 --sidebar-ring 對 --sidebar-background", dark, "sidebar-background"],
]) {
  const ringName = label.includes("sidebar") ? "sidebar-ring" : "ring";
  const c = contrast(token(block, ringName), token(block, bgName));
  check(`${label} 對比 ≥3:1`, c >= 3, c.toFixed(2) + ":1");
}

// --- 全域環粗細/forced-colors/prefers-contrast ---
check("全域 :focus-visible outline 2px + offset 2px",
  /:focus-visible \{\s*outline: 2px solid hsl\(var\(--ring\)\);\s*outline-offset: 2px;/.test(css));
check("forced-colors 焦點環 2px Highlight !important",
  css.includes("outline: 2px solid Highlight !important;"));
check("prefers-contrast 全域環加粗 3px",
  css.includes(":focus-visible { outline-width: 3px; }"));

// --- 動態掃描：outline-none 必有替代環（2026-12-16 2.4.7 複查起主地標亦不例外） ---
const bareOutline = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (line.includes("outline-none") && !line.includes("ring-2"))
      bareOutline.push(`${f}: ${line.trim().slice(0, 80)}`);
check("所有 outline-none 同行皆有 ring-2 替代（主地標亦不例外）",
  bareOutline.length === 0, bareOutline.join(" | "));

// --- 動態掃描：焦點環一律 2px、不用 focus: 顯示環（skip link 除外） ---
let thinRing = 0, plainFocusRing = [];
for (const [f, s] of all) {
  thinRing += count(s, "focus-visible:ring-1") + count(s, "focus:ring-1");
  for (const line of s.split("\n"))
    if (/focus:(ring|outline-none)/.test(line) && !line.includes("sr-only"))
      plainFocusRing.push(f);
}
check("無 1px 薄焦點環（focus ring 一律 ring-2）", thinRing === 0);
check("無 focus: 環（統一 focus-visible:，skip link 除外）",
  plainFocusRing.length === 0, plainFocusRing.join(" "));

// --- 選單選項 inset 環（bg-accent 單獨對比不足） ---
const menuInset = count(byPath["src/components/ui/dropdown-menu.tsx"],
  "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring")
  + count(byPath["src/components/ui/select.tsx"],
    "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring");
check("dropdown 4 類 + select 選項皆有 inset 焦點環", menuInset === 5,
  `count=${menuInset}`);

// --- 動態掃描：彩色底（藍/綠 600）+ ring 必有 offset 隔開同色系底 ---
const coloredNoOffset = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (/bg-(blue|green)-600/.test(line) && line.includes("focus-visible:ring-ring")
      && !line.includes("ring-offset-2"))
      coloredNoOffset.push(f);
check("藍/綠底按鈕焦點環皆有 ring-offset-2（不與底色黏連）",
  coloredNoOffset.length === 0, coloredNoOffset.join(" "));

// --- overflow 裁切防護 ---
const tabs = byPath["src/components/ui/tabs.tsx"];
check("TabsList p-1 且 TabsTrigger ring 總外擴 3px（offset-1+ring-2<4px）",
  tabs.includes("overflow-x-auto rounded-md bg-muted p-1")
  && tabs.includes("focus-visible:ring-ring focus-visible:ring-offset-1"));
const official = byPath["src/pages/public/OfficialSite.tsx"];
check("官網橫向捲動 nav 有 px-1 py-1 容納 outline（offset2+2px）",
  official.includes("overflow-x-auto xl:flex px-1 py-1"));
check("官網季節列橫向捲動容器有 pt-1（頂部 outline 不被裁）",
  official.includes("-mt-1 overflow-x-auto pb-2 pt-1"));

// --- 自訂互動元件皆為原生 button（div/span onClick 僅兩處受控例外） ---
// 2026-12-17 重新盤點：舊正規式 [^>]* 會被箭頭函式 => 的 > 截斷而漏抓
// （onClick 前有其他 handler 時），改 (?:[^>]|=>)*? 後實際有兩處：
// (1) robot-game Scratch 分支容器（點選插入點＋拖放區，內含積木按鈕無法
// 改原生 button 亦不宜 role="button" 巢狀互動），已補 tabIndex/Enter/空白
// 鍵盤選取＋focus-visible 環＋aria-label；(2) Whiteboards 便條拖曳把手
// span（role="button"＋tabIndex＋鍵盤移動，既有完整實作）。
// 此處鎖定恰兩處且鍵盤防護齊全，新增 div/span onClick 會失敗。
let divClick = 0;
const divClickFiles = [];
for (const [f, s] of all) {
  const n = (s.match(/<(div|span|li|tr|td)\b(?:[^>]|=>)*?onClick/g) || []).length;
  divClick += n;
  if (n) divClickFiles.push(f);
}
const robotGame = byPath["src/components/robot-game.tsx"];
const whiteboards = byPath["src/pages/Whiteboards.tsx"];
check("div/span/li onClick 恰兩處受控例外（Scratch 分支容器＋便條把手，皆具鍵盤操作與焦點環）",
  divClick === 2
  && divClickFiles.join() === "src/components/robot-game.tsx,src/pages/Whiteboards.tsx"
  && whiteboards.includes('role="button"')
  && whiteboards.includes("aria-pressed={pickedNoteId === note.id}")
  && whiteboards.includes("focus-visible:ring-2 focus-visible:ring-inset")
  && robotGame.includes('role="group"')
  && robotGame.includes("tabIndex={0}")
  && robotGame.includes('e.key === "Enter" || e.key === " "')
  && robotGame.includes("e.target !== e.currentTarget")
  && robotGame.includes("focus-visible:ring-2 focus-visible:ring-ring"),
  divClickFiles.join(" "));

console.log(`\ntest-focus-appearance: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
