// autoFocus 手機鍵盤防護測試（2026-12-16 持續優化）。
// 用法：node scripts/test-autofocus-guard.mjs
// 問題：AppHeader 授權代碼對話框的輸入框無條件 autoFocus，手機上
// 開對話框就跳鍵盤遮住內容；登入頁（Account.tsx）已有桌面才聚焦的
// 寫法，兩處不一致。修法：比照登入頁加 matchMedia 寬度條件。
// 守衛：src 內任何 autoFocus 都必須帶條件（不得裸寫 autoFocus 或
// autoFocus={true}），新增時漏加條件會失敗。robot-game.tsx 由遊戲
// 工作另行維護，不在此守衛範圍。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return e.name.endsWith(".tsx") ? [p] : [];
  });
}

let found = 0;
for (const file of walk(join(root, "src"))) {
  if (file.endsWith("robot-game.tsx")) continue;
  // 剝除 // 註解，避免註解文字裡的 autoFocus 被誤抓（字串內的 // 罕見，
  // 且不影響 autoFocus 屬性本身的偵測）。
  const src = readFileSync(file, "utf8").replace(/\/\/.*$/gm, "");
  for (const m of src.matchAll(/autoFocus(\s*=\s*\{[^}]*\})?/g)) {
    found += 1;
    const rel = file.slice(root.length);
    const expr = m[1] ?? "";
    check(
      `${rel} autoFocus 帶條件`,
      expr !== "" && !/=\s*\{\s*true\s*\}/.test(expr),
      expr ? expr.trim().slice(0, 80) : "裸 autoFocus",
    );
  }
}
check("至少找到一處 autoFocus（守衛未失效）", found > 0, `共 ${found} 處`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
