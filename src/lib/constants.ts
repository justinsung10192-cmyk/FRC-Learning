import type { IdeaStatus, UserRole } from "@/lib/types";

export const APP_NAME = "FRC 7526 隊務與技能主線教學";

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "管理員",
  officer: "幹部",
  member: "社員",
};

export const IDEA_STATUS_LABELS: Record<IdeaStatus, string> = {
  open: "待討論",
  discussing: "討論中",
  adopted: "已採用",
  in_progress: "進行中",
  done: "已完成",
};

export const IDEA_STATUS_BADGE_CLASSES: Record<IdeaStatus, string> = {
  open: "bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300",
  discussing: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  adopted: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  in_progress: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  done: "bg-muted text-muted-foreground",
};

export const STICKY_COLORS = [
  "#fef3c7",
  "#dcfce7",
  "#dbeafe",
  "#fce7f3",
  "#ede9fe",
];
