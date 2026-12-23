import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BookOpen,
  Bot,
  CalendarCheck,
  ClipboardList,
  Globe,
  GraduationCap,
  History,
  LayoutDashboard,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Trophy,
  BarChart3,
  DraftingCompass,
  Wrench,
  ClipboardCheck,
  Radar,
  Cog,
  StickyNote,
  Users,
  Megaphone,
  Inbox,
  UserRound,
  Zap,
  Flag,
  FolderOpen,
  HeartHandshake,
  ListTodo,
  BookOpenCheck,
  Brain,
  ContactRound,
  LayoutTemplate,
  BookOpenText,
  ChevronRight,
  Briefcase,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { APP_NAME } from "@/lib/constants";
import { useProfile } from "@/context/ProfileContext";
import { fetchUnreadCount } from "@/lib/team-ops-api";
import { preloadRoute, scheduleIdlePreload } from "@/lib/route-preload";

type NavLeaf = {
  title: string;
  to: string;
  icon: LucideIcon;
  exact?: boolean;
  badge?: "unread";
};
type NavGroup = {
  key: string;
  title: string;
  icon: LucideIcon;
  // 有 to 的父節點：點文字進該頁，右側箭頭展開/收合子項；
  // 無 to 的父節點：整列為展開/收合按鈕。
  to?: string;
  children: NavLeaf[];
};
type NavNode = NavLeaf | NavGroup;

// 樹狀整理（最多兩層）：六主線收進「技能主線入口」之下，
// 課程作業/AI 除錯同屬學習，一併收進該分組；隊務另成一組。
const NAV_ITEMS: NavNode[] = [
  { title: "隊員首頁", to: "/dashboard", icon: LayoutDashboard, exact: true },
  { title: "站內公告", to: "/announcements", icon: Megaphone },
  { title: "訊息匣", to: "/notifications", icon: Inbox, badge: "unread" as const },
  {
    key: "tracks",
    title: "技能主線入口",
    to: "/learn",
    icon: GraduationCap,
    children: [
      { title: "程式主線", to: "/learn#programming-track", icon: Bot },
      { title: "繪圖主線（Fusion）", to: "/learn/fusion", icon: DraftingCompass },
      { title: "加工主線", to: "/learn/machining", icon: Wrench },
      { title: "配電與氣動主線", to: "/learn/electrical", icon: Zap },
      { title: "比賽實務主線", to: "/learn/competition", icon: Flag },
      { title: "公關行政主線", to: "/learn/outreach", icon: HeartHandshake },
      { title: "課程作業", to: "/learn/assignments", icon: ListTodo },
      { title: "AI 除錯", to: "/ai", icon: Sparkles },
      { title: "學習強化（錯題／審查／成就）", to: "/learning-hub", icon: Brain },
    ],
  },
  {
    key: "team",
    title: "隊務",
    icon: Briefcase,
    children: [
      { title: "簽到", to: "/attendance", icon: CalendarCheck },
      { title: "排行榜與徽章", to: "/leaderboard", icon: Trophy },
      { title: "教材檔案", to: "/courses", icon: BookOpen },
      { title: "集會", to: "/meetings", icon: Users },
      { title: "隊伍檔案", to: "/team-files", icon: FolderOpen },
      { title: "集思廣益", to: "/brainstorming", icon: Lightbulb },
      { title: "作業", to: "/assignments", icon: ClipboardList },
      { title: "白板", to: "/whiteboards", icon: StickyNote },
      { title: "賽季工具組", to: "/season-tools", icon: Radar },
      { title: "皮帶輪生成器", to: "/pulley", icon: Cog },
    ],
  },
  { title: "個人資料與密碼", to: "/account", icon: UserRound },
  { title: "官方網站", to: "/", icon: Globe, exact: true },
];

const NAV_GROUPS = NAV_ITEMS.filter(
  (item): item is NavGroup => "children" in item,
);
const SIDEBAR_GROUPS_STORAGE_KEY = "frc-sidebar-open-groups";

