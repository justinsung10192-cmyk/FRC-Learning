// 程式/文字送出區共用快捷鍵（2026-12-15 持續優化）：
// Ctrl+Enter（Mac Cmd+Enter）在編輯區內直接送出，與按送出鈕等價。
// 只綁在明確的送出編輯區（判題/驗收/AI 除錯/作業繳交/簽核說明），
// 一般表單欄位不綁，避免誤觸；IME 組字中（注音選字）不觸發。

export const SUBMIT_SHORTCUT_HINT = "Ctrl+Enter（Mac：Cmd+Enter）也可送出";

export interface SubmitShortcutEvent {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
}

/** 是否為送出快捷鍵：Ctrl 或 Cmd + Enter，且非 Alt 組合、非 IME 組字中。 */
export function isSubmitShortcut(e: SubmitShortcutEvent): boolean {
  if (e.key !== "Enter") return false;
  if (!e.ctrlKey && !e.metaKey) return false;
  if (e.altKey) return false;
  if (e.isComposing || e.nativeEvent?.isComposing) return false;
  if (e.keyCode === 229 || e.nativeEvent?.keyCode === 229) return false;
  return true;
}

/**
 * 產生 textarea onKeyDown：命中快捷鍵時 preventDefault 並呼叫 onSubmit。
 * onSubmit 內部仍須有自己的忙碌/條件守衛（與按鈕 disabled 條件一致），
 * 快捷鍵不繞過任何送出檢查。
 */
export function submitShortcutHandler<E extends SubmitShortcutEvent & { preventDefault: () => void }>(
  onSubmit: () => void,
): (e: E) => void {
  return (e) => {
    if (!isSubmitShortcut(e)) return;
    e.preventDefault();
    onSubmit();
  };
}
