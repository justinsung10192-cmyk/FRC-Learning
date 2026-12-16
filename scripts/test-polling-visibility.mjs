// 背景分頁輪詢測試（2026-12-16 持續優化）。
// 用法：node scripts/test-polling-visibility.mjs
// 盤點結論：全站網路輪詢共 4 處（AppSidebar 未讀、notification-bell 未讀、
// Brainstorming 提案、Whiteboards 白板）。後三者原本已有 document.hidden
// 守衛，AppSidebar 沒有（背景分頁每 60 秒仍打 Worker）；四處回到前景都
// 要等下一個輪詢週期才更新。修法：背景不輪詢＋visibilitychange 回前景
// 立刻重抓，cleanup 移除監聽。動畫型 interval（齒輪、重播、倒數）不打
// 網路，不在此列。
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

const pollers = [
  ["src/components/layout/AppSidebar.tsx", "AppSidebar 未讀徽章"],
  ["src/components/notification-bell.tsx", "通知鈴鐺未讀"],
  ["src/pages/Brainstorming.tsx", "集思廣益輪詢"],
  ["src/pages/Whiteboards.tsx", "白板輪詢"],
];
for (const [path, label] of pollers) {
  const s = read(path);
  check(`${label}：背景分頁不輪詢（document.hidden 守衛）`,
    /setInterval\(\(\) => \{\s*if \(!document\.hidden\)/.test(s));
  check(`${label}：回前景立刻重抓（visibilitychange）`,
    s.includes('document.addEventListener("visibilitychange", onVisible)'));
  check(`${label}：cleanup 移除監聽`,
    s.includes('document.removeEventListener("visibilitychange", onVisible)'));
}
// AppSidebar 不得再有無守衛的裸 setInterval(load, …)。
check("AppSidebar 無裸 setInterval(load)",
  !read("src/components/layout/AppSidebar.tsx").includes("setInterval(load,"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
