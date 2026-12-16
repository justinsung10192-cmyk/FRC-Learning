// 自製 tablist 盤點守衛（2026-12-17 持續優化）：
// role=tab 卻無方向鍵/roving tabindex/tabpanel 會誤導螢幕閱讀器與鍵盤使用者；
// 單選切換群（排序/篩選/分頁切換）比照全站慣例改 radiogroup＋radioGroupKeyDown。
// 真 tablist 只剩官網組別（有 tabpanel/aria-controls/roving/方向鍵）；robot-game 加工部件已轉 radiogroup（2026-12-17）。
// 用法：node scripts/test-tablist-pattern.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== 已轉 radiogroup 的單選群 ==");
const converted = {
  "src/pages/Leaderboard.tsx": "排行方式",
  "src/pages/AttendanceReport.tsx": "趨勢粒度",
  "src/pages/admin/TracksAdmin.tsx": "簽核狀態篩選",
  "src/pages/admin/TeachingAdmin.tsx": "教學管理分頁",
  "src/components/LegalNotice.tsx": "法律文件",
  "src/pages/admin/SiteContentAdmin.tsx": "編輯或預覽",
};
for (const [file, label] of Object.entries(converted)) {
  const src = read(file);
  const name = file.split("/").pop();
  check(`${name}「${label}」為 radiogroup＋方向鍵 handler`,
    src.includes(`role="radiogroup" aria-label="${label}" onKeyDown={radioGroupKeyDown}`));
  check(`${name} 不再誤用 role=tab/tablist`,
    !src.includes('role="tab"') && !src.includes('role="tablist"'));
  check(`${name} radio 皆有 aria-checked`,
    (src.match(/role="radio"/g) || []).length > 0
    && (src.match(/role="radio"/g) || []).length === (src.match(/aria-checked=/g) || []).length);
}
// 選取值不在清單時整組仍要有一個 Tab 停點（findIndex=-1 不可直接餵 radioTabIndex）
for (const file of Object.keys(converted).filter((f) => !f.endsWith("SiteContentAdmin.tsx"))) {
  const line = read(file).split("\n").find((l) => l.includes("radioTabIndex(") && l.includes("findIndex(")) || "";
  check(`${file.split("/").pop()} roving tabindex 有 -1 防呆`,
    line.includes(">= 0 ?") && line.includes(": null)"));
}
// 選取邏輯不變（onClick 原樣，方向鍵只是觸發既有 onClick）
check("Leaderboard 排序邏輯不變", read("src/pages/Leaderboard.tsx").includes("onClick={() => { setSortKey(t.id); setVisible(30); }}"));
check("AttendanceReport 粒度邏輯不變", read("src/pages/AttendanceReport.tsx").includes("onClick={() => setGranularity(id)}"));
check("TracksAdmin 篩選邏輯不變", read("src/pages/admin/TracksAdmin.tsx").includes("onClick={() => { statusRef.current = filter.id; setStatus(filter.id); }}"));
check("TeachingAdmin 分頁邏輯不變", read("src/pages/admin/TeachingAdmin.tsx").includes("onClick={() => setTab(t.id)}"));
check("LegalNotice 文件切換不變", read("src/components/LegalNotice.tsx").includes("onClick={() => setTab(d.id)}"));
check("SiteContentAdmin 編輯/預覽邏輯不變",
  read("src/pages/admin/SiteContentAdmin.tsx").includes('onClick={() => setMobileView("edit")}')
  && read("src/pages/admin/SiteContentAdmin.tsx").includes('onClick={() => setMobileView("preview")}'));

console.log("\n== 全站 role=tablist 只剩真 tablist ==");
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith(".tsx") ? [p] : [];
  });
}
const allowed = new Set(["pages/public/OfficialSite.tsx"]);
const offenders = [];
for (const file of walk(new URL("../src", import.meta.url).pathname)) {
  const rel = file.split("/src/")[1];
  if (readFileSync(file, "utf8").includes('role="tablist"') && !allowed.has(rel)) offenders.push(rel);
}
check("tablist 僅官網組別（robot-game 已轉 radiogroup）", offenders.length === 0, offenders.join(", "));
const official = read("src/pages/public/OfficialSite.tsx");
check("官網組別 tablist 為完整模式（tabpanel+aria-controls+roving+方向鍵）",
  official.includes('role="tabpanel"') && official.includes('aria-controls="official-group-panel"')
  && official.includes("tabIndex={i === safeGroupIdx ? 0 : -1}")
  && official.includes('"ArrowRight", "ArrowLeft", "Home", "End"'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
