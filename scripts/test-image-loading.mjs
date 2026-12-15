// 圖片 loading 策略測試（2026-12-15 持續優化）。
// 策略：非首屏列表/照片牆/新聞/贊助/管理縮圖一律 loading="lazy"；
// 首屏 logo、使用者主動開啟的對話框主圖與預覽圖 loading="eager"，
// 對話框主圖另加 fetchPriority="high"；全部 decoding="async" 且有 alt。
// 官網 hero 無真圖（漸層/格線），無 LCP 圖可 preload，不做假 preload。
// 作業縮圖只抓 Drive w400，放大檢視才抓 w2000。
// 用法：node scripts/test-image-loading.mjs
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
// 取出每個 <img ...> 標籤（跨行到 /> 或 >）
function imgTags(src) {
  const tags = [];
  let i = 0;
  while ((i = src.indexOf("<img", i)) >= 0) {
    const end = src.indexOf(">", i);
    tags.push(src.slice(i, end + 1));
    i = end + 1;
  }
  return tags;
}

console.log("\n== 全站 <img> 策略盤點 ==");
const byFile = {};
let total = 0;
for (const f of tsxFiles("src")) {
  const tags = imgTags(read(f));
  if (tags.length) byFile[f] = tags;
  total += tags.length;
}
check("全站 <img> 總數", total === 14, String(total));
for (const [f, tags] of Object.entries(byFile)) {
  tags.forEach((t, i) => {
    check(`${f} img#${i + 1} 有 alt`, /\balt=/.test(t));
    check(`${f} img#${i + 1} decoding=async`, t.includes('decoding="async"'));
    check(`${f} img#${i + 1} loading 明示 lazy/eager`, /loading="(lazy|eager)"/.test(t));
    check(`${f} img#${i + 1} 無 fetchPriority=low`, !t.includes('fetchPriority="low"'));
  });
}
const lazyIn = (f) => (byFile[f] || []).filter((t) => t.includes('loading="lazy"')).length;
const eagerIn = (f) => (byFile[f] || []).filter((t) => t.includes('loading="eager"')).length;
const highIn = (f) => (byFile[f] || []).filter((t) => t.includes('fetchPriority="high"')).length;

console.log("\n== 分類：非首屏 lazy / 首屏與對話框 eager ==");
// 官網：成員/新聞/照片牆/自訂區塊/贊助 logo 共 5 張 lazy；header logo 1 張 eager（首屏）
check("OfficialSite lazy=5（成員/新聞/照片牆/自訂/贊助）", lazyIn("src/pages/public/OfficialSite.tsx") === 5);
check("OfficialSite eager=1（header logo 首屏）", eagerIn("src/pages/public/OfficialSite.tsx") === 1);
check("OfficialSite logo 明示 eager", read("src/pages/public/OfficialSite.tsx").includes('cms.logoData} alt="" width={40} height={40} loading="eager"'));
// 作業：已上傳縮圖+繳交縮圖 lazy；放大檢視+檔案預覽 eager/high
check("Assignments lazy=2（縮圖）", lazyIn("src/pages/Assignments.tsx") === 2);
check("Assignments eager=2（放大/預覽）", eagerIn("src/pages/Assignments.tsx") === 2);
check("Assignments fetchPriority high=2", highIn("src/pages/Assignments.tsx") === 2);
// 課程圖片對話框主圖 eager/high
check("Courses eager=1 且 high=1", eagerIn("src/pages/Courses.tsx") === 1 && highIn("src/pages/Courses.tsx") === 1);
// 管理縮圖 lazy；個人資料預覽 eager
check("PublicProfilesAdmin lazy=1", lazyIn("src/pages/admin/PublicProfilesAdmin.tsx") === 1);
check("SiteContentAdmin lazy=1", lazyIn("src/pages/admin/SiteContentAdmin.tsx") === 1);
check("PublicProfileEditor eager=1（預覽）", eagerIn("src/components/PublicProfileEditor.tsx") === 1);

console.log("\n== Drive 縮圖尺寸（縮圖不抓大圖）==");
const asg = read("src/pages/Assignments.tsx");
check("driveImageThumbnail 預設 w400", asg.includes("function driveImageThumbnail(value: string | undefined, width = 400)"));
check("縮圖呼叫用預設寬度", asg.includes("src={driveImageThumbnail(existingImage)}") && asg.includes("src={driveImageThumbnail(url)}"));
check("放大檢視抓 w2000", asg.includes("src={driveImageThumbnail(zoomImage, 2000)}"));
check("課程對話框主圖維持 w2000", read("src/pages/Courses.tsx").includes("thumbnail?id=${fileId}&sz=w2000"));

console.log("\n== 頭像 alt / index.html ==");
check("AppHeader AvatarImage 有 alt（裝飾性，選單 aria-label 已標示）",
  read("src/components/layout/AppHeader.tsx").includes('<AvatarImage src={profile?.avatar_url ?? undefined} alt="" />'));
const html = read("index.html");
check("API preconnect 保留", html.includes('rel="preconnect" href="https://frc-learning-api.justinsung1019-2.workers.dev"'));
check("無假 preload（hero 無真圖、og 圖非 LCP）", !/rel="preload"[^>]*as="image"/.test(html));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
