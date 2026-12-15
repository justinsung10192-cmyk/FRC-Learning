// 測驗選項鍵盤操作（2026-12-15 持續優化）：
// radiogroup 慣例——方向鍵循環切換、Home/End 跳首尾，焦點與選取同步移動。
// 純函式，LessonPage（button 型選項）與 TrackLessonPage（原生 radio 補 Home/End）共用，
// 方便 scripts/test-keyboard-ux.mjs 直接驗證，不改變作答/判分邏輯。

export const QUIZ_KEYBOARD_HINT = "鍵盤可用方向鍵切換選項，Home／End 跳到第一／最後一個。";

/** 依按鍵算出下一個選項 index；不是導覽鍵或選項數 <= 0 時回 null（不攔截）。 */
export function nextRadioIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowDown":
    case "ArrowRight":
      return (current + 1) % count;
    case "ArrowUp":
    case "ArrowLeft":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/**
 * Roving tabindex：整組只有一個選項進 Tab 順序——已選的那個，沒選時第一個。
 * 其餘選項用方向鍵到達，避免每題每個選項都佔一個 Tab 停點。
 */
export function radioTabIndex(index: number, chosen: number | null | undefined): 0 | -1 {
  const tabbable = chosen == null ? 0 : chosen;
  return index === tabbable ? 0 : -1;
}
