// heading 階層 / landmark 語意測試（2026-12-15 持續優化）。
// 原則：每頁恰一 h1（PageHeader 提供或頁面自帶；條件分支的「找不到」
// 與正常畫面互斥，不同時出現）；標題不跳級（h1 之下第一層區段標題為
// h2，列表項目標題亦為 h2）；無空 heading；landmark 不重複——app 頁
// 唯一 <main> 在 AppLayout（SidebarInset 與 CMS 編輯區用 div），官網
// 公開頁 header/main/footer 各一、CMS 預覽嵌入時改 div 不與管理頁
// 重複；skip link 目標存在；多個 nav 皆有 aria-label 區分，課程/題目
// 上下導覽 nav 亦有標籤；無 role 重複宣告原生 landmark。
// 用法：node scripts/test-heading-landmark.mjs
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
const byPath = Object.fromEntries(all);
const count = (s, re) => (s.match(re) || []).length;

console.log("== h1 唯一性與存在性 ==");
// PageHeader 元件本身恰一 h1，引用它的頁面即有頁面 h1。
check("PageHeader 元件恰一 h1",
  count(byPath["src/components/page-header.tsx"], /<h1\b/g) === 1);
const pageFiles = all.filter(([f]) => f.startsWith("src/pages/"));
// AdminExtras/SignoffForm 為子元件（分別嵌入 TeachingAdmin/TrackLessonPage，
// 由宿主頁提供 h1），非路由頁，不要求自帶 h1。
const subComponents = ["src/pages/admin/AdminExtras.tsx", "src/pages/learn/SignoffForm.tsx",
  "src/pages/public/legacy-sections.tsx"]; // 嵌入 OfficialSite（宿主 h1）之區段元件
// src/pages/learn/interactive/* 41 課嵌入 LessonPage（宿主 h1），非路由頁
const noH1 = pageFiles.filter(([f, s]) => !subComponents.includes(f) &&
  !f.startsWith("src/pages/learn/interactive/") &&
  !s.includes("<h1") && !s.includes("<PageHeader"));
check("每頁皆有 h1（自帶或 PageHeader）", noH1.length === 0,
  noH1.map(([f]) => f).join(", ") || `${pageFiles.length} 個頁面檔`);
// 自帶 h1 者：除條件互斥分支（找不到/正常）外不得多顆。
const multiH1 = pageFiles.filter(([, s]) => count(s, /<h1\b/g) > 1)
  .map(([f]) => f);
check("多 h1 僅條件互斥分支（Lesson/TrackLesson 找不到 vs 正常）",
  multiH1.every((f) => ["src/pages/learn/LessonPage.tsx",
    "src/pages/learn/TrackLessonPage.tsx"].includes(f)),
  multiH1.join(", "));
check("無空 heading",
  all.every(([, s]) => !/<h[1-6][^>]*>\s*<\/h[1-6]>/.test(s)));
check("無 role=heading/aria-level 冒充標題",
  all.every(([, s]) => !s.includes('role="heading"') && !s.includes("aria-level")));

console.log("\n== heading 不跳級 ==");
// 曾 h1→h3 的列表/區段標題已升為 h2（class 不變、視覺不變）。
for (const [f, frag] of [
  ["src/pages/Assignments.tsx", '<h2 className="font-bold">{assignment.title}</h2>'],
  ["src/pages/Courses.tsx", '<h2 className="font-bold leading-snug">{course.title}</h2>'],
  ["src/pages/Meetings.tsx", '<h2 className="font-bold">{meeting.title}</h2>'],
  ["src/pages/Brainstorming.tsx", '<h2 className="flex-1 font-bold leading-snug">{idea.title}</h2>'],
  ["src/pages/Brainstorming.tsx", '<h2 className="font-bold leading-snug">{thread.title}</h2>'],
]) check(`${f.split("/").pop()} 項目標題為 h2`, byPath[f].includes(frag));
const lesson = byPath["src/pages/learn/LessonPage.tsx"];
check("LessonPage 區段標題為 h2（無 h3 區段標題）",
  count(lesson, /<h2 className="text-lg font-bold">/g) === 6 && // 含「本課完成方式」區段
  !lesson.includes('<h3 className="text-lg font-bold">'));
check("LessonPage 測驗題目為 h3（在測驗 h2 之下）",
  lesson.includes('<h3 className="font-bold">\n          題目'));
check("全站無 h5/h6（階層最深 h4 且皆有上層）",
  all.every(([, s]) => !/<h[56]\b/.test(s)));

console.log("\n== landmark 不重複 ==");
check("AppLayout 恰一 main 且為 skip link 目標",
  count(byPath["src/components/layout/AppLayout.tsx"], /<main\b/g) === 1 &&
  byPath["src/components/layout/AppLayout.tsx"].includes('<main id="main-content"') &&
  byPath["src/components/layout/AppLayout.tsx"].includes('href="#main-content"'));
check("SidebarInset 不渲染 main（避免巢狀重複 main）",
  !/ <main[\s>]/.test(byPath["src/components/ui/sidebar.tsx"]));
check("SiteContentAdmin 編輯區不用 main（避免巢狀重複 main）",
  !/ <main[\s>]/.test(byPath["src/pages/admin/SiteContentAdmin.tsx"]));
const official = byPath["src/pages/public/OfficialSite.tsx"];
check("OfficialSite 公開頁 header/main/footer 各一（動態標籤）",
  official.includes('const HeaderTag = embedded ? "div" : "header"') &&
  official.includes('const MainTag = embedded ? "div" : "main"') &&
  official.includes('const FooterTag = embedded ? "div" : "footer"') &&
  count(official, /<HeaderTag\b/g) === 1 &&
  count(official, /<MainTag\b/g) === 1 &&
  count(official, /<FooterTag\b/g) === 1);
check("OfficialSite skip link 僅公開頁渲染且目標 #top 存在",
  official.includes('{!embedded && <a href="#top"') &&
  official.includes('<MainTag id="top"'));
check("無 role 重複宣告原生 landmark",
  all.every(([, s]) => !/role="(banner|navigation|main|contentinfo|complementary)"/.test(s)));

console.log("\n== nav 標籤 ==");
const navs = [];
for (const [f, s] of all)
  for (const m of s.matchAll(/<nav\b[^>]*>/gs)) navs.push([f, m[0]]);
check("全站 nav 皆有 aria-label", navs.every(([, t]) => t.includes("aria-label")),
  `${navs.length} 個 nav`);
check("官網三 nav 標籤互異（桌面/手機/頁尾）",
  official.includes('"官網導覽"') && official.includes('"官網導覽（手機）"') &&
  official.includes('"頁尾導覽"'));
check("課程上下導覽 nav 有標籤",
  lesson.includes('<nav aria-label="課程上下課導覽"') &&
  byPath["src/pages/learn/TrackLessonPage.tsx"].includes('<nav aria-label="課程上下課導覽"'));
check("CMS 區塊 nav 與預覽 aside 有標籤",
  byPath["src/pages/admin/SiteContentAdmin.tsx"].includes('<nav aria-label="官網區塊"') &&
  byPath["src/pages/admin/SiteContentAdmin.tsx"].includes('<aside aria-label="官網即時預覽"'));

console.log(`\n${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
