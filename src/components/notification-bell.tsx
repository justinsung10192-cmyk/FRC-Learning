import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Bell, BellOff, Inbox, Loader2, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { fetchUnreadCount } from "@/lib/team-ops-api";

export function NotificationBell() {
  const { supported, permission, subscribed, busy, subscribe, unsubscribe } =
    usePushNotifications();
  const { pathname } = useLocation();
  const [unread, setUnread] = useState(0);

  // 站內訊息匣未讀數（與手機推播開關無關，沒開推播也看得到）。
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetchUnreadCount()
        .then((n) => { if (!cancelled) setUnread(n); })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(() => {
      if (!document.hidden) load();
    }, 60_000);
    // 回到前景立刻更新未讀數，不等下一個 60 秒輪詢。
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  const denied = permission === "denied";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={unread > 0 ? `通知，${unread} 則未讀` : "通知"}
          aria-busy={busy}
          className={`relative h-11 w-11 ${subscribed ? "text-primary" : ""}`}
        >
          {busy ? (
            <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
          ) : subscribed ? (
            <Bell className="h-5 w-5" />
          ) : (
            <BellOff className="h-5 w-5" />
          )}
          {unread > 0 && (
            <span aria-hidden className="absolute -right-0.5 -top-0.5 whitespace-nowrap rounded-full bg-destructive px-1 py-0.5 text-[10px] font-bold leading-none text-destructive-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 rounded-xl p-2">
        <DropdownMenuLabel>通知</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link to="/notifications">
            <Inbox className="mr-2 h-4 w-4" />
            訊息匣{unread > 0 ? `（${unread} 則未讀）` : ""}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/announcements">
            <Megaphone className="mr-2 h-4 w-4" />
            站內公告
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>手機推播</DropdownMenuLabel>
        <p className="px-2 py-1.5 text-sm text-muted-foreground">
          {!supported
            ? "此裝置/瀏覽器不支援手機推播；站內訊息匣仍可查看所有通知。"
            : denied
            ? "通知權限已被封鎖，請到瀏覽器設定中允許通知後再試。"
            : subscribed
              ? "目前已開啟，可即時收到社團公告與活動通知。"
              : "尚未開啟，開啟後可即時收到社團公告與活動通知。"}
        </p>
        {supported && <DropdownMenuSeparator />}
        {!supported ? null : subscribed ? (
          <DropdownMenuItem
            onSelect={() => void unsubscribe()}
            disabled={busy}
          >
            <BellOff className="mr-2 h-4 w-4" />
            關閉通知
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            onSelect={() => void subscribe()}
            disabled={busy || denied}
          >
            <Bell className="mr-2 h-4 w-4" />
            開啟通知
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
