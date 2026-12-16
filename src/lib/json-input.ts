// 使用者輸入 JSON 的解析（2026-12-16）：格式錯誤時給中文可行動訊息，
// 不把瀏覽器英文 SyntaxError 原文 toast 給幹部；原始錯誤保留在
// console.error 供除錯。label 說明是哪個欄位/檔案，hint 說明怎麼修。

/** 從 SyntaxError 訊息擷取字元位置（各瀏覽器格式不一，抓不到就不顯示）。 */
function errorPosition(err: unknown): number | null {
  const msg = err instanceof Error ? err.message : String(err);
  const m = msg.match(/position (\d+)/i);
  return m ? Number(m[1]) : null;
}

/** 字元位置換算成第幾行第幾字（1 起算），讓幹部能直接找到出錯處。 */
function lineCol(text: string, pos: number): { line: number; col: number } {
  const upto = text.slice(0, Math.max(0, Math.min(pos, text.length)));
  const lines = upto.split("\n");
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

export function parseJsonInput<T>(text: string, label: string, hint: string): T {
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    console.error(`[${label}] JSON 解析失敗（原始錯誤供除錯）：`, err);
    const pos = errorPosition(err);
    const where = pos === null
      ? ""
      : `（約在第 ${lineCol(text, pos).line} 行第 ${lineCol(text, pos).col} 字附近）`;
    throw new Error(`${label}格式錯誤：不是有效的 JSON${where}。${hint}`);
  }
}
