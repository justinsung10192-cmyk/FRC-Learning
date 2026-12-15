// 觸控目標尺寸測試（2026-12-15 持續優化）：全站慣例為 min-h-11（44px）；
// 基礎元件（Button/Input/Select/Tabs/選單項目/Dialog·Sheet 關閉鈕/
// 側邊欄觸發與選單鈕）預設即須達 44px，使用處不得再以 h-6~h-9 或
// min-h-9/min-h-10 把主要觸控目標縮小。視覺小但可點的控制
// （Checkbox/Switch/Slider thumb）以 after 偽元素擴大命中區至約 44px，
// 不改變視覺尺寸。已知刻意例外：側邊欄收合（桌面 icon 模式）
// group-data-[collapsible=icon]:!size-8、白板色票 h-9 w-9（36px，
// 工具列密集排列且有鍵盤 radio 操作）。
// 用法：node scripts/test-touch-targets.mjs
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
const count = (s, sub) => s.split(sub).length - 1;

console.log("== 基礎元件預設 44px ==");
const button = byPath["src/components/ui/button.tsx"];
check("Button default/sm/lg 高度皆至少 44px（min-h-11，reflow 換行可長高）",
  button.includes('default: "min-h-11 px-4 py-2"') &&
  button.includes('sm: "min-h-11 rounded-md px-3"') &&
  button.includes('lg: "min-h-11 rounded-md px-8"'));
check("Button icon 為 h-11 w-11 且 shrink-0（reflow 不被 flex 壓扁）", button.includes('icon: "h-11 w-11 shrink-0"'));
check("Input 高度至少 44px（min-h-11，文字間距覆寫可長高）",
  byPath["src/components/ui/input.tsx"].includes('"flex min-h-11 w-full'));
const select = byPath["src/components/ui/select.tsx"];
check("SelectTrigger 高度至少 44px（min-h-11）、SelectItem min-h-11",
  select.includes('"flex min-h-11 w-full') && select.includes("flex min-h-11 w-full cursor-default"));
check("Dropdown 子選單/項目/checkbox/radio 項目皆 min-h-11",
  count(byPath["src/components/ui/dropdown-menu.tsx"], "min-h-11") >= 4);
const tabs = byPath["src/components/ui/tabs.tsx"];
check("TabsTrigger min-h-11、TabsList 容得下（min-h-[3.25rem]）",
  tabs.includes("inline-flex min-h-11 items-center justify-center whitespace-nowrap") &&
  tabs.includes("min-h-[3.25rem]"));
check("Dialog/Sheet 關閉鈕命中區 h-11 w-11",
  byPath["src/components/ui/dialog.tsx"].includes("flex h-11 w-11 items-center justify-center") &&
  byPath["src/components/ui/sheet.tsx"].includes("flex h-11 w-11 items-center justify-center"));
const sidebar = byPath["src/components/ui/sidebar.tsx"];
check("SidebarTrigger h-11 w-11（手機選單入口）",
  sidebar.includes('cn("h-11 w-11", className)'));
check("SidebarMenuButton default/sm 高度至少 44px（min-h-11，lg min-h-12）",
  sidebar.includes('default: "min-h-11 text-sm"') &&
  sidebar.includes('sm: "min-h-11 text-xs"') &&
  sidebar.includes('lg: "min-h-12 text-sm'));

console.log("== 小視覺控制以偽元素擴大命中區 ==");
check("Checkbox 命中區擴大（16px + after:-inset-3.5 = 44px）",
  byPath["src/components/ui/checkbox.tsx"].includes("after:absolute after:-inset-3.5"));
check("Switch 命中高度擴大（24px + after:-inset-y-2.5 = 44px）",
  byPath["src/components/ui/switch.tsx"].includes("after:absolute after:inset-x-0 after:-inset-y-2.5"));
check("Slider thumb 命中區擴大（20px + after:-inset-3 = 44px）",
  byPath["src/components/ui/slider.tsx"].includes("after:absolute after:-inset-3"));

console.log("== 使用處不得縮小主要觸控目標 ==");
const minSmall = all.filter(([, s]) => /min-h-(9|10)\b/.test(s)).map(([f]) => f);
check("全站無 min-h-9/min-h-10（官網頁尾等已補 min-h-11）",
  minSmall.length === 0, minSmall.join(", "));
const official = byPath["src/pages/public/OfficialSite.tsx"];
check("官網頁尾連結 min-h-11（至少 8 處）",
  count(official, "inline-flex min-h-11 items-center") >= 8);
check("白板工具/復原/重做/清除/匯出鈕至少 44px（h-11/min-h-11）",
  count(byPath["src/components/whiteboard-canvas.tsx"], "h-11") >= 6);
check("搜尋清除鈕 h-11 w-11",
  byPath["src/components/page-header.tsx"].includes("flex h-11 w-11 -translate-y-1/2"));
check("公告 checkbox 標籤列 min-h-11（點文字亦可切換）",
  count(byPath["src/pages/Announcements.tsx"], "flex min-h-11 items-center gap-2") >= 3);
check("作業格式 Switch 列為 min-h-11 label（點文字亦可切換）",
  count(byPath["src/pages/Assignments.tsx"], "flex min-h-11 items-center justify-between") >= 3);
// 明確的小尺寸按鈕覆寫（h-6/h-7/h-8 的 className 起頭）不得再出現於
// 按鈕類使用處；圖示本身（h-6 w-6 等）不在此列。
const smallBtn = [];
for (const [f, s] of all)
  for (const line of s.split("\n"))
    if (/className="h-[678] (gap|rounded|px|shrink)/.test(line)) smallBtn.push(f);
check("無 h-6/h-7/h-8 按鈕覆寫（複製連結/白板模式/OJ 載入/取消上傳已補）",
  smallBtn.length === 0, [...new Set(smallBtn)].join(", "));
check("全站 min-h-11 慣例覆蓋廣泛（>=200 處）",
  all.reduce((n, [, s]) => n + count(s, "min-h-11"), 0) >= 200,
  String(all.reduce((n, [, s]) => n + count(s, "min-h-11"), 0)));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
