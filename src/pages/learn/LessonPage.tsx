// 單一課程（實戰主線）：概念 content/details、測驗、驗收任務卡。
// 課 1-5 判題驗收（rb- 題，全部 AC 完成該課）；課 6-20 模擬驗收
// （學員 Java 子集 calculate 經 Worker 隔離執行，每 20ms tick 驅動 robot-sim 任務）。
// 每次驗收嘗試 PUT /api/robot-code，通過再 POST /api/progress completed=true；
// 進頁載入自己的 robot-code 還原程式與通過徽章。課 20 可匯出 Robot.java。
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getLesson, getStage, LESSONS, type Lesson } from "../../data/robot-course";
import { ROBOT_TASKS, type RobotSimState, type RobotTask } from "../../lib/robot-sim";
import { StudentCodeRunner, transpileStudentJava } from "../../lib/sim-code";
import { buildRobotExport, ROBOT_EXPORT_LESSONS } from "../../lib/robot-export";
import {
  fetchMyRobotCode,
  formatMetrics,
  markLessonComplete,
  putRobotCodeAttempt,
  type RobotCodeRecord,
} from "../../lib/robot-code-api";
import { scoreQuiz } from "../../lib/teaching";
import {
  AiDebugLink,
  HintBox,
  JudgeResultPanel,
  SolutionUnlock,
  type JudgeResultLike,
} from "../../components/judge-help";
import { clearDraft, loadDraft, saveDraft } from "../../lib/code-draft";
import { apiGet, apiPost } from "../../lib/api";
import { useProfile } from "../../context/ProfileContext";

const DETAIL_KINDS: Record<string, string> = {
  concept: "概念",
  why: "為什麼這樣設計",
  steps: "步驟拆解",
  table: "對照表",
  mistake: "常見錯誤",
  tip: "小提醒",
};

// ---------- 共用程式編輯器（等寬、Tab 縮排） ----------

function CodeEditor({
  value,
  onChange,
  rows = 16,
  label,
  readOnly = false,
}: {
  value: string;
  onChange?: (v: string) => void;
  rows?: number;
  label: string;
  readOnly?: boolean;
}) {
  return (
    <textarea
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange?.(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Tab" && !readOnly && onChange) {
          e.preventDefault();
          const el = e.currentTarget;
          const { selectionStart, selectionEnd } = el;
          const next = value.slice(0, selectionStart) + "  " + value.slice(selectionEnd);
          onChange(next);
          requestAnimationFrame(() => {
            el.selectionStart = el.selectionEnd = selectionStart + 2;
          });
        }
      }}
      spellCheck={false}
      rows={rows}
      aria-label={label}
      className="w-full rounded-lg border bg-slate-900 p-3 font-mono text-sm text-slate-100"
    />
  );
}

// ---------- 測驗 ----------