function loadOpenGroups(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_GROUPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(([, v]) => typeof v === "boolean"),
    ) as Record<string, boolean>;
  } catch {
    return {};
  }
}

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
    // 背景分頁不輪詢（省電與 Worker 配額）；回到前景立刻更新，不等下一個 60 秒。
    const timer = window.setInterval(() => {
      if (!document.hidden) load();
    }, 60_000);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);
  const { profile, canModerate } = useProfile();
  const { isMobile, setOpenMobile, state: sidebarState, setOpen: setSidebarOpen } = useSidebar();
  // 樹狀分組展開狀態：記住使用者選擇（localStorage），預設收合。
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(loadOpenGroups);
  const setGroupOpen = (key: string, open: boolean) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [key]: open };
      try {
        window.localStorage.setItem(SIDEBAR_GROUPS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // 儲存失敗（無痕模式等）不影響本次操作。
      }
      return next;
    });
  };
  // 手機版點選選單後自動關閉側欄，不要遮住剛開啟的頁面。
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };
  // 導覽意圖預載：游標移上/鍵盤聚焦/手指觸碰連結時先載該頁 chunk，
  // 點擊時直接命中快取少等一次下載（省流量/2g/離線守門在
  // lib/route-preload.ts；/account、/ 在首包、/ai 未登記，
  // preloadRoute 會自動略過）。
  const preloadProps = (to: string) => ({
    onMouseEnter: () => preloadRoute(to),
    onFocus: () => preloadRoute(to),
    onTouchStart: () => preloadRoute(to),
  });
  // 登入後閒置時預載最常去的主要路由（逐個載、不搶頻寬）。
  useEffect(() => scheduleIdlePreload(), []);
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
  const isGroupActive = (group: NavGroup) =>
    (group.to ? isActive(group.to) : false) ||
    group.children.some((child) => isActive(child.to, child.exact));
  // 目前所在頁面屬於某分組時自動展開該分組（使用者仍可手動收合，
  // 下次換頁進入該分組時會再自動展開）。
  useEffect(() => {
    for (const group of NAV_GROUPS) {
      const hasActiveChild = group.children.some((child) =>
        isActive(child.to, child.exact),
      );
      if (hasActiveChild && !openGroups[group.key]) {
        setGroupOpen(group.key, true);
      }
    }
    // 只在換頁時判斷，避免使用者手動收合後被同一頁面立刻展開。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/dashboard" className="gap-3" onClick={closeOnMobile} {...preloadProps("/dashboard")}>
                <img src="/team-logo.png" alt="" width={32} height={32} decoding="async"
                  className="h-8 w-8 shrink-0 rounded-full bg-white object-contain ring-1 ring-border" />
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
            {NAV_ITEMS.map((item) => {
              if (!("children" in item)) {
                const active = isActive(item.to, item.exact);
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
                      <Link
                        to={item.to}
                        onClick={closeOnMobile}
                        {...preloadProps(item.to)}
                        aria-current={active ? "page" : undefined}
                        aria-label={
                          item.badge === "unread" && unread > 0
                            ? `${item.title}，${unread} 則未讀`
                            : undefined
                        }
                      >
                        <item.icon aria-hidden />
                        <span>{item.title}</span>
                        {item.badge === "unread" && unread > 0 && (
                          <span aria-hidden className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-primary-foreground">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              }
              const group = item;
              const open = openGroups[group.key] ?? false;
              const subId = `sidebar-sub-${group.key}`;
              const toggle = () => {
                // 桌機圖示收合模式下子項不顯示，先展開側欄再展開分組。
                if (!isMobile && sidebarState === "collapsed") {
                  setSidebarOpen(true);
                  setGroupOpen(group.key, true);
                  return;
                }
                setGroupOpen(group.key, !open);
              };
              return (
                <SidebarMenuItem key={group.key}>
                  {group.to ? (
                    <>
                      <SidebarMenuButton
                        asChild
                        isActive={isGroupActive(group)}
                        tooltip={group.title}
                      >
                        <Link
                          to={group.to}
                          onClick={closeOnMobile}
                          {...preloadProps(group.to)}
                          className="pr-9"
                          aria-current={isActive(group.to) ? "page" : undefined}
                        >
                          <group.icon aria-hidden />
                          <span>{group.title}</span>
                        </Link>
                      </SidebarMenuButton>
                      <SidebarMenuAction
                        type="button"
                        onClick={toggle}
                        aria-expanded={open}
                        aria-controls={subId}
                        aria-label={`${open ? "收合" : "展開"}「${group.title}」子選單`}
                        className="min-h-11 min-w-11"
                      >
                        <ChevronRight
                          aria-hidden
                          className={`transition-transform ${open ? "rotate-90" : ""}`}
                        />
                      </SidebarMenuAction>
                    </>
                  ) : (
                    <SidebarMenuButton
                      type="button"
                      onClick={toggle}
                      isActive={isGroupActive(group)}
                      tooltip={group.title}
                      aria-expanded={open}
                      aria-controls={subId}
                    >
                      <group.icon aria-hidden />
                      <span>{group.title}</span>
                      <ChevronRight
                        aria-hidden
                        className={`ml-auto transition-transform ${open ? "rotate-90" : ""}`}
                      />
                    </SidebarMenuButton>
                  )}
                  {open && (
                    <SidebarMenuSub id={subId}>
                      {group.children.map((child) => {
                        const active = isActive(child.to, child.exact);
                        return (
                          <SidebarMenuSubItem key={child.to}>
                            <SidebarMenuSubButton
                              asChild
                              isActive={active}
                              className="min-h-11"
                            >
                              <Link
                                to={child.to}
                                onClick={closeOnMobile}
                                {...preloadProps(child.to)}
                                aria-current={active ? "page" : undefined}
                              >
                                <child.icon aria-hidden />
                                <span>{child.title}</span>
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        );
                      })}
                    </SidebarMenuSub>
                  )}
                </SidebarMenuItem>
              );
            })}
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
                  <Link to="/admin/tracks" onClick={closeOnMobile} {...preloadProps("/admin/tracks")} aria-current={isActive("/admin/tracks") ? "page" : undefined}>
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
                  <Link to="/admin/teaching" onClick={closeOnMobile} {...preloadProps("/admin/teaching")} aria-current={isActive("/admin/teaching") ? "page" : undefined}>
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
                  <Link to="/admin/public-profiles" onClick={closeOnMobile} {...preloadProps("/admin/public-profiles")} aria-current={isActive("/admin/public-profiles") ? "page" : undefined}>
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
                  <Link to="/admin/site-content" onClick={closeOnMobile} {...preloadProps("/admin/site-content")} aria-current={isActive("/admin/site-content") ? "page" : undefined}>
                    <LayoutTemplate />
                    <span>官網內容管理</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/admin/course-content")}
                  tooltip="課程內容管理"
                >
                  <Link to="/admin/course-content" onClick={closeOnMobile} {...preloadProps("/admin/course-content")} aria-current={isActive("/admin/course-content") ? "page" : undefined}>
                    <BookOpenText />
                    <span>課程內容管理</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/admin/legacy")}
                  tooltip="傳承與招募"
                >
                  <Link to="/admin/legacy" onClick={closeOnMobile} {...preloadProps("/admin/legacy")} aria-current={isActive("/admin/legacy") ? "page" : undefined}>
                    <History />
                    <span>傳承與招募</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={isActive("/attendance-report")}
                  tooltip="出席率報表"
                >
                  <Link to="/attendance-report" onClick={closeOnMobile} {...preloadProps("/attendance-report")} aria-current={isActive("/attendance-report") ? "page" : undefined}>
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
                  <Link to="/admin" onClick={closeOnMobile} {...preloadProps("/admin")} aria-current={isActive("/admin") ? "page" : undefined}>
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
