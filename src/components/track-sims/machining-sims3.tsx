// 加工模擬器第三批（2026-12-15）：度量衡單位換算（unit-conversion）、
// 成形原理（forming-process）。判定純函式與題庫在 machining-sim-logic3.ts
// （參數查證註記在該檔檔頭）。手機可用：觸控目標 ≥44px、輸入框全寬。
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { useState } from "react";
import type { SimProps } from "./sim-logic";
import {
  FORMING_PROCESSES,
  FORMING_QUESTIONS,
  UNIT_PASS_MIN_CORRECT,
  UNIT_QUESTIONS,
  formingResult,
  unitConversionResult,
} from "./machining-sim-logic3";
import {
  SimShell,
  SimFeedback,
  useSimPass,
  simButtonClass,
  simInputClass,
} from "./shared";

// ---------------- 共用小元件 ----------------

function OptionButtons({
  label,
  options,
  value,
  onChange,
  mark,
}: {
  label: string;
  options: readonly { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
  mark?: boolean;
}) {
  const selectedIndex = options.findIndex((x) => x.id === value);
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        {label}
        {mark !== undefined && (
          <span className={mark ? "ml-2 font-bold text-green-700" : "ml-2 font-bold text-red-600"}>
            {mark ? "✓" : "✗"}
          </span>
        )}
      </legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label} onKeyDown={radioGroupKeyDown}>
        {options.map((option, optionIdx) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={value === option.id}
            tabIndex={radioTabIndex(optionIdx, selectedIndex >= 0 ? selectedIndex : null)}
            onClick={() => onChange(option.id)}
            className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm ${
              value === option.id ? "border-blue-600 bg-blue-50 font-medium dark:bg-blue-950" : ""
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

// ---------------- 1. 度量衡單位換算（unit-conversion） ----------------

/** inch/mm 對照尺：上排 inch 刻度、下排 mm 刻度，看 1 inch = 25.4 mm。 */
function RulerSvg() {
  const x0 = 30;
  const pxPerMm = 5.5;
  const width = x0 + 80 * pxPerMm + 10;
  const inchTicks = [0, 0.5, 1, 1.5, 2, 2.5, 3];
  const mmTicks = [0, 10, 20, 25.4, 30, 40, 50, 50.8, 60, 70, 76.2];
  return (
    <svg
      viewBox={`0 0 ${width} 92`}
      className="block w-full rounded-xl border bg-slate-50 dark:bg-slate-900"
      role="img"
      aria-label="英吋與毫米對照尺：1 inch 對齊 25.4 mm，2 inch 對齊 50.8 mm"
    >
      <rect x={x0} y={18} width={76.2 * pxPerMm} height={34} fill="#fde68a" stroke="#b45309" />
      {inchTicks.map((inch) => {
        const x = x0 + inch * 25.4 * pxPerMm;
        return (
          <g key={`in-${inch}`}>
            <line x1={x} y1={18} x2={x} y2={inch % 1 === 0 ? 36 : 28} stroke="#92400e" strokeWidth={1.5} />
            <text x={x} y={14} textAnchor="middle" fontSize={10} fill="#92400e">
              {inch}&quot;
            </text>
          </g>
        );
      })}
      {mmTicks.map((mm) => {
        const x = x0 + mm * pxPerMm;
        const highlight = mm === 25.4 || mm === 50.8;
        return (
          <g key={`mm-${mm}`}>
            <line
              x1={x}
              y1={52}
              x2={x}
              y2={highlight ? 34 : 44}
              stroke={highlight ? "#dc2626" : "#475569"}
              strokeWidth={highlight ? 2 : 1}
            />
            <text
              x={x}
              y={66}
              textAnchor="middle"
              fontSize={10}
              fontWeight={highlight ? "bold" : "normal"}
              fill={highlight ? "#dc2626" : "#475569"}
            >
              {mm}
            </text>
          </g>
        );
      })}
      <text x={width / 2} y={84} textAnchor="middle" fontSize={11} fontWeight="bold" fill="#334155">
        1 inch = 25.4 mm；1 mil（thou）= 0.001 inch = 0.0254 mm
      </text>
    </svg>
  );
}

export function UnitConversionSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [attempts, setAttempts] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean> | null>(null);
  const [correctCount, setCorrectCount] = useState<number | null>(null);

  const check = () => {
    const outcome = unitConversionResult(answers);
    setChecked(outcome.perItem);
    setCorrectCount(outcome.correct);
    if (outcome.passed) {
      pass({ sim: "unit-conversion", correct: outcome.correct, total: outcome.total, attempts: attempts + 1 });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "unit-conversion", correct: outcome.correct });
    }
  };

  const wrongQuestions = checked
    ? UNIT_QUESTIONS.filter((q) => !checked[q.id])
    : [];

  return (
    <SimShell
      title="📏 度量衡：英制與公制換算"
      goal={`FRC 市售零件常用英制標示。完成 ${UNIT_QUESTIONS.length} 題換算與螺紋判讀，答對至少 ${UNIT_PASS_MIN_CORRECT} 題通過；數值題在容差內即可，答錯會給換算步驟。`}
      passed={passed}
    >
      <RulerSvg />
      <div className="rounded-xl border bg-slate-50 p-3 text-sm dark:bg-slate-900">
        <p className="font-medium">換算速查（作答時可對照）</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
          <li>1 inch = 25.4 mm；mm → inch 除以 25.4</li>
          <li>1 mil（thou）= 0.001 inch = 0.0254 mm；1/16 inch = 1.5875 mm</li>
          <li>螺紋「公稱徑-TPI」：螺距 = 25.4 ÷ TPI（mm）；#10 號碼徑約 Ø4.83 mm，不是 10 mm</li>
          <li>英制與公制螺紋（#10-32 vs M5、1/4-20 vs M6）接近但不可互換</li>
        </ul>
      </div>
      {UNIT_QUESTIONS.map((q, i) =>
        q.kind === "numeric" ? (
          <div key={q.id} className="space-y-2">
            <label htmlFor={`unit-${q.id}`} className="block text-sm font-medium">
              {i + 1}. {q.prompt}
              {checked && (
                <span className={checked[q.id] ? "ml-2 font-bold text-green-700" : "ml-2 font-bold text-red-600"}>
                  {checked[q.id] ? "✓" : "✗"}
                </span>
              )}
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`unit-${q.id}`}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="輸入數值"
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                className={simInputClass}
              />
              <span className="text-sm text-muted-foreground">{q.unit}</span>
            </div>
          </div>
        ) : (
          <OptionButtons
            key={q.id}
            label={`${i + 1}. ${q.prompt}`}
            options={q.options}
            value={answers[q.id] ?? ""}
            onChange={(id) => setAnswers((p) => ({ ...p, [q.id]: id }))}
            mark={checked ? checked[q.id] : undefined}
          />
        ),
      )}
      <button type="button" className={simButtonClass} onClick={check}>
        檢查 {UNIT_QUESTIONS.length} 題
      </button>
      {correctCount !== null && (
        <SimFeedback
          kind={correctCount >= UNIT_PASS_MIN_CORRECT ? "ok" : "warn"}
          text={
            correctCount >= UNIT_PASS_MIN_CORRECT
              ? `答對 ${correctCount} / ${UNIT_QUESTIONS.length} 題，達門檻通過。${wrongQuestions.length > 0 ? "下方是答錯題的換算步驟，訂正一下觀念。" : "全部答對！"}`
              : `答對 ${correctCount} / ${UNIT_QUESTIONS.length} 題，未達 ${UNIT_PASS_MIN_CORRECT} 題門檻。看下方換算步驟修正後再檢查一次。`
          }
        />
      )}
      {wrongQuestions.length > 0 && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950">
          <p className="font-medium">答錯題換算步驟提示：</p>
          <ul className="list-disc space-y-1 pl-5">
            {wrongQuestions.map((q) => (
              <li key={q.id}>
                第 {UNIT_QUESTIONS.indexOf(q) + 1} 題：{q.hint}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 2. 成形原理（forming-process） ----------------

const processLabel = (id: string) =>
  FORMING_PROCESSES.find((p) => p.id === id)?.label ?? id;

export function FormingProcessSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [selections, setSelections] = useState<
    Record<string, { process?: string; reason?: string }>
  >({});
  const [attempts, setAttempts] = useState(0);
  const [checked, setChecked] = useState<Record<
    string,
    { processOk: boolean; reasonOk: boolean; bothOk: boolean }
  > | null>(null);
  const [summary, setSummary] = useState<{ bothCorrect: number; total: number } | null>(null);

  const check = () => {
    const outcome = formingResult(selections);
    setChecked(outcome.perItem);
    setSummary({ bothCorrect: outcome.bothCorrect, total: outcome.total });
    if (outcome.passed) {
      pass({
        sim: "forming-process",
        bothCorrect: outcome.bothCorrect,
        points: outcome.points,
        attempts: attempts + 1,
      });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "forming-process", bothCorrect: outcome.bothCorrect });
    }
  };

  const wrongQuestions = checked
    ? FORMING_QUESTIONS.filter((q) => !checked[q.id]?.bothOk)
    : [];

  return (
    <SimShell
      title="🏭 成形原理：選對製造方式"
      goal="依零件/材料情境選成形方式並選理由，8 個情境至少 7 個「方式＋理由」全對通過。先看六大成形分類，再逐題判斷。"
      passed={passed}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {FORMING_PROCESSES.map((p) => (
          <div key={p.id} className="rounded-xl border bg-slate-50 p-3 text-sm dark:bg-slate-900">
            <p className="font-medium">{p.label}</p>
            <p className="mt-0.5 text-muted-foreground">{p.blurb}</p>
          </div>
        ))}
      </div>
      {FORMING_QUESTIONS.map((q, i) => (
        <div key={q.id} className="space-y-3 rounded-xl border p-3">
          <p className="text-sm font-medium">
            情境 {i + 1}：{q.scenario}
            {checked && (
              <span className={checked[q.id]?.bothOk ? "ml-2 font-bold text-green-700" : "ml-2 font-bold text-red-600"}>
                {checked[q.id]?.bothOk ? "✓" : "✗"}
              </span>
            )}
          </p>
          <OptionButtons
            label="成形方式"
            options={q.processOptions.map((id) => ({ id, label: processLabel(id) }))}
            value={selections[q.id]?.process ?? ""}
            onChange={(id) =>
              setSelections((p) => ({ ...p, [q.id]: { ...p[q.id], process: id } }))
            }
            mark={checked ? checked[q.id]?.processOk : undefined}
          />
          <OptionButtons
            label="選擇理由"
            options={q.reasonOptions}
            value={selections[q.id]?.reason ?? ""}
            onChange={(id) =>
              setSelections((p) => ({ ...p, [q.id]: { ...p[q.id], reason: id } }))
            }
            mark={checked ? checked[q.id]?.reasonOk : undefined}
          />
        </div>
      ))}
      <button type="button" className={simButtonClass} onClick={check}>
        檢查 {FORMING_QUESTIONS.length} 個情境
      </button>
      {summary && (
        <SimFeedback
          kind={summary.bothCorrect >= 7 ? "ok" : "warn"}
          text={
            summary.bothCorrect >= 7
              ? `方式＋理由全對 ${summary.bothCorrect} / ${summary.total} 個情境，達門檻通過。${wrongQuestions.length > 0 ? "下方解析訂正未全對的情境。" : "全部答對！"}`
              : `方式＋理由全對 ${summary.bothCorrect} / ${summary.total} 個情境，未達 7 個門檻。看下方解析修正後再檢查一次。`
          }
        />
      )}
      {wrongQuestions.length > 0 && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950">
          <p className="font-medium">未全對情境解析：</p>
          <ul className="list-disc space-y-1 pl-5">
            {wrongQuestions.map((q) => (
              <li key={q.id}>
                情境 {FORMING_QUESTIONS.indexOf(q) + 1}（正解：{processLabel(q.answerProcess)}）：
                {q.explanation}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}
