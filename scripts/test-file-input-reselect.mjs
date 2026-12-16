// 檔案輸入同檔重選測試（2026-12-16 持續優化）。
// 用法：node scripts/test-file-input-reselect.mjs
// 問題：<input type="file"> 選過檔案後 value 不清空時，使用者移除照片、
// 送出後再選「同一個檔案」不會觸發 onChange，畫面看起來像按了沒反應
// （公開照片移除後加不回來、STL 修正後同檔重驗、作業/教材送出後同檔再傳）。
// 修法：每個檔案輸入的 onChange 取得 File 後立刻 e.target.value = ""。
// 文件辨識與內容備份匯入原本已有重置，本測試守全站 8 處不退步。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);
}
const files = walk(join(root, "src")).filter((p) => /\.tsx$/.test(p));
let totalInputs = 0;
for (const p of files) {
  const s = readFileSync(p, "utf8");
  const inputs = (s.match(/type="file"/g) || []).length;
  if (!inputs) continue;
  totalInputs += inputs;
  const resets = (s.match(/e\.target\.value = ""/g) || []).length;
  check(`${p.replace(root, "")}：${inputs} 個檔案輸入皆有重置`,
    resets >= inputs, `resets=${resets}`);
}
check("全站檔案輸入總數為 8（新增上傳入口時請同步加重置）", totalInputs === 8,
  `total=${totalInputs}`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
