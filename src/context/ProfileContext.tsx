// 取代 B 的 AuthContext：A 的免密碼帳號（姓名＋Email）。
// localStorage key 沿用 A：frc.profile。
// login 一律以 POST /api/profiles 回傳的帳號為準（第一筆自動 admin；
// 已存在 Email 時 Worker 回傳既有帳號，等同登入）。

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { apiGet, apiPost } from "@/lib/api";
import type { Profile } from "@/lib/types";

const LS_KEY = "frc.profile";

function loadStored(): Profile | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

interface ProfileContextValue {
  profile: Profile | null;
  loading: boolean;
  /** 停用原因（停用帳號時 profile 為 null） */
  disabledReason: string | null;
  login: (name: string, email: string) => Promise<Profile>;
  logout: () => void;
  refresh: () => Promise<void>;
  isAdmin: boolean;
  canModerate: boolean;
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `p-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(() => loadStored());
  const [loading, setLoading] = useState(false);
  const [disabledReason, setDisabledReason] = useState<string | null>(null);

  // 以 GET /api/profiles 找自己、GET /api/team/members 找 teamRole 與 disabled，
  // 補齊登入時只有基本欄位的 profile。
  const refresh = useCallback(async () => {
    const stored = loadStored();
    if (!stored) {
      setProfile(null);
      return;
    }
    setLoading(true);
    try {
      const [profilesRes, membersRes] = await Promise.all([
        apiGet<{ profiles?: Profile[] } | Profile[]>("/api/profiles").catch(() => null),
        apiGet<{ members?: Profile[] } | Profile[]>("/api/team/members").catch(() => null),
      ]);
      const profiles = Array.isArray(profilesRes)
        ? profilesRes
        : (profilesRes?.profiles ?? []);
      const members = Array.isArray(membersRes)
        ? membersRes
        : (membersRes?.members ?? []);
      const me = profiles.find((p) => p.id === stored.id);
      const member = members.find((m) => m.id === stored.id);
      const merged: Profile = {
        ...stored,
        ...(me ?? {}),
        teamRole: member?.teamRole ?? (member as unknown as { team_role?: "officer" | null })?.team_role ?? stored.teamRole ?? null,
        student_id: member?.student_id ?? stored.student_id ?? null,
        avatar_url: member?.avatar_url ?? stored.avatar_url ?? null,
        disabled: member?.disabled ?? stored.disabled ?? false,
      };
      if (merged.disabled) {
        localStorage.removeItem(LS_KEY);
        setProfile(null);
        setDisabledReason("這個帳號已被管理者停用，請聯絡管理者。");
        return;
      }
      setDisabledReason(null);
      setProfile(merged);
      localStorage.setItem(LS_KEY, JSON.stringify(merged));
    } catch {
      // 後端連不上時沿用本機已存帳號（A 的離線備援精神），不把人登出。
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loadStored()) void refresh();
  }, [refresh]);

  const login = useCallback(
    async (name: string, email: string): Promise<Profile> => {
      const res = await apiPost<{ profile: Profile }>("/api/profiles", {
        id: newId(),
        name: name.trim(),
        email: email.trim(),
      });
      const created = res.profile;
      if (!created) throw new Error("建立帳號失敗，請稍後再試");
      localStorage.setItem(LS_KEY, JSON.stringify(created));
      setProfile(created);
      setDisabledReason(null);
      await refresh();
      const current = loadStored();
      if (!current) {
        // refresh 過程中發現停用
        throw new Error("這個帳號已被管理者停用，請聯絡管理者。");
      }
      return current;
    },
    [refresh],
  );

  const logout = useCallback(() => {
    localStorage.removeItem(LS_KEY);
    setProfile(null);
    setDisabledReason(null);
  }, []);

  const isAdmin = profile?.role === "admin";
  const canModerate = isAdmin || profile?.teamRole === "officer";

  return (
    <ProfileContext.Provider
      value={{ profile, loading, disabledReason, login, logout, refresh, isAdmin, canModerate }}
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
