// 未儲存離開提醒一致性測試（2026-12-17 持續優化）。
// 用法：node scripts/test-unsaved-warning.mjs
// 缺口：官網編輯器有 beforeunload＋本機自動暫存，課程內容管理只有
// 取消/切版確認、無 beforeunload 也無暫存，關分頁/重整無聲遺失
// 未儲存的課程/引擎修改。已修：抽共用 useUnsavedWarning hook，
// 兩個編輯器都接上；課程進度列（save-progress）原本已有保護不動。
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

const hook = read("src/lib/use-unsaved-warning.ts");
const course = read("src/pages/admin/CourseContentAdmin.tsx");
const site = read("src/pages/admin/SiteContentAdmin.tsx");
const bar = read("src/components/save-progress.tsx");

// hook 本體：dirty 才掛、卸載/dirty 解除時移除、preventDefault+returnValue
check("hook 匯出 useUnsavedWarning(dirty)",
  hook.includes("export function useUnsavedWarning(dirty: boolean)"));
check("hook 非 dirty 不掛監聽",
  hook.includes("if (!dirty) return;"));
check("hook 掛 beforeunload 且 cleanup 移除",
  hook.includes('window.addEventListener("beforeunload", warn)') &&
  hook.includes('window.removeEventListener("beforeunload", warn)'));
check("hook preventDefault 且設 returnValue（舊瀏覽器相容）",
  hook.includes("e.preventDefault();") && hook.includes('e.returnValue = "";'));
check("hook 依 dirty 變化重新訂閱", hook.includes("}, [dirty]);"));

// 課程內容管理：接上 courseDirty，且在 early return 之前（hooks 規則）
check("課程編輯器 import 共用 hook",
  course.includes('import { useUnsavedWarning } from "@/lib/use-unsaved-warning";'));
check("課程編輯器以 courseDirty 啟用提醒",
  course.includes("useUnsavedWarning(courseDirty);"));
check("courseDirty 涵蓋課程內容與引擎設定兩者",
  course.includes("JSON.stringify(savedContent) !== JSON.stringify(content)") &&
  course.includes("savedEngineText !== engineText"));
check("hook 呼叫在 early return 之前",
  course.indexOf("useUnsavedWarning(courseDirty);") <
    course.indexOf("if (loadError) return") &&
  course.indexOf("useUnsavedWarning(courseDirty);") > -1);

// 官網編輯器：改用共用 hook、無殘留自帶實作、自動暫存保留
check("官網編輯器改用共用 hook",
  site.includes('import { useUnsavedWarning } from "@/lib/use-unsaved-warning";') &&
  site.includes("useUnsavedWarning(dirty);"));
check("官網編輯器無殘留自帶 beforeunload 實作",
  !site.includes('addEventListener("beforeunload"'));
check("官網編輯器本機自動暫存保留",
  site.includes("localStorage.setItem(autosaveKey,"));

// 課程進度列原本已有保護，未被本次改動拿掉
check("save-progress 未儲存提醒保留", bar.includes("beforeunload"));

console.log(`\n${passed}/${passed + failed} 通過`);
if (failed > 0) process.exit(1);
