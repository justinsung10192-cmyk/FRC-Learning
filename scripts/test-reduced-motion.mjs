// prefers-reduced-motion 覆蓋盤點測試（2026-12-16 持續優化）。
// 原則：減少動態使用者得到實質降級——CSS animation/transition 近乎瞬間
// 且 delay 歸零、hover 不位移、官網花俏動效停用、JS 自動動畫預設不跑、
// 平滑捲動改 instant；正常使用者視覺不變。載入 spinner 例外放慢保留
// 狀態感知。使用者主動啟動的模擬/影片不強制停用（essential/自選）。
// 用法：node scripts/test-reduced-motion.mjs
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
const rmStart = css.indexOf("@media (prefers-reduced-motion: reduce)");
const rm = rmStart >= 0 ? css.slice(rmStart) : "";

console.log("\n== 全域 CSS 降級 ==");
check("globals.css 有 prefers-reduced-motion 區塊", rmStart >= 0);
check("animation/transition duration 近乎瞬間（保留結束事件）",
  rm.includes("animation-duration: 0.01ms !important")
  && rm.includes("transition-duration: 0.01ms !important")
  && rm.includes("animation-iteration-count: 1 !important"));
check("animation/transition delay 歸零（inline 錯開進場不停在起始狀態）",
  rm.includes("animation-delay: 0ms !important")
  && rm.includes("transition-delay: 0ms !important"));
check("捲動行為改 auto（html 與全域）",
  rm.includes("html { scroll-behavior: auto; }")
  && rm.includes("scroll-behavior: auto !important"));
check("spinner 例外放慢不消失、skeleton 脈衝停靜態",
  rm.includes(".animate-spin") && rm.includes("animation-duration: 2.4s !important")
  && rm.includes(".animate-pulse { animation: none !important; }"));
check("官網花俏動效停用（orb/float/grid/marquee/gradient/glow）",
  [".official-orb", ".official-float", ".official-hero-grid", ".official-marquee",
   ".official-gradient-text", ".official-gradient-border", ".official-glow::after"]
    .every((c) => rm.includes(c)));
check("進場內容不卡在隱藏狀態（hero-in/reveal opacity 1）",
  rm.includes(".official-hero-in { opacity: 1; animation: none; }")
  && rm.includes(".official-reveal { opacity: 1; transform: none; transition: none; }"));
check("視差水印/卡片 hover/tilt 不位移",
  rm.includes(".official-watermark { transform: none; }")
  && rm.includes(".official-card:hover, .official-tilt { transform: none; }"));

console.log("\n== hover 位移 utility 全覆蓋 ==");
// 掃全站實際用到的 hover/group-hover scale/translate/rotate utility，
// 每一個都必須在 reduced 區塊有對應中和選擇器（新增用法會讓測試失敗提醒補上）。
const esc = (u) => "." + u.replace(/([:.\[\]])/g, "\\$1");
const used = new Set();
for (const [, s] of all) {
  for (const m of s.matchAll(/\b(hover|group-hover):(-?(?:scale|translate-[xy]|rotate)-[0-9.\[\]]+)/g)) {
    used.add(`${m[1]}:${m[2]}`);
  }
}
const uncovered = [...used].filter((u) => !rm.includes(esc(u)));
check("全站 hover 位移/縮放 utility 皆有 reduced 中和選擇器",
  used.size > 0 && uncovered.length === 0,
  `${used.size} 種${uncovered.length ? "，未覆蓋：" + uncovered.join(", ") : ""}`);
check("無未處理的 animate-bounce/animate-ping",
  all.every(([, s]) => !s.includes("animate-bounce") && !s.includes("animate-ping")));

console.log("\n== JS 驅動動畫 ==");
const official = read("src/pages/public/OfficialSite.tsx");
check("官網 canvas/計數/tilt/視差皆查 reducedMotion()",
  (official.match(/reducedMotion\(\)/g) ?? []).length >= 5);
check("齒輪嚙合模擬器 reduced 時預設暫停自動旋轉",
  read("src/components/track-sims/fusion-sims2.tsx")
    .includes("useState(() => !prefersReducedMotion())"));
check("全站無寫死 behavior: \"smooth\"（經 lib/motion helper）",
  all.every(([, s]) => !s.includes('behavior: "smooth"') && !s.includes("behavior: 'smooth'")));
// 遊戲玩法影片在使用者選完模式後出現（自選情境、靜音、可跳過），
  // 但減少動態使用者不得自動播放：autoPlay 必須經 prefersReducedMotion 閘門。
  check("影片自動播放僅限非減少動態（autoPlay 經 prefersReducedMotion 閘門）",
    all.every(([, s]) => !/(?<![\w!{])autoPlay(?![={])/.test(s.replace(/autoPlay=\{!prefersReducedMotion\(\)\}/g, "")))
    && all.some(([, s]) => s.includes("autoPlay={!prefersReducedMotion()}")));

console.log("\n== 正常使用者不受影響 ==");
check("一般使用者維持 smooth 捲動與官網動畫定義",
  css.slice(0, rmStart).includes("scroll-behavior: smooth;")
  && css.slice(0, rmStart).includes(".official-marquee { animation: official-marquee 36s"));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
