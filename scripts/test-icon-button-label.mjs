// 圖示按鈕 aria-label 全站盤點測試（2026-12-15 持續優化）。
// 原則：icon-only 按鈕須有 aria-label 或 sr-only 文字；逐列重複的
// 刪除/移除/上移/下移等須帶項目識別，避免多顆同名無法區分；
// 裝飾圖示 aria-hidden；title 僅作滑鼠 tooltip（與 aria-label 同文案
// 者限白板復原/重做/清除與側邊欄 rail 等 icon-only 處）。
// 用法：node scripts/test-icon-button-label.mjs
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
const allSrc = tsxFiles("src").map((f) => [f, read(f)]);

console.log("\n== 全站不變式 ==");
// size="icon" 按鈕：開啟標籤內有 aria-label，或內容有 sr-only 文字。
const iconBtns = [];
for (const [f, src] of allSrc) {
  for (const m of src.matchAll(/size="icon"/g)) {
    const before = src.slice(Math.max(0, m.index - 600), m.index);
    const after = src.slice(m.index, m.index + 900);
    const segment = before.slice(before.lastIndexOf("<Button")) + after.slice(0, after.indexOf("</Button>"));
    iconBtns.push([f, segment.includes("aria-label") || segment.includes("sr-only")]);
  }
}
check("size=\"icon\" 按鈕全數有 aria-label 或 sr-only 名稱",
  iconBtns.length >= 15 && iconBtns.every(([, ok]) => ok),
  `${iconBtns.length} 顆；缺：${iconBtns.filter(([, ok]) => !ok).map(([f]) => f).join(",")}`);
// 逐列同名通用標籤不得再出現（須帶項目識別）。
const generic = ["刪除這則留言", "刪除這筆繳交", "刪除便條", "移除待辦", "移除社群連結", "便條內容", "社群平台"];
const genericHits = allSrc.flatMap(([f, s]) =>
  generic.filter((g) => s.includes(`aria-label="${g}"`)).map((g) => `${f}:${g}`));
check("無逐列同名通用 aria-label", genericHits.length === 0, genericHits.join(","));
// 共用元件英文名稱不得殘留（介面為繁中）。
const englishHits = allSrc.filter(([, s]) =>
  s.includes('sr-only">Close<') || s.includes("Toggle Sidebar")).map(([f]) => f);
check("Dialog/Sheet/Sidebar 無英文 Close/Toggle Sidebar", englishHits.length === 0, englishHits.join(","));
// 純箭頭按鈕（>↑</Button>）須有 aria-label。
const arrowBare = allSrc.flatMap(([f, s]) =>
  [...s.matchAll(/<Button\b[^>]*>\s*[↑↓]\s*<\/Button>/g)].map(() => f));
check("純箭頭按鈕全數有 aria-label", arrowBare.length === 0, arrowBare.join(","));

console.log("\n== SiteContentAdmin：RowTools/區塊排序/檔案刪除 ==");
const cms = read("src/pages/admin/SiteContentAdmin.tsx");
check("RowTools 必填 label 且三顆按鈕帶項目識別、箭頭 aria-hidden",
  cms.includes("function RowTools({ label, onUp, onDown, onDelete }")
  && cms.includes('aria-label={`上移：${label}`}')
  && cms.includes('aria-label={`下移：${label}`}')
  && cms.includes('aria-label={`刪除：${label}`}')
  && cms.includes("<span aria-hidden>↑</span> 上移"));
check("RowTools 14 處呼叫全數傳 label",
  (cms.match(/<RowTools label=/g) || []).length === 14
  && (cms.match(/<RowTools /g) || []).length === 14,
  `${(cms.match(/<RowTools label=/g) || []).length}/14`);
check("區塊排序 ↑↓ 帶區塊名稱",
  cms.includes('aria-label={`上移區塊：${SECTION_LABELS[sec.id] || sec.id}`}')
  && cms.includes('aria-label={`下移區塊：${SECTION_LABELS[sec.id] || sec.id}`}'));
check("PhotoField 移除與文件檔案刪除帶對象名稱",
  cms.includes('aria-label={`移除${label}`}')
  && cms.includes('aria-label={`刪除檔案：${f.file_name}`}'));

