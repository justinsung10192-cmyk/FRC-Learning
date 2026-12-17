// 共用程式編輯器（2026-12-16）：等寬 textarea＋Tab 縮排＋Ctrl+Z 復原/
// Ctrl+Shift+Z・Ctrl+Y 重做＋畫面按鈕（手機可用）。歷史邏輯在 lib/code-undo。
// resetKey 改變（換課/換題）時清空歷史，避免復原到上一題程式；
// 外部改值（還原範本、載入進度）記為獨立一步，誤按還原可 Ctrl+Z 救回。
import { useEffect, useId, useRef, useState } from "react";
import {
  UNDO_SHORTCUT_HINT,
  UndoHistory,
  classifyEdit,
  isRedoShortcut,
  isUndoShortcut,
  type UndoSnapshot,
} from "@/lib/code-undo";
import { isSubmitShortcut } from "@/lib/submit-shortcut";
import {
  TAB_HINT,
  indentSelection,
  isTabFocusToggle,
  outdentSelection,
} from "@/lib/code-indent";

export function CodeEditor({
  value,
  onChange,
  rows = 16,
  label,
  readOnly = false,
  onSubmit,
  resetKey,
  placeholder,
  className = "w-full rounded-lg border bg-slate-900 p-3 font-mono text-base text-slate-100 md:text-sm",
  showToolbar = true,
}: {
  value: string;
  onChange?: (v: string) => void;
  rows?: number;
  label: string;
  readOnly?: boolean;
  /** Ctrl/Cmd+Enter 送出（與送出鈕等價，守衛在 onSubmit 內）。 */
  onSubmit?: () => void;
  /** 換課/換題識別：改變時清空復原歷史。 */
  resetKey?: string;
  placeholder?: string;
  className?: string;
  showToolbar?: boolean;
}) {
  const historyRef = useRef<UndoHistory | null>(null);
  if (!historyRef.current) {
    historyRef.current = new UndoHistory({ value, selStart: 0, selEnd: 0 });
  }
  const history = historyRef.current;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const prevResetKeyRef = useRef(resetKey);
  const pasteRef = useRef(false);
  const pendingSelectionRef = useRef<UndoSnapshot | null>(null);
  const [, setVersion] = useState(0);
  // Ctrl+M 切換：Tab 改為移動焦點，讓鍵盤使用者能離開編輯器（WCAG 2.1.2）。
  // 離開編輯器（blur）自動回復縮排模式，避免下次進來 Tab 行為不如預期。
  const [tabMovesFocus, setTabMovesFocus] = useState(false);
  const hintId = useId();
  const bump = () => setVersion((v) => v + 1);

  // 外部改值與換課處理。自己打字/undo 造成的值已等於 history.current，不重記。
  useEffect(() => {
    if (resetKey !== prevResetKeyRef.current) {
      prevResetKeyRef.current = resetKey;
      history.reset({ value, selStart: 0, selEnd: 0 });
      bump();
      return;
    }
    if (value !== history.current.value) {
      history.push({ value, selStart: 0, selEnd: 0 }, "discrete");
      bump();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, resetKey]);

  // undo/redo 後游標位置復原（等 React 把新值寫進 textarea 後再設選取範圍）。
  useEffect(() => {
    const pending = pendingSelectionRef.current;
    const el = textareaRef.current;
    if (!pending || !el || el.value !== pending.value) return;
    pendingSelectionRef.current = null;
    el.focus();
    const start = Math.min(pending.selStart, el.value.length);
    const end = Math.min(pending.selEnd, el.value.length);
    try {
      el.setSelectionRange(start, end);
    } catch {
      // 部分瀏覽器對未聚焦元素丟錯，忽略即可。
    }
  }, [value]);

  const applyHistory = (snapshot: UndoSnapshot | null) => {
    if (!snapshot || readOnly || !onChange) return;
    pendingSelectionRef.current = snapshot;
    onChange(snapshot.value);
    bump();
  };
  const doUndo = () => applyHistory(history.undo());
  const doRedo = () => applyHistory(history.redo());

  return (
    <div className="space-y-1">
      {showToolbar && !readOnly && onChange && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={doUndo}
            disabled={!history.canUndo}
            aria-label={`復原（${label}）`}
            className="min-h-11 rounded-lg border px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span aria-hidden="true">↩</span> 復原
          </button>
          <button
            type="button"
            onClick={doRedo}
            disabled={!history.canRedo}
            aria-label={`重做（${label}）`}
            className="min-h-11 rounded-lg border px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span aria-hidden="true">↪</span> 重做
          </button>
          <span id={hintId} className="text-xs text-slate-500 dark:text-slate-400">
            {UNDO_SHORTCUT_HINT} · {TAB_HINT}
            {tabMovesFocus ? "（目前 Tab 移焦點中，再按 Ctrl+M 回到縮排）" : ""}
          </span>
        </div>
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {tabMovesFocus
          ? "Tab 現在會移動焦點，可用 Tab 離開編輯器；再按 Ctrl+M 回到 Tab 縮排。"
          : ""}
      </span>
      <textarea
        ref={textareaRef}
        aria-describedby={showToolbar && !readOnly && onChange ? hintId : undefined}
        onBlur={() => setTabMovesFocus(false)}
        value={value}
        readOnly={readOnly}
        placeholder={placeholder}
        onPaste={() => {
          pasteRef.current = true;
        }}
        onChange={(e) => {
          if (!onChange) return;
          const el = e.currentTarget;
          const next: UndoSnapshot = {
            value: el.value,
            selStart: el.selectionStart ?? el.value.length,
            selEnd: el.selectionEnd ?? el.value.length,
          };
          const kind = pasteRef.current
            ? "discrete"
            : classifyEdit(history.current.value, next.value);
          pasteRef.current = false;
          history.push(next, kind);
          onChange(next.value);
          bump();
        }}
        onKeyDown={(e) => {
          if (!readOnly && onChange && isUndoShortcut(e)) {
            e.preventDefault();
            doUndo();
            return;
          }
          if (!readOnly && onChange && isRedoShortcut(e)) {
            e.preventDefault();
            doRedo();
            return;
          }
          if (onSubmit && !readOnly && isSubmitShortcut(e)) {
            e.preventDefault();
            onSubmit();
            return;
          }
          if (!readOnly && onChange && isTabFocusToggle(e)) {
            e.preventDefault();
            setTabMovesFocus((v) => !v);
            return;
          }
          if (e.key === "Tab" && !readOnly && onChange && !tabMovesFocus) {
            e.preventDefault();
            const el = e.currentTarget;
            const { selectionStart, selectionEnd } = el;
            // 有選取時整行縮排/取消縮排（舊版把選取換成兩空白會刪掉程式碼）；
            // Shift+Tab 取消縮排；無可取消時不改內容、不記歷史。
            const result = e.shiftKey
              ? outdentSelection(value, selectionStart, selectionEnd)
              : indentSelection(value, selectionStart, selectionEnd);
            if (!result) return;
            history.push(
              { value: result.value, selStart: result.selStart, selEnd: result.selEnd },
              "discrete",
            );
            pendingSelectionRef.current = {
              value: result.value,
              selStart: result.selStart,
              selEnd: result.selEnd,
            };
            onChange(result.value);
            bump();
          }
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        rows={rows}
        aria-label={label}
        className={className}
      />
    </div>
  );
}
