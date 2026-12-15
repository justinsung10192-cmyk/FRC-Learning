// 技能主線課程註冊表：程式（robot-course 既有）/ 繪圖 / 加工 / 配電氣動 / 比賽實務 / 公關行政。
// 課程內容檔由內容同事維護（fusion-course.ts / machining-course.ts），
// 本檔只做彙整與查詢，不改內容。
import { FUSION_LESSONS } from "@/data/fusion-course";
import { MACHINING_LESSONS } from "@/data/machining-course";
import { ELECTRICAL_LESSONS } from "@/data/electrical-course";
import { COMPETITION_LESSONS } from "@/data/competition-course";
import { OUTREACH_LESSONS } from "@/data/outreach-course";
import type { TrackId, TrackLesson } from "./track-model";

export const TRACK_LESSONS: Record<TrackId, TrackLesson[]> = {
  fusion: [...FUSION_LESSONS].sort((a, b) => a.number - b.number) as TrackLesson[],
  machining: [...MACHINING_LESSONS].sort((a, b) => a.number - b.number) as TrackLesson[],
  electrical: [...ELECTRICAL_LESSONS].sort((a, b) => a.number - b.number) as TrackLesson[],
  competition: [...COMPETITION_LESSONS].sort((a, b) => a.number - b.number) as TrackLesson[],
  outreach: [...OUTREACH_LESSONS].sort((a, b) => a.number - b.number) as TrackLesson[],
};

export function getTrackLessons(track: TrackId): TrackLesson[] {
  return TRACK_LESSONS[track];
}

export function getTrackLesson(track: TrackId, lessonId: string): TrackLesson | null {
  return TRACK_LESSONS[track].find((lesson) => lesson.id === lessonId) ?? null;
}

export function trackLessonTitle(track: TrackId, lessonId: string): string {
  const lesson = getTrackLesson(track, lessonId);
  return lesson ? `第 ${lesson.number} 課：${lesson.title}` : lessonId;
}
