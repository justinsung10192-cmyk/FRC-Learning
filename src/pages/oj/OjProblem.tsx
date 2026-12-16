// 線上判題題目頁：敘述、範例、編輯器、送出判題、逐組結果、歷史送出。
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { apiGet } from "@/lib/api";
import { isJudgeKeyError, submitJudge } from "@/lib/judge-key";
import { JudgeKeyErrorNotice, JudgeKeySettings } from "@/components/judge-key-settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OJ_CATEGORIES } from "./OjIndex";
import { OJ_HINTS, OJ_LESSON_LINKS, OJ_ORDER } from "@/data/oj-hints";
import {
  AiDebugLink,
  HintBox,
  JudgeResultPanel,
  SolutionUnlock,
  VERDICT_LABEL,
  type JudgeResultLike,
} from "@/components/judge-help";
import { clearDraft, loadDraft, saveDraft } from "@/lib/code-draft";
import { useProfile } from "@/context/ProfileContext";
import { SUBMIT_SHORTCUT_HINT, isSubmitShortcut } from "@/lib/submit-shortcut";
import { LoadError } from "@/components/page-header";
import { detailTitle, setDetailTitle } from "@/lib/route-meta";

interface OjProblem {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  tags: string[];
  statement: string;
  inputSpec: string;
  outputSpec: string;
  constraints: string;
  samples: { input: string; output: string }[];
  testCount: number;
}

interface MySubmission {
  id: string;
  verdict: string;
  passed: number;
  total: number;
  code: string;
  created_at: string;
}

type JudgeResult = JudgeResultLike;

