// JSON 使用者輸入錯誤訊息測試（2026-12-16 優化排程）。
// 用法：node scripts/test-json-input-errors.mjs
// 背景：官網內容備份匯入與引擎設定 JSON 格式錯誤時，原本把英文
// SyntaxError 原文 toast 給幹部；改走 src/lib/json-input.ts 給中文
// 可行動訊息，原始錯誤保留 console.error。
import { readFileSync } from "node:fs";
import { join } from "node:path";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const { parseJsonInput } = await import(join(root, "src/lib/json-input.ts"));

// 合法 JSON 照常回傳
check("合法 JSON 正常解析", parseJsonInput('{"a":1}', "測試", "提示").a === 1);
check("合法陣列正常解析", parseJsonInput("[1,2]", "測試", "提示").length === 2);

// 格式錯誤：中文訊息、含欄位名與修法、不含英文 SyntaxError 原文
const origError = console.error;
let consoleLogged = null;
console.error = (...args) => { consoleLogged = args; };
let msg = "";
try { parseJsonInput('{\n  "a": 1,\n  "b": }', "引擎設定 JSON", "請檢查逗號、引號與大括號是否配對，修正後再驗證或儲存。"); }
catch (e) { msg = e.message; }
console.error = origError;
check("錯誤訊息為中文且指明欄位", msg.startsWith("引擎設定 JSON格式錯誤：不是有效的 JSON"), msg);
check("錯誤訊息含修法提示", msg.includes("請檢查逗號、引號與大括號是否配對"));
check("錯誤訊息不含英文 SyntaxError 原文",
  !/Unexpected|is not valid JSON|SyntaxError/.test(msg), msg);
check("原始錯誤保留在 console.error 供除錯",
  Array.isArray(consoleLogged) && consoleLogged[1] instanceof SyntaxError);
check("錯誤訊息含行列位置（有 position 時）",
  /第 \d+ 行第 \d+ 字/.test(msg) || !/position \d+/.test(String(consoleLogged?.[1]?.message)), msg);

// 空字串也給中文訊息
let emptyMsg = "";
console.error = () => {};
try { parseJsonInput("", "官網內容備份檔「x.json」", "請確認選的是備份檔。"); }
catch (e) { emptyMsg = e.message; }
console.error = origError;
check("空內容給中文訊息含檔名", emptyMsg.includes("官網內容備份檔「x.json」格式錯誤"), emptyMsg);

// 兩處使用者輸入都已改走 helper，且不再直接 JSON.parse 使用者輸入
const site = readFileSync(join(root, "src/pages/admin/SiteContentAdmin.tsx"), "utf8");
const course = readFileSync(join(root, "src/pages/admin/CourseContentAdmin.tsx"), "utf8");
check("備份匯入走 parseJsonInput 並帶檔名",
  site.includes("parseJsonInput<SiteContent>(await f.text()") && site.includes("官網內容備份檔「${f.name}」"));
check("備份匯入不再直接 JSON.parse 檔案內容", !site.includes("JSON.parse(await f.text())"));
check("引擎設定走 parseJsonInput", course.includes('parseJsonInput<EngineConfig>(engineText, "引擎設定 JSON"'));
check("引擎設定不再直接 JSON.parse(engineText)", !course.includes("JSON.parse(engineText)"));

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
