// 拖曳替代操作測試（2026-12-16 持續優化，WCAG 2.5.7 拖曳動作／2.1.1 鍵盤）。
// 用法：node scripts/test-dragging-alternative.mjs
// 盤點結論：全站指標拖曳點四處——白板便條（方向鍵/拿起放下）、游標卡尺（滑桿）、
// 白板畫布繪圖（路徑相依的繪圖本身，工具列為按鈕）、機器人遊戲（2026-12-17
// 判讀：比賽鍵盤駕駛、積木點選加入＋上下移、組裝裝上按鈕、校準按住按鈕、
// 視角旋轉按鈕皆已有替代；加工坊 cut 階段原僅拖曳，本輪補方向按鈕 nudgeCut，
// 與拖曳共用檢查點/切斷判定與計分）；排序清單皆已用上下移按鈕。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  NOTE_MOVE_HINT,
  NOTE_MOVE_STEP,
  NOTE_MOVE_STEP_LARGE,
  arrowKeyDelta,
  movedNotePosition,
  placedNotePosition,
} from "../src/lib/note-move.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== 方向鍵位移邏輯 ==");
check("ArrowLeft 左移一步", JSON.stringify(arrowKeyDelta("ArrowLeft", false)) === JSON.stringify({ dx: -NOTE_MOVE_STEP, dy: 0 }));
check("ArrowRight 右移一步", arrowKeyDelta("ArrowRight", false).dx === NOTE_MOVE_STEP);
check("ArrowUp 上移一步", arrowKeyDelta("ArrowUp", false).dy === -NOTE_MOVE_STEP);
check("ArrowDown 下移一步", arrowKeyDelta("ArrowDown", false).dy === NOTE_MOVE_STEP);
check("Shift 加大步距", arrowKeyDelta("ArrowRight", true).dx === NOTE_MOVE_STEP_LARGE && NOTE_MOVE_STEP_LARGE > NOTE_MOVE_STEP);
check("非方向鍵不攔截", arrowKeyDelta("Enter", false) === null && arrowKeyDelta("a", false) === null && arrowKeyDelta("Tab", false) === null);
check("提示文案含方向鍵與拿起放下", NOTE_MOVE_HINT.includes("方向鍵") && NOTE_MOVE_HINT.includes("拿起"));

console.log("\n== 位置計算（與拖曳下限一致）==");
check("一般位移", JSON.stringify(movedNotePosition({ x: 40, y: 40 }, 8, -8)) === JSON.stringify({ x: 48, y: 32 }));
check("左/上不小於 0", JSON.stringify(movedNotePosition({ x: 4, y: 0 }, -40, -8)) === JSON.stringify({ x: 0, y: 0 }));
check("點選放置以點選處為中心", JSON.stringify(placedNotePosition({ w: 220, h: 160 }, 300, 200)) === JSON.stringify({ x: 190, y: 120 }));
check("點選靠近左上角不小於 0", JSON.stringify(placedNotePosition({ w: 220, h: 160 }, 10, 10)) === JSON.stringify({ x: 0, y: 0 }));

console.log("\n== Whiteboards 接線 ==");
const wb = read("src/pages/Whiteboards.tsx");
for (const needle of [
  "data-note-handle",
  'role="button"',
  "tabIndex={0}",
  "aria-pressed={pickedNoteId === note.id}",
  "onKeyDown={(e) => handleNoteHandleKeyDown(e, note, noteIdx)}",
  "onPointerDown={placePickedNote}",
  'role="status" aria-live="polite"',
  "suppressHandleClickRef",
  'e.key === "Escape"',
  // 既有拖曳與儲存不變
  "onPointerDown={(e) => startDrag(e, note)}",
  "x: Math.max(0, d.origX + dx), y: Math.max(0, d.origY + dy)",
  // 唯讀時把手不可聚焦（canEdit 條件渲染）
  "{canEdit ? (\n                    <span\n                      data-note-handle",
]) check(`Whiteboards 含 ${needle.slice(0, 44).replace(/\n/g, "⏎")}`, wb.includes(needle));
check("刪除鈕不再誤觸拖曳/拿起（stopPropagation）",
  wb.includes("onPointerDown={(e) => e.stopPropagation()}"));

console.log("\n== 全站拖曳點盤點（新增拖曳點會失敗，需補替代）==");
const dragFiles = [];
(function walk(dir) {
  for (const ent of readdirSync(new URL("../" + dir, import.meta.url), { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (ent.name.endsWith(".tsx") && /onPointerDown|onMouseDown|draggable/.test(read(p))) dragFiles.push(p);
  }
})("src");
const expected = [
  "src/components/robot-game.tsx",
  "src/components/track-sims/measurement.tsx",
  "src/components/whiteboard-canvas.tsx",
  "src/pages/Whiteboards.tsx",
];
check("指標拖曳點恰為已盤點四處", JSON.stringify(dragFiles.sort()) === JSON.stringify(expected),
  dragFiles.join(", "));
const meas = read("src/components/track-sims/measurement.tsx");
check("游標卡尺拖曳已有滑桿替代", meas.includes('type="range"')
  && meas.includes('aria-label="活動卡爪位置（數值刻意不顯示，請讀游標尺）"'));
const game = read("src/components/robot-game.tsx");
check("遊戲比賽有鍵盤駕駛替代搖桿/按住鈕",
  game.includes('k.has("w")') && game.includes('window.addEventListener("keydown", kd)'));
check("遊戲積木可點選加入（非僅拖曳）",
  game.includes("onClick={() => addBlock(def.target, kind)}"));
check("遊戲積木有上下移/移除按鈕",
  game.includes("moveBlock(target, b.uid, -1)") && game.includes("moveBlock(target, b.uid, 1)")
  && game.includes("removeBlock(target, b.uid)"));
check("遊戲積木分支區鍵盤可選插入點",
  game.includes('e.key === "Enter" || e.key === " "') && game.includes("setInsertAt(path)"));
check("遊戲組裝有裝上按鈕替代 3D 拖曳",
  game.includes("onClick={() => actionRef.current.placePiece(i)}"));
check("遊戲校準按住鈕支援鍵盤按住放開",
  game.includes('e.key === " " || e.key === "Enter"') && game.includes("actionRef.current.holdStart()")
  && game.includes("actionRef.current.holdEnd()"));
check("遊戲 3D 視角有旋轉按鈕替代拖曳",
  game.includes("actionRef.current.rotate(-0.45)") && game.includes("actionRef.current.rotate(0.45)"));
check("遊戲加工 cut 有方向按鈕替代拖曳（路徑型與斜切鋸皆接 nudgeCut）",
  (game.match(/actionRef\.current\.nudgeCut = /g) || []).length === 2
  && game.includes("onClick={() => actionRef.current.nudgeCut(dx, dz)}")
  && game.includes("不用拖曳也可以：用方向按鈕一步步移動"));
check("排序清單用上下移按鈕而非拖曳",
  read("src/pages/admin/SiteContentAdmin.tsx").includes("上移：") &&
  read("src/components/track-sims/machining-sims2.tsx").includes("上下移動排序清單（手機不用拖曳）"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
