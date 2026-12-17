// 繪圖/加工課程頁（2026-12-14）：/learn/:track/:lessonId。
// 內容、任務、checklist、驗收區依 acceptance 呈現：
// - quiz：測驗（mustPassAll/安全課全對才通過；帶 simIds 時模擬也要過）
// - sim：概念模擬器（simIds 全部通過）
// - geometry：上傳 STL 即時幾何判定（誠實標示範圍）＋幹部簽核備援
// - signoff：提交表單＋Drive 檔案上傳，幹部核准才通過
// 加工安全第一課未過時，後續課驗收區鎖定（內容可預覽）。
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useCourseState } from "@/components/course-content-provider";
import { LessonMarkdownView } from "@/components/lesson-markdown-view";
import { lessonMarkdown } from "@/lib/lesson-markdown";
import { getTrackLesson, getTrackLessons } from "@/lib/track-courses";
import {
  ACCEPTANCE_LABEL,
  TRACK_META,
  fetchMySignoffs,
  fetchMyTracksProgress,
  gradeQuiz,
  isLessonLocked,
  isSafetyLesson,
  isTrackId,
  latestSignoffFor,
  lessonSimIds,
  passedLessonIds,
  recordTrackProgress,
  safetyLesson,
  type QuizResult,
  type SignoffSubmission,
  type TrackProgressRow,
} from "@/lib/tracks-api";
import { SIM_COMPONENTS, SIM_LABELS, isSimId } from "@/components/track-sims";
import { SimHeadingLevelContext } from "@/components/track-sims/shared";
import type { SimPassMetrics } from "@/components/track-sims/sim-logic";
import {
  STL_CHECK_LIMITATIONS,
  checkStlAgainstSpec,
  type GeometryCheckResult,
} from "@/lib/stl-check";
import { SignoffForm, SignoffStatusCard } from "./SignoffForm";
import { SaveProgressBar } from "@/components/save-progress";
import { fetchLessonDraft } from "@/lib/lesson-draft";
import { useProfile } from "@/context/ProfileContext";
import { LoadError } from "@/components/page-header";
import { geometryNextSteps, quizGap } from "@/lib/track-model";
import { detailTitle, setDetailTitle } from "@/lib/route-meta";
import { nextRadioIndex, QUIZ_KEYBOARD_HINT } from "@/lib/quiz-keyboard";
import {
  QUIZ_DRAW_COUNT,
  SAFETY_QUIZ_DRAW_COUNT,
  drawQuiz,
  redrawQuiz as redrawQuizSet,
  wrongAnswerHint,
  type DrawnQuestion,
} from "@/lib/quiz-bank";
import { recordWrongQuestions } from "@/lib/learning-plus-api";

