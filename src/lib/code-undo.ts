// 程式編輯復原/重做（2026-12-16 使用者指示：Ctrl+Z）。
// 自製 textarea 是受控元件，React 每次 setValue 都會清掉瀏覽器原生 undo
// 歷史，所以自己維護：連續打字/連續刪除合併成一步（1 秒內、同方向），
// 貼上/剪下/Tab 縮排/還原範本/外部載入各自一步；上限 100 步。
// 純邏輯不碰 DOM，scripts/test-code-undo.mjs 直接測這支。

export interface UndoSnapshot {
  value: string;
  selStart: number;
  selEnd: number;
}

export type EditKind = "typing" | "deleting" | "discrete";

export const UNDO_HISTORY_LIMIT = 100;
export const UNDO_COALESCE_MS = 1000;

/** 依前後內容判斷編輯種類：單字插入=打字、單字刪除=刪除、其餘=獨立一步。 */
export function classifyEdit(prev: string, next: string): EditKind {
  const diff = next.length - prev.length;
  if (diff === 1) return "typing";
  if (diff === -1) return "deleting";
  return "discrete";
}

export class UndoHistory {
  private past: UndoSnapshot[] = [];
  private future: UndoSnapshot[] = [];
  current: UndoSnapshot;
  private lastKind: EditKind | null = null;
  private lastPushAt = 0;

  constructor(initial: UndoSnapshot) {
    this.current = initial;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }
  get depth(): number {
    return this.past.length;
  }

  /** 切換課程/載入新題目：清空歷史，避免復原到上一題程式。 */
  reset(snapshot: UndoSnapshot): void {
    this.past = [];
    this.future = [];
    this.current = snapshot;
    this.lastKind = null;
    this.lastPushAt = 0;
  }

  push(next: UndoSnapshot, kind: EditKind, now: number = Date.now()): void {
    if (next.value === this.current.value) {
      this.current = next;
      return;
    }
    const coalesce =
      kind !== "discrete" &&
      kind === this.lastKind &&
      now - this.lastPushAt < UNDO_COALESCE_MS &&
      this.past.length > 0;
    if (!coalesce) {
      this.past.push(this.current);
      if (this.past.length > UNDO_HISTORY_LIMIT) this.past.shift();
    }
    this.future = [];
    this.current = next;
    this.lastKind = kind;
    this.lastPushAt = now;
  }

  undo(): UndoSnapshot | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(this.current);
    this.current = prev;
    this.lastKind = null;
    this.lastPushAt = 0;
    return prev;
  }

  redo(): UndoSnapshot | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(this.current);
    this.current = next;
    this.lastKind = null;
    this.lastPushAt = 0;
    return next;
  }
}

export interface UndoShortcutEvent {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
}

function composing(e: UndoShortcutEvent): boolean {
  return Boolean(
    e.isComposing || e.nativeEvent?.isComposing || e.keyCode === 229 || e.nativeEvent?.keyCode === 229,
  );
}

/** Ctrl+Z / Cmd+Z（不含 Shift）。IME 組字中不攔截，讓輸入法自己處理。 */
export function isUndoShortcut(e: UndoShortcutEvent): boolean {
  if (composing(e) || e.altKey) return false;
  if (!e.ctrlKey && !e.metaKey) return false;
  return e.key.toLowerCase() === "z" && !e.shiftKey;
}

/** Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y。 */
export function isRedoShortcut(e: UndoShortcutEvent): boolean {
  if (composing(e) || e.altKey) return false;
  if (!e.ctrlKey && !e.metaKey) return false;
  const key = e.key.toLowerCase();
  return (key === "z" && Boolean(e.shiftKey)) || key === "y";
}

export const UNDO_SHORTCUT_HINT = "Ctrl+Z 復原 · Ctrl+Shift+Z 重做（Mac：Cmd+Z / Cmd+Shift+Z）";
