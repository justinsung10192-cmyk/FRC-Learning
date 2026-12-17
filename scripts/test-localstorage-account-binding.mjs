// 本機儲存綁帳號測試（2026-12-16 持續優化）。
// 用法：node scripts/test-localstorage-account-binding.mjs
// 盤點結論：程式草稿（code-draft.ts）已綁 profileId，但 AI 除錯金鑰
// （frc.ai）與 CMS 自動暫存（frc.cmsAutosave）未綁帳號：共用電腦上
// 前一人登出、下一人登入後，可直接使用前一人的 AI Key（消耗其額度）
// 或救回前一人未儲存的官網修改。修法：兩者 key 都帶 profileId；
// 舊版未綁帳號的資料無法確認屬於目前登入者，不沿用、直接清除
// （AI 設定會在畫面提示重新貼上金鑰）。
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

const ai = read("src/pages/AiDebug.tsx");
check("AI 金鑰 key 綁 profileId", ai.includes("`frc.ai.${profileId || \"anon\"}`"));
check("AI 頁讀目前登入帳號", ai.includes("useProfile()") && ai.includes("profile?.id"));
check("AI 讀取走綁帳號 key", ai.includes("localStorage.getItem(aiStorageKey(profileId))"));
check("AI 儲存走綁帳號 key", ai.includes("localStorage.setItem(aiStorageKey(profileId)"));
check("AI 清除走綁帳號 key", ai.includes("localStorage.removeItem(aiStorageKey(profileId))"));
check("AI 送出讀綁帳號設定", ai.includes("loadAiConfig(profileId)"));
check("AI 無未綁帳號的 loadAiConfig() 呼叫", !ai.includes("loadAiConfig()"));
check("AI 舊版 frc.ai 不沿用、清除並提示",
  ai.includes("localStorage.removeItem(LS_AI_LEGACY)") && ai.includes("未綁帳號的 AI 設定，已清除"));
check("AI 換帳號重新載入設定（effect 依 profileId）", ai.includes("}, [profileId]);"));

const cms = read("src/pages/admin/SiteContentAdmin.tsx");
check("CMS autosave key 綁 profileId", cms.includes("`frc.cmsAutosave.${profile?.id || \"anon\"}`"));
// 2026-12-17 判讀：讀取改用 profileIdRef 組綁帳號 key（load 非同步期間
// 帳號可能已切換，讀當下登入者自己的暫存）；清除點由 3 處增為 5 處
// （存草稿/發布/取消編輯/自動暫存 effect 不 dirty 時/不用了），全走 autosaveKey。
check("CMS 讀取走綁帳號 key（profileIdRef 組 key）",
  cms.includes("localStorage.getItem(")
  && cms.includes("`frc.cmsAutosave.${profileIdRef.current || \"anon\"}`")
  && !cms.includes('localStorage.getItem("frc.cmsAutosave")'));
check("CMS 寫入走綁帳號 key", cms.includes("localStorage.setItem(autosaveKey,"));
check("CMS 清除全走綁帳號 key（存草稿/發布/取消編輯/effect/不用了共 5 處）",
  (cms.match(/localStorage\.removeItem\(autosaveKey\)/g) || []).length === 5
  && (cms.match(/localStorage\.removeItem\(/g) || []).length === 6);
check("CMS 舊版未綁帳號暫存只清除不沿用",
  (cms.match(/"frc\.cmsAutosave"/g) || []).length === 1
  && cms.includes('localStorage.removeItem("frc.cmsAutosave")'));

const draft = read("src/lib/code-draft.ts");
check("程式草稿原本已綁 profileId（先例）", draft.includes('(profileId || "anon")'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
