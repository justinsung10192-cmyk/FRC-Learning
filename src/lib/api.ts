// 唯一 API 出口：所有對 Cloudflare Worker 的呼叫都走這裡。
// base：VITE_API_BASE（未設時預設正式 Worker 網址；本機開發建議留空，
// 走 vite.config.ts 的 /api proxy → http://localhost:8787）。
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
  // 未設 VITE_API_BASE 時用相對路徑，讓本機 Vite proxy 接手（/api → :8787）。
  if (!RAW_BASE?.trim()) return path;
  return `${API_BASE.replace(/\/+$/, "")}${path}`;
}

async function handleResponse<T>(res: Response): Promise<T> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // 無 JSON 內容時視為空物件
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