const STARTER = `import java.util.*;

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

function verdictClass(v: string) {
  return v === "AC"
    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
    : "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
}

export default function OjProblemPage() {
  const { problemId } = useParams();
  const { profile } = useProfile();
  const profileId = profile?.id ?? null;
  const [problem, setProblem] = useState<OjProblem | null>(null);
  const [history, setHistory] = useState<MySubmission[]>([]);
  const [error, setError] = useState("");
  const [code, setCode] = useState(STARTER);
  const [judging, setJudging] = useState(false);
  const [result, setResult] = useState<JudgeResult | null>(null);
  const [edited, setEdited] = useState(false);
  const [keyError, setKeyError] = useState("");

  // 分頁標題帶題目名（WCAG 2.4.2）；題目非同步載入後由登記事件更新。
  useEffect(() => {
    if (!problemId || !problem) return;
    const path = `/oj/${problemId}`;
    setDetailTitle(path, detailTitle(problem.title, "線上判題"));
    return () => setDetailTitle(path, null);
  }, [problemId, problem?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => {
    if (!problemId) return;
    apiGet<{ problem: OjProblem; mySubmissions: MySubmission[] }>(
      `/api/oj/problems/${encodeURIComponent(problemId)}`
    )
      .then((data) => {
        setProblem(data.problem);
        setHistory(data.mySubmissions ?? []);
        setEdited((wasEdited) => {
          if (!wasEdited) {
            const draft = loadDraft(`judge:${data.problem.id}`, profileId);
            const recent = (data.mySubmissions ?? [])[0]?.code;
            if (draft != null) setCode(draft);
            else if (recent) setCode(recent);
          }
          return wasEdited;
        });
      })
      .catch((err: Error) => setError(err.message || "讀取題目失敗。"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemId, profileId]);

  useEffect(() => {
    setEdited(false);
    setResult(null);
    setCode(STARTER);
    load();
  }, [load]);

  async function submit(useOwnKey = true) {
    if (judging || !problem) return;
    setJudging(true);
    setResult(null);
    setKeyError("");
    try {
      const data = await submitJudge<JudgeResult & { ok: boolean }>(problem.id, code, useOwnKey);
      setResult(data);
      if (data.verdict === "AC") toast.success("AC！全部測資通過。");
      else toast.error(`${VERDICT_LABEL[data.verdict] ?? data.verdict}，通過 ${data.passed}/${data.total} 組。`);
      load();
    } catch (err) {
      if (isJudgeKeyError(err)) setKeyError(err.message);
      else toast.error(err instanceof Error ? err.message : "判題失敗，請稍後再試。");
    } finally {
      setJudging(false);
    }
  }

  function updateCode(next: string) {
    setEdited(true);
    if (problemId) saveDraft(`judge:${problemId}`, profileId, next);
    setCode(next);
  }

  function onEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (isSubmitShortcut(e)) {
      e.preventDefault();
      void submit();
      return;
    }
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart, selectionEnd } = el;
    const next = code.slice(0, selectionStart) + "    " + code.slice(selectionEnd);
    updateCode(next);
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = selectionStart + 4;
    });
  }

  if (error) return <LoadError message={error} onRetry={() => { setError(""); load(); }} />;
  if (!problem) {
    return (
      <p role="status" aria-busy="true" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> 載入題目中…
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to="/oj" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> 回題庫
        </Link>
        <h1 className="text-2xl font-black tracking-tight">
          <span className="mr-2 font-mono text-base font-normal text-muted-foreground">{problem.id}</span>
          {problem.title}
        </h1>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge variant="secondary">{OJ_CATEGORIES[problem.category] ?? problem.category}</Badge>
          <Badge variant="secondary">{problem.difficulty}</Badge>
          {problem.tags.map((t) => <Badge key={t} variant="outline">{t}</Badge>)}
          <Badge variant="outline">共 {problem.testCount} 組測資</Badge>
          {OJ_LESSON_LINKS[problem.id] && (
            <Badge variant="outline">
              對應第 {OJ_LESSON_LINKS[problem.id].lessonNumber} 課・建議
              {OJ_LESSON_LINKS[problem.id].timing}練習
            </Badge>
          )}
        </div>
        {OJ_LESSON_LINKS[problem.id] && (
          <p className="mt-2 text-sm text-muted-foreground">
            這題對應實戰主線第 {OJ_LESSON_LINKS[problem.id].lessonNumber} 課，建議
            {OJ_LESSON_LINKS[problem.id].timing}再來挑戰。
            <Link
              to={`/learn/${OJ_LESSON_LINKS[problem.id].lessonId}`}
              className="ml-2 text-blue-600 underline"
            >
              前往第 {OJ_LESSON_LINKS[problem.id].lessonNumber} 課
            </Link>
          </p>
        )}
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6 text-sm leading-relaxed">
          <p className="whitespace-pre-wrap">{problem.statement}</p>
          <div>
            <h2 className="mb-1 font-bold">輸入說明</h2>
            <p className="whitespace-pre-wrap">{problem.inputSpec}</p>
          </div>
          <div>
            <h2 className="mb-1 font-bold">輸出說明</h2>
            <p className="whitespace-pre-wrap">{problem.outputSpec}</p>
          </div>
          <div>
            <h2 className="mb-1 font-bold">限制</h2>
            <p className="whitespace-pre-wrap">{problem.constraints}</p>
          </div>
          {problem.samples.map((s, i) => (
            <div key={i} className="grid gap-3 sm:grid-cols-2">
              <div>
                <h3 className="mb-1 font-bold">範例輸入 {i + 1}</h3>
                <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs">{s.input}</pre>
              </div>
              <div>
                <h3 className="mb-1 font-bold">範例輸出 {i + 1}</h3>
                <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs">{s.output}</pre>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <JudgeKeySettings />

      <Card>
        <CardHeader className="pb-2">
          <CardTitle as="h2" className="text-base">你的程式（Java，class 名稱固定 Main）</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <textarea
            value={code}
            onChange={(e) => updateCode(e.target.value)}
            onKeyDown={onEditorKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            aria-label="你的 Java 程式碼"
            className="h-80 w-full rounded-md border bg-background p-3 font-mono text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex items-center gap-3">
            <Button onClick={() => void submit()} disabled={judging}>
              {judging
                ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> 判題中（約 5–15 秒）…</>
                : <><Play className="mr-2 h-4 w-4" /> 送出判題</>}
            </Button>
            <span className="text-xs text-muted-foreground">送出間隔至少 10 秒，每日上限 100 次。編輯會自動儲存草稿。{SUBMIT_SHORTCUT_HINT}。</span>
            <Button
              variant="outline"
              onClick={() => {
                if (window.confirm("還原範本會清掉目前的程式（草稿也會清除），確定嗎？")) {
                  if (problemId) clearDraft(`judge:${problemId}`, profileId);
                  setEdited(true);
                  setCode(STARTER);
                }
              }}
            >
              還原範本
            </Button>
            <AiDebugLink problemId={problem.id} title={problem.title} code={code} verdict={result?.verdict} />
          </div>
          <HintBox
            hint={OJ_HINTS[problem.id]}
            failedAttempts={history.filter((h) => h.verdict !== "AC").length}
            ac={history.some((h) => h.verdict === "AC")}
          />

          {keyError && (
            <JudgeKeyErrorNotice
              message={keyError}
              judging={judging}
              onFallback={() => void submit(false)}
            />
          )}
          {result && <JudgeResultPanel result={result} />}
          <SolutionUnlock
            problemId={problem.id}
            failedAttempts={history.filter((h) => h.verdict !== "AC").length}
            ac={history.some((h) => h.verdict === "AC")}
          />
        </CardContent>
      </Card>

      {(() => {
        const idx = OJ_ORDER.indexOf(problem.id);
        const prevId = idx > 0 ? OJ_ORDER[idx - 1] : null;
        const nextId = idx >= 0 && idx < OJ_ORDER.length - 1 ? OJ_ORDER[idx + 1] : null;
        if (!prevId && !nextId) return null;
        return (
          <nav aria-label="題目上下題導覽" className="flex flex-wrap items-center justify-between gap-2">
            {prevId ? (
              <Link to={`/oj/${prevId}`} className="rounded-xl border px-4 py-2 text-sm">
                ← 上一題 {prevId}
              </Link>
            ) : (
              <span />
            )}
            {nextId && (
              <Link to={`/oj/${nextId}`} className="rounded-xl border px-4 py-2 text-sm">
                下一題 {nextId} →
              </Link>
            )}
          </nav>
        );
      })()}

      {history.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="h2" className="text-base">我的送出紀錄</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {history.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center gap-2 text-sm">
                <Badge className={verdictClass(h.verdict)} variant="secondary">{h.verdict}</Badge>
                <span>{h.passed}/{h.total}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(h.created_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}
                </span>
                <Button
                  variant="ghost" size="sm" className="min-h-11 px-2 text-xs"
                  onClick={() => updateCode(h.code)}
                >
                  載入這份程式
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
