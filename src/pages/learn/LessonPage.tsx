// 單一課程（對照 A 的 view-lesson / app.js openLesson / renderQuiz / renderExercises）。
// 教學內容、細節區塊、逐行範例說明、動手寫程式＋檢查、實作題、模擬、測驗、標記完成。
import { useEffect, useRef, useState} from "react";
import { Link, useParams} from "react-router-dom";
import { getLesson, type Exercise, type Lesson} from "../../data/curriculum";
import { SIMULATION_META, createSimulation, type SimulationHandle, type SimulationType} from "../../lib/simulations";
import SimCodePanel from "../../components/sim-code-panel";
import { runChecks, scoreQuiz, type CheckResult} from "../../lib/teaching";
import { apiGet, apiPost} from "../../lib/api";
import { useProfile} from "../../context/ProfileContext";

function uid(): string {
return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

const DETAIL_KINDS: Record<string, string> = {
concept: "概念",
why: "為什麼這樣設計",
steps: "步驟拆解",
table: "對照表",
mistake: "常見錯誤",
tip: "小提醒",
};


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
interface JudgeResult {
verdict: string;
passed: number;
total: number;
results: { index: number; verdict: string; timeMs: number | null }[];
compileError?: string;
}
const JUDGE_STARTER = `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // 在這裡讀取輸入、計算、印出答案
    }
}
`;
const VERDICT_LABEL: Record<string, string> = {
AC: "AC 通過",
WA: "WA 答案錯誤",
CE: "CE 編譯錯誤",
RE: "RE 執行錯誤",
TLE: "TLE 逾時",
};

// 課程練習判題區：題目與測資在後端，送出後真編譯執行判 AC/WA/CE/RE/TLE。
// AC 紀錄存在 oj_submissions；課程完成狀態（標記完成／測驗）不受影響。
function JudgeSection({ problemId }: { problemId: string }) {
const [problem, setProblem] = useState<JudgeProblem | null>(null);
const [ac, setAc] = useState(false);
const [loadError, setLoadError] = useState("");
const [code, setCode] = useState(JUDGE_STARTER);
const [judging, setJudging] = useState(false);
const [result, setResult] = useState<JudgeResult | null>(null);
const [submitError, setSubmitError] = useState("");

const load = () => {
apiGet(`/api/oj/problems/${encodeURIComponent(problemId)}`)
.then((data) => {
const d = data as { problem: JudgeProblem; mySubmissions?: { verdict: string }[] };
setProblem(d.problem);
setAc((d.mySubmissions || []).some((x) => x.verdict === "AC"));
})
.catch((err: Error) => setLoadError(err.message || "判題題目載入失敗。"));
};
useEffect(load, [problemId]);

const submit = async () => {
if (judging) return;
setJudging(true);
setResult(null);
setSubmitError("");
try {
const data = (await apiPost("/api/oj/submit", { problemId, code })) as JudgeResult;
setResult(data);
if (data.verdict === "AC") setAc(true);
load();
} catch (err) {
setSubmitError(err instanceof Error ? err.message : "判題失敗，請稍後再試。");
} finally {
setJudging(false);
}
};

if (loadError) return <p className="mt-3 text-sm text-red-600">{loadError}</p>;
if (!problem) return <p className="mt-3 text-sm text-muted-foreground">判題題目載入中…</p>;

return (
<div className="mt-4 rounded-xl border border-dashed p-3">
<div className="flex flex-wrap items-center gap-2">
<h5 className="font-bold">送出判題（真執行測資）</h5>
<span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{problem.difficulty}</span>
<span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">共 {problem.testCount} 組測資</span>
{ac && <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">已 AC</span>}
</div>
<p className="mt-2 whitespace-pre-wrap text-sm">{problem.statement}</p>
<p className="mt-2 text-sm"><span className="font-medium">輸入：</span>{problem.inputSpec}</p>
<p className="mt-1 text-sm"><span className="font-medium">輸出：</span>{problem.outputSpec}</p>
<p className="mt-1 text-sm text-muted-foreground">限制：{problem.constraints}</p>
<div className="mt-2 grid gap-3 sm:grid-cols-2">
{problem.samples.map((s, i) => (
<div key={i}>
<p className="text-sm font-medium">範例輸入 {i + 1}</p>
<pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">{s.input}</pre>
<p className="mt-1 text-sm font-medium">範例輸出 {i + 1}</p>
<pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">{s.output}</pre>
</div>
))}
</div>
<label className="mt-3 block text-sm font-medium">判題程式（Java，class 名稱固定 Main，讀 stdin 印 stdout）</label>
<textarea
className="mt-1 w-full rounded-lg border p-3 font-mono text-sm"
rows={10}
spellCheck={false}
value={code}
onChange={(e) => setCode(e.target.value)}
/>
<div className="mt-2 flex flex-wrap items-center gap-2">
<button
onClick={submit}
disabled={judging}
className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
>
{judging ? "判題中（約 5–15 秒）…" : "送出判題"}
</button>
<span className="text-xs text-muted-foreground">送出間隔至少 10 秒，每日上限 100 次。</span>
</div>
{submitError && <p className="mt-2 text-sm text-red-600">{submitError}</p>}
{result && (
<div className="mt-3 rounded-lg border p-3">
<p className="font-bold">
<span className={result.verdict === "AC" ? "text-green-700" : "text-red-700"}>
{VERDICT_LABEL[result.verdict] ?? result.verdict}
</span>
<span className="ml-2 text-sm font-normal">通過 {result.passed}/{result.total} 組測資</span>
</p>
<div className="mt-2 flex flex-wrap gap-1.5">
{result.results.map((r) => (
<span
key={r.index}
className={`rounded-full px-2 py-0.5 text-xs ${r.verdict === "AC" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}
>
#{r.index} {r.verdict}{r.timeMs != null ? ` ${r.timeMs}ms` : ""}
</span>
))}
</div>
{result.compileError && (
<pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
{result.compileError}
</pre>
)}
</div>
)}
</div>
);
}

function ExerciseCard({ exercise, lessonId, profileId}: { exercise: Exercise; lessonId: string; profileId: string | null}) {
const [code, setCode] = useState(exercise.starterCode);
const [results, setResults] = useState<CheckResult[] | null>(null);
const [showSolution, setShowSolution] = useState(false);
const [error, setError] = useState("");

const run = async () => {
const report = runChecks(code, { checks: exercise.checks});
setResults(report.results);
setError("");
try {
await apiPost("/api/attempts", {
id: uid(),
lessonId,
profileId,
passed: report.passed,
total: report.total,
createdAt: new Date().toISOString(),
});
} catch {
// 後端失敗不擋檢查結果顯示。
}
};

return (
<div className="rounded-2xl border p-4">
<h4 className="font-bold">{exercise.title}</h4>
<p className="mt-1 text-sm">{exercise.scenario}</p>
<p className="mt-3 text-sm font-medium">參考範例：</p>
<pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{exercise.exampleCode}</pre>
<p className="mt-1 text-sm text-muted-foreground">{exercise.exampleNote}</p>
<label className="mt-3 block text-sm font-medium">你的程式碼（把「練習：」的地方填起來）</label>
<textarea
className="mt-1 w-full rounded-lg border p-3 font-mono text-sm"
rows={10}
spellCheck={false}
value={code}
onChange={(e) => setCode(e.target.value)}
/>
<div className="mt-2 flex flex-wrap items-center gap-2">
<button onClick={run} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
執行檢查
</button>
<button
onClick={() => {
setCode(exercise.starterCode);
setResults(null);
}}
className="rounded-xl border px-4 py-2 text-sm"
>
還原空白
</button>
<button onClick={() => setShowSolution((v) =>!v)} className="rounded-xl border px-4 py-2 text-sm">
{showSolution? "收起參考答案": "查看參考答案"}
</button>
{results && (
<span className="text-sm text-muted-foreground">
通過 {results.filter((r) => r.ok).length} / {results.length} 項
</span>
)}
</div>
{error && <p className="mt-2 text-sm text-red-600">{error}</p>}
{results && (
<ul className="mt-2 space-y-1 text-sm">
{results.map((r) => (
<li key={r.id} className={r.ok? "text-green-700": "text-red-700"}>
{r.ok? "✓": "✗"} {r.label}
{!r.ok && <span className="text-slate-600">　提示：{r.hint}</span>}
</li>
))}
</ul>
)}
{showSolution && <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{exercise.solution}</pre>}
<JudgeSection problemId={`lesson-${lessonId}-${exercise.id}`} />
</div>
);
}

export default function LessonPage() {
const { lessonId} = useParams<{ lessonId: string}>();
const { profile} = useProfile();
const lesson: Lesson | null = lessonId? getLesson(lessonId): null;

const [code, setCode] = useState("");
const [checkReport, setCheckReport] = useState<{ results: CheckResult[]; passed: number; total: number} | null>(null);
const [checkError, setCheckError] = useState("");
const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
const [quizSubmitted, setQuizSubmitted] = useState(false);
const [quizScore, setQuizScore] = useState<number | null>(null);
const [quizError, setQuizError] = useState("");
const [completed, setCompleted] = useState(false);
const [completeMsg, setCompleteMsg] = useState("");
const [selectedLine, setSelectedLine] = useState<number | null>(null);
const [showAllNotes, setShowAllNotes] = useState(false);
const [targetRpm, setTargetRpm] = useState(3500);
const [flywheelNote, setFlywheelNote] = useState("");
const [simMode, setSimMode] = useState<"manual" | "code">("manual");

const canvasRef = useRef<HTMLCanvasElement | null>(null);
const statusRef = useRef<HTMLSpanElement | null>(null);
const simRef = useRef<SimulationHandle | null>(null);

// 換課時重置本課狀態。
useEffect(() => {
if (!lesson) return;
setCode(lesson.starterCode || "");
setCheckReport(null);
setCheckError("");
setQuizAnswers({});
setQuizSubmitted(false);
setQuizScore(null);
setQuizError("");
setCompleted(false);
setCompleteMsg("");
setSelectedLine(null);
setShowAllNotes(false);
setTargetRpm(3500);
setFlywheelNote("");
setSimMode("manual");
}, [lesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps

// 讀取本課既有進度（完成狀態與測驗分數）。
useEffect(() => {
if (!profile ||!lesson) return;
let cancelled = false;
apiGet(`/api/progress?profileId=${encodeURIComponent(profile.id)}`)
.then((data: unknown) => {
if (cancelled) return;
const rows = (data as { progress?: Array<{ lesson_id: string; completed: number | boolean; quiz_score: number | null}>}).progress || [];
const row = rows.find((r) => r.lesson_id === lesson.id);
if (row) {
setCompleted(row.completed === 1 || row.completed === true);
if (row.quiz_score!= null) setQuizScore(row.quiz_score);
}
})
.catch(() => {
// 讀不到進度不擋上課。
});
return () => {
cancelled = true;
};
}, [profile, lesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps

// 模擬：有 simulation 的課才掛 canvas；切換課程或離開頁面時必須停止並清掉 animation frame。
useEffect(() => {
if (!lesson?.simulation) return;
const canvas = canvasRef.current;
if (!canvas) return;
const sim = createSimulation(lesson.simulation, canvas, statusRef.current);
simRef.current = sim;
return () => {
sim?.stop();
simRef.current = null;
};
}, [lesson?.id, lesson?.simulation]); // eslint-disable-line react-hooks/exhaustive-deps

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

const ae = lesson.annotatedExample;
const aeLines = ae? ae.code.split("\n"): [];
const quiz = lesson.quiz || [];
const correctCount = quizSubmitted? quiz.filter((q, qi) => quizAnswers[qi] === q.answerIndex).length: 0;

const runCodeCheck = async () => {
const report = runChecks(code, lesson);
setCheckReport(report);
setCheckError("");
try {
await apiPost("/api/attempts", {
id: uid(),
lessonId: lesson.id,
profileId: profile? profile.id: null,
passed: report.passed,
total: report.total,
createdAt: new Date().toISOString(),
});
} catch (err) {
setCheckError("檢查結果已顯示，但寫入後端失敗：" + (err instanceof Error? err.message: "未知錯誤"));
}
};

const submitQuiz = async () => {
const score = scoreQuiz(lesson, quizAnswers);
setQuizScore(score);
setQuizSubmitted(true);
setQuizError("");
if (!profile) {
setQuizError("未登入，成績只存在本頁，不會記到帳號上。");
return;
}
try {
await apiPost("/api/progress", { lessonId: lesson.id, profileId: profile.id, quizScore: score, completed});
} catch (err) {
setQuizError("成績已算出，但寫入後端失敗：" + (err instanceof Error? err.message: "未知錯誤"));
}
};

const markComplete = async () => {
if (!profile) {
setCompleteMsg("請先建立帳號，進度才會記在你的帳號上。");
return;
}
try {
await apiPost("/api/progress", { lessonId: lesson.id, profileId: profile.id, completed: true});
setCompleted(true);
setCompleteMsg("已標記完成。");
} catch (err) {
setCompleteMsg("標記失敗：" + (err instanceof Error? err.message: "未知錯誤"));
}
};

const applyFlywheelTarget = () => {
const raw = Number(targetRpm);
if (Number.isNaN(raw)) {
setFlywheelNote("請輸入數字目標轉速。");
return;
}
if (simRef.current?.setTarget) simRef.current.setTarget(raw);
setFlywheelNote(raw > 5676? "目標超過物理上限 5676 RPM，已以 5676 RPM 計算。": "");
};

const selectedMeta = selectedLine!= null && ae? ae.lines[selectedLine] || {}: null;
const selectedFn = selectedMeta?.fn && ae? (ae.functions || []).find((f) => f.name === selectedMeta.fn): undefined;

return (
<div className="mx-auto max-w-6xl space-y-6 p-4">
<Link to="/learn" className="text-sm text-blue-600 underline">
← 回課程總覽
</Link>
<div>
<h1 className="text-2xl font-bold">
第 {lesson.number} 堂：{lesson.title}
</h1>
<p className="text-sm text-muted-foreground">{lesson.summary}</p>
{completed && <span className="mt-2 inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">已完成</span>}
{quizScore!= null && <span className="ml-2 mt-2 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">測驗 {quizScore}%</span>}
</div>

{!profile && (
<div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
請先建立帳號，測驗成績與完成進度才會記在你的帳號上。
<Link to="/account" className="ml-2 font-medium text-blue-600 underline">
前往建立帳號
</Link>
</div>
)}

<section className="space-y-3 rounded-2xl border p-4">
{(lesson.content || []).map((p, i) => (
<p key={i} className="text-sm leading-relaxed">
{p}
</p>
))}
</section>

{(lesson.details || []).length > 0 && (
<section className="space-y-3">
{(lesson.details || []).map((d, i) => (
<div key={i} className="rounded-2xl border p-4">
<h4 className="font-bold">
{d.title}
</h4>
{d.kind === "steps"? (
<ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
{(d.items || []).map((it, j) => (
<li key={j}>{it}</li>
))}
</ol>
): d.kind === "table"? (
<table className="mt-2 w-full border-collapse text-sm">
<thead>
<tr>
{(d.headers || []).map((h, j) => (
<th key={j} className="border px-2 py-1 text-left">
{h}
</th>
))}
</tr>
</thead>
<tbody>
{(d.rows || []).map((row, j) => (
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
): (
<p className="mt-2 text-sm leading-relaxed">{d.body || ""}</p>
)}
</div>
))}
</section>
)}

{ae && (
<section className="space-y-3 rounded-2xl border p-4">
<h3 className="text-lg font-bold">範例程式碼逐行說明</h3>
<p className="text-sm text-muted-foreground">
點程式碼的某一行，下面會顯示那一行的白話說明；點函式名稱可以看整個函式在做什麼。按「展開全部說明」可以一次看完每一行的說明。
</p>
<div className="flex flex-wrap gap-2">
{(ae.functions || []).map((f) => (
<button
key={f.name}
onClick={() => {
const idx = (ae.lines || []).findIndex((m) => m.fn === f.name);
if (idx >= 0) setSelectedLine(idx);
}}
className="rounded-full border px-3 py-1 text-sm"
>
{f.name}()
</button>
))}
</div>
<div className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
{aeLines.map((line, i) => {
const meta = ae.lines[i] || {};
const open = showAllNotes || selectedLine === i;
return (
<div
key={i}
onClick={() => setSelectedLine(i)}
className={`cursor-pointer rounded px-1 py-0.5 ${selectedLine === i? "bg-slate-700": ""}`}
>
<span className="mr-2 inline-block w-8 text-right text-slate-400">{i + 1}</span>
<code>{line || " "}</code>
{meta.fn? <span className="ml-2 rounded bg-slate-700 px-1 text-slate-300">函式 {meta.fn}</span>: null}
{open && meta.note? <div className="ml-10 py-1 text-slate-300">→ {meta.note}</div>: null}
</div>
);
})}
</div>
<button onClick={() => setShowAllNotes((v) =>!v)} className="rounded-xl border px-4 py-2 text-sm">
{showAllNotes? "收起全部說明": "展開全部說明"}
</button>
{selectedMeta && (
<div className="rounded-xl bg-slate-100 p-3 text-sm">
<p>
<strong>第 {selectedLine! + 1} 行：</strong> {selectedMeta.note || ""}
</p>
{selectedFn && (
<p className="mt-1">
<strong>函式 {selectedFn.name}：</strong> {selectedFn.summary}
</p>
)}
</div>
)}
</section>
)}

<section className="space-y-3 rounded-2xl border p-4">
<h3 className="text-lg font-bold">動手寫程式</h3>
<textarea
className="w-full rounded-lg border p-3 font-mono text-sm"
rows={12}
spellCheck={false}
value={code}
onChange={(e) => setCode(e.target.value)}
/>
<div className="flex flex-wrap items-center gap-2">
<button onClick={runCodeCheck} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
執行程式檢查
</button>
<button
onClick={() => {
setCode(lesson.starterCode || "");
setCheckReport(null);
}}
className="rounded-xl border px-4 py-2 text-sm"
>
還原起始程式
</button>
{checkReport && (
<span className="text-sm text-muted-foreground">
通過 {checkReport.passed} / {checkReport.total} 項
</span>
)}
</div>
{checkError && <p className="text-sm text-red-600">{checkError}</p>}
{checkReport && (
<ul className="space-y-1 text-sm">
{checkReport.results.map((r) => (
<li key={r.id} className={r.ok? "text-green-700": "text-red-700"}>
{r.ok? "✓": "✗"} {r.label}
{!r.ok && <span className="text-slate-600">　提示：{r.hint}</span>}
</li>
))}
</ul>
)}
</section>

{(lesson.exercises || []).length > 0 && (
<section className="space-y-3">
<h3 className="text-lg font-bold">實作題</h3>
<p className="text-sm text-muted-foreground">
先看參考範例，再把下方空白處的「練習：」填起來，寫完按「執行檢查」。卡住時可以按「查看參考答案」對照思路。
</p>
{(lesson.exercises || []).map((ex, i) => (
<div key={ex.id}>
<p className="mb-1 text-sm font-medium">實作 {i + 1}</p>
<ExerciseCard exercise={ex} lessonId={lesson.id} profileId={profile? profile.id: null} />
</div>
))}
</section>
)}

{lesson.simulation && (
<section className="space-y-3 rounded-2xl border p-4">
<h3 className="text-lg font-bold">{SIMULATION_META[lesson.simulation]?.title || "模擬"}</h3>
<p className="text-sm text-muted-foreground">{SIMULATION_META[lesson.simulation]?.description || ""}</p>
<canvas ref={canvasRef} width={640} height={280} className="w-full rounded-lg border bg-slate-900" />
<div className="flex flex-wrap items-center gap-2">
<button
onClick={() => setSimMode("manual")}
className={"rounded-xl px-4 py-2 text-sm font-medium " + (simMode === "manual" ? "bg-blue-600 text-white" : "border")}
>
參數模式
</button>
<button
onClick={() => { simRef.current?.stop(); setSimMode("code"); simRef.current?.codeReset?.(); }}
className={"rounded-xl px-4 py-2 text-sm font-medium " + (simMode === "code" ? "bg-blue-600 text-white" : "border")}
>
寫程式模式
</button>
</div>
{simMode === "code" ? (
<SimCodePanel simType={lesson.simulation as SimulationType} simRef={simRef} />
) : (
<>
<div className="flex flex-wrap items-center gap-2">
<button
onClick={() => {
simRef.current?.stop();
simRef.current?.start();
}}
className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
>
開始模擬
</button>
<button onClick={() => simRef.current?.stop()} className="rounded-xl border px-4 py-2 text-sm">
停止
</button>
<span ref={statusRef} className="text-sm text-muted-foreground" />
</div>
{lesson.simulation === "flywheel" && (
<div className="flex flex-wrap items-center gap-2">
<label htmlFor="flywheel-target" className="text-sm">
目標轉速（RPM，最高 5676）
</label>
<input
id="flywheel-target"
type="number"
value={targetRpm}
min={0}
max={5676}
step={100}
onChange={(e) => setTargetRpm(Number(e.target.value))}
className="w-32 rounded-lg border px-2 py-1 text-sm"
/>
<button onClick={applyFlywheelTarget} className="rounded-xl border px-4 py-2 text-sm">
套用目標
</button>
{flywheelNote && <span className="text-sm text-amber-700">{flywheelNote}</span>}
</div>
)}
{lesson.simulation === "chassis" && <p className="text-sm text-muted-foreground">用方向鍵或 W/A/S/D 駕駛機器人。</p>}
</>
)}
</section>
)}

<section className="space-y-3 rounded-2xl border p-4">
<h3 className="text-lg font-bold">測驗</h3>
{quiz.map((q, qi) => {
const chosen = quizAnswers[qi];
return (
<div key={qi} className="space-y-2 border-b pb-3 last:border-0">
<p className="text-sm font-medium">
Q{qi + 1}. {q.question}
</p>
<div className="flex flex-wrap gap-2">
{q.options.map((opt, oi) => {
const isCorrect = quizSubmitted && oi === q.answerIndex;
const isWrong = quizSubmitted && oi === chosen && oi!== q.answerIndex;
const isSelected =!quizSubmitted && chosen === oi;
return (
<button
key={oi}
disabled={quizSubmitted}
onClick={() => setQuizAnswers((prev) => ({...prev, [qi]: oi}))}
className={`rounded-xl border px-3 py-1.5 text-sm ${
isCorrect? "border-green-600 bg-green-100 text-green-800": isWrong? "border-red-600 bg-red-100 text-red-800": isSelected? "border-blue-600 bg-blue-100": ""
}`}
>
{opt}
</button>
);
})}
</div>
{quizSubmitted && (
<p className="text-sm text-muted-foreground">
{chosen === q.answerIndex? "答對了！ ": `答錯了，正確答案是「${q.options[q.answerIndex]}」。`}
{q.explanation}
</p>
)}
</div>
);
})}
<div className="flex flex-wrap items-center gap-2">
<button onClick={submitQuiz} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
送出測驗成績
</button>
{quizSubmitted && quizScore!= null && (
<span className="text-sm text-muted-foreground">
答對 {correctCount} / {quiz.length} 題，得分 {quizScore} 分
</span>
)}
</div>
{quizError && <p className="text-sm text-amber-700">{quizError}</p>}
<div className="flex flex-wrap items-center gap-2">
<button onClick={markComplete} className="rounded-xl border px-4 py-2 text-sm">
標記本課完成
</button>
{completeMsg && <span className="text-sm text-muted-foreground">{completeMsg}</span>}
</div>
</section>
</div>
);
}
