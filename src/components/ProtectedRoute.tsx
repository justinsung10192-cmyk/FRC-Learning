import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useProfile } from "@/context/ProfileContext";

// 前端路由守衛（後端 API 另有 token＋核准狀態驗證，兩層都擋）：
// - 未登入、pending、rejected：導向 /account（登入／申請狀態），
//   教學／判題／隊務／管理一律進不去；公開官網在 "/" 不經此守衛。
// - adminOnly（管理後台）：已登入但非 admin（學員／幹部）導回 /dashboard。
export default function ProtectedRoute({ adminOnly = false }: { adminOnly?: boolean }) {
  const { profile, loading } = useProfile();
  const location = useLocation();

  if (loading) {
    return (
      <div role="status" aria-busy="true" className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background">
        <div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">確認登入狀態中…</p>
      </div>
    );
  }

  if (!profile || profile.approval_status === "pending" || profile.approval_status === "rejected") {
    return <Navigate to="/account" state={{ from: location }} replace />;
  }

  if (adminOnly && profile.role !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
