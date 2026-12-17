// 官方網站併入驗收：
// 1) 靜態檢查：公開路由在守衛外、教學/隊務/管理在守衛內、管理加 adminOnly、
//    官網區塊與公開事實齊全、成績標示正確、SEO 已改官方站定位。
// 2) 渲染實測：Vite SSR 以未登入狀態渲染官網（區塊/事實/登入入口），
//    vite preview HTTP 檢查 / 與 SPA 路由回 200。
//    前端守衛的 pending/學員情境由上方靜態斷言＋test-auth.mjs 的
//    Worker mock（pending 403、學員不能核准等）覆蓋；本環境無可用
//    headless Chrome（需 Hatch sandbox 政策），故不做瀏覽器自動化。
// 用法：npm run build && node scripts/test-official-site.mjs
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

// ---- 1) 靜態檢查 ----
const app = readFileSync(join(root, "src/App.tsx"), "utf8");
const guard = readFileSync(join(root, "src/components/ProtectedRoute.tsx"), "utf8");
const site = readFileSync(join(root, "src/pages/public/OfficialSite.tsx"), "utf8");
const indexHtml = readFileSync(join(root, "index.html"), "utf8");
const worker = readFileSync(join(root, "worker/src/index.js"), "utf8");

const guardStart = app.indexOf("<Route element={<ProtectedRoute />}>");
check('"/" 為公開官網且在守衛外',
  app.indexOf('path="/" element={<OfficialSite />}') > -1 &&
  app.indexOf('path="/" element={<OfficialSite />}') < guardStart);
for (const path of ["/dashboard", "/learn", "/oj", "/attendance", "/courses", "/meetings", "/assignments"]) {
  check(`${path} 在登入守衛內`, app.indexOf(`path="${path}"`) > guardStart);
}
check("/admin 與 /admin/teaching 另加 adminOnly 守衛",
  app.includes("<Route element={<ProtectedRoute adminOnly />}>") &&
  app.indexOf('path="/admin"') > app.indexOf("adminOnly"));
check("守衛擋未登入/pending/rejected 導向 /account",
  guard.includes('profile.approval_status === "pending"') &&
  guard.includes('profile.approval_status === "rejected"') &&
  guard.includes('to="/account"'));
check("守衛擋非 admin 進管理後台導回 /dashboard",
  guard.includes('adminOnly && profile.role !== "admin"') && guard.includes('to="/dashboard"'));
for (const id of ["about", "culture", "teams", "seasons", "outreach", "sponsors", "join", "faq", "platform"]) {
  check(`官網區塊 #${id} 存在`, site.includes(`id="${id}"`));
}
for (const fact of ["Welcome to Team", "高雄中學", "高雄女中", "2018", "2019", "@kskgfrc_7526",
  "Southern Cross Regional", "New Taipei City", "隊員登入", "加入金鑰",
  // 新增區塊關鍵字（理念文化/技能樹/推廣/贊助/加入/機構）
  "WTT, Welcome to the team. A team makes the world of STEM!",
  "天生我材必有用", "包容・創新・合作", "實作精神", "互助與感恩",
  "技能樹", "入門", "進階", "賽季實戰", "SOP", "機器人程式使用 Java",
  "程式配電組", "加工繪圖組", "公關行政組", "Bosphorus Regional", "Yeditepe Regional",
  "8169 聯隊赴土耳其參賽，未得名", "捐款證明",
  "豐泰盃", "偏鄉", "計畫中",
  "感謝狀", "我們的感謝", "感謝曾經支持我們的夥伴", "KGHS 雄女校友會", "經費用途",
  "frc7526@gmail.com", "暫時沒有說明會", "六週建置期", "考試週暫停", "南科模擬賽",
  "懸吊式爬升", "Intake", "Elevator", "藻球", "Cage"]) {
  check(`官網含公開事實「${fact}」`, site.includes(fact));
}
check("成績分層：FIRST 官方紀錄與模擬賽/off-season 分開標示",
  site.includes("FIRST 官方紀錄") && site.includes("模擬賽／off-season 隊伍紀錄") &&
  site.includes("並非 FIRST 官方獎項") && site.includes("隊伍紀錄・模擬賽"));
check("官方成績事實：5 賽季 5 場、2022 Rank 16/35、2025 Rank 27/37 第五聯盟、官方獎項 0",
  site.includes("5 個賽季、5 場") && site.includes("Rank 16 / 35") &&
  site.includes("Rank 27 / 37") && site.includes("第五聯盟") &&
  site.includes("FIRST 官方獎項（7526 名下）：目前 0 座"));
check("模擬賽紀錄：2019 第四聯盟隊長、2020 5G 聯盟總冠軍、2021/2025 南科冠軍",
  site.includes("第四聯盟隊長") && site.includes("聯盟總冠軍") &&
  site.includes("2021 南科模擬賽") && site.includes("2025 南科模擬賽"));
