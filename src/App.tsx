import { lazy, Suspense } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "@/components/ProtectedRoute";
import ErrorBoundary from "@/components/ErrorBoundary";
import RouteEffects from "@/components/RouteEffects";
import OfflineBanner from "@/components/OfflineBanner";
import OfficialSite from "./pages/public/OfficialSite";
import Account from "./pages/Account";

// Bundle 切分（2026-12-14）：公開官網「/」與「/account」留在首包，
// 登入區頁面（含隊務版面 AppLayout）全部 React.lazy，登入後才下載，
// 官網訪客不用先下載教學/判題/白板/管理後台的程式碼。
const AppLayout = lazy(() =>
  import("@/components/layout/AppLayout").then((m) => ({ default: m.AppLayout })),
);
const Index = lazy(() => import("./pages/Index"));
const Attendance = lazy(() => import("./pages/Attendance"));
const Courses = lazy(() => import("./pages/Courses"));
const Meetings = lazy(() => import("./pages/Meetings"));
const Whiteboards = lazy(() => import("./pages/Whiteboards"));
const Brainstorming = lazy(() => import("./pages/Brainstorming"));
const Assignments = lazy(() => import("./pages/Assignments"));
const AdminAccounts = lazy(() => import("./pages/AdminAccounts"));
const NotFound = lazy(() => import("./pages/NotFound"));
const LearnIndex = lazy(() => import("./pages/learn/LearnIndex"));
const LessonPage = lazy(() => import("./pages/learn/LessonPage"));
const LearnAssignments = lazy(() => import("./pages/learn/LearnAssignments"));
const TrackIndex = lazy(() => import("./pages/learn/TrackIndex"));
const TrackLessonPage = lazy(() => import("./pages/learn/TrackLessonPage"));
const TracksAdminPage = lazy(() => import("./pages/admin/TracksAdmin"));
const AiDebug = lazy(() => import("./pages/AiDebug"));
const OjIndex = lazy(() => import("./pages/oj/OjIndex"));
const OjProblemPage = lazy(() => import("./pages/oj/OjProblem"));
const TeachingAdmin = lazy(() => import("./pages/admin/TeachingAdmin"));
const PublicProfilesAdmin = lazy(() => import("./pages/admin/PublicProfilesAdmin"));
const SiteContentAdmin = lazy(() => import("./pages/admin/SiteContentAdmin"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const AttendanceReport = lazy(() => import("./pages/AttendanceReport"));
const Announcements = lazy(() => import("./pages/Announcements"));
const Notifications = lazy(() => import("./pages/Notifications"));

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
// - 其餘教學（/learn /ai /oj）、隊務（/dashboard /attendance …）一律
//   ProtectedRoute：未登入或未核准導向 /account；管理後台（/admin*）
//   另加 adminOnly，學員／幹部導回 /dashboard。後端 API 同步驗證 token。
const App = () => (
  <ErrorBoundary>
    <TooltipProvider>
      <Sonner />
      <OfflineBanner />
      <BrowserRouter>
        <RouteEffects />
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<OfficialSite />} />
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
                <Route path="/learn/assignments" element={<LearnAssignments />} />
                <Route path="/ai" element={<AiDebug />} />
                <Route path="/oj" element={<OjIndex />} />
                <Route path="/oj/:problemId" element={<OjProblemPage />} />
                <Route path="/attendance" element={<Attendance />} />
                <Route path="/leaderboard" element={<Leaderboard />} />
                <Route path="/attendance-report" element={<AttendanceReport />} />
                <Route path="/courses" element={<Courses />} />
                <Route path="/meetings" element={<Meetings />} />
                <Route path="/whiteboards" element={<Whiteboards />} />
                <Route path="/brainstorming" element={<Brainstorming />} />
                <Route path="/assignments" element={<Assignments />} />
                {/* 簽核審核/技能主線總覽限 moderator（admin/officer），頁面內檢查 canModerate，
                    後端 requireModerator 再驗一次；不放在 adminOnly 底下，幹部才進得來。 */}
                <Route path="/admin/tracks" element={<TracksAdminPage />} />
                {/* 教學管理限 moderator（幹部可進；賽季/帳號/環境設定分頁在頁面內限管理員） */}
                <Route path="/admin/teaching" element={<TeachingAdmin />} />
                <Route path="/admin/public-profiles" element={<PublicProfilesAdmin />} />
                <Route path="/admin/site-content" element={<SiteContentAdmin />} />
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
  </ErrorBoundary>
);

export default App;
