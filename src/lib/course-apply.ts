// D1 課程內容套用（與種子組裝分離，避免登入區版面載入全部課程資料）。
import { setProgrammingContent } from "../data/robot-course.ts";
import { setTrackLessons } from "./track-courses.ts";
import type { CourseContent } from "./course-content.ts";
import { legacyLessonToMarkdown } from "./lesson-markdown.ts";

export function applyCourseContent(content: CourseContent): void {
  // Markdown 遷移（2026-12-17）：舊版已發布內容沒有 bodyMarkdown 時，
  // 套用當下由 content/details 無損轉換補齊，學員端即以 Markdown 呈現；
  // D1 原文不動，幹部下次編輯發布時 bodyMarkdown 一併寫入（可回復舊版）。
  for (const lesson of content.programming.lessons) {
    if (!lesson.bodyMarkdown) lesson.bodyMarkdown = legacyLessonToMarkdown(lesson);
  }
  for (const lessons of Object.values(content.tracks)) {
    for (const lesson of lessons) {
      if (!lesson.bodyMarkdown) lesson.bodyMarkdown = legacyLessonToMarkdown(lesson);
    }
  }
  setProgrammingContent(content.programming.stages, content.programming.lessons);
  setTrackLessons(content.tracks);
}
