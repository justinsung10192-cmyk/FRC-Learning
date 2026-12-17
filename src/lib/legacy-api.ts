// 傳承與招募 API（2026-12-17）：校友牆、歷屆機器人、招募報名、
// 贊助商資料與曝光計數。公開讀取只含同意公開/已公開資料；
// 招募報名送出後由幹部主動聯繫（不建帳號、不寄信）。
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";

export interface Alumni {
  id: string;
  name: string;
  nameEn: string;
  cohortYear: number | null;
  groupLabel: string;
  groupLabelEn: string;
  destination: string;
  destinationEn: string;
  photoUrl: string;
  sortOrder: number;
  consentPublic?: boolean;
  updatedAt?: string;
}

export interface RobotArchive {
  id: string;
  year: number;
  name: string;
  nameEn: string;
  specs: string;
  specsEn: string;
  abilities: string;
  abilitiesEn: string;
  photoUrl: string;
  results: string;
  resultsEn: string;
  resultType: "official" | "simulated";
  sortOrder: number;
  isPublic?: boolean;
  updatedAt?: string;
}

export type SponsorTier = "special-thanks" | "partner" | "supporter";

export interface SponsorRecord {
  id: string;
  name: string;
  nameEn: string;
  logoUrl: string;
  tier: SponsorTier;
  year: number | null;
  yearsLabel: string;
  sortOrder: number;
  isPublic?: boolean;
  internalNote?: string;
  updatedAt?: string;
}

/** 贊助感謝呈現分類（不對應金額、不承諾回饋，僅感謝牆分組）。 */
export const SPONSOR_TIERS: { key: SponsorTier; zh: string; en: string }[] = [
  { key: "special-thanks", zh: "特別感謝", en: "Special Thanks" },
  { key: "partner", zh: "合作夥伴", en: "Partners" },
  { key: "supporter", zh: "支持夥伴", en: "Supporters" },
];

export type RecruitGroup =
  | "programming-electrical" | "fabrication-design" | "pr-admin" | "undecided";

export const RECRUIT_GROUPS: { key: RecruitGroup; zh: string; en: string }[] = [
  { key: "programming-electrical", zh: "程式配電", en: "Programming & Electrical" },
  { key: "fabrication-design", zh: "加工繪圖", en: "Fabrication & Design" },
  { key: "pr-admin", zh: "公關行政", en: "PR & Administration" },
  { key: "undecided", zh: "還不確定", en: "Not sure yet" },
];

export type RecruitStatus = "pending" | "contacting" | "accepted" | "rejected";

export const RECRUIT_STATUSES: { key: RecruitStatus; zh: string }[] = [
  { key: "pending", zh: "待審" },
  { key: "contacting", zh: "聯繫中" },
  { key: "accepted", zh: "錄取" },
  { key: "rejected", zh: "婉拒" },
];

export interface RecruitApplication {
  id: string;
  name: string;
  school: string;
  grade: string;
  groupInterest: RecruitGroup;
  contact: string;
  intro: string;
  status: RecruitStatus;
  officerNote: string;
  reviewedByName: string;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LegacyPublic {
  alumni: Alumni[];
  robots: RobotArchive[];
  sponsors: SponsorRecord[];
}

export async function fetchLegacyPublic(): Promise<LegacyPublic> {
  try {
    const d = await apiGet<LegacyPublic & { ok: boolean }>("/api/public/legacy");
    return {
      alumni: d.alumni ?? [], robots: d.robots ?? [], sponsors: d.sponsors ?? [],
    };
  } catch {
    return { alumni: [], robots: [], sponsors: [] };
  }
}

export interface RecruitPayload {
  name: string;
  school: string;
  grade: string;
  groupInterest: RecruitGroup;
  contact: string;
  intro: string;
  consent: boolean;
  website: string;
}

export async function submitRecruit(payload: RecruitPayload): Promise<void> {
  await apiPost("/api/public/recruit", payload);
}

/** 曝光計數：每工作階段每指標計一次；失敗靜默，不影響瀏覽。 */
export function countView(metric: "page_view" | "sponsor_view"): void {
  try {
    const key = `frc.stats.${metric}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch { /* 無痕模式等：照常送出一次 */ }
  void apiPost("/api/public/stats/view", { metric }).catch(() => undefined);
}

export interface LegacyAdminData {
  alumni: Alumni[];
  robots: RobotArchive[];
  sponsors: SponsorRecord[];
  stats: { day: string; metric: string; count: number }[];
  statTotals: Record<string, number>;
  pendingApplications: number;
}

export async function fetchLegacyAdmin(): Promise<LegacyAdminData> {
  const d = await apiGet<LegacyAdminData & { ok: boolean }>("/api/admin/legacy");
  return {
    alumni: d.alumni ?? [], robots: d.robots ?? [], sponsors: d.sponsors ?? [],
    stats: d.stats ?? [], statTotals: d.statTotals ?? {},
    pendingApplications: d.pendingApplications ?? 0,
  };
}

export async function fetchRecruitApplications(
  status?: RecruitStatus,
): Promise<RecruitApplication[]> {
  const q = status ? `?status=${encodeURIComponent(status)}` : "";
  const d = await apiGet<{ applications: RecruitApplication[] }>(
    `/api/admin/legacy/applications${q}`);
  return d.applications ?? [];
}

export async function updateRecruitApplication(
  id: string, status: RecruitStatus, officerNote: string,
): Promise<RecruitApplication> {
  const d = await apiPut<{ application: RecruitApplication }>(
    `/api/admin/legacy/applications/${encodeURIComponent(id)}`,
    { status, officerNote });
  return d.application;
}

export async function deleteRecruitApplication(id: string): Promise<void> {
  await apiDelete(`/api/admin/legacy/applications/${encodeURIComponent(id)}`);
}

export type LegacyKind = "alumni" | "robots" | "sponsors";

export async function createLegacyItem<T>(kind: LegacyKind, body: unknown): Promise<T> {
  const d = await apiPost<{ item: T }>(`/api/admin/legacy/${kind}`, body);
  return d.item;
}

export async function updateLegacyItem<T>(
  kind: LegacyKind, id: string, body: unknown,
): Promise<T> {
  const d = await apiPut<{ item: T }>(
    `/api/admin/legacy/${kind}/${encodeURIComponent(id)}`, body);
  return d.item;
}

export async function deleteLegacyItem(kind: LegacyKind, id: string): Promise<void> {
  await apiDelete(`/api/admin/legacy/${kind}/${encodeURIComponent(id)}`);
}
