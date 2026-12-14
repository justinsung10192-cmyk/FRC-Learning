// 判題求助共用元件（課程判題區與 OJ 題目頁共用）：
// WA 失敗測資（輸入/預期/實際）、RE 錯誤訊息、提示、參考解解鎖、AI 除錯入口。
// 參考解走後端 GET /api/oj/problems/:id/solution（失敗 >=5 次或已 AC 解鎖）。
import { useState } from "react";
import { Link } from "react-router-dom";
import { apiGet, ApiError } from "../lib/api";

export interface JudgeFailure {
  index?: number;
  input: string;
  expected: string;
  actual: string;
}

export interface JudgeResultLike {
  verdict: string;
  passed: number;
  total: number;
  results: { index: number; verdict: string; timeMs: number | null }[];
  compileError?: string;
  failure?: JudgeFailure | null;
  runtimeError?: string | null;
}

export const VERDICT_LABEL: Record<string, string> = {
  AC: "AC 通過",
  WA: "WA 答案錯誤",
  CE: "CE 編譯錯誤",
  RE: "RE 執行錯誤",
  TLE: "TLE 逾時",
};

const SOLUTION_REQUIRED_FAILURES = 5;

function CodeBlock({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <pre className="mt-0.5 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">
        {text === "" ? "（空白）" : text}
      </pre>
    </div>
  );
}

/** 判題結果面板：verdict、逐組結果、CE/WA/RE 細節。 */
export function JudgeResultPanel({ result }: { result: JudgeResultLike }) {
  return (
    <div className="mt-3 space-y-2 rounded-lg border p-3">
      <p className="font-bold">
        <span className={result.verdict === "AC" ? "text-green-700" : "text-red-700"}>
          {VERDICT_LABEL[result.verdict] ?? result.verdict}
        </span>
        <span className="ml-2 text-sm font-normal">
          通過 {result.passed}/{result.total} 組測資
        </span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {result.results.map((r) => (
          <span
            key={r.index}
            className={`rounded-full px-2 py-0.5 text-xs ${
              r.verdict === "AC" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
            }`}
          >
            #{r.index} {r.verdict}
            {r.timeMs != null ? ` ${r.timeMs}ms` : ""}
          </span>
        ))}
      </div>
      {result.compileError && (
        <CodeBlock label="編譯錯誤訊息（先看第一個 error 的行號）" text={result.compileError} />
      )}
      {result.failure && (
        <div className="space-y-2">
          <p className="text-sm font-medium">
            第一組失敗測資{result.failure.index != null ? `（第 ${result.failure.index} 組）` : ""}：
            用這組輸入自己跑一次，比較預期與實際輸出差在哪。
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <CodeBlock label="輸入" text={result.failure.input} />
            <CodeBlock label="預期輸出" text={result.failure.expected} />
            <CodeBlock label="你的實際輸出" text={result.failure.actual} />
          </div>
        </div>
      )}
      {result.runtimeError && (
        <CodeBlock
          label="執行錯誤訊息（常見：讀不到輸入、陣列越界、除以零）"
          text={result.runtimeError}
        />
      )}
    </div>
  );
}

/** 每題提示（折疊，先自己想再展開）。 */
export function HintBox({ hint }: { hint?: string }) {
  if (!hint) return null;
  return (
    <details className="mt-2 rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">提示（先自己想過再展開）</summary>
      <p className="mt-2 text-slate-600">{hint}</p>
    </details>
  );
}

/**
 * 參考解解鎖：顯示失敗次數進度（x/5），已 AC 或失敗 >=5 次可按鈕載入參考解。
 * failedAttempts / ac 由呼叫端依自己的送出紀錄計算；後端仍是最終裁決。
 */
export function SolutionUnlock({
  problemId,
  failedAttempts,
  ac,
}: {
  problemId: string;
  failedAttempts: number;
  ac: boolean;
}) {
  const [solution, setSolution] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [serverFailed, setServerFailed] = useState<number | null>(null);
  const shownFailed = serverFailed ?? failedAttempts;
  const unlocked = ac || shownFailed >= SOLUTION_REQUIRED_FAILURES;

  const load = async () => {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiGet<{ solution?: string; failedAttempts?: number }>(
        `/api/oj/problems/${encodeURIComponent(problemId)}/solution`,
      );
      if (typeof data.failedAttempts === "number") setServerFailed(data.failedAttempts);
      setSolution(data.solution ?? "");
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        const d = err.data as { failedAttempts?: number } | null;
        if (d && typeof d.failedAttempts === "number") setServerFailed(d.failedAttempts);
        setError(
          `參考解尚未解鎖：已失敗 ${d?.failedAttempts ?? shownFailed} 次，失敗滿 ${SOLUTION_REQUIRED_FAILURES} 次或 AC 後即可查看。先看提示與失敗測資再試。`,
        );
      } else {
        setError(err instanceof Error ? err.message : "載入參考解失敗，請稍後再試。");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">參考解</span>
        {ac ? (
          <span className="text-xs text-green-700">已 AC，可查看參考解對照寫法。</span>
        ) : (
          <span className="text-xs text-muted-foreground">
            解鎖進度：已失敗 {Math.min(shownFailed, SOLUTION_REQUIRED_FAILURES)} /{" "}
            {SOLUTION_REQUIRED_FAILURES} 次（失敗滿 {SOLUTION_REQUIRED_FAILURES} 次或 AC 後解鎖）
          </span>
        )}
        {!solution && (
          <button
            onClick={load}
            disabled={loading || !unlocked}
            className="rounded-xl border px-3 py-1 text-sm disabled:opacity-50"
          >
            {loading ? "載入中…" : unlocked ? "查看參考解" : "尚未解鎖"}
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-red-600">{error}</p>}
      {solution != null && (
        <div className="mt-2">
          <CodeBlock label="參考解（看懂思路後，建議自己重寫一次）" text={solution} />
        </div>
      )}
    </div>
  );
}

/** AI 除錯入口：帶題目上下文（題號/標題/目前程式）到 /ai 預填。 */
export function AiDebugLink({
  problemId,
  title,
  code,
  verdict,
}: {
  problemId: string;
  title?: string;
  code: string;
  verdict?: string;
}) {
  const question =
    `我在寫判題題目 ${problemId}${title ? `「${title}」` : ""}` +
    (verdict ? `，送出結果是 ${VERDICT_LABEL[verdict] ?? verdict}` : "") +
    "，請幫我看程式哪裡有問題、給修正方向，不要直接給完整答案。";
  const params = new URLSearchParams({ q: question, code });
  return (
    <Link
      to={`/ai?${params.toString()}`}
      className="rounded-xl border px-3 py-1 text-sm"
    >
      AI 除錯（帶這題去問）
    </Link>
  );
}
