// 站內通知中心（訊息匣，2026-12-14）：簽核結果、作業截止提醒、公告、
// 推播與 Discord 公告同步進這裡；未讀標示、點按標記已讀並前往連結。
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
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

  const load = useCallback(async () => {
    try {
      const d = await fetchNotifications(unreadOnly);
      setItems(d.notifications);
      setUnreadCount(d.unreadCount);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "讀取通知失敗");
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => { void load(); }, [load]);

  async function handleReadAll() {
    try {
      const marked = await markAllNotificationsRead();
      toast.success(marked > 0 ? `已將 ${marked} 則通知標記為已讀` : "沒有未讀通知");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失敗");
    }
  }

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
          <Button variant="outline" className="rounded-xl" onClick={() => void handleReadAll()}>
            <CheckCheck className="mr-2 h-4 w-4" /> 全部標記已讀
          </Button>
        )}
      />
      <div className="flex items-center gap-2">
        <Button
          size="sm" variant={unreadOnly ? "outline" : "default"} className="rounded-lg"
          onClick={() => setUnreadOnly(false)}
        >
          全部
        </Button>
        <Button
          size="sm" variant={unreadOnly ? "default" : "outline"} className="rounded-lg"
          onClick={() => setUnreadOnly(true)}
        >
          只看未讀{unreadCount > 0 ? `（${unreadCount}）` : ""}
        </Button>
      </div>
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="flex flex-col items-center gap-2 p-10 text-center text-muted-foreground">
            <Bell className="h-8 w-8" />
            <p>{unreadOnly ? "沒有未讀通知。" : "訊息匣是空的。"}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Link
              key={item.id}
              to={item.url && item.url.startsWith("/") ? item.url : "/notifications"}
              onClick={() => handleOpen(item)}
              className="block"
            >
              <Card className={`rounded-2xl transition-colors hover:bg-muted/50 ${item.read ? "opacity-70" : "border-primary/40"}`}>
                <CardContent className="space-y-1.5 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.read && <span className="h-2 w-2 rounded-full bg-primary" aria-label="未讀" />}
                    <Badge variant="secondary">{KIND_LABELS[item.kind] || item.kind}</Badge>
                    <h2 className="font-bold">{item.title}</h2>
                  </div>
                  {item.body && (
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.body}</p>
                  )}
                  <p className="text-xs text-muted-foreground">{formatDate(item.createdAt, true)}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