export default function TrackLessonPage() {
  const { profile } = useProfile();
  const courseVersion = useCourseState().version;
  const params = useParams<{ track: string; lessonId: string }>();
  const track = isTrackId(params.track) ? params.track : null;
  const lesson = track && params.lessonId ? getTrackLesson(track, params.lessonId) : null;

  // 分頁標題帶課程名＋主線名（WCAG 2.4.2）。
  useEffect(() => {
    if (!track || !params.lessonId) return;
    const path = `/learn/${track}/${params.lessonId}`;
    setDetailTitle(
      path,
      lesson
        ? detailTitle(lesson.title, TRACK_META[track].label)
        : detailTitle("找不到這堂課", TRACK_META[track].label),
    );
    return () => setDetailTitle(path, null);
  }, [track, params.lessonId, lesson?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  const [progress, setProgress] = useState<TrackProgressRow[]>([]);
  const [signoffs, setSignoffs] = useState<SignoffSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [recordNotice, setRecordNotice] = useState("");
  const [recordError, setRecordError] = useState("");

  const [quizAnswers, setQuizAnswers] = useState<Array<number | null>>([]);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  // 題庫抽題：每次作答從本課題庫隨機抽題（安全必過課抽較多、關鍵題必出）。
  const [drawnQuiz, setDrawnQuiz] = useState<DrawnQuestion[]>([]);
  const [simsPassed, setSimsPassed] = useState<Set<string>>(new Set());
  const [simMetrics, setSimMetrics] = useState<Record<string, SimPassMetrics>>({});
  const [geometryResult, setGeometryResult] = useState<GeometryCheckResult | null>(null);
  const [geometryError, setGeometryError] = useState("");
  const [geometryFileName, setGeometryFileName] = useState("");
  const [checkedItems, setCheckedItems] = useState<Set<number>>(new Set());
  const recordedPassRef = useRef(false);
  // 進度儲存：測驗選擇/模擬通過/清單勾選存帳號，離開再回來接著做。
  const [draftBaseline, setDraftBaseline] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [restoredNote, setRestoredNote] = useState("");
  const draftSnapshot = {
    trackQuiz: { drawn: drawnQuiz, answers: quizAnswers },
    simsPassed: [...simsPassed],
    simMetrics,
    checkedItems: [...checkedItems],
    geometryFileName,
  };
  const draftSnapshotRef = useRef(draftSnapshot);
  draftSnapshotRef.current = draftSnapshot;

  const lessons = useMemo(() => (track ? getTrackLessons(track) : []), [track, courseVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const passedIds = useMemo(
    () => (track ? passedLessonIds(progress, track) : new Set<string>()),
    [progress, track],
  );
  const alreadyPassed = lesson ? passedIds.has(lesson.id) : false;
  const locked = track && lesson ? isLessonLocked(track, lesson, lessons, passedIds) : false;
  const mySignoff =
    track && lesson ? latestSignoffFor(signoffs, track, lesson.id) : null;

  const reload = useCallback(async () => {
    const [progressData, signoffData] = await Promise.all([
      fetchMyTracksProgress(),
      fetchMySignoffs().catch(() => [] as SignoffSubmission[]),
    ]);
    setProgress(progressData.records);
    setSignoffs(signoffData);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reload()
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err.message || "讀取進度失敗。");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  // 切換課程時重置本課作答狀態，並從題庫抽一組新題。
  useEffect(() => {
    setQuizAnswers([]);
    setQuizResult(null);
    setDrawnQuiz(
      lesson?.quiz?.length
        ? drawQuiz(lesson.quiz, {
            count: lesson.mustPassAll ? SAFETY_QUIZ_DRAW_COUNT : QUIZ_DRAW_COUNT,
          })
        : [],
    );
    setSimsPassed(new Set());
    setSimMetrics({});
    setGeometryResult(null);
    setGeometryError("");
    setGeometryFileName("");
    setCheckedItems(new Set());
    setRecordNotice("");
    setRecordError("");
    recordedPassRef.current = false;
  }, [track, lesson?.id]);

  // 載入已儲存進度：同一組測驗題目與已選答案、已通過模擬、清單勾選。
  // 測驗還原為未送出（接著作答再送出）；幾何檔案本身不存，需重新上傳判定。
  useEffect(() => {
    if (!track || !lesson) return;
    let cancelled = false;
    setDraftBaseline(null);
    setDraftSavedAt(null);
    setRestoredNote("");
    if (!profile?.id) {
      // 等抽題 effect 跑完再定 baseline，避免把隨機新題誤判未儲存。
      const t = setTimeout(() => {
        if (!cancelled) setDraftBaseline(JSON.stringify(draftSnapshotRef.current));
      }, 0);
      return () => { cancelled = true; clearTimeout(t); };
    }
    fetchLessonDraft(track, lesson.id)
      .then((draft) => {
        if (cancelled) return;
        const payload = draft?.payload as {
          trackQuiz?: { drawn?: DrawnQuestion[]; answers?: Array<number | null> };
          simsPassed?: string[];
          simMetrics?: Record<string, SimPassMetrics>;
          checkedItems?: number[];
          geometryFileName?: string;
        } | undefined;
        if (payload && (payload.trackQuiz?.drawn?.length || payload.simsPassed?.length ||
            payload.checkedItems?.length)) {
          const drawn = payload.trackQuiz?.drawn?.length ? payload.trackQuiz.drawn : draftSnapshotRef.current.trackQuiz.drawn;
          const answers = payload.trackQuiz?.answers ?? [];
          const sims = payload.simsPassed ?? [];
          const metrics = payload.simMetrics ?? {};
          const checked = payload.checkedItems ?? [];
          const geoName = payload.geometryFileName ?? "";
          setDrawnQuiz(drawn);
          setQuizAnswers(answers);
          setQuizResult(null);
          setSimsPassed(new Set(sims));
          setSimMetrics(metrics);
          setCheckedItems(new Set(checked));
          setGeometryFileName(geoName);
          setDraftSavedAt(draft!.updatedAt);
          setDraftBaseline(JSON.stringify({
            trackQuiz: { drawn, answers }, simsPassed: sims, simMetrics: metrics,
            checkedItems: checked, geometryFileName: geoName,
          }));
          setRestoredNote("已載入上次儲存的進度，可接著做。");
        } else {
          setDraftBaseline(JSON.stringify(draftSnapshotRef.current));
        }
      })
      .catch(() => {
        if (!cancelled) setDraftBaseline(JSON.stringify(draftSnapshotRef.current));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track, lesson?.id, profile?.id]);

  const recordAttempt = useCallback(
    (metrics: Record<string, unknown>) => {
      if (!track || !lesson || alreadyPassed || locked) return;
      recordTrackProgress(track, lesson.id, false, metrics).catch(() => {
        // attempted 記錄失敗不擋練習；通過記錄失敗才需要提示（見下方）。
      });
    },
    [track, lesson, alreadyPassed, locked],
  );

  // 驗收達成判定：quiz/sim 主驗收在前端判定後記錄 passed；
  // geometry 判定通過記錄 passed；signoff 由幹部核准在後端寫入。
  const simIds = lesson ? lessonSimIds(lesson) : [];
  const allSimsPassed = simIds.length > 0 && simIds.every((id) => simsPassed.has(id));
  const requirementsMet = (() => {
    if (!lesson || locked) return false;
    switch (lesson.acceptance) {
      case "quiz":
        return Boolean(quizResult?.passed) && (simIds.length === 0 || allSimsPassed);
      case "sim":
        return allSimsPassed;
      case "geometry":
        return Boolean(geometryResult?.passed);
      case "signoff":
        return false;
    }
  })();

  useEffect(() => {
    if (!requirementsMet || !track || !lesson || alreadyPassed || recordedPassRef.current) {
      return;
    }
    recordedPassRef.current = true;
    const metrics: Record<string, unknown> = {
      acceptance: lesson.acceptance,
      ...(quizResult
        ? { quizCorrect: quizResult.correct, quizTotal: quizResult.total, quizScorePct: quizResult.scorePct }
        : {}),
      ...(simIds.length > 0 ? { sims: simIds, simMetrics } : {}),
      ...(geometryResult
        ? {
            stlFileName: geometryFileName,
            bboxMm: geometryResult.parsed.bboxSizeMm.map((n) => Math.round(n * 100) / 100),
            volumeMm3: Math.round(geometryResult.parsed.volumeMm3),
            triangleCount: geometryResult.parsed.triangleCount,
          }
        : {}),
    };
    recordTrackProgress(track, lesson.id, true, metrics)
      .then(() => {
        setRecordNotice("✓ 本課驗收通過，進度已記錄。");
        return reload();
      })
      .catch((err: Error) => {
        recordedPassRef.current = false;
        setRecordError(
          `驗收已達成，但進度記錄失敗：${err.message || "請檢查網路後重新整理再試一次。"}`,
        );
      });
    // simMetrics/geometryFileName 在達成當下已定版，不列入相依避免重複記錄。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requirementsMet, track, lesson, alreadyPassed, quizResult, geometryResult, reload]);

  if (!track || !lesson) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4">
        <h1 className="text-2xl font-bold">找不到這堂課</h1>
        <p className="text-sm text-muted-foreground">
          主線或課程 id 不存在於課表中。
        </p>
        <Link to="/learn" className="inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          回到技能主線入口
        </Link>
      </div>
    );
  }

  const meta = TRACK_META[track];
  const safety = safetyLesson(lessons);
  const isSafety = isSafetyLesson(track, lesson, lessons);
  const requireAllQuiz = Boolean(lesson.mustPassAll) || isSafety;
  const lessonIndex = lessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = lessonIndex > 0 ? lessons[lessonIndex - 1] : null;
  const nextLesson = lessonIndex < lessons.length - 1 ? lessons[lessonIndex + 1] : null;
  const attemptRow = progress.find((r) => r.track === track && r.lessonId === lesson.id);

  // 未作答完不給送出：避免誤按空白送出記到低分嘗試、學員以為測驗壞掉。
  const unansweredQuizCount = drawnQuiz.filter((_, qi) => quizAnswers[qi] == null).length;

  const submitQuiz = () => {
    // 送出後不能同組重答：要重新作答必須按「換一組題目重試」隨機換題。
    if (drawnQuiz.length === 0 || unansweredQuizCount > 0 || quizResult) return;
    const result = gradeQuiz(drawnQuiz, quizAnswers, { requireAll: requireAllQuiz });
    setQuizResult(result);
    // 錯題本自動收集（答錯題目依間隔排複習；失敗不擋測驗流程）。
    void recordWrongQuestions({
      track, lessonId: lesson.id, lessonTitle: lesson.title,
      drawn: drawnQuiz, answers: quizAnswers,
    });
    if (lesson.acceptance === "quiz" && !result.passed) {
      recordAttempt({ acceptance: "quiz", quizScorePct: result.scorePct });
    }
  };

  // 重新作答隨機換一組新題目：避開上一整組（關鍵安全題仍必出），選項重新洗牌。
  const redrawQuiz = () => {
    if (!lesson.quiz?.length) return;
    setDrawnQuiz(
      redrawQuizSet(lesson.quiz, drawnQuiz, {
        count: requireAllQuiz ? SAFETY_QUIZ_DRAW_COUNT : QUIZ_DRAW_COUNT,
      }),
    );
    setQuizAnswers([]);
    setQuizResult(null);
  };

  const onSimPass = (simId: string) => (metrics: SimPassMetrics) => {
    setSimsPassed((prev) => new Set(prev).add(simId));
    setSimMetrics((prev) => ({ ...prev, [simId]: metrics }));
    // 配套模擬（geometry/signoff 課）通過也記錄進度 metrics，管理員總覽可見；
    // 主驗收仍以幾何判定/幹部簽核為準，不因模擬通過就直接算過課。
    if (lesson.acceptance === "geometry" || lesson.acceptance === "signoff") {
      recordAttempt({ acceptance: lesson.acceptance, simPassed: simId, ...metrics });
    }
  };

  const onStlFile = async (file: File | null) => {
    setGeometryError("");
    setGeometryResult(null);
    if (!file || !lesson.geometrySpec) return;
    setGeometryFileName(file.name);
    if (file.size > 50 * 1024 * 1024) {
      setGeometryError("STL 檔案太大（上限 50MB），請降低 Fusion 匯出精細度後再試。");
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const result = checkStlAgainstSpec(lesson.geometrySpec, buffer);
      setGeometryResult(result);
      if (!result.passed) {
        recordAttempt({
          acceptance: "geometry",
          stlFileName: file.name,
          bboxMm: result.parsed.bboxSizeMm.map((n) => Math.round(n * 100) / 100),
          volumeMm3: Math.round(result.parsed.volumeMm3),
          failedChecks: result.checks.filter((c) => !c.passed).map((c) => c.name),
        });
      }
    } catch (err) {
      setGeometryError(err instanceof Error ? err.message : "STL 解析失敗，請重新匯出。");
      recordAttempt({ acceptance: "geometry", stlFileName: file.name, parseError: true });
    }
  };

  const renderSims = (gating: boolean, headingLevel: 3 | 4 = 3) => (
    <SimHeadingLevelContext.Provider value={headingLevel}>
    <div className="space-y-4">
      {simIds.map((simId) => {
        if (!isSimId(simId)) {
          return (
            <p key={simId} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950">
              模擬器「{simId}」準備中，暫時無法以模擬驗收；請改用下方幹部簽核備援，或稍後再回來。
            </p>
          );
        }
        const SimComponent = SIM_COMPONENTS[simId];
        return (
          <div key={simId} className="space-y-1">
            {simIds.length > 1 && (
              <p className="text-sm font-medium">
                {SIM_LABELS[simId]}
                {simsPassed.has(simId) ? " ✓ 已通過" : gating ? "（需通過）" : "（配套練習）"}
              </p>
            )}
            <SimComponent
              onPass={onSimPass(simId)}
              onAttempt={(metrics) => recordAttempt({ acceptance: lesson.acceptance, ...metrics })}
            />
          </div>
        );
      })}
    </div>
    </SimHeadingLevelContext.Provider>
  );

  const renderQuiz = (gating: boolean) => {
    if (!lesson.quiz || lesson.quiz.length === 0) {
      return (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950">
          本課測驗題目準備中，暫時無法以測驗驗收；請改用幹部簽核備援，或稍後再回來。
        </p>
      );
    }
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {gating
            ? requireAllQuiz
              ? `本課測驗必須全部答對才通過（安全課規定）。每次從題庫隨機抽 ${drawnQuiz.length} 題，送出後要重新作答會隨機換一組新題目，答錯只給提示、不公布答案；通過後才顯示完整解析。`
              : `測驗達 80% 通過。每次從題庫隨機抽 ${drawnQuiz.length} 題，送出後要重新作答會隨機換一組新題目，答錯只給提示、不公布答案；通過後才顯示完整解析。`
            : `自我檢測（不計入本課驗收）：每次從題庫隨機抽 ${drawnQuiz.length} 題，送出後要重新作答會隨機換一組新題目，答錯先看提示想一想，通過後顯示完整解析。`}
          {QUIZ_KEYBOARD_HINT}
        </p>
        {drawnQuiz.map((question, qi) => (
          <fieldset key={qi} className="space-y-2 rounded-xl border p-3">
            <legend className="px-1 text-sm font-medium">
              {qi + 1}. {question.question}
              {quizResult && (
                <span className={quizResult.perQuestion[qi] ? "ml-2 font-bold text-green-700" : "ml-2 font-bold text-red-600"}>
                  {quizResult.perQuestion[qi] ? "✓" : "✗"}
                </span>
              )}
            </legend>
            <div className="space-y-1">
              {question.options.map((option, oi) => (
                <label
                  key={oi}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background ${
                    quizAnswers[qi] === oi ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : ""
                  } ${quizResult?.passed && oi === question.answer ? "border-green-500 bg-green-50 dark:bg-green-950" : ""}`}
                >
                  <input
                    type="radio"
                    name={`quiz-${lesson.id}-${qi}`}
                    checked={quizAnswers[qi] === oi}
                    disabled={Boolean(quizResult)}
                    onChange={() =>
                      setQuizAnswers((prev) => {
                        const next = [...prev];
                        next[qi] = oi;
                        return next;
                      })
                    }
                    onKeyDown={(e) => {
                      // 方向鍵原生 radio 已支援（焦點＋選取同步）；只補 Home/End 跳首尾
                      if (e.key !== "Home" && e.key !== "End") return;
                      const next = nextRadioIndex(e.key, oi, question.options.length);
                      if (next == null) return;
                      e.preventDefault();
                      setQuizAnswers((prev) => {
                        const arr = [...prev];
                        arr[qi] = next;
                        return arr;
                      });
                      const group = e.currentTarget.closest("fieldset");
                      group
                        ?.querySelectorAll<HTMLInputElement>(
                          `input[type="radio"][name="quiz-${lesson.id}-${qi}"]`,
                        )
                        [next]?.focus();
                    }}
                    className="h-5 w-5 shrink-0"
                  />
                  {option}
                </label>
              ))}
            </div>
            {quizResult &&
              (quizResult.passed ? (
                <p className="text-sm text-muted-foreground">解析：{question.explanation}</p>
              ) : quizResult.perQuestion[qi] ? (
                <p className="text-sm text-green-700 dark:text-green-300">答對了。</p>
              ) : (
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  答錯了，先不公布答案。提示：{wrongAnswerHint(question)}
                </p>
              ))}
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={submitQuiz}
            disabled={unansweredQuizCount > 0 || Boolean(quizResult)}
            className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            送出測驗
          </button>
          {!quizResult && unansweredQuizCount > 0 && (
            <span role="status" className="self-center text-sm text-muted-foreground">
              還有 {unansweredQuizCount} 題未作答，全部作答後才能送出。
            </span>
          )}
          {quizResult && (!quizResult.passed || alreadyPassed || !gating) && (
            <button
              type="button"
              onClick={redrawQuiz}
              className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium"
            >
              換一組題目重試
            </button>
          )}
        </div>
        {quizResult && (
          <p
            className={`rounded-xl border p-3 text-sm font-medium ${
              quizResult.passed
                ? "border-green-300 bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200"
                : "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
            }`}
          >
            答對 {quizResult.correct} / {quizResult.total} 題（{quizResult.scorePct}%）
            {quizResult.passed
              ? gating && simIds.length > 0 && !allSimsPassed
                ? "，測驗通過；還需完成下方模擬器才算本課通過。"
                : "，測驗通過。"
              : `。${quizGap(quizResult, { requireAll: requireAllQuiz }).message}`}
          </p>
        )}
      </div>
    );
  };

  const geometryPrefill = geometryResult
    ? `STL 幾何驗證未通過，申請幹部人工確認。檔案：${geometryFileName}；` +
      `包絡 ${geometryResult.parsed.bboxSizeMm.map((n) => n.toFixed(2)).join("×")} mm；` +
      `體積 ${geometryResult.parsed.volumeMm3.toFixed(0)} mm³；` +
      `未通過項：${geometryResult.checks.filter((c) => !c.passed).map((c) => c.name).join("、") || "無"}。`
    : "";

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <div className="space-y-2">
        <Link to={`/learn/${track}`} className="text-sm text-blue-600 underline">
          ← {meta.label}課表
        </Link>
        <h1 className="text-2xl font-bold">
          {meta.icon} 第 {lesson.number} 課：{lesson.title}
        </h1>
        <p className="text-sm text-muted-foreground">{lesson.summary}</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {ACCEPTANCE_LABEL[lesson.acceptance]}
            {lesson.acceptance === "quiz" && simIds.length > 0 ? "＋模擬器" : ""}
          </span>
          {alreadyPassed ? (
            <span className="rounded-full bg-green-100 px-2 py-0.5 font-bold text-green-800">已通過 ✓</span>
          ) : locked ? (
            <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-800">🔒 安全課未過，驗收鎖定</span>
          ) : attemptRow ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
              嘗試中（{attemptRow.attempts} 次）
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">未開始</span>
          )}
          {isSafety && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-800">
              安全必過課：測驗全對＋安全模擬都過才能進後續課程
            </span>
          )}
        </div>
        <div className="space-y-1 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm dark:bg-blue-950">
          <p><span className="font-bold">學習目標：</span>{lesson.summary}</p>
          <p>
            <span className="font-bold">驗收標準：</span>
            {lesson.acceptance === "quiz"
              ? requireAllQuiz
                ? `題庫隨機抽 ${SAFETY_QUIZ_DRAW_COUNT} 題（關鍵安全題必出）全部答對${simIds.length > 0 ? "＋配套模擬器全部通過" : ""}才算通過。`
                : `題庫隨機抽 ${QUIZ_DRAW_COUNT} 題、測驗達 80%${simIds.length > 0 ? "＋配套模擬器全部通過" : ""}才算通過。`
              : lesson.acceptance === "sim"
                ? `概念模擬器 ${simIds.length} 個全部通過（行為判定、帶容差，不比對固定答案）。`
                : lesson.acceptance === "geometry"
                  ? "上傳 STL 通過幾何驗證（包絡尺寸/體積在容差內），或幹部簽核人工確認。"
                  : "提交成果由幹部簽核核准才算通過；退回會附評語，修改後可重交。"}
          </p>
          <p className="text-muted-foreground">
            {prevLesson
              ? `上一課：第 ${prevLesson.number} 課「${prevLesson.title}」。`
              : "這是本主線第一課。"}
            {nextLesson
              ? ` 通過後接著：第 ${nextLesson.number} 課「${nextLesson.title}」。`
              : " 這是本主線最後一課。"}
          </p>
        </div>
        {loading && <p role="status" aria-busy="true" className="text-sm text-muted-foreground">進度載入中…</p>}
        {loadError && <LoadError message={loadError} onRetry={() => { setLoadError(""); setLoading(true); reload().catch((err: Error) => setLoadError(err.message || "讀取進度失敗。")).finally(() => setLoading(false)); }} />}
        {recordNotice && <p role="status" className="text-sm font-medium text-green-700 dark:text-green-400">{recordNotice}</p>}
        {recordError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{recordError}</p>}
        <SaveProgressBar
          track={track}
          lessonId={lesson.id}
          profileId={profile?.id ?? null}
          snapshot={draftSnapshot}
          baseline={draftBaseline}
          initialSavedAt={draftSavedAt}
          restoredNote={restoredNote}
        />
      </div>

      <section className="space-y-3 rounded-2xl border p-4">
        <h2 className="text-lg font-bold">課程內容</h2>
        <LessonMarkdownView source={lessonMarkdown(lesson)} />
        {lesson.videos && lesson.videos.length > 0 && (
          <div className="space-y-4 pt-2">
            {lesson.videos.map((video) => (
              <figure key={video.src} className="space-y-2">
                <figcaption className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {video.title}
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800 dark:bg-violet-950 dark:text-violet-200">
                    AI 生成示範影片
                  </span>
                </figcaption>
                {/* width/height＋aspect-video 先保留 16:9 高度：preload="none"
                    時 poster 未載入前播放器不塌陷，6 支影片不造成版面跳動（CLS）。 */}
                <video
                  aria-label={video.title}
                  controls
                  preload="none"
                  playsInline
                  poster={video.poster}
                  src={video.src}
                  width={854}
                  height={480}
                  className="aspect-video h-auto w-full max-w-full rounded-xl border bg-black"
                />
                <p className="text-xs text-muted-foreground">
                  本影片為 AI 生成示範，畫面與實際設備可能有差異；實際操作以幹部指導與隊內設備規定為準。
                </p>
              </figure>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:bg-blue-950">
        <h2 className="text-lg font-bold">本課任務</h2>
        <p className="whitespace-pre-wrap text-sm leading-6">{lesson.task}</p>
      </section>

      {lesson.checklist && lesson.checklist.length > 0 && (
        <section className="space-y-2 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">
            完成檢查清單
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              已勾 {checkedItems.size} / {lesson.checklist.length}
              {checkedItems.size === lesson.checklist.length ? " ✓ 全部確認" : ""}
            </span>
          </h2>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-green-600"
              style={{ width: `${Math.round((checkedItems.size / lesson.checklist.length) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            自行勾選確認（按上方「儲存進度」可把勾選存到帳號；驗收仍以{ACCEPTANCE_LABEL[lesson.acceptance]}為準）。
          </p>
          {lesson.checklist.map((item, i) => (
            <label key={i} className="flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={checkedItems.has(i)}
                onChange={() =>
                  setCheckedItems((prev) => {
                    const next = new Set(prev);
                    if (next.has(i)) next.delete(i);
                    else next.add(i);
                    return next;
                  })
                }
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <span className={checkedItems.has(i) ? "text-muted-foreground line-through" : ""}>{item}</span>
            </label>
          ))}
        </section>
      )}

      <section className="space-y-4 rounded-2xl border p-4">
        <h2 className="text-lg font-bold">驗收：{ACCEPTANCE_LABEL[lesson.acceptance]}</h2>
        {locked ? (
          <div className="space-y-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm dark:bg-red-950">
            <p className="font-bold">🔒 本課驗收已鎖定</p>
            <p>
              本主線安全第一課必須先通過（測驗全對＋安全模擬），才能進行後續課程驗收。
              上方內容可以先預覽，但請先完成安全課。
            </p>
            {safety && (
              <Link
                to={`/learn/${track}/${safety.id}`}
                className="inline-block min-h-11 rounded-xl bg-red-600 px-4 py-2 font-medium text-white"
              >
                前往安全課：第 {safety.number} 課 {safety.title} →
              </Link>
            )}
          </div>
        ) : (
          <>
            {lesson.acceptance === "quiz" && (
              <>
                {renderQuiz(true)}
                {simIds.length > 0 && (
                  <>
                    <h3 className="pt-2 text-base font-bold">配套模擬器（也要通過）</h3>
                    {renderSims(true, 4)}
                  </>
                )}
              </>
            )}

            {lesson.acceptance === "sim" && renderSims(true)}

            {lesson.acceptance === "geometry" && (
              <div className="space-y-4">
                {lesson.geometrySpec ? (
                  <>
                    <div className="rounded-xl border bg-slate-50 p-3 text-sm dark:bg-slate-900">
                      <p className="font-medium">幾何規格：{lesson.geometrySpec.name}</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                        <li>
                          包絡尺寸 {lesson.geometrySpec.bboxMm.join("×")} mm
                          （容差 ±{lesson.geometrySpec.bboxTolMm} mm，三邊排序比對）
                        </li>
                        {lesson.geometrySpec.volumeMm3 != null && (
                          <li>
                            體積約 {lesson.geometrySpec.volumeMm3.toLocaleString()} mm³
                            （容差 ±{lesson.geometrySpec.volumeTolPct ?? 5}%）
                          </li>
                        )}
                        {lesson.geometrySpec.note && <li>{lesson.geometrySpec.note}</li>}
                      </ul>
                      <p className="mt-2 text-xs text-muted-foreground">{STL_CHECK_LIMITATIONS}</p>
                    </div>
                    <label className="block text-sm font-medium">
                      上傳 STL 檔（Fusion 匯出，單位 mm）即時判定
                      <input
                        type="file"
                        accept=".stl,model/stl,application/octet-stream"
                        onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; void onStlFile(f); }}
                        className="mt-1 block w-full text-sm font-normal"
                      />
                    </label>
                    {geometryFileName && (
                      <p className="text-xs text-muted-foreground">檔案：{geometryFileName}</p>
                    )}
                    {geometryError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{geometryError}</p>}
                    {geometryResult && (
                      <div
                        className={`space-y-2 rounded-xl border p-3 text-sm ${
                          geometryResult.passed
                            ? "border-green-300 bg-green-50 dark:bg-green-950"
                            : "border-amber-300 bg-amber-50 dark:bg-amber-950"
                        }`}
                      >
                        <p className="font-bold">
                          {geometryResult.passed ? "✓ 幾何驗證通過" : "✗ 幾何驗證未通過"}
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            包絡 {geometryResult.parsed.bboxSizeMm.map((n) => n.toFixed(2)).join("×")} mm，
                            體積 {geometryResult.parsed.volumeMm3.toFixed(0)} mm³，
                            {geometryResult.parsed.triangleCount} 面
                          </span>
                        </p>
                        <ul className="space-y-1">
                          {geometryResult.checks.map((check) => (
                            <li key={check.name}>
                              <span className={check.passed ? "font-bold text-green-700" : "font-bold text-red-600"}>
                                {check.passed ? "✓" : "✗"} {check.name}
                              </span>
                              <span className="text-muted-foreground">：{check.detail}</span>
                            </li>
                          ))}
                        </ul>
                        {!geometryResult.passed && (
                          <div className="space-y-1">
                            <p className="font-medium">下一步這樣修：</p>
                            <ul className="list-disc space-y-0.5 pl-5">
                              {geometryNextSteps(
                                geometryResult.checks.filter((c) => !c.passed).map((c) => c.name),
                              ).map((step) => (
                                <li key={step}>{step}</li>
                              ))}
                            </ul>
                            <p className="text-muted-foreground">
                              修正後重新匯出上傳；若認為判定有誤（例如特徵正確但體積差異有合理原因），
                              可用下方幹部簽核備援，附上 STL 或截圖由幹部人工確認。
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950">
                    本課幾何規格準備中，暫時無法自動判定；請改用下方幹部簽核提交。
                  </p>
                )}
                <div className="space-y-3 border-t pt-4">
                  <h3 className="text-base font-bold">幹部簽核備援</h3>
                  {mySignoff && <SignoffStatusCard submission={mySignoff} />}
                  <SignoffForm
                    key={geometryPrefill}
                    track={track}
                    lesson={lesson}
                    existing={mySignoff}
                    checklistTotal={lesson.checklist?.length ?? 0}
                    checklistChecked={checkedItems.size}
                    prefillContent={geometryPrefill}
                    onSubmitted={() => void reload()}
                  />
                </div>
              </div>
            )}

            {lesson.acceptance === "signoff" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  完成任務後提交說明與檔案（照片/截圖/成品），幹部核准後本課才算通過；退回會附評語，修改後可重交。
                </p>
                {mySignoff && <SignoffStatusCard submission={mySignoff} />}
                <SignoffForm
                  track={track}
                  lesson={lesson}
                  existing={mySignoff}
                  checklistTotal={lesson.checklist?.length ?? 0}
                  checklistChecked={checkedItems.size}
                  onSubmitted={() => void reload()}
                />
              </div>
            )}

            {lesson.acceptance !== "quiz" && lesson.quiz && lesson.quiz.length > 0 && (
              <div className="space-y-3 border-t pt-4">
                <h3 className="text-base font-bold">觀念自我檢測</h3>
                {renderQuiz(false)}
              </div>
            )}
            {lesson.acceptance !== "sim" && lesson.acceptance !== "quiz" && simIds.length > 0 && (
              <div className="space-y-3 border-t pt-4">
                <h3 className="text-base font-bold">配套模擬器（通過記錄進度）</h3>
                {renderSims(false, 4)}
              </div>
            )}
          </>
        )}
      </section>

      <nav aria-label="課程上下課導覽" className="flex flex-wrap justify-between gap-2">
        {prevLesson ? (
          <Link to={`/learn/${track}/${prevLesson.id}`} className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">
            ← <span className="sr-only">上一課：</span>第 {prevLesson.number} 課：{prevLesson.title}
          </Link>
        ) : (
          <span />
        )}
        {nextLesson && (
          <Link
            to={`/learn/${track}/${nextLesson.id}`}
            className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            <span className="sr-only">下一課：</span>第 {nextLesson.number} 課：{nextLesson.title} →
          </Link>
        )}
      </nav>
    </div>
  );
}
