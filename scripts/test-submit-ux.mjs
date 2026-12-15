// 送出快捷鍵＋圖片載入＋空狀態/錯誤重試一致化測試（2026-12-15 持續優化）。
// 用法：node scripts/test-submit-ux.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { SUBMIT_SHORTCUT_HINT, isSubmitShortcut, submitShortcutHandler } from "../src/lib/submit-shortcut.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== 快捷鍵判定 ==");
check("Ctrl+Enter 觸發", isSubmitShortcut({ key: "Enter", ctrlKey: true }));
check("Cmd+Enter 觸發", isSubmitShortcut({ key: "Enter", metaKey: true }));
check("Shift+Ctrl+Enter 觸發", isSubmitShortcut({ key: "Enter", ctrlKey: true, shiftKey: true }));
check("單 Enter 不觸發（換行）", !isSubmitShortcut({ key: "Enter" }));
check("Ctrl+其他鍵不觸發", !isSubmitShortcut({ key: "a", ctrlKey: true }));
check("Alt+Ctrl+Enter 不觸發", !isSubmitShortcut({ key: "Enter", ctrlKey: true, altKey: true }));
check("IME 組字中不觸發", !isSubmitShortcut({ key: "Enter", ctrlKey: true, isComposing: true }));
check("IME nativeEvent 組字中不觸發", !isSubmitShortcut({ key: "Enter", metaKey: true, nativeEvent: { isComposing: true } }));
check("keyCode 229 不觸發", !isSubmitShortcut({ key: "Enter", ctrlKey: true, keyCode: 229 }));
check("提示文案含 Ctrl 與 Cmd", SUBMIT_SHORTCUT_HINT.includes("Ctrl+Enter") && SUBMIT_SHORTCUT_HINT.includes("Cmd+Enter"));

let calls = 0;
let prevented = 0;
const handler = submitShortcutHandler(() => { calls += 1; });
handler({ key: "Enter", ctrlKey: true, preventDefault: () => { prevented += 1; } });
handler({ key: "Enter", preventDefault: () => { prevented += 1; } });
check("handler 命中才送出並 preventDefault", calls === 1 && prevented === 1);

console.log("\n== 送出區接線（含可見提示）==");
const wiring = [
  ["src/pages/learn/LessonPage.tsx", ["onSubmit={() => void submit()}", "onSubmit={() => void run()}", "SUBMIT_SHORTCUT_HINT"]],
  ["src/pages/oj/OjProblem.tsx", ["isSubmitShortcut(e)", "SUBMIT_SHORTCUT_HINT"]],
  ["src/pages/AiDebug.tsx", ["submitShortcutHandler(() => void ask())", "SUBMIT_SHORTCUT_HINT"]],
  ["src/pages/Assignments.tsx", ["submitShortcutHandler(() => void doSubmit())", "SUBMIT_SHORTCUT_HINT"]],
  ["src/pages/learn/LearnAssignments.tsx", ["submitShortcutHandler(() => void submit(a.id))", "SUBMIT_SHORTCUT_HINT"]],
  ["src/pages/learn/SignoffForm.tsx", ["submitShortcutHandler(() => void submit())", "SUBMIT_SHORTCUT_HINT"]],
];
for (const [file, needles] of wiring) {
  const src = read(file);
  check(`${file} 已接快捷鍵＋提示`, needles.every((n) => src.includes(n)));
}
// 一般表單不誤綁：登入/帳號/CMS 編輯不應有送出快捷鍵
for (const file of ["src/pages/Account.tsx", "src/pages/admin/SiteContentAdmin.tsx", "src/components/PublicProfileEditor.tsx"]) {
  check(`${file} 未綁送出快捷鍵`, !read(file).includes("submit-shortcut"));
}
// 守衛不被繞過：判題未載入題目、AI 思考中、作業忙碌、簽核檢查
check("課程判題守衛含 !problem", read("src/pages/learn/LessonPage.tsx").includes("if (judging || !problem) return;"));
check("AI 守衛含 thinking", read("src/pages/AiDebug.tsx").includes("if (thinking) return;"));
check("作業守衛含 submitBusy", read("src/pages/Assignments.tsx").includes("if (!profile || !submitting || submitBusy) return;"));
check("簽核守衛含 readiness", read("src/pages/learn/SignoffForm.tsx").includes("if (!readiness.canSubmit)"));

