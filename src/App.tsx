import { lazy, Suspense, type ComponentType } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "@/components/ProtectedRoute";
import SiteLockGate from "@/components/SiteLockGate";
import ErrorBoundary from "@/components/ErrorBoundary";
import RouteEffects from "@/components/RouteEffects";
import OfflineBanner from "@/components/OfflineBanner";
import OfficialSite from "./pages/public/OfficialSite";
import LegalNotice from "@/components/LegalNotice";
import { withChunkRecovery } from "@/lib/chunk-recovery";
import { routeLoaders } from "@/lib/route-preload";

// Bundle 切分（2026-12-14）：公開官網「/」留在首包，
// 登入區頁面（含隊務版面 AppLayout）全部 React.lazy，登入後才下載，
// 官網訪客不用先下載教學/判題/白板/管理後台的程式碼。
// 2026-12-17：「/account」與「/legal」改 lazy——兩頁連同其表單元件
// （公開檔案編輯器、Select/Switch 等）原本全進首包，官網訪客與直達
// /learn 的學員都得先下載；改 lazy 後首包只剩官網與全站外殼，
// 進該兩頁時才載入（Suspense 顯示「頁面載入中…」）。
// 所有 lazy 路由都經 withChunkRecovery 包裝（2026-12-16）：舊分頁
// 遇到新部署、chunk 檔名已換版而 import 失敗時，自動重新載入一次
// 取得新版（60 秒守門防迴圈，見 lib/chunk-recovery.ts）。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lazyRoute = <T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
) => lazy(withChunkRecovery(factory));

// 可預載路由的 import 工廠統一登記在 lib/route-preload.ts，
// 側欄 hover/focus/touch 與 idle 預載和這裡的 lazy 共用同一批工廠。
const AppLayout = lazyRoute(() =>
  import("@/components/layout/AppLayout").then((m) => ({ default: m.AppLayout })),
);
const Index = lazyRoute(routeLoaders["/dashboard"]);
const Attendance = lazyRoute(routeLoaders["/attendance"]);
const Courses = lazyRoute(routeLoaders["/courses"]);
const Meetings = lazyRoute(routeLoaders["/meetings"]);
const TeamFiles = lazyRoute(routeLoaders["/team-files"]);
const Whiteboards = lazyRoute(routeLoaders["/whiteboards"]);
const Brainstorming = lazyRoute(routeLoaders["/brainstorming"]);
const Assignments = lazyRoute(routeLoaders["/assignments"]);
const AdminAccounts = lazyRoute(routeLoaders["/admin"]);
const NotFound = lazyRoute(() => import("./pages/NotFound"));
const LearnIndex = lazyRoute(routeLoaders["/learn"]);
const LessonPage = lazyRoute(() => import("./pages/learn/LessonPage"));
const LearnAssignments = lazyRoute(routeLoaders["/learn/assignments"]);
const TrackIndex = lazyRoute(routeLoaders["/learn/fusion"]);
const TrackLessonPage = lazyRoute(() => import("./pages/learn/TrackLessonPage"));
const TracksAdminPage = lazyRoute(routeLoaders["/admin/tracks"]);
const AiDebug = lazyRoute(() => import("./pages/AiDebug"));
const TeachingAdmin = lazyRoute(routeLoaders["/admin/teaching"]);
const PublicProfilesAdmin = lazyRoute(routeLoaders["/admin/public-profiles"]);
const SiteContentAdmin = lazyRoute(routeLoaders["/admin/site-content"]);
const CourseContentAdmin = lazyRoute(routeLoaders["/admin/course-content"]);
const LegacyAdmin = lazyRoute(routeLoaders["/admin/legacy"]);
const Leaderboard = lazyRoute(routeLoaders["/leaderboard"]);
const AttendanceReport = lazyRoute(routeLoaders["/attendance-report"]);
const GamePage = lazyRoute(() => import("./pages/public/GamePage"));
const PulleyPage = lazyRoute(() => import("./pages/public/PulleyPage"));
const Announcements = lazyRoute(routeLoaders["/announcements"]);
const Notifications = lazyRoute(routeLoaders["/notifications"]);
const SeasonTools = lazyRoute(routeLoaders["/season-tools"]);
const LearningHub = lazyRoute(routeLoaders["/learning-hub"]);
const PublicCertificate = lazyRoute(() => import("./pages/public/PublicCertificate"));
const Account = lazyRoute(routeLoaders["/account"]);
const LegalPage = lazyRoute(() => import("./pages/public/LegalPage"));

function PageLoading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background">
      <div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <p className="text-sm text-muted-foreground">頁面載入中…</p>
    </div>
  );
}

