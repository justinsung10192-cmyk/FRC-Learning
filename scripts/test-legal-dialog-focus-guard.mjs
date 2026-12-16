// 法律彈窗焦點圈閉守衛（2026-12-17 夜間優化）。
// LegalNotice 是 Radix 以外的自訂 aria-modal dialog（另一處 CMS 全螢幕
// 預覽）：aria-modal 承諾背景不可操作，但原本只有開啟移入焦點，Tab
// 會跑到背景頁面、背景可捲動、關閉不回復焦點。修法比照 CMS 預覽
// 慣例；刻意不做 Esc 關閉（使用者指示按同意才關）。
// 用法：node scripts/test-legal-dialog-focus-guard.mjs
import { readFileSync } from "node:fs";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const notice = read("src/components/LegalNotice.tsx");

check("彈窗容器有 ref 供圈閉範圍判定",
  notice.includes("dialogRef") && notice.includes("ref={dialogRef}"));
check("開啟時焦點移入同意鈕", notice.includes("agreeRef.current?.focus()"));
check("Tab 焦點圈閉（首尾循環、外部拉回）",
  notice.includes('e.key !== "Tab"') && notice.includes("!el.contains(active)") &&
  notice.includes("last.focus()") && notice.includes("first.focus()") &&
  notice.includes("e.shiftKey"));
check("圈閉只計可見可聚焦元素",
  notice.includes("getClientRects().length > 0") &&
  notice.includes('[tabindex]:not([tabindex="-1"])'));
check("開啟期間鎖背景捲動、關閉回復原值",
  notice.includes('document.body.style.overflow = "hidden"') &&
  notice.includes("document.body.style.overflow = prevOverflow"));
check("關閉後回復開啟前焦點（仍在文件內才回復）",
  notice.includes("previouslyFocused") &&
  notice.includes("document.contains(previouslyFocused)"));
check("keydown 監聽有移除（不殘留）",
  notice.includes('window.addEventListener("keydown", onKey)') &&
  notice.includes('window.removeEventListener("keydown", onKey)'));
check("刻意無 Esc 關閉（按同意才關，不可繞過）",
  !notice.includes('"Escape"') && notice.includes("刻意不做 Esc 關閉"));
check("aria-modal 與標題關聯保留",
  notice.includes('role="dialog" aria-modal="true" aria-labelledby="legal-notice-title"'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
