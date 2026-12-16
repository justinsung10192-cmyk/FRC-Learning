import { useState } from "react";
import { Inbox, KeyRound, LogOut, Megaphone, Moon, Sun, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { useTheme } from "@/components/theme-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { displayRoleOf, RoleBadge } from "@/components/role-badge";
import { NotificationBell } from "@/components/notification-bell";
import { apiPost } from "@/lib/api";

export function AppHeader() {
  const { profile, logout, refresh } = useProfile();
  const { resolvedTheme, setTheme } = useTheme();

  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);

  const displayName = profile?.name ?? profile?.email ?? "社員";
  const initials = displayName.slice(0, 1).toUpperCase();

  async function redeemCode() {
    const trimmed = code.trim();
    if (!trimmed || !profile || codeBusy) return;
    setCodeBusy(true);
    try {
      await apiPost("/api/admin/redeem", { code: trimmed });
      toast.success("已取得管理員權限");
      setCodeOpen(false);
      setCode("");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "授權代碼錯誤，請確認代碼是否正確後再試");
    } finally {
      setCodeBusy(false);
    }
  }

  return (
    <header className="sticky top-0 z-20 flex min-h-16 print:hidden items-center gap-3 border-b bg-background/80 py-2 backdrop-blur pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]"
      style={{ paddingTop: "calc(0.5rem + env(safe-area-inset-top))" }}>
      <SidebarTrigger />
      <div className="ml-auto flex items-center gap-2">
        <NotificationBell />
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          aria-label={resolvedTheme === "dark" ? "切換為淺色模式" : "切換為深色模式"}
        >
          {resolvedTheme === "dark" ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Moon className="h-5 w-5" />
          )}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full outline-none ring-ring focus-visible:ring-2"
              aria-label={`開啟使用者選單（${displayName}）`}
            >
              <Avatar className="h-9 w-9 border">
                <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="bg-primary/15 text-sm font-bold text-primary">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60 rounded-xl">
            <DropdownMenuLabel>
              <div className="flex flex-col gap-1.5">
                <span className="truncate font-semibold">{displayName}</span>
                {profile && (
                  <div className="flex flex-wrap items-center gap-2">
                    <RoleBadge role={displayRoleOf(profile)} />
                    {profile.student_id && (
                      <span className="text-xs text-muted-foreground">
                        #{profile.student_id}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/account">
                <UserRound className="mr-2 h-4 w-4" />
                個人資料與密碼
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/notifications">
                <Inbox className="mr-2 h-4 w-4" />
                訊息匣
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/announcements">
                <Megaphone className="mr-2 h-4 w-4" />
                站內公告
              </Link>
            </DropdownMenuItem>
            {profile?.role !== "admin" && (
              <DropdownMenuItem onClick={() => setCodeOpen(true)}>
                <KeyRound className="mr-2 h-4 w-4" />
                輸入授權代碼
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => void logout()}>
              <LogOut className="mr-2 h-4 w-4" />
              登出
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={codeOpen} onOpenChange={setCodeOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>輸入授權代碼</DialogTitle>
            <DialogDescription>
              輸入有效的管理員授權代碼以取得管理員權限。
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void redeemCode();
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="admin-code">授權代碼</Label>
              <Input
                id="admin-code"
                // 手機上 autoFocus 會立刻跳出鍵盤遮住對話框；比照登入頁，
                // 只有桌面寬度才自動聚焦。
                autoFocus={typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches}
                autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                placeholder="請輸入授權代碼"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCodeOpen(false)}
              >
                取消
              </Button>
              <Button type="submit" aria-busy={codeBusy} disabled={codeBusy || !code.trim()}>
                {codeBusy ? "驗證中…" : "確認"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </header>
  );
}
