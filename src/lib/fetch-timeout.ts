// 直連 fetch 的逾時保護（2026-12-16）：lib/api.ts 的 Worker 請求已有
// 60 秒 AbortSignal.timeout＋中文逾時/離線訊息，但不走 api.ts 的直連
// fetch（公開 season-calendar、GitHub API、Drive 取消 session）原本
// 無逾時，斷線/對方無回應時畫面會無限轉圈或掛著連線。本 helper 統一
// 補上逾時與中文錯誤訊息（預設文案與 api.ts 一致），呼叫端既有的
// HTTP 狀態錯誤處理與回傳型別語意不變：逾時/離線仍以 Error 拋出，
// 由呼叫端照原本方式顯示或吞掉（如公開日曆失敗回空陣列）。

/** 公開唯讀請求（官網/後台讀 season-calendar）：失敗本來就回空陣列，
 *  不該讓畫面等太久，15 秒。 */
export const PUBLIC_READ_TIMEOUT_MS = 15_000;
/** GitHub API 唯讀請求（分支/檔案樹/檔案內容）：遞迴檔案樹與較大
 *  檔案內容可能較慢，30 秒。 */
export const GITHUB_TIMEOUT_MS = 30_000;
/** best-effort 通知（如取消 Drive 上傳 session）：不等結果，
 *  10 秒後放棄掛著的連線。 */
export const BEST_EFFORT_TIMEOUT_MS = 10_000;

export interface FetchTimeoutMessages {
  timeout?: string;
  offline?: string;
}

const DEFAULT_TIMEOUT_MESSAGE = "連線逾時，請檢查網路後再試一次。";
const DEFAULT_OFFLINE_MESSAGE = "無法連線到伺服器，請檢查網路後再試一次。";

/**
 * 帶逾時的 fetch。逾時拋中文「連線逾時…」、連不上拋中文「無法連線…」
 * （可由 messages 客製對象，如 GitHub）；呼叫端自己的 AbortSignal
 * 觸發的 AbortError 原樣拋出，不誤標為逾時/離線。fetchImpl 供測試注入。
 */
export async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs: number = PUBLIC_READ_TIMEOUT_MS,
  messages: FetchTimeoutMessages = {},
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = init.signal
    ? typeof AbortSignal.any === "function"
      ? AbortSignal.any([init.signal, timeoutSignal])
      : init.signal
    : timeoutSignal;
  try {
    return await fetchImpl(input, { ...init, signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new Error(messages.timeout ?? DEFAULT_TIMEOUT_MESSAGE);
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      // 呼叫端主動取消（或逾時訊號以 AbortError 呈現的舊實作）：
      // 若逾時訊號已觸發而呼叫端訊號未觸發，仍歸類為逾時。
      if (timeoutSignal.aborted && !init.signal?.aborted) {
        throw new Error(messages.timeout ?? DEFAULT_TIMEOUT_MESSAGE);
      }
      throw err;
    }
    throw new Error(messages.offline ?? DEFAULT_OFFLINE_MESSAGE);
  }
}
