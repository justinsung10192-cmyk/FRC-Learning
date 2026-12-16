// 輸入目的複查測試（2026-12-16 持續優化，WCAG 1.3.5 Identify Input Purpose）。
// 收集使用者個人資料的欄位須有正確 autocomplete token，讓瀏覽器/輔助
// 科技能辨識目的並自動填入；非標準個人欄位（學號、入學年份）
// 標 off，避免瀏覽器誤填生日/電話等。2026-12-16 盤點：登入/註冊/改密碼
// （email、current/new-password）、公開資料（name、organization-title）
// 原已正確；真缺口為個人資料姓名欄缺 name、學號/頭像/入學年份未標 off。
// 用：node scripts/test-input-purpose.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
let passed = 0, failed = 0;
const check = (n, ok) => { ok ? passed++ : failed++; console.log((ok ? "  ✓ " : "  ✗ ") + n); };
const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
const acct = read("src/pages/Account.tsx");
check("個人資料姓名 autoComplete=name", acct.includes('id="account-display-name" autoComplete="name"'));
check("學號 autoComplete=off（無標準 token，防誤填）", acct.includes('id="account-student-id" autoComplete="off"'));
// 頭像網址用標準 token photo（HTML/WCAG 1.3.5：本人照片網址），與
// test-form-autocomplete 一致；原標 off 與該測試衝突，2026-12-16 統一為 photo。
check("頭像網址 autoComplete=photo + inputMode=url", acct.includes('id="account-avatar-url" name="avatar-url" autoComplete="photo" inputMode="url"'));
check("登入/註冊 email token", acct.includes('autoComplete="email"'));
check("密碼 current/new token", acct.includes('autoComplete="current-password"') && acct.includes('autoComplete="new-password"'));
const pub = read("src/components/PublicProfileEditor.tsx");
check("公開名稱 name / 職稱 organization-title", pub.includes('autoComplete="name"') && pub.includes('autoComplete="organization-title"'));
check("入學年份 autoComplete=off（非生日年份）", pub.includes('inputMode="numeric" autoComplete="off"'));
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
