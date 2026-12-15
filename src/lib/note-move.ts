// 白板便條拖曳替代操作（2026-12-16 持續優化，WCAG 2.5.7 拖曳動作／2.1.1 鍵盤）：
// 便條原本只能用指標拖曳把手移動；補上不需拖曳的等效操作——
// 把手聚焦後方向鍵移動（Shift 加大步距），或拿起便條後點選新位置放下。
// 純函式，Whiteboards 使用、scripts/test-dragging-alternative.mjs 直接驗證；
// 座標下限與既有拖曳一致（x/y 不小於 0），不改儲存格式與拖曳行為。

export const NOTE_MOVE_STEP = 8;
export const NOTE_MOVE_STEP_LARGE = 40;

export const NOTE_MOVE_HINT =
  "拖曳移動，或聚焦把手用方向鍵移動（Shift 加大步距），或按 Enter 拿起後點選新位置放下。";

/** 方向鍵對應的位移；非方向鍵回 null（不攔截）。 */
export function arrowKeyDelta(
  key: string,
  shiftKey: boolean,
): { dx: number; dy: number } | null {
  const step = shiftKey ? NOTE_MOVE_STEP_LARGE : NOTE_MOVE_STEP;
  switch (key) {
    case "ArrowLeft":
      return { dx: -step, dy: 0 };
    case "ArrowRight":
      return { dx: step, dy: 0 };
    case "ArrowUp":
      return { dx: 0, dy: -step };
    case "ArrowDown":
      return { dx: 0, dy: step };
    default:
      return null;
  }
}

/** 位移後的位置，下限 0（與拖曳的 Math.max(0, …) 一致）。 */
export function movedNotePosition(
  note: { x: number; y: number },
  dx: number,
  dy: number,
): { x: number; y: number } {
  return { x: Math.max(0, note.x + dx), y: Math.max(0, note.y + dy) };
}

/** 點選放置：以點選處為便條中心換算左上角，下限 0。 */
export function placedNotePosition(
  note: { w: number; h: number },
  clickX: number,
  clickY: number,
): { x: number; y: number } {
  return {
    x: Math.max(0, Math.round(clickX - note.w / 2)),
    y: Math.max(0, Math.round(clickY - note.h / 2)),
  };
}
