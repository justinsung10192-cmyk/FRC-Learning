// 直連 fetch 逾時一致性測試（2026-12-16）：
// features-api 公開 season-calendar、github.ts 四處、drive-upload 取消
// session 兩處原本無逾時，補上與 lib/api.ts 一致的逾時＋中文訊息；
// AiDebug 已有 60 秒 AbortController（不動）。呼叫端語意不變：
// 公開日曆失敗仍回空陣列、GitHub HTTP 錯誤文案不變、Drive 取消仍 best-effort。
// 用法：node scripts/test-fetch-timeout.mjs
import { readFileSync } from "node:fs";
import {
  BEST_EFFORT_TIMEOUT_MS,
  GITHUB_TIMEOUT_MS,
  PUBLIC_READ_TIMEOUT_MS,
  fetchWithTimeout,
} from "../src/lib/fetch-timeout.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== 逾時常數分級 ==");
check("公開唯讀 15 秒", PUBLIC_READ_TIMEOUT_MS === 15_000);
check("GitHub 30 秒", GITHUB_TIMEOUT_MS === 30_000);
check("best-effort 10 秒", BEST_EFFORT_TIMEOUT_MS === 10_000);

console.log("\n== fetchWithTimeout 行為 ==");
{
  let seenSignal = null;
  const res = await fetchWithTimeout("https://example.test/x", { method: "POST" }, 5_000, {},
    async (url, init) => { seenSignal = init.signal; return new Response("ok", { status: 200 }); });
  check("成功原樣回 Response、帶 signal 與 method",
    res.status === 200 && seenSignal instanceof AbortSignal && !seenSignal.aborted);
}
{
  // 真逾時：mock fetch 永不回應、只等 signal 中止（Node 以 TimeoutError 拒絕）
  const started = Date.now();
  let msg = "";
  const keepAlive = setInterval(() => {}, 10); // Node 的 AbortSignal.timeout 不保活 event loop
  try {
    await fetchWithTimeout("https://example.test/slow", {}, 30, {},
      (url, init) => new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason));
      }));
  } catch (err) { msg = err.message; } finally { clearInterval(keepAlive); }
  check("逾時拋中文逾時訊息且真的等到逾時",
    msg === "連線逾時，請檢查網路後再試一次。" && Date.now() - started >= 25,
    `${Date.now() - started}ms`);
}
{
  let msg = "";
  try {
    await fetchWithTimeout("https://example.test/down", {}, 5_000,
      { offline: "無法連線到 GitHub，請檢查網路後再試一次。" },
      async () => { throw new TypeError("Failed to fetch"); });
  } catch (err) { msg = err.message; }
  check("離線拋客製中文訊息（不露英文 TypeError）",
    msg === "無法連線到 GitHub，請檢查網路後再試一次。");
}
{
  let msg = "";
  try {
    await fetchWithTimeout("https://example.test/down", {}, 5_000, {},
      async () => { throw new TypeError("Failed to fetch"); });
  } catch (err) { msg = err.message; }
  check("預設離線訊息與 api.ts 一致", msg === "無法連線到伺服器，請檢查網路後再試一次。");
}
{
  // 呼叫端主動取消：AbortError 原樣拋出，不誤標逾時/離線
  const controller = new AbortController();
  controller.abort();
  let name = "";
  try {
    await fetchWithTimeout("https://example.test/x", { signal: controller.signal }, 60_000, {},
      (url, init) => Promise.reject(init.signal.reason));
  } catch (err) { name = err.name; }
  check("呼叫端取消原樣拋 AbortError", name === "AbortError");
}
{
  // HTTP 錯誤狀態不由 helper 處理，原樣回給呼叫端既有判斷
  const res = await fetchWithTimeout("https://example.test/404", {}, 5_000, {},
    async () => new Response("no", { status: 404 }));
  check("HTTP 404 原樣回傳（呼叫端文案不變）", res.status === 404 && !res.ok);
}

console.log("\n== 靜態接線（全站直連 fetch 盤點） ==");
const features = read("src/lib/features-api.ts");
check("season-calendar 走 fetchWithTimeout＋公開唯讀逾時",
  features.includes("fetchWithTimeout(") && features.includes("PUBLIC_READ_TIMEOUT_MS"));
check("season-calendar 失敗仍回空陣列（語意不變）",
  /catch \{\s*return \[\];/.test(features));
const github = read("src/lib/github.ts");
check("github 四處全走 githubFetch（30 秒＋中文訊息）",
  (github.match(/await githubFetch\(/g) || []).length === 4 &&
  github.includes("GITHUB_TIMEOUT_MS") &&
  github.includes("連線 GitHub 逾時") && github.includes("無法連線到 GitHub"));
check("github HTTP 錯誤文案保留",
  github.includes("取得分支失敗（HTTP") && github.includes("取得檔案列表失敗（HTTP") &&
  (github.match(/讀取檔案失敗（HTTP/g) || []).length === 2);
const drive = read("src/lib/drive-upload.ts");
check("drive 取消 session 兩處帶 best-effort 逾時且仍吞錯",
  (drive.match(/fetchWithTimeout\(sessionUrl, \{ method: "DELETE" \}, BEST_EFFORT_TIMEOUT_MS\)\.catch\(\(\) => undefined\)/g) || []).length === 2);
const api = read("src/lib/api.ts");
check("api.ts 既有 60 秒逾時與中文訊息未動",
  api.includes("AbortSignal.timeout(60_000)") &&
  api.includes("連線逾時，請檢查網路後再試一次。") &&
  api.includes("無法連線到伺服器，請檢查網路後再試一次。"));
const ai = read("src/pages/AiDebug.tsx");
check("AiDebug 既有 60 秒 AbortController 逾時（本輪不動）",
  ai.includes("AbortController") && ai.includes("60_000"));

console.log(`\ntest-fetch-timeout: ${passed}/${passed + failed} 通過`);
if (failed > 0) process.exit(1);
