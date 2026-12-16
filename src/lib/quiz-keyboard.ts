// 測驗選項鍵盤操作（2026-12-15 持續優化）：
// radiogroup 慣例——方向鍵循環切換、Home/End 跳首尾，焦點與選取同步移動。
// 純函式，LessonPage（button 型選項）與 TrackLessonPage（原生 radio 補 Home/End）共用，
// 方便 scripts/test-keyboard-ux.mjs 直接驗證，不改變作答/判分邏輯。
// 全站單選按鈕群（篩選/模擬器選項/季節切換等）共用 radioGroupKeyDown；
// 多選與獨立切換維持 aria-pressed 逐一 Tab，不套用此模式。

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
  // findIndex 找不到回 -1 也視同未選（第一個可 Tab），整組永遠有一個 Tab 停點。
  const tabbable = chosen == null || chosen < 0 ? 0 : chosen;
  return index === tabbable ? 0 : -1;
}

/**
 * 單選按鈕群（role=radiogroup 容器 + role=radio 按鈕）的共用鍵盤處理：
 * 方向鍵/Home/End 移動焦點並選取（selection follows focus），
 * 直接觸發目標按鈕既有的 onClick，不改各頁的選取/篩選邏輯。
 * 多選或獨立切換（aria-pressed）不適用，維持逐一 Tab。
 */
export function radioGroupKeyDown(e: {
  key: string;
  preventDefault: () => void;
  currentTarget: HTMLElement;
  target: EventTarget | null;
}): void {
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not([disabled])'),
  );
  const from = e.target instanceof HTMLElement ? e.target.closest('[role="radio"]') : null;
  const current = from ? items.indexOf(from as HTMLButtonElement) : -1;
  if (current < 0) return;
  const next = nextRadioIndex(e.key, current, items.length);
  if (next == null) return;
  e.preventDefault();
  // Home/End 停在目前這顆時不重複 click：可取消選取的群組（如遊戲彩繪/組裝
  // 再點一次取消）才不會被 Home/End 誤觸取消；一般單選群重選同項本就是 no-op。
  if (next === current) return;
  items[next].focus();
  items[next].click();
}

/**
 * 動作型按鈕群（如遊戲選模式點了就開始、步驟導覽、刪除紀錄選項）的方向鍵：
 * 只移動焦點、不觸發 click，避免方向鍵瀏覽時誤觸進入下一階段；
 * 選定仍用 Enter/Space 或點擊。群組內要納入的按鈕標 data-arrow-nav，
 * 容器掛 onKeyDown={buttonGroupFocusKeyDown}；按鈕維持原生語意與逐一 Tab。
 */
export function buttonGroupFocusKeyDown(e: {
  key: string;
  preventDefault: () => void;
  currentTarget: HTMLElement;
  target: EventTarget | null;
}): void {
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-arrow-nav]:not([disabled])"),
  );
  const from = e.target instanceof HTMLElement ? e.target.closest("button[data-arrow-nav]") : null;
  const current = from ? items.indexOf(from as HTMLButtonElement) : -1;
  if (current < 0) return;
  const next = nextRadioIndex(e.key, current, items.length);
  if (next == null) return;
  e.preventDefault();
  items[next].focus();
}
