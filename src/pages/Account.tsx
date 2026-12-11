// A 風格的免密碼帳號頁：姓名＋Email，建立／登入／登出。
// 沒有密碼，也就沒有忘記密碼。第一個建立的帳號自動成為初始管理者。

import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { LogIn, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { apiPost } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { displayRoleOf, RoleBadge } from "@/components/role-badge";

export default function Account() {
  const { profile, login, logout, refresh, disabledReason } = useProfile();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [studentId, setStudentId] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [savingMember, setSavingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail) {
      setError("請輸入姓名與 Email");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Email 格式不正確");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(trimmedName, trimmedEmail);
      toast.success("已登入");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "登入失敗，請稍後再試";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <h1 className="text-2xl font-black tracking-tight">FRC 7526 隊務與程式教學</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            隊務管理與 FRC 程式教學平台
          </p>
        </div>

        {disabledReason && (
          <Card className="rounded-2xl border-destructive/50">
            <CardContent className="p-4 text-sm text-destructive">{disabledReason}</CardContent>
          </Card>
        )}

        {profile ? (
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
                  <Link to="/">進入首頁</Link>
                </Button>
                <Button variant="outline" className="rounded-xl" onClick={() => logout()}>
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
              <CardTitle>建立／登入帳號</CardTitle>
              <CardDescription>
                免密碼，只需姓名與 Email。輸入已建立過的 Email 即可登入該帳號。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="account-name">姓名</Label>
                  <Input
                    id="account-name"
                    autoFocus
                    required
                    placeholder="例如：宋明仁"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-email">Email</Label>
                  <Input
                    id="account-email"
                    type="email"
                    required
                    placeholder="例如：name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="rounded-xl"
                  />
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full rounded-xl" disabled={busy}>
                  <LogIn className="mr-2 h-4 w-4" />
                  {busy ? "處理中…" : "建立／登入"}
                </Button>
              </form>
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-muted p-3 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                全站第一個建立的帳號會自動成為初始管理者，之後建立的帳號為一般社員；
                管理者可在「帳號管理」調整角色或停用帳號。
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
