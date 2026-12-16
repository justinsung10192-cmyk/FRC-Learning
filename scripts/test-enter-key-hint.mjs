// 行動鍵盤 Enter 鍵語意守衛（2026-12-17 夜間優化）。
// 全站原本 enterKeyHint 0 處：手機鍵盤 Enter 鍵一律顯示預設「換行/前往」，
// 即時篩選搜尋欄按 Enter 無任何反應（鍵盤不收、結果被鍵盤擋住），
// 登入/註冊/改密碼等表單最後一欄也看不出 Enter 即送出。
// 修法：搜尋欄 enterKeyHint="search" 且 Enter 收鍵盤（即時篩選已完成、
// 並擋共用搜尋欄被包進表單時誤送出）；表單最後一欄標 go/done。
// 不用 next/previous/send：本站表單 Enter 一律送出、無 Enter 傳送的
// 輸入框，標 next/send 會誤導使用者以為只跳下一欄/傳訊息。
// 用法：node scripts/test-enter-key-hint.mjs
import { readFileSync, readdirSync } from "node:fs";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

function tsxFiles(dir) {
  return readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tsxFiles(dir + e.name + "/")
      : e.name.endsWith(".tsx") ? [dir + e.name] : []);
}
const files = tsxFiles("src/");
const sources = new Map(files.map((f) => [f, read(f)]));

// 每個 type="search" 欄位：同欄位附近須有 enterKeyHint="search" 與
// Enter 收鍵盤處理（preventDefault + blur），且 Escape 清除一致存在。
let searchCount = 0;
const badSearch = [];
for (const [file, src] of sources) {
  for (const m of src.matchAll(/type="search"/g)) {
    searchCount += 1;
    const win = src.slice(Math.max(0, m.index - 400), m.index + 700);
    const ok = win.includes('enterKeyHint="search"')
      && win.includes('e.key === "Enter"')
      && win.includes("e.preventDefault()")
      && win.includes("e.currentTarget.blur()")
      && win.includes('e.key === "Escape"');
    if (!ok) badSearch.push(file);
  }
}
check("即時篩選搜尋欄盤點 5 處（共用 PageSearch/LearnIndex/TrackIndex/CMS×2）",
  searchCount === 5, `實際 ${searchCount}`);
check("每個搜尋欄皆 enterKeyHint=search＋Enter 收鍵盤＋Escape 清除",
  badSearch.length === 0, badSearch.join(", "));

const account = read("src/pages/Account.tsx");
check("登入密碼欄 enterKeyHint=go（登入模式最後一欄、Enter 送出；註冊不標）",
  account.includes('enterKeyHint={mode === "login" ? "go" : undefined}'));
check("註冊加入金鑰欄 enterKeyHint=go（註冊最後一欄）",
  /id="account-team-key"[\s\S]{0,600}enterKeyHint="go"/.test(account));
check("變更密碼最後一欄 enterKeyHint=done",
  account.includes('id="account-new-password2" type="password" required enterKeyHint="done"'));

const adminAccounts = read("src/pages/AdminAccounts.tsx");
check("管理員授權代碼單欄表單 enterKeyHint=done",
  /aria-label="新的管理員授權代碼"[\s\S]{0,300}enterKeyHint="done"/.test(adminAccounts));
check("重設密碼單欄表單 enterKeyHint=done",
  adminAccounts.includes('autoComplete="new-password" enterKeyHint="done" value={resetPassword}'));

const misuse = [...sources].filter(([, s]) =>
  /enterKeyHint="(next|previous|send)"/.test(s)).map(([f]) => f);
check("無 enterKeyHint next/previous/send 誤用（Enter 行為與標籤須一致）",
  misuse.length === 0, misuse.join(", "));

const hintCount = [...sources.values()]
  .reduce((n, s) => n + (s.match(/enterKeyHint=/g) || []).length, 0);
check("enterKeyHint 總數盤點 10 處（搜尋 5＋帳號 3＋管理員 2）",
  hintCount === 10, `實際 ${hintCount}`);

console.log(`\ntest-enter-key-hint: ${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
