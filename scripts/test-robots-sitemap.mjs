// robots.txt / sitemap.xml 與路由一致性測試（2026-12-16 持續優化）。
// 用法：node scripts/test-robots-sitemap.mjs
// 問題：公開頁 /game（機器人遊戲，官網有入口卡）不在 sitemap，搜尋引擎
// 只能靠首頁連結發現；/login、/register 只是轉址到 /account，卻未被
// robots 排除，爬蟲會白爬登入頁。修法：sitemap 補 /game、robots 補
// /login 與 /register 的 Disallow。
// 守衛：新增公開路由時要同步 sitemap；新增需登入路由時要同步 robots，
// 本測試會以 App.tsx 路由清單核對，漏同步就失敗。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  canonicalForPath,
  pageMetaForPath,
  robotsForPath,
} from "../src/lib/route-meta.ts";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

const robots = read("public/robots.txt");
const sitemap = read("public/sitemap.xml");
const app = read("src/App.tsx");

// App.tsx 全部路由（去掉萬用 * 與參數段，取第一段）
const routes = [...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]);
const topSegments = [...new Set(routes
  .filter((p) => p !== "*" && p !== "/")
  .map((p) => "/" + p.split("/")[1]))];

// 公開路由白名單：官網首頁、遊戲、法律文件頁（2026-12-17 判讀：/legal 在
// App.tsx 為公開路由、未包 ProtectedRoute，內容為公開法律文件且已在
// sitemap，屬刻意公開供搜尋引擎索引，非需登入頁）；其餘皆需登入或轉址。
const PUBLIC = ["/", "/game", "/legal"];
check("/legal 為公開路由（未包 ProtectedRoute）",
  app.includes('<Route path="/legal" element={<LegalPage />} />')
  && app.indexOf('path="/legal"') < app.indexOf("<ProtectedRoute"));
const disallowed = [...robots.matchAll(/^Disallow: (\S+)$/gm)].map((m) => m[1]);

for (const seg of topSegments) {
  if (PUBLIC.includes(seg)) {
    check(`公開路由 ${seg} 未被 robots 排除`, !disallowed.includes(seg));
  } else {
    check(`需登入/轉址路由 ${seg} 已被 robots 排除`, disallowed.includes(seg));
  }
}
check("robots 有指向 sitemap",
  robots.includes("Sitemap: https://frc7526.com/sitemap.xml"));

const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check("sitemap 含官網首頁", locs.includes("https://frc7526.com/"));
check("sitemap 含公開遊戲頁 /game",
  locs.includes("https://frc7526.com/game"));
check("sitemap 含法律文件頁 /legal", locs.includes("https://frc7526.com/legal"));
check("sitemap 含隱私頁", locs.includes("https://frc7526.com/privacy"));
check("sitemap 不含需登入頁面",
  locs.every((u) => {
    const path = new URL(u).pathname;
    return PUBLIC.includes(path) || path === "/privacy";
  }), locs.join(", "));
check("sitemap url 標籤成對",
  (sitemap.match(/<url>/g) || []).length === (sitemap.match(/<\/url>/g) || []).length
    && (sitemap.match(/<url>/g) || []).length === locs.length);

// meta robots（2026-12-17）：robots.txt Disallow 只擋爬取、擋不了外部
// 連結造成的 URL 索引；SPA 須隨路由寫 meta。公開白名單 index，其餘
// （需登入、轉址、證書 token 頁、未知路徑）一律 noindex,nofollow。
const sample = (p) =>
  p.replace(":track", "fusion").replace(/:[^/]+/g, "sample-id");
for (const p of routes) {
  const path = sample(p);
  const want = PUBLIC.includes(path) ? "index,follow" : "noindex,nofollow";
  check(`meta robots ${p} = ${want}`, robotsForPath(path) === want,
    robotsForPath(path));
}
check("證書 token 頁 noindex（姓名不進搜尋索引）",
  robotsForPath("/certificate/abc123") === "noindex,nofollow");
check("公開頁尾斜線仍 index", robotsForPath("/game/") === "index,follow");
check("未知路徑 noindex", robotsForPath("/nope") === "noindex,nofollow");
const routeEffects = read("src/components/RouteEffects.tsx");
check("RouteEffects 隨路由寫入 meta robots",
  routeEffects.includes("robotsForPath(location.pathname)")
  && routeEffects.includes('meta[name="robots"]'));
check("index.html 無靜態 noindex（不擋官網首頁）",
  !read("index.html").includes('name="robots"'));

// canonical / og:url（2026-12-17）：靜態 shell 全站指向首頁會讓
// /game、/legal 被宣告正規化到首頁。公開頁回自己、非公開回 null 移除。
for (const p of routes) {
  const path = sample(p);
  const want = PUBLIC.includes(path)
    ? "https://frc7526.com" + (path === "/" ? "/" : path)
    : null;
  check(`canonical ${p} = ${want}`, canonicalForPath(path) === want,
    String(canonicalForPath(path)));
}
check("證書 token 頁無 canonical（token 不進 og:url）",
  canonicalForPath("/certificate/abc123") === null);
check("公開頁尾斜線 canonical 正規化",
  canonicalForPath("/game/") === "https://frc7526.com/game");
check("未知路徑無 canonical", canonicalForPath("/nope") === null);
check("sitemap 公開 loc 與 canonical 一致",
  locs.filter((u) => PUBLIC.includes(new URL(u).pathname))
    .every((u) => canonicalForPath(new URL(u).pathname) === u));