console.log("\n== 白板工具列（手機版文字隱藏仍須有名稱） ==");
const wb = read("src/components/whiteboard-canvas.tsx");
check("工具/匯出標籤改 sr-only（非 display:none），手機螢幕閱讀器仍朗讀",
  wb.includes('<span className="sr-only text-xs sm:not-sr-only">{label}</span>')
  && (wb.match(/sr-only text-xs sm:not-sr-only">匯出 PNG/g) || []).length === 2
  && !wb.includes('hidden text-xs sm:inline'));
check("白板裝飾圖示 aria-hidden、復原/重做/清除 title 與 aria-label 一致",
  wb.includes('<Icon aria-hidden') && wb.includes('<Undo2 aria-hidden')
  && wb.includes('<Redo2 aria-hidden') && wb.includes('<Trash2 aria-hidden')
  && (wb.match(/<Download aria-hidden/g) || []).length === 2
  && wb.includes('title="復原"') && wb.includes('aria-label="復原"'));

console.log("\n== 共用元件：Dialog/Sheet/Sidebar ==");
check("Dialog/Sheet 關閉鈕繁中 sr-only 且圖示 aria-hidden",
  ["src/components/ui/dialog.tsx", "src/components/ui/sheet.tsx"].every((f) => {
    const s = read(f);
    return s.includes('<X aria-hidden') && s.includes('<span className="sr-only">關閉</span>');
  }));
const sidebar = read("src/components/ui/sidebar.tsx");
check("SidebarTrigger 繁中名稱＋aria-expanded 依手機/桌面狀態、Rail 繁中",
  sidebar.includes('<span className="sr-only">切換側邊欄</span>')
  && sidebar.includes("aria-expanded={isMobile ? openMobile : open}")
  && sidebar.includes('aria-label="切換側邊欄"')
  && sidebar.includes("<PanelLeft aria-hidden />"));

console.log("\n== 逐列按鈕帶項目識別 ==");
const prof = read("src/components/PublicProfileEditor.tsx");
check("社群連結列：平台/網址/移除皆帶序號（移除另帶網址）",
  prof.includes('aria-label={`第 ${i + 1} 個社群平台`}')
  && prof.includes('aria-label={`第 ${i + 1} 個社群連結網址`}')
  && prof.includes('aria-label={`移除第 ${i + 1} 個社群連結'));
check("會議待辦移除帶待辦文字",
  read("src/pages/Meetings.tsx").includes('aria-label={`移除待辦：${item.text'));
const boards = read("src/pages/Whiteboards.tsx");
check("便條刪除/內容帶序號與內容摘要",
  boards.includes('aria-label={`刪除便條 ${noteIdx + 1}')
  && boards.includes('aria-label={`便條 ${noteIdx + 1} 內容`}'));
check("留言刪除帶序號/時間/內容摘要（提案與討論串兩處）",
  (read("src/pages/Brainstorming.tsx").match(/aria-label=\{`刪除留言 \$\{cIdx \+ 1\}/g) || []).length === 2);
check("繳交刪除帶繳交者與作業名（名稱須含可見文字「刪除繳交（管理員）」，與 label-in-name 一致）",
  read("src/pages/admin/TeachingAdmin.tsx")
    .includes('aria-label={`刪除繳交（管理員）：${p ? p.name : s.profile_id}'));
const profiles = read("src/pages/admin/PublicProfilesAdmin.tsx");
check("指導老師編輯/刪除、屆次儲存、公開頁下架帶姓名",
  profiles.includes('aria-label={`編輯指導老師：${m.name}`}')
  && profiles.includes('aria-label={`刪除指導老師：${m.name}`}')
  && profiles.includes('aria-label={`儲存屆次：${m.name}`}')
  && profiles.includes('aria-label={`下架公開個人資料：${m.name}`}'));
const accounts = read("src/pages/AdminAccounts.tsx");
check("帳號恢復/停用/重設密碼帶帳號識別（刪除原已帶）",
  accounts.includes('aria-label={`恢復帳號：${u.name')
  && accounts.includes('aria-label={`停用帳號：${u.name')
  && accounts.includes('aria-label={`重設密碼：${u.name')
  && accounts.includes('aria-label={`刪除帳號：${u.name'));

console.log("\n== 白板顏色色票與畫布名稱（2026-12-17 13:03） ==");
check("白板色票有中文顏色名（不只報 hex 色碼）且觸控範圍 44px",
  wb.includes('{ value: "#ef4444", name: "紅色" }')
  && wb.includes('aria-label={`顏色：${c.name}`}')
  && !wb.includes('aria-label={`顏色 ${c}`}')
  && wb.includes('className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full'));
check("白板畫布 role=img 且名稱含標題/筆觸數/唯讀或可繪圖",
  wb.includes('role="img"')
  && wb.includes('aria-label={`白板畫布「${boardTitle}」，共 ${strokes.length} 筆筆觸'));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
