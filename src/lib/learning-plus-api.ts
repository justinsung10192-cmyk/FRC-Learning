// 學習強化 API（2026-12-17）：錯題本間隔複習、程式碼審查、成就證書分享。
// 後端權限：錯題本僅本人（列表不含正解/詳解，複習答對才給）；程式碼審查
// 學員僅自己、幹部全部；證書分享預設不公開，本人同意才公開姓名。
import { apiDelete, apiGet, apiPost, apiPut, API_BASE } from "./api";
import { fetchWithTimeout, PUBLIC_READ_TIMEOUT_MS } from "./fetch-timeout.ts";
import { getSiteUnlockToken } from "./site-lock";

export type LearningTrack =
  | "programming" | "fusion" | "machining"
  | "electrical" | "competition" | "outreach";

export const LEARNING_TRACK_LABELS: Record<LearningTrack, string> = {
  programming: "程式主線",
  fusion: "繪圖主線（Fusion）",
  machining: "加工主線",
  electrical: "配電與氣動主線",
  competition: "比賽實務主線",
  outreach: "公關行政主線",
};

// ---- 錯題本 ----
export interface WrongItem {
  id: string;
  track: LearningTrack;
  trackLabel: string;
  lessonId: string;
  lessonTitle: string;
  question: string;
  options: string[];
  hint: string;
  wrongCount: number;
  correctStreak: number;
  reviewLevel: number;
  lastWrongAt: string;
  lastReviewedAt: string | null;
  nextReviewAt: string;
  masteredAt: string | null;
  due: boolean;
}

export interface WrongBookData {
  items: WrongItem[];
  summary: { active: number; mastered: number; due: number };
  intervalsLabel: string;
}

export async function fetchWrongBook(
  status: "active" | "mastered" | "all" = "active",
): Promise<WrongBookData> {
  const d = await apiGet<Partial<WrongBookData>>(
    `/api/learning/wrong-book?status=${status}`);
  return {
    items: d.items || [],
    summary: d.summary || { active: 0, mastered: 0, due: 0 },
    intervalsLabel: d.intervalsLabel || "",
  };
}

export interface ReviewResult {
  correct: boolean;
  mastered: boolean;
  /** 答對才有：正解文字與詳解。 */
  correctOption?: string;
  explanation?: string;
  /** 答錯才有：提示（不公布正解）。 */
  hint?: string;
  item: WrongItem;
}

export async function reviewWrongItem(
  id: string, chosenIndex: number,
): Promise<ReviewResult> {
  return apiPost<ReviewResult>(
    `/api/learning/wrong-book/${encodeURIComponent(id)}/review`, { chosenIndex });
}

export async function deleteWrongItem(id: string): Promise<void> {
  await apiDelete(`/api/learning/wrong-book/${encodeURIComponent(id)}`);
}

/**
 * 測驗送出後把答錯題目送進錯題本（自動收集）。失敗不擋測驗流程，
 * 回傳是否成功供頁面顯示提示；同一組題目呼叫端需自行防重複送出。
 */
export async function recordWrongQuestions(input: {
  track: LearningTrack;
  lessonId: string;
  lessonTitle: string;
  drawn: Array<{
    question: string;
    options: string[];
    answer: number;
    explanation?: string;
    hint?: string;
  }>;
  answers: Array<number | null | undefined> | Record<number, number>;
}): Promise<boolean> {
  const wrong = input.drawn
    .map((q, qi) => {
      const chosen = Array.isArray(input.answers)
        ? input.answers[qi]
        : input.answers[qi];
      return { q, chosen };
    })
    .filter(({ q, chosen }) => chosen != null && chosen !== q.answer)
    .map(({ q, chosen }) => ({
      question: q.question,
      options: q.options,
      answerIndex: q.answer,
      chosenIndex: chosen as number,
      chosenText: q.options[chosen as number] ?? "",
      explanation: q.explanation || "",
      hint: q.hint || "",
    }));
  if (wrong.length === 0) return true;
  try {
    await apiPost("/api/learning/wrong-book/record", {
      track: input.track,
      lessonId: input.lessonId,
      lessonTitle: input.lessonTitle,
      questions: wrong,
    });
    return true;
  } catch {
    return false;
  }
}

