import { useProfile } from "@/context/ProfileContext";
import type { UserRole } from "@/lib/types";

export function useUserRole() {
  const { profile, isAdmin, canModerate } = useProfile();
  const role: UserRole =
    profile?.role === "admin"
      ? "admin"
      : profile?.teamRole === "officer"
        ? "officer"
        : "member";
  return {
    role,
    isAdmin,
    isOfficer: profile?.teamRole === "officer",
    canModerate,
  };
}
