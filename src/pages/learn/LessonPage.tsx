// 單一課程（實戰主線）：概念 content/details、測驗、驗收任務卡。
// 課 1-5 判題驗收（rb- 題，全部 AC 完成該課）；課 6-24 行為判題驗收
// （學員寫 WPILib 風格子系統 Java，starter 來自 harness-starters 單一來源；
// 送出先打 POST /api/sim/run 伺服器真編譯，mode fallback 時改走瀏覽器
// 備援 Worker 執行同一情境，模式徽章明示）。
// 每次驗收嘗試 PUT /api/robot-code，通過再 POST /api/progress completed=true；
// 進頁載入自己的 robot-code 還原程式與通過徽章（舊 calculate 版不還原）。
// 課 20 可匯出完整 WPILib 專案 zip。
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { LessonMarkdownView } from "@/components/lesson-markdown-view";
import { legacyLessonToMarkdown, lessonMarkdown } from "@/lib/lesson-markdown";
import { getInteractiveLesson } from "./interactive/registry";
import { MiniProgressContext } from "./interactive/scaffold";
import {
  MiniAttemptContext,
  type MiniAttemptReport,
} from "@/components/interactive-lesson";
import { Link, useParams } from "react-router-dom";
import {
  getLesson,
  getStage,
  LESSONS,
  SEED_LESSON_BODIES,
  type Lesson,
} from "../../data/robot-course";
import { ROBOT_TASKS, type RobotTask } from "../../lib/robot-sim";
import { HARNESS_STARTERS } from "../../data/harness-starters";
import {
  isLegacyCalculateCode,
  runHarnessFallback,
  type SimRunResult,
  type SimTrajectoryFrame,
} from "../../lib/harness-fallback";
import {
  downloadBlockProject,
  EXPORT_BLOCKS,
  selectedBlockCodes,
  WPILIB_LESSON_ORDER,
} from "../../lib/wpilib-export";
import { transpileHarnessJava } from "../../lib/harness-fallback";
import {
  fetchMyRobotCode,
  formatMetrics,
  markLessonComplete,
  putRobotCodeAttempt,
  type RobotCodeRecord,
} from "../../lib/robot-code-api";
import { explainBehaviorFailure, exportReadiness, scoreQuiz } from "../../lib/teaching";
import { nextRadioIndex, QUIZ_KEYBOARD_HINT, radioTabIndex } from "../../lib/quiz-keyboard";
import { drawQuiz, redrawQuiz, wrongAnswerHint, type DrawnQuestion } from "../../lib/quiz-bank";
import { recordWrongQuestions } from "../../lib/learning-plus-api";
import {
  AiDebugLink,
  ErrorExplanationBox,
  HintBox,
  JudgeResultPanel,
  SolutionUnlock,
  type JudgeResultLike,
} from "../../components/judge-help";
import { clearDraft, loadDraft, saveDraft } from "../../lib/code-draft";
import { SUBMIT_SHORTCUT_HINT, isSubmitShortcut } from "../../lib/submit-shortcut";
import { LoadError } from "../../components/page-header";
import { ApiError, apiGet, apiPost } from "../../lib/api";
import { useProfile } from "../../context/ProfileContext";
import { detailTitle, setDetailTitle } from "../../lib/route-meta";
import { useCourseState } from "../../components/course-content-provider";
import { CodeEditor } from "../../components/code-editor";
import { SaveProgressBar } from "../../components/save-progress";
import { fetchLessonDraft } from "../../lib/lesson-draft";

// 程式編輯器共用元件在 components/code-editor（Ctrl+Z 復原/重做＋按鈕）。

// ---------- 測驗 ----------

