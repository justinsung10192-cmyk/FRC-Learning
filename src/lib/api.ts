// 唯一 API 出口：所有對 Cloudflare Worker 的呼叫都走這裡。
// base：VITE_API_BASE 有設以它為準；未設時正式建置預設打正式 Worker 網址，
// 只有本機開發（import.meta.env.DEV）才用相對路徑走 vite.config.ts 的
// /api proxy → http://localhost:8787。正式站若用相對路徑，請求會被 Pages
// 的 SPA fallback 回傳 index.html，整個 API 會靜默失效（2026-12-11 事故）。
// 身分識別：Authorization: Bearer <session token>，token 存 localStorage frc.token；
// 401（token 失效）清掉登入狀態導向 /account；403 upgrade_required（舊帳號
// 尚無密碼）導向 /account 登入頁並以 ?notice=upgrade 顯示說明（Account 會讀取），
// 不再導向 Account 不認得的 ?mode=upgrade（2026-12-14 修功能死路）。

const RAW_BASE = import.meta.env.VITE_API_BASE as string | undefined;
export const API_BASE = (RAW_BASE ?? "").trim() || "https://frc-learning-api.frcteam7526.workers.dev";

export const TOKEN_KEY = "frc.token";
export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* ignore */ }
}

export class ApiError extends Error {
  status: number;
  code: string | null;
  /** 後端錯誤回應的完整 JSON（例如參考解未解鎖時的 failedAttempts）。 */
  data: unknown;
  constructor(message: string, status: number, code: string | null, data?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data ?? null;
  }
}

function handleAuthFailure(path: string, status: number, code: string | null) {
  if (path.startsWith("/api/auth/")) return;
  if (status === 401) {
    setToken(null);
    try { localStorage.removeItem("frc.profile"); } catch { /* ignore */ }
    if (window.location.pathname !== "/account") window.location.href = "/account";
  } else if (status === 403 && (code === "pending_approval" || code === "approval_rejected")) {
    if (window.location.pathname !== "/account") window.location.href = "/account";
  } else if (status === 403 && code === "upgrade_required") {
    if (window.location.pathname !== "/account") window.location.href = "/account?notice=upgrade";
  }
}

function resolveUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  // 只有本機開發且未設 VITE_API_BASE 時才用相對路徑，讓 Vite proxy 接手
  // （/api → :8787）；正式建置一律打 API_BASE（預設正式 Worker 網址）。
  if (import.meta.env.DEV && !RAW_BASE?.trim()) return path;
  return `${API_BASE.replace(/\/+$/, "")}${path}`;
}

async function handleResponse<T>(res: Response, path: string): Promise<T> {
  // Worker 所有端點都回 JSON；唯一非 JSON 是 OPTIONS 預檢的 204 空 body
  // （瀏覽器自行處理，前端 fetch 不會拿到），保留相容：成功且空 body 視為空物件。
  // 非 JSON 內容（例如誤打到 SPA fallback 拿回 index.html）必須丟出明確錯誤，
  // 不可靜默回傳 null，否則呼叫端會把「連錯地方」誤判成「伺服器未設定」。
  const text = await res.text();
  if (!text.trim()) {
    if (res.ok) return {} as T;
    throw new Error(`請求失敗（HTTP ${res.status}），請稍後再試`);
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`伺服器回應格式不正確（HTTP ${res.status}），請稍後再試`);
  }
  const body = (data ?? {}) as { ok?: boolean; error?: string; message?: string };
  if (!res.ok || body.ok === false) {
    const code = body.error && /^[a-z_]+$/.test(body.error) ? body.error : null;
    // 全站門鎖已開啟且本機解鎖失效：清 token 並通知門鎖畫面接手
    // （SiteLockGate 監聽 frc:site-locked 事件重新顯示密碼頁）。
    if (code === "site_locked") {
      try { localStorage.removeItem("frc.siteUnlock"); } catch { /* ignore */ }
      window.dispatchEvent(new Event("frc:site-locked"));
    }
    handleAuthFailure(path, res.status, code);
    throw new ApiError(body.message || body.error || `請求失敗（HTTP ${res.status}），請稍後再試`, res.status, code, data);
  }
  return data as T;
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  // 全站門鎖解鎖 token（見 lib/site-lock.ts；key 字串須一致）。
  try {
    const unlock = localStorage.getItem("frc.siteUnlock");
    if (unlock) headers["X-Site-Unlock"] = unlock;
  } catch { /* ignore */ }
  // 逾時保護（2026-12-14）：斷線/伺服器無回應時不要讓畫面無限轉圈，
  // 也把瀏覽器英文 TypeError 換成中文可行動訊息。OJ 判題最長約 30 秒，
  // 故上限放寬至 60 秒。
  let res: Response;
  try {
    res = await fetch(resolveUrl(path), {
      ...init, headers, signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new Error("連線逾時，請檢查網路後再試一次。");
    }
    throw new Error("無法連線到伺服器，請檢查網路後再試一次。");
  }
  return handleResponse<T>(res, path);
}

export async function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: "GET" });
}

export async function apiPost<T>(
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}), headers });
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "PUT", body: JSON.stringify(body ?? {}) });
}

export async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "PATCH", body: JSON.stringify(body ?? {}) });
}

export async function apiDelete<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "DELETE",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// Worker 回傳慣例是 { ok: true, <複數 key>: [...] }；整合階段若 Worker
// 改為直接回陣列，這裡也能接住。
export function asArray<T>(data: unknown, key: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const v = (data as Record<string, unknown>)[key];
    if (Array.isArray(v)) return v as T[];
  }
  return [];
}
