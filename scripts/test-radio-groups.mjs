// 單選按鈕群鍵盤模式測試（2026-12-15 持續優化）：
// aria-pressed 盤點後，單選群改 radiogroup＋方向鍵/Home/End＋roving tabindex；
// 多選/獨立切換維持 aria-pressed 逐一 Tab。
// 用法：node scripts/test-radio-groups.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { buttonGroupFocusKeyDown, radioGroupKeyDown, radioTabIndex } from "../src/lib/quiz-keyboard.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== radioGroupKeyDown 行為（假 DOM）==");
class FakeEl {
  constructor(name) { this.name = name; this.focused = false; this.clicked = false; }
  closest(sel) { return sel === '[role="radio"]' || sel === "button[data-arrow-nav]" ? this : null; }
  focus() { this.focused = true; }
  click() { this.clicked = true; }
}
globalThis.HTMLElement = FakeEl;
function run(key, fromIdx, count = 4) {
  const items = Array.from({ length: count }, (_, i) => new FakeEl("r" + i));
  let prevented = false;
  radioGroupKeyDown({
    key,
    preventDefault: () => { prevented = true; },
    currentTarget: { querySelectorAll: () => items },
    target: items[fromIdx],
  });
  return { items, prevented };
}
let r = run("ArrowRight", 1);
check("ArrowRight 焦點+選取下一個", r.items[2].focused && r.items[2].clicked && r.prevented);
r = run("ArrowDown", 3);
check("ArrowDown 尾端循環回首", r.items[0].focused && r.items[0].clicked);
r = run("ArrowLeft", 0);
check("ArrowLeft 首端循環到尾", r.items[3].focused && r.items[3].clicked);
r = run("Home", 2);
check("Home 跳第一個", r.items[0].focused && r.items[0].clicked);
r = run("End", 1);
check("End 跳最後一個", r.items[3].focused && r.items[3].clicked);
r = run("a", 1);
check("一般鍵不攔截、不移動", !r.prevented && r.items.every((i) => !i.focused && !i.clicked));
r = run("Tab", 1);
check("Tab 不攔截（離開群組）", !r.prevented && r.items.every((i) => !i.clicked));
r = run("Enter", 1);
check("Enter 不攔截（原生按鈕啟用）", !r.prevented && r.items.every((i) => !i.clicked));
check("未選時第一個可 Tab（模擬器未作答）", radioTabIndex(0, null) === 0 && radioTabIndex(1, null) === -1);
check("findIndex=-1 視同未選（整組仍有 Tab 停點）", radioTabIndex(0, -1) === 0 && radioTabIndex(1, -1) === -1);
r = run("Home", 0);
check("Home 停在首項不重複 click（可取消群組不誤觸取消）",
  r.prevented && r.items.every((i) => !i.clicked));
r = run("End", 3);
check("End 停在末項不重複 click", r.prevented && r.items.every((i) => !i.clicked));

console.log("\n== buttonGroupFocusKeyDown 行為（動作型只移焦點）==");
function runFocus(key, fromIdx, count = 3) {
  const items = Array.from({ length: count }, (_, i) => new FakeEl("b" + i));
  let prevented = false;
  buttonGroupFocusKeyDown({
    key,
    preventDefault: () => { prevented = true; },
    currentTarget: { querySelectorAll: () => items },
    target: items[fromIdx],
  });
  return { items, prevented };
}
let f = runFocus("ArrowRight", 0);
check("ArrowRight 只移焦點、不觸發 click（選模式不誤觸開始）",
  f.items[1].focused && f.items.every((i) => !i.clicked) && f.prevented);
f = runFocus("ArrowLeft", 0);
check("ArrowLeft 首端循環到尾、仍不觸發", f.items[2].focused && f.items.every((i) => !i.clicked));
f = runFocus("End", 0);
check("End 跳最後一個、不觸發", f.items[2].focused && f.items.every((i) => !i.clicked));
f = runFocus("Enter", 0);
check("Enter 不攔截（原生按鈕啟用）", !f.prevented && f.items.every((i) => !i.focused && !i.clicked));

