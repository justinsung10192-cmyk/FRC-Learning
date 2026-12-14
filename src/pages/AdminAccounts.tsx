import { useCallback, useEffect, useState, type FormEvent } from "react";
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
import { apiDelete, apiGet, apiPost, apiPut, apiUpload, asArray } from "@/lib/api";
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
import { Label } from "@/components/ui/label";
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
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RoleBadge } from "@/components/role-badge";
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
  return new Date(iso).toLocaleDateString("zh-TW");
}

export default function AdminAccounts() {
  const { profile, loading } = useProfile();
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [sending, setSending] = useState(false);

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
    } catch (err) {
      console.error(err);
      toast.error("讀取使用者失敗");
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    if (profile?.role === "admin") void load();
  }, [load, profile?.role]);

  // 待驗證帳號驗證碼（寄信未設定時管理者查看後轉交；查看會記錄存取）
  interface PendingCode { email: string; purpose: string; code: string | null; attempts: number; expires_at: string; created_at: string }
  const [pendingCodes, setPendingCodes] = useState<PendingCode[] | null>(null);
  const [pendingEmailConfigured, setPendingEmailConfigured] = useState<boolean | null>(null);
  const [pendingBusy, setPendingBusy] = useState(false);
  const loadPendingCodes = useCallback(async () => {
    setPendingBusy(true);
    try {
      const res = await apiGet<{ emailConfigured: boolean; codes: PendingCode[] }>("/api/auth/pending-codes");
      setPendingCodes(res.codes);
      setPendingEmailConfigured(res.emailConfigured);
    } catch {
      toast.error("讀取待驗證碼失敗");
    } finally {
      setPendingBusy(false);
    }
  }, []);
  useEffect(() => {
    if (profile?.role === "admin") void loadPendingCodes();
  }, [loadPendingCodes, profile?.role]);

  // 待核准註冊申請
  interface PendingApproval { id: string; name: string; email: string; created_at: string }
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const [approvalBusyId, setApprovalBusyId] = useState<string | null>(null);
  const loadPendingApprovals = useCallback(async () => {
    try {
      const res = await apiGet<{ pending: PendingApproval[] }>("/api/admin/pending-approvals");
      setPendingApprovals(res.pending);
    } catch {
      // 非管理者或讀取失敗時保持空清單
    }
  }, []);
  useEffect(() => {
    if (profile?.role === "admin") void loadPendingApprovals();
  }, [loadPendingApprovals, profile?.role]);
  async function decideApproval(id: string, action: "approve" | "reject") {
    setApprovalBusyId(id);
    try {
      await apiPost(`/api/admin/approvals/${encodeURIComponent(id)}`, { action });
      toast.success(action === "approve" ? "已核准" : "已拒絕申請");
      await Promise.all([loadPendingApprovals(), load()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失敗");
    } finally {
      setApprovalBusyId(null);
    }
  }

  const bannedCount = users.filter((u) => u.banned_until).length;
  const adminCount = users.filter((u) => u.role === "admin").length;

  if (loading || !profile) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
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
      console.error(err);
      toast.error("更新角色失敗");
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
      console.error(err);
      toast.error("操作失敗");
    } finally {
      setBusyId(null);
    }
  }

  async function sendPush(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSending(true);
    try {
      const data = await apiPost<{ sent?: number; failed?: number }>("/api/push/send", {
        title: title.trim(),
        body: body.trim(),
        url: url.trim() || "/",
      });
      if (typeof data?.sent !== "number") {
        throw new Error("發送失敗");
      }
      toast.success(`已發送通知（成功 ${data.sent}，失敗 ${data.failed ?? 0}）`);
      setTitle("");
      setBody("");
      setUrl("/");
    } catch (err) {
      console.error(err);
      toast.error("發送通知失敗");
    } finally {
      setSending(false);
    }
  }

  // 管理員授權碼（AppHeader 的 redeem 對上此碼）：存在 app_settings.admin_code
  const [adminCode, setAdminCode] = useState("");
  const [adminCodeBusy, setAdminCodeBusy] = useState(false);
  const [adminCodeSaved, setAdminCodeSaved] = useState(false);

  async function saveAdminCode(e: FormEvent) {
    e.preventDefault();
    if (!adminCode.trim()) {
      toast.error("請輸入授權代碼");
      return;
    }
    setAdminCodeBusy(true);
    try {
      await apiPost("/api/app-settings", { admin_code: adminCode.trim() });
      toast.success("授權代碼已更新");
      setAdminCode("");
      setAdminCodeSaved(true);
    } catch (err) {
      console.error(err);
      toast.error("儲存授權代碼失敗");
    } finally {
      setAdminCodeBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">帳號管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            管理成員角色、停用帳號，並發送推播通知。
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loadingUsers}
          className="rounded-xl"
        >
          <RefreshCcw className="mr-2 h-4 w-4" />
          重新整理
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>總會員數</CardDescription>
            <CardTitle className="text-3xl">{users.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>管理員</CardDescription>
            <CardTitle className="text-3xl">{adminCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>已停用帳號</CardDescription>
            <CardTitle className="text-3xl">{bannedCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>會員清單</CardTitle>
          <CardDescription>
            共 {users.length} 位會員，可調整角色或停用帳號。
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loadingUsers ? (
            <div className="flex h-40 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>成員</TableHead>
                  <TableHead>角色</TableHead>
                  <TableHead className="text-center">簽到</TableHead>
                  <TableHead className="text-center">作業</TableHead>
                  <TableHead className="text-center">提案</TableHead>
                  <TableHead>加入時間</TableHead>
                  <TableHead>狀態</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => {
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
                          disabled={busy}
                        >
                          <SelectTrigger className="h-8 w-[110px] rounded-lg">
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
                        {formatDate(u.created_at)}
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
                              className="rounded-lg"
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
                              className="rounded-lg text-destructive hover:text-destructive"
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
                            size="icon"
                            disabled={busy || isSelf}
                            onClick={() => setDeleteTarget(u)}
                            className="rounded-lg text-destructive hover:text-destructive"
                            aria-label="刪除帳號"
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
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>待核准註冊申請{pendingApprovals.length > 0 ? `（${pendingApprovals.length}）` : ""}</CardTitle>
          <CardDescription>新註冊帳號需核准後才能使用教學與隊務功能；核准/拒絕會以推播通知申請人（若已訂閱）。</CardDescription>
        </CardHeader>
        <CardContent>
          {pendingApprovals.length === 0 ? (
            <p className="text-sm text-muted-foreground">目前沒有待核准的申請。</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>姓名</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>申請時間</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingApprovals.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">{a.name}</TableCell>
                      <TableCell>{a.email}</TableCell>
                      <TableCell>{new Date(a.created_at).toLocaleString("zh-TW")}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button size="sm" className="rounded-lg" disabled={approvalBusyId === a.id} onClick={() => void decideApproval(a.id, "approve")}>
                            <CheckCircle2 className="mr-1 h-4 w-4" />核准
                          </Button>
                          <Button size="sm" variant="outline" className="rounded-lg text-destructive" disabled={approvalBusyId === a.id} onClick={() => void decideApproval(a.id, "reject")}>
                            <Ban className="mr-1 h-4 w-4" />拒絕
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>待驗證帳號驗證碼</CardTitle>
          <CardDescription>
            {pendingEmailConfigured
              ? "寄信服務已設定，驗證碼會自動寄到使用者 Email；此處為備援查看（查看會記錄存取）。"
              : "寄信服務尚未設定：使用者取得驗證碼後，請在此查看並轉交給對方（10 分鐘內有效，查看會記錄存取）。之後買網域並在 Resend 設定後，將 Worker 的 RESEND_API_KEY 與 EMAIL_FROM 兩個 secret 設定完成即自動寄信。"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button variant="outline" className="rounded-xl" disabled={pendingBusy} onClick={() => void loadPendingCodes()}>
            <RefreshCcw className="mr-2 h-4 w-4" />
            {pendingBusy ? "讀取中…" : "重新整理"}
          </Button>
          {pendingCodes === null ? (
            <p className="text-sm text-muted-foreground">讀取中…</p>
          ) : pendingCodes.length === 0 ? (
            <p className="text-sm text-muted-foreground">目前沒有待驗證的驗證碼。</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>用途</TableHead>
                    <TableHead>驗證碼</TableHead>
                    <TableHead>到期時間</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingCodes.map((c, i) => (
                    <TableRow key={`${c.email}-${c.created_at}-${i}`}>
                      <TableCell>{c.email}</TableCell>
                      <TableCell>{c.purpose === "register" ? "註冊" : c.purpose === "reset" ? "重設密碼" : "舊帳號更新"}</TableCell>
                      <TableCell className="font-mono text-base font-bold tracking-[0.2em]">{c.code ?? "（無法解密）"}</TableCell>
                      <TableCell>{new Date(c.expires_at).toLocaleTimeString("zh-TW")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>管理員授權代碼</CardTitle>
          <CardDescription>
            社員在右上角選單輸入此代碼即可升級為管理員。{adminCodeSaved ? "（已更新）" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveAdminCode} className="flex flex-col gap-3 sm:flex-row">
            <Input
              placeholder="設定新的授權代碼"
              value={adminCode}
              onChange={(e) => setAdminCode(e.target.value)}
              className="flex-1 rounded-xl"
            />
            <Button type="submit" disabled={adminCodeBusy || !adminCode.trim()} className="rounded-xl">
              {adminCodeBusy ? "儲存中…" : "儲存授權代碼"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>發送推播通知</CardTitle>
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
                placeholder="/"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <Button type="submit" disabled={sending || !title.trim()}>
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Send className="mr-2 h-4 w-4" />
              發送通知
            </Button>
          </form>
        </CardContent>
      </Card>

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