check("Judges' Award 標明登記於 8169 名下（聯隊參賽，不寫成 7526 官方獎項）",
  site.includes("Judges' Award") && site.includes("登記於 8169 名下") &&
  site.includes("赴土耳其參賽，未得名"));
check("贊助無金額級距/利益交換（2026-12-15 定案）",
  !/(1|3|5|10|25)\s*萬/.test(site) && !site.includes("依贊助額度") && site.includes("frc7526@gmail.com"));
check("STEM 用詞統一（STEAM 僅出現在 STEAM 創客既有名稱）",
  [...site.matchAll(/STEAM/g)].every((m) => site.slice(m.index, m.index + 12).startsWith("STEAM 創客") || site.slice(m.index, m.index + 12).startsWith("STEAM Maker") ||
    site.slice(Math.max(0, m.index - 12), m.index).includes("STEAM 創客")));
check("聯絡連結齊全（IG/FB/TBA/FIRST 官方），不公開個資",
  site.includes("https://www.instagram.com/kskgfrc_7526/") &&
  site.includes("https://www.facebook.com/FRC7526") &&
  site.includes("https://www.thebluealliance.com/team/7526") &&
  site.includes("frc-events.firstinspires.org/team/7526") &&
  !/(09\d{2}[- ]?\d{3}[- ]?\d{3})/.test(site) && (site.includes("mailto:frc7526@gmail.com") || site.includes("mailto:${cms.contact?.email")));
check("官網無營隊內容（2026-12-14 使用者指示全移除，中英同步）",
  !site.includes("營隊") && !/\bcamp\b/i.test(site.replaceAll("camp:", "")) &&
  !site.includes('id="camp"') && !site.includes("#camp"));
check("加入 FAQ：高中生可詢問/跨校/暫無說明會/私訊",
  site.includes("可以換組嗎") && site.includes("跨校也可以") && site.includes("暫時沒有說明會"));
const css = readFileSync(join(root, "src/globals.css"), "utf8");
check("視覺花俏：Canvas 粒子/捲動進度/方向 Reveal/tilt/HUD/跑馬燈/視差水印齊全",
  site.includes("HeroCanvas") && site.includes("official-reveal-") && site.includes("official-tilt") &&
  site.includes("official-marquee") && site.includes("official-watermark") &&
  css.includes("official-glow") && css.includes("official-gradient-border") &&
  css.includes("official-timeline-node"));
check("prefers-reduced-motion 全面支援（CSS 關動畫 + JS 關 Canvas/tilt）",
  css.includes("prefers-reduced-motion: reduce") && site.includes("prefers-reduced-motion: reduce"));
check("官網不含內部/個資字樣",
  !/(帳密|報名回覆|贊助名單|贊助廠商清單|通訊錄|錄取名單|隊規)/.test(site));
check("官網不帶隊務側欄（無 AppLayout/AppSidebar）",
  !site.includes("AppLayout") && !site.includes("AppSidebar"));
check("SEO title/OG 為官方站定位",
  indexHtml.includes("FRC Team 7526｜Welcome to Team 官方網站") &&
  indexHtml.includes('property="og:title"'));
// Shell 備援（2026-12-17）：JS 載入前 #root 不再空白、停用 JS 有說明與
// 公開連結（原本全站白畫面）。備援不得含需登入/個資內容。
check("shell 載入備援存在（role=status + 重新整理提示）",
  indexHtml.includes('class="shell-fallback" role="status"') &&
  indexHtml.includes("若長時間停在這個畫面"));
check("noscript 說明需啟用 JavaScript 且隱藏載入備援",
  indexHtml.includes("<noscript>") &&
  indexHtml.includes("需要啟用 JavaScript") &&
  indexHtml.includes("#root { display: none; }"));
check("noscript 只給公開連結（IG/FB/隱私權，無登入或個資）",
  indexHtml.includes("https://www.instagram.com/kskgfrc_7526/") &&
  indexHtml.includes("https://www.facebook.com/FRC7526") &&
  indexHtml.includes('href="/privacy"') &&
  !indexHtml.includes('href="/privacy.html"') &&
  !indexHtml.slice(indexHtml.indexOf("<noscript>")).includes("/account"));
check("LegalPage 隱私連結指最終 URL /privacy（避開 Pages 308）",
  readFileSync(join(root, "src/pages/public/LegalPage.tsx"), "utf8")
    .includes('href="/privacy"') &&
  !readFileSync(join(root, "src/pages/public/LegalPage.tsx"), "utf8")
    .includes('href="/privacy.html"'));
check("shell 備援支援暗色（prefers-color-scheme）",
  indexHtml.includes("@media (prefers-color-scheme: dark)") &&
  indexHtml.includes(".shell-fallback"));
