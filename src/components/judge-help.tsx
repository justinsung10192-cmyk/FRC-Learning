// 判題求助共用元件（課程判題區與 OJ 題目頁共用）：
// WA 失敗測資（輸入/預期/實際）、RE 錯誤訊息、提示、參考解解鎖、AI 除錯入口。
// 參考解走後端 GET /api/oj/problems/:id/solution（失敗 >=5 次或已 AC 解鎖）。
import { useState } from "react";
import { Link } from "react-router-dom";
import { apiGet, ApiError } from "../lib/api";
import { diffOutputs, explainJavaError, hintTiers } from "../lib/teaching";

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
  /** 答錯早停：第一組非 AC 即停，其餘測資未判（省判題額度）。 */
  earlyStopped?: boolean;
  failedIndex?: number | null;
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
      <pre tabIndex={0} role="group" aria-label={`${label}（可捲動）`} className="mt-0.5 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100">
        {text === "" ? "（空白）" : text}
      </pre>
    </div>
  );
}

/** 判題結果面板：verdict、逐組結果、CE/WA/RE 細節。 */
export function JudgeResultPanel({ result }: { result: JudgeResultLike }) {
  return (
    <div className="mt-3 space-y-2 rounded-lg border p-3">
      <p className="font-bold" role="status">
        <span className={result.verdict === "AC" ? "text-green-700" : "text-red-700"}>
          {VERDICT_LABEL[result.verdict] ?? result.verdict}
        </span>
        <span className="ml-2 text-sm font-normal">
          通過 {result.passed}/{result.total} 組測資
          {result.earlyStopped
            ? `（在第 ${result.failedIndex ?? result.results.length} 組失敗即早停，其餘未判，省判題額度）`
            : result.failedIndex != null
              ? `（在第 ${result.failedIndex} 組失敗）`
              : ""}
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
        <>
          <ErrorExplanationBox raw={result.compileError} />
          <CodeBlock label="編譯錯誤訊息原文（先看第一個 error 的行號）" text={result.compileError} />
        </>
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
          <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
            差異定位：{diffOutputs(result.failure.expected, result.failure.actual)}
          </p>
        </div>
      )}
      {result.runtimeError && (
        <>
          <ErrorExplanationBox raw={result.runtimeError} />
          <CodeBlock label="執行錯誤訊息原文" text={result.runtimeError} />
        </>
      )}
    </div>
  );
}

/** 錯誤翻譯框：把 javac/執行錯誤翻成下一步（原文仍保留在下方）。 */
export function ErrorExplanationBox({ raw }: { raw: string }) {
  const explanations = explainJavaError(raw);
  if (explanations.length === 0) return null;
  return (
    <div className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-medium">這大概是什麼問題、下一步做什麼：</p>
      <ul className="list-disc space-y-1 pl-5">
        {explanations.map((e, i) => (
          <li key={i}>
            <span className="font-medium">
              {e.title}
              {e.line != null ? `（第 ${e.line} 行附近）` : ""}：
            </span>
            {e.nextStep}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 分層提示：方向（隨時）→ 關鍵概念（失敗 1 次）→ 接近答案（失敗 3 次或已通過）。
 * failedAttempts/ac 由呼叫端傳入；未傳時維持舊呼叫端全開行為。
 */
export function HintBox({
  hint,
  goal,
  failedAttempts,
  ac = false,
}: {
  hint?: string;
  goal?: string;
  /** 未傳入時（舊呼叫端）維持原本全開行為，不突然鎖住既有提示。 */
  failedAttempts?: number;
  ac?: boolean;
}) {
  if (!hint) return null;
  const shownFailed = failedAttempts ?? 99;
  const tiers = hintTiers(hint, goal, shownFailed, ac);
  return (
    <div className="mt-2 space-y-2 rounded-lg border p-3 text-sm">
      <p className="font-medium">
        提示（分層解鎖）
        <span className="ml-2 text-xs font-normal text-muted-foreground">
          {failedAttempts != null ? `已失敗 ${failedAttempts} 次；` : ""}失敗 1 次開關鍵概念、3 次開接近答案的做法
        </span>
      </p>
      {tiers.map((tier) =>
        tier.unlocked ? (
          <details key={tier.level} className="rounded-lg border p-2" open={tier.level === 1}>
            <summary className="flex min-h-11 cursor-pointer items-center font-medium">
              {tier.label}
            </summary>
            <p className="mt-1 text-slate-600">{tier.text}</p>
          </details>
        ) : (
          <p key={tier.level} className="rounded-lg bg-slate-50 p-2 text-slate-500">
            🔒 {tier.label}：再失敗 {tier.requiredFailures - shownFailed} 次解鎖
            （先依上一層提示自己試）
          </p>
        ),
      )}
    </div>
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
          <button type="button"
            onClick={load}
            disabled={loading || !unlocked}
            aria-busy={loading}
            className="min-h-11 rounded-xl border px-3 py-1 text-sm disabled:opacity-50"
          >
            {loading ? "載入中…" : unlocked ? "查看參考解" : "尚未解鎖"}
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-red-600">{error}</p>}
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
      className="inline-flex min-h-11 items-center rounded-xl border px-3 py-1 text-sm"
    >
      AI 除錯（帶這題去問）
    </Link>
  );
}
