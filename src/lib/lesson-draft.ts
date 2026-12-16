// 進度儲存（2026-12-16 使用者指示）：同一堂課不一定要一次完成。
// 「儲存進度」把未完成作答（程式/測驗選擇/模擬與清單狀態）存到帳號
// （D1 lesson_drafts），離開再回來自動載入接著做。與既有紀錄分開：
// 不寫 robot_code.passed_code、不寫成績，通過紀錄與最高分都不受影響。
import { apiGet, apiPut } from "./api";

export interface LessonDraft {
  payload: Record<string, unknown>;
  updatedAt: string;
}

export async function fetchLessonDraft(
  track: string,
  lessonId: string,
): Promise<LessonDraft | null> {
  const data = (await apiGet(
    `/api/lesson-draft?track=${encodeURIComponent(track)}&lessonId=${encodeURIComponent(lessonId)}`,
  )) as { draft: LessonDraft | null };
  return data.draft ?? null;
}

export async function saveLessonDraft(
  track: string,
  lessonId: string,
  payload: Record<string, unknown>,
): Promise<LessonDraft> {
  const data = (await apiPut("/api/lesson-draft", { track, lessonId, payload })) as {
    draft: LessonDraft;
  };
  return data.draft;
}

export function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
