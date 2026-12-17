// 多種定位方式複查測試（2026-12-16 持續優化，WCAG 2.4.5 Multiple Ways）。
// 一組頁面中的每個頁面須有不只一種定位方式（導覽列、頁尾網站地圖、
// 首頁快速連結、搜尋等），步驟/結果頁除外。2026-12-16 盤點：
// 官網頁首導覽列 10 錨點＋頁尾重複同清單，但 culture/platform 及
// 條件顯示的 news/photos 區塊無任何導覽入口（只能捲動）；隊員平台
// 側欄涵蓋全部主要頁，但首頁快速連結缺公告/三條新主線/課程作業/OJ/
// 排行榜（只剩側欄一種方式）；404 只有一個出口。本測試鎖定補齊結果，
// 並動態比對側欄頁面與首頁快速連結，新增側欄頁未補快速連結會失敗
// （訊息匣/個人資料/官方網站另有頁首鈴鐺/使用者選單/品牌連結，列例外）。
// 用：node scripts/test-multiple-ways.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
let passed = 0, failed = 0;
const check = (n, ok) => { ok ? passed++ : failed++; console.log((ok ? "  ✓ " : "  ✗ ") + n); };
const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

const official = read("src/pages/public/OfficialSite.tsx");
// 官網每個主要 section id 都須有錨點連結（導覽列 t.nav 或頁尾補齊）
const sectionIds = [...official.matchAll(/<section id="([a-z-]+)"/g)].map((m) => m[1]);
const navHrefs = [...official.matchAll(/href: "#([a-z-]+)"/g)].map((m) => m[1]);
const footerHrefs = [...official.matchAll(/href="#([a-z-]+)"/g)].map((m) => m[1]);
const linked = new Set([...navHrefs, ...footerHrefs]);
// hero 為頁面頂部本身（品牌連結 #top），visitor 為「從哪裡開始」引導區，
// 緊接 hero 下方且其卡片即導覽，不另列錨點。
const exempt = new Set(["hero", "visitor"]);
const unlinked = [...new Set(sectionIds)].filter((id) => !linked.has(id) && !exempt.has(id));
check(`官網 section 皆有導覽/頁尾錨點（未連結：${unlinked.join(",") || "無"}）`, unlinked.length === 0);
check("頁尾補 culture/platform 錨點", official.includes('href="#culture"') && official.includes('href="#platform"'));
check("頁尾補 game 錨點（機器人遊戲區塊）", official.includes('href="#game"'));
check("頁尾 news/photos 錨點與區塊同條件顯示",
  official.includes('href="#news"') && official.includes('href="#photos"')
  && official.includes("(cms.news || []).some") && official.includes("(cms.photos || []).some"));
check("頁尾網站地圖 nav 存在", official.includes("footerNav") && official.includes('aria-label={L(lang, "頁尾導覽"'));

// 隊員平台：側欄主要頁面須同時出現在首頁快速連結（第二種方式）
const sidebar = read("src/components/layout/AppSidebar.tsx");
const index = read("src/pages/Index.tsx");
const sidebarTos = [...sidebar.matchAll(/\{ title: "[^"]+", to: "([^"]+)"/g)].map((m) => m[1]);
const quickTos = new Set([...index.matchAll(/\{ to: "([^"]+)"/g)].map((m) => m[1]));
// 例外：隊員首頁本身、訊息匣（頁首鈴鐺）、個人資料（頁首使用者選單）、官方網站（品牌/側欄）
const appExempt = new Set(["/dashboard", "/notifications", "/account", "/"]);
const missing = sidebarTos.filter((to) => !quickTos.has(to) && !appExempt.has(to));
check(`側欄主要頁皆有首頁快速連結（缺：${missing.join(",") || "無"}）`, missing.length === 0);
check("快速連結含公告/排行榜", ["/announcements", "/leaderboard"].every((t) => quickTos.has(t)));
check("快速連結含六主線與課程作業",
  ["/learn#programming-track", "/learn/fusion", "/learn/machining", "/learn/electrical",
   "/learn/competition", "/learn/outreach", "/learn/assignments"].every((t) => quickTos.has(t)));

// 404 多出口
const notFound = read("src/pages/NotFound.tsx");
check("404 提供首頁/隊員平台/加入我們三出口",
  notFound.includes('to="/"') && notFound.includes('to="/dashboard"') && notFound.includes('to="/#join"'));

// sitemap 為公開頁的額外定位方式
const sitemap = read("public/sitemap.xml");
check("sitemap 含官網首頁與隱私頁", sitemap.includes("https://frc-learning.pages.dev/</loc>")
  && sitemap.includes("https://frc-learning.pages.dev/privacy</loc>"));

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
