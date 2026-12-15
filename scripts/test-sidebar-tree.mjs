// 側邊選單樹狀整理測試（2026-12-16 使用者要求）。
// 用法：node scripts/test-sidebar-tree.mjs
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sidebar = read("src/components/layout/AppSidebar.tsx");
const navBlock = sidebar.slice(
  sidebar.indexOf("const NAV_ITEMS"),
  sidebar.indexOf("];", sidebar.indexOf("const NAV_ITEMS")),
);

// 六主線 + 課程作業/AI 除錯/線上判題都在技能主線入口 children 之內
const tracksStart = navBlock.indexOf('key: "tracks"');
const tracksEnd = navBlock.indexOf('key: "team"');
const tracksBlock = navBlock.slice(tracksStart, tracksEnd);
for (const title of [
  "程式主線", "繪圖主線（Fusion）", "加工主線", "配電與氣動主線",
  "比賽實務主線", "公關行政主線", "課程作業", "AI 除錯", "線上判題",
]) {
  check(`「${title}」收進技能主線入口之下`, tracksBlock.includes(`title: "${title}"`));
}
check("技能主線入口父節點連到 /learn", tracksBlock.includes('title: "技能主線入口"') && tracksBlock.includes('to: "/learn"'));

// 隊務分組
const teamBlock = navBlock.slice(tracksEnd);
for (const title of ["簽到", "排行榜與徽章", "教材檔案", "集會", "集思廣益", "作業", "白板"]) {
  check(`「${title}」收進隊務之下`, teamBlock.includes(`title: "${title}"`));
}

// 最多兩層：children 內不再有 children
check("最多兩層（子項無再巢狀）",
  (navBlock.match(/children: \[/g) || []).length === 2);

// 展開/收合行為與無障礙
check("父節點箭頭 aria-expanded/aria-controls",
  sidebar.includes("aria-expanded={open}") && sidebar.includes("aria-controls={subId}"));
check("箭頭按鈕有展開/收合標籤",
  sidebar.includes('子選單`'));
check("子選單用 SidebarMenuSub 縮排呈現",
  sidebar.includes("<SidebarMenuSub id={subId}>") && sidebar.includes("SidebarMenuSubButton"));
check("子項 active 標示 aria-current",
  sidebar.includes('aria-current={active ? "page" : undefined}'));
check("展開狀態 localStorage 記憶",
  sidebar.includes("frc-sidebar-open-groups") && sidebar.includes("localStorage.setItem"));
check("目前所在分組自動展開",
  sidebar.includes("hasActiveChild") && sidebar.includes("setGroupOpen(group.key, true)"));
check("手機點子項關閉抽屜", sidebar.includes("onClick={closeOnMobile}"));
check("圖示收合模式先展開側欄",
  sidebar.includes('sidebarState === "collapsed"') && sidebar.includes("setSidebarOpen(true)"));

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
