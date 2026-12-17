// 圖片 loading 策略測試（2026-12-15 持續優化）。
// 策略：非首屏列表/照片牆/新聞/贊助/管理縮圖一律 loading="lazy"；
// 首屏 logo、使用者主動開啟的對話框主圖與預覽圖 loading="eager"，
// 對話框主圖另加 fetchPriority="high"；全部 decoding="async" 且有 alt。
// 官網 hero 無真圖（漸層/格線），無 LCP 圖可 preload，不做假 preload。
// 作業縮圖經 ServerFileImage（校內伺服器簽名連結，預設 lazy）；放大檢視 eager/high。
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
check("全站 <img> 總數", total === 13, String(total));
for (const [f, tags] of Object.entries(byFile)) {
  tags.forEach((t, i) => {
    check(`${f} img#${i + 1} 有 alt`, /\balt=/.test(t));
    check(`${f} img#${i + 1} decoding=async`, t.includes('decoding="async"'));
    check(`${f} img#${i + 1} loading 明示 lazy/eager`, /loading="(lazy|eager)"/.test(t) || t.includes('loading={eager ? "eager" : "lazy"}'));
    check(`${f} img#${i + 1} 無 fetchPriority=low`, !t.includes('fetchPriority="low"'));
  });
}
const lazyIn = (f) => (byFile[f] || []).filter((t) => t.includes('loading="lazy"')).length;
const eagerIn = (f) => (byFile[f] || []).filter((t) => t.includes('loading="eager"')).length;
const highIn = (f) => (byFile[f] || []).filter((t) => t.includes('fetchPriority="high"')).length;

console.log("\n== 分類：非首屏 lazy / 首屏與對話框 eager ==");
// 官網：遊戲海報/成員/新聞/照片牆/自訂區塊/贊助 logo 共 6 張 lazy；header logo 1 張 eager（首屏）
check("OfficialSite lazy=6（海報/成員/新聞/照片牆/自訂/贊助）", lazyIn("src/pages/public/OfficialSite.tsx") === 6);
check("OfficialSite eager=1（header logo 首屏）", eagerIn("src/pages/public/OfficialSite.tsx") === 1);
check("OfficialSite logo 明示 eager", read("src/pages/public/OfficialSite.tsx").includes('cms.logoData} alt="" width={40} height={40} loading="eager"'));
// 作業：縮圖/放大經 ServerFileImage（預設 lazy、放大 eager）；檔案預覽直接 img eager/high
check("Assignments 直接 img 僅檔案預覽 eager/high", eagerIn("src/pages/Assignments.tsx") === 1 && highIn("src/pages/Assignments.tsx") === 1);
check("ServerFileImage 預設 lazy、eager 時 high", (() => { const s = read("src/components/server-file-link.tsx"); return s.includes('loading={eager ? "eager" : "lazy"}') && s.includes('fetchPriority: "high"'); })());
check("作業放大檢視傳 eager、縮圖不傳", (() => { const a = read("src/pages/Assignments.tsx"); return /alt="繳交圖片放大檢視"\s+eager/.test(a) && (a.match(/<ServerFileImage/g) || []).length === 3; })());
// 課程圖片對話框主圖 eager/high
check("Courses eager=1 且 high=1", eagerIn("src/pages/Courses.tsx") === 1 && highIn("src/pages/Courses.tsx") === 1);
// 管理縮圖 lazy；個人資料預覽 eager
check("PublicProfilesAdmin lazy=1", lazyIn("src/pages/admin/PublicProfilesAdmin.tsx") === 1);
check("SiteContentAdmin lazy=1", lazyIn("src/pages/admin/SiteContentAdmin.tsx") === 1);
check("PublicProfileEditor eager=1（預覽）", eagerIn("src/components/PublicProfileEditor.tsx") === 1);

console.log("\n== 舊 Drive 唯讀連結（待遷移，ID 已編碼）==");
const sfl = read("src/components/server-file-link.tsx");
check("舊 Drive 縮圖 ID 編碼 w800", sfl.includes("thumbnail?id=${encodeURIComponent(fileRef)}&sz=w800"));
check("課程檔案網址由後端簽發（前端不拼 Drive 連結）", !read("src/pages/Courses.tsx").includes("drive.google.com"));

console.log("\n== 頭像 alt / index.html ==");
check("AppHeader AvatarImage 有 alt（裝飾性，選單 aria-label 已標示）",
  read("src/components/layout/AppHeader.tsx").includes('<AvatarImage src={profile?.avatar_url ?? undefined} alt="" />'));
const html = read("index.html");
check("API preconnect 保留", html.includes('rel="preconnect" href="https://frc-learning-api.frcteam7526.workers.dev"'));
check("無假 preload（hero 無真圖、og 圖非 LCP）", !/rel="preload"[^>]*as="image"/.test(html));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
