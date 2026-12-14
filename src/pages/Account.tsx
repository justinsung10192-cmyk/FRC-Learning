// 帳號頁：Email + 密碼登入/註冊。驗證碼功能暫時停用（2026-12-14），
// 註冊不需驗證碼；忘記密碼請聯絡管理者在後台重設。

import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LogIn, LogOut, ShieldCheck, UserRound, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { apiPost } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { displayRoleOf, RoleBadge } from "@/components/role-badge";

type Mode = "login" | "register";

export default function Account() {
  const { profile, login, register, logout, refresh, disabledReason } = useProfile();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>(() => (searchParams.get("mode") === "register" ? "register" : "login"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [studentId, setStudentId] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [savingMember, setSavingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword("");
    setPassword2("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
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
        const p = await register(email, name, password);
        toast.success(p.approval_status === "pending" ? "註冊完成，待管理者核准" : "註冊完成，已登入");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "操作失敗，請稍後再試";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleMemberSubmit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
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
      toast.error(msg);
    } finally {
      setSavingMember(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <h1 className="text-2xl font-black tracking-tight">FRC 7526 隊務與程式教學</h1>
          <p className="mt-1 text-sm text-muted-foreground">隊務管理與 FRC 程式教學平台</p>
          <Link to="/" className="mt-2 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">← 回官方網站</Link>
        </div>

        {disabledReason && (
          <Card className="rounded-2xl border-destructive/50">
            <CardContent className="p-4 text-sm text-destructive">{disabledReason}</CardContent>
          </Card>
        )}

        {profile && profile.approval_status && profile.approval_status !== "approved" ? (
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {profile.approval_status === "pending" ? "申請待核准" : "申請未通過"}
              </CardTitle>
              <CardDescription>
                {profile.approval_status === "pending"
                  ? "你的註冊申請已送出，待管理者或幹部核准後即可使用教學與隊務功能。"
                  : "你的註冊申請未通過核准，請聯絡管理者。"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <p className="font-bold">{profile.name}</p>
                <p className="text-sm text-muted-foreground">{profile.email}</p>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 rounded-xl" onClick={() => void refresh().then(() => toast.success("已重新檢查申請狀態"))}>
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
                <CardTitle className="flex items-center gap-2">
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
                <CardTitle>學號與頭像</CardTitle>
                <CardDescription>
                  隊務用的學號與頭像網址，管理者可在帳號管理看到；留空表示清除。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleMemberSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="account-student-id">學號</Label>
                    <Input
                      id="account-student-id"
                      placeholder={profile.student_id ?? "例如：110123"}
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="account-avatar-url">頭像網址</Label>
                    <Input
                      id="account-avatar-url"
                      type="url"
                      placeholder={profile.avatar_url ?? "https://…"}
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      className="rounded-xl"
                    />
                  </div>
                  {memberError && <p className="text-sm text-destructive">{memberError}</p>}
                  <Button type="submit" className="w-full rounded-xl" disabled={savingMember}>
                    {savingMember ? "儲存中…" : "儲存學號與頭像"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </>
        ) : (
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {mode === "login" ? <LogIn className="h-5 w-5 text-primary" /> : <UserPlus className="h-5 w-5 text-primary" />}
                {mode === "login" ? "登入" : "註冊新帳號"}
              </CardTitle>
              <CardDescription>
                {mode === "login"
                  ? "使用 Email 與密碼登入。忘記密碼請聯絡管理者在後台重設。"
                  : "填姓名、Email 與密碼即可註冊；全站第一個註冊的帳號自動成為管理者，之後註冊需管理者核准。"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="account-name">姓名</Label>
                    <Input id="account-name" placeholder="例如：王小明" value={name}
                      onChange={(e) => setName(e.target.value)} className="rounded-xl" />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="account-email">Email</Label>
                  <Input id="account-email" type="email" required autoFocus={mode === "login"}
                    placeholder="例如：name@example.com" value={email}
                    onChange={(e) => setEmail(e.target.value)} className="rounded-xl" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-password">{mode === "login" ? "密碼" : "設定密碼（至少 8 個字）"}</Label>
                  <Input id="account-password" type="password" required
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-xl" />
                </div>
                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="account-password2">再次輸入密碼</Label>
                    <Input id="account-password2" type="password" required autoComplete="new-password"
                      value={password2} onChange={(e) => setPassword2(e.target.value)} className="rounded-xl" />
                  </div>
                )}
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full rounded-xl" disabled={busy}>
                  <LogIn className="mr-2 h-4 w-4" />
                  {busy ? "處理中…" : mode === "login" ? "登入" : "完成註冊"}
                </Button>
              </form>
              <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
                {mode !== "login" && (
                  <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => switchMode("login")}>回到登入</button>
                )}
                {mode !== "register" && (
                  <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => switchMode("register")}>註冊新帳號</button>
                )}
              </div>
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-muted p-3 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                全站第一個註冊的帳號會自動成為初始管理者並直接啟用，之後註冊的帳號需管理者核准；
                管理者可在「帳號管理」調整角色、核准申請、重設密碼或停用帳號。
              </p>
            </CardContent>
          </Card>
        )}

        {profile && profile.approval_status && profile.approval_status !== "approved" ? (
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {profile.approval_status === "pending" ? "申請待核准" : "申請未通過"}
              </CardTitle>
              <CardDescription>
                {profile.approval_status === "pending"
                  ? "你的註冊申請已送出，待管理者或幹部核准後即可使用教學與隊務功能。"
                  : "你的註冊申請未通過核准，請聯絡管理者。"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <p className="font-bold">{profile.name}</p>
                <p className="text-sm text-muted-foreground">{profile.email}</p>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 rounded-xl" onClick={() => void refresh().then(() => toast.success("已重新檢查申請狀態"))}>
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
                <CardTitle className="flex items-center gap-2">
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
                <CardTitle>學號與頭像</CardTitle>
                <CardDescription>
                  隊務用的學號與頭像網址，管理者可在帳號管理看到；留空表示清除。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleMemberSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="account-student-id">學號</Label>
                    <Input
                      id="account-student-id"
                      placeholder={profile.student_id ?? "例如：110123"}
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="account-avatar-url">頭像網址</Label>
                    <Input
                      id="account-avatar-url"
                      type="url"
                      placeholder={profile.avatar_url ?? "https://…"}
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      className="rounded-xl"
                    />
                  </div>
                  {memberError && <p className="text-sm text-destructive">{memberError}</p>}
                  <Button type="submit" className="w-full rounded-xl" disabled={savingMember}>
                    {savingMember ? "儲存中…" : "儲存學號與頭像"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </>
        ) : (
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {mode === "login" ? <LogIn className="h-5 w-5 text-primary" /> : <MailCheck className="h-5 w-5 text-primary" />}
                {MODE_TITLES[mode].title}
              </CardTitle>
              <CardDescription>{MODE_TITLES[mode].desc}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {(mode === "register" || mode === "upgrade") && (
                  <div className="space-y-2">
                    <Label htmlFor="account-name">姓名{mode === "upgrade" ? "（可留空保留原姓名）" : ""}</Label>
                    <Input
                      id="account-name"
                      placeholder="例如：王小明"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="rounded-xl"
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="account-email">Email</Label>
                  <Input
                    id="account-email"
                    type="email"
                    required
                    autoFocus={mode === "login"}
                    placeholder="例如：name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="rounded-xl"
                  />
                </div>

                {mode !== "login" && (
                  <div className="space-y-2">
                    <Label htmlFor="account-code">6 位數驗證碼</Label>
                    <div className="flex gap-2">
                      <Input
                        id="account-code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="例如：123456"
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="rounded-xl tracking-[0.3em]"
                      />
                      <Button type="button" variant="outline" className="shrink-0 rounded-xl" disabled={busy} onClick={() => void handleRequestCode()}>
                        {codeSent ? "重新取得" : "取得驗證碼"}
                      </Button>
                    </div>
                    {emailConfigured === false && (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        寄信服務尚未設定：驗證碼由管理者在管理頁查看後轉交，請向管理者索取。
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="account-password">{mode === "login" ? "密碼" : "設定密碼（至少 8 個字）"}</Label>
                  <Input
                    id="account-password"
                    type="password"
                    required
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="rounded-xl"
                  />
                </div>
                {mode !== "login" && (
                  <div className="space-y-2">
                    <Label htmlFor="account-password2">再次輸入密碼</Label>
                    <Input
                      id="account-password2"
                      type="password"
                      required
                      autoComplete="new-password"
                      value={password2}
                      onChange={(e) => setPassword2(e.target.value)}
                      className="rounded-xl"
                    />
                  </div>
                )}

                {mode === "upgrade" && (
                  <div className="space-y-2 rounded-xl bg-muted p-3">
                    <Label htmlFor="account-admin-code" className="flex items-center gap-1.5 text-xs">
                      <KeyRound className="h-3.5 w-3.5" />
                      首位管理者專用：用管理員授權碼取回驗證碼
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="account-admin-code"
                        type="password"
                        placeholder="管理員授權碼"
                        value={adminCode}
                        onChange={(e) => setAdminCode(e.target.value)}
                        className="rounded-xl bg-background"
                      />
                      <Button type="button" variant="outline" className="shrink-0 rounded-xl" disabled={busy} onClick={() => void handleBootstrap()}>
                        取回驗證碼
                      </Button>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      僅在尚無管理者完成更新時可用；先按「取得驗證碼」，再用授權碼取回。其他人請向管理者索取驗證碼。
                    </p>
                  </div>
                )}

                {notice && <p className="rounded-xl bg-muted p-3 text-sm leading-relaxed">{notice}</p>}
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full rounded-xl" disabled={busy}>
                  <LogIn className="mr-2 h-4 w-4" />
                  {busy ? "處理中…" : mode === "login" ? "登入" : mode === "register" ? "完成註冊" : mode === "forgot" ? "重設密碼" : "完成更新"}
                </Button>
              </form>

              <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
                {mode !== "login" && (
                  <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => switchMode("login")}>回到登入</button>
                )}
                {mode !== "register" && (
                  <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => switchMode("register")}>註冊新帳號</button>
                )}
                {mode !== "forgot" && (
                  <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => switchMode("forgot")}>忘記密碼</button>
                )}
                {mode !== "upgrade" && (
                  <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => switchMode("upgrade")}>舊帳號更新</button>
                )}
              </div>

              <p className="mt-4 flex items-start gap-2 rounded-xl bg-muted p-3 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                全站第一個註冊的帳號會自動成為初始管理者，之後註冊的帳號為一般社員；
                管理者可在「帳號管理」調整角色或停用帳號。
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
