// 暗色模式可讀性回歸測試（2026-12-16 使用者回報「暗色模式會有東西無法顯示」）。
// 稽核發現：硬編碼淺底無文字色（暗色白字疊淺底）、淺底配深字徽章、
// 深字落在深底、淺色邊框、模擬 SVG 淺底設計卻切深底、原生控制項
// 無 color-scheme、destructive 文字對深底僅 2.0:1、邊界 token 過淡。
// 修法在 globals.css 的 .dark 覆寫區塊；本測試以 WCAG 公式實際計算
// 覆寫後的對比，並掃描全站確保新寫的淺底/深字 utility 都有覆寫涵蓋。
// 用法：node scripts/test-dark-mode.mjs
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
const css = read("src/globals.css");
const allSrc = tsxFiles("src").map((f) => read(f)).join("\n");

// --- 色彩工具 ---
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function lum([r, g, b]) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const ratioRgb = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
function hslLum(h, s, l) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
}
const ratioHsl = (a, b) => {
  const [hi, lo] = [hslLum(...a), hslLum(...b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const DARK_BG = hex("#020817");
const DARK_FG = hex("#f8fafc");

// 解析 .dark 覆寫規則：selector -> {background-color, color}
function darkRule(cls) {
  const esc = cls.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = css.match(new RegExp(`\\.dark \\.${esc}(?:\\s|,)[^}]*\\{([^}]*)\\}`));
  if (!m) return null;
  const body = m[1];
  const bg = body.match(/background-color:\s*(#[0-9a-f]{6}|rgb\([^)]+\))/i)?.[1];
  const color = body.match(/(?:^|;)\s*color:\s*(#[0-9a-f]{6})/i)?.[1];
  return { bg, color };
}
function parseColor(c) {
  if (!c) return null;
  if (c.startsWith("#")) return { rgb: hex(c), a: 1 };
  const m = c.match(/rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)/);
  if (!m) return null;
  return { rgb: [+m[1], +m[2], +m[3]], a: m[4] ? +m[4] : 1 };
}
const overDark = ({ rgb, a }) => rgb.map((v, i) => v * a + DARK_BG[i] * (1 - a));

console.log("\n== 暗色模式：token ==");
check("color-scheme light/dark 已設定（原生 select/捲軸跟隨主題）",
  /:root \{[^}]*color-scheme: light/.test(css) && /\.dark \{[^}]*color-scheme: dark/.test(css));
const darkTokens = css.match(/\.dark \{([\s\S]*?)\n  \}/)?.[1] || "";
const tok = (name) => {
  const m = darkTokens.match(new RegExp(`${name}:\\s*([\\d.]+) ([\\d.]+)% ([\\d.]+)%`));
  return m ? [+m[1], +m[2], +m[3]] : null;
};
const destructive = tok("--destructive"), destructiveFg = tok("--destructive-foreground");
check("暗色 destructive 文字對深底 ≥4.5:1（原 2.0:1）",
  destructive && ratioHsl(destructive, [222.2, 84, 4.9]) >= 4.5,
  destructive ? ratioHsl(destructive, [222.2, 84, 4.9]).toFixed(2) + ":1" : "找不到 token");
check("暗色 destructive 按鈕前景對底色 ≥4.5:1",
  destructive && destructiveFg && ratioHsl(destructiveFg, destructive) >= 4.5,
  destructive && destructiveFg ? ratioHsl(destructiveFg, destructive).toFixed(2) + ":1" : "");
const darkBorder = tok("--border"), darkInput = tok("--input");
check("暗色 border 對深底 ≥2:1、input ≥3:1（WCAG 1.4.11）",
  darkBorder && darkInput && ratioHsl(darkBorder, [222.2, 84, 4.9]) >= 2 && ratioHsl(darkInput, [222.2, 84, 4.9]) >= 3,
  darkBorder && darkInput
    ? `border ${ratioHsl(darkBorder, [222.2, 84, 4.9]).toFixed(2)}:1 input ${ratioHsl(darkInput, [222.2, 84, 4.9]).toFixed(2)}:1` : "");

console.log("\n== 暗色模式：淺底 utility 覆寫對比 ==");
// 全站實際用到的淺底 utility 必須有 .dark 覆寫，且覆寫後文字對比 ≥4.5
const lightBgUsed = [...new Set(allSrc.match(/\bbg-(?:white|slate-(?:50|100|200)|gray-(?:50|100|200)|amber-(?:50|100)|yellow-(?:50|100)|green-(?:50|100)|emerald-(?:50|100)|red-(?:50|100)|rose-(?:50|100)|blue-(?:50|100)|sky-(?:50|100)|violet-(?:50|100)|orange-(?:50|100)|cyan-(?:50|100)|teal-(?:50|100)|lime-(?:50|100)|pink-(?:50|100)|indigo-(?:50|100)|purple-(?:50|100)|stone-(?:50|100|200)|zinc-(?:50|100|200)|neutral-(?:50|100|200))\b/g) || [])];
for (const cls of lightBgUsed.sort()) {
  const rule = darkRule(cls);
  if (!rule?.bg) { check(`.${cls} 有暗色覆寫`, false, "缺覆寫，暗色下白字疊淺底"); continue; }
  const bg = overDark(parseColor(rule.bg));
  const fg = rule.color ? hex(rule.color) : DARK_FG;
  check(`.${cls} 暗色底/字對比 ≥4.5:1`, ratioRgb(fg, bg) >= 4.5, ratioRgb(fg, bg).toFixed(2) + ":1");
}

console.log("\n== 暗色模式：深字 utility 覆寫對比 ==");
const darkTextUsed = [...new Set(allSrc.match(/\btext-(?:slate-(?:500|600|700|800|900)|gray-(?:500|600|700|800|900)|blue-(?:600|700|800)|sky-(?:600|700)|cyan-(?:600|700)|red-(?:600|700|800)|rose-(?:600|700|800)|green-(?:600|700|800)|emerald-(?:600|700|800)|teal-(?:600|700)|amber-(?:600|700|800|900)|yellow-(?:600|700)|orange-(?:600|700)|violet-(?:600|700|800)|indigo-(?:600|700)|purple-(?:600|700)|pink-(?:600|700)|lime-(?:600|700))\b/g) || [])];
for (const cls of darkTextUsed.sort()) {
  const rule = darkRule(cls);
  if (!rule?.color) { check(`.${cls} 有暗色覆寫`, false, "缺覆寫，深字落在深底"); continue; }
  check(`.${cls} 暗色對深底 ≥4.5:1`, ratioRgb(hex(rule.color), DARK_BG) >= 4.5,
    ratioRgb(hex(rule.color), DARK_BG).toFixed(2) + ":1");
}

console.log("\n== 暗色模式：例外與元件 ==");
check("模擬 SVG 暗色給淺色圖紙底（內部 #334155 標籤才看得見）",
  /\.dark svg\[role="img"\] \{ background-color: #f8fafc/.test(css));
check("白板畫布維持白底（.whiteboard-surface 例外 + 元件標記）",
  css.includes(".dark .whiteboard-surface.bg-white") &&
  read("src/components/whiteboard-canvas.tsx").includes("whiteboard-surface"));
check("便利貼粉彩底深字例外（.note-pastel + 元件標記）",
  css.includes(".dark .note-pastel .text-slate-800") &&
  read("src/pages/Whiteboards.tsx").includes("note-pastel"));
check("課程後台選取分頁暗色反白（bg-slate-900 在深底會消失）",
  (read("src/pages/admin/CourseContentAdmin.tsx").match(/dark:bg-slate-100 dark:text-slate-900/g) || []).length >= 2);
check("淺色邊框有暗色覆寫（border-amber-300/blue-200 等）",
  css.includes(".dark .border-amber-300") && css.includes(".dark .border-blue-200") &&
  css.includes(".dark .border-slate-200"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
