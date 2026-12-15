// details/summary 語意＋select/textarea 屬性盤點測試（2026-12-15 持續優化）。
// 原則：原生 <details> 不加 role/aria-expanded（瀏覽器已提供展開語意與鍵盤操作），
// summary 必須是第一個子元素且觸控高度 min-h-11；自製 accordion 用 aria-expanded
// （+aria-controls/region 關聯）。程式碼/Markdown textarea spellCheck={false}
// （避免紅色波浪線干擾），一般中文敘述維持預設；英文欄 lang="en" 供螢幕閱讀器
// 與拼字檢查選對語言。select 無 autofill 語意（無國家/地址等欄位），不硬加 autoComplete。
// 用法：node scripts/test-details-select-textarea.mjs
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
function scanTag(src, start) {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") depth--;
    else if (src[i] === ">" && depth === 0) return src.slice(start, i + 1);
  }
  return src.slice(start);
}
function tagsOf(src, name) {
  return [...src.matchAll(new RegExp(`<${name}\\b`, "g"))].map((m) => scanTag(src, m.index));
}
const all = tsxFiles("src").map((f) => [f, read(f)]);

console.log("\n== details/summary（原生語意）==");
const detailsFiles = all.filter(([, s]) => s.includes("<details"));
check("全站 details 共 2 處（LessonPage 除錯面板、judge-help 提示）",
  detailsFiles.reduce((n, [, s]) => n + tagsOf(s, "details").length, 0) === 2,
  detailsFiles.map(([f]) => f).join(", "));
check("summary 皆為 details 第一個子元素",
  detailsFiles.every(([, s]) => /<details[^>]*>\s*<summary/.test(s)));
check("details/summary 不加 aria-expanded/role 破壞原生語意",
  detailsFiles.every(([, s]) =>
    [...tagsOf(s, "details"), ...tagsOf(s, "summary")]
      .every((t) => !t.includes("aria-expanded") && !t.includes("role="))));
check("summary 觸控高度皆 min-h-11",
  detailsFiles.every(([, s]) => tagsOf(s, "summary").every((t) => t.includes("min-h-11"))));
check("judge-help 第一層提示預設展開（open）",
  read("src/components/judge-help.tsx").includes("open={tier.level === 1}"));

console.log("\n== 自製 accordion/collapsible 一致性 ==");
const official = read("src/pages/public/OfficialSite.tsx");
check("官網 FAQ：aria-expanded+aria-controls+region aria-labelledby",
  official.includes("aria-expanded={open} aria-controls={`official-faq-panel-${i}`}")
  && official.includes('role="region" aria-labelledby={`official-faq-btn-${i}`}'));
check("官網成員展開/手機選單皆 aria-expanded",
  official.includes("aria-expanded={openId === m.id}")
  && official.includes('aria-expanded={menuOpen} aria-controls="official-mobile-nav"'));
const siteAdmin = read("src/pages/admin/SiteContentAdmin.tsx");
check("CMS 英文欄/變更清單切換皆 aria-expanded",
  siteAdmin.includes("aria-expanded={showEn}") && siteAdmin.includes("aria-expanded={showChanges}"));

