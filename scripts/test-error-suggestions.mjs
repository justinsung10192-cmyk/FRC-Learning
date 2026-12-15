// 錯誤建議文案測試（2026-12-16，WCAG 3.3.3 錯誤建議）。
// 用法：node scripts/test-error-suggestions.mjs
// 盤點結論：
// - 已正確：輸入驗證多已給修正方式（密碼/金鑰長度、儲存庫格式、
//   入學年份範圍、STL/白板大小上限、簽核 https、照片格式/8MB）；
//   載入錯誤經 LoadError 顯示「檢查網路後重試」＋重試按鈕；
//   ErrorBoundary 有重新載入按鈕；api 連線/逾時已給檢查網路建議。
// - 真缺口（本輪修）：21 處 toast 備援文案只有「X失敗」無下一步，
//   及推播權限/金鑰/訂閱、授權代碼、照片處理、證書讀取、
//   API HTTP 失敗等備援文案未給修正/重試建議。
import { readFileSync, readdirSync, statSync } from "node:fs";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
function walk(dir) {
  return readdirSync(new URL("../" + dir, import.meta.url)).flatMap((f) => {
    const rel = dir + "/" + f;
    return statSync(new URL("../" + rel, import.meta.url)).isDirectory()
      ? walk(rel) : /\.tsx?$/.test(f) ? [rel] : [];
  });
}
const SUGGEST = /請|再試|手動|重新|檢查|確認|聯絡|至少|必須|格式|上限|先.*才/;
// toast.error 行內的失敗/錯誤字串都必須帶建議（新增裸文案會失敗）。
const bare = [];
for (const f of walk("src")) {
  if (f.includes("/data/")) continue;
  for (const line of read(f).split("\n")) {
    if (!line.includes("toast.error")) continue;
    for (const m of line.matchAll(/"([^"\n]+)"/g)) {
      const s = m[1];
      if ((s.includes("失敗") || s.includes("錯誤")) && !SUGGEST.test(s)) bare.push(f + ": " + s);
    }
  }
}
check("toast.error 無裸失敗文案（皆帶下一步建議）", bare.length === 0, bare.join("; "));

const push = read("src/hooks/use-push-notifications.ts");
check("推播權限被拒給瀏覽器設定建議", push.includes("請在瀏覽器網站設定允許通知後再試"));
check("推播金鑰未設定給聯絡管理者建議", push.includes("伺服器尚未設定推播金鑰，請聯絡管理者設定後再試"));
check("推播訂閱/開關失敗給重試建議",
  push.includes("無法取得訂閱資訊，請稍後再試") &&
  push.includes("開啟通知失敗，請稍後再試") &&
  push.includes("關閉通知失敗，請稍後再試"));
check("授權代碼錯誤給確認建議",
  read("src/components/layout/AppHeader.tsx").includes("授權代碼錯誤，請確認代碼是否正確後再試"));
check("照片處理失敗給換照片建議（元件＋lib 一致）",
  read("src/components/PublicProfileEditor.tsx").includes("照片處理失敗，請換一張照片再試") &&
  read("src/lib/public-profile-api.ts").includes("照片處理失敗，請換一張照片再試"));
check("證書讀取失敗給重新整理建議（2 處）",
  (read("src/components/certificate-card.tsx").match(/讀取證書狀態失敗，請重新整理頁面再試。/g) || []).length === 2);
check("API HTTP 失敗給重試建議（2 處）",
  (read("src/lib/api.ts").match(/請求失敗（HTTP \$\{res\.status\}），請稍後再試/g) || []).length === 2);
// 前提：載入錯誤的建議由 LoadError 統一提供（若被移除需重新盤點）。
check("前提：LoadError 含檢查網路後重試",
  read("src/components/page-header.tsx").includes("請檢查網路後重試"));
// 前提：代表性輸入驗證原本已給修正方式（未被本輪改動）。
check("前提：驗證文案已具體（密碼長度/儲存庫格式/年份範圍）",
  read("src/pages/Account.tsx").includes("密碼至少需要 8 個字") &&
  read("src/pages/Assignments.tsx").includes("格式錯誤，請使用「擁有者/儲存庫」格式") &&
  read("src/components/PublicProfileEditor.tsx").includes("入學年份請填 2015–2035 的整數年份，或留空。"));

console.log(`\n${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
