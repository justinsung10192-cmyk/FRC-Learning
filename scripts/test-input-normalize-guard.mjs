// 識別欄位全形輸入正規化守衛測試（2026-12-17 持續優化）。
// 用法：node scripts/test-input-normalize-guard.mjs
// 問題：中文輸入法打出全形 Email（ｎａｍｅ＠example.com）被瀏覽器
// 原生驗證擋下、全形加入金鑰與後端雜湊比對不一致、學號存成全形
// 數字、頭像網址全形冒號斜線無法載入。
// 修法：src/lib/input-normalize.ts normalizeFullWidthAscii 只轉全形
// ASCII＋全形空白；Account 的 Email/加入金鑰/學號/頭像網址與
// AdminAccounts 自訂金鑰輸入當下轉換，ProfileContext 送出端再守一層。
// 密碼與姓名絕不改寫（可能是刻意的全形字元）。
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), "utf8");

// --- 原始碼守衛 ---
const lib = read("src/lib/input-normalize.ts");
check("input-normalize 只轉全形 ASCII 範圍", lib.includes("\\uFF01-\\uFF5E") && lib.includes("\\u3000"));

const account = read("src/pages/Account.tsx");
for (const setter of ["setEmail", "setTeamKey", "setStudentId", "setAvatarUrl"]) {
  check(`Account ${setter} 輸入正規化`,
    account.includes(`${setter}(normalizeFullWidthAscii(e.target.value))`));
}
check("Account 密碼不改寫", account.includes("onChange={(e) => setPassword(e.target.value)}"));
check("Account 姓名不改寫", account.includes("onChange={(e) => setName(e.target.value)}"));

const admin = read("src/pages/AdminAccounts.tsx");
check("AdminAccounts 自訂金鑰輸入正規化",
  admin.includes("setCustomKey(normalizeFullWidthAscii(e.target.value))"));

const ctx = read("src/context/ProfileContext.tsx");
check("ProfileContext email 送出正規化 x6",
  (ctx.match(/email: normalizeFullWidthAscii\(email\)\.trim\(\)/g) || []).length === 6);
check("ProfileContext teamKey/code 送出正規化",
  ctx.includes("normalizeFullWidthAscii(teamKey)") &&
  (ctx.match(/code: normalizeFullWidthAscii\(code\)\.trim\(\)/g) || []).length === 2);
check("ProfileContext 密碼原樣送出", !/normalizeFullWidthAscii\(password\)/.test(ctx));

// --- 行為案例（與 input-normalize.ts 相同規則） ---
const normalizeFullWidthAscii = (text) =>
  text.replace(/[\uFF01-\uFF5E\u3000]/g, (ch) =>
    ch === "\u3000" ? " " : String.fromCharCode(ch.charCodeAt(0) - 0xfee0));

check("全形 Email 轉半形", normalizeFullWidthAscii("ｎａｍｅ＠example.com") === "name@example.com");
check("全形學號轉半形", normalizeFullWidthAscii("１１０１２３") === "110123");
check("全形網址轉半形", normalizeFullWidthAscii("ｈｔｔｐｓ：／／example.com／a.png") === "https://example.com/a.png");
check("全形空白轉半形空白", normalizeFullWidthAscii("a　b") === "a b");
check("半形輸入不變", normalizeFullWidthAscii("name@example.com") === "name@example.com");
check("中文不動", normalizeFullWidthAscii("王小明７５２６") === "王小明7526");
check("空字串不爆", normalizeFullWidthAscii("") === "");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