// ---- 程式碼審查 ----
export interface CodeReviewTarget {
  profileId: string;
  name: string;
  lessonId: string;
  passed: boolean;
  attempts: number;
  updatedAt: string | null;
  hasPassedCode: boolean;
  reviewCount: number;
  isMe: boolean;
}

export interface CodeReview {
  id: string;
  profileId: string;
  lessonId: string;
  authorId: string | null;
  authorName: string;
  authorRole: "admin" | "officer" | "student";
  parentId: string | null;
  body: string;
  codeSnapshot?: string | null;
  createdAt: string;
  updatedAt: string;
  mine: boolean;
}

export interface CodeReviewThread {
  student: { profileId: string; name: string };
  lessonId: string;
  canReview: boolean;
  code: {
    code: string | null;
    passedCode: string | null;
    passed: boolean;
    attempts: number;
    updatedAt: string | null;
  } | null;
  reviews: CodeReview[];
}

export async function fetchCodeReviewTargets(): Promise<CodeReviewTarget[]> {
  const d = await apiGet<{ targets?: CodeReviewTarget[] }>(
    "/api/learning/code-review/targets");
  return d.targets || [];
}

export async function fetchMyCodeReviewLessons(): Promise<
  Array<{ lessonId: string; threads: number; latestAt: string }>
> {
  const d = await apiGet<{
    lessons?: Array<{ lessonId: string; threads: number; latestAt: string }>;
  }>("/api/learning/code-review/mine");
  return d.lessons || [];
}

export async function fetchCodeReviewThread(
  profileId: string, lessonId: string,
): Promise<CodeReviewThread> {
  return apiGet<CodeReviewThread>(
    `/api/learning/code-review?profileId=${encodeURIComponent(profileId)}`
    + `&lessonId=${encodeURIComponent(lessonId)}`);
}

export async function postCodeReview(input: {
  profileId: string;
  lessonId: string;
  body: string;
  parentId?: string | null;
}): Promise<CodeReview> {
  const d = await apiPost<{ review: CodeReview }>("/api/learning/code-review", {
    profileId: input.profileId,
    lessonId: input.lessonId,
    body: input.body,
    ...(input.parentId ? { parentId: input.parentId } : {}),
  });
  return d.review;
}

export async function editCodeReview(id: string, body: string): Promise<CodeReview> {
  const d = await apiPut<{ review: CodeReview }>(
    `/api/learning/code-review/${encodeURIComponent(id)}`, { body });
  return d.review;
}

export async function deleteCodeReview(id: string): Promise<void> {
  await apiDelete(`/api/learning/code-review/${encodeURIComponent(id)}`);
}

// ---- 成就證書與分享 ----
export interface CertificateStatus {
  track: LearningTrack;
  label: string;
  completedLessons: number;
  totalLessons: number;
  eligible: boolean;
  completedAt: string | null;
  share: { isPublic: boolean; path: string | null };
}

export async function fetchCertificateStatuses(): Promise<CertificateStatus[]> {
  const d = await apiGet<{ certificates?: CertificateStatus[] }>(
    "/api/learning/certificates");
  return d.certificates || [];
}

export async function setCertificateShare(
  track: LearningTrack, isPublic: boolean, consent: boolean,
): Promise<{ isPublic: boolean; path: string }> {
  return apiPost(`/api/learning/certificates/${track}/share`, { isPublic, consent });
}

export async function regenerateCertificateShare(
  track: LearningTrack,
): Promise<{ isPublic: boolean; path: string }> {
  return apiPost(`/api/learning/certificates/${track}/share/regenerate`, {});
}

export interface PublicCertificate {
  name: string;
  track: LearningTrack;
  trackLabel: string;
  totalLessons: number;
  completedAt: string | null;
}

/** 公開證書讀取（免登入）：連結未公開/失效回 null，不丟錯擋畫面。 */
export async function fetchPublicCertificate(
  token: string,
): Promise<PublicCertificate | null> {
  try {
    const res = await fetchWithTimeout(
      `${API_BASE.replace(/\/+$/, "")}/api/public/certificate/${encodeURIComponent(token)}`,
      { headers: getSiteUnlockToken() ? { "X-Site-Unlock": getSiteUnlockToken() as string } : {} },
      PUBLIC_READ_TIMEOUT_MS,
    );
    if (!res.ok) return null;
    const d = (await res.json()) as { certificate?: PublicCertificate };
    return d.certificate || null;
  } catch {
    return null;
  }
}
