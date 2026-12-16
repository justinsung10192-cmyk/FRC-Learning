// 全域鍵盤快捷鍵編輯防護測試（2026-12-16 持續優化）。
// 用法：node scripts/test-global-shortcut-guard.mjs
// 問題：側欄 Ctrl/Cmd+B 全域快捷鍵未排除輸入框，在程式編輯器/
// 文字欄位編輯時誤觸側欄開合造成版面跳動（macOS Ctrl+B 為游標
// 後移）；白板 Ctrl/Cmd+Z/Y 已有排除，兩處不一致。修法：比照白板
// 加 INPUT/TEXTAREA/SELECT/contentEditable 排除，另擋長按連發與
// 輸入法組字。
// 守衛：凡掛 window/document keydown 且處理 ctrlKey/metaKey 組合鍵
// 的檔案，必須含 isContentEditable 編輯目標防護；只處理 Escape/
// Tab 的檔案（關選單、焦點陷阱）本就應在輸入框內生效，不在此列。
// robot-game.tsx 由遊戲工作另行維護，不在此守衛範圍。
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
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

let guarded = 0;
for (const file of walk(join(root, "src"))) {
  if (file.endsWith("robot-game.tsx")) continue;
  const src = readFileSync(file, "utf8");
  if (!/addEventListener\("keydown"/.test(src)) continue;
  if (!/ctrlKey|metaKey/.test(src)) continue;
  guarded += 1;
  const rel = file.slice(root.length);
  check(`${rel} 組合鍵快捷鍵有編輯目標防護`, /isContentEditable/.test(src));
  check(
    `${rel} 防護涵蓋 INPUT/TEXTAREA`,
    /"INPUT"/.test(src) && /"TEXTAREA"/.test(src),
  );
}
check("至少找到一處組合鍵全域快捷鍵（守衛未失效）", guarded > 0, `共 ${guarded} 檔`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
