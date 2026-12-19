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
function quizIssues(quiz: any[] | undefined, push: (m: string) => void,
  answerKey: "answerIndex" | "answer") {
  if ((quiz || []).length > 60) push("題庫超過 60 題（發布會被擋下）");
  for (const [i, q] of (quiz || []).entries()) {
    if (!q?.question?.trim()) push(`第 ${i + 1} 題題目空白`);
    const options: string[] = Array.isArray(q?.options) ? q.options : [];
    if (options.length < 2) push(`第 ${i + 1} 題選項少於 2 個`);
    if (options.length > 8) push(`第 ${i + 1} 題選項超過 8 個（發布會被擋下）`);
    if (options.some((o) => !String(o).trim()))
      push(`第 ${i + 1} 題有空白選項（發布會被擋下）`);
    const trimmed = options.map((o) => String(o).trim());
    if (new Set(trimmed).size !== trimmed.length)
      push(`第 ${i + 1} 題選項重複（發布會被擋下）`);
    // 正解索引超出選項範圍時學員永遠答不對，Worker 發布也會擋；
    // 程式主線欄位 answerIndex、其他主線 answer，不可混用。
    const ans = q?.[answerKey];
    if (!Number.isInteger(ans) || ans < 0 || ans >= options.length)
      push(`第 ${i + 1} 題正解索引超出選項範圍（發布會被擋下）`);
  }
}