console.log("\n== 圖片 lazy/decoding/alt 盤點 ==");
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".tsx") ? [p] : [];
  });
}
const srcRoot = new URL("../src", import.meta.url).pathname;
let imgTotal = 0;
let imgNoAlt = [];
let imgNoDecoding = [];
for (const file of walk(srcRoot)) {
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/<img\b[\s\S]*?(?:\/>|>)/g)) {
    imgTotal += 1;
    if (!/\balt=/.test(m[0])) imgNoAlt.push(file);
    if (!m[0].includes('decoding="async"')) imgNoDecoding.push(file);
  }
}
check(`全站 <img> 共 ${imgTotal} 張皆有 alt`, imgTotal > 0 && imgNoAlt.length === 0, imgNoAlt.join(","));
check("全站 <img> 皆 decoding=async", imgNoDecoding.length === 0, imgNoDecoding.join(","));
const official = read("src/pages/public/OfficialSite.tsx");
check("官網頁首 logo 首屏不 lazy", /cms\.logoData[\s\S]{0,200}decoding="async"/.test(official) && !/cms\.logoData[\s\S]{0,200}loading="lazy"/.test(official));
check("官網列表圖 lazy", (official.match(/loading="lazy"/g) || []).length >= 5);
const assignments = read("src/pages/Assignments.tsx");
check("作業繳交縮圖 lazy", (assignments.match(/loading="lazy"/g) || []).length >= 2);
check("課程圖片 alt：標題已在 DialogTitle 不重複、無標題有 fallback", read("src/pages/Courses.tsx").includes('alt={watching?.title ? "" : "課程圖片"}'));

console.log("\n== 空狀態/錯誤重試一致化 ==");
const retryWiring = [
  ["src/pages/learn/LearnIndex.tsx", "LoadError"],
  ["src/pages/learn/TrackIndex.tsx", "LoadError"],
  ["src/pages/learn/TrackLessonPage.tsx", "LoadError"],
  ["src/pages/learn/LearnAssignments.tsx", "LoadError"],
  ["src/pages/learn/LessonPage.tsx", "LoadError"],
  ["src/pages/oj/OjIndex.tsx", "LoadError"],
  ["src/pages/oj/OjProblem.tsx", "LoadError"],
  ["src/pages/admin/PublicProfilesAdmin.tsx", "LoadError"],
  ["src/pages/admin/TeachingAdmin.tsx", "onRetry={loadOverview}"],
  ["src/pages/admin/TracksAdmin.tsx", "重新載入清單"],
];
for (const [file, needle] of retryWiring) {
  check(`${file} 載入失敗可重試`, read(file).includes(needle));
}
check("OJ 篩選空狀態可清除篩選", read("src/pages/oj/OjIndex.tsx").includes("清除篩選"));
check("課程作業空狀態用 EmptyState 且錯誤時不假裝空", read("src/pages/learn/LearnAssignments.tsx").includes("loading || error ? null"));
check("公開資料管理空狀態用 EmptyState", (read("src/pages/admin/PublicProfilesAdmin.tsx").match(/<EmptyState/g) || []).length >= 2);
check("重試前清除舊錯誤（LearnAssignments）", read("src/pages/learn/LearnAssignments.tsx").includes('setLoading(true);\n    setError("");'));

console.log(`\n結果：${passed} 通過，${failed} 失敗`);
process.exit(failed ? 1 : 0);