console.log("\n== 單選群接線（radiogroup + radio + handler）==");
const converted = {
  "src/components/whiteboard-canvas.tsx": ["繪圖工具", "顏色"],
  "src/components/track-sims/fusion-sims.tsx": ["特徵選擇"],
  "src/components/track-sims/fusion-sims2.tsx": ["ChoiceRow"],
  "src/components/track-sims/machining-sims2.tsx": ["判定"],
  "src/pages/Attendance.tsx": ["簽到紀錄篩選"],
  "src/pages/Meetings.tsx": ["會議時間篩選"],
  "src/pages/Courses.tsx": ["教材分類篩選"],
  "src/pages/Whiteboards.tsx": ["白板模式", "白板類型篩選"],
  "src/pages/Brainstorming.tsx": ["提案狀態篩選"],
  "src/pages/Assignments.tsx": ["作業狀態篩選"],
  "src/pages/Notifications.tsx": ["通知篩選"],
  "src/pages/admin/TeachingAdmin.tsx": ["批改狀態篩選"],
  "src/pages/public/OfficialSite.tsx": ["seasonsTitle"],
  // robot-game 純選值群：彩繪主色/副色（colorRow 共用）、圖案、加工部件、Scratch 分類、簡單組裝部件
  "src/components/robot-game.tsx": ["彩繪圖案", "選擇要加工的部件", "Scratch 積木分類", "part.title"],
};
for (const [file, labels] of Object.entries(converted)) {
  const src = read(file);
  check(`${file.split("/").pop()} 有 radiogroup+handler`,
    src.includes('role="radiogroup"') && src.includes("onKeyDown={radioGroupKeyDown}"));
  check(`${file.split("/").pop()} radio 皆有 aria-checked`,
    (src.match(/role="radio"/g) || []).length === (src.match(/aria-checked=/g) || []).length
    && (src.match(/role="radio"/g) || []).length > 0);
  for (const label of labels) check(`${file.split("/").pop()} 含「${label}」群組`, src.includes(label));
}
// 篩選/選取邏輯不變（onClick 原樣）
check("Attendance 篩選邏輯不變", read("src/pages/Attendance.tsx").includes("onClick={() => { setFilter(id); setVisible(30); }}"));
check("OfficialSite 季節切換邏輯不變", read("src/pages/public/OfficialSite.tsx").includes("onClick={() => setSeasonIdx(i)}"));
const game = read("src/components/robot-game.tsx");
check("robot-game 動作型群（選模式/步驟/加工步驟/刪紀錄）只移焦點",
  (game.match(/onKeyDown=\{buttonGroupFocusKeyDown\}/g) || []).length === 4
  && (game.match(/data-arrow-nav/g) || []).length === 7
  && game.includes('data-arrow-nav onClick={() => chooseMode("simple")}')
  && game.includes('data-arrow-nav onClick={() => chooseMode("advanced")}'));
check("robot-game 選取/取消邏輯不變（無預設、再點取消）",
  game.includes("[field]: paint[field] === c.id ? null : c.id")
  && game.includes("pattern: paint.pattern === pat.id ? null : pat.id")
  && game.includes("[part.key]: build[part.key] === opt.id ? null : opt.id")
  && game.includes("onClick={() => setCategory(cat.id)}"));
check("模擬器 ChoiceRow onChange 不變",
  read("src/components/track-sims/fusion-sims2.tsx").includes("onClick={() => onChange(o.id)}")
  && read("src/components/track-sims/machining-sims2.tsx").includes("onClick={() => onChange(option.id)}"));

console.log("\n== aria-pressed 只剩多選/獨立切換 ==");
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith(".tsx") ? [p] : [];
  });
}
const allowed = new Map([
  // 草圖約束：多個可同時啟用（多選）
  ["components/track-sims/fusion-sims.tsx", 1],
  // 公開資料分組：可多選
  ["components/PublicProfileEditor.tsx", 1],
  // 在隊狀態：每位成員獨立切換
  ["pages/admin/PublicProfilesAdmin.tsx", 1],
  // 投票：獨立切換
  ["pages/Brainstorming.tsx", 1],
  // 白板便條拿起/放下：toggle 按鈕（aria-pressed=已拿起，再按或 Esc 放下），非單選篩選
  ["pages/Whiteboards.tsx", 1],
  // 顯示/隱藏金鑰：獨立切換（2026-12-17 盤點補登）
  ["pages/AiDebug.tsx", 1],
  ["pages/admin/SiteContentAdmin.tsx", 1],
  // robot-game：影片靜音切換、部件裝上車（多選）、遙控小幫手（獨立切換）
  ["components/robot-game.tsx", 3],
  // 顯示/隱藏密碼：獨立切換
  ["components/password-input.tsx", 1],
]);
const offenders = [];
for (const file of walk(new URL("../src", import.meta.url).pathname)) {
  const rel = file.split("/src/")[1];
  const n = (readFileSync(file, "utf8").match(/aria-pressed/g) || []).length;
  if (n !== (allowed.get(rel) || 0)) offenders.push(`${rel}:${n}`);
}
check("aria-pressed 僅剩多選/獨立切換（含 robot-game 三處）", offenders.length === 0, offenders.join(", "));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
