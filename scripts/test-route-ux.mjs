// 全站換頁體驗測試（2026-12-15）：分頁標題、捲動決策、
// 程式編輯區防自動修正屬性、離線橫幅與 RouteEffects 接線。
// 用法：node scripts/test-route-ux.mjs
import { readFileSync } from "node:fs";
import { OFFICIAL_TITLE, scrollDecision, titleForPath } from "../src/lib/route-meta.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

console.log("\n== 分頁標題 ==");
check("官網首頁用官方標題", titleForPath("/") === OFFICIAL_TITLE);
check("登入頁", titleForPath("/account").startsWith("登入／註冊"));
check("技能主線入口", titleForPath("/learn").startsWith("技能主線入口"));
check("繪圖主線", titleForPath("/learn/fusion").startsWith("繪圖主線"));
check("加工主線", titleForPath("/learn/machining").startsWith("加工主線"));
check("課程作業不被誤判為程式課程", titleForPath("/learn/assignments").startsWith("課程作業"));
check("程式課程", titleForPath("/learn/lesson-6").startsWith("程式主線課程"));
check("主線課程帶主線名", titleForPath("/learn/fusion/f3").startsWith("繪圖主線（Fusion）課程"));
check("舊 OJ 連結標題退回平台", titleForPath("/oj/oj-01").includes("FRC 7526"));
check("官網內容管理", titleForPath("/admin/site-content").startsWith("官網內容管理"));
check("尾斜線正規化", titleForPath("/dashboard/") === titleForPath("/dashboard"));
check("未知路徑為 404 標題", titleForPath("/nope").startsWith("找不到這個頁面"));
check("平台頁標題帶站名後綴", titleForPath("/attendance").includes("FRC 7526"));

console.log("\n== 捲動決策 ==");
check("首次載入不動", scrollDecision({ prevPathname: null, pathname: "/", hash: "", navigationType: "POP", savedY: null }).kind === "none");
check("跨頁 PUSH 回頂部", scrollDecision({ prevPathname: "/dashboard", pathname: "/learn", hash: "", navigationType: "PUSH", savedY: null }).kind === "top");
check("同頁 hash 錨點不干預", scrollDecision({ prevPathname: "/", pathname: "/", hash: "#about", navigationType: "PUSH", savedY: null }).kind === "none");
check("帶錨點跨頁不干預", scrollDecision({ prevPathname: "/dashboard", pathname: "/", hash: "#join", navigationType: "PUSH", savedY: null }).kind === "none");
const restore = scrollDecision({ prevPathname: "/learn/lesson-6", pathname: "/learn", hash: "", navigationType: "POP", savedY: 640 });
check("後退還原位置", restore.kind === "restore" && restore.y === 640);
check("後退無存檔回頂部", scrollDecision({ prevPathname: "/learn/lesson-6", pathname: "/learn", hash: "", navigationType: "POP", savedY: null }).kind === "top");
check("REPLACE 跨頁回頂部", scrollDecision({ prevPathname: "/login", pathname: "/account", hash: "", navigationType: "REPLACE", savedY: 300 }).kind === "top");

console.log("\n== 接線與程式編輯區屬性 ==");
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("src/App.tsx");
check("App 接上 RouteEffects", app.includes("<RouteEffects />"));
check("App 接上 OfflineBanner", app.includes("<OfflineBanner />"));
const routeEffects = read("src/components/RouteEffects.tsx");
check("RouteEffects 更新標題", routeEffects.includes("document.title = title"));
check("RouteEffects 有 aria-live 播報", routeEffects.includes('aria-live="polite"'));
check("RouteEffects 不搶已聚焦元素", routeEffects.includes("active !== document.body"));
const offline = read("src/components/OfflineBanner.tsx");
check("離線橫幅監聽 online/offline", offline.includes('"online"') && offline.includes('"offline"'));
check("離線橫幅 role=alert", offline.includes('role="alert"'));
for (const file of [
  "src/pages/AiDebug.tsx",
  "src/pages/learn/LearnAssignments.tsx",
]) {
  const src = read(file);
  check(`${file} 程式區關自動大寫/修正`,
    src.includes('autoCapitalize="off"') && src.includes('autoCorrect="off"'));
}
// LessonPage 程式區已改用共用 CodeEditor（2026-12-17），屬性在元件內；
// 驗 LessonPage 確實接 CodeEditor 且元件 textarea 關自動大寫/修正，
// 不再要求 LessonPage 檔案本身含該字串。
const lessonPage = read("src/pages/learn/LessonPage.tsx");
const codeEditor = read("src/components/code-editor.tsx");
check("LessonPage 程式區經共用 CodeEditor 關自動大寫/修正",
  lessonPage.includes("<CodeEditor") &&
  codeEditor.includes('autoCapitalize="off"') &&
  codeEditor.includes('autoCorrect="off"') &&
  codeEditor.includes("spellCheck={false}"));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