/** 回傳目前編輯內容的完整性問題清單；空陣列代表可安心發布。 */
export function courseCompletenessIssues(content: CourseContent): CourseIssue[] {
  const issues: CourseIssue[] = [];
  const add = (track: CourseIssue["track"], lessonId: string,
    label: string, message: string) =>
    issues.push({ track, lessonId, label, message });

  // 課程 id 是學員進度/作答的對應鍵：空白或同主線重複時 Worker
  // 發布會擋下，先在清單即時指出是哪一課，避免發布才逐項猜。
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
  const idIssues = (track: CourseIssue["track"], lessons: any[]) => {
    const seen = new Set<string>();
    const seenNumbers = new Set<number>();
    for (const l of lessons) {
      const label = `${TRACK_LABELS[track] || track}第 ${l.number} 課`;
      if (!String(l.id || "").trim())
        add(track, l.id || "", label, "課程 id 空白（發布會被擋下）");
      else if (!ID_RE.test(l.id))
        add(track, l.id, label,
          `課程 id 格式不正確：${l.id}（限英數字開頭，僅英數字、-、_，發布會被擋下）`);
      else if (seen.has(l.id))
        add(track, l.id, label,
          `課程 id 重複：${l.id}（發布會被擋下，且會混淆學員進度對應）`);
      seen.add(l.id);
      if (seenNumbers.has(l.number))
        add(track, l.id || "", label,
          `課號重複：第 ${l.number} 課（同主線課號需唯一，否則學員與幹部都分不清是哪一課）`);
      seenNumbers.add(l.number);
    }
  };
  idIssues("programming", content.programming.lessons);
  for (const track of Object.keys(content.tracks) as TrackId[])
    idIssues(track, content.tracks[track]);

  for (const l of content.programming.lessons) {
    const label = `${TRACK_LABELS.programming}第 ${l.number} 課`;
    const push = (m: string) => add("programming", l.id, label, m);
    if (!content.programming.stages.some((st) => st.id === l.stageId))
      push(`所屬階段不存在：${l.stageId || "（空白）"}（發布會被擋下）`);
    if (!l.title?.trim()) push("標題空白");
    if (!l.summary?.trim()) push("摘要空白");
    if (!(l.content || []).some((p) => p.trim())) push("課文空白");
    if (!l.quiz || l.quiz.length === 0) push("尚無題庫");
    quizIssues(l.quiz, push, "answerIndex");
    const isSim =
      l.kind !== "concept" && (!l.judgeProblemIds || l.judgeProblemIds.length === 0);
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
      quizIssues(l.quiz, push, "answer");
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

// ---- 草稿與已發布差異摘要（2026-12-17）----
// 發布前讓幹部一覽「這次到底改了哪幾課、哪些欄位」，避免誤發
// 整份舊草稿覆蓋已發布內容。只比對、不改資料；點擊可跳到該課。
export interface CourseDiffEntry {
  track: "programming" | TrackId;
  lessonId: string;
  label: string;
  message: string;
}

const FIELD_LABELS: Record<string, string> = {
  title: "標題", summary: "摘要", content: "課文", quiz: "題庫",
  starter: "starter 範例程式", task: "驗收任務", taskIntro: "任務說明",
  judgeProblemIds: "判題題目", judgeHints: "判題提示", number: "課號",
  stage: "階段", acceptance: "驗收方式", sim: "模擬設定",
  resources: "資源連結", signoff: "簽核設定",
};

/** 比對目前編輯內容與已發布版（無已發布版時呼叫端傳種子），
 * 逐課列出變更欄位；新增/移除課程與整體欄位也列出。 */
export function courseDiffSummary(
  current: CourseContent, baseline: CourseContent,
): CourseDiffEntry[] {
  const entries: CourseDiffEntry[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const diffLessons = (track: CourseDiffEntry["track"], cur: any[], base: any[]) => {
    const baseById = new Map(base.map((l) => [l.id, l]));
    const curIds = new Set(cur.map((l) => l.id));
    for (const l of cur) {
      const label = `${TRACK_LABELS[track] || track}第 ${l.number} 課`;
      const old = baseById.get(l.id);
      if (!old) {
        entries.push({ track, lessonId: l.id, label, message: "新增課程" });
        continue;
      }
      const keys = new Set([...Object.keys(old), ...Object.keys(l)]);
      const changed = [...keys]
        .filter((k) => JSON.stringify(old[k]) !== JSON.stringify(l[k]))
        .map((k) => FIELD_LABELS[k] || k);
      if (changed.length)
        entries.push({ track, lessonId: l.id, label,
          message: `變更：${changed.join("、")}` });
    }
    for (const l of base) {
      if (!curIds.has(l.id))
        entries.push({ track, lessonId: "",
          label: `${TRACK_LABELS[track] || track}第 ${l.number} 課`,
          message: "已移除（發布後學員看不到此課，進度紀錄保留）" });
    }
  };
  diffLessons("programming", current.programming.lessons,
    baseline.programming.lessons);
  for (const track of Object.keys(current.tracks) as TrackId[])
    diffLessons(track, current.tracks[track], baseline.tracks[track] || []);
  const topChanged = (["label", "alphaNotice", "subsystems",
    "exportAssembly"] as const)
    .filter((k) => JSON.stringify(current[k]) !== JSON.stringify(baseline[k]))
    .map((k) => ({ label: "版本標籤", alphaNotice: "alpha 說明",
      subsystems: "部件註冊表", exportAssembly: "匯出組裝設定" }[k]));
  if (topChanged.length)
    entries.push({ track: "programming", lessonId: "", label: "整體",
      message: `變更：${topChanged.join("、")}` });
  return entries;
}

// ---- 跨主線課程搜尋（2026-12-17）----
// 後台課程多（六主線 70+ 課），幹部找課不必逐主線翻下拉選單：
// 以標題/摘要/課文/題目/id 搜尋，多關鍵字需同時符合（AND），
// 結果點擊跳到該課。只搜目前編輯內容，不改資料。
export interface CourseSearchHit {
  track: "programming" | TrackId;
  lessonId: string;
  label: string;
  title: string;
  matchedIn: string;
}

// 與全站搜尋（page-header normalizeSearchText）同一規則：NFKC 全形
// 轉半形（「ＷＰＩＬｉｂ」「７５２６」也搜得到）＋小寫＋壓縮空白。
// 本檔為純 lib，不 import 含 React 元件的 page-header，故在此複刻規則；
// test-search-normalize-guard 守衛兩邊皆含 NFKC。
const normalizeSearch = (text: string) =>
  text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

export function searchCourseLessons(
  content: CourseContent, query: string, limit = 30,
): CourseSearchHit[] {
  const tokens = normalizeSearch(query).split(" ").filter(Boolean);
  if (!tokens.length) return [];
  const hits: CourseSearchHit[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scan = (track: CourseSearchHit["track"], lessons: any[]) => {
    for (const l of lessons) {
      const fields: [string, string][] = [
        ["標題", l.title || ""], ["摘要", l.summary || ""],
        ["課程 id", l.id || ""], ["課號", `第 ${l.number} 課`],
        ["課文", (l.content || []).join("\n")],
        ["題目", (l.quiz || []).map(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (q: any) => q?.question || "").join("\n")],
      ];
      const haystack = normalizeSearch(fields.map(([, v]) => v).join("\n"));
      if (!tokens.every((t) => haystack.includes(t))) continue;
      const matchedIn = fields
        .filter(([, v]) => tokens.some(
          (t) => normalizeSearch(v).includes(t)))
        .map(([name]) => name).join("、");
      hits.push({ track, lessonId: l.id,
        label: `${TRACK_LABELS[track] || track}第 ${l.number} 課`,
        title: l.title || "", matchedIn });
      if (hits.length >= limit) return;
    }
  };
  scan("programming", content.programming.lessons);
  for (const track of Object.keys(content.tracks) as TrackId[]) {
    if (hits.length >= limit) break;
    scan(track, content.tracks[track]);
  }
  return hits;
}
