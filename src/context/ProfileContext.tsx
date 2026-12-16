// 登入狀態：Email + 密碼登入/註冊（註冊需加入金鑰，第一位註冊者自動成為
// 管理者），session token 存 localStorage frc.token，profile 快取存
// frc.profile（僅顯示用，身分以 token 為準，後端逐請求驗證）。
// Email 驗證碼功能自 2026-12-14 起暫停用（無寄信網域）：下方 upgrade /
// resetPassword / requestCode / bootstrapCode 四方法保留休眠、目前無任何
// UI 呼叫；恢復條件＝後端設好寄信網域並開啟 EMAIL_CODE_ENABLED，且
// Account 頁重新接上對應表單後才可啟用，勿在未恢復前從 UI 呼叫。

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { apiGet, apiPost, getToken, setToken } from "@/lib/api";
import type { Profile } from "@/lib/types";

const LS_KEY = "frc.profile";

// profile 快取僅供顯示：本機儲存不可用（無痕模式/空間不足）時靜默略過，
// 不得讓登入/登出流程因快取寫入失敗而中斷（token 本身由 api.ts 守衛）。
function storeProfileCache(profile: Profile | null) {
  try {
    if (profile) localStorage.setItem(LS_KEY, JSON.stringify(profile));
    else localStorage.removeItem(LS_KEY);
  } catch {
    // 忽略：身分以 token 與後端驗證為準。
  }
}

function loadStored(): Profile | null {
  try {
    if (!getToken()) return null;
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

export type CodePurpose = "register" | "reset" | "upgrade";

interface AuthResult {
  token: string;
  profile: Profile;
}

interface ProfileContextValue {
  profile: Profile | null;
  loading: boolean;
  disabledReason: string | null;
  login: (email: string, password: string) => Promise<Profile>;
  register: (email: string, name: string, password: string, teamKey?: string) => Promise<Profile>;
  // 以下四個驗證碼方法暫停用（休眠保留，恢復條件見檔頭註解）。
  upgrade: (email: string, code: string, password: string, name?: string) => Promise<Profile>;
  resetPassword: (email: string, code: string, password: string) => Promise<Profile>;
  requestCode: (email: string, purpose: CodePurpose) => Promise<{ emailConfigured: boolean; sent?: boolean }>;
  bootstrapCode: (email: string, adminCode: string) => Promise<string>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  isAdmin: boolean;
  canModerate: boolean;
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(() => loadStored());
  const [loading, setLoading] = useState<boolean>(() => !!getToken());
  const [disabledReason, setDisabledReason] = useState<string | null>(null);

  const applyAuth = useCallback((res: AuthResult) => {
    setToken(res.token);
    storeProfileCache(res.profile);
    setProfile(res.profile);
    setDisabledReason(null);
    return res.profile;
  }, []);

  const clearAuth = useCallback(() => {
    setToken(null);
    storeProfileCache(null);
    setProfile(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiGet<{ profile: Profile }>("/api/auth/me");
      setProfile(res.profile);
      storeProfileCache(res.profile);
      setDisabledReason(null);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401 || status === 403) {
        const code = (err as { code?: string | null }).code;
        if (status === 403 && code !== "upgrade_required") {
          setDisabledReason(err instanceof Error ? err.message : "這個帳號已被停用。");
        }
        clearAuth();
      }
      // 其他錯誤（離線等）沿用本機快取，不把人登出。
    } finally {
      setLoading(false);
    }
  }, [clearAuth]);

  useEffect(() => {
    if (!getToken()) storeProfileCache(null);
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiPost<AuthResult>("/api/auth/login", { email: email.trim(), password });
    const p = applyAuth(res);
    await refresh();
    return loadStored() ?? p;
  }, [applyAuth, refresh]);

  const register = useCallback(async (email: string, name: string, password: string, teamKey?: string) => {
    const res = await apiPost<AuthResult>("/api/auth/register", {
      email: email.trim(), name: name.trim(), password, teamKey: teamKey?.trim() || undefined,
    });
    const p = applyAuth(res);
    await refresh();
    return loadStored() ?? p;
  }, [applyAuth, refresh]);

  const upgrade = useCallback(async (email: string, code: string, password: string, name?: string) => {
    const res = await apiPost<AuthResult>("/api/auth/upgrade", {
      email: email.trim(), code: code.trim(), password, ...(name?.trim() ? { name: name.trim() } : {}),
    });
    const p = applyAuth(res);
    await refresh();
    return loadStored() ?? p;
  }, [applyAuth, refresh]);

  const resetPassword = useCallback(async (email: string, code: string, password: string) => {
    const res = await apiPost<AuthResult>("/api/auth/reset-password", {
      email: email.trim(), code: code.trim(), password,
    });
    const p = applyAuth(res);
    await refresh();
    return loadStored() ?? p;
  }, [applyAuth, refresh]);

  const requestCode = useCallback(async (email: string, purpose: CodePurpose) => {
    return apiPost<{ emailConfigured: boolean; sent?: boolean }>("/api/auth/request-code", {
      email: email.trim(), purpose,
    });
  }, []);

  const bootstrapCode = useCallback(async (email: string, adminCode: string) => {
    const res = await apiPost<{ code: string }>("/api/auth/bootstrap-code", {
      email: email.trim(), adminCode,
    });
    return res.code;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiPost("/api/auth/logout", {});
    } catch {
      // 後端連不上也照樣清本機狀態。
    }
    clearAuth();
    setDisabledReason(null);
  }, [clearAuth]);

  const isAdmin = profile?.role === "admin";
  const canModerate = isAdmin || profile?.teamRole === "officer";

  return (
    <ProfileContext.Provider
      value={{
        profile, loading, disabledReason, login, register, upgrade, resetPassword,
        requestCode, bootstrapCode, logout, refresh, isAdmin, canModerate,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used within ProfileProvider");
  return ctx;
}
