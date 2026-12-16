// 使用者自備 Judge0（RapidAPI）金鑰：只存瀏覽器 localStorage（比照 AI
// 除錯金鑰模式），送出判題時經 X-Judge0-Key header 傳給 Worker 代打
// （隱藏測資只在後端），伺服器不儲存、不寫 log。未設定時走站方判題。
import { ApiError, apiPost } from "./api";

const LS_JUDGE_KEY = "frc.judgeKey";

export function getJudgeKey(): string {
  try {
    return localStorage.getItem(LS_JUDGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setJudgeKey(key: string) {
  try {
    if (key) localStorage.setItem(LS_JUDGE_KEY, key);
    else localStorage.removeItem(LS_JUDGE_KEY);
  } catch {
    /* ignore */
  }
}

export function hasJudgeKey(): boolean {
  return Boolean(getJudgeKey());
}

/** 金鑰相關錯誤（格式錯/失效/額度用完），介面據此顯示退回站方判題選項。 */
export function isJudgeKeyError(err: unknown): err is ApiError {
  return (
    err instanceof ApiError &&
    (err.code === "judge_key_format" ||
      err.code === "judge_key_invalid" ||
      err.code === "judge_key_quota")
  );
}

/**
 * 送出判題。useOwnKey=true 且已設定金鑰時帶 X-Judge0-Key；
 * 退回站方判題時傳 false（不帶金鑰，站方池/公開端點判）。
 */
export async function submitJudge<T>(problemId: string, code: string, useOwnKey = true): Promise<T> {
  const key = useOwnKey ? getJudgeKey() : "";
  return apiPost<T>(
    "/api/oj/submit",
    { problemId, code },
    key ? { "X-Judge0-Key": key } : undefined,
  );
}
