import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Bot,
  ClipboardList,
  DraftingCompass,
  GraduationCap,
  Wrench,
  Lightbulb,
  Sparkles,
  StickyNote,
  Users,
  Megaphone,
  Trophy,
  Zap,
  Flag,
  HeartHandshake,
  ListTodo,
  Radar,
  Brain,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet, asArray } from "@/lib/api";
import { DateTime } from "@/components/date-time";
import type { Meeting } from "@/lib/types";

const QUICK_LINKS = [
  { to: "/learn", title: "技能主線入口", desc: "六條技能主線", icon: GraduationCap, className: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300" },
  { to: "/learn#programming-track", title: "程式主線", desc: "組裝機器人程式", icon: Bot, className: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300" },
  { to: "/learn/fusion", title: "繪圖主線（Fusion）", desc: "Fusion 建模設計", icon: DraftingCompass, className: "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300" },
  { to: "/learn/machining", title: "加工主線", desc: "加工與安全實作", icon: Wrench, className: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" },
  { to: "/ai", title: "AI 除錯", desc: "程式除錯助手", icon: Sparkles, className: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" },
  { to: "/attendance", title: "簽到", desc: "記錄出勤", icon: CalendarCheck, className: "bg-cyan-100 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-300" },
  { to: "/courses", title: "教材檔案", desc: "學習教材", icon: BookOpen, className: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" },
  { to: "/meetings", title: "集會", desc: "會議紀錄", icon: Users, className: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300" },
  { to: "/brainstorming", title: "集思廣益", desc: "提案投票", icon: Lightbulb, className: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" },
  { to: "/assignments", title: "作業", desc: "繳交回饋", icon: ClipboardList, className: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300" },
  { to: "/whiteboards", title: "白板", desc: "協作便條", icon: StickyNote, className: "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300" },
  // WCAG 2.4.5：補齊側欄有、首頁快速連結缺的頁面，讓主要功能不只靠側欄一種方式到達
  { to: "/announcements", title: "站內公告", desc: "隊伍最新通知", icon: Megaphone, className: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" },
  { to: "/learn/electrical", title: "配電與氣動主線", desc: "配電與氣動原理", icon: Zap, className: "bg-yellow-100 text-yellow-600 dark:bg-yellow-500/15 dark:text-yellow-300" },
  { to: "/learn/competition", title: "比賽實務主線", desc: "規則與賽場實務", icon: Flag, className: "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300" },
  { to: "/learn/outreach", title: "公關行政主線", desc: "公關與行政實務", icon: HeartHandshake, className: "bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300" },
  { to: "/learn/assignments", title: "課程作業", desc: "主線課程作業", icon: ListTodo, className: "bg-teal-100 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300" },
  { to: "/leaderboard", title: "排行榜與徽章", desc: "學習排行榜", icon: Trophy, className: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" },
  { to: "/season-tools", title: "賽季工具組", desc: "偵查與檢錄", icon: Radar, className: "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300" },
  { to: "/learning-hub", title: "學習強化", desc: "錯題複習與成就", icon: Brain, className: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300" },
];

export default function Index() {
  const { profile } = useProfile();
  const [stats, setStats] = useState({
    attendance: 0,
    submissions: 0,
    ideas: 0,
  });
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // 修掉 B 的 bug：卡片寫「我的」卻查全站總數。簽到／繳交改查本人計數
  // （端點支援 ?profileId=），提案維持全站總數（卡片本就寫「提案總數」）。
  useEffect(() => {
    if (!profile) return;
    setLoading(true);
    setLoadError(null);
    void (async () => {
      try {
        const nowIso = new Date().toISOString();
        const [attRes, subRes, ideaRes, meetRes] = await Promise.all([
          apiGet(`/api/attendance?profileId=${encodeURIComponent(profile.id)}`),
          apiGet(`/api/team/submissions?profileId=${encodeURIComponent(profile.id)}`),
          apiGet("/api/ideas"),
          apiGet("/api/meetings"),
        ]);
        const meetings = asArray<Meeting>(meetRes, "meetings")
          .filter((m) => m.meeting_date && m.meeting_date >= nowIso)
          .sort((a, b) => (a.meeting_date ?? "").localeCompare(b.meeting_date ?? ""))
          .slice(0, 3);
        setStats({
          attendance: asArray(attRes, "attendance").length,
          submissions: asArray(subRes, "submissions").length,
          ideas: asArray(ideaRes, "ideas").length,
        });
        setMeetings(meetings);
      } catch (err) {
        // 載入失敗要顯示錯誤與重試，不可把統計假裝成 0。
        console.error(err);
        setLoadError(err instanceof Error ? err.message : "載入失敗，請稍後再試。");
      } finally {
        setLoading(false);
      }
    })();
  }, [profile, reloadKey]);

  const firstName = (profile?.name ?? "社員").split(/[\s　]+/)[0];

  return (
    <div className="space-y-6">
      {/* 歡迎橫幅 */}
      <div className="rounded-3xl bg-primary p-6 text-primary-foreground sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <p className="text-sm font-medium text-primary-foreground/80">
              哈囉，{firstName} 歡迎回來！
            </p>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              今天也要一起加油 💪
            </h1>
          </div>
          {profile && (
            <div className="inline-flex rounded-full bg-white/20 px-4 py-2 text-sm font-semibold backdrop-blur">
              {profile.role === "admin"
                ? "管理員"
                : profile.teamRole === "officer"
                  ? "幹部"
                  : "社員"}
            </div>
          )}
        </div>
      </div>

      {loadError && !loading && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/50 p-4">
          <p className="text-sm text-destructive">統計資料載入失敗：{loadError}</p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            重新載入
          </button>
        </div>
      )}

      {/* 統計卡片 */}
      <div role={loading ? "status" : undefined} aria-busy={loading || undefined} aria-label={loading ? "統計載入中" : undefined} className="grid gap-4 sm:grid-cols-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))
        ) : loadError ? null : (
          <>
            <Card className="rounded-2xl">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                  <CalendarCheck className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-2xl font-black">{stats.attendance}</p>
                  <p className="text-sm text-muted-foreground">我的簽到次數</p>
                </div>
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                  <ClipboardList className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-2xl font-black">{stats.submissions}</p>
                  <p className="text-sm text-muted-foreground">我的作業繳交</p>
                </div>
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                  <Lightbulb className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-2xl font-black">{stats.ideas}</p>
                  <p className="text-sm text-muted-foreground">提案總數</p>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* 即將到來的集會 */}
        <Card className="rounded-2xl lg:col-span-1">
          <CardContent className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              <h2 className="font-bold">即將到來的集會</h2>
            </div>
            {meetings.length === 0 ? (
              <div className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
                <p>近期沒有排定的集會。</p>
                <Link to="/meetings" className="mt-2 inline-block font-medium text-primary underline-offset-4 hover:underline">
                  查看過去的集會紀錄 →
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {meetings.map((m) => (
                  <Link
                    key={m.id}
                    to="/meetings"
                    className="flex min-h-11 items-center justify-between gap-2 rounded-xl border p-3 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">{m.title}</p>
                      <p className="text-xs text-muted-foreground">
                        <DateTime value={m.meeting_date} withTime />
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 快速連結 */}
        <div className="lg:col-span-2">
          <div className="grid gap-3 sm:grid-cols-2">
            {QUICK_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="group flex min-h-11 items-center gap-3 rounded-2xl border bg-card p-4 transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${link.className}`}
                >
                  <link.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold">{link.title}</p>
                  <p className="text-sm text-muted-foreground">{link.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
