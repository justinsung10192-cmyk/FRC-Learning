// 外部連結 rel/提示＋空/載入狀態一致性測試（2026-12-15 持續優化）。
// 用法：node scripts/test-external-loading.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

// 盤點 src（排除另一 agent 的題目資料 src/data 與 track-sims）
function walk(dir, out = []) {
  for (const n of readdirSync(join(root, dir))) {
    const rel = `${dir}/${n}`;
    if (rel.startsWith("src/data") || rel.startsWith("src/components/track-sims")) continue;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out);
    else if (/\.(tsx|ts)$/.test(n)) out.push(rel);
  }
  return out;
}
const files = walk("src");
const all = files.map((f) => [f, read(f)]);

console.log("\n== 外部連結 rel/target ==");
const blankCount = all.reduce((a, [, s]) => a + (s.match(/target="_blank"/g) || []).length, 0);
check("全站有 target=_blank 連結", blankCount >= 15, `${blankCount} 處`);
for (const [f, s] of all) {
  if (s.includes('rel="noreferrer"')) check(`${f} 無只有 noreferrer 的 rel`, false);
}
check("無 rel=\"noreferrer\" 單獨使用（皆含 noopener）",
  !all.some(([, s]) => s.includes('rel="noreferrer"')));
check("每個 target=_blank 同檔皆有 noopener noreferrer",
  all.every(([, s]) => !s.includes('target="_blank"') || s.includes('rel="noopener noreferrer"')));
const official = read("src/pages/public/OfficialSite.tsx");
const extLink = read("src/components/external-link.tsx");
check("extProps 只對外部 http(s) 開新分頁且 rel 完整（共用 isExternalHref/EXTERNAL_REL，與 extHint 同條件）",
  official.includes("isExternalHref(href) ? { target: \"_blank\", rel: EXTERNAL_REL }") &&
  extLink.includes('export const EXTERNAL_REL = "noopener noreferrer"') &&
  extLink.includes("/^https?:/i"));
check("window.open 含 noopener,noreferrer",
  read("src/pages/Assignments.tsx").includes('"noopener,noreferrer"'));
check("mailto 未加 target/提示",
  ![...official.matchAll(/<a href=\{`mailto:[^>]*>/g)].some((m) => /target|NewWindowHint/.test(m[0])));

console.log("\n== 另開新視窗提示 ==");
const ext = read("src/components/external-link.tsx");
check("NewWindowHint 中英 sr-only 文案",
  ext.includes("（另開新視窗）") && ext.includes("(opens in a new window)") && ext.includes('className="sr-only"'));
check("isExternalHref 只認 http(s)", ext.includes("/^https?:/i"));
check("官網 extHint 與 extProps 同條件", official.includes("isExternalHref(href) ? <NewWindowHint"));
for (const [f, min] of [
  ["src/pages/public/OfficialSite.tsx", 12],
  ["src/pages/learn/SignoffForm.tsx", 1],
  ["src/pages/admin/TracksAdmin.tsx", 1],
  ["src/pages/Courses.tsx", 1],
  ["src/pages/Assignments.tsx", 2],
]) {
  const n = (read(f).match(/NewWindowHint|extHint\(/g) || []).length;
  check(`${f} 有新視窗提示接線`, n >= min, `${n} 處`);
}

console.log("\n== 載入狀態一致性 ==");
const ph = read("src/components/page-header.tsx");
check("LoadingState role=status + aria-busy + sr-only",
  ph.includes('role="status" aria-busy="true"') && ph.includes('<span className="sr-only">{label}</span>'));
const sk = read("src/components/ui/skeleton.tsx");
check("Skeleton 預設 aria-hidden、有 label 時 role=status",
  sk.includes('"aria-hidden": true') && sk.includes('role: "status", "aria-busy": true'));
for (const [f, label] of [
  ["src/pages/Announcements.tsx", "公告載入中…"],
  ["src/pages/Notifications.tsx", "通知載入中…"],
  ["src/pages/Meetings.tsx", "會議載入中…"],
  ["src/pages/Courses.tsx", "課程載入中…"],
  ["src/pages/Assignments.tsx", "作業載入中…"],
  ["src/pages/Leaderboard.tsx", "排行榜載入中…"],
]) {
  check(`${f} 用 LoadingState`, read(f).includes(`<LoadingState label="${label}"`));
}
check("LearnAssignments 載入 role=status",
  read("src/pages/learn/LearnAssignments.tsx").includes('role="status" aria-busy="true"'));
check("成員目錄載入 role=status + aria-busy",
  official.includes('<p role="status" aria-busy="true" className="mt-10'));

console.log("\n== 空狀態/錯誤重試（既有不退化）==");
for (const f of ["src/pages/Announcements.tsx", "src/pages/Notifications.tsx",
  "src/pages/Meetings.tsx", "src/pages/Courses.tsx", "src/pages/Assignments.tsx"]) {
  const s = read(f);
  check(`${f} EmptyState + LoadError 重試`,
    s.includes("<EmptyState") && s.includes("<LoadError") && s.includes("onRetry"));
}
check("排行榜空狀態文案", read("src/pages/Leaderboard.tsx").includes("尚無學員資料"));
check("成員目錄空狀態文案", official.includes("membersEmpty"));
check("大列表漸進顯示 ShowMore 仍在作業/會議",
  read("src/pages/Assignments.tsx").includes("<ShowMore") &&
  read("src/pages/Meetings.tsx").includes("<ShowMore"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
