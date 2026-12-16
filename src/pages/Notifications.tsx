import { radioGroupKeyDown } from "@/lib/quiz-keyboard";
// 站內通知中心（訊息匣，2026-12-14）：簽核結果、作業截止提醒、公告、
// 推播與 Discord 公告同步進這裡；未讀標示、點按標記已讀並前往連結。
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, LoadError, LoadingState, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DateTime } from "@/components/date-time";
import {
  fetchNotifications, markAllNotificationsRead, markNotificationRead,
  type InboxNotification,
} from "@/lib/team-ops-api";

const KIND_LABELS: Record<string, string> = {
  announcement: "公告",
  discord: "Discord 公告",
  push: "推播",
  signoff_submitted: "簽核提交",
  signoff_review: "簽核結果",
  assignment_due: "作業截止",
  assignment_graded: "作業批改",
  assignment_feedback: "作業回饋",
  role: "角色變更",
  security: "帳號安全",
  system: "系統",
};

export default function Notifications() {
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [visible, setVisible] = useState(30);
  const [readAllBusy, setReadAllBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await fetchNotifications(unreadOnly);
      setItems(d.notifications);
      setUnreadCount(d.unreadCount);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "讀取通知失敗");
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => { void load(); }, [load]);

  async function handleReadAll() {
    if (readAllBusy) return;
    setReadAllBusy(true);
    try {
      const marked = await markAllNotificationsRead();
      toast.success(marked > 0 ? `已將 ${marked} 則通知標記為已讀` : "沒有未讀通知");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "全部標記已讀失敗，請稍後再試");
    } finally {
      setReadAllBusy(false);
    }
  }

  const kinds = useMemo(() => [...new Set(items.map((i) => i.kind))], [items]);
  const filtered = useMemo(
    () => items.filter((i) =>
      (kind === "all" || i.kind === kind) &&
      matchesQuery(query, [i.title, i.body, KIND_LABELS[i.kind] ?? i.kind])),
    [items, kind, query],
  );

  function handleOpen(item: InboxNotification) {
    if (!item.read) {
      // 背景標記已讀，不擋導航。
      void markNotificationRead(item.id).catch(() => undefined);
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      setUnreadCount((n) => Math.max(0, n - 1));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="訊息匣"
        description="簽核結果、作業截止提醒、公告與推播都會同步到這裡，沒開手機推播也看得到。"
        actions={(
          <Button variant="outline" className="min-h-11 rounded-xl" disabled={readAllBusy || unreadCount === 0} onClick={() => void handleReadAll()}>
            <CheckCheck className="mr-2 h-4 w-4" /> {readAllBusy ? "處理中…" : "全部標記已讀"}
          </Button>
        )}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="通知篩選" onKeyDown={radioGroupKeyDown}>
        <Button
          size="sm" variant={unreadOnly ? "outline" : "default"} className="min-h-11 rounded-lg"
          role="radio" aria-checked={!unreadOnly} tabIndex={!unreadOnly ? 0 : -1}
          onClick={() => { setUnreadOnly(false); setVisible(30); }}
        >
          全部
        </Button>
        <Button
          size="sm" variant={unreadOnly ? "default" : "outline"} className="min-h-11 rounded-lg"
          role="radio" aria-checked={unreadOnly} tabIndex={unreadOnly ? 0 : -1}
          onClick={() => { setUnreadOnly(true); setVisible(30); }}
        >
          只看未讀{unreadCount > 0 ? `（${unreadCount}）` : ""}
        </Button>
        </div>
        <SearchField id="notif-search" label="搜尋通知" placeholder="搜尋標題或內容"
          value={query} onChange={(v) => { setQuery(v); setVisible(30); }} />
        {kinds.length > 1 && (
          <>
            <label htmlFor="notif-kind" className="sr-only">依類型篩選通知</label>
            <select id="notif-kind" value={kind}
              onChange={(e) => { setKind(e.target.value); setVisible(30); }}
              className="min-h-11 rounded-xl border bg-background px-3 py-2 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="all">全部類型</option>
              {kinds.map((k) => <option key={k} value={k}>{KIND_LABELS[k] || k}</option>)}
            </select>
          </>
        )}
      </div>
      {loadError && !loading && <LoadError message={loadError} onRetry={() => void load()} />}
      {loading ? (
        <LoadingState label="通知載入中…">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </LoadingState>
      ) : loadError ? null : filtered.length === 0 ? (
        <EmptyState
          title={query || kind !== "all" ? "沒有符合篩選的通知" : unreadOnly ? "沒有未讀通知" : "訊息匣是空的"}
          hint={query || kind !== "all" ? "清除搜尋或改選「全部類型」看其他通知。" : unreadOnly ? "都看完了。切回「全部」可回顧之前的通知。" : "公告、簽核結果與作業提醒會同步到這裡；也可以先去看站內公告。"}
          action={query || kind !== "all" ? (
            <Button variant="outline" className="mt-2 min-h-11 rounded-xl"
              onClick={() => { setQuery(""); setKind("all"); }}>清除篩選</Button>
          ) : !unreadOnly && items.length === 0 ? (
            <Button asChild variant="outline" className="mt-2 min-h-11 rounded-xl">
              <Link to="/announcements">查看站內公告</Link>
            </Button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-3">
          {filtered.slice(0, visible).map((item) => (
            <Link
              key={item.id}
              to={item.url && item.url.startsWith("/") ? item.url : "/notifications"}
              onClick={() => handleOpen(item)}
              className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className={`rounded-2xl transition-colors hover:bg-muted/50 ${item.read ? "opacity-70" : "border-primary/40"}`}>
                <CardContent className="space-y-1.5 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.read && <><span className="h-2 w-2 rounded-full bg-primary" aria-hidden /><span className="sr-only">未讀：</span></>}
                    <Badge variant="secondary">{KIND_LABELS[item.kind] || item.kind}</Badge>
                    <h2 className="font-bold">{item.title}</h2>
                  </div>
                  {item.body && (
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.body}</p>
                  )}
                  <p className="text-xs text-muted-foreground"><DateTime value={item.createdAt} withTime /></p>
                </CardContent>
              </Card>
            </Link>
          ))}
          <ShowMore shown={visible} total={filtered.length} unit="則通知"
            onMore={() => setVisible((v) => v + 30)} />
        </div>
      )}
    </div>
  );
}
