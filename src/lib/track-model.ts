// 繪圖（fusion）/ 加工（machining）主線的純資料模型與判定邏輯（2026-12-14）。
// 依 TRACKS_SPEC.md 契約：課程形狀 TrackLesson、進度 status passed/attempted、
// 簽核 pending/approved/rejected。後端回應欄位命名（camelCase 或 snake_case）
// 在此正規化，前端其餘部分只看正規化後的形狀。本檔不 import 任何瀏覽器或
// API 模組，方便 scripts/test-track-sims.mjs 直接以 node 測試。

export type TrackId = "fusion" | "machining";
export type AcceptanceKind = "quiz" | "sim" | "geometry" | "signoff";
export type ProgressStatus = "passed" | "attempted";
export type SignoffStatus = "pending" | "approved" | "rejected";

export interface TrackQuizQuestion {
  question: string;
  options: string[];
  /** 正確選項的 index（0 起）。 */
  answer: number;
  explanation?: string;
}

export interface GeometrySpec {
  name: string;
  /** 目標包絡尺寸 [x, y, z]（mm）。判定時三邊排序後比對，容許匯出軸向不同。 */
  bboxMm: [number, number, number];
  bboxTolMm: number;
  volumeMm3?: number;
  volumeTolPct?: number;
  note?: string;
}

export interface TrackLesson {
  id: string;
  number: number;
  title: string;
  summary: string;
  content: string[];
  task: string;
  acceptance: AcceptanceKind;
  quiz?: TrackQuizQuestion[];
  checklist?: string[];
  simId?: string;
  /** 一課多模擬時列出全部（內容檔規格外欄位）：全部通過才算完成模擬部分。
   *  安全課 acceptance=quiz 且帶 simIds，代表測驗全對＋模擬都要過。 */
  simIds?: string[];
  /** true 時 quiz 必須全對才通過（加工安全課）。 */
  mustPassAll?: boolean;
  geometrySpec?: GeometrySpec;
}

/** 課程需要通過的模擬器清單（simIds 優先，否則 simId）。 */
export function lessonSimIds(lesson: TrackLesson): string[] {
  if (lesson.simIds && lesson.simIds.length > 0) return [...lesson.simIds];
  return lesson.simId ? [lesson.simId] : [];
}

export interface TrackProgressRow {
  track: TrackId;
  lessonId: string;
  status: ProgressStatus;
  attempts: number;
  metrics: Record<string, unknown> | null;
  updatedAt: string | null;
}

export interface SignoffSubmission {
  id: string;
  profileId: string | null;
  /** 提交者姓名（幹部清單用；後端未提供時為 null）。 */
  profileName: string | null;
  track: TrackId;
  lessonId: string;
  content: string;
  fileUrl: string | null;
  fileName: string | null;
  status: SignoffStatus;
  reviewerId: string | null;
  reviewerName: string | null;
  comment: string | null;
  createdAt: string | null;
  reviewedAt: string | null;
}

export interface TrackOverviewMember {
  profileId: string | null;
  name: string;
  role: string | null;
  /** 程式主線（robot 20 課）完成數；後端未提供時為 null。 */
  programmingPassed: number | null;
  programmingTotal: number | null;
  fusionPassed: number;
  fusionTotal: number | null;
  machiningPassed: number;
  machiningTotal: number | null;
  pendingSignoffs: number | null;
}

export const TRACK_META: Record<
  TrackId,
  { id: TrackId; label: string; shortLabel: string; description: string; icon: string }
> = {
  fusion: {
    id: "fusion",
    label: "繪圖主線（Fusion）",
    shortLabel: "繪圖",
    description:
      "用 Autodesk Fusion 畫出能真的加工的零件：草圖約束、拉伸旋轉、組裝干涉、工程圖與輸出。驗收以概念模擬、STL 幾何驗證與幹部簽核為主——瀏覽器跑不了真 Fusion，不假裝。",
    icon: "📐",
  },
  machining: {
    id: "machining",
    label: "加工主線",
    shortLabel: "加工",
    description:
      "安全第一：第一課安全測驗必須全對才能進後續課程。量測、手工具、鑽孔攻牙、切割、車床、銑床、材料與品質檢查，實作課由幹部簽核。",
    icon: "🛠️",
  },
};

