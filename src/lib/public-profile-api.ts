// 公開個人資料頁 API（2026-12-15）：隊員 opt-in 公開、指導老師幹部管理。
// 公開目錄只含已開啟公開者與公開欄位，不含 email/學號/登入資訊。
import { apiGet, apiPost } from "./api";

export const PUBLIC_GROUPS = [
  { key: "programming-electrical", zh: "程式配電", en: "Programming & Electrical" },
  { key: "fabrication-design", zh: "加工繪圖", en: "Fabrication & Design" },
  { key: "pr-admin", zh: "公關行政", en: "PR & Administration" },
] as const;
export type PublicGroupKey = (typeof PUBLIC_GROUPS)[number]["key"];

export const SOCIAL_PLATFORMS = [
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "threads", label: "Threads" },
  { key: "youtube", label: "YouTube" },
  { key: "github", label: "GitHub" },
  { key: "website", label: "Website" },
] as const;

export interface PublicSocial { platform: string; url: string }
export interface PublicMember {
  id: string; name: string; bio: string; groups: string[];
  officerTitle: string; socials: PublicSocial[]; photoData: string | null;
  /** 入學年份（屆次）：隊員未填為 null；指導老師不適用、無此欄位。 */
  enrollmentYear?: number | null;
}
export interface MyPublicProfile {
  isPublic: boolean; displayName: string; bio: string; groups: string[];
  officerTitle: string; socials: PublicSocial[]; photoData: string | null;
  /** 入學年份（屆次以入學年份顯示，如 2024 屆）；未填 null。 */
  enrollmentYear: number | null;
}
export interface MentorProfile extends Omit<MyPublicProfile, "displayName" | "enrollmentYear"> {
  id: string; name: string; sortOrder: number;
}

export async function fetchPublicMembers(): Promise<{ members: PublicMember[]; mentors: PublicMember[] }> {
  try {
    const d = await apiGet<{ members: PublicMember[]; mentors: PublicMember[] }>("/api/public/members");
    return { members: d.members || [], mentors: d.mentors || [] };
  } catch {
    return { members: [], mentors: [] };
  }
}
export async function fetchMyPublicProfile(): Promise<MyPublicProfile> {
  const d = await apiGet<{ profile: MyPublicProfile }>("/api/public-profile/me");
  return { ...d.profile, enrollmentYear: d.profile.enrollmentYear ?? null };
}
export async function saveMyPublicProfile(p: MyPublicProfile): Promise<void> {
  await apiPost("/api/public-profile/me", p);
}
export interface MemberPageAdmin {
  profileId: string; name: string; isPublic: boolean;
  /** 在隊狀態（幹部設定）：影響官網「目前在隊成員」自動統計。 */
  isActiveMember: boolean;
  enrollmentYear: number | null; hasProfile: boolean;
}
export async function fetchMentorAdmin(): Promise<{
  mentors: MentorProfile[];
  memberPages: MemberPageAdmin[];
  activeMemberCount: number | null;
}> {
  return apiGet("/api/admin/mentors");
}
export async function saveMentor(m: Partial<MentorProfile> & { name: string }): Promise<string> {
  const d = await apiPost<{ id: string }>("/api/admin/mentors", m);
  return d.id;
}
export async function deleteMentor(id: string): Promise<void> {
  await apiPost("/api/admin/mentors", { action: "delete", id });
}
/** 幹部代改隊員入學年份（屆次）；null 清除。只改年份，不動公開開關。 */
export async function setMemberEnrollmentYear(profileId: string, enrollmentYear: number | null): Promise<void> {
  await apiPost(`/api/admin/public-profiles/${encodeURIComponent(profileId)}/enrollment-year`, { enrollmentYear });
}
/** 幹部設定隊員在隊狀態；回傳最新在隊人數。 */
export async function setMemberActiveStatus(profileId: string, isActiveMember: boolean): Promise<number | null> {
  const d = await apiPost<{ activeMemberCount: number | null }>(
    `/api/admin/public-profiles/${encodeURIComponent(profileId)}/active-member`, { isActiveMember });
  return d.activeMemberCount ?? null;
}
export async function takedownMemberPage(profileId: string): Promise<void> {
  await apiPost(`/api/admin/public-profiles/${encodeURIComponent(profileId)}/takedown`, {});
}

/** 照片上傳前處理：限 jpeg/png/webp，縮至最長邊 512px 轉 jpeg data URL。
 * SVG/HTML 直接拒絕；後端再驗 magic bytes 與大小。 */
export async function processPhotoFile(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("照片限 JPG、PNG 或 WebP 格式");
  }
  if (file.size > 8 * 1024 * 1024) throw new Error("照片檔案過大（上限 8MB）");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("照片處理失敗，請換一張照片再試");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
