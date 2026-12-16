// 滑桿 aria-valuetext 守衛（2026-12-17 持續優化）：
// 原生 range 只朗讀裸數字（0–1 強度還可能被讀成百分比），單位（mm/度/A/psi/inch/幀）讀不到；
// 量測練習的卡爪滑桿刻意不顯示數值，原生值卻會被螢幕閱讀器朗讀洩漏答案，
// 故該滑桿 aria-valuetext 必須是不含數字的固定文字。
// 用法：node scripts/test-slider-valuetext.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../src/", import.meta.url).pathname;
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : (p.endsWith(".tsx") ? [p] : []);
  });
}
const files = walk(root).map((p) => [p.slice(root.length), readFileSync(p, "utf8")]);

console.log("\n== 全站滑桿皆有 aria-valuetext ==");
let totalRange = 0;
let totalValuetext = 0;
for (const [file, src] of files) {
  const ranges = (src.match(/type="range"/g) || []).length;
  const texts = (src.match(/aria-valuetext=/g) || []).length;
  totalRange += ranges;
  totalValuetext += texts;
  if (ranges > 0) check(`${file} 滑桿 ${ranges} 支皆有 valuetext`, texts >= ranges, `valuetext=${texts}`);
}
check("全站滑桿總數與 valuetext 相符", totalRange === totalValuetext && totalRange === 18,
  `range=${totalRange} valuetext=${totalValuetext}`);

console.log("\n== 量測卡爪不洩漏數值 ==");
const measurement = files.find(([f]) => f.endsWith("measurement.tsx"))[1];
const jaw = measurement.match(/aria-valuetext="([^"]*)"/);
check("卡爪 valuetext 為固定文字", !!jaw);
check("卡爪 valuetext 不含數字", !!jaw && !/\d/.test(jaw[1]), jaw ? jaw[1] : "");
check("卡爪 aria-label 明示不顯示數值", measurement.includes("數值刻意不顯示，請讀游標尺"));

console.log("\n== 單位朗讀 ==");
const byFile = Object.fromEntries(files);
check("Fusion 尺寸/深度/偏移讀 mm、角度讀度",
  (byFile["components/track-sims/fusion-sims.tsx"].match(/aria-valuetext=\{`[^`]*mm`\}/g) || []).length === 5
  && (byFile["components/track-sims/fusion-sims.tsx"].match(/aria-valuetext=\{`[^`]*度`\}/g) || []).length === 2);
check("配電/氣動讀 A/psi/inch",
  byFile["components/track-sims/gap-sims.tsx"].includes("aria-valuetext={`${breaker} A`}")
  && byFile["components/track-sims/gap-sims.tsx"].includes("aria-valuetext={`${String(value)} psi`}")
  && byFile["components/track-sims/gap-sims.tsx"].includes("aria-valuetext={`${bore} inch`}"));
check("共用 Slider 元件帶 unit",
  byFile["components/track-sims/fusion-sims2.tsx"].includes("${unit}`}")
  && byFile["components/track-sims/machining-sims2.tsx"].includes("${unit}`}"));
check("軌跡重播讀幀數",
  byFile["pages/learn/LessonPage.tsx"].includes("aria-valuetext={`第 ${replayIndex + 1} 幀，共 ${trajectory.length} 幀`}"));
check("CMS 圓角讀 px、強度不被讀成百分比",
  byFile["pages/admin/SiteContentAdmin.tsx"].includes('k === "radius" ? `${content.style[k]} px`')
  && byFile["pages/admin/SiteContentAdmin.tsx"].includes("aria-valuetext={`${content.animation[k]}`}"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
