// 程式編輯器 Tab 縮排純邏輯（2026-12-17 夜間稽核）。
// 舊行為：Tab 無條件把選取範圍換成兩個空白——選了多行按 Tab 想縮排，
// 選取的程式碼會整段被刪掉（只剩 Ctrl+Z 救）；Shift+Tab 也插入空白而非
// 取消縮排；且 Tab/Shift+Tab 都被攔截，鍵盤使用者進了編輯器就 Tab 不出去
// （WCAG 2.1.2 無鍵盤陷阱）。本模組提供：
// - indentSelection：無選取在游標處插入兩空白（原行為）；有選取把選取
//   碰到的每一行整行縮排，選取範圍跟著平移、內容不遺失。
// - outdentSelection：Shift+Tab 移除每行開頭最多兩空白（或一個 Tab），
//   沒有可移除時回 null（不記歷史、不改內容）。
// - isTabFocusToggle：Ctrl+M 切換「Tab 移動焦點」模式（同 VS Code），
//   讓鍵盤使用者能離開編輯器。Mac 用 Ctrl（Cmd+M 是系統最小化視窗）。
// 純邏輯不碰 DOM，scripts/test-code-indent.mjs 直接測這支。

export interface IndentResult {
  value: string;
  selStart: number;
  selEnd: number;
}

export const INDENT_UNIT = "  ";

function lineStartOf(value: string, index: number): number {
  if (index <= 0) return 0;
  return value.lastIndexOf("\n", index - 1) + 1;
}

/**
 * 選取碰到的行區塊 [blockStart, blockEnd)。
 * 選取剛好結束在某行開頭（欄 0）時，該行不算被碰到（同 VS Code），
 * 所以區塊不含最後那個換行之後的空行開頭。
 */
function touchedBlock(value: string, start: number, end: number) {
  const blockStart = lineStartOf(value, start);
  // 選取結束在行首時最後一行不算碰到；其餘情況區塊延伸到最後一行的行尾，
  // 這樣游標停在行首/縮排中間按 Shift+Tab 也能取消該行縮排。
  const effectiveEnd = end > start && end > 0 && value[end - 1] === "\n" ? end - 1 : end;
  const nl = value.indexOf("\n", effectiveEnd);
  const blockEnd = nl === -1 ? value.length : nl;
  return { blockStart, blockEnd: Math.max(blockEnd, blockStart) };
}

export function indentSelection(
  value: string,
  selStart: number,
  selEnd: number,
): IndentResult {
  if (selStart === selEnd) {
    return {
      value: value.slice(0, selStart) + INDENT_UNIT + value.slice(selEnd),
      selStart: selStart + INDENT_UNIT.length,
      selEnd: selEnd + INDENT_UNIT.length,
    };
  }
  const { blockStart, blockEnd } = touchedBlock(value, selStart, selEnd);
  const block = value.slice(blockStart, blockEnd);
  const lines = block.split("\n");
  const indented = lines.map((line) => INDENT_UNIT + line).join("\n");
  return {
    value: value.slice(0, blockStart) + indented + value.slice(blockEnd),
    // 第一行縮排插在選取起點之前或之處，起點平移一單位仍指著原字元。
    selStart: selStart + INDENT_UNIT.length,
    selEnd: selEnd + INDENT_UNIT.length * lines.length,
  };
}

export function outdentSelection(
  value: string,
  selStart: number,
  selEnd: number,
): IndentResult | null {
  const { blockStart, blockEnd } = touchedBlock(value, selStart, selEnd);
  const block = value.slice(blockStart, blockEnd);
  const lines = block.split("\n");
  let removedFirst = 0;
  let removedTotal = 0;
  const outdented = lines.map((line, i) => {
    let remove = 0;
    if (line.startsWith("\t")) remove = 1;
    else if (line.startsWith(INDENT_UNIT)) remove = INDENT_UNIT.length;
    else if (line.startsWith(" ")) remove = 1;
    if (i === 0) removedFirst = remove;
    removedTotal += remove;
    return line.slice(remove);
  });
  if (removedTotal === 0) return null;
  const nextStart = Math.max(blockStart, selStart - removedFirst);
  return {
    value: value.slice(0, blockStart) + outdented.join("\n") + value.slice(blockEnd),
    selStart: nextStart,
    selEnd: Math.max(nextStart, selEnd - removedTotal),
  };
}

/** Ctrl+M：切換 Tab 是縮排還是移動焦點（鍵盤離開編輯器的出口）。 */
export function isTabFocusToggle(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): boolean {
  return e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "m";
}

export const TAB_HINT =
  "Tab 縮排 · Shift+Tab 取消縮排 · Ctrl+M 切換 Tab 移焦點（鍵盤離開編輯器）";
