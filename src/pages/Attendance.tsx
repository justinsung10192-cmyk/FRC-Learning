import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarCheck, Flag, LogIn, LogOut, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { useUserRole } from "@/hooks/use-user-role";
import { EmptyState, LoadError, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiDelete, apiGet, apiPost, apiPut, asArray } from "@/lib/api";
import { formatDate, formatDuration } from "@/lib/format";
import { DateTime } from "@/components/date-time";
import type { AttendanceLog, Profile } from "@/lib/types";

export default function Attendance() {
  const { profile } = useProfile();
  const { canModerate } = useUserRole();
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  const [checkInOpen, setCheckInOpen] = useState(false);
  const [checkInNote, setCheckInNote] = useState("");
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [checkOutBusy, setCheckOutBusy] = useState(false);

  const [proxyOpen, setProxyOpen] = useState(false);
  const [proxyForm, setProxyForm] = useState({
    memberId: "",
    note: "",
  });
  const [proxyBusy, setProxyBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "ongoing" | "flagged" | "mine">("all");
  const [visible, setVisible] = useState(30);
  const [flagBusyId, setFlagBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      const logsRes = await apiGet("/api/attendance");
      setLogs(asArray<AttendanceLog>(logsRes, "attendance"));

      if (canModerate) {
        const membersRes = await apiGet("/api/team/members");
        setProfiles(asArray<Profile>(membersRes, "members"));
      }
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "讀取簽到紀錄失敗");
    } finally {
      setLoading(false);
    }
  }, [profile, canModerate]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeLog = logs.find((l) => l.profile_id === profile?.id && !l.check_out_at);

  const nameOf = (id: string) => {
    if (id === profile?.id) return "我";
    return profiles.find((p) => p.id === id)?.name ?? "未知成員";
  };

  async function handleCheckIn(e: FormEvent) {
    e.preventDefault();
    if (!profile || checkInBusy) return;
    setCheckInBusy(true);
    try {
      await apiPost("/api/attendance", {
        profileId: profile.id,
        note: checkInNote.trim() || null,
      });
    } catch (err) {
      setCheckInBusy(false);
      toast.error(err instanceof Error ? err.message : "簽到失敗，請稍後再試");
      return;
    }
    setCheckInBusy(false);
    toast.success("簽到成功");
    setCheckInOpen(false);
    setCheckInNote("");
    void load();
  }

  async function handleCheckOut(log: AttendanceLog) {
    if (checkOutBusy) return;
    setCheckOutBusy(true);
    // 簽退時數由 Worker 計算（duration_minutes）
    try {
      await apiPost(`/api/attendance/${encodeURIComponent(log.id)}/checkout`, {});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "簽退失敗，請稍後再試");
      return;
    } finally {
      setCheckOutBusy(false);
    }
    toast.success("已簽退");
    void load();
  }

  async function handleProxy(e: FormEvent) {
    e.preventDefault();
    if (!profile || !proxyForm.memberId || proxyBusy) return;
    setProxyBusy(true);
    try {
      await apiPost("/api/attendance", {
        profileId: proxyForm.memberId,
        note: proxyForm.note.trim() || null,
      });
    } catch (err) {
      setProxyBusy(false);
      toast.error(err instanceof Error ? err.message : "代簽失敗，請稍後再試");
      return;
    }
    setProxyBusy(false);
    toast.success("已代為簽到");
    setProxyOpen(false);
    setProxyForm({ memberId: "", note: "" });
    void load();
  }

  async function toggleFlag(log: AttendanceLog) {
    if (flagBusyId) return;
    setFlagBusyId(log.id);
    try {
      await apiPost(`/api/attendance/${encodeURIComponent(log.id)}/flag`, {
        flagged: !log.is_flagged,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "標記異常失敗，請稍後再試");
      return;
    } finally {
      setFlagBusyId(null);
    }
    void load();
  }

  const filtered = useMemo(() => logs
    .filter((log) => {
      if (filter === "ongoing") return !log.check_out_at;
      if (filter === "flagged") return !!log.is_flagged;
      if (filter === "mine") return log.profile_id === profile?.id;
      return true;
    })
    .filter((log) => matchesQuery(query, [nameOf(log.profile_id), log.note]))
    .slice()
    .sort((a, b) => (b.check_in_at ?? "").localeCompare(a.check_in_at ?? "")),
  // nameOf 依 profiles/profile 衍生，log 變化時一併重算即可。
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [logs, filter, query, profiles, profile?.id]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="簽到紀錄"
        description="記錄出席與自習時數"
        actions={
          canModerate ? (
            <Button variant="outline" onClick={() => setProxyOpen(true)}>
              <UserPlus className="mr-2 h-4 w-4" />
              代為簽到
            </Button>
          ) : undefined
        }
      />

      {/* 快速簽到 */}
      <Card className="rounded-2xl">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                activeLog
                  ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : "bg-primary/15 text-primary"
              }`}
            >
              {activeLog ? <LogOut className="h-6 w-6" /> : <LogIn className="h-6 w-6" />}
            </div>
            <div>
              {activeLog ? (
                <>
                  <p className="font-bold">已簽到</p>
                  <p className="text-sm text-muted-foreground">
                    開始於 <DateTime value={activeLog.check_in_at} withTime />
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold">尚未簽到</p>
                  <p className="text-sm text-muted-foreground">點擊「簽到」記錄本次出席</p>
                </>
              )}
            </div>
          </div>
          {activeLog ? (
            <Button variant="outline" disabled={checkOutBusy}
              onClick={() => void handleCheckOut(activeLog)}>
              <LogOut className="mr-2 h-4 w-4" />
              {checkOutBusy ? "簽退中…" : "簽退"}
            </Button>
          ) : (
            <Button onClick={() => setCheckInOpen(true)}>
              <LogIn className="mr-2 h-4 w-4" />
              簽到
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="att-search" label="搜尋簽到紀錄" placeholder={canModerate ? "搜尋成員姓名或備註" : "搜尋備註"}
          value={query} onChange={(v) => { setQuery(v); setVisible(30); }} />
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="簽到紀錄篩選" onKeyDown={radioGroupKeyDown}>
        {([["all", "全部"], ["ongoing", "進行中"], ...(canModerate ? [["flagged", "異常"], ["mine", "只看我的"]] as const : [])] as const).map(([id, label], idIdx, arr) => (
          <Button key={id} size="sm" variant={filter === id ? "default" : "outline"}
            className="min-h-11 rounded-lg" role="radio" aria-checked={filter === id}
            tabIndex={radioTabIndex(idIdx, arr.findIndex(([x]) => x === filter) >= 0 ? arr.findIndex(([x]) => x === filter) : null)}
            onClick={() => { setFilter(id); setVisible(30); }}>
            {label}
          </Button>
        ))}
        </div>
      </div>
      {loadError && !loading && <LoadError message={loadError} onRetry={() => void load()} />}
      {loading ? (
        <div role="status" aria-busy="true" aria-label="簽到紀錄載入中" className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : loadError ? null : filtered.length === 0 ? (
        <EmptyState
          title={query || filter !== "all" ? "沒有符合條件的簽到紀錄" : "尚無簽到紀錄"}
          hint={query || filter !== "all" ? "清除搜尋或切回「全部」看其他紀錄。" : "按上方「簽到」記錄本次出席，紀錄會顯示在這裡。"}
          action={query || filter !== "all" ? (
            <Button variant="outline" className="mt-2 min-h-11 rounded-xl"
              onClick={() => { setQuery(""); setFilter("all"); }}>清除篩選</Button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-3">
          {filtered.slice(0, visible).map((log) => (
            <Card key={log.id} className="rounded-2xl">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <CalendarCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {log.is_flagged && (
                      <Badge variant="destructive">
                        <Flag className="mr-1 h-3 w-3" />
                        異常
                      </Badge>
                    )}
                    {canModerate && (
                      <span className="text-xs text-muted-foreground">
                        {nameOf(log.profile_id)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <DateTime value={log.check_in_at} withTime />
                    {log.check_out_at
                      ? <> · 簽退 <DateTime value={log.check_out_at} withTime /></>
                      : " · 進行中"}
                    {log.duration_minutes != null &&
                      ` · ${formatDuration(log.duration_minutes)}`}
                  </p>
                  {log.note && <p className="mt-1 text-sm">{log.note}</p>}
                </div>
                {canModerate && (
                  <Button
                    variant={log.is_flagged ? "outline" : "ghost"}
                    size="sm"
                    className="min-h-11 rounded-xl"
                    disabled={flagBusyId === log.id}
                    aria-label={`${log.is_flagged ? "取消旗標" : "標記異常"}：${nameOf(log.profile_id)} ${formatDate(log.check_in_at, true)}`}
                    onClick={() => void toggleFlag(log)}
                  >
                    <Flag className="mr-2 h-4 w-4" />
                    {log.is_flagged ? "取消旗標" : "標記"}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
          <ShowMore shown={visible} total={filtered.length} unit="筆紀錄"
            onMore={() => setVisible((v) => v + 30)} />
        </div>
      )}

      {/* 簽到 */}
      <Dialog open={checkInOpen} onOpenChange={setCheckInOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>簽到</DialogTitle>
            <DialogDescription>記錄本次出席</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCheckIn} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="checkin-note">備註（選填）</Label>
              <Input
                id="checkin-note"
                value={checkInNote}
                onChange={(e) => setCheckInNote(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCheckInOpen(false)}>
                取消
              </Button>
              <Button type="submit" aria-busy={checkInBusy} disabled={checkInBusy}>
                {checkInBusy ? "簽到中…" : "簽到"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 代為簽到 */}
      <Dialog open={proxyOpen} onOpenChange={setProxyOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>代為簽到</DialogTitle>
            <DialogDescription>為其他成員建立出席紀錄</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleProxy} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="proxy-member">成員</Label>
              <Select
                value={proxyForm.memberId}
                onValueChange={(v) => setProxyForm({ ...proxyForm, memberId: v })}
              >
                <SelectTrigger id="proxy-member" className="min-h-11 rounded-xl">
                  <SelectValue placeholder="選擇成員" />
                </SelectTrigger>
                <SelectContent>
                  {profiles.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name ?? "未命名"} {p.student_id ? `· ${p.student_id}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="proxy-note">備註（選填）</Label>
              <Input
                id="proxy-note"
                value={proxyForm.note}
                onChange={(e) => setProxyForm({ ...proxyForm, note: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setProxyOpen(false)}>
                取消
              </Button>
              <Button type="submit" aria-busy={proxyBusy} disabled={proxyBusy || !proxyForm.memberId}>
                {proxyBusy ? "簽到中…" : "代為簽到"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
