// 焦點管理測試（2026-12-15 持續優化）：Dialog/Sheet/AlertDialog/Dropdown/
// Select 皆 Radix 內建焦點陷阱、Esc 關閉、關閉後回復觸發元素——本測試
// 鎖定「不被自訂 props 停用」；自訂 aria-modal 兩處（CMS 全螢幕預覽、
// LegalNotice 法律彈窗）須自行移入焦點、Tab 陷阱、回復觸發元素
// （法律彈窗細節另見 test-legal-dialog-focus-guard）；skip link 目標存在且可聚焦；
// 路由切換焦點/捲動由 RouteEffects 處理且每種版面皆有 main 目標；
// focus-visible 全域樣式存在且 outline-none 皆有替代焦點指示。
// 用法：node scripts/test-focus-management.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
function tsxFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(join(root, p)).isDirectory()) return tsxFiles(p);
    return n.endsWith(".tsx") ? [p] : [];
  });
}
const all = tsxFiles("src").map((f) => [f, read(f)]);
const byPath = Object.fromEntries(all);

console.log("== Radix 焦點行為未被停用 ==");
check("無 modal={false}（Dialog/Sheet 焦點陷阱保持）",
  all.every(([, s]) => !s.includes("modal={false}")));
check("無 onOpenAutoFocus/onCloseAutoFocus/onEscapeKeyDown 攔截",
  all.every(([, s]) => !/on(Open|Close)AutoFocus|onEscapeKeyDown/.test(s)));
check("Dialog/Sheet/AlertDialog 包裝皆用 Radix Primitive",
  byPath["src/components/ui/dialog.tsx"].includes("@radix-ui/react-dialog") &&
  byPath["src/components/ui/sheet.tsx"].includes("@radix-ui/react-dialog") &&
  byPath["src/components/ui/alert-dialog.tsx"].includes("@radix-ui/react-alert-dialog"));
check("自訂 aria-modal 僅 CMS 全螢幕預覽與 LegalNotice 兩處",
  all.filter(([, s]) => s.includes('aria-modal="true"')).length === 2 &&
  byPath["src/pages/admin/SiteContentAdmin.tsx"].includes('aria-modal="true"') &&
  byPath["src/components/LegalNotice.tsx"].includes('aria-modal="true"'));

console.log("== CMS 全螢幕預覽焦點管理 ==");
const cms = byPath["src/pages/admin/SiteContentAdmin.tsx"];
check("開啟時焦點移入關閉鈕",
  cms.includes('querySelector<HTMLElement>("[data-full-preview-close]")?.focus()') &&
  cms.includes("data-full-preview-close"));
check("Tab 焦點陷阱（首尾循環、外部拉回）",
  cms.includes('e.key !== "Tab"') && cms.includes("!el.contains(active)") &&
  cms.includes("last.focus()") && cms.includes("first.focus()"));
check("關閉後回復觸發元素",
  cms.includes("previouslyFocused") && cms.includes("document.contains(previouslyFocused)"));
check("Esc 關閉預覽", cms.includes('e.key === "Escape"') && cms.includes("closeFullPreview()"));

console.log("== skip link 與 main 目標 ==");
const layout = byPath["src/components/layout/AppLayout.tsx"];
check("AppLayout skip link → #main-content（tabIndex -1）",
  layout.includes('href="#main-content"') &&
  layout.includes('<main id="main-content" tabIndex={-1}'));
check("skip link 視覺隱藏、聚焦顯示",
  layout.includes("sr-only focus:not-sr-only"));
const official = byPath["src/pages/public/OfficialSite.tsx"];
check("官網 skip link → #top main（tabIndex -1）",
  official.includes('href="#top"') && official.includes('<MainTag id="top" tabIndex={-1}'));
check("/account 與 404 皆有 main#main-content（換頁焦點目標）",
  byPath["src/pages/Account.tsx"].includes('<main id="main-content" tabIndex={-1}') &&
  byPath["src/pages/NotFound.tsx"].includes('<main id="main-content" tabIndex={-1}'));
check("官網手機選單 Esc 關閉並回復選單鈕焦點",
  official.includes("menuButtonRef.current?.focus()") &&
  official.includes("ref={menuButtonRef}"));

console.log("== 路由切換焦點/捲動 ==");
const routeEffects = read("src/components/RouteEffects.tsx");
check("換頁焦點移至 main（不搶已聚焦元素）",
  routeEffects.includes('getElementById("main-content")') &&
  routeEffects.includes("active !== document.body"));
check("換頁捲動決策（回頂/還原/錨點不干預）",
  routeEffects.includes("scrollDecision") && routeEffects.includes('decision.kind === "top"') &&
  routeEffects.includes('decision.kind === "restore"'));
check("首次載入不搶焦點", routeEffects.includes("if (isFirst) return;"));

console.log("== focus-visible 一致性 ==");
const globals = read("src/globals.css");
check("全域 :focus-visible 焦點環（含 forced-colors）",
  globals.includes(":focus-visible") && globals.includes("outline: 2px solid hsl(var(--ring))") &&
  globals.includes("Highlight"));
const bareOutline = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (line.includes("outline-none") &&
        !/focus-visible:ring|focus:ring|focus:bg-accent|<main|MainTag/.test(line))
      bareOutline.push(f);
check("outline-none 皆有替代焦點指示（main 程式聚焦除外）",
  bareOutline.length === 0, [...new Set(bareOutline)].join(", "));
check("無正 tabIndex（不破壞自然 Tab 順序）",
  all.every(([, s]) => !/tabIndex=\{[1-9]|tabIndex="[1-9]/.test(s)));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
