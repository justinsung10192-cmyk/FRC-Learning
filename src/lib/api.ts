// 唯一 API 出口：所有對 Cloudflare Worker 的呼叫都走這裡。
// base：VITE_API_BASE 有設以它為準；未設時正式建置預設打正式 Worker 網址，
// 只有本機開發（import.meta.env.DEV）才用相對路徑走 vite.config.ts 的
// /api proxy → http://localhost:8787。正式站若用相對路徑，請求會被 Pages
// 的 SPA fallback 回傳 index.html，整個 API 會靜默失效（2026-12-11 事故）。
// 身分識別：X-Profile-Id 表頭，取自 localStorage 的 frc.profile（A 的 key）。
// 注意：X-Profile-Id 可被偽造，僅供小班內部使用，無真正鑑權。

const RAW_BASE = import.meta.env.VITE_API_BASE as string | undefined;
export const API_BASE = (RAW_BASE ?? "").trim() || "https://frc-learning-api.justinsung1019-2.workers.dev";

function profileId(): string | null {
  try {
    const raw = localStorage.getItem("frc.profile");
    if (!raw) return null;
    const p = JSON.parse(raw) as { id?: string };
    return p?.id ?? null;
  } catch {
    return null;
  }
}

function resolveUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  // 只有本機開發且未設 VITE_API_BASE 時才用相對路徑，讓 Vite proxy 接手
  // （/api → :8787）；正式建置一律打 API_BASE（預設正式 Worker 網址）。
  if (import.meta.env.DEV && !RAW_BASE?.trim()) return path;
  return `${API_BASE.replace(/\/+$/, "")}${path}`;
}

async function handleResponse<T>(res: Response): Promise<T> {
  // Worker 所有端點都回 JSON；唯一非 JSON 是 OPTIONS 預檢的 204 空 body
  // （瀏覽器自行處理，前端 fetch 不會拿到），保留相容：成功且空 body 視為空物件。
  // 非 JSON 內容（例如誤打到 SPA fallback 拿回 index.html）必須丟出明確錯誤，
  // 不可靜默回傳 null，否則呼叫端會把「連錯地方」誤判成「伺服器未設定」。
  const text = await res.text();
  if (!text.trim()) {
    if (res.ok) return {} as T;
    throw new Error(`請求失敗（HTTP ${res.status}）`);
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`伺服器回應格式不正確（HTTP ${res.status}），請稍後再試`);
  }
  const body = (data ?? {}) as { ok?: boolean; error?: string };
  if (!res.ok || body.ok === false) {
    throw new Error(body.error || `請求失敗（HTTP ${res.status}）`);
  }
  return data as T;
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  const id = profileId();
  if (id) headers["X-Profile-Id"] = id;
  const res = await fetch(resolveUrl(path), { ...init, headers });
  return handleResponse<T>(res);
}

export async function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: "GET" });
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: "PUT", body: JSON.stringify(body ?? {}) });
}

export async function apiDelete<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "DELETE",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// multipart 上傳（Drive 上傳用）：不設 Content-Type，讓瀏覽器自動帶 boundary。
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  const headers: Record<string, string> = {};
  const id = profileId();
  if (id) headers["X-Profile-Id"] = id;
  const res = await fetch(resolveUrl(path), { method: "POST", headers, body: form });
  return handleResponse<T>(res);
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
