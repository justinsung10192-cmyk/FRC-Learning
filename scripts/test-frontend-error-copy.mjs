// 前端錯誤文案測試（2026-12-16，比照 Worker 端 test-worker-error-copy）。
// 用法：node scripts/test-frontend-error-copy.mjs
// 盤點結論：
// - 已正確：多數 toast/setError 為中文且帶下一步；LoadError 有重試
//   按鈕與「不是沒有資料」說明；EmptyState 普遍有下一步指引。
// - 真缺口（本輪修）：LoadError 訊息自帶句號時出現「。。」；AI 除錯
//   裸「API 回應 401」；github.ts/file-upload.ts（原 drive-upload，
//   Drive 移除後改校內伺服器分段上傳，準備階段網路失敗英文訊息
//   換中文文案、後端中文原因保留）裸 HTTP/內部術語無
//   下一步；harness 預設指令英文錯誤；LessonPage「寫入後端」術語。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../src/", import.meta.url).pathname;
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []);
}
const files = walk(root).filter((f) => !f.includes("/components/ui/"));
const errorLines = [];
for (const f of files) {
  for (const line of readFileSync(f, "utf8").split("\n")) {
    if (/throw new Error|toast\.error|setError\(/.test(line)) errorLines.push(f.split("/src/")[1] + ": " + line.trim());
  }
}
check("前端錯誤文案盤點數量合理", errorLines.length >= 150, String(errorLines.length));

const BANNED = /寫入後端|未取得上傳工作階段|Default command must|"API 回應 "|Web Worker 環境|無法解析此檔案的內容"\)/;
const leaked = errorLines.filter((l) => BANNED.test(l));
check("錯誤文案不洩漏內部術語/裸狀態碼/英文", leaked.length === 0, leaked.join("; "));

const all = files.map((f) => readFileSync(f, "utf8")).join("\n");
for (const fixed of [
  "AI 服務回應異常（狀態碼 ",
  "Key 可能不正確或沒有權限，請檢查 Key 後再試",
  "取得分支失敗（HTTP ${res.status}），請確認儲存庫存在且為公開，或稍後再試。",
  "上傳準備失敗，請檢查網路後重新上傳。",
  "預設指令必須把該子系統加入 requirements",
  "這個瀏覽器不支援背景執行程式，請改用最新版 Chrome、Edge 或 Safari 再試。",
  "成績已算出，但沒能儲存到你的帳號：",
]) check("已修正文案存在：" + fixed.slice(0, 18) + "…", all.includes(fixed));

// LoadError 須去除訊息尾端句號，避免「失敗。。這不是…」。
const ph = readFileSync(join(root, "components/page-header.tsx"), "utf8");
check("LoadError 去除訊息尾端句號", ph.includes('message.replace(/[。．.]+$/, "")'));
const strip = (m) => m.replace(/[。．.]+$/, "");
check("句號去除邏輯正確", strip("讀取題庫失敗。") === "讀取題庫失敗" && strip("請求失敗") === "請求失敗");

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
