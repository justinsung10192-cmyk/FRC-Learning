// 未處理 promise rejection／剪貼簿失敗提示測試（2026-12-16 持續優化）。
// 用法：node scripts/test-unhandled-rejection.mjs
// 盤點結論：全站 .then 鏈多數有 .catch，或被呼叫函式內部已 catch
// （fetchPublicMembers、ProfileContext.refresh）；真缺口為 AdminAccounts
// 複製加入金鑰無 catch（剪貼簿被拒時無聲失敗）與 use-push-notifications
// 背景 refresh 無 catch。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
function walk(dir, out = []) {
  for (const n of readdirSync(join(root, dir))) {
    const rel = `${dir}/${n}`;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out);
    else if (/\.(ts|tsx)$/.test(rel)) out.push(rel);
  }
  return out;
}
const files = walk("src").filter((f) => !f.includes("simulations.ts") && !f.includes("sim-code"));
const all = files.map((f) => [f, read(f)]);

// 剪貼簿：每處 writeText 都必須有失敗提示（同檔含「複製失敗」），
// 且不得用無 catch 的 .then 串接。
const clipFiles = all.filter(([, s]) => s.includes("navigator.clipboard.writeText"));
check("剪貼簿複製點盤點數量合理", clipFiles.length >= 2, String(clipFiles.length));
for (const [f, s] of clipFiles) {
  check(`${f} 複製失敗有提示`, s.includes("複製失敗"));
  check(`${f} 無裸 writeText().then`, !/clipboard\.writeText\([^)]*\)\.then\(/.test(s));
}

const admin = read("src/pages/AdminAccounts.tsx");
check("複製金鑰成功提示保留", admin.includes('toast.success("已複製金鑰")'));
check("複製金鑰失敗提示含手動複製下一步",
  admin.includes('toast.error("複製失敗，請手動選取上方金鑰複製")'));

const push = read("src/hooks/use-push-notifications.ts");
const refreshBody = push.slice(push.indexOf("const refresh"), push.indexOf("const subscribe"));
check("推播背景 refresh 有 try/catch", refreshBody.includes("try {") && refreshBody.includes("catch {"));
check("推播 refresh 失敗當未訂閱", refreshBody.includes("setSubscribed(false);"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
