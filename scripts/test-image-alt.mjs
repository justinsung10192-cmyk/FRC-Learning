// 圖片 alt／裝飾圖盤點測試（2026-12-15 持續優化）。
// 原則：alt 不與旁邊已朗讀的姓名/標題/圖說/按鈕 aria-label 重複（重複者 alt="")；
// 無旁邊文字時保留有意義 alt（官網跟隨中英雙語）；不以裸檔名/路徑或「圖片」空話作 alt；
// 裝飾背景/canvas 須 aria-hidden，資訊 svg/canvas 須 role="img"+aria-label。
// 用法：node scripts/test-image-alt.mjs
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
const allSrc = tsxFiles("src").map((f) => [f, read(f)]);

console.log("\n== 全站 <img> alt 基本盤點 ==");
let imgTotal = 0;
const noAlt = [], bareGeneric = [];
for (const [f, src] of allSrc) {
  for (const m of src.matchAll(/<img\b[\s\S]*?(?:\/>|>)/g)) {
    imgTotal += 1;
    if (!/\balt=/.test(m[0])) noAlt.push(f);
    if (/alt="(圖片|照片|image|photo|picture)"/i.test(m[0])) bareGeneric.push(f);
  }
}
check(`全站 <img> 共 ${imgTotal} 張皆有 alt`, imgTotal === 14 && noAlt.length === 0, noAlt.join(","));
check("無「圖片/photo」空話 alt", bareGeneric.length === 0, bareGeneric.join(","));
check("無裸檔名/路徑 alt（alt={previewPath}）",
  !allSrc.some(([, s]) => s.includes("alt={previewPath}")));

console.log("\n== 官網：不與旁邊文字重複、無文字時雙語 fallback ==");
const official = read("src/pages/public/OfficialSite.tsx");
check("成員照片 alt=\"\"（姓名已在 h3）", official.includes('<img src={m.photoData} alt=""'));
check("新聞圖有標題 alt=\"\"、無標題雙語 fallback",
  official.includes('alt={pick(n.title, lang) ? "" : L(lang, "新聞照片", "News photo")}'));
check("照片牆有圖說 alt=\"\"（figcaption 已朗讀）、無圖說雙語 fallback",
  official.includes('alt={pick(ph.caption, lang) ? "" : L(lang, "7526 活動照片", "Team 7526 activity photo")}'));
check("自訂區塊圖有標題 alt=\"\"、無標題雙語 fallback",
  official.includes('alt={pick(c.title, lang) ? "" : L(lang, "區塊照片", "Section photo")}'));
check("贊助 logo 有名稱 alt=\"\"（名稱文字在下方）、無名稱雙語 fallback",
  official.includes('alt={sp.name ? "" : L(lang, "贊助單位標誌", "Sponsor logo")}'));
check("header logo alt=\"\"（連結 aria-label 已標示）",
  official.includes('cms.logoData} alt=""') && official.includes('aria-label={L(lang, "FRC Team 7526 首頁", "FRC Team 7526 home")}'));
check("裝飾格線背景 aria-hidden（2 處）",
  (official.match(/aria-hidden className="official-hero-grid/g) || []).length === 2);
check("Hero 裝飾 canvas aria-hidden",
  official.includes('<canvas ref={ref} aria-hidden'));

console.log("\n== 內部系統：按鈕內圖/預覽圖/CMS/頭像 ==");
const asg = read("src/pages/Assignments.tsx");
check("繳交縮圖在 aria-label 按鈕內 alt=\"\"（不重複朗讀）",
  asg.includes('aria-label={`放大檢視 ${name} 的繳交圖片`}') && !asg.includes('alt={`${name} 的繳交圖片`}'));
check("檔案預覽圖 alt 帶脈絡前綴（非裸路徑）",
  asg.includes('alt={`圖片預覽：${previewPath}`}'));
check("已上傳圖片/放大檢視 alt 有脈絡",
  asg.includes('alt="已上傳圖片"') && asg.includes('alt="繳交圖片放大檢視"'));
check("課程圖標題已在 DialogTitle 不重複、無標題 fallback",
  read("src/pages/Courses.tsx").includes('alt={watching?.title ? "" : "課程圖片"}'));
check("CMS 照片欄 alt 為「標籤預覽」（不與 Label 重複）",
  read("src/pages/admin/SiteContentAdmin.tsx").includes('alt={`${label}預覽`}'));
check("公開照片預覽 alt 有脈絡",
  read("src/components/PublicProfileEditor.tsx").includes('alt="公開照片預覽"'));
check("指導老師管理縮圖 alt=\"\"（姓名在旁）",
  read("src/pages/admin/PublicProfilesAdmin.tsx").includes('<img src={m.photoData} alt=""'));
check("AppHeader 頭像 alt=\"\"（選單 aria-label 已標示姓名）",
  read("src/components/layout/AppHeader.tsx").includes('<AvatarImage src={profile?.avatar_url ?? undefined} alt="" />'));

console.log("\n== 資訊 svg/canvas accessible name ==");
let svgTotal = 0, svgNamed = 0;
for (const [, src] of allSrc) {
  for (const m of src.matchAll(/<svg\b[\s\S]*?>/g)) {
    svgTotal += 1;
    if (m[0].includes('role="img"') && /aria-label=/.test(m[0])) svgNamed += 1;
  }
}
check(`全站 <svg> 共 ${svgTotal} 個皆 role=img+aria-label`, svgTotal > 0 && svgNamed === svgTotal,
  `${svgNamed}/${svgTotal}`);
check("LessonPage 軌跡 canvas role=img+aria-label",
  read("src/pages/learn/LessonPage.tsx").includes('role="img"\n        aria-label="機器人模擬軌跡畫布"'));
check("證書 canvas role=img+aria-label（2 處）",
  (read("src/components/certificate-card.tsx").match(/role="img"/g) || []).length === 2);
check("出席率條 role=img+aria-label",
  read("src/pages/AttendanceReport.tsx").includes('role="img"'));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
