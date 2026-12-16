// 模擬「寫程式控制」面板：編輯器 + 執行/停止/重置 + 目標判定。
// 學員 Java 子集程式經白名單轉換後在 Web Worker 隔離執行，每 20ms 一 tick。
import { useEffect, useRef, useState } from "react";
import type { SimulationHandle, SimulationType } from "../lib/simulations";
import { SIM_CODE_TASKS, StudentCodeRunner, transpileStudentJava } from "../lib/sim-code";

interface Props {
  simType: SimulationType;
  simRef: React.RefObject<SimulationHandle | null>;
}

export default function SimCodePanel({ simType, simRef }: Props) {
  const task = SIM_CODE_TASKS[simType];
  const [code, setCode] = useState(task.starter);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ success: boolean; text: string } | null>(null);
  const runnerRef = useRef<StudentCodeRunner | null>(null);
  const stopFlagRef = useRef(false);

  // 切換模擬種類時重置編輯器與執行狀態。
  useEffect(() => {
    setCode(SIM_CODE_TASKS[simType].starter);
    setError("");
    setResult(null);
    return () => {
      stopFlagRef.current = true;
      runnerRef.current?.terminate();
      runnerRef.current = null;
    };
  }, [simType]);

  const stop = () => {
    stopFlagRef.current = true;
    runnerRef.current?.terminate();
    runnerRef.current = null;
    setRunning(false);
  };

  const reset = () => {
    stop();
    setError("");
    setResult(null);
    simRef.current?.codeReset?.();
  };

  const run = async () => {
    const sim = simRef.current;
    if (!sim?.codeReset || !sim?.codeStep) {
      setError("這個模擬還不支援寫程式模式。");
      return;
    }
    setError("");
    setResult(null);
    let transpiled;
    try {
      transpiled = transpileStudentJava(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "程式有問題，請檢查。");
      return;
    }
    if (transpiled.params.length !== task.sensorNames.length) {
      setError(
        "calculate 參數不對，這個模擬的簽名是 double calculate(" +
          task.sensorNames.map((n) => "double " + n).join(", ") +
          ")。"
      );
      return;
    }
    if (task.outputFields) {
      const missing = task.outputFields.filter((f) => !transpiled.fields.includes(f));
      if (missing.length > 0) {
        setError("缺少輸出欄位宣告：" + missing.map((f) => "double " + f + " = 0;").join(" "));
        return;
      }
    }
    stop();
    stopFlagRef.current = false;
    const runner = new StudentCodeRunner(transpiled.js);
    runnerRef.current = runner;
    setRunning(true);
    const startedAt = performance.now();
    try {
      await runner.init();
      let sensors = sim.codeReset();
      while (!stopFlagRef.current) {
        const tickStart = performance.now();
        const inputs = task.sensorNames.map((n) => sensors[n] ?? 0);
        const output = await runner.tick(inputs);
        if (stopFlagRef.current) break;
        const res = sim.codeStep(output);
        sensors = res.sensors;
        if (res.done) {
          const secs = ((performance.now() - startedAt) / 1000).toFixed(1);
          setResult({
            success: res.success,
            text: (res.success ? "成功！" : "未達成。") + res.detail + "（用時 " + secs + " 秒）"
          });
          break;
        }
        const elapsed = performance.now() - tickStart;
        if (elapsed < 20) await new Promise((r) => setTimeout(r, 20 - elapsed));
      }
    } catch (err) {
      if (!stopFlagRef.current) {
        setError(err instanceof Error ? err.message : "執行失敗。");
      }
    } finally {
      runner.terminate();
      if (runnerRef.current === runner) runnerRef.current = null;
      setRunning(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-slate-50 p-3 text-sm">
        <p className="font-medium">程式任務</p>
        <p className="mt-1">{task.goal}</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-slate-600">
          {task.apiDoc.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          這是 Java 子集即時執行：支援欄位、if / for / while、Math 常用函式；不支援陣列、字串、class 與 WPILib 物件。
        </p>
      </div>
      <textarea
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Tab") {
            e.preventDefault();
            const el = e.currentTarget;
            const { selectionStart, selectionEnd } = el;
            const next = code.slice(0, selectionStart) + "  " + code.slice(selectionEnd);
            setCode(next);
            requestAnimationFrame(() => {
              el.selectionStart = el.selectionEnd = selectionStart + 2;
            });
          }
        }}
        spellCheck={false}
        rows={16}
        className="w-full rounded-lg border bg-slate-900 p-3 font-mono text-sm text-slate-100"
        aria-label="模擬控制程式編輯器"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button"
          onClick={run}
          disabled={running}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {running ? "執行中…" : "執行程式"}
        </button>
        <button type="button" onClick={stop} disabled={!running} className="rounded-xl border px-4 py-2 text-sm disabled:opacity-50">
          停止
        </button>
        <button type="button" onClick={reset} className="rounded-xl border px-4 py-2 text-sm">
          重置模擬
        </button>
        <button type="button"
          onClick={() => setCode(task.starter)}
          className="rounded-xl border px-4 py-2 text-sm"
        >
          還原範本
        </button>
      </div>
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}
      {result && (
        <p
          className={
            "rounded-lg p-3 text-sm font-medium " +
            (result.success ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800")
          }
        >
          {result.text}
        </p>
      )}
      <details className="rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">提示</summary>
        <p className="mt-2 text-slate-600">{task.hint}</p>
      </details>
    </div>
  );
}
