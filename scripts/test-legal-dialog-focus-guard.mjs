// 法律彈窗已移除守衛（2026-12-23 使用者指示）：進站不再彈法律文件，
// 全站不應再有法律 dialog / 同意按鈕；法律文件改由頁尾連結進 /legal。
// （原檔為彈窗焦點圈閉守衛，彈窗移除後改守「不回歸」。）
// 用法：node scripts/test-legal-dialog-focus-guard.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
function tsxFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(join(root, p)).isDirectory()) return tsxFiles(p);
    return n.endsWith(".tsx") ? [p] : [];
  });
}
const all = tsxFiles("src").map((f) => [f, read(f)]);

check("無「我已閱讀並同意」同意按鈕",
  all.every(([, s]) => !s.includes("我已閱讀並同意")));
check("無 legal-notice-title 彈窗標題",
  all.every(([, s]) => !s.includes("legal-notice-title")));
check("App 未掛 LegalNotice 彈窗",
  !read("src/App.tsx").includes("<LegalNotice />"));
check("LegalNotice.tsx 只剩文件內文元件",
  read("src/components/LegalNotice.tsx").includes("LegalDocumentBody")
  && !read("src/components/LegalNotice.tsx").includes("useState"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
