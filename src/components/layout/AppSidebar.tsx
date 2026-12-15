import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BookOpen,
  Bot,
  CalendarCheck,
  ClipboardList,
  Globe,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Trophy,
  BarChart3,
  DraftingCompass,
  Wrench,
  ClipboardCheck,
  StickyNote,
  Users,
  Megaphone,
  Inbox,
  UserRound,
  Zap,
  Flag,
  HeartHandshake,
  ListTodo,
  BookOpenCheck,
  ContactRound,
  LayoutTemplate,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { APP_NAME } from "@/lib/constants";
import { useProfile } from "@/context/ProfileContext";
import { fetchUnreadCount } from "@/lib/team-ops-api";

const NAV_ITEMS = [
  { title: "隊員首頁", to: "/dashboard", icon: LayoutDashboard, exact: true },
  { title: "站內公告", to: "/announcements", icon: Megaphone },
  { title: "訊息匣", to: "/notifications", icon: Inbox, badge: "unread" as const },
  { title: "技能主線入口", to: "/learn", icon: GraduationCap },
  { title: "程式主線", to: "/learn#programming-track", icon: Bot },
  { title: "繪圖主線（Fusion）", to: "/learn/fusion", icon: DraftingCompass },
  { title: "加工主線", to: "/learn/machining", icon: Wrench },
  { title: "配電與氣動主線", to: "/learn/electrical", icon: Zap },
  { title: "比賽實務主線", to: "/learn/competition", icon: Flag },
  { title: "公關行政主線", to: "/learn/outreach", icon: HeartHandshake },
  { title: "課程作業", to: "/learn/assignments", icon: ListTodo },
  { title: "AI 除錯", to: "/ai", icon: Sparkles },
  { title: "線上判題", to: "/oj", icon: TerminalSquare },
  { title: "簽到", to: "/attendance", icon: CalendarCheck },
  { title: "排行榜與徽章", to: "/leaderboard", icon: Trophy },
  { title: "教材檔案", to: "/courses", icon: BookOpen },
  { title: "集會", to: "/meetings", icon: Users },
  { title: "集思廣益", to: "/brainstorming", icon: Lightbulb },
  { title: "作業", to: "/assignments", icon: ClipboardList },
  { title: "白板", to: "/whiteboards", icon: StickyNote },
  { title: "個人資料與密碼", to: "/account", icon: UserRound },
  { title: "官方網站", to: "/", icon: Globe, exact: true },
];

export function AppSidebar() {
  const { pathname } = useLocation();
  const [unread, setUnread] = useState(0);
  // 訊息匣未讀徽章：進站與換頁時更新，另每 60 秒輪詢。
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetchUnreadCount()
        .then((n) => { if (!cancelled) setUnread(n); })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [pathname]);
  const { profile, canModerate } = useProfile();
  const { isMobile, setOpenMobile } = useSidebar();
  // 手機版點選選單後自動關閉側欄，不要遮住剛開啟的頁面。
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };
  const isActive = (to: string, exact?: boolean) => {
    if (exact) return pathname === to;
    // /learn 底下還有 assignments 與各技能主線子頁，只亮對應項目；
    // 程式主線課程頁 /learn/:lessonId 仍亮「技能主線入口」。
    if (to === "/learn") return pathname === "/learn";
    if (to === "/learn#programming-track") {
      return (
        /^\/learn\/[^/]+$/.test(pathname) &&
        !["/learn/assignments", "/learn/fusion", "/learn/machining", "/learn/electrical", "/learn/competition", "/learn/outreach"].includes(pathname)
      );
    }
    // /admin 是帳號管理本身，不可因 /admin/tracks 等子路徑一起亮起。
    if (to === "/admin") return pathname === "/admin";
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/dashboard" className="gap-3" onClick={closeOnMobile}>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="flex min-w-0 flex-col text-left">
                  <span className="truncate text-sm font-bold">{APP_NAME}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    社團管理與技能主線教學
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>功能選單</SidebarGroupLabel>
          <SidebarMenu>
            {NAV_ITEMS.map((item) => (
              <SidebarMenuItem key={item.to}>
                <SidebarMenuButton
                  asChild
                  isActive={isActive(item.to, item.exact)}
                  tooltip={item.title}
                >
                  <Link to={item.to} onClick={closeOnMobile}
                    aria-current={isActive(item.to, item.exact) ? "page" : undefined}
                    aria-label={"badge" in item && item.badge === "unread" && unread > 0
                      ? `${item.title}，${unread} 則未讀` : undefined}>
                    <item.icon aria-hidden />
                    <span>{item.title}</span>
                    {"badge" in item && item.badge === "unread" && unread > 0 && (
                      <span aria-hidden className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-primary-foreground">
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
        {canModerate && (
          <SidebarGroup>
            <SidebarGroupLabel>幹部</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/admin/tracks")}
                  tooltip="主線簽核與總覽"
                >
                  <Link to="/admin/tracks" onClick={closeOnMobile} aria-current={isActive("/admin/tracks") ? "page" : undefined}>
                    <ClipboardCheck />
                    <span>主線簽核與總覽</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/admin/teaching")}
                  tooltip="教學管理"
                >
                  <Link to="/admin/teaching" onClick={closeOnMobile} aria-current={isActive("/admin/teaching") ? "page" : undefined}>
                    <BookOpenCheck />
                    <span>教學管理</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/admin/public-profiles")}
                  tooltip="公開資料管理"
                >
                  <Link to="/admin/public-profiles" onClick={closeOnMobile} aria-current={isActive("/admin/public-profiles") ? "page" : undefined}>
                    <ContactRound />
                    <span>公開資料管理</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/admin/site-content")}
                  tooltip="官網內容管理"
                >
                  <Link to="/admin/site-content" onClick={closeOnMobile} aria-current={isActive("/admin/site-content") ? "page" : undefined}>
                    <LayoutTemplate />
                    <span>官網內容管理</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/attendance-report")}
                  tooltip="出席率報表"
                >
                  <Link to="/attendance-report" onClick={closeOnMobile} aria-current={isActive("/attendance-report") ? "page" : undefined}>
                    <BarChart3 />
                    <span>出席率報表</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        )}
        {profile?.role === "admin" && (
          <SidebarGroup>
            <SidebarGroupLabel>管理</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/admin")}
                  tooltip="帳號管理"
                >
                  <Link to="/admin" onClick={closeOnMobile} aria-current={isActive("/admin") ? "page" : undefined}>
                    <ShieldCheck />
                    <span>帳號管理</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
