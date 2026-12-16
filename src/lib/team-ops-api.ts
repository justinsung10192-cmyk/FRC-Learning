// 隊務補齊 API（2026-12-14）：站內公告、通知中心、個人資料/改密碼、
// 操作審計、資料匯出。後端權限：公告讀取登入可讀、發佈/置頂/下架限
// 幹部以上、永久刪除限管理員；通知只能讀自己的；審計與匯出限管理員。
import { apiDelete, apiGet, apiPost, apiPut } from "./api";
import type { Profile } from "./types";

export interface Announcement {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  status: "published" | "archived";
  authorId: string | null;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export async function fetchAnnouncements(
  includeArchived = false,
): Promise<{ announcements: Announcement[]; canManage: boolean }> {
  const d = await apiGet<{ announcements: Announcement[]; canManage: boolean }>(
    `/api/announcements${includeArchived ? "?includeArchived=1" : ""}`,
  );
  return { announcements: d.announcements || [], canManage: !!d.canManage };
}

export interface CreateAnnouncementResult {
  announcement: Announcement;
  inboxCount: number;
  discord: boolean;
  push: { sent: number; failed: number; total: number };
}

export async function createAnnouncement(input: {
  title: string;
  body: string;
  pinned: boolean;
  syncDiscord: boolean;
  syncPush: boolean;
}): Promise<CreateAnnouncementResult> {
  return apiPost<CreateAnnouncementResult>("/api/announcements", input);
}

export async function updateAnnouncement(
  id: string,
  patch: Partial<{ title: string; body: string; pinned: boolean; status: "published" | "archived" }>,
): Promise<Announcement> {
  const d = await apiPut<{ announcement: Announcement }>(
    `/api/announcements/${encodeURIComponent(id)}`,
    patch,
  );
  return d.announcement;
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await apiDelete(`/api/announcements/${encodeURIComponent(id)}`);
}

export interface InboxNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export async function fetchNotifications(
  unreadOnly = false,
): Promise<{ notifications: InboxNotification[]; unreadCount: number }> {
  const d = await apiGet<{ notifications: InboxNotification[]; unreadCount: number }>(
    `/api/notifications?limit=100${unreadOnly ? "&unreadOnly=1" : ""}`,
  );
  return { notifications: d.notifications || [], unreadCount: d.unreadCount || 0 };
}

export async function fetchUnreadCount(): Promise<number> {
  const d = await apiGet<{ unreadCount: number }>("/api/notifications/unread-count");
  return d.unreadCount || 0;
}

export async function markNotificationRead(id: string): Promise<number> {
  const d = await apiPost<{ unreadCount: number }>(
    `/api/notifications/${encodeURIComponent(id)}/read`,
    {},
  );
  return d.unreadCount || 0;
}

export async function markAllNotificationsRead(): Promise<number> {
  const d = await apiPost<{ marked: number }>("/api/notifications/read-all", {});
  return d.marked || 0;
}

export async function updateMyName(name: string): Promise<Profile> {
  const d = await apiPost<{ profile: Profile }>("/api/auth/profile", { name });
  return d.profile;
}

export async function changeMyPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ revokedSessions: number }> {
  return apiPost<{ revokedSessions: number }>("/api/auth/change-password", {
    currentPassword,
    newPassword,
  });
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string | null;
  detail: Record<string, unknown>;
  createdAt: string;
}

export async function fetchAuditLogs(action = ""): Promise<AuditLogEntry[]> {
  const d = await apiGet<{ auditLogs: AuditLogEntry[] }>(
    `/api/admin/audit-logs?limit=200${action ? `&action=${encodeURIComponent(action)}` : ""}`,
  );
  return d.auditLogs || [];
}

export const EXPORT_DATASETS = [
  "profiles", "team_members", "account_status", "attendance_logs", "meetings",
  "announcements", "courses", "assignments", "submissions", "team_assignments",
  "team_submissions", "lesson_progress", "robot_code", "track_progress",
  "signoff_submissions", "oj_submissions", "ideas", "idea_comments",
  "discussion_threads", "discussion_comments", "whiteboards", "settings",
  "audit_logs",
] as const;

function downloadBlob(filename: string, content: string, contentType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: contentType }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 延遲釋放：Safari/iOS 在 click 後立刻 revoke 可能取消下載（wpilib-export 已採此法）。
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** JSON 全量匯出（不含密碼 hash/金鑰/密鑰，後端把關限管理員）。 */
export async function downloadJsonExport(): Promise<{ counts: Record<string, number>; truncated: string[] }> {
  const d = await apiGet<{
    filename: string;
    counts: Record<string, number>;
    truncated: string[];
    [key: string]: unknown;
  }>("/api/admin/export?format=json");
  const { ok: _ok, ...payload } = d as Record<string, unknown> & { ok?: unknown };
  void _ok;
  downloadBlob(
    d.filename || "frc7526-export.json",
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8",
  );
  return { counts: d.counts || {}, truncated: d.truncated || [] };
}

export async function downloadCsvExport(
  dataset: string,
): Promise<{ rowCount: number; truncated: boolean }> {
  const d = await apiGet<{
    filename: string;
    content: string;
    contentType: string;
    rowCount: number;
    truncated: boolean;
  }>(`/api/admin/export?format=csv&dataset=${encodeURIComponent(dataset)}`);
  downloadBlob(d.filename, d.content, d.contentType);
  return { rowCount: d.rowCount, truncated: d.truncated };
}
