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

// --- 站內 SPA 換頁攔截（2026-12-17 白天輪）---
// beforeunload 擋不到站內點側欄/連結換頁，課程編輯器修改無聲遺失。
// 修法：dirty registry＋main.tsx 安裝全域 capture 攔截，dirty 時跳確認。
const main = read("src/main.tsx");
check("hook 註冊 dirty registry 且 cleanup 移除",
  hook.includes("dirtySources.add(token)") &&
  hook.includes("dirtySources.delete(token)"));
check("main.tsx 安裝站內換頁攔截",
  main.includes("installUnsavedNavigationGuard();") &&
  main.includes('from "@/lib/use-unsaved-warning"'));
check("攔截為 capture 階段（先於 Router 連結 onClick）",
  hook.includes('document.addEventListener(\n    "click",') &&
  hook.includes("    true,\n  );"));
check("確認框繁體中文且取消時擋下換頁",
  hook.includes("你有尚未儲存的修改，離開此頁將遺失這些修改。確定要離開嗎？") &&
  hook.includes("e.stopPropagation();"));
check("無 dirty 時不干預任何點擊",
  hook.includes("if (!hasUnsavedChanges()) return;"));

// shouldGuardNavigation 行為測試（node 直接 import TS 純函式）
const { shouldGuardNavigation, hasUnsavedChanges } = await import(
  new URL("../src/lib/use-unsaved-warning.ts", import.meta.url)
);
const base = {
  href: "/dashboard",
  currentHref: "https://frc-learning.pages.dev/admin/course-content",
  button: 0, metaKey: false, ctrlKey: false, shiftKey: false,
  altKey: false, target: null, hasDownload: false, defaultPrevented: false,
};
check("站內換頁連結需攔截", shouldGuardNavigation(base) === true);
check("站內相對連結需攔截",
  shouldGuardNavigation({ ...base, href: "../dashboard" }) === true);
check("query 不同視為換頁需攔截",
  shouldGuardNavigation({ ...base, href: "/admin/course-content?tab=engine" }) === true);
check("同頁錨點不攔截",
  shouldGuardNavigation({ ...base, href: "#section-2" }) === false);
check("連回同一頁不攔截",
  shouldGuardNavigation({ ...base, href: "/admin/course-content" }) === false);
check("外部連結不攔截（交給 beforeunload，避免雙重確認）",
  shouldGuardNavigation({ ...base, href: "https://example.com/x" }) === false);
check("新分頁 target=_blank 不攔截",
  shouldGuardNavigation({ ...base, target: "_blank" }) === false);
check("下載連結不攔截",
  shouldGuardNavigation({ ...base, hasDownload: true }) === false);
check("Ctrl/Cmd 點擊不攔截",
  shouldGuardNavigation({ ...base, ctrlKey: true }) === false &&
  shouldGuardNavigation({ ...base, metaKey: true }) === false);
check("Shift/Alt 點擊不攔截",
  shouldGuardNavigation({ ...base, shiftKey: true }) === false &&
  shouldGuardNavigation({ ...base, altKey: true }) === false);
check("中鍵不攔截", shouldGuardNavigation({ ...base, button: 1 }) === false);
check("mailto/tel/blob 不攔截",
  shouldGuardNavigation({ ...base, href: "mailto:a@b.c" }) === false &&
  shouldGuardNavigation({ ...base, href: "tel:123" }) === false &&
  shouldGuardNavigation({ ...base, href: "blob:https://frc-learning.pages.dev/abc" }) === false);
check("已被 preventDefault 不攔截",
  shouldGuardNavigation({ ...base, defaultPrevented: true }) === false);
check("初始無 dirty 登記", hasUnsavedChanges() === false);

console.log(`\n${passed}/${passed + failed} 通過`);
if (failed > 0) process.exit(1);
