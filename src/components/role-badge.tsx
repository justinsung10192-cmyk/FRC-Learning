import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS } from "@/lib/constants";
import type { UserRole } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLE_CLASSES: Record<UserRole, string> = {
  admin: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  officer: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  member: "bg-muted text-muted-foreground",
};

// profiles.role 是 admin | student；student 在顯示上等同社員 member。
export function RoleBadge({
  role,
  className,
}: {
  role: UserRole | "student";
  className?: string;
}) {
  const display: UserRole = role === "student" ? "member" : role;
  return (
    <Badge className={cn(ROLE_CLASSES[display], className)}>
      {ROLE_LABELS[display]}
    </Badge>
  );
}

/** 由 Profile 換算顯示角色：admin → admin；teamRole officer → officer；其餘 member */
export function displayRoleOf(profile: {
  role: string;
  teamRole?: "officer" | null;
}): UserRole {
  if (profile.role === "admin") return "admin";
  if (profile.teamRole === "officer") return "officer";
  return "member";
}
