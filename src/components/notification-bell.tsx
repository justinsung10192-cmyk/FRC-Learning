import { Bell, BellOff, Loader2 } from "lucide-react";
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

export function NotificationBell() {
  const { supported, permission, subscribed, busy, subscribe, unsubscribe } =
    usePushNotifications();

  if (!supported) return null;

  const denied = permission === "denied";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="推播通知"
          className={subscribed ? "text-primary" : ""}
        >
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : subscribed ? (
            <Bell className="h-5 w-5" />
          ) : (
            <BellOff className="h-5 w-5" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 rounded-xl p-2">
        <DropdownMenuLabel>推播通知</DropdownMenuLabel>
        <p className="px-2 py-1.5 text-sm text-muted-foreground">
          {denied
            ? "通知權限已被封鎖，請到瀏覽器設定中允許通知後再試。"
            : subscribed
              ? "目前已開啟，可即時收到社團公告與活動通知。"
              : "尚未開啟，開啟後可即時收到社團公告與活動通知。"}
        </p>
        <DropdownMenuSeparator />
        {subscribed ? (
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
