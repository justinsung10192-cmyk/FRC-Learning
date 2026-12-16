// 密碼顯示切換守衛（2026-12-17 夜間稽核）。
// 舊行為缺口：登入/註冊/變更密碼/後台重設/授權代碼設定共 7 個密碼欄位
// 都沒有顯示切換（API 金鑰欄位反而有），手機打錯只能整串重打。
// 用法：node scripts/test-password-visibility.mjs
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else {
    failed += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}

const comp = readFileSync(new URL("../src/components/password-input.tsx", import.meta.url), "utf8");
const account = readFileSync(new URL("../src/pages/Account.tsx", import.meta.url), "utf8");
const admin = readFileSync(new URL("../src/pages/AdminAccounts.tsx", import.meta.url), "utf8");

// 元件行為：預設隱藏、切換只改 type、鈕不送出表單、無障礙標示齊全
check("預設隱藏（useState(false)）", comp.includes("useState(false)"));
check("type 依 visible 切換", comp.includes('type={visible ? "text" : "password"}'));
check("切換鈕 type=button 不送出", comp.includes('type="button"'));
check("aria-pressed 反映狀態", comp.includes("aria-pressed={visible}"));
check("aria-controls 指向欄位 id", comp.includes("aria-controls={inputId}"));
check("aria-label 含欄位名（顯示/隱藏X）",
  comp.includes('aria-label={`${visible ? "隱藏" : "顯示"}${toggleLabel}`}'));
check("無 id 時自動產生 id", comp.includes("useId()") && comp.includes("id ?? fallbackId"));
check("關閉自動大寫/校正/拼字檢查", comp.includes('autoCapitalize="off"')
  && comp.includes('autoCorrect="off"') && comp.includes("spellCheck={false}"));
check("其餘屬性透傳（autoComplete/aria-invalid 等）", comp.includes("{...props}"));
check("切換鈕觸控高度 min-h-11", comp.includes("min-h-11"));
check("圖示 aria-hidden（文字已表意）", (comp.match(/aria-hidden/g) || []).length >= 2);

// 接線：帳號頁 5 欄、後台 2 欄，每欄 toggleLabel 可區分
for (const [name, src, label] of [
  ["目前密碼", account, 'toggleLabel="目前密碼"'],
  ["新密碼", account, 'toggleLabel="新密碼"'],
  ["再次輸入的新密碼", account, 'toggleLabel="再次輸入的新密碼"'],
  ["登入/設定密碼依模式", account, 'toggleLabel={mode === "login" ? "密碼" : "設定密碼"}'],
  ["再次輸入的密碼", account, 'toggleLabel="再次輸入的密碼"'],
  ["後台重設新密碼", admin, 'toggleLabel="新密碼"'],
  ["管理員授權代碼", admin, 'toggleLabel="新的管理員授權代碼"'],
]) check(`接線：${name}`, src.includes(label));

check("帳號頁共 5 個 PasswordInput", (account.match(/<PasswordInput/g) || []).length === 5);
check("後台共 2 個 PasswordInput", (admin.match(/<PasswordInput/g) || []).length === 2);
check("登入/註冊切換重置顯示狀態（key=mode）", account.includes("<PasswordInput key={mode}"));
check("帳號頁無裸 type=password 殘留", !account.includes('type="password"'));
check("後台無裸 type=password 殘留", !admin.includes('type="password"'));
// autoComplete 保留給密碼管理員
check("current-password 保留", account.includes('autoComplete="current-password"'));
check("new-password 保留", (account.match(/autoComplete="new-password"/g) || []).length >= 3
  && (admin.match(/autoComplete="new-password"/g) || []).length >= 2);

console.log(`test-password-visibility: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
