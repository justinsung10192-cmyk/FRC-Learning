// 可捲動區域鍵盤可達守衛（2026-12-17 持續優化）：
// overflow 捲動容器若無可聚焦子元素，鍵盤使用者（尤其 Safari）無法捲動看被裁掉的
// 程式碼/表格/示意圖右半邊。作法：容器加 tabIndex={0}＋role region/group＋
// aria-label 說明內容與「可捲動」；全域 :focus-visible 已提供焦點環。
// 例外（刻意不加）：導覽列/分頁列/清單等內含連結或按鈕者（焦點移動即捲動）、
// robot-game（另案）、AdminAccounts 外層 CardContent（內層 ui Table 包裝已可聚焦，
// 避免雙重 tab 停靠）、TeachingAdmin 繳交內容 pre（whitespace-pre-wrap 不橫捲）。
// 用法：node scripts/test-scrollable-region-focus.mjs
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const count = (s, re) => (s.match(re) || []).length;

console.log("\n== 程式碼/輸出 pre 可聚焦捲動 ==");
const judge = read("src/components/judge-help.tsx");
check("judge-help CodeBlock pre tabIndex+label", /<pre tabIndex=\{0\} role="group" aria-label=\{`\$\{label\}（可捲動）`\}/.test(judge));
const lesson = read("src/pages/learn/LessonPage.tsx");
for (const label of ["範例輸入", "範例輸出", "編譯錯誤訊息（可捲動）", "程式輸出 log（可捲動）"]) {
  check(`LessonPage ${label}`, lesson.includes(label) && count(lesson, /<pre tabIndex=\{0\}/g) === 4);
}
const teaching = read("src/pages/admin/TeachingAdmin.tsx");
check("TeachingAdmin 唯讀程式碼 pre ×2", count(teaching, /<pre tabIndex=\{0\} role="group" aria-label="(通過驗收版|最新嘗試版)程式碼（可捲動）"/g) === 2);

console.log("\n== 表格包裝可聚焦捲動 ==");
check("ui Table 包裝", read("src/components/ui/table.tsx").includes('overflow-auto" tabIndex={0} role="region" aria-label="表格（可左右捲動）"'));
const tableWrappers = [
  ["src/components/track-sims/gap-sims.tsx", "候選隊伍比較表（可左右捲動）", 1],
  ["src/pages/admin/AdminExtras.tsx", "（可左右捲動）", 2],
  ["src/pages/admin/TracksAdmin.tsx", "技能主線全班總覽表（可左右捲動）", 1],
  ["src/pages/admin/TeachingAdmin.tsx", "（可左右捲動）", 5],
  ["src/pages/AttendanceReport.tsx", "個人出席率表（可左右捲動）", 1],
  ["src/pages/Leaderboard.tsx", "學員排行榜表（可左右捲動）", 1],
  ["src/pages/learn/LessonPage.tsx", "資料表（可左右捲動）", 1],
];
for (const [file, label, n] of tableWrappers) {
  const src = read(file);
  const hits = count(src, new RegExp('tabIndex=\\{0\\}[^>]*aria-label=[^>]*' + label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"));
  check(`${file} 表格包裝 ×${n}`, hits === n, `hits=${hits}`);
}

console.log("\n== 示意圖包裝可聚焦捲動 ==");
check("fusion-sims ×2", count(read("src/components/track-sims/fusion-sims.tsx"), /tabIndex=\{0\} role="group" aria-label="[^"]*示意圖（可左右捲動）"/g) === 2);
check("fusion-sims2 svgWrap ×7", count(read("src/components/track-sims/fusion-sims2.tsx"), /className=\{svgWrap\} tabIndex=\{0\} role="group" aria-label="[^"]*（可左右捲動）"/g) === 7);
check("measurement ×2", count(read("src/components/track-sims/measurement.tsx"), /tabIndex=\{0\} role="group" aria-label="(游標卡尺|千分尺刻度)示意圖（可左右捲動）"/g) === 2);
check("Assignments 檔案預覽", read("src/pages/Assignments.tsx").includes('tabIndex={0} role="region" aria-label="檔案預覽內容（可捲動）"'));

console.log("\n== 無遺漏：overflow-x-auto 皆已處理或屬例外 ==");
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const root = new URL("../src/", import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name);
  return statSync(p).isDirectory() ? walk(p) : (p.endsWith(".tsx") ? [p] : []);
});
const EXCEPTIONS = ["components/robot-game.tsx", "components/ui/tabs.tsx", "pages/public/OfficialSite.tsx", "pages/AdminAccounts.tsx"];
let unhandled = [];
for (const p of walk(root)) {
  const rel = p.slice(root.length);
  if (EXCEPTIONS.includes(rel)) continue;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    if (!line.includes("overflow-x-auto")) continue;
    if (line.includes("tabIndex={0}")) continue;
    if (line.includes("const svgWrap")) continue; // 使用處已加 tabIndex
    if (rel === "pages/admin/TeachingAdmin.tsx" && line.includes("whitespace-pre-wrap")) continue;
    unhandled.push(`${rel}: ${line.trim().slice(0, 80)}`);
  }
}
check("未處理 overflow-x-auto 為 0", unhandled.length === 0, unhandled.join(" | "));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
