import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Ban,
  CheckCircle2,
  Loader2,
  RefreshCcw,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { apiDelete, apiGet, apiPost, apiPut, asArray } from "@/lib/api";
import { normalizeFullWidthAscii } from "@/lib/input-normalize";
import { copyText } from "@/lib/clipboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/password-input";
import { Label } from "@/components/ui/label";
import { DateTime } from "@/components/date-time";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RoleBadge } from "@/components/role-badge";
import { EmptyState, LoadError, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import type { UserRole } from "@/lib/types";

// GET /api/team/members 預期形狀：{ members: [{ id, email, name, student_id,
// avatar_url, role: "admin"|"student", team_role: "officer"|null,
// disabled: boolean, created_at, stats: {...} }] }
// 前端把 role + team_role 換算成顯示角色（admin / officer / member），
// disabled 換算成 banned_until（沿用 B 的欄位名，減少 JSX 改動）。
interface AdminUserItem {
  id: string;
  email: string | null;
  name: string | null;
  student_id: string | null;
  role: UserRole;
  created_at: string | null;
  banned_until: string | null;
  stats: { attendance: number; submissions: number; ideas: number };
}

const ROLE_OPTIONS: UserRole[] = ["member", "officer", "admin"];

function formatDate(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(d);
}

function errText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export default function AdminAccounts() {
  const { profile, loading } = useProfile();
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole | "disabled">("all");
  const [sort, setSort] = useState<"name" | "joined" | "attendance">("name");
  const [visible, setVisible] = useState(50);
  const [resetTarget, setResetTarget] = useState<AdminUserItem | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [sending, setSending] = useState(false);
  // 授權碼狀態必須在 early return 之前宣告，否則登入狀態變化時
  // hooks 數量改變會讓 React 崩潰（Rendered more hooks…）。
  const [adminCode, setAdminCode] = useState("");
  const [adminCodeBusy, setAdminCodeBusy] = useState(false);
  const [adminCodeSaved, setAdminCodeSaved] = useState(false);

  const load = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const data = await apiGet("/api/team/members");
      const members = asArray<Record<string, unknown>>(data, "members");
      setUsers(
        members.map((m) => {
          const role = m.role === "admin" ? "admin" : m.team_role === "officer" ? "officer" : "member";
          return {
            id: String(m.id),
            email: (m.email as string | null) ?? null,
            name: (m.name as string | null) ?? null,
            student_id: (m.student_id as string | null) ?? null,
            role: role as UserRole,
            created_at: (m.created_at as string | null) ?? null,
            banned_until: m.disabled ? "disabled" : null,
            stats: (m.stats as AdminUserItem["stats"]) ?? {
              attendance: 0,
              submissions: 0,
              ideas: 0,
            },
          } satisfies AdminUserItem;
        }),
      );
      setLoadError("");
    } catch (err) {
      setLoadError(errText(err, "讀取使用者失敗"));
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    if (profile?.role === "admin") void load();
  }, [load, profile?.role]);

  // 管理者重設學員密碼（驗證碼停用期間的忘記密碼途徑）：用對話框取代
  // window.prompt，密碼欄位遮罩顯示且可鍵盤操作。
  async function submitResetPassword(e: FormEvent) {
    e.preventDefault();
    if (!resetTarget || resetBusy) return;
    if (resetPassword.length < 8) { toast.error("密碼至少需要 8 個字"); return; }
    setResetBusy(true);
    try {
      await apiPost(`/api/admin/profiles/${encodeURIComponent(resetTarget.id)}/reset-password`, { password: resetPassword });
      toast.success(`已重設「${resetTarget.name || resetTarget.email}」的密碼，請把新密碼告訴對方；對方需重新登入`);
      setResetTarget(null);
      setResetPassword("");
    } catch (err) {
      toast.error(errText(err, "重設密碼失敗，請稍後再試"));
    } finally {
      setResetBusy(false);
    }
  }

  // 團隊加入金鑰：新會員註冊時輸入正確金鑰即直接啟用（取代手動核准）
  const [teamKey, setTeamKey] = useState<string | null>(null);
  const [customKey, setCustomKey] = useState("");
  const [teamKeyBusy, setTeamKeyBusy] = useState(false);
  const loadTeamKey = useCallback(async () => {
    try {
      const res = await apiGet<{ teamKey: string }>("/api/admin/team-key");
      setTeamKey(res.teamKey);
    } catch {
      setTeamKey(null);
    }
  }, []);
  useEffect(() => {
    if (profile?.role === "admin") void loadTeamKey();
  }, [loadTeamKey, profile?.role]);
  async function regenerateTeamKey() {
    setTeamKeyBusy(true);
    try {
      const res = await apiPost<{ teamKey: string }>("/api/admin/team-key", { action: "regenerate" });
      setTeamKey(res.teamKey);
      setRegenOpen(false);
      toast.success("已產生新金鑰，舊金鑰已失效");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "產生金鑰失敗，請稍後再試");
    } finally {
      setTeamKeyBusy(false);
    }
  }
  async function saveCustomTeamKey(e: FormEvent) {
    e.preventDefault();
    if (teamKeyBusy) return;
    if (customKey.trim().length < 10) { toast.error("金鑰至少需要 10 個字"); return; }
    setTeamKeyBusy(true);
    try {
      const res = await apiPost<{ teamKey: string }>("/api/admin/team-key", { teamKey: customKey.trim() });
      setTeamKey(res.teamKey);
      setCustomKey("");
      toast.success("已更新加入金鑰，舊金鑰已失效");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "更新金鑰失敗，請稍後再試");
    } finally {
      setTeamKeyBusy(false);
    }
  }

  // 全站門鎖：開啟時全站（含官網/遊戲/教學/隊伍平台）先輸入門鎖密碼才可進入；
  // 關閉與改密碼僅管理員。開啟後既有解鎖失效，所有人（含自己）需重新輸入密碼。
  const [siteLockEnabled, setSiteLockEnabled] = useState<boolean | null>(null);
  const [siteLockPassword, setSiteLockPassword] = useState("");
  const [siteLockBusy, setSiteLockBusy] = useState(false);
  const loadSiteLock = useCallback(async () => {
    try {
      const res = await apiGet<{ enabled: boolean }>("/api/admin/site-lock");
      setSiteLockEnabled(res.enabled);
    } catch {
      setSiteLockEnabled(null);
    }
  }, []);
  useEffect(() => {
    if (profile?.role === "admin") void loadSiteLock();
  }, [loadSiteLock, profile?.role]);
  async function toggleSiteLock(enabled: boolean) {
    if (siteLockBusy) return;
    setSiteLockBusy(true);
    try {
      const res = await apiPost<{ enabled: boolean }>("/api/admin/site-lock", { enabled });
      setSiteLockEnabled(res.enabled);
      toast.success(res.enabled
        ? "全站門鎖已開啟：所有人需輸入門鎖密碼才能進入（你下次重新整理也要輸入）"
        : "全站門鎖已關閉，網站恢復公開");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "門鎖切換失敗，請稍後再試");
    } finally {
      setSiteLockBusy(false);
    }
  }
  async function saveSiteLockPassword(e: FormEvent) {
    e.preventDefault();
    if (siteLockBusy || siteLockPassword.length < 8) return;
    setSiteLockBusy(true);
    try {
      await apiPost("/api/admin/site-lock", { password: siteLockPassword });
      setSiteLockPassword("");
      toast.success("門鎖密碼已更新，既有解鎖已失效");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "更新門鎖密碼失敗，請稍後再試");
    } finally {
      setSiteLockBusy(false);
    }
  }

  const bannedCount = users.filter((u) => u.banned_until).length;
  const adminCount = users.filter((u) => u.role === "admin").length;
  const filteredUsers = useMemo(() => users
    .filter((u) => roleFilter === "all" ? true
      : roleFilter === "disabled" ? !!u.banned_until
      : u.role === roleFilter)
    .filter((u) => matchesQuery(query, [u.name, u.email, u.student_id]))
    .slice()
    .sort((a, b) => sort === "joined"
      ? (b.created_at ?? "").localeCompare(a.created_at ?? "")
      : sort === "attendance"
        ? b.stats.attendance - a.stats.attendance
        : (a.name ?? "").localeCompare(b.name ?? "", "zh-Hant")),
  [users, roleFilter, query, sort]);

  if (loading || !profile) {
    return (
      <div role="status" aria-busy="true" aria-label="帳號資料載入中" className="flex h-64 items-center justify-center">
        <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (profile.role !== "admin") {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
        <ShieldAlert className="h-10 w-10 text-muted-foreground" />
        <p className="text-muted-foreground">此頁面僅限管理員使用</p>
      </div>
    );
  }

  async function changeRole(userId: string, role: UserRole) {
    setBusyId(userId);
    try {
      // officer 不是 profiles.role，改走 team_members；member 表示取消 officer。
      if (role === "officer") {
        // 先把管理者降回學員（最後可用管理員會被後端拒絕），再指派幹部，
        // 避免「選了幹部卻仍是管理員」。
        await apiPost(`/api/profiles/${encodeURIComponent(userId)}/role`, {
          role: "student",
        });
        await apiPost(`/api/team/members/${encodeURIComponent(userId)}/role`, {
          teamRole: "officer",
        });
      } else if (role === "member") {
        // 「社員」表示既不是管理者也不是幹部：先把管理者降回一般社員
        //（最後一位管理者會被後端拒絕，此時幹部身分保持不動），再取消幹部身分。
        await apiPost(`/api/profiles/${encodeURIComponent(userId)}/role`, {
          role: "student",
        });
        await apiPost(`/api/team/members/${encodeURIComponent(userId)}/role`, {
          teamRole: null,
        });
      } else {
        await apiPost(`/api/profiles/${encodeURIComponent(userId)}/role`, {
          role: "admin",
        });
      }
      toast.success("已更新角色");
      await load();
    } catch (err) {
      toast.error(errText(err, "更新角色失敗，請稍後再試"));
    } finally {
      setBusyId(null);
    }
  }

  async function performAction(
    action: "ban" | "unban" | "delete",
    userId: string,
  ) {
    setBusyId(userId);
    try {
      if (action === "delete") {
        await apiDelete(`/api/profiles/${encodeURIComponent(userId)}`);
      } else {
        await apiPost(`/api/profiles/${encodeURIComponent(userId)}/disable`, {
          disabled: action === "ban",
        });
      }
      toast.success(
        action === "ban"
          ? "已停用帳號"
          : action === "unban"
            ? "已恢復帳號"
            : "已刪除帳號",
      );
      await load();
    } catch (err) {
      toast.error(errText(err, "操作失敗，請稍後再試"));
    } finally {
      setBusyId(null);
    }
  }

  async function sendPush(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || sending) return;
    setSending(true);
    try {
      const data = await apiPost<{
        sent?: number; failed?: number; inboxCount?: number; pushConfigured?: boolean;
      }>("/api/push/send", {
        title: title.trim(),
        body: body.trim(),
        url: url.trim() || "/",
      });
      if (typeof data?.sent !== "number") {
        throw new Error("發送失敗");
      }
      toast.success(
        data.pushConfigured === false
          ? `手機推播尚未設定，通知已送入 ${data.inboxCount ?? 0} 位成員的站內訊息匣`
          : `已發送通知（推播成功 ${data.sent}，失敗 ${data.failed ?? 0}，訊息匣 ${data.inboxCount ?? 0} 人）`,
      );
      setTitle("");
      setBody("");
      setUrl("/");
    } catch (err) {
      toast.error(errText(err, "發送通知失敗，請稍後再試"));
    } finally {
      setSending(false);
    }
  }

  // 管理員授權碼（AppHeader 的 redeem 對上此碼）：存在 app_settings.admin_code

  async function saveAdminCode(e: FormEvent) {
    e.preventDefault();
    if (adminCodeBusy) return;
    if (!adminCode.trim()) {
      toast.error("請輸入授權代碼");
      return;
    }
    if (adminCode.trim().length < 12) {
      toast.error("授權代碼至少需要 12 個字");
      return;
    }
    setAdminCodeBusy(true);
    try {
      await apiPost("/api/app-settings", { admin_code: adminCode.trim() });
      toast.success("授權代碼已更新");
      setAdminCode("");
      setAdminCodeSaved(true);
    } catch (err) {
      toast.error(errText(err, "儲存授權代碼失敗，請稍後再試"));
    } finally {
      setAdminCodeBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="帳號管理"
        description="管理成員角色、停用帳號，並發送推播通知。Email 與學號僅管理員可見。"
        actions={(
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            disabled={loadingUsers}
            className="min-h-11 rounded-xl"
          >
            <RefreshCcw className="mr-2 h-4 w-4" />
            {loadingUsers ? "載入中…" : "重新整理"}
          </Button>
        )}
      />
      {loadError && !loadingUsers && <LoadError message={loadError} onRetry={() => void load()} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>總會員數</CardDescription>
            <CardTitle as="p" className="text-3xl">{users.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>管理員</CardDescription>
            <CardTitle as="p" className="text-3xl">{adminCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>已停用帳號</CardDescription>
            <CardTitle as="p" className="text-3xl">{bannedCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle as="h2">會員清單</CardTitle>
          <CardDescription>
            共 {users.length} 位會員{filteredUsers.length !== users.length ? `，篩選後 ${filteredUsers.length} 位` : ""}，可調整角色或停用帳號。
          </CardDescription>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <SearchField id="acct-search" label="搜尋會員" placeholder="搜尋姓名、Email 或學號"
              value={query} onChange={(v) => { setQuery(v); setVisible(50); }} />
            <label htmlFor="acct-role" className="sr-only">依角色篩選</label>
            <select id="acct-role" value={roleFilter}
              onChange={(e) => { setRoleFilter(e.target.value as typeof roleFilter); setVisible(50); }}
              className="min-h-11 rounded-xl border bg-background px-3 py-2 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="all">全部角色</option>
              <option value="admin">管理員</option>
              <option value="officer">幹部</option>
              <option value="member">社員</option>
              <option value="disabled">已停用</option>
            </select>
            <label htmlFor="acct-sort" className="sr-only">會員排序</label>
            <select id="acct-sort" value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className="min-h-11 rounded-xl border bg-background px-3 py-2 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="name">姓名排序</option>
              <option value="joined">最近加入</option>
              <option value="attendance">簽到次數</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loadingUsers ? (
            <div role="status" aria-busy="true" aria-label="成員清單載入中" className="flex h-40 items-center justify-center">
              <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableCaption className="sr-only">會員清單表</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">成員</TableHead>
                  <TableHead scope="col">角色</TableHead>
                  <TableHead scope="col" className="text-center">簽到</TableHead>
                  <TableHead scope="col" className="text-center">作業</TableHead>
                  <TableHead scope="col" className="text-center">提案</TableHead>
                  <TableHead scope="col">加入時間</TableHead>
                  <TableHead scope="col">狀態</TableHead>
                  <TableHead scope="col" className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                      {query || roleFilter !== "all"
                        ? "沒有符合條件的會員，清除搜尋或改選「全部角色」。"
                        : "尚無會員。成員用加入金鑰註冊後會出現在這裡。"}
                    </TableCell>
                  </TableRow>
                )}
                {filteredUsers.slice(0, visible).map((u) => {
                  const isSelf = u.id === profile?.id;
                  const isBanned = !!u.banned_until;
                  const busy = busyId === u.id;
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-semibold">
                            {u.name || "未命名"}
                            {isSelf && (
                              <span className="ml-2 text-xs text-muted-foreground">
                                （你）
                              </span>
                            )}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {u.email || "—"}
                            {u.student_id ? ` · #${u.student_id}` : ""}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={u.role}
                          onValueChange={(value) =>
                            void changeRole(u.id, value as UserRole)
                          }
                          disabled={busy || isSelf}
                        >
                          <SelectTrigger className="min-h-11 w-[110px] rounded-lg" aria-label={`${u.role === "admin" ? "管理員" : u.role === "officer" ? "幹部" : "社員"}，調整角色：${u.name || u.email || "未命名"}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ROLE_OPTIONS.map((role) => (
                              <SelectItem key={role} value={role}>
                                {role === "admin"
                                  ? "管理員"
                                  : role === "officer"
                                    ? "幹部"
                                    : "社員"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-center">
                        {u.stats.attendance}
                      </TableCell>
                      <TableCell className="text-center">
                        {u.stats.submissions}
                      </TableCell>
                      <TableCell className="text-center">
                        {u.stats.ideas}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        <DateTime value={u.created_at}>{formatDate(u.created_at)}</DateTime>
                      </TableCell>
                      <TableCell>
                        {isBanned ? (
                          <Badge
                            variant="destructive"
                            className="rounded-full"
                          >
                            已停用
                          </Badge>
                        ) : (
                          <RoleBadge role={u.role} />
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {isBanned ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy || isSelf}
                              onClick={() =>
                                void performAction("unban", u.id)
                              }
                              aria-label={`恢復帳號：${u.name || u.email || "未命名"}`}
                              className="min-h-11 rounded-lg"
                            >
                              {busy ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="mr-1 h-4 w-4" />
                              )}
                              恢復
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy || isSelf}
                              onClick={() => void performAction("ban", u.id)}
                              aria-label={`停用帳號：${u.name || u.email || "未命名"}`}
                              className="min-h-11 rounded-lg text-destructive hover:text-destructive"
                            >
                              {busy ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Ban className="mr-1 h-4 w-4" />
                              )}
                              停用
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => { setResetTarget(u); setResetPassword(""); }}
                            aria-label={`重設密碼：${u.name || u.email || "未命名"}`}
                            className="rounded-lg"
                          >
                            重設密碼
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={busy || isSelf}
                            onClick={() => setDeleteTarget(u)}
                            className="rounded-lg text-destructive hover:text-destructive"
                            aria-label={`刪除帳號：${u.name || u.email || "未命名"}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {!loadingUsers && (
            <ShowMore shown={visible} total={filteredUsers.length} unit="位會員"
              onMore={() => setVisible((v) => v + 50)} />
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle as="h2">團隊加入金鑰</CardTitle>
          <CardDescription>
            新會員註冊時輸入此金鑰即可直接啟用帳號，不需手動核准。把金鑰告訴要加入的隊員即可；
            重新產生或自訂後，舊金鑰立即失效。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <code role={teamKey ? undefined : "status"} aria-busy={!teamKey || undefined} className="rounded-xl bg-muted px-4 py-2 font-mono text-lg font-bold tracking-wider">
              {teamKey ?? "讀取中…"}
            </code>
            <Button
              variant="outline"
              size="sm"
              className="rounded-lg"
              disabled={!teamKey}
              onClick={() => {
                if (!teamKey) return;
                // 剪貼簿可能被瀏覽器拒絕（權限/未聚焦/不支援），失敗要明說，
                // 不可無聲失敗讓幹部以為已複製到加入金鑰。
                void (async () => {
                  if (await copyText(teamKey)) toast.success("已複製金鑰");
                  else toast.error("複製失敗，請手動選取上方金鑰複製");
                })();
              }}
            >
              複製金鑰
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 rounded-lg"
              disabled={teamKeyBusy}
              onClick={() => setRegenOpen(true)}
            >
              重新產生
            </Button>
          </div>
          <form onSubmit={saveCustomTeamKey} className="flex flex-col gap-3 sm:flex-row">
            <Input
              name="custom-team-key"
              autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
              aria-label="自訂加入金鑰"
              aria-description="10–64 個字，不能含空白"
              placeholder="自訂金鑰（10–64 個字，不能含空白）"
              value={customKey}
              onChange={(e) => setCustomKey(normalizeFullWidthAscii(e.target.value))}
              className="flex-1 rounded-xl"
            />
            <Button type="submit" aria-busy={teamKeyBusy} variant="outline" disabled={teamKeyBusy || customKey.trim().length < 10} className="rounded-xl">
              {teamKeyBusy ? "處理中…" : "改用自訂金鑰"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle as="h2">全站門鎖</CardTitle>
          <CardDescription>
            開啟後整個網站（含官網、遊戲、教學、隊伍平台）先輸入門鎖密碼才可進入，
            搜尋引擎也看不到內容；校內伺服器與 Discord 同步不受影響。
            關閉門鎖只能由管理員在此操作（開啟期間需先輸入門鎖密碼進入、再以管理員登入）。
            目前狀態：{siteLockEnabled === null ? "讀取中…" : siteLockEnabled ? "已開啟（全封）" : "關閉（公開）"}。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {siteLockEnabled ? (
              <Button
                type="button"
                aria-busy={siteLockBusy}
                disabled={siteLockBusy}
                className="min-h-11 rounded-xl"
                onClick={() => void toggleSiteLock(false)}
              >
                {siteLockBusy ? "處理中…" : "關閉門鎖（恢復公開）"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                aria-busy={siteLockBusy}
                disabled={siteLockBusy || siteLockEnabled === null}
                className="min-h-11 rounded-xl"
                onClick={() => void toggleSiteLock(true)}
              >
                {siteLockBusy ? "處理中…" : "開啟門鎖（全封）"}
              </Button>
            )}
          </div>
          <form onSubmit={saveSiteLockPassword} className="flex flex-col gap-3 sm:flex-row">
            <PasswordInput
              toggleLabel="新的門鎖密碼"
              wrapperClassName="flex-1"
              aria-label="新的門鎖密碼"
              autoComplete="new-password"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              placeholder="設定新的門鎖密碼（至少 8 個字）"
              value={siteLockPassword}
              onChange={(e) => setSiteLockPassword(normalizeFullWidthAscii(e.target.value))}
              className="flex-1 rounded-xl"
            />
            <Button
              type="submit"
              aria-busy={siteLockBusy}
              variant="outline"
              disabled={siteLockBusy || siteLockPassword.length < 8}
              className="rounded-xl"
            >
              {siteLockBusy ? "處理中…" : "更新門鎖密碼"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle as="h2">管理員授權代碼</CardTitle>
          <CardDescription id="admin-code-hint">
            社員在右上角選單輸入此代碼即可升級為管理員。代碼至少 12 個字，請用不易猜測的組合。{adminCodeSaved ? "（已更新）" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveAdminCode} className="flex flex-col gap-3 sm:flex-row">
            <PasswordInput
              toggleLabel="新的管理員授權代碼"
              wrapperClassName="flex-1"
              aria-label="新的管理員授權代碼"
              aria-describedby="admin-code-hint"
              autoComplete="new-password"
              enterKeyHint="done"
              placeholder="設定新的授權代碼（至少 12 個字）"
              value={adminCode}
              onChange={(e) => setAdminCode(e.target.value)}
              className="flex-1 rounded-xl"
            />
            <Button type="submit" aria-busy={adminCodeBusy} disabled={adminCodeBusy || adminCode.trim().length < 12} className="rounded-xl">
              {adminCodeBusy ? "儲存中…" : "儲存授權代碼"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle as="h2">發送推播通知</CardTitle>
          <CardDescription>
            向所有已開啟通知的成員發送即時推播。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={sendPush} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="push-title">標題</Label>
              <Input
                id="push-title"
                required
                placeholder="例如：本週集會地點異動"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="push-body">內容</Label>
              <Textarea
                id="push-body"
                placeholder="補充說明（可留空）"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="min-h-24 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="push-url">點擊後前往（站內路徑）</Label>
              <Input
                id="push-url"
                autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                placeholder="/"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <Button type="submit" aria-busy={sending} disabled={sending || !title.trim()}>
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Send className="mr-2 h-4 w-4" />
              發送通知
            </Button>
          </form>
        </CardContent>
      </Card>

      <Dialog open={!!resetTarget} onOpenChange={(open) => { if (!open) { setResetTarget(null); setResetPassword(""); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>重設密碼</DialogTitle>
            <DialogDescription>
              為「{resetTarget?.name || resetTarget?.email}」設定新密碼（至少 8 個字）。
              設定後對方所有裝置會被登出，需用新密碼重新登入；請把新密碼親自告訴對方，不要公開張貼。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitResetPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reset-password">新密碼</Label>
              <PasswordInput toggleLabel="新密碼" id="reset-password" required minLength={8}
                autoComplete="new-password" enterKeyHint="done" value={resetPassword}
                {...(resetPassword.length > 0 && resetPassword.length < 8
                  ? { "aria-invalid": true, "aria-describedby": "reset-password-error" } : {})}
                onChange={(e) => setResetPassword(e.target.value)} className="rounded-xl" />
              {resetPassword.length > 0 && resetPassword.length < 8 && (
                <p id="reset-password-error" className="text-sm text-destructive">密碼至少需要 8 個字（目前 {resetPassword.length} 個）。</p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>取消</Button>
              <Button type="submit" aria-busy={resetBusy} disabled={resetBusy || resetPassword.length < 8}>
                {resetBusy ? "重設中…" : "確認重設"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={regenOpen} onOpenChange={setRegenOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>重新產生加入金鑰？</AlertDialogTitle>
            <AlertDialogDescription>
              產生後舊金鑰立即失效，還沒註冊的人要用新金鑰；已註冊成員不受影響。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
            <AlertDialogAction className="rounded-xl" disabled={teamKeyBusy}
              onClick={() => void regenerateTeamKey()}>
              {teamKeyBusy ? "產生中…" : "確認重新產生"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>確認刪除帳號？</AlertDialogTitle>
            <AlertDialogDescription>
              這將永久刪除「{deleteTarget?.name || deleteTarget?.email}」的帳號與相關資料，此動作無法復原。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">取消</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl"
              onClick={() => {
                if (deleteTarget) void performAction("delete", deleteTarget.id);
                setDeleteTarget(null);
              }}
            >
              確認刪除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