// 隱私靜態頁（2026-12-17）：不經 SPA，須自己宣告暗色/theme-color/OG，
// 否則暗色使用者看到白底、分享預覽無標題（原本全缺）。
const privacyHtml = readFileSync(join(root, "public/privacy.html"), "utf8");
check("privacy.html 支援暗色（color-scheme + prefers-color-scheme）",
  privacyHtml.includes('name="color-scheme" content="light dark"') &&
  privacyHtml.includes("color-scheme: light dark") &&
  privacyHtml.includes("@media (prefers-color-scheme: dark)") &&
  privacyHtml.includes("background: #0b1220"));
check("privacy.html theme-color 與 index.html 一致",
  privacyHtml.includes('media="(prefers-color-scheme: light)" content="#6696ff"') &&
  privacyHtml.includes('media="(prefers-color-scheme: dark)" content="#0b1220"') &&
  indexHtml.includes('content="#6696ff"') && indexHtml.includes('content="#0b1220"'));
check("privacy.html 有 OG 分享預覽（title/description/url 指自己）",
  privacyHtml.includes('property="og:title"') &&
  privacyHtml.includes('property="og:description"') &&
  privacyHtml.includes('property="og:url" content="https://frc-learning.pages.dev/privacy"'));
check("privacy.html 連結有 focus-visible 外框",
  privacyHtml.includes("a:focus-visible"));
// 金鑰制後已無「核准通知」推播：Discord 公告推播指 /dashboard；
// 管理者手動推播未指定連結時預設 "/"（官網首頁），屬預期行為。
check("公告推播連結指 /dashboard（手動推播預設官網首頁）",
  worker.includes('title: "📢 社團公告", body, url: "/dashboard"') &&
  worker.includes('url: body.url || "/"'));

// ---- 2) 渲染實測（SSR 未登入渲染 + preview HTTP）----
if (!existsSync(join(root, "dist/index.html"))) {
  check("dist 已建置（先跑 npm run build）", false);
  console.log(`\n官網驗收：${passed} 通過、${failed} 失敗`);
  process.exit(1);
}

try {
  const ssrDir = mkdtempSync(join(root, ".ssr-test-")); // /tmp 可能已滿，用專案內暫存
  execFileSync(join(root, "node_modules/.bin/vite"),
    ["build", "--ssr", "scripts/official-ssr-entry.tsx", "--outDir", ssrDir, "--emptyOutDir"],
    { cwd: root, stdio: "pipe" });
  const html = execFileSync("node", [join(ssrDir, "official-ssr-entry.js")],
    { cwd: root, encoding: "utf8" });
  rmSync(ssrDir, { recursive: true, force: true });
  for (const text of ["Welcome to Team", "關於我們", "隊伍理念與文化", "天生我材必有用",
    "組別介紹與培訓路徑", "技能樹", "賽季歷程與成績", "FIRST 官方紀錄",
    "模擬賽／off-season 隊伍紀錄", "推廣活動", "豐泰盃",
    "贊助我們", "感謝曾經支持我們的夥伴", "加入我們", "六週建置期", "常見問題",
    "隊員登入", "註冊申請", "@kskgfrc_7526", "並非 FIRST 官方獎項",
    "加入金鑰"]) {
    check(`SSR 未登入渲染含「${text}」`, html.includes(text));
  }
  check("SSR 渲染不含隊務側欄選單", !html.includes("功能選單") && !html.includes("帳號管理"));
} catch (err) {
  check("SSR 渲染執行", false, String((err && err.message) || err).slice(0, 300));
}

const PREVIEW_PORT = 41739;
const ORIGIN = `http://127.0.0.1:${PREVIEW_PORT}`;
const preview = spawn(join(root, "node_modules/.bin/vite"),
  ["preview", "--port", String(PREVIEW_PORT), "--host", "127.0.0.1"],
  { cwd: root, stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let rootRes = null;
  for (let i = 0; i < 60 && !rootRes; i++) {
    try { rootRes = await fetch(ORIGIN + "/"); } catch { await sleep(250); }
  }
  check("preview / 回 200 且 title 為官網", !!rootRes && rootRes.ok &&
    (await rootRes.text()).includes("FRC Team 7526｜Welcome to Team 官方網站"));
  for (const path of ["/learn", "/oj", "/admin", "/dashboard", "/account"]) {
    const res = await fetch(ORIGIN + path);
    check(`preview ${path} SPA shell 回 200（守衛在前端執行）`, res.ok);
  }
} catch (err) {
  check("preview HTTP 檢查執行", false, String((err && err.message) || err).slice(0, 300));
} finally {
  preview.kill("SIGTERM");
}

console.log(`\n官網驗收：${passed} 通過、${failed} 失敗` + (failures.length ? `（${failures.join("；")}）` : ""));
process.exit(failed ? 1 : 0);