// 隱私靜態頁不經 SPA 路由，canonical 寫死在檔案裡，須與 sitemap loc 一致
check("privacy.html canonical 與 sitemap loc 一致",
  read("public/privacy.html").includes(
    '<link rel="canonical" href="https://frc7526.com/privacy" />')
  && locs.includes("https://frc7526.com/privacy"));
check("RouteEffects 隨路由寫入 canonical 與 og:url",
  routeEffects.includes("canonicalForPath(location.pathname)")
  && routeEffects.includes('link[rel="canonical"]')
  && routeEffects.includes('meta[property="og:url"]'));

// description / 社群分享 meta（2026-12-17）：靜態 shell 全站共用官網
// 首頁摘要，/game、/legal 被索引/分享時標題摘要與內容不符。公開頁
// 各有專屬 meta、互不相同；非公開頁回官網泛稱（證書 token 不外洩、
// 離開 /game 不殘留）；官網預設須與 index.html 靜態標籤一致防漂移。
const indexHtml = read("index.html");
const homeMeta = pageMetaForPath("/");
check("官網預設 description 與 index.html 一致",
  indexHtml.includes(`content="${homeMeta.description}"`));
check("官網預設 og:description 與 index.html 一致",
  indexHtml.includes(`content="${homeMeta.ogDescription}"`));
check("官網預設 og:title 與 index.html 一致",
  indexHtml.includes(`content="${homeMeta.title}"`));
for (const p of ["/game", "/legal"]) {
  const m = pageMetaForPath(p);
  check(`${p} 有專屬分享標題（非官網泛稱）`,
    m.title !== homeMeta.title && m.title.includes("FRC Team 7526"), m.title);
  check(`${p} 有專屬 description（非官網摘要）`,
    m.description !== homeMeta.description && m.description.length >= 20);
  check(`${p} og:description 非空且非官網版`,
    m.ogDescription !== homeMeta.ogDescription && m.ogDescription.length >= 10);
}
check("/game 與 /legal 分享 meta 互不相同",
  pageMetaForPath("/game").title !== pageMetaForPath("/legal").title
  && pageMetaForPath("/game").description
    !== pageMetaForPath("/legal").description);
check("公開頁尾斜線分享 meta 正規化",
  pageMetaForPath("/game/").title === pageMetaForPath("/game").title);
for (const p of ["/learn", "/account", "/certificate/abc123", "/nope"]) {
  const m = pageMetaForPath(p);
  check(`非公開 ${p} 分享 meta 回官網泛稱（不殘留/不外洩）`,
    m.title === homeMeta.title && m.description === homeMeta.description
    && !JSON.stringify(m).includes("abc123"));
}
check("RouteEffects 隨路由寫入 description/og/twitter meta",
  routeEffects.includes("pageMetaForPath(location.pathname)")
  && routeEffects.includes('meta[name="description"]')
  && routeEffects.includes('meta[property="og:title"]')
  && routeEffects.includes('meta[property="og:description"]')
  && routeEffects.includes('meta[name="twitter:title"]')
  && routeEffects.includes('meta[name="twitter:description"]'));


// SEO 完整化（2026-12-17 新網域 frc7526.com）：keywords 隨路由、
// hreflang 雙語、JSON-LD Organization/WebSite/六主線 Course、
// sitemap hreflang alternates；舊 pages.dev 不得殘留在公開 SEO 標籤。
check("官網 keywords 與 index.html 一致且含核心詞",
  indexHtml.includes(`content="${homeMeta.keywords}"`)
  && homeMeta.keywords.includes("FRC 7526")
  && homeMeta.keywords.includes("雄中")
  && homeMeta.keywords.includes("FIRST Robotics Competition"));
check("/game、/legal 有專屬 keywords",
  pageMetaForPath("/game").keywords !== homeMeta.keywords
  && pageMetaForPath("/legal").keywords !== homeMeta.keywords);
check("RouteEffects 隨路由寫入 keywords",
  routeEffects.includes('meta[name="keywords"]'));
check("index.html hreflang 雙語 + x-default",
  indexHtml.includes('hreflang="zh-Hant-TW" href="https://frc7526.com/"')
  && indexHtml.includes('hreflang="en" href="https://frc7526.com/?lang=en"')
  && indexHtml.includes('hreflang="x-default"'));
check("sitemap hreflang alternates",
  sitemap.includes('hreflang="en" href="https://frc7526.com/?lang=en"'));
{
  const ld = indexHtml.match(/<script type="application\/ld\+json">\s*(\{[\s\S]*?\})\s*<\/script>/);
  let graph = null;
  try { graph = JSON.parse(ld[1])["@graph"]; } catch { /* 下方 check 失敗 */ }
  const types = (graph || []).map((x) => x["@type"]);
  check("JSON-LD 含 Organization/WebSite/ItemList",
    ["Organization", "WebSite", "ItemList"].every((t) => types.includes(t)), types.join(","));
  const courses = (graph || []).find((x) => x["@type"] === "ItemList");
  check("JSON-LD 六主線 Course 齊全",
    courses?.itemListElement?.length === 6
    && courses.itemListElement.every((e) => e.item["@type"] === "Course"));
  check("JSON-LD 全指向新網域",
    !!graph && JSON.stringify(graph).includes("https://frc7526.com/")
    && !JSON.stringify(graph).includes("pages.dev"));
}
check("公開 SEO 標籤無舊 pages.dev 殘留",
  ![indexHtml, robots, sitemap, read("public/privacy.html")]
    .some((x) => x.includes("frc-learning.pages.dev")));
check("官網 SEO 介紹區塊存在（雙語）",
  read("src/pages/public/OfficialSite.tsx").includes('id="about-frc-7526"')
  && read("src/pages/public/OfficialSite.tsx").includes("認識 FRC 7526"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