// 路由架構（2026-12-14 官網併入）：
// - "/" 公開官方首頁（未登入可看，單頁錨點：#about #teams #seasons
//   #sponsors #join #platform），不帶隊務側欄。
// - "/account" 公開登入／註冊／申請狀態。
// - 其餘教學（/learn /ai）、隊務（/dashboard /attendance …）一律
//   ProtectedRoute：未登入或未核准導向 /account；管理後台（/admin*）
//   另加 adminOnly，學員／幹部導回 /dashboard。後端 API 同步驗證 token。
const App = () => (
  <ErrorBoundary>
    {/* 全站門鎖：開啟時未解鎖只顯示密碼頁（官網/遊戲/教學/隊伍平台全封） */}
    <SiteLockGate>
    <TooltipProvider>
      <Sonner />
      <OfflineBanner />
      <BrowserRouter>
        <RouteEffects />
        <LegalNotice />
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<OfficialSite />} />
            {/* 機器人遊戲獨立介面（公開、免登入、不帶官網導覽列） */}
            <Route path="/game" element={<GamePage />} />
            <Route path="/pulley" element={<PulleyPage />} />
            <Route path="/legal" element={<LegalPage />} />
            {/* 公開證書連結（本人同意公開才顯示姓名，免登入） */}
            <Route path="/certificate/:token" element={<PublicCertificate />} />
            <Route path="/account" element={<Account />} />
            <Route path="/login" element={<Navigate to="/account" replace />} />
            <Route path="/register" element={<Navigate to="/account?mode=register" replace />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<Index />} />
                <Route path="/announcements" element={<Announcements />} />
                <Route path="/notifications" element={<Notifications />} />
                <Route path="/learn" element={<LearnIndex />} />
                <Route path="/learn/fusion" element={<TrackIndex track="fusion" />} />
                <Route path="/learn/machining" element={<TrackIndex track="machining" />} />
                <Route path="/learn/electrical" element={<TrackIndex track="electrical" />} />
                <Route path="/learn/competition" element={<TrackIndex track="competition" />} />
                <Route path="/learn/outreach" element={<TrackIndex track="outreach" />} />
                <Route path="/learn/:track/:lessonId" element={<TrackLessonPage />} />
                <Route path="/learn/:lessonId" element={<LessonPage />} />
                <Route path="/learn-preview/wpilib-2" element={<Navigate to="/learn/wpilib-2" replace />} />
                <Route path="/learn/assignments" element={<LearnAssignments />} />
                <Route path="/ai" element={<AiDebug />} />
                {/* 線上判題已移除（2026-12-16）：舊連結導回技能主線入口，
                    課程內判題（階段一）不受影響。 */}
                <Route path="/oj" element={<Navigate to="/learn" replace />} />
                <Route path="/oj/:problemId" element={<Navigate to="/learn" replace />} />
                <Route path="/attendance" element={<Attendance />} />
                <Route path="/leaderboard" element={<Leaderboard />} />
                <Route path="/attendance-report" element={<AttendanceReport />} />
                <Route path="/courses" element={<Courses />} />
                <Route path="/meetings" element={<Meetings />} />
                <Route path="/team-files" element={<TeamFiles />} />
                <Route path="/my-files" element={<Navigate to="/team-files" replace />} />
                <Route path="/whiteboards" element={<Whiteboards />} />
                <Route path="/brainstorming" element={<Brainstorming />} />
                <Route path="/assignments" element={<Assignments />} />
                <Route path="/season-tools" element={<SeasonTools />} />
                <Route path="/learning-hub" element={<LearningHub />} />
                {/* 簽核審核/技能主線總覽限 moderator（admin/officer），頁面內檢查 canModerate，
                    後端 requireModerator 再驗一次；不放在 adminOnly 底下，幹部才進得來。 */}
                <Route path="/admin/tracks" element={<TracksAdminPage />} />
                {/* 教學管理限 moderator（幹部可進；賽季/帳號/環境設定分頁在頁面內限管理員） */}
                <Route path="/admin/teaching" element={<TeachingAdmin />} />
                <Route path="/admin/public-profiles" element={<PublicProfilesAdmin />} />
                <Route path="/admin/site-content" element={<SiteContentAdmin />} />
                <Route path="/admin/course-content" element={<CourseContentAdmin />} />
                {/* 傳承與招募限 moderator（招募個資/校友同意/贊助/統計），後端再驗 */}
                <Route path="/admin/legacy" element={<LegacyAdmin />} />
                <Route element={<ProtectedRoute adminOnly />}>
                  <Route path="/admin" element={<AdminAccounts />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </TooltipProvider>
    </SiteLockGate>
  </ErrorBoundary>
);

export default App;
