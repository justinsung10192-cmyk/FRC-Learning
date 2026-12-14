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
for (const id of ["about", "culture", "teams", "seasons", "camp", "sponsors", "join", "faq", "platform"]) {
  check(`官網區塊 #${id} 存在`, site.includes(`id="${id}"`));
}
for (const fact of ["Welcome to Team", "高雄中學", "高雄女中", "2018", "2019", "@kskgfrc_7526",
  "Southern Cross Regional", "New Taipei City", "隊員登入", "加入金鑰",
  // 第4批新增區塊關鍵字（理念文化/技能樹/分齡營隊/推廣/贊助/加入/機構）
  "WTT, Welcome to the team. A team makes the world of STEM!",
  "天生我材必有用", "包容・創新・合作", "實作精神", "互助與感恩",
  "技能樹", "入門", "進階", "賽季實戰", "SOP", "教學平台以 Java 為主",
  "分齡課程方向", "國小中低年級", "國小高年級", "入校課程",
  "STEAM 創客培力", "機械手臂", "15–20 人", "單日 7 小時",
  "8/17–8/19", "2026 企畫方向", "豐泰盃", "偏鄉", "計畫中",
  "感謝狀", "公關品", "維修區海報", "冠名專場", "物資需求清單", "經費用途",
  "依贊助額度分級", "說明會", "六週建置期", "考試週暫停",
  "懸吊式爬升", "Intake", "Elevator", "藻球", "Cage"]) {
  check(`官網含公開事實「${fact}」`, site.includes(fact));
}
check("成績分層：FIRST 官方紀錄與模擬賽/off-season 分開標示",
  site.includes("FIRST 官方紀錄") && site.includes("模擬賽／off-season 隊伍紀錄") &&
  site.includes("並非 FIRST 官方獎項") && site.includes("隊伍紀錄・模擬賽"));
check("官方成績事實：5 賽季 5 場、2022 Rank 16/35、2025 Rank 27/37 第五聯盟、官方獎項 0",
  site.includes("5 個賽季、5 場") && site.includes("Rank 16 / 35") &&
  site.includes("Rank 27 / 37") && site.includes("第五聯盟") &&
  site.includes("FIRST 官方獎項：目前 0 座"));
check("模擬賽紀錄：2019 第四聯盟隊長、2020 5G 聯盟總冠軍、2021/2025 南科冠軍",
  site.includes("第四聯盟隊長") && site.includes("聯盟總冠軍") &&
  site.includes("2021 南科模擬賽") && site.includes("2025 南科模擬賽"));
check("不提 Judges' Award（屬他隊獎項，不得寫成 7526 成績）",
  !site.includes("Judges"));
check("贊助分級金額未定稿，不公開具體金額",
  !/(1|3|5|10|25)\s*萬/.test(site) && site.includes("詳情請與我們聯繫"));
check("STEM 用詞統一（STEAM 僅出現在 STEAM 創客既有名稱）",
  [...site.matchAll(/STEAM/g)].every((m) => site.slice(m.index, m.index + 12).startsWith("STEAM 創客") || site.slice(m.index, m.index + 12).startsWith("STEAM Maker") ||
    site.slice(Math.max(0, m.index - 12), m.index).includes("STEAM 創客")));
check("聯絡連結齊全（IG/FB/TBA/FIRST 官方），不公開個資",
  site.includes("https://www.instagram.com/kskgfrc_7526/") &&
  site.includes("https://www.facebook.com/FRC7526") &&
  site.includes("https://www.thebluealliance.com/team/7526") &&
  site.includes("frc-events.firstinspires.org/2025/team/7526") &&
  !/(09\d{2}[- ]?\d{3}[- ]?\d{3}|@[a-z0-9.-]+\.(com|tw)\b.*(gmail|yahoo))/i.test(site));
check("營隊歷年紀錄（2025 三天）與 2026 企畫分開、不寫確定課表",
  site.includes("2025 實際紀錄") && site.includes("共三天") && !site.includes("4 天") &&
  site.includes("尚未公布前不預先承諾"));
check("加入 FAQ：換組/跨校/費用時間以說明會公布、不編造",
  site.includes("可以換組嗎") && site.includes("跨校") && site.includes("於招募說明會公布"));
const css = readFileSync(join(root, "src/globals.css"), "utf8");
check("視覺花俏：Canvas 粒子/捲動進度/方向 Reveal/tilt/HUD/跑馬燈/視差水印齊全",
  site.includes("HeroCanvas") && site.includes("official-reveal-") && site.includes("official-tilt") &&
  site.includes("official-marquee") && site.includes("official-watermark") &&
  css.includes("official-glow") && css.includes("official-gradient-border") &&
  css.includes("official-timeline-node"));
check("prefers-reduced-motion 全面支援（CSS 關動畫 + JS 關 Canvas/tilt）",
  css.includes("prefers-reduced-motion: reduce") && site.includes("prefers-reduced-motion: reduce"));
check("官網不含內部/個資字樣",
  !/(帳密|報名回覆|贊助名單|贊助廠商清單|通訊錄|錄取名單|隊規|土耳其|伊斯坦堡)/.test(site));
check("官網不帶隊務側欄（無 AppLayout/AppSidebar）",
  !site.includes("AppLayout") && !site.includes("AppSidebar"));
check("SEO title/OG 為官方站定位",
  indexHtml.includes("FRC Team 7526｜Welcome to Team 官方網站") &&
  indexHtml.includes('property="og:title"'));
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
    "模擬賽／off-season 隊伍紀錄", "營隊與 STEM 教育推廣", "豐泰盃",
    "贊助我們", "依贊助額度分級", "加入我們", "六週建置期", "常見問題",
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
