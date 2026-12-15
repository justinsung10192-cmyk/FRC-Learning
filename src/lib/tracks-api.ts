// 繪圖/加工主線 API（2026-12-14，TRACKS_SPEC）：進度、簽核、幹部審核、總覽。
// 回應形狀已對齊 Worker 實作（records/submissions/students 包裝、camelCase），
// 正規化在 track-model.ts（同時容錯 snake_case）。所有呼叫走 lib/api.ts。
import { apiGet, apiPost, apiPut } from "./api";
import {
  normalizeOverview,
  normalizeProgress,
  normalizeSignoff,
  normalizeSignoffs,
  type SignoffStatus,
  type SignoffSubmission,
  type TrackId,
  type TrackOverviewMember,
  type TrackProgressRow,
} from "./track-model";

export type {
  AcceptanceKind,
  GeometrySpec,
  SignoffStatus,
  SignoffSubmission,
  TrackId,
  TrackLesson,
  TrackOverviewMember,
  QuizResult,
  TrackProgressRow,
} from "./track-model";
export {
  ACCEPTANCE_LABEL,
  SIGNOFF_STATUS_LABEL,
  TRACK_META,
  gradeQuiz,
  isLessonLocked,
  isSafetyLesson,
  isTrackId,
  latestSignoffFor,
  lessonSimIds,
  passedLessonIds,
  progressByLesson,
  safetyLesson,
  trackCompletion,
} from "./track-model";

export interface MyTracksProgress {
  records: TrackProgressRow[];
  /** 程式主線彙總（後端一併回傳，逐課紀錄走 robot-code API）。 */
  programming: { completedLessons: number; totalLessons: number } | null;
}

/** GET /api/tracks/progress — 自己技能主線進度。 */
export async function fetchMyTracksProgress(): Promise<MyTracksProgress> {
  const data = await apiGet<{
    records?: unknown;
    programming?: { completedLessons?: number; totalLessons?: number };
  }>("/api/tracks/progress");
  return {
    records: normalizeProgress(data),
    programming: data.programming
      ? {
          completedLessons: data.programming.completedLessons ?? 0,
          totalLessons: data.programming.totalLessons ?? 0,
        }
      : null,
  };
}

/**
 * PUT /api/tracks/progress — 記錄一次嘗試（passed 不倒退，後端保證）。
 * metrics 大小後端有限制，呼叫端只放摘要數字，不要塞整份檔案內容。
 */
export async function recordTrackProgress(
  track: TrackId,
  lessonId: string,
  passed: boolean,
  metrics?: Record<string, unknown>,
): Promise<TrackProgressRow | null> {
  const data = await apiPut<{ record?: unknown }>("/api/tracks/progress", {
    track,
    lessonId,
    passed,
    ...(metrics ? { metrics } : {}),
  });
  const rows = normalizeProgress([data.record]);
  return rows[0] ?? null;
}

/** POST /api/tracks/signoff — 提交待簽核（同課已有 pending 則更新該筆）。 */
export async function submitSignoff(input: {
  track: TrackId;
  lessonId: string;
  content: string;
  fileUrl?: string | null;
  fileName?: string | null;
}): Promise<{ submission: SignoffSubmission | null; updated: boolean }> {
  const data = await apiPost<{ submission?: unknown; updated?: boolean }>(
    "/api/tracks/signoff",
    {
      track: input.track,
      lessonId: input.lessonId,
      content: input.content,
      ...(input.fileUrl ? { fileUrl: input.fileUrl } : {}),
      ...(input.fileName ? { fileName: input.fileName } : {}),
    },
  );
  return {
    submission: normalizeSignoff(data.submission),
    updated: Boolean(data.updated),
  };
}

/** GET /api/tracks/signoff/mine — 自己提交紀錄（含審核結果與評語）。 */
export async function fetchMySignoffs(): Promise<SignoffSubmission[]> {
  const data = await apiGet<unknown>("/api/tracks/signoff/mine");
  return normalizeSignoffs(data);
}

/** GET /api/admin/signoffs?status= — 待簽核清單（moderator：admin/officer）。 */
export async function fetchAdminSignoffs(
  status: SignoffStatus | "all" = "pending",
): Promise<{ submissions: SignoffSubmission[]; pendingCount: number }> {
  const data = await apiGet<{ submissions?: unknown; pendingCount?: number }>(
    `/api/admin/signoffs?status=${encodeURIComponent(status)}`,
  );
  return {
    submissions: normalizeSignoffs(data),
    pendingCount: data.pendingCount ?? 0,
  };
}

/**
 * POST /api/admin/signoffs/:id/review — 核准/退回（退回必須附評語，後端驗證；
 * 核准同時寫 track_progress passed）。
 */
export async function reviewSignoff(
  id: string,
  decision: "approved" | "rejected",
  comment: string,
): Promise<SignoffSubmission | null> {
  const data = await apiPost<{ submission?: unknown }>(
    `/api/admin/signoffs/${encodeURIComponent(id)}/review`,
    { decision, comment: comment.trim() || undefined },
  );
  return normalizeSignoff(data.submission);
}

/** GET /api/admin/tracks-overview — 全班技能主線進度（moderator）。 */
export async function fetchTracksOverview(): Promise<{
  members: TrackOverviewMember[];
  pendingSignoffs: number;
}> {
  const data = await apiGet<{ students?: unknown; pendingSignoffs?: number }>(
    "/api/admin/tracks-overview",
  );
  return {
    members: normalizeOverview(data),
    pendingSignoffs: data.pendingSignoffs ?? 0,
  };
}
