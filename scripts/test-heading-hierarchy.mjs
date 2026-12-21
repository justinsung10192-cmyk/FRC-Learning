// 全站標題階層測試（2026-12-16 持續優化，WCAG 1.3.1/2.4.6）。
// 用法：node scripts/test-heading-hierarchy.mjs
// 盤點結論（非 CardTitle，CardTitle 見 test-card-title-levels）：
// 真跳級五處——Brainstorming/Courses/Meetings 清單標題在 PageHeader
// h1 後直接 h3（無 h2 區段）；Whiteboards 清單 h3（h2 僅在互斥的
// 開啟白板檢視）；LearnAssignments 作業標題 h3（h2 僅幹部建立作業
// 區，學員視角 h1 後直接 h3）。另 LessonPage 驗收/測驗/匯出區段與
// 詳情卡 h2 同層卻用 h3（details 為空時亦跳級）、判題卡 h4 巢狀其下。
// 已修：清單/區段標題改 h2、判題卡改 h3，className 不變、視覺不變。
// 已正確未動：其餘頁面 h1→h2→h3（→h4）；OfficialSite h1→
// SectionHeading h2→h3→h4；Dialog/AlertDialog/Sheet 標題為 Radix
// Title（h2，對話框脈絡）；ErrorBoundary/NotFound 單一 h1；
// Watermark 為 aria-hidden div 非標題；多 h1 皆互斥分支
// （找不到課程/載入分支）；AdminExtras/certificate-card/SimShell
// 為嵌入元件（h2/h2/h3，宿主頁已有 h1/h2）。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const root = new URL("../src", import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".tsx")) files.push(p);
  }
})(root);
const rel = (f) => f.slice(root.length + 1);
const srcOf = new Map(files.map((f) => [rel(f), readFileSync(f, "utf8")]));

console.log("\n== 本輪修正（h1 後清單/區段標題為 h2） ==");
for (const [page, needle] of [
  ["pages/Brainstorming.tsx", '<h2 className="flex-1 font-bold leading-snug">{idea.title}</h2>'],
  ["pages/Brainstorming.tsx", '<h2 className="font-bold leading-snug">{thread.title}</h2>'],
  ["pages/Courses.tsx", '<h2 className="font-bold leading-snug">{course.title}</h2>'],
  ["pages/Meetings.tsx", '<h2 className="font-bold">{meeting.title}</h2>'],
  ["pages/learn/LearnAssignments.tsx", '<h2 className="font-bold">{a.title}</h2>'],
]) {
  check(`${page} 清單標題 h2`, srcOf.get(page).includes(needle));
}
// 這五頁無 h2 區段之下的子標題，不得再出現 h3（新增會跳級）。
for (const page of ["pages/Brainstorming.tsx", "pages/Courses.tsx",
  "pages/Meetings.tsx", "pages/Whiteboards.tsx",
  "pages/learn/LearnAssignments.tsx"]) {
  check(`${page} 無 h3 跳級`, !/<h3\b/.test(srcOf.get(page)));
}
const lesson = srcOf.get("pages/learn/LessonPage.tsx");
check("LessonPage 驗收/測驗/匯出區段 h2、判題卡 h3、無 h4",
  lesson.includes('<h2 className="text-lg font-bold">驗收任務：判題</h2>') &&
  lesson.includes('<h2 className="text-lg font-bold">驗收任務：寫子系統程式控制機器人</h2>') &&
  lesson.includes('<h2 className="text-lg font-bold">匯出你的完整 WPILib 專案</h2>') &&
  lesson.includes('<h2 className="text-lg font-bold">驗收任務</h2>') &&
  /<h2 className="text-lg font-bold">\s*測驗（選做/.test(lesson) &&
  /<h3 className="font-bold">\s*題目 \{index \+ 1\}/.test(lesson) &&
  !/<h4\b/.test(lesson));

console.log("\n== 元件化標題脈絡 ==");
check("PageHeader 為 h1、SectionHeading 為 h2",
  /<h1 className="text-2xl font-black/.test(read("src/components/page-header.tsx")) &&
  /function SectionHeading[\s\S]{0,600}<h2 /.test(srcOf.get("pages/public/OfficialSite.tsx")));
for (const [file, prim] of [
  ["src/components/ui/dialog.tsx", "DialogPrimitive.Title"],
  ["src/components/ui/sheet.tsx", "SheetPrimitive.Title"],
  ["src/components/ui/alert-dialog.tsx", "AlertDialogPrimitive.Title"],
]) {
  check(`${file} 標題為 Radix Title（h2）`, read(file).includes(prim));
}
check("Watermark 裝飾文字非標題且 aria-hidden",
  /function Watermark[\s\S]{0,300}aria-hidden/.test(srcOf.get("pages/public/OfficialSite.tsx")));

