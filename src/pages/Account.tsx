// 帳號頁：Email + 密碼登入/註冊。驗證碼功能暫時停用（2026-12-14），
// 註冊不需驗證碼；忘記密碼請聯絡管理者在後台重設。

import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LogIn, LogOut, ShieldCheck, UserRound, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { apiPost } from "@/lib/api";
import { changeMyPassword, updateMyName } from "@/lib/team-ops-api";
import {
  authErrorFieldId, fieldErrorProps, memberErrorFieldId, passwordChangeErrorFieldId,
} from "@/lib/form-errors";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/password-input";
import { Label } from "@/components/ui/label";
import { displayRoleOf, RoleBadge } from "@/components/role-badge";
import PublicProfileEditor from "@/components/PublicProfileEditor";
import { fetchMyPublicProfile, saveMyPublicProfile, type MyPublicProfile } from "@/lib/public-profile-api";
import { normalizeFullWidthAscii } from "@/lib/input-normalize";

type Mode = "login" | "register";

export default function Account() {
  const { profile, loading, login, register, logout, refresh, disabledReason } = useProfile();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>(() => (searchParams.get("mode") === "register" ? "register" : "login"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [teamKey, setTeamKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [studentId, setStudentId] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [savingMember, setSavingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPassword2, setNewPassword2] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [publicProfile, setPublicProfile] = useState<MyPublicProfile | null>(null);
  useEffect(() => {
    if (!profile || (profile.approval_status && profile.approval_status !== "approved")) return;
    let cancelled = false;
    fetchMyPublicProfile().then((p) => { if (!cancelled) setPublicProfile(p); }).catch(() => {});
    return () => { cancelled = true; };
  }, [profile?.id, profile?.approval_status]);

  // 學號/頭像欄位以目前值初始化（2026-12-14 修復：舊版欄位初始為空、
  // 只以 placeholder 顯示現值，只改一項送出會把另一項清掉）。
  useEffect(() => {
    setStudentId(profile?.student_id ?? "");
    setAvatarUrl(profile?.avatar_url ?? "");
    setDisplayName(profile?.name ?? "");
    // 只在換帳號時同步，避免 refresh 覆蓋正在輸入的內容。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword("");
    setPassword2("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") {
        await login(email, password);
        toast.success("已登入");
      } else {
        if (!name.trim()) throw new Error("請輸入姓名");
        if (password.length < 8) throw new Error("密碼至少需要 8 個字");
        if (password !== password2) throw new Error("兩次輸入的密碼不一致");
        if (!teamKey.trim()) throw new Error("請輸入加入金鑰（向管理者取得）");
        await register(email, name, password, teamKey);
        toast.success("註冊完成，已登入");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "操作失敗，請稍後再試";
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleMemberSubmit(e: FormEvent) {
    e.preventDefault();
    if (!profile || savingMember) return;
    setSavingMember(true);
    setMemberError(null);
    try {
      await apiPost(`/api/team/members/${encodeURIComponent(profile.id)}/student-id`, {
        studentId: studentId.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
      });
      await refresh();
      toast.success("已更新學號與頭像");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "更新失敗，請稍後再試";
      setMemberError(msg);
    } finally {
      setSavingMember(false);
    }
  }

  async function handleNameSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingName) return;
    if (!displayName.trim()) { setNameError("姓名不可空白"); return; }
    setSavingName(true);
    setNameError(null);
    try {
      await updateMyName(displayName.trim());
      await refresh();
      toast.success("已更新姓名");
    } catch (err) {
      setNameError(err instanceof Error ? err.message : "更新失敗，請稍後再試");
    } finally {
      setSavingName(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingPassword) return;
    if (newPassword.length < 8) { setPasswordError("新密碼至少需要 8 個字"); return; }
    if (newPassword !== newPassword2) { setPasswordError("兩次輸入的新密碼不一致"); return; }
    setSavingPassword(true);
    setPasswordError(null);
    try {
      const res = await changeMyPassword(currentPassword, newPassword);
      setCurrentPassword(""); setNewPassword(""); setNewPassword2("");
      toast.success(
        res.revokedSessions > 0
          ? `密碼已變更，其他 ${res.revokedSessions} 個裝置已登出`
          : "密碼已變更",
      );
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "變更失敗，請稍後再試");
    } finally {
      setSavingPassword(false);
    }
  }

  // 表單錯誤 ↔ 欄位關聯（aria-invalid/aria-describedby）：依文案判定出錯欄位，
  // 判定不出時只靠錯誤訊息本身的 role="alert"，不硬掛欄位。
  const authInvalid = authErrorFieldId(error);
  const memberInvalid = memberErrorFieldId(memberError);
  const passwordInvalid = passwordChangeErrorFieldId(passwordError);

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-dvh items-center justify-center bg-background px-4 py-10 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <img src="/team-logo.png" alt="FRC Team 7526 隊徽" width={88} height={88} decoding="async"
            className="mx-auto mb-3 h-[5.5rem] w-[5.5rem] rounded-full bg-white object-contain ring-1 ring-border" />
          <h1 className="text-2xl font-black tracking-tight">FRC 7526 隊務與技能主線教學</h1>
          <p className="mt-1 text-sm text-muted-foreground">隊務管理與 FRC 程式教學平台</p>
          <Link to="/" className="mt-2 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">← 回官方網站</Link>
        </div>

        {loading && !profile ? (
          <Card className="rounded-2xl">
            <CardContent className="flex flex-col items-center gap-3 p-8">
              <div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p role="status" aria-busy="true" className="text-sm text-muted-foreground">確認登入狀態中…</p>
            </CardContent>
          </Card>
        ) : (
          <>
        {searchParams.get("notice") === "upgrade" && !profile && (
          <Card className="rounded-2xl border-amber-300">
            <CardContent className="p-4 text-sm">
              你的舊帳號尚未設定密碼，無法直接登入。請切換到「註冊新帳號」，用原
              Email 設定新密碼並輸入管理者提供的加入金鑰，即可啟用帳號；有問題請聯絡管理者。
            </CardContent>
          </Card>
        )}

        {disabledReason && (
          <Card className="rounded-2xl border-destructive/50">
            <CardContent className="p-4 text-sm text-destructive">{disabledReason}</CardContent>
          </Card>
        )}

        {profile && profile.approval_status && profile.approval_status !== "approved" ? (
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle as="h2" className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                帳號尚未啟用
              </CardTitle>
              <CardDescription>
請登出後用原 Email、原密碼與管理者提供的加入金鑰重新註冊，即可啟用帳號。
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <p className="font-bold">{profile.name}</p>
                <p className="text-sm text-muted-foreground">{profile.email}</p>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 rounded-xl" onClick={() => void refresh().then(() => toast.success("已重新檢查帳號狀態"))}>
                  重新檢查狀態
                </Button>
                <Button variant="outline" className="rounded-xl" onClick={() => void logout()}>
                  <LogOut className="mr-2 h-4 w-4" />
                  登出
                </Button>
              </div>
              <Button asChild variant="ghost" className="w-full rounded-xl">
                <Link to="/">回官方網站</Link>
              </Button>
            </CardContent>
          </Card>
        ) : profile ? (
          <>
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle as="h2" className="flex items-center gap-2">
                  <UserRound className="h-5 w-5 text-primary" />
                  已登入
                </CardTitle>
                <CardDescription>目前使用的帳號</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1">
                  <p className="font-bold">{profile.name}</p>
                  <p className="text-sm text-muted-foreground">{profile.email}</p>
                  <div className="pt-1">
                    <RoleBadge role={displayRoleOf(profile)} />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button asChild className="flex-1 rounded-xl">
                    <Link to="/dashboard">進入隊員平台</Link>
                  </Button>
                  <Button variant="outline" className="rounded-xl" onClick={() => void logout()}>
                    <LogOut className="mr-2 h-4 w-4" />
                    登出
                  </Button>
                </div>
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle as="h2">個人資料</CardTitle>
                <CardDescription>
                  顯示姓名會出現在排行榜、簽到與公告作者等地方；Email 是登入帳號，如需更換請聯絡管理者。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleNameSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="account-display-name">姓名</Label>
                    <Input id="account-display-name" autoComplete="name" required maxLength={100}
                      {...fieldErrorProps(nameError, "account-name-error", "account-display-name", nameError ? "account-display-name" : null)}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="rounded-xl" />
                  </div>
                  {nameError && <p id="account-name-error" role="alert" className="text-sm text-destructive">{nameError}</p>}
                  <Button type="submit" aria-busy={savingName} className="w-full rounded-xl"
                    disabled={savingName || !displayName.trim() || displayName.trim() === (profile.name ?? "")}>
                    {savingName ? "儲存中…" : "儲存姓名"}
                  </Button>
                </form>
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle as="h2">學號與頭像</CardTitle>
                <CardDescription>
                  隊務用的學號與頭像網址，管理者可在帳號管理看到；留空表示清除。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleMemberSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="account-student-id">學號</Label>
                    <Input
                      id="account-student-id" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                      {...fieldErrorProps(memberError, "account-member-error", "account-student-id", memberInvalid)}
                      placeholder="例如：110123"
                      value={studentId}
                      onChange={(e) => setStudentId(normalizeFullWidthAscii(e.target.value))}
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="account-avatar-url">頭像網址</Label>
                    <Input
                      id="account-avatar-url" name="avatar-url" autoComplete="photo" inputMode="url"
                      {...fieldErrorProps(memberError, "account-member-error", "account-avatar-url", memberInvalid)}
                      type="url"
                      placeholder="https://…"
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(normalizeFullWidthAscii(e.target.value))}
                      className="rounded-xl"
                    />
                  </div>
                  {memberError && <p id="account-member-error" role="alert" className="text-sm text-destructive">{memberError}</p>}
                  <Button type="submit" aria-busy={savingMember} className="w-full rounded-xl" disabled={savingMember}>
                    {savingMember ? "儲存中…" : "儲存學號與頭像"}
                  </Button>
                </form>
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle as="h2">公開個人資料頁</CardTitle>
                <CardDescription>
                  設定出現在官網隊員區的公開資料（社群、照片、自介、分組、幹部職稱）。
                  預設不公開，你開啟後才會顯示，可隨時關閉。
                </CardDescription>
              </CardHeader>
              <CardContent>
                {publicProfile
                  ? <PublicProfileEditor initial={publicProfile} nameLabel="公開顯示名稱"
                      onSave={async (p) => { await saveMyPublicProfile(p); setPublicProfile(p); }} />
                  : <p role="status" aria-busy="true" className="text-sm text-muted-foreground">載入中…</p>}
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle as="h2">變更密碼</CardTitle>
                <CardDescription>
                  需輸入目前密碼；變更後其他裝置會被登出，這台裝置保持登入。忘記目前密碼請聯絡管理者在後台重設。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="account-current-password">目前密碼</Label>
                    <PasswordInput toggleLabel="目前密碼" id="account-current-password" required
                      {...fieldErrorProps(passwordError, "account-password-change-error", "account-current-password", passwordInvalid)}
                      autoComplete="current-password" value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="rounded-xl" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="account-new-password">新密碼（至少 8 個字）</Label>
                    <PasswordInput toggleLabel="新密碼" id="account-new-password" required
                      {...fieldErrorProps(passwordError, "account-password-change-error", "account-new-password", passwordInvalid)}
                      autoComplete="new-password" value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="rounded-xl" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="account-new-password2">再次輸入新密碼</Label>
                    <PasswordInput toggleLabel="再次輸入的新密碼" id="account-new-password2" required enterKeyHint="done"
                      {...fieldErrorProps(passwordError, "account-password-change-error", "account-new-password2", passwordInvalid)}
                      autoComplete="new-password" value={newPassword2}
                      onChange={(e) => setNewPassword2(e.target.value)}
                      className="rounded-xl" />
                  </div>
                  {passwordError && <p id="account-password-change-error" role="alert" className="text-sm text-destructive">{passwordError}</p>}
                  <Button type="submit" aria-busy={savingPassword} className="w-full rounded-xl"
                    disabled={savingPassword || !currentPassword || !newPassword || !newPassword2}>
                    {savingPassword ? "變更中…" : "變更密碼"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </>
        ) : (
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle as="h2" className="flex items-center gap-2">
                {mode === "login" ? <LogIn className="h-5 w-5 text-primary" /> : <UserPlus className="h-5 w-5 text-primary" />}
                {mode === "login" ? "登入" : "註冊新帳號"}
              </CardTitle>
              <CardDescription>
                {mode === "login"
                  ? "使用 Email 與密碼登入。忘記密碼請聯絡管理者在後台重設。"
                  : "填姓名、Email、密碼與管理者提供的加入金鑰即可註冊並直接啟用。"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="account-name">姓名</Label>
                    <Input id="account-name" autoComplete="name"
                      {...fieldErrorProps(error, "account-auth-error", "account-name", authInvalid)} placeholder="例如：王小明" value={name}
                      onChange={(e) => setName(e.target.value)} className="rounded-xl" />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="account-email">Email</Label>
                  <Input id="account-email" type="email" autoComplete="email" required
                    {...fieldErrorProps(error, "account-auth-error", "account-email", authInvalid)}
                    autoFocus={mode === "login" && typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches}
                    placeholder="例如：name@example.com" value={email}
                    onChange={(e) => setEmail(normalizeFullWidthAscii(e.target.value))} className="rounded-xl" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-password">{mode === "login" ? "密碼" : "設定密碼（至少 8 個字）"}</Label>
                  <PasswordInput key={mode} toggleLabel={mode === "login" ? "密碼" : "設定密碼"} id="account-password" required
                    {...fieldErrorProps(error, "account-auth-error", "account-password", authInvalid)}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    enterKeyHint={mode === "login" ? "go" : undefined}
                    value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-xl" />
                </div>
                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="account-password2">再次輸入密碼</Label>
                    <PasswordInput toggleLabel="再次輸入的密碼" id="account-password2" required autoComplete="new-password"
                      {...fieldErrorProps(error, "account-auth-error", "account-password2", authInvalid)}
                      value={password2} onChange={(e) => setPassword2(e.target.value)} className="rounded-xl" />
                  </div>
                )}
                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="account-team-key">加入金鑰（必填，向管理者取得）</Label>
                    <Input id="account-team-key" required
                      {...fieldErrorProps(error, "account-auth-error", "account-team-key", authInvalid)} placeholder="輸入團隊加入金鑰" value={teamKey}
                      onChange={(e) => setTeamKey(normalizeFullWidthAscii(e.target.value))} className="rounded-xl" autoComplete="off" enterKeyHint="go" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                  </div>
                )}
                {error && <p id="account-auth-error" role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" aria-busy={busy} className="w-full rounded-xl" disabled={busy}>
                  <LogIn className="mr-2 h-4 w-4" />
                  {busy ? "處理中…" : mode === "login" ? "登入" : "完成註冊"}
                </Button>
              </form>
              <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
                {mode !== "login" && (
                  <button type="button" className="min-h-11 rounded-lg px-2 text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => switchMode("login")}>回到登入</button>
                )}
                {mode !== "register" && (
                  <button type="button" className="min-h-11 rounded-lg px-2 text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => switchMode("register")}>註冊新帳號</button>
                )}
              </div>
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-muted p-3 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                註冊需輸入管理者提供的加入金鑰；忘記密碼請聯絡管理者重設。
              </p>
            </CardContent>
          </Card>
        )}
          </>
        )}
      </div>
    </main>
  );
}