export const ACCEPTANCE_LABEL: Record<AcceptanceKind, string> = {
  quiz: "測驗驗收",
  sim: "概念模擬驗收",
  geometry: "STL 幾何驗證",
  signoff: "幹部簽核",
};

export const SIGNOFF_STATUS_LABEL: Record<SignoffStatus, string> = {
  pending: "待簽核",
  approved: "已核准",
  rejected: "已退回",
};

export function isTrackId(value: unknown): value is TrackId {
  return value === "fusion" || value === "machining";
}

// ---------- 後端回應正規化（容錯 camelCase / snake_case / 包裝 key） ----------

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function pick(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return null;
}

function pickString(record: Record<string, unknown>, keys: string[]): string | null {
  const value = pick(record, keys);
  return value == null ? null : String(value);
}

function pickNumber(record: Record<string, unknown>, keys: string[]): number | null {
  const value = pick(record, keys);
  if (value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** 從 {ok, <key>: [...]} 或直接陣列取出列陣列。 */
export function extractRows(data: unknown, keys: string[]): unknown[] {
  if (Array.isArray(data)) return data;
  const record = asRecord(data);
  for (const key of keys) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

export function normalizeProgressRow(raw: unknown): TrackProgressRow | null {
  const r = asRecord(raw);
  const track = pickString(r, ["track"]);
  const lessonId = pickString(r, ["lessonId", "lesson_id"]);
  if (!isTrackId(track) || !lessonId) return null;
  const statusRaw = pickString(r, ["status"]);
  const passedFlag = pick(r, ["passed"]);
  const status: ProgressStatus =
    statusRaw === "passed" || passedFlag === true || passedFlag === 1
      ? "passed"
      : "attempted";
  let metrics: Record<string, unknown> | null = null;
  const rawMetrics = pick(r, ["metrics"]);
  if (rawMetrics && typeof rawMetrics === "object") {
    metrics = rawMetrics as Record<string, unknown>;
  } else if (typeof rawMetrics === "string" && rawMetrics.trim()) {
    try {
      const parsed = JSON.parse(rawMetrics) as unknown;
      if (parsed && typeof parsed === "object") {
        metrics = parsed as Record<string, unknown>;
      }
    } catch {
      metrics = null;
    }
  }
  return {
    track,
    lessonId,
    status,
    attempts: pickNumber(r, ["attempts"]) ?? 0,
    metrics,
    updatedAt: pickString(r, ["updatedAt", "updated_at"]),
  };
}

export function normalizeProgress(data: unknown): TrackProgressRow[] {
  return extractRows(data, ["records", "progress", "rows", "items", "tracks"])
    .map(normalizeProgressRow)
    .filter((row): row is TrackProgressRow => row !== null);
}

export function normalizeSignoff(raw: unknown): SignoffSubmission | null {
  const r = asRecord(raw);
  const id = pickString(r, ["id"]);
  const track = pickString(r, ["track"]);
  const lessonId = pickString(r, ["lessonId", "lesson_id"]);
  if (!id || !isTrackId(track) || !lessonId) return null;
  const statusRaw = pickString(r, ["status"]);
  const status: SignoffStatus =
    statusRaw === "approved" || statusRaw === "rejected" ? statusRaw : "pending";
  return {
    id,
    profileId: pickString(r, ["profileId", "profile_id"]),
    profileName: pickString(r, ["profileName", "profile_name", "name", "studentName", "student_name"]),
    track,
    lessonId,
    content: pickString(r, ["content"]) ?? "",
    fileUrl: pickString(r, ["fileUrl", "file_url"]),
    fileName: pickString(r, ["fileName", "file_name"]),
    status,
    reviewerId: pickString(r, ["reviewerId", "reviewer_id"]),
    reviewerName: pickString(r, ["reviewerName", "reviewer_name"]),
    comment: pickString(r, ["comment"]),
    createdAt: pickString(r, ["createdAt", "created_at"]),
    reviewedAt: pickString(r, ["reviewedAt", "reviewed_at"]),
  };
}

export function normalizeSignoffs(data: unknown): SignoffSubmission[] {
  return extractRows(data, ["signoffs", "submissions", "rows", "items"])
    .map(normalizeSignoff)
    .filter((row): row is SignoffSubmission => row !== null);
}

function trackCounts(
  r: Record<string, unknown>,
  track: TrackId,
): { passed: number; total: number | null } {
  const nested = asRecord(pick(r, [track]));
  const passed =
    pickNumber(r, [`${track}Passed`, `${track}_passed`, `${track}Completed`, `${track}_completed`]) ??
    pickNumber(nested, ["passed", "completed", "passedCount", "completedLessons"]) ??
    0;
  const total =
    pickNumber(r, [`${track}Total`, `${track}_total`]) ??
    pickNumber(nested, ["total", "totalLessons"]);
  return { passed, total };
}

/**
 * 全班三主線總覽正規化。支援兩種後端形狀：
 * 1) 每位學員一列，含各主線完成數（fusionPassed / fusion:{passed,total} 等）。
 * 2) 扁平進度列（profile_id + track + lesson_id + status），前端自行彙總。
 */
export function normalizeOverview(data: unknown): TrackOverviewMember[] {
  const rows = extractRows(data, ["students", "members", "overview", "rows", "items"]);
  const looksFlat = rows.some((row) => {
    const r = asRecord(row);
    return isTrackId(pickString(r, ["track"])) && pickString(r, ["lessonId", "lesson_id"]);
  });

  if (looksFlat) {
    const byProfile = new Map<string, TrackOverviewMember>();
    for (const row of rows) {
      const r = asRecord(row);
      const profileId = pickString(r, ["profileId", "profile_id"]) ?? "";
      const name =
        pickString(r, ["profileName", "profile_name", "name"]) ?? profileId ?? "（未命名）";
      const key = profileId || name;
      let member = byProfile.get(key);
      if (!member) {
        member = {
          profileId: profileId || null,
          name,
          role: pickString(r, ["role", "teamRole", "team_role"]),
          programmingPassed: null,
          programmingTotal: null,
          fusionPassed: 0,
          fusionTotal: null,
          machiningPassed: 0,
          machiningTotal: null,
          pendingSignoffs: null,
        };
        byProfile.set(key, member);
      }
      const progress = normalizeProgressRow(row);
      if (progress?.status === "passed") {
        if (progress.track === "fusion") member.fusionPassed += 1;
        else member.machiningPassed += 1;
      }
    }
    return [...byProfile.values()].sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
  }

  return rows
    .map((row): TrackOverviewMember | null => {
      const r = asRecord(row);
      const name = pickString(r, ["name", "profileName", "profile_name"]);
      if (!name) return null;
      const fusion = trackCounts(r, "fusion");
      const machining = trackCounts(r, "machining");
      const programmingNested = asRecord(pick(r, ["programming", "robot"]));
      return {
        profileId: pickString(r, ["profileId", "profile_id", "id"]),
        name,
        // profiles.role 是 admin/student，幹部身分在 teamRole；顯示用角色合併兩者。
        role:
          pickString(r, ["role"]) === "admin"
            ? "admin"
            : pickString(r, ["teamRole", "team_role"]) === "officer"
              ? "officer"
              : pickString(r, ["role", "teamRole", "team_role"]),
        programmingPassed:
          pickNumber(r, ["programmingPassed", "programming_passed", "robotPassed", "robot_passed"]) ??
          pickNumber(programmingNested, ["completedLessons", "passed", "completed"]) ??
          pickNumber(r, ["completedLessons"]),
        programmingTotal:
          pickNumber(r, ["programmingTotal", "programming_total", "robotTotal", "robot_total"]) ??
          pickNumber(programmingNested, ["totalLessons", "total"]) ??
          pickNumber(r, ["totalLessons"]),
        fusionPassed: fusion.passed,
        fusionTotal: fusion.total,
        machiningPassed: machining.passed,
        machiningTotal: machining.total,
        pendingSignoffs: pickNumber(r, ["pendingSignoffs", "pending_signoffs", "pendingCount"]),
      };
    })
    .filter((row): row is TrackOverviewMember => row !== null)
    .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
}

// ---------- 進度彙總 / 鎖定 / 測驗判定（純函式） ----------

export function passedLessonIds(
  progress: TrackProgressRow[],
  track: TrackId,
): Set<string> {
  const ids = new Set<string>();
  for (const row of progress) {
    if (row.track === track && row.status === "passed") ids.add(row.lessonId);
  }
  return ids;
}

export function progressByLesson(
  progress: TrackProgressRow[],
  track: TrackId,
): Map<string, TrackProgressRow> {
  const map = new Map<string, TrackProgressRow>();
  for (const row of progress) {
    if (row.track === track) map.set(row.lessonId, row);
  }
  return map;
}

/** 加工安全課 = machining 第一課（number 最小者）。 */
export function safetyLesson(lessons: TrackLesson[]): TrackLesson | null {
  if (lessons.length === 0) return null;
  return [...lessons].sort((a, b) => a.number - b.number)[0];
}

export function isSafetyLesson(track: TrackId, lesson: TrackLesson, lessons: TrackLesson[]): boolean {
  if (track !== "machining") return false;
  const first = safetyLesson(lessons);
  return first !== null && first.id === lesson.id;
}

/**
 * 鎖定規則（TRACKS_SPEC）：加工安全第一課必過（測驗全對）才能進後續課。
 * 其餘課程不強制順序（建議照順序學），避免把已會的學員擋在門外。
 */
export function isLessonLocked(
  track: TrackId,
  lesson: TrackLesson,
  lessons: TrackLesson[],
  passedIds: Set<string>,
): boolean {
  if (track !== "machining") return false;
  const first = safetyLesson(lessons);
  if (!first || first.id === lesson.id) return false;
  return !passedIds.has(first.id);
}

export interface QuizResult {
  correct: number;
  total: number;
  /** 0–100。 */
  scorePct: number;
  passed: boolean;
  /** 每題是否答對（未作答視為錯）。 */
  perQuestion: boolean[];
}

/**
 * 測驗判定：安全課 requireAll（全對才通過）；一般測驗達 passPct（預設 80%）。
 * answers[i] 為所選選項 index，null/undefined 為未作答。
 */
export function gradeQuiz(
  quiz: TrackQuizQuestion[],
  answers: Array<number | null | undefined>,
  options: { requireAll?: boolean; passPct?: number } = {},
): QuizResult {
  const total = quiz.length;
  const perQuestion = quiz.map((q, i) => answers[i] === q.answer);
  const correct = perQuestion.filter(Boolean).length;
  const scorePct = total === 0 ? 0 : Math.round((correct / total) * 100);
  const passed =
    total > 0 &&
    (options.requireAll ? correct === total : scorePct >= (options.passPct ?? 80));
  return { correct, total, scorePct, passed, perQuestion };
}

export function trackCompletion(
  lessons: TrackLesson[],
  passedIds: Set<string>,
): { passed: number; total: number; pct: number; complete: boolean } {
  const total = lessons.length;
  const passed = lessons.filter((l) => passedIds.has(l.id)).length;
  return {
    passed,
    total,
    pct: total === 0 ? 0 : Math.round((passed / total) * 100),
    complete: total > 0 && passed === total,
  };
}

/** 最新一筆某課簽核（依 createdAt，缺時間時取最後一筆）。 */
export function latestSignoffFor(
  signoffs: SignoffSubmission[],
  track: TrackId,
  lessonId: string,
): SignoffSubmission | null {
  const mine = signoffs.filter((s) => s.track === track && s.lessonId === lessonId);
  if (mine.length === 0) return null;
  return [...mine].sort((a, b) =>
    String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")),
  )[mine.length - 1];
}