console.log("\n== 全站動態掃描（新增跳級會失敗） ==");
// 標題序列：原生 h、PageHeader=h1、SectionHeading=h2、CardTitle 依 as
// （預設 h3、as="p" 略過）。Dialog/Sheet 標題不計入頁面序列（對話框
// 脈絡，另由 test-dialog-accessible-name 覆蓋），避免遮蔽頁面跳級。
function headingSeq(t) {
  const seq = [];
  for (const m of t.matchAll(/<h([1-6])\b|<PageHeader\b|<SectionHeading\b|<CardTitle\b([^>]*)>/g)) {
    if (m[1]) seq.push(Number(m[1]));
    else if (m[0].startsWith("<PageHeader")) seq.push(1);
    else if (m[0].startsWith("<SectionHeading")) seq.push(2);
    else {
      const a = /as="([a-z0-9]+)"/.exec(m[2] || "");
      if (a?.[1] === "p") continue;
      seq.push(a ? Number(a[1][1]) : 3);
    }
  }
  return seq;
}
const jumps = [];
for (const [f, t] of srcOf) {
  const seq = headingSeq(t);
  for (let i = 1; i < seq.length; i += 1) {
    if (seq[i] > seq[i - 1] + 1) jumps.push(`${f} h${seq[i - 1]}→h${seq[i]}`);
  }
}
check("全站標題序列不跳級", jumps.length === 0, jumps.join(", "));
// 首個標題須為 h1；例外為嵌入元件或子元件定義在檔案前段者（已分類，
// 宿主脈絡見檔頭）。新增未分類檔案以 h2/h3 開頭會失敗。
const classifiedFirst = new Set([
  "components/certificate-card.tsx", "components/track-sims/shared.tsx",
  "pages/admin/AdminExtras.tsx", "pages/admin/SiteContentAdmin.tsx",
  "pages/admin/TracksAdmin.tsx", "pages/learn/LearnIndex.tsx",
  "pages/learn/LessonPage.tsx", "pages/public/OfficialSite.tsx", "pages/AiDebug.tsx",
  "components/LegalNotice.tsx", // LegalDocumentBody h3 在彈窗標題/LegalPage h2 之下
  "components/robot-game.tsx", // 嵌入 GamePage h1 之下，區段標題 h2
  "pages/public/legacy-sections.tsx", // 嵌入 OfficialSite（h1）之區段元件，首標題 h2
  "components/interactive-lesson.tsx", // 互動課元件庫，嵌入 LessonPage h1 之下，區段 h2
  // pages/learn/interactive/* 41 課皆嵌入 LessonPage（宿主 h1），見下方 zeroH1 判斷
]);
const badFirst = [];
for (const [f, t] of srcOf) {
  const seq = headingSeq(t);
  if (seq.length && seq[0] !== 1 && !classifiedFirst.has(f)
      && !f.startsWith("pages/learn/interactive/")) {
    badFirst.push(`${f} 首標題 h${seq[0]}`);
  }
}
check("未分類檔案首標題為 h1", badFirst.length === 0, badFirst.join(", "));
// 每頁恰一 h1（PageHeader 計 h1）；多處皆互斥分支、零處為嵌入元件。
const multiH1 = {
  "pages/AttendanceReport.tsx": 2, "pages/admin/TeachingAdmin.tsx": 2,
  "pages/admin/TracksAdmin.tsx": 2, "pages/learn/LessonPage.tsx": 2,
  "pages/learn/TrackLessonPage.tsx": 2,
};
const zeroH1 = new Set(["pages/admin/AdminExtras.tsx", "pages/learn/SignoffForm.tsx",
  "pages/public/legacy-sections.tsx"]); // 嵌入 OfficialSite，h1 由宿主提供
const badH1 = [];
for (const [f, t] of srcOf) {
  if (!f.startsWith("pages/")) continue;
  const n = (t.match(/<h1\b/g) || []).length + (t.match(/<PageHeader\b/g) || []).length;
  const want = multiH1[f] ?? (zeroH1.has(f) || f.startsWith("pages/learn/interactive/") ? 0 : 1);
  if (n !== want) badH1.push(`${f} h1=${n} 預期 ${want}`);
}
check("每頁 h1 數量符合分類（互斥分支/嵌入元件除外）",
  badH1.length === 0, badH1.join(", "));
// 純數字/純符號不得作標題（裝飾/統計誤用）。
const decorative = [];
for (const [f, t] of srcOf) {
  for (const m of t.matchAll(/<h[1-6][^>]*>([^<{]+)<\/h[1-6]>/g)) {
    const text = m[1].trim();
    if (text && !/[\p{L}]/u.test(text)) decorative.push(`${f}:${text}`);
  }
}
check("無純數字/符號裝飾標題", decorative.length === 0, decorative.join(", "));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
