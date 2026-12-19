// D1 / Worker 回傳形狀。profiles.role 維持 A 的 admin | student（D1 CHECK 約束）；
// B 的 officer 改用 team_members.team_role 表示（Profile.teamRole）。
// UserRole 是「顯示用角色」（徽章／管理員下拉選單）：admin / officer / member。

import type { DrawingData } from "@/lib/drawing";

export type { DrawingData };

export type ProfileRole = "admin" | "student";
export type UserRole = "admin" | "officer" | "member";
export type TeamRole = "officer" | null;

export interface Profile {
  id: string;
  name: string | null;
  email: string | null;
  role: ProfileRole;
  /** B 的 officer：來自 team_members.team_role */
  teamRole?: TeamRole;
  /** B 的 student_id / avatar_url：來自 team_members */
  student_id?: string | null;
  avatar_url?: string | null;
  /** 來自 account_status.disabled */
  disabled?: boolean;
  email_verified?: boolean | number;
  approval_status?: "pending" | "approved" | "rejected";
  created_at?: string;
}

export interface Course {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  drive_file_id: string | null;
  file_name: string | null;
  file_type: string | null;
  file_size: number | null;
  duration_minutes: number | null;
  created_by: string | null;
  created_at: string;
  downloadUrl?: string | null;
  previewUrl?: string | null;
  pendingMigration?: boolean;
  serverOnline?: boolean;
}

export interface ActionItem {
  id: string;
  text: string;
  done: boolean;
  assignee?: string;
}

/** manual=手動建立；discord/ai=Discord 錄音 AI 紀錄。開放字串容忍後端新增來源。 */
export type MeetingSource = "manual" | "discord" | "ai" | (string & {});
/**
 * AI 會議狀態機（2026-12-19 契約）：recording→（停止）→transcribing→
 * summarizing→draft→published；失敗為 error/failed。
 * recorded/transcribed 為中間完成態的容忍值；未知狀態前端原樣顯示。
 */
export type MeetingStatus =
  | "recording"
  | "recorded"
  | "transcribing"
  | "transcribed"
  | "summarizing"
  | "draft"
  | "published"
  | "error"
  | "failed"
  | (string & {});

export interface Meeting {
  id: string;
  title: string;
  meeting_date: string | null;
  category: string | null;
  attendees: string[];
  content_markdown: string | null;
  action_items: ActionItem[];
  created_by: string | null;
  created_at: string;
  /** AI 會議紀錄欄位（2026-12-19 契約）；手動會議可能缺省/null */
  source?: MeetingSource | null;
  status?: MeetingStatus | null;
  /** 逐字稿僅幹部可見，Worker 不應回給一般成員 */
  transcript_text?: string | null;
  ai_summary?: string | null;
  /** 決議清單；容忍後端回傳換行字串 */
  decisions?: string[] | string | null;
  /** 校內伺服器錄音檔參照（有值=錄音檔仍存在） */
  recording_file_ref?: string | null;
  /** 錄音/逐字稿保存期限（到期清除） */
  expires_at?: string | null;
  published_at?: string | null;
  error_message?: string | null;
  /** @deprecated 取消版舊契約欄位，僅作相容讀取 */
  summary?: string | null;
  transcript?: string | null;
  ai_status?: string | null;
  retention_days?: number | null;
  audio_parts?: number | null;
}

export interface AttendanceLog {
  id: string;
  profile_id: string;
  check_in_at: string;
  check_out_at: string | null;
  duration_minutes: number | null;
  note: string | null;
  is_flagged: boolean;
  created_at?: string;
}

export type IdeaStatus = "open" | "discussing" | "adopted" | "in_progress" | "done";

export interface Idea {
  id: string;
  title: string;
  status: IdeaStatus;
  tags: string[];
  blocks: Record<string, unknown>;
  author_id: string | null;
  upvotes_count: number;
  created_at: string;
  votedByMe?: boolean;
  commentsCount?: number;
}

export interface IdeaComment {
  id: string;
  idea_id: string;
  profile_id: string | null;
  content: string;
  created_at: string;
}

export interface DiscussionThread {
  id: string;
  title: string;
  content: string | null;
  author_id: string | null;
  author_name: string | null;
  created_at: string;
  commentsCount?: number;
}

export interface DiscussionComment {
  id: string;
  thread_id: string;
  profile_id: string | null;
  author_name: string | null;
  content: string;
  created_at: string;
}

export interface Assignment {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  allow_github: boolean;
  allow_image: boolean;
  allow_text: boolean;
  created_by: string | null;
  created_at: string;
}

export interface Submission {
  id: string;
  assignment_id: string;
  profile_id: string;
  github_url: string | null;
  github_branch: string | null;
  github_meta: Record<string, unknown>;
  drive_images: Record<string, string>;
  text_content: string | null;
  officer_feedback: string | null;
  submitted_at: string;
}

export type BoardType = "personal" | "shared";

export interface StickyNote {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  color: string;
}

export interface Whiteboard {
  id: string;
  title: string;
  board_type: BoardType;
  event_tag: string | null;
  owner_id: string;
  scene_data: { notes?: StickyNote[]; drawing?: DrawingData };
  is_public_view: boolean;
  /** 管理員列表中他人未公開個人白板：內容遮罩，僅供刪除管理 */
  scene_redacted?: number;
  created_at?: string;
  updated_at: string;
}

/** GET /api/team/members 單筆（附統計，給 /admin 用） */
export interface TeamMember extends Profile {
  stats?: { attendance: number; submissions: number; ideas: number };
}
