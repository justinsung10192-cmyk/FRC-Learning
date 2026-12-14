import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AppLayout } from "@/components/layout/AppLayout";
import OfficialSite from "./pages/public/OfficialSite";
import Index from "./pages/Index";
import Account from "./pages/Account";
import Attendance from "./pages/Attendance";
import Courses from "./pages/Courses";
import Meetings from "./pages/Meetings";
import Whiteboards from "./pages/Whiteboards";
import Brainstorming from "./pages/Brainstorming";
import Assignments from "./pages/Assignments";
import AdminAccounts from "./pages/AdminAccounts";
import NotFound from "./pages/NotFound";
// 教學頁由另一位代理平行建置（src/pages/learn/*、AiDebug、admin/TeachingAdmin）
import LearnIndex from "./pages/learn/LearnIndex";
import LessonPage from "./pages/learn/LessonPage";
import LearnAssignments from "./pages/learn/LearnAssignments";
import AiDebug from "./pages/AiDebug";
import OjIndex from "./pages/oj/OjIndex";
import OjProblemPage from "./pages/oj/OjProblem";
import TeachingAdmin from "./pages/admin/TeachingAdmin";

// 路由架構（2026-12-14 官網併入）：
// - "/" 公開官方首頁（未登入可看，單頁錨點：#about #teams #seasons
//   #camp #sponsors #join #platform），不帶隊務側欄。
// - "/account" 公開登入／註冊／申請狀態。
// - 其餘教學（/learn /ai /oj）、隊務（/dashboard /attendance …）一律
//   ProtectedRoute：未登入或未核准導向 /account；管理後台（/admin*）
//   另加 adminOnly，學員／幹部導回 /dashboard。後端 API 同步驗證 token。
const App = () => (
  <TooltipProvider>
    <Toaster />
    <Sonner />
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<OfficialSite />} />
        <Route path="/account" element={<Account />} />
        <Route path="/login" element={<Navigate to="/account" replace />} />
        <Route path="/register" element={<Navigate to="/account?mode=register" replace />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Index />} />
            <Route path="/learn" element={<LearnIndex />} />
            <Route path="/learn/:lessonId" element={<LessonPage />} />
            <Route path="/learn/assignments" element={<LearnAssignments />} />
            <Route path="/ai" element={<AiDebug />} />
            <Route path="/oj" element={<OjIndex />} />
            <Route path="/oj/:problemId" element={<OjProblemPage />} />
            <Route path="/attendance" element={<Attendance />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/meetings" element={<Meetings />} />
            <Route path="/whiteboards" element={<Whiteboards />} />
            <Route path="/brainstorming" element={<Brainstorming />} />
            <Route path="/assignments" element={<Assignments />} />
            <Route element={<ProtectedRoute adminOnly />}>
              <Route path="/admin" element={<AdminAccounts />} />
              <Route path="/admin/teaching" element={<TeachingAdmin />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </TooltipProvider>
);

export default App;
