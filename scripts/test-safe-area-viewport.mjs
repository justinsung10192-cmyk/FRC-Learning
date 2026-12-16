// viewport-fit=cover / safe-area 安全區守衛（2026-12-17 夜間優化）。
// 原 viewport 無 viewport-fit=cover，env(safe-area-inset-*) 恆為 0：
// 既有兩處底欄補償（離線橫幅、官網手機 CTA）實際無效，PWA standalone
// （apple-mobile-web-app-capable + black-translucent）與橫向瀏海時
// 畫面被 letterbox。補上 cover 後，固定/黏性層與全寬內容須逐一補償
// inset，否則內容會落入瀏海/Home 指示條區域被遮。
// 用法：node scripts/test-safe-area-viewport.mjs
import { readFileSync } from "node:fs";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const index = read("index.html");
const globals = read("src/globals.css");
const appHeader = read("src/components/layout/AppHeader.tsx");
const appLayout = read("src/components/layout/AppLayout.tsx");
const official = read("src/pages/public/OfficialSite.tsx");
const game = read("src/pages/public/GamePage.tsx");
const legal = read("src/components/LegalNotice.tsx");
const cms = read("src/pages/admin/SiteContentAdmin.tsx");
const offline = read("src/components/OfflineBanner.tsx");
const sidebar = read("src/components/ui/sidebar.tsx");
const sonner = read("src/components/ui/sonner.tsx");

check("viewport 含 viewport-fit=cover 且保留縮放（無 maximum-scale/user-scalable=no）",
  index.includes("width=device-width, initial-scale=1.0, viewport-fit=cover")
  && !index.includes("maximum-scale") && !index.includes("user-scalable"));
check("全域 scroll-padding 上/下皆計入 safe-area（焦點不被 header/底欄蓋）",
  globals.includes("scroll-padding-top: calc(5rem + env(safe-area-inset-top))")
  && globals.includes("calc(5.5rem + env(safe-area-inset-bottom))")
  && globals.includes("calc(8.5rem + env(safe-area-inset-bottom))")
  && globals.includes("calc(var(--cms-scroll-pad-top, 14rem) + env(safe-area-inset-top))"));
check("官網 main/footer 左右 inset、footer 底 inset、錨點 scroll-margin 計入上緣",
  globals.includes(".official-cms main, .official-cms footer")
  && globals.includes("padding-left: env(safe-area-inset-left)")
  && globals.includes(".official-cms [id]")
  && globals.includes("scroll-margin-top: calc(5rem + env(safe-area-inset-top))"));
check("官網頁尾 CTA 淨空與安全區相加（data 屬性規則、lg 只留 inset）",
  globals.includes("footer[data-footer-cta-clearance]")
  && globals.includes("padding-bottom: calc(6rem + env(safe-area-inset-bottom))")
  && official.includes("data-footer-cta-clearance"));
check("三處 sticky header 皆補上緣 inset（AppHeader/官網/遊戲）",
  appHeader.includes('paddingTop: "calc(0.5rem + env(safe-area-inset-top))"')
  && official.includes('style={{ paddingTop: "env(safe-area-inset-top)" }}')
  && game.includes('style={{ paddingTop: "env(safe-area-inset-top)" }}'));
check("header/主內容左右 padding 以 max(原值, inset) 補償（無瀏海時不變）",
  appHeader.includes("pl-[max(1rem,env(safe-area-inset-left))]")
  && official.includes("pl-[max(0.75rem,env(safe-area-inset-left))]")
  && game.includes("pl-[max(0.75rem,env(safe-area-inset-left))]")
  && appLayout.includes("lg:pl-[max(2rem,env(safe-area-inset-left))]")
  && appLayout.includes('paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))"'));
check("固定底欄皆補底/左右 inset（離線橫幅/官網 CTA/CMS 儲存列）",
  offline.includes('paddingLeft: "max(1rem, env(safe-area-inset-left))"')
  && official.includes('paddingLeft: "max(1rem, env(safe-area-inset-left))"')
  && cms.includes('paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))"'));
check("法律彈窗三段左右 inset、同意列底 inset（Home 指示條不遮同意鈕）",
  (legal.match(/max\(1\.25rem,env\(safe-area-inset-left\)\)/g) || []).length === 3
  && legal.includes('paddingBottom: "calc(1rem + env(safe-area-inset-bottom))"'));
check("CMS 全螢幕預覽工具列補上/左右 inset",
  cms.includes('paddingTop: "calc(0.5rem + env(safe-area-inset-top))"'));
check("遊戲全螢幕捲動容器 scroll-pt 計入上緣、main 底 inset",
  game.includes("scroll-pt-[calc(7rem+env(safe-area-inset-top))]")
  && game.includes('paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))"'));
check("手機側欄（Sheet）內容補上/下/左 inset",
  sidebar.includes('paddingTop: "env(safe-area-inset-top)"')
  && sidebar.includes('paddingLeft: "env(safe-area-inset-left)"'));
check("Sonner toast offset/mobileOffset 計入底/左右 inset（預設值不變）",
  sonner.includes('bottom: "calc(32px + env(safe-area-inset-bottom))"')
  && sonner.includes('bottom: "calc(16px + env(safe-area-inset-bottom))"')
  && sonner.includes('left: "calc(16px + env(safe-area-inset-left))"'));

console.log(`\ntest-safe-area-viewport: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