console.log("\n== textarea spellCheck / lang ==");
for (const [file, needle, label] of [
  ["src/pages/AiDebug.tsx", "貼上你的 Java 程式碼", "AI 除錯程式碼欄"],
  ["src/pages/oj/OjProblem.tsx", 'aria-label="你的 Java 程式碼"', "OJ 程式碼欄"],
  ["src/pages/learn/LearnAssignments.tsx", "貼上你的程式碼或寫下做法", "作業繳交程式碼欄"],
  ["src/pages/learn/LessonPage.tsx", "aria-label={label}", "課程 CodeEditor"],
  ["src/pages/Meetings.tsx", 'id="meeting-content"', "會議 Markdown 欄"],
]) {
  const src = read(file);
  const tag = [...tagsOf(src, "textarea"), ...tagsOf(src, "Textarea")]
    .find((t) => t.includes(needle)) ?? "";
  check(`${label} spellCheck={false}`, tag.includes("spellCheck={false}"));
}
for (const [file, needle, label] of [
  ["src/pages/Announcements.tsx", 'id="ann-body"', "公告內文"],
  ["src/pages/Brainstorming.tsx", 'aria-label="留言內容"', "討論留言"],
  ["src/pages/AiDebug.tsx", "問題描述", "AI 除錯問題描述（同檔第二欄）"],
]) {
  const src = read(file);
  const tags = [...tagsOf(src, "textarea"), ...tagsOf(src, "Textarea")];
  const tag = label.includes("問題描述") ? tags[1] ?? "" : tags.find((t) => t.includes(needle)) ?? "";
  check(`${label} 維持預設拼字檢查（未關閉）`, tag !== "" && !tag.includes("spellCheck"));
}
check("CMS 英文欄 lang=en 共 2 處（BiField 英文、要點英文）",
  (siteAdmin.match(/lang="en"/g) ?? []).length === 2);

console.log("\n== textarea label 關聯真缺口修正 ==");
check("白板便條 textarea aria-label 含序號", read("src/pages/Whiteboards.tsx").includes("aria-label={`便條 ${noteIdx + 1} 內容`}"));
check("CMS BiField 中文欄 aria-label（英文欄原本已有）",
  siteAdmin.includes("aria-label={`${label}中文`}") && siteAdmin.includes("aria-label={`${label}英文`}"));
for (const label of ["搜尋描述", "分享描述", "賽事（每行一項）", "AI 修改指令"]) {
  check(`CMS「${label}」textarea aria-label`, siteAdmin.includes(`aria-label="${label}"`));
}
check("CMS 要點中/英文 textarea aria-label",
  siteAdmin.includes("aria-label={`${cfg.points}（中文）`}")
  && siteAdmin.includes("aria-label={`${cfg.points}（英文）`}"));

console.log("\n== select 屬性與 label ==");
const nativeSelects = all.flatMap(([f, s]) => tagsOf(s, "select").map((t) => [f, t]));
check("原生 select 不硬加 autoComplete（無 autofill 語意）",
  nativeSelects.every(([, t]) => !t.includes("autoComplete")), `${nativeSelects.length} 個原生 select`);
for (const label of ["主題色票", "卡片樣式", "動畫效果", "動畫觸發方式", "AI 供應商"]) {
  check(`select aria-label「${label}」`, all.some(([, s]) => s.includes(`aria-label="${label}"`)));
}
check("select aria-label「第 i 個社群平台」含序號",
  all.some(([, s]) => s.includes("aria-label={`第 ${i + 1} 個社群平台`}")));
check("CMS 自訂區塊版型 select aria-label 含序號",
  siteAdmin.includes("aria-label={`自訂區塊 ${i + 1} 版型`}"));
const triggers = all.flatMap(([f, s]) => tagsOf(s, "SelectTrigger").map((t) => [f, t]));
check("Radix SelectTrigger 皆有 aria-label 或 id（Label htmlFor 關聯）",
  triggers.every(([, t]) => t.includes("aria-label") || t.includes("id=")),
  `${triggers.length} 個 SelectTrigger`);
for (const label of ["GitHub 分支", "白板類型"]) {
  check(`SelectTrigger aria-label「${label}」`, all.some(([, s]) => s.includes(`aria-label="${label}"`)));
}
// OJ 篩選名稱以目前選取值開頭（WCAG 2.5.3，見 test-label-in-name）。
for (const label of ["依題目分類篩選", "依題目難度篩選"]) {
  check(`SelectTrigger aria-label 含「${label}」`, all.some(([, s]) => s.includes(`，${label}\`}`)));
}
check("代為簽到 SelectTrigger id 與 Label htmlFor 關聯",
  read("src/pages/Attendance.tsx").includes('<Label htmlFor="proxy-member">')
  && read("src/pages/Attendance.tsx").includes('<SelectTrigger id="proxy-member"'));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
