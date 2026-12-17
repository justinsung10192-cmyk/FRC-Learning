// 課程內容發布前完整性檢查（2026-12-17）：幹部在後台編輯時即時
// 列出缺課/空欄位/題庫問題，發布前一覽，不必等 Worker 驗證擋下
// 才逐項猜。硬性格式錯誤（空白選項等）Worker 仍會擋；這裡的
// 清單是提醒，點擊可跳到該課修正。不改課程 id、不動學員資料。
import type { CourseContent } from "./course-content.ts";
import type { TrackId } from "./track-model.ts";

export interface CourseIssue {
  track: "programming" | TrackId;
  lessonId: string;
  label: string;
  message: string;
}

const TRACK_LABELS: Record<string, string> = {
  programming: "程式", fusion: "繪圖（Fusion）", machining: "加工",
  electrical: "配電與氣動", competition: "比賽實務", outreach: "公關行政",
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function quizIssues(quiz: any[] | undefined, push: (m: string) => void) {
  for (const [i, q] of (quiz || []).entries()) {
    if (!q?.question?.trim()) push(`第 ${i + 1} 題題目空白`);
    const options: string[] = Array.isArray(q?.options) ? q.options : [];
    if (options.length < 2) push(`第 ${i + 1} 題選項少於 2 個`);
    if (options.some((o) => !String(o).trim()))
      push(`第 ${i + 1} 題有空白選項（發布會被擋下）`);
    const trimmed = options.map((o) => String(o).trim());
    if (new Set(trimmed).size !== trimmed.length)
      push(`第 ${i + 1} 題選項重複（發布會被擋下）`);
  }
}

/** 回傳目前編輯內容的完整性問題清單；空陣列代表可安心發布。 */
export function courseCompletenessIssues(content: CourseContent): CourseIssue[] {
  const issues: CourseIssue[] = [];
  const add = (track: CourseIssue["track"], lessonId: string,
    label: string, message: string) =>
    issues.push({ track, lessonId, label, message });

  for (const l of content.programming.lessons) {
    const label = `${TRACK_LABELS.programming}第 ${l.number} 課`;
    const push = (m: string) => add("programming", l.id, label, m);
    if (!l.title?.trim()) push("標題空白");
    if (!l.summary?.trim()) push("摘要空白");
    if (!(l.content || []).some((p) => p.trim())) push("課文空白");
    if (!l.quiz || l.quiz.length === 0) push("尚無題庫");
    quizIssues(l.quiz, push);
    const isSim = !l.judgeProblemIds || l.judgeProblemIds.length === 0;
    if (isSim && !l.starter?.trim()) push("模擬課缺 starter 範例程式");
    if (isSim && !l.task?.goal?.trim()) push("模擬課缺驗收條件（goal）");
  }

  for (const track of Object.keys(content.tracks) as TrackId[]) {
    for (const l of content.tracks[track]) {
      const label = `${TRACK_LABELS[track] || track}第 ${l.number} 課`;
      const push = (m: string) => add(track, l.id, label, m);
      if (!l.title?.trim()) push("標題空白");
      if (!l.summary?.trim()) push("摘要空白");
      if (!(l.content || []).some((p) => p.trim())) push("課文空白");
      if (l.acceptance === "quiz" && (!l.quiz || l.quiz.length === 0))
        push("驗收方式為題庫但尚無題目");
      quizIssues(l.quiz, push);
    }
  }

  if (content.edition === "2027") {
    const alphaOk = /alpha/i.test(content.label || "") ||
      /alpha/i.test(content.alphaNotice || "");
    if (!alphaOk) {
      const first = content.programming.lessons[0];
      add("programming", first?.id || "", "2027 版",
        "缺少 alpha 標示（label 或 alphaNotice 需標明 alpha）");
    }
  }
  return issues;
}
