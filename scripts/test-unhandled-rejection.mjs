// 未處理 promise rejection／剪貼簿失敗提示測試（2026-12-16 持續優化）。
// 用法：node scripts/test-unhandled-rejection.mjs
// 盤點結論：全站 .then 鏈多數有 .catch，或被呼叫函式內部已 catch
// （fetchPublicMembers、ProfileContext.refresh）；原真缺口（AdminAccounts
// 複製加入金鑰無 catch、推播背景 refresh 無 catch）已修。2026-12-17 判讀：
// 剪貼簿已抽共用 src/lib/clipboard.ts copyText（Clipboard API 失敗退回
// execCommand、回傳 boolean 不拋錯），呼叫端 AdminAccounts/Assignments
// 皆依回傳值顯示成功/「複製失敗」提示。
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

// 剪貼簿：writeText 僅存在共用 helper 一處；helper 必須 catch 並回傳
// boolean（不無聲失敗、不拋 rejection），每個呼叫端必須依回傳值提示。
const clipFiles = all.filter(([, s]) => s.includes("navigator.clipboard.writeText"));
check("剪貼簿 writeText 僅共用 helper 一處",
  clipFiles.length === 1 && clipFiles[0][0] === "src/lib/clipboard.ts",
  clipFiles.map(([f]) => f).join(", "));
const helper = read("src/lib/clipboard.ts");
check("clipboard helper 失敗退回 execCommand 並回傳 boolean",
  helper.includes("Promise<boolean>") && helper.includes('doc.execCommand("copy")')
  && helper.includes("return false"));
check("clipboard helper 無裸 writeText().then",
  !/clipboard\.writeText\([^)]*\)\.then\(/.test(helper));
const copyCallers = all.filter(([f, s]) => f !== "src/lib/clipboard.ts" && s.includes("copyText("));
check("copyText 呼叫端恰為已盤點三處",
  copyCallers.map(([f]) => f).sort().join() === "src/components/certificate-card.tsx,src/pages/AdminAccounts.tsx,src/pages/Assignments.tsx",
  copyCallers.map(([f]) => f).join(", "));
for (const [f, s] of copyCallers) {
  check(`${f} 複製失敗有提示`, s.includes("複製失敗") && s.includes("await copyText("));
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
