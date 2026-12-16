// D1 課程內容套用（與種子組裝分離，避免登入區版面載入全部課程資料）。
import { setProgrammingContent } from "../data/robot-course.ts";
import { setTrackLessons } from "./track-courses.ts";
import type { CourseContent } from "./course-content.ts";

export function applyCourseContent(content: CourseContent): void {
  setProgrammingContent(content.programming.stages, content.programming.lessons);
  setTrackLessons(content.tracks);
}
