// prefers-contrast: more（增加對比偏好）盤點測試（2026-12-16 持續優化）。
// 原則：使用者開啟增加對比時，同一配色須更強——design token 覆寫為主
// （muted 輔助文字、primary 主按鈕白字、border/input 邊界、destructive），
// 硬編碼狀態/連結色補齊；正常模式 token 與呈現完全不變。
// 對比值以 WCAG 相對亮度公式實際計算，不只比對字串。
// 用法：node scripts/test-prefers-contrast.mjs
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
const pcStart = css.indexOf("@media (prefers-contrast: more)");
const pcEnd = css.indexOf("@media (prefers-reduced-motion: reduce)", pcStart);
const pc = pcStart >= 0 ? css.slice(pcStart, pcEnd > pcStart ? pcEnd : undefined) : "";
const before = pcStart >= 0 ? css.slice(0, pcStart) : css;

// 解析區塊內某選擇器的 token（值格式 "H S% L%"）
function tokens(selector) {
  const m = pc.match(new RegExp(selector.replace(".", "\\.") + " \\{([^}]*)\\}"));
  const out = {};
  if (m) for (const t of m[1].matchAll(/(--[\w-]+):\s*([\d.]+) ([\d.]+)% ([\d.]+)%/g))
    out[t[1]] = [+t[2], +t[3], +t[4]];
  return out;
}
function luminance([h, s, l]) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
}
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const WHITE = [0, 0, 100], DARK_BG = [222.2, 84, 4.9];
const L = tokens(":root"), D = tokens(".dark");

console.log("\n== prefers-contrast: more ==");
check("globals.css 有 prefers-contrast 區塊（base+utilities 兩層）",
  pcStart >= 0 && pc.includes("@layer base") && pc.includes("@layer utilities"));
check("正常模式 token 未被改動（primary 70%/muted-fg 46.9% 仍在區塊外）",
  before.includes("--primary: 221 100% 70%") && before.includes("--muted-foreground: 215.4 16.3% 46.9%"));
check("淺色 primary 白字對比 ≥6:1（原 2.84:1）",
  ratio(WHITE, L["--primary"]) >= 6, ratio(WHITE, L["--primary"]).toFixed(2) + ":1");
check("淺色 muted-foreground 白底 ≥7:1、muted 底 ≥6:1（原 4.75/4.34:1）",
  ratio(L["--muted-foreground"], WHITE) >= 7 && ratio(L["--muted-foreground"], L["--muted"]) >= 6,
  `${ratio(L["--muted-foreground"], WHITE).toFixed(2)}/${ratio(L["--muted-foreground"], L["--muted"]).toFixed(2)}:1`);
check("淺色 border/input 對白底 ≥3:1（原 1.23:1）",
  ratio(L["--border"], WHITE) >= 3 && ratio(L["--input"], WHITE) >= 3,
  `${ratio(L["--border"], WHITE).toFixed(2)}/${ratio(L["--input"], WHITE).toFixed(2)}:1`);
check("淺色 destructive 白字 ≥5.5:1（原 3.76:1）、ring 對白底 ≥7:1",
  ratio(WHITE, L["--destructive"]) >= 5.5 && ratio(L["--ring"], WHITE) >= 7);
check("深色 muted-foreground 深底 ≥10:1、muted 底 ≥7:1（原 7.80/5.70:1）",
  ratio(D["--muted-foreground"], DARK_BG) >= 10 && ratio(D["--muted-foreground"], D["--muted"]) >= 7,
  `${ratio(D["--muted-foreground"], DARK_BG).toFixed(2)}/${ratio(D["--muted-foreground"], D["--muted"]).toFixed(2)}:1`);
check("深色 border/input 對深底 ≥3:1（原 1.37:1）",
  ratio(D["--border"], DARK_BG) >= 3 && ratio(D["--input"], DARK_BG) >= 3,
  `${ratio(D["--border"], DARK_BG).toFixed(2)}/${ratio(D["--input"], DARK_BG).toFixed(2)}:1`);
check("深色 destructive 文字與按鈕前景皆 ≥5.5:1（原文字 2.00:1）",
  ratio(D["--destructive"], DARK_BG) >= 5.5
  && ratio(D["--destructive-foreground"], D["--destructive"]) >= 5.5);
check("深色 primary 對深底 ≥8:1、sidebar token 同步覆寫（淺/深）",
  ratio(D["--primary"], DARK_BG) >= 8
  && L["--sidebar-primary"] && L["--sidebar-border"] && D["--sidebar-primary"] && D["--sidebar-border"]);
check("焦點環加粗 3px、placeholder 不再半透明疊加",
  pc.includes(":focus-visible { outline-width: 3px; }") && pc.includes("::placeholder { opacity: 1; }"));
check("硬編碼狀態色：淺色加深、深色（含無 dark: 變體）提亮",
  pc.includes(".text-red-600 { color: #991b1b; }")
  && pc.includes(".dark .text-red-600") && pc.includes(".dark .text-green-700")
  && pc.includes(".text-green-700 { color: #166534; }"));
check("藍色連結淺色加深、深色提亮（原本深底僅約 3.7:1）",
  pc.includes("a.text-blue-600, a.text-blue-700 { color: #1e40af; }")
  && pc.includes(".dark a.text-blue-600"));
check("綠色主按鈕白字加深底色（只限綠底+白字組合，不動進度條）",
  pc.includes(".bg-green-600.text-white { background-color: #15803d; }")
  && pc.includes(".bg-emerald-600.text-white { background-color: #047857; }"));
check("disabled opacity 提高至 0.75、skeleton/分頁 active 補邊界",
  pc.includes(":disabled, [aria-disabled=\"true\"], [data-disabled] { opacity: 0.75 !important; }")
  && pc.includes(".animate-pulse { outline: 1px solid hsl(var(--border)); }")
  && pc.includes('[role="tab"][data-state="active"]'));
const mutedUse = all.reduce((n, [, t]) => n + (t.match(/text-muted-foreground/g) || []).length, 0);
const disabledUse = all.reduce((n, [, t]) => n + (t.match(/disabled:opacity-50/g) || []).length, 0);
check("token/全域選擇器覆蓋面存在（新增用法自動涵蓋）",
  mutedUse >= 100 && disabledUse >= 10, `muted ${mutedUse} 處、disabled:opacity-50 ${disabledUse} 處`);
check("既有 forced-colors/reduced-motion/print 區塊未被移除",
  css.includes("@media (forced-colors: active)")
  && css.includes("@media (prefers-reduced-motion: reduce)")
  && css.includes("@media print"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
