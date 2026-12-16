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
  useRef,
  useState,
  type ReactNode,
} from "react";
import { apiGet, apiPost, getToken, setToken, TOKEN_KEY } from "@/lib/api";
import { normalizeFullWidthAscii } from "@/lib/input-normalize";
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

// 跨分頁登入同步（2026-12-17）：token/profile 存在 localStorage，api.ts
// 每次請求即時讀 token，但本 context 的 profile 只在掛載時載入。另一分頁
// 登出或換帳號登入（共用教室電腦常見）時，本分頁若不跟著更新，畫面仍
// 顯示舊身分、API 卻已用新身分執行，繳交/進度會記在與畫面不同的人名下。
// 以 storage 事件同步；快照比對避免兩分頁 refresh 互相觸發寫入迴圈。
interface AuthSnapshot {
  token: string | null;
  profileRaw: string | null;
}

function readAuthSnapshot(): AuthSnapshot {
  try {
    return { token: getToken(), profileRaw: localStorage.getItem(LS_KEY) };
  } catch {
    return { token: getToken(), profileRaw: null };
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
  // 本分頁最後一次確認的 token/profile 快照：storage 事件與快照相同代表
  // 是自己或另一分頁寫入的同一份資料，忽略以免 refresh 迴圈。
  const authSnapshotRef = useRef<AuthSnapshot | null>(null);
  if (authSnapshotRef.current === null) authSnapshotRef.current = readAuthSnapshot();
  const rememberAuthSnapshot = useCallback(() => {
    authSnapshotRef.current = readAuthSnapshot();
  }, []);

  const applyAuth = useCallback((res: AuthResult) => {
    setToken(res.token);
    storeProfileCache(res.profile);
    rememberAuthSnapshot();
    setProfile(res.profile);
    setDisabledReason(null);
    return res.profile;
  }, [rememberAuthSnapshot]);

  const clearAuth = useCallback(() => {
    setToken(null);
    storeProfileCache(null);
    rememberAuthSnapshot();
    setProfile(null);
  }, [rememberAuthSnapshot]);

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
      rememberAuthSnapshot();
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
  }, [clearAuth, rememberAuthSnapshot]);

  useEffect(() => {
    if (!getToken()) storeProfileCache(null);
    rememberAuthSnapshot();
    void refresh();
  }, [refresh, rememberAuthSnapshot]);

  // 跨分頁同步：storage 事件只在「其他」分頁觸發。token 消失（登出/清除）
  // 立即清畫面身分；token 換了（換帳號登入）先套快取再向後端驗證；
  // 只有 profile 快取變（另一分頁 refresh 後角色/姓名更新）只更新顯示、
  // 不再打 API，避免兩分頁互相觸發。key === null 代表 localStorage.clear()。
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== TOKEN_KEY && event.key !== LS_KEY) return;
      const prev = authSnapshotRef.current;
      const next = readAuthSnapshot();
      if (prev && prev.token === next.token && prev.profileRaw === next.profileRaw) return;
      authSnapshotRef.current = next;
      if (!next.token) {
        setProfile(null);
        setDisabledReason(null);
        setLoading(false);
        return;
      }
      setDisabledReason(null);
      const cached = loadStored();
      if (cached) {
        setProfile(cached);
      } else {
        // token 已寫入但 profile 快取尚未跟上：先進入確認中狀態，
        // 避免路由守衛在快取抵達前把人導去登入頁。
        setLoading(true);
        void refresh();
        return;
      }
      if (!prev || prev.token !== next.token) void refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiPost<AuthResult>("/api/auth/login", { email: normalizeFullWidthAscii(email).trim(), password });
    const p = applyAuth(res);
    await refresh();
    return loadStored() ?? p;
  }, [applyAuth, refresh]);

  const register = useCallback(async (email: string, name: string, password: string, teamKey?: string) => {
    const res = await apiPost<AuthResult>("/api/auth/register", {
      email: normalizeFullWidthAscii(email).trim(), name: name.trim(), password, teamKey: teamKey ? normalizeFullWidthAscii(teamKey).trim() || undefined : undefined,
    });
    const p = applyAuth(res);
    await refresh();
    return loadStored() ?? p;
  }, [applyAuth, refresh]);

  const upgrade = useCallback(async (email: string, code: string, password: string, name?: string) => {
    const res = await apiPost<AuthResult>("/api/auth/upgrade", {
      email: normalizeFullWidthAscii(email).trim(), code: normalizeFullWidthAscii(code).trim(), password, ...(name?.trim() ? { name: name.trim() } : {}),
    });
    const p = applyAuth(res);
    await refresh();
    return loadStored() ?? p;
  }, [applyAuth, refresh]);

  const resetPassword = useCallback(async (email: string, code: string, password: string) => {
    const res = await apiPost<AuthResult>("/api/auth/reset-password", {
      email: normalizeFullWidthAscii(email).trim(), code: normalizeFullWidthAscii(code).trim(), password,
    });
    const p = applyAuth(res);
    await refresh();
    return loadStored() ?? p;
  }, [applyAuth, refresh]);

  const requestCode = useCallback(async (email: string, purpose: CodePurpose) => {
    return apiPost<{ emailConfigured: boolean; sent?: boolean }>("/api/auth/request-code", {
      email: normalizeFullWidthAscii(email).trim(), purpose,
    });
  }, []);

  const bootstrapCode = useCallback(async (email: string, adminCode: string) => {
    const res = await apiPost<{ code: string }>("/api/auth/bootstrap-code", {
      email: normalizeFullWidthAscii(email).trim(), adminCode,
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