function QuizSection({ lesson, profileId }: { lesson: Lesson; profileId: string | null }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  // score = 帳號上保留的最高分；submittedScore = 本次送出分數（判定通過/解析用）。
  const [score, setScore] = useState<number | null>(null);
  const [submittedScore, setSubmittedScore] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  // 成績儲存失敗時才允許同組再按送出（只重送儲存，答案已鎖定、不能改答）。
  const [saveFailed, setSaveFailed] = useState(false);
  // 題庫抽題：每次作答從本課題庫隨機抽題＋選項洗牌。
  const [drawnQuiz, setDrawnQuiz] = useState<DrawnQuestion[]>([]);
  // 方向鍵切換選項時把焦點一起移過去（radiogroup 慣例：焦點與選取同步）
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());
  const quiz = drawnQuiz;
  // 進度儲存：測驗選擇存帳號，離開再回來接著做（不必一次完成）。
  const [draftBaseline, setDraftBaseline] = useState<string | null>(null);
  // 錯題本防重複：同一組題目只收集一次（成績儲存失敗重送不重複計錯）。
  const wrongRecordedRef = useRef<string>("");
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [restoredNote, setRestoredNote] = useState("");

  useEffect(() => {
    setAnswers({});
    setSubmitted(false);
    setScore(null);
    setSubmittedScore(null);
    setNotice("");
    setError("");
    setSaveFailed(false);
    const freshQuiz = drawQuiz((lesson.quiz || []).map((q) => ({ ...q, answer: q.answerIndex })));
    setDrawnQuiz(freshQuiz);
    setDraftBaseline(null);
    setDraftSavedAt(null);
    setRestoredNote("");
    let cancelled = false;
    if (!profileId) {
      setDraftBaseline(JSON.stringify({ quiz: { drawn: freshQuiz, answers: {} } }));
      return;
    }
    // 載入已儲存的測驗進度（同一組題目與已選答案）；還原為未送出狀態，
    // 可接著作答再送出，不影響已保留的最高分。
    fetchLessonDraft("programming", lesson.id)
      .then((draft) => {
        if (cancelled) return;
        const saved = draft?.payload?.quiz as
          | { drawn?: DrawnQuestion[]; answers?: Record<number, number> }
          | undefined;
        if (saved?.drawn?.length && saved.answers && typeof saved.answers === "object") {
          setDrawnQuiz(saved.drawn);
          setAnswers(saved.answers);
          setDraftSavedAt(draft!.updatedAt);
          setDraftBaseline(JSON.stringify({ quiz: { drawn: saved.drawn, answers: saved.answers } }));
          setRestoredNote("已載入上次儲存的測驗進度，可接著作答。");
        } else {
          setDraftBaseline(JSON.stringify({ quiz: { drawn: freshQuiz, answers: {} } }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDraftBaseline(JSON.stringify({ quiz: { drawn: freshQuiz, answers: {} } }));
        }
      });
    apiGet(`/api/progress?profileId=${encodeURIComponent(profileId)}`)
      .then((data: unknown) => {
        if (cancelled) return;
        const rows =
          (data as { progress?: Array<{ lesson_id: string; quiz_score: number | null }> }).progress || [];
        const row = rows.find((r) => r.lesson_id === lesson.id);
        if (row && row.quiz_score != null) setScore(row.quiz_score);
      })
      .catch(() => {
        // 讀不到成績不擋上課。
      });
    return () => {
      cancelled = true;
    };
  }, [lesson.id, profileId]);

  if ((lesson.quiz || []).length === 0 || quiz.length === 0) return null;
  const correctCount = submitted
    ? quiz.filter((q, qi) => answers[qi] === q.answer).length
    : 0;
  const quizPassed = submitted && submittedScore != null && submittedScore >= 80;
  // 未作答完不給送出：避免誤按空白送出把先前通過成績覆蓋成低分。
  const unansweredCount = quiz.filter((_, qi) => answers[qi] == null).length;

  const submit = async () => {
    // 送出後不能同組重答：要重新作答必須按「換一組題目重試」隨機換題。
    // 唯一例外是成績儲存失敗時重送儲存（答案已鎖定）。
    if (unansweredCount > 0 || (submitted && !saveFailed)) return;
    const s = scoreQuiz(
      { quiz: quiz.map((q) => ({ ...q, answerIndex: q.answer, explanation: q.explanation ?? "" })) },
      answers,
    );
    setSubmittedScore(s);
    setSubmitted(true);
    // 錯題本自動收集（答錯題目依間隔排複習；失敗不擋測驗流程）。
    if (profileId) {
      const signature = JSON.stringify(quiz.map((q) => q.question)) + JSON.stringify(answers);
      if (wrongRecordedRef.current !== signature) {
        wrongRecordedRef.current = signature;
        void recordWrongQuestions({
          track: "programming", lessonId: lesson.id, lessonTitle: lesson.title,
          drawn: quiz, answers,
        }).then((ok) => {
          if (!ok) wrongRecordedRef.current = "";
        });
      }
    }
    setSaveFailed(false);
    setError("");
    setNotice("");
    if (!profileId) {
      setScore(s);
      setError("未登入，成績只存在本頁，不會記到帳號上。");
      return;
    }
    // 保留最高分：重試分數較低時不送出覆寫，先前通過成績不倒退。
    if (score != null && s <= score) {
      setNotice(`本次 ${s} 分，保留先前最高分 ${score} 分。`);
      return;
    }
    setScore(s);
    try {
      // 不傳 completed，避免覆蓋驗收完成狀態（worker 未傳欄位保留原值）。
      await apiPost("/api/progress", { lessonId: lesson.id, profileId, quizScore: s });
    } catch (err) {
      setSaveFailed(true);
      setError("成績已算出，但沒能儲存到你的帳號：" + (err instanceof Error ? err.message.replace(/。$/, "") : "未知錯誤") + "。請檢查網路後再按一次送出。");
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h2 className="text-lg font-bold">
        測驗（選做，不影響驗收完成）
        <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600">
          選做
        </span>
        {score != null && (
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600">
            測驗 {score}%
          </span>
        )}
      </h2>
      {quiz.map((q, qi) => {
        const chosen = answers[qi];
        return (
          <div key={qi} className="space-y-2 border-b pb-3 last:border-0">
            <p id={`quiz-q-${lesson.id}-${qi}`} className="text-sm font-medium">
              Q{qi + 1}. {q.question}
            </p>
            <div
              role="radiogroup"
              aria-labelledby={`quiz-q-${lesson.id}-${qi}`}
              className="flex flex-wrap gap-2"
            >
              {q.options.map((opt, oi) => {
                const isCorrect = quizPassed && oi === q.answer;
                const isWrong = submitted && oi === chosen && oi !== q.answer;
                const isSelected = !submitted && chosen === oi;
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={chosen === oi}
                    tabIndex={radioTabIndex(oi, chosen)}
                    ref={(el) => {
                      if (el) optionRefs.current.set(`${qi}-${oi}`, el);
                      else optionRefs.current.delete(`${qi}-${oi}`);
                    }}
                    disabled={submitted}
                    onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                    onKeyDown={(e) => {
                      const next = nextRadioIndex(e.key, oi, q.options.length);
                      if (next == null || submitted) return;
                      e.preventDefault();
                      setAnswers((prev) => ({ ...prev, [qi]: next }));
                      optionRefs.current.get(`${qi}-${next}`)?.focus();
                    }}
                    className={`min-h-11 rounded-xl border px-3 py-1.5 text-sm ${
                      isCorrect
                        ? "border-green-600 bg-green-100 text-green-800"
                        : isWrong
                          ? "border-red-600 bg-red-100 text-red-800"
                          : isSelected
                            ? "border-blue-600 bg-blue-100"
                            : ""
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {submitted &&
              (quizPassed ? (
                <p className="text-sm text-muted-foreground">
                  {chosen === q.answer ? "答對了！ " : "答錯了。"}
                  解析：{q.explanation}
                </p>
              ) : chosen === q.answer ? (
                <p className="text-sm text-green-700 dark:text-green-300">答對了。</p>
              ) : (
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  答錯了，先不公布答案。提示：{wrongAnswerHint(q)}
                </p>
              ))}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button"
          onClick={submit}
          disabled={unansweredCount > 0 || (submitted && !saveFailed)}
          className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          送出測驗成績
        </button>
        {!submitted && unansweredCount > 0 && (
          <span role="status" className="text-sm text-muted-foreground">
            還有 {unansweredCount} 題未作答，全部作答後才能送出。
          </span>
        )}
        {submitted && submittedScore != null && (
          <span role="status" className="text-sm text-muted-foreground">
            答對 {correctCount} / {quiz.length} 題，得分 {submittedScore} 分
          </span>
        )}
        {notice && (
          <span role="status" className="text-sm text-muted-foreground">{notice}</span>
        )}
        {submitted && (
          <button type="button"
            onClick={() => {
              // 重新作答隨機換一組新題目：避開上一整組，選項順序重新洗牌。
              setDrawnQuiz(
                redrawQuiz(
                  (lesson.quiz || []).map((q) => ({ ...q, answer: q.answerIndex })),
                  quiz,
                ),
              );
              setAnswers({});
              setSubmitted(false);
              setSubmittedScore(null);
              setNotice("");
              setError("");
              setSaveFailed(false);
            }}
            className="min-h-11 rounded-xl border px-4 py-2 text-sm"
          >
            換一組題目重試
          </button>
        )}
      </div>
      <SaveProgressBar
        track="programming"
        lessonId={lesson.id}
        profileId={profileId}
        snapshot={{ quiz: { drawn: quiz, answers } }}
        baseline={draftBaseline}
        initialSavedAt={draftSavedAt}
        label="儲存進度（測驗）"
        restoredNote={restoredNote}
      />
      <p className="text-xs text-muted-foreground">
        測驗是選做練習，不影響本課驗收完成；每次從題庫隨機抽 {quiz.length} 題，送出後要重新作答會隨機換一組新題目，答錯只給提示、不公布答案，通過（80%）後顯示完整解析，成績保留最高分，重試不會把已通過成績洗掉。{QUIZ_KEYBOARD_HINT}
      </p>
      {error && <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">{error}</p>}
    </section>
  );
}

// ---------- 階段一判題 ----------

interface JudgeProblem {
  id: string;
  title: string;
  difficulty: string;
  tags: string[];
  statement: string;
  inputSpec: string;
  outputSpec: string;
  constraints: string;
  samples: { input: string; output: string }[];
  testCount: number;
}

type JudgeResult = JudgeResultLike;

const JUDGE_STARTER = `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // 讀輸入（依題目輸入說明，順序與型別要對）：
        //   int n = sc.nextInt();       // 讀一個整數
        //   double x = sc.nextDouble(); // 讀一個小數
        //   String word = sc.next();    // 讀一個字串
        // 計算後印出答案：
        //   System.out.println(n);            // 印整數/字串並換行
        //   System.out.printf("%.2f\\n", x);  // 印小數到第 2 位（位數照題目）
    }
}
`;

// 判題課的 robot-code 保存格式：各題程式以標記行串接，管理頁可讀、進頁可還原。
const JUDGE_CODE_MARKER = "// ===== ";
function packJudgeCodes(problemIds: string[], codes: Record<string, string>): string {
  return problemIds
    .map((id) => `${JUDGE_CODE_MARKER}${id} =====\n${codes[id] || JUDGE_STARTER}`)
    .join("\n\n");
}
function unpackJudgeCodes(saved: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!saved) return out;
  const parts = saved.split(/^\/\/ ===== (\S+) =====$/m);
  // parts: [前置文字, id1, code1, id2, code2, ...]
  for (let i = 1; i + 1 < parts.length; i += 2) {
    out[parts[i]] = parts[i + 1].replace(/^\n/, "").replace(/\n+$/, "\n");
  }
  return out;
}

function JudgeProblemCard({
  problemId,
  index,
  code,
  hint,
  profileId,
  onCodeChange,
  onAcChange,
  onAttempt,
}: {
  problemId: string;
  index: number;
  code: string;
  hint?: string;
  profileId: string | null;
  onCodeChange: (code: string) => void;
  onAcChange: (problemId: string, ac: boolean) => void;
  onAttempt: (problemId: string, code: string, ac: boolean) => void;
}) {
  const [problem, setProblem] = useState<JudgeProblem | null>(null);
  const [ac, setAc] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [judging, setJudging] = useState(false);
  const [result, setResult] = useState<JudgeResult | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);

  const load = useCallback(() => {
    apiGet(`/api/oj/problems/${encodeURIComponent(problemId)}`)
      .then((data) => {
        const d = data as {
          problem: JudgeProblem;
          mySubmissions?: { verdict: string; code?: string }[];
        };
        setProblem(d.problem);
        setFailedAttempts((d.mySubmissions || []).filter((x) => x.verdict !== "AC").length);
        const isAc = (d.mySubmissions || []).some((x) => x.verdict === "AC");
        setAc(isAc);
        onAcChange(problemId, isAc);
      })
      .catch((err: Error) => setLoadError(err.message || "判題題目載入失敗。"));
    // onAcChange 由父層以 ref 穩定，僅依 problemId 載入。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemId]);
  useEffect(load, [load]);

  const submit = async () => {
    if (judging || !problem) return;
    setJudging(true);
    setResult(null);
    setSubmitError("");
    try {
      const data = (await apiPost("/api/oj/submit", { problemId, code })) as JudgeResult;
      setResult(data);
      if (data.verdict !== "AC") setFailedAttempts((n) => n + 1);
      const isAc = data.verdict === "AC" || ac;
      if (data.verdict === "AC") {
        setAc(true);
        onAcChange(problemId, true);
      }
      onAttempt(problemId, code, isAc);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "判題失敗，請稍後再試。");
    } finally {
      setJudging(false);
    }
  };

  return (
    <div className="rounded-2xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">
          題目 {index + 1}
          {problem ? `：${problem.title}` : ""}
        </h3>
        {problem && (
          <>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{problem.difficulty}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">
              共 {problem.testCount} 組測資
            </span>
          </>
        )}
        {ac && (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">
            已 AC
          </span>
        )}
      </div>
      {loadError && <div className="mt-2"><LoadError message={loadError} onRetry={() => { setLoadError(""); load(); }} /></div>}
      {!problem && !loadError && (
        <p role="status" aria-busy="true" className="mt-2 text-sm text-muted-foreground">判題題目載入中…</p>
      )}
      {problem && (
        <>
          <p className="mt-2 whitespace-pre-wrap text-sm">{problem.statement}</p>
          <p className="mt-2 text-sm">
            <span className="font-medium">輸入：</span>
            {problem.inputSpec}
          </p>
          <p className="mt-1 text-sm">
            <span className="font-medium">輸出：</span>
            {problem.outputSpec}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">限制：{problem.constraints}</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {problem.samples.map((s, i) => (
              <div key={i}>
                <p className="text-sm font-medium">範例輸入 {i + 1}</p>
                <pre tabIndex={0} role="group" aria-label={`範例輸入 ${i + 1}（可左右捲動）`} className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">
                  {s.input}
                </pre>
                <p className="mt-1 text-sm font-medium">範例輸出 {i + 1}</p>
                <pre tabIndex={0} role="group" aria-label={`範例輸出 ${i + 1}（可左右捲動）`} className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">
                  {s.output}
                </pre>
              </div>
            ))}
          </div>
        </>
      )}
      <label className="mt-3 block text-sm font-medium">
        判題程式（Java，class 名稱固定 Main，讀 stdin 印 stdout）
      </label>
      <div className="mt-1">
        <CodeEditor value={code} onChange={onCodeChange} onSubmit={() => void submit()} rows={12} label={`判題程式 ${problemId}`} resetKey={problemId} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button"
          onClick={() => void submit()}
          disabled={judging || !problem}
          className="min-h-11 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {judging ? "判題中（約 5–15 秒）…" : "送出判題"}
        </button>
        <span className="text-xs text-muted-foreground">送出間隔至少 10 秒，每日上限 100 次。編輯會自動儲存草稿。{SUBMIT_SHORTCUT_HINT}。</span>
        <button type="button"
          onClick={() => {
            if (window.confirm("還原範本會清掉這題目前的程式（草稿也會清除），確定嗎？")) {
              clearDraft(`judge:${problemId}`, profileId);
              onCodeChange(JUDGE_STARTER);
            }
          }}
          className="min-h-11 rounded-xl border px-3 py-1 text-sm"
        >
          還原範本
        </button>
        <AiDebugLink problemId={problemId} title={problem?.title} code={code} verdict={result?.verdict} />
      </div>
      <HintBox hint={hint} failedAttempts={failedAttempts} ac={ac} />
      {submitError && <p role="alert" className="mt-2 text-sm text-red-600">{submitError}</p>}
      {result && <JudgeResultPanel result={result} />}
      <SolutionUnlock problemId={problemId} failedAttempts={failedAttempts} ac={ac} />
    </div>
  );
}

function JudgeSection({
  lesson,
  profileId,
  record,
  onPassed,
}: {
  lesson: Lesson;
  profileId: string | null;
  record: RobotCodeRecord | null;
  onPassed: () => void;
}) {
  const problemIds = lesson.judgeProblemIds;
  const [codes, setCodes] = useState<Record<string, string>>(() => {
    const drafts: Record<string, string> = {};
    for (const id of problemIds) {
      const draft = loadDraft(`judge:${id}`, profileId);
      if (draft != null) drafts[id] = draft;
    }
    return drafts;
  });
  const [acMap, setAcMap] = useState<Record<string, boolean>>({});
  const [saveError, setSaveError] = useState("");
  const [draftBaseline, setDraftBaseline] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [restoredNote, setRestoredNote] = useState("");
  const restoredRef = useRef(false);
  const completionSentRef = useRef(false);
  const codesRef = useRef<Record<string, string>>({});
  codesRef.current = codes;
  const acRef = useRef<Record<string, boolean>>({});
  acRef.current = acMap;

  // 還原上次保存的各題程式（只還原一次，避免覆蓋編輯中內容）。
  useEffect(() => {
    if (restoredRef.current || !record) return;
    restoredRef.current = true;
    const saved = unpackJudgeCodes(record.code);
    if (Object.keys(saved).length > 0) {
      setCodes((prev) => ({ ...saved, ...prev }));
    }
    if (record.passed) completionSentRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record]);

  const saveAttempt = useCallback(
    async (nextCodes: Record<string, string>, allAc: boolean) => {
      if (!profileId) return;
      try {
        await putRobotCodeAttempt(lesson.id, packJudgeCodes(problemIds, nextCodes), allAc, {
          acProblems: problemIds.filter((id) => acRef.current[id]).length,
          totalProblems: problemIds.length,
        });
        setSaveError("");
        if (allAc) {
          await markLessonComplete(lesson.id, profileId);
          onPassed();
        }
      } catch (err) {
        setSaveError(
          "判題結果已顯示，但保存進度失敗：" + (err instanceof Error ? err.message : "未知錯誤"),
        );
      }
    },
    [lesson.id, problemIds, profileId, onPassed],
  );

  const handleAcChange = useCallback(
    (problemId: string, ac: boolean) => {
      setAcMap((prev) => {
        if (prev[problemId] === ac) return prev;
        const next = { ...prev, [problemId]: ac };
        // 進頁時發現全部已 AC（例如先前已完成）但紀錄尚未標記通過：補寫一次。
        if (
          problemIds.every((id) => next[id]) &&
          !completionSentRef.current &&
          profileId
        ) {
          completionSentRef.current = true;
          acRef.current = next;
          void saveAttempt(codesRef.current, true);
        }
        return next;
      });
    },
    [problemIds, profileId, saveAttempt],
  );

  const handleAttempt = useCallback(
    (problemId: string, code: string, ac: boolean) => {
      const nextCodes = { ...codesRef.current, [problemId]: code };
      const nextAc = { ...acRef.current, [problemId]: ac };
      acRef.current = nextAc;
      const allAc = problemIds.every((id) => nextAc[id]);
      if (allAc) completionSentRef.current = true;
      void saveAttempt(nextCodes, allAc);
    },
    [problemIds, saveAttempt],
  );

  // 載入已儲存進度（各題未完成程式）；本機草稿/編輯中內容優先，不覆蓋。
  useEffect(() => {
    let cancelled = false;
    setDraftBaseline(null);
    setDraftSavedAt(null);
    setRestoredNote("");
    if (!profileId) {
      setDraftBaseline(JSON.stringify({ judgeCodes: codesRef.current }));
      return;
    }
    fetchLessonDraft("programming", lesson.id)
      .then((draft) => {
        if (cancelled) return;
        const saved = draft?.payload?.judgeCodes as Record<string, string> | undefined;
        if (saved && typeof saved === "object") {
          const merged = { ...saved, ...codesRef.current };
          setCodes(merged);
          setDraftSavedAt(draft!.updatedAt);
          setDraftBaseline(JSON.stringify({ judgeCodes: merged }));
          setRestoredNote("已載入上次儲存的程式進度，可接著寫。");
        } else {
          setDraftBaseline(JSON.stringify({ judgeCodes: codesRef.current }));
        }
      })
      .catch(() => {
        if (!cancelled) setDraftBaseline(JSON.stringify({ judgeCodes: codesRef.current }));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, profileId]);

  const acCount = problemIds.filter((id) => acMap[id]).length;
  const allAc = acCount === problemIds.length;

  return (
    <section className="space-y-3">
      <div className="rounded-2xl border p-4">
        <h2 className="text-lg font-bold">驗收任務：判題</h2>
        <p className="mt-1 text-sm">{lesson.taskIntro}</p>
        <p className="mt-2 text-sm font-medium">
          驗收條件：本課 {problemIds.length} 題全部 AC 即完成本課。目前已 AC {acCount} /{" "}
          {problemIds.length} 題。
          {allAc && <span className="ml-2 font-bold text-green-700">全部通過，本課完成！</span>}
        </p>
        {allAc && lesson.number < LESSONS.length && LESSONS[lesson.number] && (
          <p className="mt-2">
            <Link
              to={`/learn/${LESSONS[lesson.number].id}`}
              className="font-medium text-blue-700 underline"
            >
              前往第 {lesson.number + 1} 課：{LESSONS[lesson.number].title} →
            </Link>
          </p>
        )}
        {!profileId && (
          <p className="mt-2 text-sm text-amber-700">
            請先建立帳號，判題與完成進度才會記在你的帳號上。
          </p>
        )}
        {saveError && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{saveError}</p>}
        <div className="mt-3">
          <SaveProgressBar
            track="programming"
            lessonId={lesson.id}
            profileId={profileId}
            snapshot={{ judgeCodes: codes }}
            baseline={draftBaseline}
            initialSavedAt={draftSavedAt}
            label="儲存進度（程式）"
            restoredNote={restoredNote}
          />
        </div>
      </div>
      {problemIds.map((id, i) => (
        <JudgeProblemCard
          key={id}
          problemId={id}
          index={i}
          code={codes[id] ?? JUDGE_STARTER}
          hint={lesson.judgeHints[id]}
          profileId={profileId}
          onCodeChange={(code) => {
            saveDraft(`judge:${id}`, profileId, code);
            setCodes((prev) => ({ ...prev, [id]: code }));
          }}
          onAcChange={handleAcChange}
          onAttempt={handleAttempt}
        />
      ))}
    </section>
  );
}

// ---------- 課 6-20 行為判題驗收 ----------

const FALLBACK_REASON_TEXT: Record<string, string> = {
  not_configured: "伺服器未設定",
  server_offline: "校內伺服器離線",
  rate_limited: "伺服器限流（5 秒一次），等幾秒再送出可走伺服器真編譯",
  unreachable: "伺服器連不上",
  server_error: "伺服器回應錯誤",
  bad_response: "伺服器回應格式異常",
  not_logged_in: "未登入練習",
};

function modeBadgeText(result: SimRunResult): string {
  if (result.mode === "server") return "伺服器真編譯";
  const reason = result.reason
    ? FALLBACK_REASON_TEXT[result.reason] || result.reason
    : "";
  return "瀏覽器備援" + (reason ? "（" + reason + "）" : "");
}

// 軌跡重播繪圖：沿用 robot-sim 場地風格（深綠場地、藍隊機器人、橘色車頭）。
// 座標為 harness 慣例（x 東、y 北、headingDeg 逆時針正），畫面 y 向下故翻轉。
function drawTrajectoryFrame(
  canvas: HTMLCanvasElement,
  trajectory: SimTrajectoryFrame[],
  index: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "#16261a";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40; x < w; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 40; y < h; y += 40) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  if (trajectory.length === 0) {
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("尚無軌跡（程式編譯失敗或未執行）", w / 2, h / 2);
    return;
  }
  let minX = -0.5;
  let maxX = 0.5;
  let minY = -0.5;
  let maxY = 0.5;
  for (const f of trajectory) {
    minX = Math.min(minX, f.x);
    maxX = Math.max(maxX, f.x);
    minY = Math.min(minY, f.y);
    maxY = Math.max(maxY, f.y);
  }
  const pad = 0.4;
  minX -= pad; maxX += pad; minY -= pad; maxY += pad;
  const top = 24;
  const bottom = h - 40;
  const scale = Math.min(
    (w - 60) / Math.max(0.1, maxX - minX),
    (bottom - top) / Math.max(0.1, maxY - minY),
  );
  const ox = 30 + ((w - 60) - scale * (maxX - minX)) / 2;
  const oy = top + ((bottom - top) - scale * (maxY - minY)) / 2;
  const px = (x: number) => ox + (x - minX) * scale;
  const py = (y: number) => oy + (maxY - y) * scale;
  // 全程軌跡（淡）與已播放軌跡（亮）。
  const drawPath = (upto: number, style: string, width: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    trajectory.slice(0, upto + 1).forEach((f, i) => {
      if (i === 0) ctx.moveTo(px(f.x), py(f.y));
      else ctx.lineTo(px(f.x), py(f.y));
    });
    ctx.stroke();
  };
  drawPath(trajectory.length - 1, "rgba(245, 166, 35, 0.25)", 2);
  drawPath(index, "rgba(245, 166, 35, 0.9)", 3);
  const frame = trajectory[Math.min(index, trajectory.length - 1)];
  const cx = px(frame.x);
  const cy = py(frame.y);
  const size = 44;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.beginPath();
  ctx.ellipse(3, 5, size * 0.62, size * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate((-frame.headingDeg * Math.PI) / 180);
  ctx.fillStyle = "#2563eb";
  ctx.fillRect(-size / 2, -size * 0.38, size, size * 0.76);
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(-size / 2 + 3, -size * 0.38 + 3, size - 6, size * 0.76 - 6);
  ctx.fillStyle = "#0a0a0a";
  const wx = size * 0.3;
  const wy = size * 0.34;
  ctx.fillRect(-wx - 5, -wy - 3, 10, 6);
  ctx.fillRect(wx - 5, -wy - 3, 10, 6);
  ctx.fillRect(-wx - 5, wy - 3, 10, 6);
  ctx.fillRect(wx - 5, wy - 3, 10, 6);
  ctx.fillStyle = "#f5a623";
  ctx.beginPath();
  ctx.moveTo(size / 2 - 2, 0);
  ctx.lineTo(size / 2 - 12, -6);
  ctx.lineTo(size / 2 - 12, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // 車上球數（黃球）。
  const balls = Math.max(0, Math.min(5, Math.round(frame.ballsStored)));
  for (let i = 0; i < balls; i++) {
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = "#a16207";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx - (balls - 1) * 11 + i * 22, cy + 34, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // HUD。
  ctx.fillStyle = "rgba(2, 6, 23, 0.80)";
  ctx.fillRect(0, h - 26, w, 26);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "13px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    "t " + frame.t.toFixed(1) + "s　位置 (" + frame.x.toFixed(2) + ", " +
      frame.y.toFixed(2) + ")　朝向 " + frame.headingDeg.toFixed(0) +
      "°　球 " + Math.round(frame.ballsStored) + "　轉速 " +
      Math.round(frame.rpm) + " RPM　tx " + frame.tx.toFixed(1) +
      "°　分數 " + Math.round(frame.score) +
      (frame.phase ? "　手動" : ""),
    12,
    h - 8,
  );
}

function SimTaskSection({
  lesson,
  task,
  profileId,
  record,
  onPassed,
}: {
  lesson: Lesson;
  task: RobotTask;
  profileId: string | null;
  record: RobotCodeRecord | null;
  onPassed: () => void;
}) {
  const starter = lesson.starter ?? HARNESS_STARTERS[lesson.id] ?? task.starter;
  const [code, setCode] = useState(starter);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SimRunResult | null>(null);
  const [saveError, setSaveError] = useState("");
  const [attempts, setAttempts] = useState<number | null>(null);
  const [failedRuns, setFailedRuns] = useState(0);
  const [legacyNotice, setLegacyNotice] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const restoredRef = useRef(false);
  const codeDirtyRef = useRef(false);
  const [draftBaseline, setDraftBaseline] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [restoredNote, setRestoredNote] = useState("");
  const codeRef = useRef(code);
  codeRef.current = code;

  // 換課重置；有未送出草稿先還原草稿（舊 calculate 版不還原，提示已改版）。
  useEffect(() => {
    restoredRef.current = false;
    codeDirtyRef.current = false;
    const draft = loadDraft(`lesson:${lesson.id}:sim`, profileId);
    if (draft != null && isLegacyCalculateCode(draft)) {
      setLegacyNotice(true);
      setCode(starter);
    } else {
      setLegacyNotice(false);
      setCode(draft ?? starter);
    }
    setError("");
    setResult(null);
    setSaveError("");
    setAttempts(null);
    setFailedRuns(0);
    setReplayIndex(0);
    setPlaying(false);
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task]);

  // 還原上次保存的程式與嘗試次數（學員已開始編輯就不覆蓋；
  // 舊 calculate 版保存程式不還原覆蓋新 starter，提示已改版）。
  useEffect(() => {
    if (!record || restoredRef.current) return;
    restoredRef.current = true;
    setAttempts(record.attempts);
    // 未通過時的既往嘗試次數視為失敗次數，讓分層提示延續解鎖進度。
    if (!record.passed) setFailedRuns((n) => Math.max(n, record.attempts));
    if (
      record.code &&
      !codeDirtyRef.current &&
      loadDraft(`lesson:${lesson.id}:sim`, profileId) == null
    ) {
      if (isLegacyCalculateCode(record.code)) {
        setLegacyNotice(true);
      } else {
        setCode(record.code);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record]);

  // 載入已儲存進度（未完成程式）；已開始編輯或有本機草稿就不覆蓋。
  useEffect(() => {
    let cancelled = false;
    setDraftBaseline(null);
    setDraftSavedAt(null);
    setRestoredNote("");
    if (!profileId) {
      setDraftBaseline(JSON.stringify({ simCode: codeRef.current }));
      return;
    }
    fetchLessonDraft("programming", lesson.id)
      .then((draft) => {
        if (cancelled) return;
        const saved = draft?.payload?.simCode;
        if (typeof saved === "string" && saved && !codeDirtyRef.current &&
            loadDraft(`lesson:${lesson.id}:sim`, profileId) == null) {
          setCode(saved);
          setDraftSavedAt(draft!.updatedAt);
          setDraftBaseline(JSON.stringify({ simCode: saved }));
          setRestoredNote("已載入上次儲存的程式進度，可接著寫。");
        } else {
          if (typeof saved === "string" && saved) setDraftSavedAt(draft!.updatedAt);
          setDraftBaseline(JSON.stringify({ simCode: codeRef.current }));
        }
      })
      .catch(() => {
        if (!cancelled) setDraftBaseline(JSON.stringify({ simCode: codeRef.current }));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, profileId]);

  // 畫布：有結果畫軌跡重播，否則畫情境初始畫面。
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (result) {
      drawTrajectoryFrame(canvas, result.trajectory || [], replayIndex);
    } else {
      const state = task.create();
      const ctx = canvas.getContext("2d");
      if (ctx) state.draw(ctx, canvas.width, canvas.height);
    }
  }, [task, result, replayIndex]);

  // 重播播放：約 0.8 倍速推進（每 50ms 前進 2 幀，幀距 20ms）。
  useEffect(() => {
    if (!playing || !result) return;
    const timer = setInterval(() => {
      setReplayIndex((prev) => {
        const last = (result.trajectory || []).length - 1;
        if (prev >= last) {
          setPlaying(false);
          return prev;
        }
        return Math.min(last, prev + 2);
      });
    }, 50);
    return () => clearInterval(timer);
  }, [playing, result]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
    setPlaying(false);
  }, []);

  const reset = () => {
    stop();
    setError("");
    setResult(null);
    setReplayIndex(0);
  };

  const saveAttempt = async (
    submittedCode: string,
    passed: boolean,
    metrics?: Record<string, number>,
  ) => {
    if (!profileId) return;
    try {
      const saved = await putRobotCodeAttempt(
        lesson.id,
        submittedCode,
        passed,
        metrics || null,
      );
      if (saved) setAttempts(saved.attempts);
      setSaveError("");
      if (passed) {
        await markLessonComplete(lesson.id, profileId);
        onPassed();
      }
    } catch (err) {
      setSaveError(
        "驗收結果已顯示，但保存進度失敗：" + (err instanceof Error ? err.message : "未知錯誤"),
      );
    }
  };

  const run = async () => {
    if (running) return;
    const submittedCode = code;
    setError("");
    setResult(null);
    setSaveError("");
    setPlaying(false);
    setReplayIndex(0);
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let simResult: SimRunResult | null = null;
      if (profileId) {
        // 先打伺服器真編譯；mode fallback（未設定/限流/連不上）改走備援。
        // Worker 回 ok:false 時 apiPost 會丟 ApiError，data 帶 mode 形狀。
        try {
          const data = (await apiPost("/api/sim/run", {
            lessonId: lesson.id,
            code: submittedCode,
          })) as SimRunResult;
          if (data.mode === "server") simResult = data;
          else if (data.mode === "fallback") {
            simResult = await runHarnessFallback(task, submittedCode, {
              signal: controller.signal,
              reason: data.reason,
            });
          }
        } catch (err) {
          const data =
            err instanceof ApiError
              ? (err.data as SimRunResult | null)
              : null;
          if (data && data.mode === "server") {
            simResult = data;
          } else if (data && data.mode === "fallback") {
            simResult = await runHarnessFallback(task, submittedCode, {
              signal: controller.signal,
              reason: data.reason,
            });
          } else {
            throw err;
          }
        }
      } else {
        simResult = await runHarnessFallback(task, submittedCode, {
          signal: controller.signal,
          reason: "not_logged_in",
        });
      }
      if (!simResult) throw new Error("驗收回應格式異常，請稍後再試。");
      if (controller.signal.aborted) return;
      setResult(simResult);
      if (!simResult.passed) setFailedRuns((n) => n + 1);
      setReplayIndex(0);
      void saveAttempt(submittedCode, Boolean(simResult.passed), simResult.metrics);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      const msg = err instanceof Error ? err.message : "驗收失敗，請稍後再試。";
      setError(msg);
      void saveAttempt(submittedCode, false);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRunning(false);
    }
  };

  const trajectory = result?.trajectory || [];
  const dashboardEntries = result
    ? Object.entries(result.dashboard || {})
    : [];

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">驗收任務：寫子系統程式控制機器人</h2>
        {record?.passed && (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">
            已通過驗收
          </span>
        )}
        {attempts != null && attempts > 0 && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            已嘗試 {attempts} 次
          </span>
        )}
        {result && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-bold ${
              result.mode === "server"
                ? "bg-blue-100 text-blue-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {modeBadgeText(result)}
          </span>
        )}
      </div>
      <p className="text-sm">{lesson.taskIntro}</p>
      {legacyNotice && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          驗收已改版：現在寫 WPILib 風格子系統程式（periodic()），方向慣例照真機。
          你之前的 calculate 版程式未還原覆蓋新範本，請照下方 starter 重新完成；
          舊版通過紀錄保留。
        </p>
      )}
      <div className="rounded-lg bg-slate-50 p-3 text-sm">
        <p className="font-medium">驗收條件</p>
        <p className="mt-1">{lesson.task?.goal ?? task.goal}</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-slate-600">
          {(lesson.task?.apiDoc ?? task.apiDoc).map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          誠實說明：驗收用的是 harness stub（教學用假 WPILib/REV API），不是真
          WPILib；寫法與方向慣例照真機（gyro 逆時針正、arcadeDrive zRotation
          正值向左、搖桿上推為負），程式可匯出真 WPILib 專案，上實機仍需調整
          CAN ID、馬達與感測器接線。送出優先走伺服器真編譯；伺服器不可用時
          改走瀏覽器備援（只支援 starter 形狀的子集，不支援陣列/泛型等寫法），
          模式會以徽章明示。
        </p>
      </div>

      <canvas
        role="img"
        aria-label="機器人模擬軌跡畫布"
        ref={canvasRef}
        width={640}
        height={360}
        className="w-full rounded-lg border bg-slate-900"
      />
      {result && trajectory.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button"
            onClick={() => {
              if (!playing && replayIndex >= trajectory.length - 1) {
                setReplayIndex(0);
              }
              setPlaying(!playing);
            }}
            className="min-h-11 rounded-xl border px-3 py-1 text-sm"
          >
            {playing ? "暫停重播" : "播放重播"}
          </button>
          <input
            type="range"
            min={0}
            max={trajectory.length - 1}
            value={replayIndex}
            onChange={(e) => {
              setPlaying(false);
              setReplayIndex(Number(e.target.value));
            }}
            aria-label="軌跡重播進度"
            aria-valuetext={`第 ${replayIndex + 1} 幀，共 ${trajectory.length} 幀`}
            className="h-11 min-w-40 flex-1 accent-blue-600"
          />
          <span className="text-xs text-muted-foreground">
            軌跡 {replayIndex + 1} / {trajectory.length} 幀
          </span>
        </div>
      )}

      <label className="block text-sm font-medium">
        你的子系統程式（WPILib 風格 Java，邏輯寫在 periodic()）
      </label>
      <CodeEditor
        value={code}
        onChange={(v) => {
          codeDirtyRef.current = true;
          saveDraft(`lesson:${lesson.id}:sim`, profileId, v);
          setCode(v);
        }}
        rows={22}
        label="子系統程式編輯器"
        onSubmit={() => void run()}
        resetKey={lesson.id}
      />
      <SaveProgressBar
        track="programming"
        lessonId={lesson.id}
        profileId={profileId}
        snapshot={{ simCode: code }}
        baseline={draftBaseline}
        initialSavedAt={draftSavedAt}
        label="儲存進度（程式）"
        restoredNote={restoredNote}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button"
          onClick={run}
          disabled={running}
          className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {running ? "驗收中…" : "送出驗收"}
        </button>
        <button type="button"
          onClick={stop}
          disabled={!running}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm disabled:opacity-50"
        >
          停止
        </button>
        <button type="button" onClick={reset} className="min-h-11 rounded-xl border px-4 py-2 text-sm">
          重置結果
        </button>
        <button type="button"
          onClick={() => {
            if (window.confirm("還原範本會清掉目前編輯的程式（草稿也會清除），確定嗎？")) {
              codeDirtyRef.current = true;
              clearDraft(`lesson:${lesson.id}:sim`, profileId);
              setLegacyNotice(false);
              setCode(starter);
            }
          }}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm"
        >
          還原範本
        </button>
        <span className="text-xs text-muted-foreground">編輯會自動儲存草稿，重新整理不會消失。{SUBMIT_SHORTCUT_HINT}。</span>
        {!profileId && (
          <span className="text-xs text-amber-700">
            未登入可練習（瀏覽器備援），但驗收結果不會保存；請先建立帳號。
          </span>
        )}
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
      {saveError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{saveError}</p>}
      {result && (
        <div
          role="status"
          aria-live="polite"
          className={`space-y-2 rounded-lg p-3 text-sm ${
            result.passed ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"
          }`}
        >
          <p className="font-medium">
            {result.passed ? "通過驗收！" : "未通過。"}
            {result.message}
            <span className="ml-2 rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold">
              {modeBadgeText(result)}
            </span>
          </p>
          {result.metrics && Object.keys(result.metrics).length > 0 && (
            <p>表現：{formatMetrics(result.metrics)}</p>
          )}
          {result.assertions && result.assertions.length > 0 && (
            <p className="font-medium">
              驗收項通過 {result.assertions.filter((a) => a.passed).length} /{" "}
              {result.assertions.length}
              {!result.passed && "（先修下方 ✗ 的項目）"}
            </p>
          )}
          {result.assertions && result.assertions.length > 0 && (
            <ul className="space-y-1">
              {[...result.assertions]
                .sort((a, b) => Number(a.passed) - Number(b.passed))
                .map((a, i) => (
                <li key={i} className={a.passed ? "" : "font-medium"}>
                  {a.passed ? "✓" : "✗"} {a.name}
                  <span className="text-slate-600"> — {a.detail}</span>
                </li>
                ))}
            </ul>
          )}
          {!result.passed && !result.compileError && (
            <div className="rounded-lg bg-white/60 p-3 text-slate-700">
              <p className="font-medium">下一步這樣調：</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {explainBehaviorFailure(
                  result.message,
                  (result.assertions || []).filter((a) => !a.passed).map((a) => a.name),
                ).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          )}
          {result.compileError && <ErrorExplanationBox raw={result.compileError} />}
          {result.passed && lesson.number < LESSONS.length && (
            <p>
              <Link
                to={`/learn/${LESSONS[lesson.number]?.id}`}
                className="font-medium text-blue-700 underline"
              >
                前往第 {lesson.number + 1} 課 →
              </Link>
            </p>
          )}
          <details className="rounded-lg border bg-white/60 p-3 text-slate-700">
            <summary className="flex min-h-11 cursor-pointer items-center font-medium">除錯面板</summary>
            {result.compileError && (
              <div className="mt-2">
                <p className="font-medium text-red-700">編譯錯誤</p>
                <pre tabIndex={0} role="group" aria-label="編譯錯誤訊息（可捲動）" className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">
                  {result.compileError}
                </pre>
              </div>
            )}
            {dashboardEntries.length > 0 && (
              <div className="mt-2">
                <p className="font-medium">Dashboard 數值</p>
                <ul className="mt-1 grid gap-x-4 sm:grid-cols-2">
                  {dashboardEntries.map(([k, v]) => (
                    <li key={k} className="font-mono text-xs">
                      {k} = {typeof v === "number" ? Number(v.toFixed(4)) : String(v)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.log && result.log.length > 0 && (
              <div className="mt-2">
                <p className="font-medium">程式輸出（log）</p>
                <pre tabIndex={0} role="group" aria-label="程式輸出 log（可捲動）" className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">
                  {result.log.join("\n")}
                </pre>
              </div>
            )}
            {!result.compileError &&
              dashboardEntries.length === 0 &&
              (!result.log || result.log.length === 0) && (
                <p className="mt-2 text-slate-500">
                  無編譯錯誤、Dashboard 數值與程式輸出。用 SmartDashboard.putNumber
                  或 System.out.println 可以在這裡看到除錯資訊。
                </p>
              )}
          </details>
        </div>
      )}
      <HintBox
        hint={lesson.task?.hint ?? task.hint}
        goal={lesson.task?.goal ?? task.goal}
        failedAttempts={failedRuns}
        ac={Boolean(record?.passed) || Boolean(result?.passed)}
      />
      <div>
        <AiDebugLink
          problemId={`第 ${lesson.number} 課模擬驗收`}
          title={lesson.title}
          code={code}
        />
      </div>
    </section>
  );
}

// ---------- 課 20 匯出完整 WPILib 專案 ----------

function ExportSection({ profileId, studentName }: { profileId: string | null; studentName?: string }) {
  const { edition } = useCourseState();
  const exportEdition = edition === "2027" ? "2027" : "2026";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doneCount, setDoneCount] = useState<number | null>(null);
  const [passedIds, setPassedIds] = useState<Set<string> | null>(null);
  const [selection, setSelection] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(EXPORT_BLOCKS.map((b) => [b.id, b.defaultOn])),
  );
  const [verifyNote, setVerifyNote] = useState("");
  const toggleBlock = (id: string) => {
    setSelection((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      const block = EXPORT_BLOCKS.find((b) => b.id === id);
      if (block?.group && next[id]) {
        for (const other of EXPORT_BLOCKS) {
          if (other.group === block.group && other.id !== id) next[other.id] = false;
        }
      }
      return next;
    });
  };

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    fetchMyRobotCode()
      .then((summary) => {
        if (cancelled) return;
        const passed = new Set(
          WPILIB_LESSON_ORDER.filter((id) => summary.byLesson[id]?.passedCode),
        );
        setPassedIds(passed);
        setDoneCount(passed.size);
      })
      .catch(() => {
        // 讀不到不擋匯出按鈕，按下時再報錯。
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const download = async () => {
    if (!profileId) {
      setError("請先建立帳號並登入，才能匯出你通過驗收的程式。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const summary = await fetchMyRobotCode();
      const codes: Record<string, string> = {};
      summary.records.forEach((r) => {
        if (r.passedCode) codes[r.lessonId] = r.passedCode;
      });
      setPassedIds(new Set(WPILIB_LESSON_ORDER.filter((id) => codes[id])));
      setDoneCount(WPILIB_LESSON_ORDER.filter((id) => codes[id]).length);
      // 編譯驗證：勾選部件的每課通過程式先做轉換編譯檢查。
      const selected = selectedBlockCodes(selection, codes);
      const compileIssues: string[] = [];
      for (const [lessonId, code] of Object.entries(selected)) {
        try {
          transpileHarnessJava(code);
        } catch (e) {
          compileIssues.push(lessonId + "：" + (e instanceof Error ? e.message : "編譯檢查失敗"));
        }
      }
      if (compileIssues.length > 0) {
        setError("編譯驗證未通過，已取消下載：" + compileIssues.join("；"));
        return;
      }
      const issues = downloadBlockProject(selection, codes, studentName, exportEdition);
      if (issues.length > 0) {
        setError("組裝驗證未通過，已取消下載：" + issues.join("；"));
        return;
      }
      setVerifyNote("組裝驗證通過（編譯檢查、重複 CAN、重複類別），已下載 zip。");
    } catch (err) {
      setError("匯出失敗：" + (err instanceof Error ? err.message.replace(/。$/, "") : "未知錯誤") + "。請檢查網路後稍後再試。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h2 className="text-lg font-bold">匯出你的完整 WPILib 專案</h2>
      <p className="text-sm">
        把第 6–24 課通過驗收的子系統程式依勾選部件組裝成完整
        {exportEdition === "2027"
          ? " WPILib 2027 alpha 專案（Systemcore / Java 25 / org.wpilib，alpha 結構標示、以正式版為準）"
          : " WPILib 2026 專案"}
        （build.gradle、settings.gradle、vendordeps、Main / Robot /
        RobotContainer / subsystems/*），下載成 zip。同名類別以最後一課版本為
        正式檔、較早版本保存在 docs/student-history/；尚未通過的課以骨架標示，
        完成後重新匯出即可補上。上實機前請依 zip 內的 README-實機調整.md
        調整 CAN ID、馬達型號、感測器接線、陀螺儀與 Limelight 名稱。
        {doneCount != null &&
          ` 目前已通過 ${doneCount} / ${WPILIB_LESSON_ORDER.length} 課模擬驗收。`}
      </p>
      {passedIds && (() => {
        const readiness = exportReadiness(WPILIB_LESSON_ORDER, LESSONS, passedIds);
        return (
          <div className="space-y-2 rounded-xl border bg-slate-50 p-3 text-sm">
            <p className="font-medium">
              匯出前檢查：已累積 {readiness.readyCount} / {readiness.total} 課
              {readiness.complete ? "，全部完成，可以匯出完整專案。" : "，未完成課會以骨架匯出（可先匯出、之後補上重匯）。"}
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${Math.round((readiness.readyCount / readiness.total) * 100)}%` }}
              />
            </div>
            {readiness.missing.length > 0 && (
              <p>
                尚未通過：
                {readiness.missing.map((l, i) => (
                  <span key={l.id}>
                    {i > 0 && "、"}
                    <Link to={`/learn/${l.id}`} className="text-blue-600 underline">
                      第 {l.number} 課 {l.title}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            <p className="font-medium">上實機前硬體檢查：</p>
            <ul className="list-disc space-y-0.5 pl-5 text-slate-600">
              {readiness.hardwareReminders.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        );
      })()}
      <fieldset className="space-y-1.5 rounded-xl border p-3">
        <legend className="px-1 text-sm font-medium">積木式組裝：勾選最終內容（各部件選自己通過的版本）</legend>
        {EXPORT_BLOCKS.map((block) => {
          const passedCount = passedIds
            ? block.lessonIds.filter((id) => passedIds.has(id)).length
            : null;
          return (
            <label key={block.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(selection[block.id])}
                onChange={() => toggleBlock(block.id)}
                className="h-5 w-5"
              />
              <span>
                {block.label}
                {block.group === "shooter" && "（固定/砲塔擇一）"}
                {passedCount != null && ` — 已通過 ${passedCount}/${block.lessonIds.length} 課`}
              </span>
            </label>
          );
        })}
        <p className="text-xs text-slate-500">
          未勾選部件不產生檔案與實例，不會硬體衝突；下載前自動編譯驗證與重複 CAN 檢查，衝突會擋下並說明。
        </p>
      </fieldset>
      {verifyNote && <p className="text-sm text-emerald-700 dark:text-emerald-400">{verifyNote}</p>}
      <button type="button"
        onClick={download}
        disabled={busy}
        className="min-h-11 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? "匯出中…" : "下載 WPILib 專案 (.zip)"}
      </button>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </section>
  );
}

// ---------- 課程頁 ----------

export default function LessonPage() {
  const courseState = useCourseState(); // D1 課程內容載入後重繪（種子先行、內容覆蓋）
  const edition = courseState.edition === "2027" ? "2027" : "2026";
  const { lessonId } = useParams<{ lessonId: string }>();
  const { profile } = useProfile();
  const lesson = lessonId ? getLesson(lessonId) : null;

  // 分頁標題帶課程名（WCAG 2.4.2）；找不到課時也明示，不留泛稱。
  useEffect(() => {
    if (!lessonId) return;
    const path = `/learn/${lessonId}`;
    setDetailTitle(
      path,
      lesson
        ? detailTitle(lesson.title, "程式主線")
        : detailTitle("找不到這堂課", "程式主線"),
    );
    return () => setDetailTitle(path, null);
  }, [lessonId, lesson?.title]); // eslint-disable-line react-hooks/exhaustive-deps
  const [record, setRecord] = useState<RobotCodeRecord | null>(null);
  const [recordLoaded, setRecordLoaded] = useState(false);
  const [passedNow, setPassedNow] = useState(false);

  const reloadRecord = useCallback(() => {
    if (!profile || !lesson) return;
    fetchMyRobotCode()
      .then((summary) => {
        setRecord(summary.byLesson[lesson.id] || null);
        setRecordLoaded(true);
      })
      .catch(() => {
        setRecordLoaded(true);
      });
  }, [profile, lesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setRecord(null);
    setRecordLoaded(false);
    setPassedNow(false);
    reloadRecord();
  }, [reloadRecord]);

  const handlePassed = useCallback(() => {
    setPassedNow(true);
    reloadRecord();
  }, [reloadRecord]);

  // 觀念課完成判定（2026-12-19 拆課）：小關卡全過寫進度 API
  // （completed=true），不寫 robot_code、不影響 passed_code 與匯出。
  const [conceptDone, setConceptDone] = useState(false);
  const [bodyTab, setBodyTab] = useState<"interactive" | "officer">("interactive");
  useEffect(() => {
    setConceptDone(false);
    setBodyTab("interactive");
    if (!profile || !lesson || lesson.kind !== "concept") return;
    let cancelled = false;
    apiGet(`/api/progress?profileId=${encodeURIComponent(profile.id)}`)
      .then((data: unknown) => {
        if (cancelled) return;
        const rows =
          (data as { progress?: Array<{ lesson_id: string; completed: number }> })
            .progress || [];
        if (rows.some((r) => r.lesson_id === lesson.id && r.completed === 1))
          setConceptDone(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [profile?.id, lesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // 小關卡部分進度回報（2026-12-20）：變化時 debounce 1 秒寫入，
  // 全過立即寫；同值不重送。只記錄卡點，不影響完成判定/passed_code。
  const miniTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const miniSentRef = useRef("");
  useEffect(() => {
    miniSentRef.current = "";
    return () => {
      if (miniTimerRef.current) clearTimeout(miniTimerRef.current);
    };
  }, [lesson?.id]);
  const reportMiniProgress = useCallback(
    (doneCount: number, total: number) => {
      if (!profile || !lesson || total <= 0) return;
      const key = `${lesson.id}:${doneCount}/${total}`;
      if (miniSentRef.current === key) return;
      const send = () => {
        miniSentRef.current = key;
        apiPost("/api/progress", {
          lessonId: lesson.id,
          profileId: profile.id,
          miniDone: doneCount,
          miniTotal: total,
        }).catch(() => {
          // 部分進度寫入失敗不擋上課；下次進度變化會再寫。
          if (miniSentRef.current === key) miniSentRef.current = "";
        });
      };
      if (miniTimerRef.current) clearTimeout(miniTimerRef.current);
      if (doneCount >= total) send();
      else miniTimerRef.current = setTimeout(send, 1000);
    },
    [profile?.id, lesson?.id], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // 小關卡作答紀錄（2026-12-20）：每次作答即回報，幹部看答錯內容與嘗試紀錄。
  // fire-and-forget，失敗不擋上課；本人寫入（Worker 以 caller 綁定）。
  const reportMiniAttempt = useCallback(
    (report: MiniAttemptReport) => {
      if (!profile || !lesson) return;
      apiPost("/api/mini-attempts", { lessonId: lesson.id, ...report }).catch(() => {});
    },
    [profile?.id, lesson?.id], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const handleConceptDone = useCallback(() => {
    setConceptDone(true);
    if (!profile || !lesson) return;
    apiPost("/api/progress", {
      lessonId: lesson.id,
      profileId: profile.id,
      completed: true,
      quizScore: 100,
    }).catch(() => {
      // 進度寫入失敗不擋上課；下次完成小關卡會再寫。
    });
  }, [profile?.id, lesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lesson) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-4">
        <h1 className="text-2xl font-bold">找不到這堂課</h1>
        <Link to="/learn" className="text-blue-600 underline">
          ← 回課程總覽
        </Link>
      </div>
    );
  }

  const stage = getStage(lesson.stageId);
  const task = ROBOT_TASKS[lesson.id] as RobotTask | undefined;
  const isJudgeLesson = lesson.judgeProblemIds.length > 0;
  const isConceptLesson = lesson.kind === "concept";
  const InteractiveLesson = getInteractiveLesson(lesson.id);
  // 幹部編輯版判定：D1 已發布課文與種子不同才顯示切換頁籤，
  // 幹部內容不被互動版破壞；相同（或觀念課無種子課文）只顯示互動版。
  const seedBody = SEED_LESSON_BODIES[lesson.id];
  const officerEdited =
    Boolean(InteractiveLesson) &&
    Boolean(seedBody) &&
    lessonMarkdown(lesson).trim() !== legacyLessonToMarkdown(seedBody).trim();
  const passed = isConceptLesson
    ? conceptDone
    : passedNow || Boolean(record?.passed);
  const prev = LESSONS[lesson.number - 2];
  const next = LESSONS[lesson.number];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <Link to="/learn" className="text-sm text-blue-600 underline">
        ← 回課程總覽
      </Link>
      <div>
        <p className="text-sm text-muted-foreground">{stage?.title}</p>
        <h1 className="text-2xl font-bold">
          第 {lesson.number} 課：{lesson.title}
        </h1>
        <p className="text-sm text-muted-foreground">{lesson.summary}</p>
        {passed && (
          <span className="mt-2 inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">
            {isConceptLesson ? "已完成本課小關卡" : "已通過本課驗收"}
          </span>
        )}
      </div>

      <section className="space-y-1 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm">
        <p>
          <span className="font-bold">學習目標：</span>
          {lesson.summary}
        </p>
        <p>
          <span className="font-bold">驗收標準：</span>
          {isConceptLesson
            ? "互動小關卡全部完成即完成本課（不寫 passed_code，不影響匯出）。"
            : isJudgeLesson
              ? `判題 ${lesson.judgeProblemIds.length} 題全部 AC（行為判定、測資全過才算）。`
              : task
                ? (lesson.task?.goal ?? task.goal)
                : lesson.taskIntro}
        </p>
        <p className="text-slate-600">
          {prev
            ? `上一課：第 ${prev.number} 課「${prev.title}」的成果會在這課繼續用。`
            : "這是第一課，從這裡開始組裝你的機器人。"}
          {next
            ? ` 通過後接著：第 ${next.number} 課「${next.title}」。`
            : " 這是最後一課，通過後匯出完整 WPILib 專案。"}
        </p>
      </section>

      {!profile && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          請先建立帳號，驗收進度與程式才會記在你的帳號上。
          <Link to="/account" className="ml-2 font-medium text-blue-600 underline">
            前往建立帳號
          </Link>
        </div>
      )}

      {InteractiveLesson ? (
        <div className="space-y-3">
          {officerEdited && (
            <div
              role="tablist"
              aria-label="課文版本"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={bodyTab === "interactive"}
                onClick={() => setBodyTab("interactive")}
                className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-medium ${
                  bodyTab === "interactive" ? "border-primary bg-primary/10" : ""
                }`}
              >
                互動版
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={bodyTab === "officer"}
                onClick={() => setBodyTab("officer")}
                className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-medium ${
                  bodyTab === "officer" ? "border-primary bg-primary/10" : ""
                }`}
              >
                幹部編輯版
              </button>
              <span className="self-center text-xs text-muted-foreground">
                幹部在後台編輯過的課文保留在「幹部編輯版」，不會被互動版覆蓋。
              </span>
            </div>
          )}
          {officerEdited && bodyTab === "officer" ? (
            <section className="rounded-2xl border p-4">
              <LessonMarkdownView source={lessonMarkdown(lesson)} />
            </section>
          ) : (
            <Suspense
              fallback={
                <p role="status" className="rounded-2xl border p-4 text-sm">
                  互動課文載入中…
                </p>
              }
            >
              <MiniProgressContext.Provider value={reportMiniProgress}>
                <MiniAttemptContext.Provider value={reportMiniAttempt}>
                  <InteractiveLesson
                    key={lesson.id}
                    edition={edition}
                    onAllChallengesDone={
                      isConceptLesson ? handleConceptDone : undefined
                    }
                  />
                </MiniAttemptContext.Provider>
              </MiniProgressContext.Provider>
            </Suspense>
          )}
        </div>
      ) : (
        <section className="rounded-2xl border p-4">
          <LessonMarkdownView source={lessonMarkdown(lesson)} />
        </section>
      )}

      {isConceptLesson ? (
        <section className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">本課完成方式</h2>
          <p className="text-sm">
            {lesson.taskIntro}
            {conceptDone
              ? " 你已完成全部小關卡，本課完成。"
              : " 完成上方全部小關卡即完成本課，進度會記在你的帳號上。"}
          </p>
          {next && (
            <Link
              to={`/learn/${next.id}`}
              className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
            >
              前往下一課：第 {next.number} 課：{next.title} →
            </Link>
          )}
        </section>
      ) : isJudgeLesson ? (
        <JudgeSection
          lesson={lesson}
          profileId={profile?.id || null}
          record={recordLoaded ? record : null}
          onPassed={handlePassed}
        />
      ) : task ? (
        <SimTaskSection
          lesson={lesson}
          task={task}
          profileId={profile?.id || null}
          record={recordLoaded ? record : null}
          onPassed={handlePassed}
        />
      ) : (
        <section className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">驗收任務</h2>
          <p className="text-sm">{lesson.taskIntro}</p>
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            本課模擬任務準備中，敬請期待。先讀完上面的概念與測驗，任務開放後再回來驗收。
          </p>
        </section>
      )}

      {WPILIB_LESSON_ORDER.indexOf(lesson.id) >= 15 && (
        <ExportSection profileId={profile?.id || null} studentName={profile?.name} />
      )}

      <QuizSection lesson={lesson} profileId={profile?.id || null} />

      <nav aria-label="課程上下課導覽" className="flex flex-wrap items-center justify-between gap-2">
        {prev ? (
          <Link to={`/learn/${prev.id}`} className="min-h-11 rounded-xl border px-4 py-2 text-sm">
            ← <span className="sr-only">上一課：</span>第 {prev.number} 課：{prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            to={`/learn/${next.id}`}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            <span className="sr-only">下一課：</span>第 {next.number} 課：{next.title} →
          </Link>
        )}
      </nav>
    </div>
  );
}
