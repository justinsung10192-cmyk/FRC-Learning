// Worker API 錯誤文案測試（2026-12-16，WCAG 3.3.3 伺服器端對應）。
// 用法：node scripts/test-worker-error-copy.mjs
// 盤點結論：
// - 已正確：335 處 errorResponse 多為中文且帶下一步（請稍後再試/聯絡
//   管理者/格式與上限說明）；未預期錯誤回通用訊息不洩漏堆疊；
//   aiHttpError 只回供應商+HTTP 狀態與建議，不回上游回應內文。
// - 真缺口（本輪修）：13 處文案洩漏內部細節或無下一步——D1 綁定、
//   migration 未套用、防 SSRF、action=regenerate/teamKey 參數名、
//   passed/metrics/from-to 欄位名、admin/student 角色值、API 路徑、
//   指導老師 id，及 3 處裸「格式不正確。」未指明欄位。
import { readFileSync } from "node:fs";
import worker from "../worker/src/index.js";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const src = readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
const literals = [...src.matchAll(/errorResponse\("([^"\n]+)"/g)].map((m) => m[1]);
check("errorResponse 字面文案盤點數量合理", literals.length >= 300, String(literals.length));

const JARGON = /D1|migration|SSRF|action=|teamKey|\bpassed\b|\bmetrics\b|from\/to|admin 或 student|API 路徑|指導老師 id/;
const leaked = literals.filter((s) => JARGON.test(s));
check("錯誤文案不洩漏內部術語/參數名", leaked.length === 0, leaked.join("; "));
check("無裸「格式不正確。」（須指明欄位）", !literals.includes("格式不正確。"));
check("所有錯誤文案以句號結尾", literals.every((s) => s.endsWith("。")),
  literals.filter((s) => !s.endsWith("。")).join("; "));

for (const fixed of [
  "伺服器尚未完成設定，請稍後再試；若持續發生請聯絡管理者。",
  "這個資料集目前不存在，請重新整理後再試；若持續發生請聯絡管理者。",
  "請選擇重新產生金鑰，或輸入自訂金鑰。",
  "完成狀態格式不正確，請重新整理後再試。",
  "驗收數據格式不正確，請重新整理後再試。",
  "Email 或授權碼格式不正確，請檢查後再試。",
  "AI 設定格式不正確，請重新整理後再試。",
  "指導老師資料格式不正確，請檢查後再試。",
]) check("已修正文案存在：" + fixed.slice(0, 18) + "…", literals.includes(fixed));

// aiHttpError 不得把上游回應內文插進回傳字串。
const aiFn = src.slice(src.indexOf("function aiHttpError"), src.indexOf("function aiHttpError") + 1200);
check("aiHttpError 不回傳上游內文", !aiFn.includes("${t}") && !aiFn.includes("${bodyText}"));

// 執行期：未綁定 DB 時回通用 500，不洩漏 D1/綁定細節。
const res = await worker.fetch(new Request("https://example.test/api/public/site-content"), {});
const body = await res.json();
check("無 DB 綁定回 500 通用文案", res.status === 500 &&
  body.error === "伺服器尚未完成設定，請稍後再試；若持續發生請聯絡管理者。",
  res.status + " " + body.error);

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
