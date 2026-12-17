// 五項功能 API（2026-12-14）：排行榜/徽章、證書、賽季日曆、出席率報表。
// 後端權限：leaderboard/certificate 登入可讀；season-calendar GET 公開、
// POST 限 admin；attendance-report 限 admin/officer。
import { apiGet, apiPost, API_BASE } from "./api";
import { fetchWithTimeout, PUBLIC_READ_TIMEOUT_MS } from "./fetch-timeout.ts";
import { getSiteUnlockToken } from "./site-lock";

export interface BadgeDef { id: string; label: string; icon: string; description: string }

export interface LeaderboardEntry {
  rank: number;
  name: string;
  isMe: boolean;
  /** 程式主線完成課數（後端既有欄位）。 */
  completedLessons: number;
  totalLessons: number;
  /** 繪圖/加工主線完成課數（2026-12-14 後端擴充，舊回應可能缺省）。 */
  fusionPassed?: number;
  machiningPassed?: number;
  electricalPassed?: number;
  competitionPassed?: number;
  outreachPassed?: number;
  ojAc: number;
  attendanceDays: number;
  checkins: number;
  score: number;
  badges: string[];
  badgeCount: number;
}

export interface LeaderboardData {
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  totalActivityDays: number;
  badgeDefs: BadgeDef[];
  scoring: string;
}

export async function fetchLeaderboard(): Promise<LeaderboardData> {
  const d = await apiGet<Partial<LeaderboardData>>("/api/leaderboard");
  return {
    entries: d.entries || [],
    me: d.me || null,
    totalActivityDays: d.totalActivityDays || 0,
    badgeDefs: d.badgeDefs || [],
    scoring: d.scoring || "",
  };
}

export interface CertificateData {
  eligible: boolean;
  name: string;
  completedLessons: number;
  totalLessons: number;
  remainingLessons: number;
  completedAt: string | null;
}

export async function fetchCertificate(): Promise<CertificateData> {
  return apiGet<CertificateData>("/api/certificate");
}

export type SeasonEventKind = "regional" | "camp" | "competition" | "other";
export interface SeasonTeamEvent {
  id: string;
  kind: SeasonEventKind;
  titleZh: string;
  titleEn: string;
  date: string; // YYYY-MM-DD
  endDate: string | null;
  noteZh: string;
  noteEn: string;
}

/** 公開讀取（官網未登入也要能看）：不帶 token、失敗回空陣列不擋官網。
 *  直連 fetch 補 15 秒逾時（公開唯讀），逾時/離線一樣回空陣列，
 *  不讓官網/後台無限等一個無回應的請求。 */
export async function fetchSeasonTeamEvents(): Promise<SeasonTeamEvent[]> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE.replace(/\/+$/, "")}/api/season-calendar`,
      { headers: getSiteUnlockToken() ? { "X-Site-Unlock": getSiteUnlockToken() as string } : {} },
      PUBLIC_READ_TIMEOUT_MS,
    );
    if (!res.ok) return [];
    const d = (await res.json()) as { teamEvents?: SeasonTeamEvent[] };
    return Array.isArray(d.teamEvents) ? d.teamEvents : [];
  } catch {
    return [];
  }
}

export async function saveSeasonTeamEvents(events: SeasonTeamEvent[]): Promise<SeasonTeamEvent[]> {
  const d = await apiPost<{ teamEvents: SeasonTeamEvent[] }>("/api/admin/season-calendar", { events });
  return d.teamEvents || [];
}

export interface AttendanceMember {
  name: string;
  role: string;
  teamRole: string | null;
  attendedDays: number;
  checkins: number;
  totalMinutes: number;
  rate: number | null;
}

export interface AttendanceTrendBucket {
  bucket: string;
  activityDays: number;
  personDays: number;
  checkins: number;
  teamRate: number | null;
}

export interface AttendanceReport {
  from: string;
  to: string;
  granularity: "week" | "month";
  memberCount: number;
  totalActivityDays: number;
  teamRate: number | null;
  definition: string;
  members: AttendanceMember[];
  trend: AttendanceTrendBucket[];
}

export async function fetchAttendanceReport(
  from: string, to: string, granularity: "week" | "month",
): Promise<AttendanceReport> {
  const d = await apiGet<{ report: AttendanceReport }>(
    `/api/admin/attendance-report?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&granularity=${granularity}`,
  );
  return d.report;
}

/** 出席率 CSV（UTF-8 BOM 讓 Excel 正確顯示中文）。 */
export function attendanceCsv(report: AttendanceReport): string {
  const esc = (v: string | number | null) => {
    let s = v == null ? "" : String(v);
    // CSV injection 防護：姓名等使用者欄位以 = + - @ | % 開頭（前置
    // 空白亦然，試算表會忽略前置空白）時加單引號，避免被當公式執行。
    if (/^\s*[=+\-@|%]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    ["期間", `${report.from} ~ ${report.to}`].map(esc).join(","),
    ["活動天數", report.totalActivityDays].map(esc).join(","),
    ["定義", report.definition].map(esc).join(","),
    "",
    ["姓名", "角色", "出席天數", "簽到次數", "在場分鐘", "出席率(%)"].join(","),
    ...report.members.map((m) => [
      m.name,
      m.role === "admin" ? "管理者" : m.teamRole === "officer" ? "幹部" : "學員",
      m.attendedDays, m.checkins, m.totalMinutes, m.rate,
    ].map(esc).join(",")),
    "",
    [report.granularity === "month" ? "月份" : "週（週一起）", "活動天數", "出席人天", "簽到次數", "全隊出席率(%)"].join(","),
    ...report.trend.map((t) => [t.bucket, t.activityDays, t.personDays, t.checkins, t.teamRate].map(esc).join(",")),
  ];
  return "﻿" + lines.join("\n");
}
