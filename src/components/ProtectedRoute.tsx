import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useProfile } from "@/context/ProfileContext";

export default function ProtectedRoute() {
  const { profile, loading } = useProfile();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!profile || profile.approval_status === "pending" || profile.approval_status === "rejected") {
    return <Navigate to="/account" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