function QuizSection({ lesson, profileId }: { lesson: Lesson; profileId: string | null }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [error, setError] = useState("");
  const quiz = lesson.quiz || [];

  useEffect(() => {
    setAnswers({});
    setSubmitted(false);
    setScore(null);
    setError("");
    if (!profileId) return;
    let cancelled = false;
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

  if (quiz.length === 0) return null;
  const correctCount = submitted
    ? quiz.filter((q, qi) => answers[qi] === q.answerIndex).length
    : 0;

  const submit = async () => {
    const s = scoreQuiz(lesson, answers);
    setScore(s);
    setSubmitted(true);
    setError("");
    if (!profileId) {
      setError("未登入，成績只存在本頁，不會記到帳號上。");
      return;
    }
    try {
      // 不傳 completed，避免覆蓋驗收完成狀態（worker 未傳欄位保留原值）。
      await apiPost("/api/progress", { lessonId: lesson.id, profileId, quizScore: s });
    } catch (err) {
      setError("成績已算出，但寫入後端失敗：" + (err instanceof Error ? err.message : "未知錯誤"));
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h3 className="text-lg font-bold">
        測驗（選做，不影響驗收完成）
        <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600">
          選做
        </span>
        {score != null && (
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600">
            測驗 {score}%
          </span>
        )}
      </h3>
      {quiz.map((q, qi) => {
        const chosen = answers[qi];
        return (
          <div key={qi} className="space-y-2 border-b pb-3 last:border-0">
            <p className="text-sm font-medium">
              Q{qi + 1}. {q.question}
            </p>
            <div className="flex flex-wrap gap-2">
              {q.options.map((opt, oi) => {
                const isCorrect = submitted && oi === q.answerIndex;
                const isWrong = submitted && oi === chosen && oi !== q.answerIndex;
                const isSelected = !submitted && chosen === oi;
                return (
                  <button
                    key={oi}
                    disabled={submitted}
                    onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                    className={`rounded-xl border px-3 py-1.5 text-sm ${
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
            {submitted && (
              <p className="text-sm text-muted-foreground">
                {chosen === q.answerIndex
                  ? "答對了！ "
                  : `答錯了，正確答案是「${q.options[q.answerIndex]}」。`}
                {q.explanation}
              </p>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={submit}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
        >
          送出測驗成績
        </button>
        {submitted && score != null && (
          <span className="text-sm text-muted-foreground">
            答對 {correctCount} / {quiz.length} 題，得分 {score} 分
          </span>
        )}
        {submitted && (
          <button
            onClick={() => {
              setAnswers({});
              setSubmitted(false);
              setError("");
            }}
            className="rounded-xl border px-4 py-2 text-sm"
          >
            重新作答
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        測驗是選做練習，不影響本課驗收完成；答錯可以按「重新作答」再試，成績以最後一次送出為準。
      </p>
      {error && <p className="text-sm text-amber-700">{error}</p>}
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
    if (judging) return;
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
        <h4 className="font-bold">
          題目 {index + 1}
          {problem ? `：${problem.title}` : ""}
        </h4>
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
      {loadError && <p className="mt-2 text-sm text-red-600">{loadError}</p>}
      {!problem && !loadError && (
        <p className="mt-2 text-sm text-muted-foreground">判題題目載入中…</p>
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
                <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">
                  {s.input}
                </pre>
                <p className="mt-1 text-sm font-medium">範例輸出 {i + 1}</p>
                <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">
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
        <CodeEditor value={code} onChange={onCodeChange} rows={12} label={`判題程式 ${problemId}`} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          onClick={submit}
          disabled={judging || !problem}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {judging ? "判題中（約 5–15 秒）…" : "送出判題"}
        </button>
        <span className="text-xs text-muted-foreground">送出間隔至少 10 秒，每日上限 100 次。編輯會自動保存草稿。</span>
        <button
          onClick={() => {
            if (window.confirm("還原範本會清掉這題目前的程式（草稿也會清除），確定嗎？")) {
              clearDraft(`judge:${problemId}`, profileId);
              onCodeChange(JUDGE_STARTER);
            }
          }}
          className="rounded-xl border px-3 py-1 text-sm"
        >
          還原範本
        </button>
        <AiDebugLink problemId={problemId} title={problem?.title} code={code} verdict={result?.verdict} />
      </div>
      <HintBox hint={hint} />
      {submitError && <p className="mt-2 text-sm text-red-600">{submitError}</p>}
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

  const acCount = problemIds.filter((id) => acMap[id]).length;
  const allAc = acCount === problemIds.length;

  return (
    <section className="space-y-3">
      <div className="rounded-2xl border p-4">
        <h3 className="text-lg font-bold">驗收任務：判題</h3>
        <p className="mt-1 text-sm">{lesson.taskIntro}</p>
        <p className="mt-2 text-sm font-medium">
          驗收條件：本課 {problemIds.length} 題全部 AC 即完成本課。目前已 AC {acCount} /{" "}
          {problemIds.length} 題。
          {allAc && <span className="ml-2 font-bold text-green-700">全部通過，本課完成！</span>}
        </p>
        {allAc && lesson.number < 20 && LESSONS[lesson.number] && (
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
        {saveError && <p className="mt-2 text-sm text-red-600">{saveError}</p>}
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

// ---------- 課 6-20 模擬驗收 ----------

interface SimResult {
  passed: boolean;
  message: string;
  metrics?: Record<string, number>;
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
  const [code, setCode] = useState(task.starter);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SimResult | null>(null);
  const [saveError, setSaveError] = useState("");
  const [attempts, setAttempts] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusRef = useRef<HTMLSpanElement | null>(null);
  const runnerRef = useRef<StudentCodeRunner | null>(null);
  const stopFlagRef = useRef(false);
  const restoredRef = useRef(false);
  const codeDirtyRef = useRef(false);

  const drawState = useCallback((state: RobotSimState) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    state.draw(ctx, canvas.width, canvas.height);
    if (statusRef.current) statusRef.current.textContent = state.statusText();
  }, []);

  // 初始畫面（未執行先看場景）與換課重置；有未送出草稿先還原草稿。
  useEffect(() => {
    restoredRef.current = false;
    codeDirtyRef.current = false;
    setCode(loadDraft(`lesson:${lesson.id}:sim`, profileId) ?? task.starter);
    setError("");
    setResult(null);
    setSaveError("");
    setAttempts(null);
    drawState(task.create());
    return () => {
      stopFlagRef.current = true;
      runnerRef.current?.terminate();
      runnerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, drawState]);

  // 還原上次保存的程式與嘗試次數（學員已開始編輯就不覆蓋）。
  useEffect(() => {
    if (!record || restoredRef.current) return;
    restoredRef.current = true;
    setAttempts(record.attempts);
    // 草稿（未送出編輯）優先於後端保存版，不覆蓋學員寫到一半的程式。
    if (
      record.code &&
      !codeDirtyRef.current &&
      loadDraft(`lesson:${lesson.id}:sim`, profileId) == null
    ) {
      setCode(record.code);
    }
  }, [record]);

  const stop = useCallback(() => {
    stopFlagRef.current = true;
    runnerRef.current?.terminate();
    runnerRef.current = null;
    setRunning(false);
  }, []);

  const reset = () => {
    stop();
    setError("");
    setResult(null);
    drawState(task.create());
  };

  const saveAttempt = async (passed: boolean, metrics?: Record<string, number>) => {
    if (!profileId) return;
    try {
      const saved = await putRobotCodeAttempt(lesson.id, code, passed, metrics || null);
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
    setError("");
    setResult(null);
    setSaveError("");

    let transpiled;
    try {
      transpiled = transpileStudentJava(code);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "程式有問題，請檢查。";
      setError(msg);
      void saveAttempt(false);
      return;
    }
    if (transpiled.params.length !== task.sensorNames.length) {
      setError(
        "calculate 參數不對，本課簽名是 double calculate(" +
          task.sensorNames.map((n) => "double " + n).join(", ") +
          ")。",
      );
      void saveAttempt(false);
      return;
    }
    const missing = task.outputFields.filter((f) => !transpiled.fields.includes(f));
    if (missing.length > 0) {
      setError("缺少輸出欄位宣告：" + missing.map((f) => "double " + f + " = 0;").join(" "));
      void saveAttempt(false);
      return;
    }

    stop();
    stopFlagRef.current = false;
    const runner = new StudentCodeRunner(transpiled.js);
    runnerRef.current = runner;
    setRunning(true);
    const state = task.create();
    drawState(state);
    const maxTicks = Math.ceil((task.timeoutSec + 5) / 0.02);
    try {
      await runner.init();
      for (let tick = 0; tick < maxTicks; tick++) {
        if (stopFlagRef.current) break;
        const tickStart = performance.now();
        const sensors = state.sensors();
        const inputs = task.sensorNames.map((n) => sensors[n] ?? 0);
        const output = await runner.tick(inputs);
        if (stopFlagRef.current) break;
        const fields: Record<string, number> = {};
        task.outputFields.forEach((f) => {
          fields[f] = output.fields[f] ?? 0;
        });
        const step = state.step(fields);
        drawState(state);
        if (step.done) {
          setResult({ passed: step.passed, message: step.message, metrics: step.metrics });
          void saveAttempt(step.passed, step.metrics);
          break;
        }
        const elapsed = performance.now() - tickStart;
        if (elapsed < 20) await new Promise((r) => setTimeout(r, 20 - elapsed));
      }
    } catch (err) {
      if (!stopFlagRef.current) {
        const msg = err instanceof Error ? err.message : "執行失敗。";
        setError(msg);
        void saveAttempt(false);
      }
    } finally {
      runner.terminate();
      if (runnerRef.current === runner) runnerRef.current = null;
      setRunning(false);
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-bold">驗收任務：寫程式控制機器人</h3>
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
      </div>
      <p className="text-sm">{lesson.taskIntro}</p>
      <div className="rounded-lg bg-slate-50 p-3 text-sm">
        <p className="font-medium">驗收條件</p>
        <p className="mt-1">{task.goal}</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-slate-600">
          {task.apiDoc.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          這是 Java 子集即時執行：支援欄位、if / for / while、Math 常用函式；不支援陣列、字串、class
          與 WPILib 物件。calculate 每 20ms 被呼叫一次，欄位會跨 tick 保存。
        </p>
      </div>

      <canvas
        ref={canvasRef}
        width={640}
        height={360}
        className="w-full rounded-lg border bg-slate-900"
      />
      <p className="text-sm text-muted-foreground">
        <span ref={statusRef} />
      </p>

      <label className="block text-sm font-medium">你的控制程式（Java 子集）</label>
      <CodeEditor
        value={code}
        onChange={(v) => {
          codeDirtyRef.current = true;
          saveDraft(`lesson:${lesson.id}:sim`, profileId, v);
          setCode(v);
        }}
        rows={18}
        label="模擬控制程式編輯器"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={run}
          disabled={running}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {running ? "執行中…" : "執行驗收"}
        </button>
        <button
          onClick={stop}
          disabled={!running}
          className="rounded-xl border px-4 py-2 text-sm disabled:opacity-50"
        >
          停止
        </button>
        <button onClick={reset} className="rounded-xl border px-4 py-2 text-sm">
          重置模擬
        </button>
        <button
          onClick={() => {
            if (window.confirm("還原範本會清掉目前編輯的程式（草稿也會清除），確定嗎？")) {
              codeDirtyRef.current = true;
              clearDraft(`lesson:${lesson.id}:sim`, profileId);
              setCode(task.starter);
            }
          }}
          className="rounded-xl border px-4 py-2 text-sm"
        >
          還原範本
        </button>
        <span className="text-xs text-muted-foreground">編輯會自動保存草稿，重新整理不會消失。</span>
        {!profileId && (
          <span className="text-xs text-amber-700">
            未登入可練習，但驗收結果不會保存；請先建立帳號。
          </span>
        )}
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {saveError && <p className="text-sm text-red-600">{saveError}</p>}
      {result && (
        <div
          className={`rounded-lg p-3 text-sm font-medium ${
            result.passed ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"
          }`}
        >
          <p>
            {result.passed ? "通過驗收！" : "未通過。"}
            {result.message}
          </p>
          {result.metrics && (
            <p className="mt-1 font-normal">表現：{formatMetrics(result.metrics)}</p>
          )}
          {result.passed && lesson.number < 20 && (
            <p className="mt-1 font-normal">
              <Link
                to={`/learn/${LESSONS[lesson.number]?.id}`}
                className="font-medium text-blue-700 underline"
              >
                前往第 {lesson.number + 1} 課 →
              </Link>
            </p>
          )}
        </div>
      )}
      <details className="rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">提示</summary>
        <p className="mt-2 text-slate-600">{task.hint}</p>
      </details>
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

// ---------- 課 20 匯出 ----------

function ExportSection({ profileId, studentName }: { profileId: string | null; studentName?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doneCount, setDoneCount] = useState<number | null>(null);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    fetchMyRobotCode()
      .then((summary) => {
        if (cancelled) return;
        setDoneCount(
          ROBOT_EXPORT_LESSONS.filter((l) => summary.byLesson[l.id]?.passedCode).length,
        );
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
      setDoneCount(ROBOT_EXPORT_LESSONS.filter((l) => codes[l.id]).length);
      const java = buildRobotExport(codes, studentName);
      const blob = new Blob([java], { type: "text/x-java-source;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Robot.java";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError("匯出失敗：" + (err instanceof Error ? err.message : "未知錯誤"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h3 className="text-lg font-bold">匯出你的機器人程式</h3>
      <p className="text-sm">
        把第 6–20 課通過驗收的程式組裝成一份完整 Java 程式（Robot.java，含子系統類別與
        RobotContainer 骨架，各課邏輯以註解標明課次）。尚未通過的課會以 TODO 標示，完成後重新匯出即可補上。
        {doneCount != null &&
          ` 目前已通過 ${doneCount} / ${ROBOT_EXPORT_LESSONS.length} 課模擬驗收。`}
      </p>
      <button
        onClick={download}
        disabled={busy}
        className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? "匯出中…" : "下載 Robot.java"}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

// ---------- 課程頁 ----------

export default function LessonPage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const { profile } = useProfile();
  const lesson = lessonId ? getLesson(lessonId) : null;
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
  const passed = passedNow || Boolean(record?.passed);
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
            已通過本課驗收
          </span>
        )}
      </div>

      {!profile && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          請先建立帳號，驗收進度與程式才會記在你的帳號上。
          <Link to="/account" className="ml-2 font-medium text-blue-600 underline">
            前往建立帳號
          </Link>
        </div>
      )}

      <section className="space-y-3 rounded-2xl border p-4">
        {lesson.content.map((p, i) => (
          <p key={i} className="text-sm leading-relaxed">
            {p}
          </p>
        ))}
      </section>

      {lesson.details.length > 0 && (
        <section className="space-y-3">
          {lesson.details.map((d, i) => (
            <div key={i} className="rounded-2xl border p-4">
              <h4 className="font-bold">
                <span className="mr-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600">
                  {DETAIL_KINDS[d.kind] || d.kind}
                </span>
                {d.title}
              </h4>
              {d.body && <p className="mt-2 text-sm leading-relaxed">{d.body}</p>}
              {d.items && d.items.length > 0 &&
                (d.kind === "steps" ? (
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                    {d.items.map((it, j) => (
                      <li key={j}>{it}</li>
                    ))}
                  </ol>
                ) : (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                    {d.items.map((it, j) => (
                      <li key={j}>{it}</li>
                    ))}
                  </ul>
                ))}
              {d.headers && d.rows && (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr>
                        {d.headers.map((h, j) => (
                          <th key={j} className="border px-2 py-1 text-left">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {d.rows.map((row, j) => (
                        <tr key={j}>
                          {row.map((cell, k) => (
                            <td key={k} className="border px-2 py-1">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {isJudgeLesson ? (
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
          <h3 className="text-lg font-bold">驗收任務</h3>
          <p className="text-sm">{lesson.taskIntro}</p>
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            本課模擬任務準備中，敬請期待。先讀完上面的概念與測驗，任務開放後再回來驗收。
          </p>
        </section>
      )}

      {lesson.number === 20 && (
        <ExportSection profileId={profile?.id || null} studentName={profile?.name} />
      )}

      <QuizSection lesson={lesson} profileId={profile?.id || null} />

      <nav className="flex flex-wrap items-center justify-between gap-2">
        {prev ? (
          <Link to={`/learn/${prev.id}`} className="rounded-xl border px-4 py-2 text-sm">
            ← 第 {prev.number} 課：{prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            to={`/learn/${next.id}`}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            第 {next.number} 課：{next.title} →
          </Link>
        )}
      </nav>
    </div>
  );
}
