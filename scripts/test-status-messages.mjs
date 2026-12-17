// 狀態訊息測試（2026-12-16 持續優化，WCAG 4.1.3 狀態訊息）。
// 用法：node scripts/test-status-messages.mjs
// 盤點結論：多數載入/錯誤/通知已用 role=status/alert 或 sonner toast（自帶 aria-live）；
// 本輪補上證書卡、判題說明/結果、作業通知、課程送出錯誤、簽核檔案選擇、
// CMS 全頁錯誤與白板儲存狀態等未公告的動態訊息。進度條旁皆有文字數值，未另加 progressbar。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== 本輪修正接線 ==");
const cert = read("src/components/certificate-card.tsx");
check("證書卡錯誤 role=alert（三處，含分享控制）", (cert.match(/\{error && <p role="alert"/g) || []).length === 3);
check("證書卡通知 role=status（三處，含分享控制）", (cert.match(/\{notice && <p role="status"/g) || []).length === 3);
const judge = read("src/components/judge-help.tsx");
check("判題說明錯誤 role=alert", judge.includes('{error && <p role="alert"'));
check("判題結果摘要 role=status（只播報判定與通過數，不整面板）",
  judge.includes('<p className="font-bold" role="status">'));
// 2026-12-17：作業/教學後台/校內伺服器遷移的失敗與驗證訊息原本共用成功 notice
// （role=status＋灰字），螢幕閱讀器與視覺都分不出失敗；改為 error 旗標分流 alert＋紅字。
for (const [label, file, varName, failCount] of [
  ["作業頁", "src/pages/learn/LearnAssignments.tsx", "notice", 6],
  ["教學後台", "src/pages/admin/TeachingAdmin.tsx", "notice", 9],
  ["校內伺服器遷移", "src/pages/admin/AdminExtras.tsx", "message", 1],
]) {
  const src = read(file);
  check(`${label}訊息依 error 分流 alert/status`,
    src.includes(`role={${varName}.error ? "alert" : "status"}`) && src.includes(`{${varName}.text}`));
  check(`${label}失敗/驗證訊息標 error:true（${failCount} 處）`,
    (src.match(/error: true/g) || []).length === failCount,
    `實際 ${(src.match(/error: true/g) || []).length}`);
  check(`${label}無失敗訊息走純字串 notice`,
    !/set(Notice|Message)\("[^"]*失敗/.test(src));
}
check("課程送出錯誤 role=alert", read("src/pages/learn/LessonPage.tsx").includes('{submitError && <p role="alert"'));
check("簽核已選檔案 role=status", read("src/pages/learn/SignoffForm.tsx").includes('{file && <p role="status"'));
check("CMS 全頁錯誤 role=alert", read("src/pages/admin/SiteContentAdmin.tsx").includes('if (error) return <p role="alert"'));
const wb = read("src/pages/Whiteboards.tsx");
check("白板儲存狀態有常駐 sr-only live region 鏡像",
  wb.includes('<span role="status" className="sr-only">')
  && wb.includes('"白板儲存中"') && wb.includes('"白板已儲存"') && wb.includes('"白板儲存失敗，可按重試"'));

console.log("\n== 既有公告機制未被移除 ==");
check("App 掛載 sonner Toaster（toast 自帶 aria-live）", read("src/App.tsx").includes("Toaster"));
check("路由切換 aria-live 播報仍在", read("src/components/RouteEffects.tsx").includes('aria-live="polite"'));
check("離線橫幅 role=alert 仍在", read("src/components/OfflineBanner.tsx").includes('role="alert"'));
check("上傳進度 aria-live 仍在", read("src/components/upload-progress.tsx").includes('aria-live="polite"'));

console.log("\n== 全站動態掃描：條件訊息段落不得缺 role ==");
const root = new URL("../src", import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".tsx")) files.push(p);
  }
})(root);
const msgRe = /\{(error|notice|submitError|loadError|saveError|recordNotice|recordError|roleError|detailError|validationError|geometryError|uploadError)\s*&&\s*<p(?![^>]*\brole=)/;
const offenders = files.filter((f) => msgRe.test(readFileSync(f, "utf8")));
check("無未公告的條件錯誤/通知段落", offenders.length === 0, offenders.join(", "));
check("掃描涵蓋全站 tsx", files.length > 50, `${files.length} 檔`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
