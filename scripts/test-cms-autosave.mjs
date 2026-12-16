// 官網編輯器本機自動暫存防護測試（2026-12-17 持續優化）。
// 用法：node scripts/test-cms-autosave.mjs
// 缺口：載入後 dirty=false，暫存 effect 立刻刪掉救回提示待決的暫存，
// 使用者還沒決定就再重新整理/當機，未儲存修改無聲遺失；跨分頁換帳號
// 後也會誤刪/誤寫新帳號暫存（課程編輯器 03:18 已修，官網編輯器未修）。
// 已修：比照課程編輯器三道防護＋提示顯示暫存時間。
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const cms = read("src/pages/admin/SiteContentAdmin.tsx");

check("暫存鍵綁帳號（換幹部不串）",
  cms.includes("`frc.cmsAutosave.${profile?.id || \"anon\"}`"));
check("救回提示待決時不刪暫存（重新整理仍可救）",
  cms.includes("if (!savedSnap || autosaveRestore"));
check("跨分頁換帳號後不寫入/刪除新帳號暫存",
  cms.includes("loadedProfileRef.current !== profile?.id") &&
  cms.includes("loadedProfileRef.current = profileIdRef.current;"));
check("每次載入都偵測暫存（換帳號後提示新帳號自己的暫存）",
  !cms.includes("firstLoadRef") &&
  cms.includes("`frc.cmsAutosave.${profileIdRef.current || \"anon\"}`"));
check("暫存正規化後與目前草稿相同時不提示（避免假提示）",
  cms.includes("JSON.stringify(normalize(auto.content)) !== JSON.stringify(loaded)"));
check("暫存損壞/結構不符時不提示、不擋編輯",
  cms.includes("typeof auto.content === \"object\"") &&
  cms.includes("catch { setAutosaveRestore(null);"));
check("救回提示顯示暫存時間（語意 DateTime）",
  cms.includes("<DateTime value={autosaveRestore.at} withTime />"));
check("救回還原暫存內容並關閉提示",
  cms.includes("setContent(autosaveRestore.content); setAutosaveRestore(null);"));
check("存草稿/發布取代舊暫存（一併清除提示與暫存）",
  (cms.match(/setAutosaveRestore\(null\);\n    try \{ localStorage\.removeItem\(autosaveKey\); \}/g) || []).length >= 2);
check("取消編輯一併清除救回提示（不留記憶體中的舊暫存）",
  cms.includes("setPendingTr(null); setShowChanges(false); setAutosaveRestore(null);"));
check("dirty 時寫入暫存、乾淨時清除",
  cms.includes("if (dirty) localStorage.setItem(autosaveKey,") &&
  cms.includes("else localStorage.removeItem(autosaveKey);"));
check("beforeunload 提醒保留（與暫存並存）",
  cms.includes("useUnsavedWarning(dirty);"));

console.log(`\n${passed}/${passed + failed} 通過`);
if (failed > 0) process.exit(1);
