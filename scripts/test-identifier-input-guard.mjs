// 識別欄位手機鍵盤防護守衛測試（2026-12-17 持續優化，夜間本機輪）。
// 用法：node scripts/test-identifier-input-guard.mjs
// 問題：type=text 欄位預設 autoCapitalize=sentences，iPhone 手打
// 加入金鑰/授權代碼/AI 模型名等大小寫敏感識別值，首字會被自動大寫、
// 自動校正可能改字，比對失敗（加入金鑰失敗還會計入鎖定次數）。
// 程式編輯器與 AI 金鑰欄先前已有 autoCapitalize/autoCorrect/spellCheck
// 防護，本輪補齊其餘識別欄位；姓名等一般文字欄維持原樣不誤加。
import { readFileSync } from "node:fs";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(root + p, "utf8");
const TRIO = 'autoCapitalize="off" autoCorrect="off" spellCheck={false}';
// 錨點後 400 字內須含完整防護三件組（同一欄位屬性區）。
const guarded = (src, anchor, window = 400) => {
  const i = src.indexOf(anchor);
  return i >= 0 && src.slice(i, i + window).includes(TRIO);
};

const acct = read("src/pages/Account.tsx");
check("學號欄關閉自動大寫/校正/拼字", guarded(acct, 'id="account-student-id"'));
check("加入金鑰欄關閉自動大寫/校正/拼字", guarded(acct, 'id="account-team-key"'));
check("姓名欄不誤加（一般文字維持原樣）",
  !guarded(acct, 'id="account-name"'));

const admin = read("src/pages/AdminAccounts.tsx");
check("自訂加入金鑰欄已防護", guarded(admin, 'name="custom-team-key"'));
check("推播站內路徑欄已防護（防 /learn 被大寫）", guarded(admin, 'id="push-url"'));

const header = read("src/components/layout/AppHeader.tsx");
check("授權代碼欄已防護", guarded(header, 'id="admin-code"'));

const asg = read("src/pages/Assignments.tsx");
check("GitHub 儲存庫欄已防護", guarded(asg, 'id="repo"'));

const ai = read("src/pages/AiDebug.tsx");
check("AI 模型名稱欄已防護", guarded(ai, 'name="ai-model"'));
check("AI 金鑰欄原防護保留", guarded(ai, 'name="ai-api-key"', 1200));

const cms = read("src/pages/admin/SiteContentAdmin.tsx");
check("CMS AI 模型欄已防護", guarded(cms, 'aria-label="模型（可選預設或自行填寫）"'));

const course = read("src/pages/admin/CourseContentAdmin.tsx");
check("課程文件 JSON 欄已防護", guarded(course, "rows={16}"));
check("官方來源網址欄已防護", guarded(course, "官方來源網址"));

const editor = read("src/components/code-editor.tsx");
check("程式編輯器原防護保留",
  editor.includes('spellCheck={false}') && editor.includes('autoCapitalize="off"') && editor.includes('autoCorrect="off"'));

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
