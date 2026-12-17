// 全站門鎖（2026-12-17）：開啟時全站先輸入門鎖密碼才可進入。
// 解鎖 token（Worker 簽名、24 小時）存 localStorage，API 呼叫以
// X-Site-Unlock header 攜帶（前端 frc7526.com 與 API workers.dev 跨網域，
// cookie 不保證送達；Worker 同時也會下簽名 cookie 作為輔助）。
import { API_BASE } from "./api";

export const SITE_UNLOCK_KEY = "frc.siteUnlock";

export function getSiteUnlockToken(): string | null {
  try { return localStorage.getItem(SITE_UNLOCK_KEY); } catch { return null; }
}

export function setSiteUnlockToken(token: string | null) {
  try {
    if (token) localStorage.setItem(SITE_UNLOCK_KEY, token);
    else localStorage.removeItem(SITE_UNLOCK_KEY);
  } catch { /* ignore */ }
}

export type SiteLockStatus = { locked: boolean; unlocked: boolean };

export async function fetchSiteLockStatus(): Promise<SiteLockStatus> {
  const token = getSiteUnlockToken();
  const res = await fetch(`${API_BASE.replace(/\/+$/, "")}/api/site-lock/status`, {
    headers: token ? { "X-Site-Unlock": token } : {},
    credentials: "include",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`門鎖狀態查詢失敗（HTTP ${res.status}）`);
  const data = (await res.json()) as Partial<SiteLockStatus>;
  return { locked: data.locked === true, unlocked: data.unlocked === true };
}

export async function unlockSite(password: string): Promise<void> {
  const res = await fetch(`${API_BASE.replace(/\/+$/, "")}/api/site-lock/unlock`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
    credentials: "include",
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await res.json().catch(() => null)) as
    | { ok?: boolean; unlockToken?: string; message?: string }
    | null;
  if (!res.ok || !data?.ok) {
    throw new Error(data?.message || `解鎖失敗（HTTP ${res.status}），請稍後再試。`);
  }
  if (data.unlockToken) setSiteUnlockToken(data.unlockToken);
}
