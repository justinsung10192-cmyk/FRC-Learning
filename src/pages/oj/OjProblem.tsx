// 線上判題題目頁：敘述、範例、編輯器、送出判題、逐組結果、歷史送出。
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OJ_CATEGORIES } from "./OjIndex";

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

interface JudgeResult {
  verdict: string;
  passed: number;
  total: number;
  results: { index: number; verdict: string; timeMs: number | null }[];
  compileError?: string;
}

const STARTER = `import java.util.*;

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

function verdictClass(v: string) {
  return v === "AC"
    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
    : "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
}

export default function OjProblemPage() {
  const { problemId } = useParams();
  const [problem, setProblem] = useState<OjProblem | null>(null);
  const [history, setHistory] = useState<MySubmission[]>([]);
  const [error, setError] = useState("");
  const [code, setCode] = useState(STARTER);
  const [judging, setJudging] = useState(false);
  const [result, setResult] = useState<JudgeResult | null>(null);

  const load = useCallback(() => {
    if (!problemId) return;
    apiGet<{ problem: OjProblem; mySubmissions: MySubmission[] }>(
      `/api/oj/problems/${encodeURIComponent(problemId)}`
    )
      .then((data) => {
        setProblem(data.problem);
        setHistory(data.mySubmissions ?? []);
      })
      .catch((err: Error) => setError(err.message || "讀取題目失敗。"));
  }, [problemId]);

  useEffect(load, [load]);

  async function submit() {
    if (judging || !problem) return;
    setJudging(true);
    setResult(null);
    try {
      const data = await apiPost<JudgeResult & { ok: boolean }>("/api/oj/submit", {
        problemId: problem.id,
        code,
      });
      setResult(data);
      if (data.verdict === "AC") toast.success("AC！全部測資通過。");
      else toast.error(`${VERDICT_LABEL[data.verdict] ?? data.verdict}，通過 ${data.passed}/${data.total} 組。`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "判題失敗，請稍後再試。");
    } finally {
      setJudging(false);
    }
  }

  function onEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart, selectionEnd } = el;
    const next = code.slice(0, selectionStart) + "    " + code.slice(selectionEnd);
    setCode(next);
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = selectionStart + 4;
    });
  }

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!problem) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> 載入題目中…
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
        </div>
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

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">你的程式（Java，class 名稱固定 Main）</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={onEditorKeyDown}
            spellCheck={false}
            className="h-80 w-full rounded-md border bg-background p-3 font-mono text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex items-center gap-3">
            <Button onClick={submit} disabled={judging}>
              {judging
                ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> 判題中（約 5–15 秒）…</>
                : <><Play className="mr-2 h-4 w-4" /> 送出判題</>}
            </Button>
            <span className="text-xs text-muted-foreground">送出間隔至少 10 秒，每日上限 100 次。</span>
          </div>

          {result && (
            <div className="space-y-2 rounded-md border p-3">
              <p className="flex items-center gap-2 font-bold">
                <Badge className={verdictClass(result.verdict)} variant="secondary">
                  {VERDICT_LABEL[result.verdict] ?? result.verdict}
                </Badge>
                通過 {result.passed}/{result.total} 組測資
              </p>
              <div className="flex flex-wrap gap-1.5">
                {result.results.map((r) => (
                  <Badge key={r.index} className={verdictClass(r.verdict)} variant="secondary">
                    #{r.index} {r.verdict}{r.timeMs != null ? ` ${r.timeMs}ms` : ""}
                  </Badge>
                ))}
              </div>
              {result.compileError && (
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-xs">
                  {result.compileError}
                </pre>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {history.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">我的送出紀錄</CardTitle>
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
                  variant="ghost" size="sm" className="h-6 px-2 text-xs"
                  onClick={() => setCode(h.code)}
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
