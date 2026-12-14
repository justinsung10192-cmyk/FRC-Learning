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
for (const id of ["about", "teams", "seasons", "camp", "sponsors", "join", "platform"]) {
  check(`官網區塊 #${id} 存在`, site.includes(`id="${id}"`));
}
for (const fact of ["Welcome to Team", "高雄中學", "高雄女中", "2018", "2019", "@kskgfrc_7526",
  "Southern Cross Regional", "New Taipei City", "4 天", "隊員登入", "需經管理者核准"]) {
  check(`官網含公開事實「${fact}」`, site.includes(fact));
}
check("成績標示為模擬賽/off-season、非 FIRST 官方獎項",
  site.includes("模擬賽／off-season") && site.includes("並非 FIRST 官方"));
check("官網不含內部/個資字樣",
  !/(帳密|報名回覆|贊助名單|贊助廠商清單|通訊錄|錄取名單|隊規|土耳其|伊斯坦堡)/.test(site));
check("官網不帶隊務側欄（無 AppLayout/AppSidebar）",
  !site.includes("AppLayout") && !site.includes("AppSidebar"));
check("SEO title/OG 為官方站定位",
  indexHtml.includes("FRC Team 7526｜Welcome to Team 官方網站") &&
  indexHtml.includes('property="og:title"'));
check("推播連結改指 /dashboard（公告與核准通知）",
  (worker.match(/url: "\/dashboard"/g) || []).length >= 2 && !worker.includes('url: "/"'));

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
  for (const text of ["Welcome to Team", "關於我們", "組別介紹", "賽季歷程", "營隊與推廣",
    "贊助我們", "加入我們", "隊員登入", "註冊申請", "@kskgfrc_7526", "並非 FIRST 官方"]) {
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
