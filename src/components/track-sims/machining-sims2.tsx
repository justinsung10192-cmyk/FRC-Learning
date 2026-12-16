import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
// 加工模擬器第二批（2026-12-14）：PPE/緊急處置、公差判定、手工具、
// 沉孔沉頭、板材下料、車床、銑床、依圖排工序、品檢。
// 判定純函式在 machining-sim-logic2.ts（參數查證註記在該檔檔頭）；
// 參數皆為教學參考值，UI 明示依刀具廠商建議與隊內設備調整。
// 手機可用：觸控目標 ≥44px、滑桿全寬、SVG 自適應寬度、排序用上下按鈕。
import { useMemo, useState } from "react";
import type { SimProps } from "./sim-logic";
import {
  blankAllowanceOk,
  choiceQuizResult,
  counterboreFit,
  countersinkFit,
  heightGaugeAligned,
  inspectionResult,
  latheCutResult,
  millingResult,
  nestingLayout,
  precedenceResult,
  sawHandDistanceOk,
  sequenceResult,
  setSelectionResult,
  toleranceJudge,
  type MillingMode,
} from "./machining-sim-logic2";
import {
  SimShell,
  SimFeedback,
  useSimPass,
  simButtonClass,
  simRangeClass,
  simSecondaryButtonClass,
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
            role="radio" aria-checked={value === option.id} tabIndex={radioTabIndex(optionIdx, options.findIndex((x) => x.id === value) >= 0 ? options.findIndex((x) => x.id === value) : null)}
            onClick={() => onChange(option.id)}
            className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm ${
              value === option.id
                ? "border-blue-600 bg-blue-50 font-medium dark:bg-blue-950"
                : ""
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  unit,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}：
      <span className="font-bold text-blue-700 dark:text-blue-300">
        {format ? format(value) : value} {unit}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={simRangeClass}
        aria-label={label}
        aria-valuetext={`${format ? format(value) : value} ${unit}`}
      />
    </label>
  );
}

/** 上下移動排序清單（手機不用拖曳）。 */
function OrderList({
  items,
  order,
  onChange,
}: {
  items: readonly { id: string; label: string }[];
  order: string[];
  onChange: (next: string[]) => void;
}) {
  const labelOf = (id: string) => items.find((i) => i.id === id)?.label ?? id;
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  return (
    <ol className="space-y-2">
      {order.map((id, index) => (
        <li key={id} className="flex items-center gap-2 rounded-xl border p-2 text-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 font-bold dark:bg-slate-800">
            {index + 1}
          </span>
          <span className="flex-1">{labelOf(id)}</span>
          <button
            type="button"
            aria-label={`上移：${labelOf(id)}`}
            disabled={index === 0}
            onClick={() => move(index, -1)}
            className="min-h-11 min-w-11 rounded-lg border px-2 disabled:opacity-30"
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`下移：${labelOf(id)}`}
            disabled={index === order.length - 1}
            onClick={() => move(index, 1)}
            className="min-h-11 min-w-11 rounded-lg border px-2 disabled:opacity-30"
          >
            ↓
          </button>
        </li>
      ))}
    </ol>
  );
}

const TEACHING_NOTE =
  "參數為教學參考值，實作以刀具廠商建議與隊內設備、隊內規定為準。";

// ---------------- 1. PPE 與緊急處置（machining-1 第二模擬） ----------------

const PPE_OPTIONS = [
  { id: "goggles", label: "護目鏡（有側邊防護）" },
  { id: "hair", label: "長髮綁起收好、取下戒指手錶掛繩" },
  { id: "gloves", label: "戴手套扶工件鑽孔" },
  { id: "clamp", label: "工件用虎鉗夾緊" },
  { id: "loose-sleeve", label: "寬鬆袖口捲高就好、抽繩垂著" },
  { id: "estop", label: "先確認緊急停止按鈕位置" },
] as const;
const PPE_CORRECT = ["goggles", "hair", "clamp", "estop"];

const EMERGENCY_STEPS = [
  { id: "first-aid", label: "幹部啟動急救／送醫（重傷不自行移動）" },
  { id: "estop", label: "立即按緊急停止" },
  { id: "report", label: "回報並記錄（含差一點出事的 near miss）" },
  { id: "call", label: "大聲呼救、通知幹部" },
  { id: "wait-stop", label: "等旋轉部位完全停止才靠近" },
] as const;
const EMERGENCY_ORDER = ["estop", "wait-stop", "call", "first-aid", "report"];

export function PPEEmergencySim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [ppe, setPpe] = useState<Set<string>>(new Set());
  const [order, setOrder] = useState<string[]>(EMERGENCY_STEPS.map((s) => s.id));
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  const toggle = (id: string) =>
    setPpe((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const check = () => {
    const ppeResult = setSelectionResult([...ppe], PPE_CORRECT);
    const seq = sequenceResult(order, EMERGENCY_ORDER);
    if (ppeResult.passed && seq.passed) {
      setFeedback({ kind: "ok", text: "防護準備正確，緊急處置順序也正確。記住：任何人都可以先按緊急停止，不需要請示。" });
      pass({ sim: "ppe-emergency", attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "ppe-emergency" });
    const hints: string[] = [];
    if (ppe.has("gloves")) hints.push("旋轉機械嚴禁戴手套——手套被捲入會把整隻手拉進去");
    if (ppe.has("loose-sleeve")) hints.push("寬鬆袖口與抽繩是捲入風險源，要收好或脫下");
    if (ppeResult.missing.length > 0) hints.push(`防護準備還缺 ${ppeResult.missing.length} 項（護目鏡、頭髮飾品、夾緊工件、確認緊急停止）`);
    if (!seq.passed) hints.push(`緊急處置順序有 ${seq.total - seq.correctPositions} 個位置不對：先停機、等完全停止、再呼救與急救、最後回報記錄`);
    setFeedback({ kind: "error", text: hints.join("；") + "。" });
  };

  return (
    <SimShell
      title="🦺 PPE 與緊急處置"
      goal="選出上鑽床前正確的防護準備（多選，不多不少），並把緊急處置步驟排成正確順序。"
      passed={passed}
    >
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">1. 要用鑽床鑽孔，哪些準備是正確的？（多選）</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {PPE_OPTIONS.map((option) => (
            <label
              key={option.id}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                ppe.has(option.id) ? "border-blue-600 bg-blue-50 font-medium dark:bg-blue-950" : ""
              }`}
            >
              <input
                type="checkbox"
                checked={ppe.has(option.id)}
                onChange={() => toggle(option.id)}
                className="h-5 w-5 shrink-0"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <p className="text-sm font-medium">2. 操作中工件鬆脫飛出、有人受傷，處置順序是？（用 ↑↓ 排序）</p>
        <OrderList items={EMERGENCY_STEPS} order={order} onChange={setOrder} />
      </div>
      <button type="button" className={simButtonClass} onClick={check}>
        檢查
      </button>
      {feedback && <SimFeedback kind={feedback.kind} text={feedback.text} />}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 2. 公差判定與量具選用（machining-2 第二模擬） ----------------

const TOLERANCE_CASES = [
  {
    id: "shaft",
    label: "軸徑 Ø20 ±0.02 mm，量得 20.015 mm",
    nominal: 20, plus: 0.02, minus: 0.02, measured: 20.015,
    gaugeAnswer: "digital-micrometer",
  },
  {
    id: "plate",
    label: "板長 120 ±0.5 mm，量得 120.62 mm",
    nominal: 120, plus: 0.5, minus: 0.5, measured: 120.62,
    gaugeAnswer: "caliper",
  },
  {
    id: "hole",
    label: "孔徑 Ø8 ±0.05 mm，量得 8.03 mm",
    nominal: 8, plus: 0.05, minus: 0.05, measured: 8.03,
    gaugeAnswer: "micrometer",
  },
] as const;

const GAUGE_OPTIONS = [
  { id: "ruler", label: "鋼尺（分辨力 0.5 mm）", resolution: 0.5 },
  { id: "caliper", label: "游標卡尺（分辨力 0.02 mm）", resolution: 0.02 },
  { id: "micrometer", label: "千分尺（分辨力 0.01 mm）", resolution: 0.01 },
  { id: "digital-micrometer", label: "數位千分尺（分辨力 0.001 mm）", resolution: 0.001 },
] as const;

export function ToleranceJudgeSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [gauges, setGauges] = useState<Record<string, string>>({});
  const [judgments, setJudgments] = useState<Record<string, string>>({});
  const [attempts, setAttempts] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean> | null>(null);

  const answerKey = useMemo(() => {
    const key: Record<string, string> = {};
    for (const c of TOLERANCE_CASES) {
      key[`${c.id}-gauge`] = c.gaugeAnswer;
      key[`${c.id}-judge`] = toleranceJudge(c.measured, c.nominal, c.plus, c.minus).passed ? "pass" : "fail";
    }
    return key;
  }, []);

  const check = () => {
    const selections: Record<string, string | undefined> = {};
    for (const c of TOLERANCE_CASES) {
      selections[`${c.id}-gauge`] = gauges[c.id];
      selections[`${c.id}-judge`] = judgments[c.id];
    }
    const outcome = choiceQuizResult(selections, answerKey);
    setChecked(outcome.perItem);
    if (outcome.passed) {
      pass({ sim: "tolerance-judge", correct: outcome.correct, attempts: attempts + 1 });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "tolerance-judge", correct: outcome.correct });
    }
  };

  return (
    <SimShell
      title="📏 公差帶判定與量具選用"
      goal="三個案例各選「分辨力足夠的最粗量具」並判定合格/不合格。選具原則：分辨力 ≤ 公差帶寬的 1/10（十分之一法則，教學指引）。"
      passed={passed}
    >
      {TOLERANCE_CASES.map((c) => {
        const band = c.plus + c.minus;
        const judge = toleranceJudge(c.measured, c.nominal, c.plus, c.minus);
        const lo = Math.min(judge.lowerMm, c.measured) - band * 0.6;
        const hi = Math.max(judge.upperMm, c.measured) + band * 0.6;
        const x = (v: number) => 20 + ((v - lo) / (hi - lo)) * 320;
        return (
          <div key={c.id} className="space-y-3 rounded-xl border p-3">
            <p className="text-sm font-medium">{c.label}</p>
            <svg viewBox="0 0 360 54" className="block w-full" role="img" aria-label={`${c.label} 公差帶示意`}>
              <line x1={20} y1={28} x2={340} y2={28} stroke="#94a3b8" strokeWidth={2} />
              <rect x={x(judge.lowerMm)} y={16} width={Math.max(2, x(judge.upperMm) - x(judge.lowerMm))} height={24} fill="#22c55e" opacity={0.35} />
              <line x1={x(judge.lowerMm)} y1={12} x2={x(judge.lowerMm)} y2={44} stroke="#16a34a" strokeWidth={2} />
              <line x1={x(judge.upperMm)} y1={12} x2={x(judge.upperMm)} y2={44} stroke="#16a34a" strokeWidth={2} />
              <path d={`M ${x(c.measured)} 6 l 6 10 h -12 Z`} fill={judge.passed ? "#2563eb" : "#dc2626"} />
              <text x={x(judge.lowerMm)} y={52} textAnchor="middle" fontSize={10} fill="#475569">{judge.lowerMm.toFixed(2)}</text>
              <text x={x(judge.upperMm)} y={52} textAnchor="middle" fontSize={10} fill="#475569">{judge.upperMm.toFixed(2)}</text>
              <text x={x(c.measured)} y={14} textAnchor="middle" fontSize={10} fontWeight="bold" fill={judge.passed ? "#2563eb" : "#dc2626"}>
                {c.measured}
              </text>
            </svg>
            <OptionButtons
              label="用哪種量具判定才可靠？"
              options={GAUGE_OPTIONS}
              value={gauges[c.id] ?? ""}
              onChange={(id) => setGauges((p) => ({ ...p, [c.id]: id }))}
              mark={checked ? checked[`${c.id}-gauge`] : undefined}
            />
            <OptionButtons
              label="這件合格嗎？"
              options={[
                { id: "pass", label: "合格" },
                { id: "fail", label: "不合格" },
              ]}
              value={judgments[c.id] ?? ""}
              onChange={(id) => setJudgments((p) => ({ ...p, [c.id]: id }))}
              mark={checked ? checked[`${c.id}-judge`] : undefined}
            />
          </div>
        );
      })}
      <button type="button" className={simButtonClass} onClick={check}>
        檢查六題
      </button>
      {checked && !Object.values(checked).every(Boolean) && (
        <SimFeedback
          kind="warn"
          text="提示：先算公差帶寬（上偏差＋下偏差），量具分辨力要 ≤ 帶寬/10；判定看量測值是否落在綠色公差帶內（含邊界）。"
        />
      )}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 3. 手工具選用與銼削（machining-3） ----------------

const HAND_TOOL_QUESTIONS = [
  {
    id: "deburr",
    label: "鑽孔後的孔口毛邊要去除，選什麼？",
    options: [
      { id: "deburr-tool", label: "去毛邊刀／銼刀輕修成微倒角" },
      { id: "hammer", label: "鎚子敲平" },
      { id: "screwdriver", label: "螺絲起子撬掉" },
    ],
    answer: "deburr-tool",
  },
  {
    id: "socket-m5",
    label: "拆 M5 內六角圓柱頭螺栓（ISO 4762），內六角扳手選幾 mm？",
    options: [
      { id: "3", label: "3 mm" },
      { id: "4", label: "4 mm" },
      { id: "5", label: "5 mm" },
    ],
    answer: "4",
  },
  {
    id: "hex-m6",
    label: "鎖 M6 六角頭螺栓（對邊寬 10 mm），扳手選幾 mm？",
    options: [
      { id: "8", label: "8 mm" },
      { id: "10", label: "10 mm" },
      { id: "13", label: "13 mm" },
    ],
    answer: "10",
  },
  {
    id: "thin-sheet",
    label: "手鋸鋸切 1.5 mm 薄鋁板，鋸條選？",
    options: [
      { id: "coarse", label: "粗齒（去料快）" },
      { id: "fine", label: "細齒（多齒同時接觸、不卡齒）" },
      { id: "any", label: "隨便，鋸條都一樣" },
    ],
    answer: "fine",
  },
  {
    id: "file-stroke",
    label: "銼削時哪個行程切削、回程怎麼做？",
    options: [
      { id: "push", label: "推程切削，回程抬起或卸力" },
      { id: "pull", label: "拉程切削，推程卸力" },
      { id: "both", label: "來回都用力磨最快" },
    ],
    answer: "push",
  },
] as const;

export function HandToolSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [stroke, setStroke] = useState(0); // 0 起點、1 推程末端
  const [attempts, setAttempts] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean> | null>(null);

  const answerKey = useMemo(
    () => Object.fromEntries(HAND_TOOL_QUESTIONS.map((q) => [q.id, q.answer])),
    [],
  );

  const check = () => {
    const outcome = choiceQuizResult(selections, answerKey);
    setChecked(outcome.perItem);
    if (outcome.passed) {
      pass({ sim: "hand-tool", correct: outcome.correct, attempts: attempts + 1 });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "hand-tool", correct: outcome.correct });
    }
  };

  const fileX = 60 + stroke * 150;
  return (
    <SimShell
      title="🔧 手工具選用與銼削方向"
      goal="五個情境選對工具與規格。先按推程/回程看銼刀怎麼動，再作答。"
      passed={passed}
    >
      <div className="space-y-2">
        <svg viewBox="0 0 360 120" className="block w-full rounded-xl border bg-slate-50 dark:bg-slate-900" role="img" aria-label="銼削推程回程示意">
          {/* 虎鉗與工件 */}
          <rect x={40} y={78} width={280} height={16} fill="#64748b" />
          <rect x={110} y={58} width={140} height={20} fill="#f59e0b" stroke="#b45309" />
          <text x={180} y={110} textAnchor="middle" fontSize={11} fill="#475569">虎鉗夾緊的工件</text>
          {/* 銼刀 */}
          <g transform={`translate(${fileX} ${stroke === 1 ? 44 : 34})`}>
            <rect x={0} y={0} width={130} height={12} fill="#94a3b8" stroke="#475569" />
            {Array.from({ length: 12 }, (_, i) => (
              <line key={i} x1={8 + i * 10} y1={12} x2={14 + i * 10} y2={4} stroke="#475569" strokeWidth={1.5} />
            ))}
            <rect x={-34} y={-2} width={34} height={16} rx={6} fill="#b45309" />
          </g>
          {stroke === 1 && (
            <g fill="#334155">
              <circle cx={300} cy={40} r={2.5} />
              <circle cx={312} cy={48} r={2} />
              <circle cx={292} cy={52} r={2} />
              <text x={306} y={30} fontSize={11} fill="#16a34a" fontWeight="bold">切屑產生</text>
            </g>
          )}
          <text x={180} y={18} textAnchor="middle" fontSize={12} fontWeight="bold" fill="#334155">
            {stroke === 1 ? "推程：銼齒咬入切削 →" : "回程：抬起卸力，不磨銼齒"}
          </text>
        </svg>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={simSecondaryButtonClass} onClick={() => setStroke(1)}>
            推程 →
          </button>
          <button type="button" className={simSecondaryButtonClass} onClick={() => setStroke(0)}>
            ← 回程（抬起）
          </button>
        </div>
      </div>
      {HAND_TOOL_QUESTIONS.map((q) => (
        <OptionButtons
          key={q.id}
          label={q.label}
          options={q.options}
          value={selections[q.id] ?? ""}
          onChange={(id) => setSelections((p) => ({ ...p, [q.id]: id }))}
          mark={checked ? checked[q.id] : undefined}
        />
      ))}
      <button type="button" className={simButtonClass} onClick={check}>
        檢查五題
      </button>
      {checked && !Object.values(checked).every(Boolean) && (
        <SimFeedback
          kind="warn"
          text="提示：內六角扳手規格小於螺栓公稱（M5 用 4 mm）；六角頭扳手看對邊寬（M6 是 10 mm）；薄板用細齒；銼刀只在推程切削。"
        />
      )}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 4. 沉孔沉頭選刀（machining-4 第二模擬） ----------------

// ISO 4762 M5 內六角圓柱頭：頭徑 Ø8.5、頭高 5.0；DIN 974-1 沉孔 Ø10×5.4；
// ISO 273 間隙孔中級 Ø5.5。ISO 10642 M5 沉頭：90°、理論頭徑 Ø11.2。
const CB_HEAD_DIA = 8.5;
const CB_HEAD_H = 5.0;
const CS_HEAD_DIA = 11.2;

export function CounterboreCountersinkSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [clearance, setClearance] = useState("");
  const [boreDia, setBoreDia] = useState(8);
  const [boreDepth, setBoreDepth] = useState(3.5);
  const [csAngle, setCsAngle] = useState("");
  const [csDia, setCsDia] = useState(9);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  const cb = counterboreFit(CB_HEAD_DIA, CB_HEAD_H, boreDia, boreDepth);
  const cs = countersinkFit(90, CS_HEAD_DIA, Number(csAngle || 0), csDia);
  const clearanceOk = clearance === "5.5";

  const check = () => {
    if (clearanceOk && cb.passed && cs.passed) {
      setFeedback({ kind: "ok", text: "沉孔與沉頭都齊平。記住：沉孔配圓柱頭（平底）、沉頭配錐形頭（公制 90°），間隙孔先鑽再擴沉孔。" });
      pass({ sim: "counterbore-countersink", boreDia, boreDepth, csDia, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "counterbore-countersink" });
    const hints: string[] = [];
    if (!clearanceOk) hints.push("M5 間隙孔（ISO 273 中級）是 Ø5.5，Ø4.2 是攻牙底孔、Ø5.0 螺栓穿不過");
    if (cb.status === "head-wont-fit") hints.push(`沉孔 Ø${boreDia} 小於頭徑 Ø${CB_HEAD_DIA}，螺栓頭根本放不進去（DIN 974 建議 Ø10）`);
    if (cb.status === "head-proud") hints.push(`沉孔深 ${boreDepth} mm 小於頭高 ${CB_HEAD_H} mm，螺栓頭會凸出板面`);
    if (cb.status === "too-deep") hints.push("沉孔太深：頭沉陷過多、浪費板厚，深度約頭高＋0～0.8 mm 即可");
    if (cs.status === "angle-mismatch") hints.push("公制沉頭螺栓（ISO 10642）是 90°，82° 是英制規格，混用頭只會壓在邊緣");
    if (cs.status === "head-proud") hints.push(`沉頭大徑 Ø${csDia} 小於頭徑 Ø${CS_HEAD_DIA}，頭會凸出`);
    if (cs.status === "too-large") hints.push("沉頭大徑過大，頭會沉陷、孔邊變薄");
    setFeedback({ kind: "error", text: hints.join("；") + "。" });
  };

  // 剖面圖比例：板厚 10mm → 80px，水平 1mm = 9px
  const px = 9;
  const plateTop = 30;
  const plateH = 80;
  const cx = 110;
  const boreW = boreDia * px;
  const boreH = boreDepth * (plateH / 10);
  const headW = CB_HEAD_DIA * px;
  const headH = CB_HEAD_H * (plateH / 10);
  const headY = plateTop + boreH - headH;
  const csCx = 270;
  const csHalfTop = (csDia * px) / 2;
  const csDepthPx = (csDia / 2) * (plateH / 10); // 90° 沉頭深 = 大徑/2

  return (
    <SimShell
      title="🕳️ 沉孔與沉頭選刀"
      goal="M5 螺栓要沉入 10 mm 板：選對間隙孔、把沉孔（圓柱頭）與沉頭（公制沉頭螺栓）都調到齊平。"
      passed={passed}
    >
      <svg viewBox="0 0 360 150" className="block w-full rounded-xl border bg-slate-50 dark:bg-slate-900" role="img" aria-label="沉孔與沉頭剖面示意">
        <rect x={20} y={plateTop} width={180} height={plateH} fill="#cbd5e1" stroke="#64748b" />
        <rect x={cx - boreW / 2} y={plateTop} width={boreW} height={boreH} fill="#f8fafc" stroke="#64748b" />
        <rect x={cx - 2.75 * px} y={plateTop + boreH} width={5.5 * px} height={plateH - boreH} fill="#f8fafc" stroke="#64748b" />
        <rect x={cx - headW / 2} y={headY} width={headW} height={headH} fill="#2563eb" opacity={0.85} />
        <rect x={cx - 2.5 * px} y={headY + headH} width={5 * px} height={plateH - boreH + 14} fill="#2563eb" opacity={0.6} />
        <text x={cx} y={plateTop + plateH + 22} textAnchor="middle" fontSize={11} fill="#334155">
          沉孔 Ø{boreDia}×深{boreDepth.toFixed(1)}（頭 Ø{CB_HEAD_DIA}×{CB_HEAD_H}）
        </text>
        <rect x={205} y={plateTop} width={140} height={plateH} fill="#cbd5e1" stroke="#64748b" />
        <path
          d={`M ${csCx - csHalfTop} ${plateTop} L ${csCx} ${plateTop + csDepthPx} L ${csCx + csHalfTop} ${plateTop} Z`}
          fill="#f8fafc" stroke="#64748b"
        />
        <path
          d={`M ${csCx - (CS_HEAD_DIA * px) / 2} ${plateTop + (csDia - CS_HEAD_DIA) * 4} L ${csCx} ${plateTop + (csDia - CS_HEAD_DIA) * 4 + (CS_HEAD_DIA / 2) * 8} L ${csCx + (CS_HEAD_DIA * px) / 2} ${plateTop + (csDia - CS_HEAD_DIA) * 4} Z`}
          fill="#dc2626" opacity={0.75}
        />
        <text x={csCx} y={plateTop + plateH + 22} textAnchor="middle" fontSize={11} fill="#334155">
          沉頭 Ø{csDia.toFixed(1)}（頭 Ø{CS_HEAD_DIA}）
        </text>
      </svg>
      <OptionButtons
        label="1. M5 螺栓穿過板的間隙孔選？"
        options={[
          { id: "4.2", label: "Ø4.2 mm" },
          { id: "5.0", label: "Ø5.0 mm" },
          { id: "5.5", label: "Ø5.5 mm" },
          { id: "6.6", label: "Ø6.6 mm" },
        ]}
        value={clearance}
        onChange={setClearance}
      />
      <SliderRow label="2. 沉孔直徑" value={boreDia} min={7} max={13} step={0.5} unit="mm" format={(v) => `Ø${v.toFixed(1)}`} onChange={setBoreDia} />
      <SliderRow label="3. 沉孔深度" value={boreDepth} min={2} max={9} step={0.2} unit="mm" format={(v) => v.toFixed(1)} onChange={setBoreDepth} />
      <p className="text-sm text-muted-foreground">
        即時狀態：{cb.status === "flush-ok" ? "✓ 螺栓頭齊平沉入" : cb.status === "head-wont-fit" ? "✗ 頭放不進沉孔" : cb.status === "head-proud" ? "✗ 螺栓頭凸出板面" : "✗ 沉得太深"}
        （徑向間隙 {cb.diameterClearanceMm.toFixed(1)} mm、沉陷 {cb.sinkMm.toFixed(1)} mm）
      </p>
      <OptionButtons
        label="4. 公制沉頭螺栓（ISO 10642）的沉頭刀夾角選？"
        options={[
          { id: "82", label: "82°" },
          { id: "90", label: "90°" },
          { id: "118", label: "118°（鑽頭尖角）" },
        ]}
        value={csAngle}
        onChange={setCsAngle}
      />
      <SliderRow label="5. 沉頭大徑" value={csDia} min={8} max={14} step={0.2} unit="mm" format={(v) => `Ø${v.toFixed(1)}`} onChange={setCsDia} />
      <button type="button" className={simButtonClass} onClick={check}>
        檢查
      </button>
      {feedback && <SimFeedback kind={feedback.kind} text={feedback.text} />}
      <p className="text-xs text-muted-foreground">
        規格來源：ISO 4762 頭徑/頭高、DIN 974-1 沉孔、ISO 273 間隙孔、ISO 10642 沉頭 90°。{TEACHING_NOTE}嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- 5. 板材排版與鋸切下料（machining-5） ----------------

// 板材 300×200，成品 118×78，毛坯 = 成品 + 每邊餘量；切縫 1.5 mm。
const SHEET = { length: 300, width: 200, partLength: 118, partWidth: 78, kerf: 1.5 };

export function SheetCuttingSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [rotated, setRotated] = useState(true);
  const [allowance, setAllowance] = useState(0);
  const [handDistance, setHandDistance] = useState(20);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  const blankLength = SHEET.partLength + allowance * 2;
  const blankWidth = SHEET.partWidth + allowance * 2;
  const layout = nestingLayout(SHEET.length, SHEET.width, blankLength, blankWidth, SHEET.kerf, rotated);
  const other = nestingLayout(SHEET.length, SHEET.width, blankLength, blankWidth, SHEET.kerf, !rotated);
  const bestCount = Math.max(layout.count, other.count);
  const allowanceResult = blankAllowanceOk(allowance);
  const distanceOk = sawHandDistanceOk(handDistance);

  const check = () => {
    if (layout.count === bestCount && layout.count > 0 && allowanceResult.passed && distanceOk) {
      setFeedback({
        kind: "ok",
        text: `排版 ${layout.count} 件、利用率 ${layout.utilizationPct.toFixed(0)}%，餘量與安全距離都正確。下刀前先劃線標出切線與件號。`,
      });
      pass({
        sim: "sheet-cutting",
        count: layout.count,
        utilizationPct: Math.round(layout.utilizationPct),
        allowanceMm: allowance,
        handDistanceMm: handDistance,
        attempts: attempts + 1,
      });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "sheet-cutting", count: layout.count });
    const hints: string[] = [];
    if (layout.count < bestCount) hints.push(`這個方向只能切 ${layout.count} 件，轉 90° 可以切 ${bestCount} 件——排版先比較兩個方向`);
    if (allowanceResult.status === "too-little") hints.push("餘量太少：鋸切面粗糙，直接鋸到成品尺寸修不回來，每邊留 0.5–1 mm");
    if (allowanceResult.status === "too-much") hints.push("餘量太多：浪費材料、後續修整工時大增，每邊 0.5–1 mm 即可");
    if (!distanceOk) hints.push("手離鋸齒太近：保持安全距離（教學參考 ≥50 mm，依隊內規定），小件用推桿送進");
    setFeedback({ kind: "error", text: hints.join("；") + "。" });
  };

  const scale = 320 / SHEET.length;
  const pl = (rotated ? blankWidth : blankLength) * scale;
  const pw = (rotated ? blankLength : blankWidth) * scale;

  return (
    <SimShell
      title="📐 板材排版與鋸切下料"
      goal={`300×200 板切成品 ${SHEET.partLength}×${SHEET.partWidth} 毛坯（切縫 ${SHEET.kerf} mm）：排到最多件、餘量正確、手保持安全距離。`}
      passed={passed}
    >
      <svg viewBox="0 0 360 260" className="block w-full rounded-xl border bg-slate-50 dark:bg-slate-900" role="img" aria-label="板材排版示意">
        <rect x={20} y={16} width={SHEET.length * scale} height={SHEET.width * scale} fill="#e2e8f0" stroke="#64748b" />
        {Array.from({ length: layout.rows }, (_, r) =>
          Array.from({ length: layout.cols }, (_, c) => (
            <g key={`${r}-${c}`}>
              <rect
                x={20 + c * (pl + SHEET.kerf * scale)}
                y={16 + r * (pw + SHEET.kerf * scale)}
                width={pl}
                height={pw}
                fill="#93c5fd"
                stroke="#2563eb"
              />
              <text
                x={20 + c * (pl + SHEET.kerf * scale) + pl / 2}
                y={16 + r * (pw + SHEET.kerf * scale) + pw / 2 + 4}
                textAnchor="middle"
                fontSize={11}
                fill="#1e3a8a"
              >
                毛坯
              </text>
            </g>
          )),
        )}
        <text x={180} y={16 + SHEET.width * scale + 20} textAnchor="middle" fontSize={11} fill="#475569">
          板材 300×200（灰色為餘料）
        </text>
      </svg>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className={simSecondaryButtonClass} onClick={() => setRotated((r) => !r)}>
          毛坯轉 90°（目前{rotated ? "直式" : "橫式"}）
        </button>
        <span className="font-medium">
          可切 {layout.count} 件（{layout.cols}×{layout.rows}）· 利用率 {layout.utilizationPct.toFixed(0)}% ·
          餘料 {(layout.wasteAreaMm2 / 100).toFixed(0)} cm²
        </span>
      </div>
      <SliderRow
        label="每邊修整餘量"
        value={allowance}
        min={0}
        max={3}
        step={0.5}
        unit="mm"
        format={(v) => v.toFixed(1)}
        onChange={setAllowance}
      />
      <p className="text-sm text-muted-foreground">
        毛坯尺寸 {blankLength}×{blankWidth} mm（成品 {SHEET.partLength}×{SHEET.partWidth}）
      </p>
      <SliderRow
        label="推送時手與鋸齒的距離"
        value={handDistance}
        min={0}
        max={120}
        step={5}
        unit="mm"
        onChange={setHandDistance}
      />
      <p className={`text-sm font-medium ${distanceOk ? "text-green-700" : "text-red-600"}`}>
        {distanceOk ? "✓ 安全距離足夠（小件仍要用推桿）" : "✗ 太近了！手指在鋸齒路徑旁"}
      </p>
      <button type="button" className={simButtonClass} onClick={check}>
        確認下料方案
      </button>
      {feedback && <SimFeedback kind={feedback.kind} text={feedback.text} />}
      <p className="text-xs text-muted-foreground">{TEACHING_NOTE}嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 6. 車床切削（machining-6） ----------------

const LATHE_MATERIALS = [
  { id: "alu", label: "鋁合金 6061（碳化鎢刀片）", refVc: 200 },
  { id: "steel", label: "低碳鋼（碳化鎢刀片）", refVc: 120 },
  { id: "stainless", label: "不鏽鋼 304（碳化鎢刀片）", refVc: 80 },
] as const;
const LATHE_DIAMETER = 30;
const LATHE_NOSE_R = 0.4;
const LATHE_TARGET_RA = 1.6;

export function LatheTurningSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [materialId, setMaterialId] = useState<string>("alu");
  const [rpm, setRpm] = useState(600);
  const [feed, setFeed] = useState(0.3);
  const [depth, setDepth] = useState(3);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  const material = LATHE_MATERIALS.find((m) => m.id === materialId) ?? LATHE_MATERIALS[0];
  const result = latheCutResult({
    diameterMm: LATHE_DIAMETER,
    rpm,
    feedMmRev: feed,
    depthMm: depth,
    noseRadiusMm: LATHE_NOSE_R,
    refVcMMin: material.refVc,
    targetRaUm: LATHE_TARGET_RA,
  });

  const check = () => {
    if (result.passed) {
      setFeedback({
        kind: "ok",
        text: `Vc ${result.vcMMin.toFixed(0)} m/min 貼近參考值、理論 Ra ${result.raUm.toFixed(2)} µm 達標、切深合理。實際粗糙度通常比理論值粗，精車前先試切量測。`,
      });
      pass({
        sim: "lathe-turning",
        material: material.id,
        rpm,
        feedMmRev: feed,
        depthMm: depth,
        vcMMin: Math.round(result.vcMMin),
        raUm: Math.round(result.raUm * 100) / 100,
        attempts: attempts + 1,
      });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "lathe-turning", rpm, feedMmRev: feed, depthMm: depth });
    const hints: string[] = [];
    if (result.overheated) hints.push("轉速太高：Vc 遠超參考值，刀尖過熱磨損、工件變色（燒焦），降轉速");
    else if (result.rubbing) hints.push("轉速太低：刀具在摩擦不切削、積屑瘤撕裂表面，提高轉速");
    else if (!result.speedOk) hints.push(`轉速微調：建議約 ${Math.round(result.recommendedRpm)} rpm（n=1000Vc/(πD)），容許 ±15%`);
    if (!result.finishOk) hints.push(`進給太大：理論 Ra ${result.raUm.toFixed(2)} µm 超過 ${LATHE_TARGET_RA}，Ra 與進給平方成正比，進給減半 Ra 變 1/4`);
    if (result.chatterRisk) hints.push("切深太大：小型車床會震刀（表面波紋、崩刃），分兩刀切，單刀 ≤2 mm（教學參考）");
    else if (!result.depthOk) hints.push("切深太淺（<0.2 mm）只摩擦不切削");
    setFeedback({ kind: "error", text: hints.join("；") + "。" });
  };

  const heat = Math.min(1, Math.max(0, (result.vcRatio - 0.5) / 1.2));
  const workpieceColor = result.overheated ? "#dc2626" : heat > 0.45 ? "#f59e0b" : "#94a3b8";
  const grooveCount = Math.max(4, Math.min(40, Math.round(feed * 90)));

  return (
    <SimShell
      title="🌀 車床轉速、進給與表面粗糙度"
      goal={`Ø${LATHE_DIAMETER} 工件、刀尖圓角 r=${LATHE_NOSE_R} mm：調轉速貼近參考 Vc、進給使理論 Ra ≤ ${LATHE_TARGET_RA} µm、切深合理。`}
      passed={passed}
    >
      <div className="rounded-xl border bg-slate-50 p-3 text-sm dark:bg-slate-900">
        <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
          <li>n = 1000·Vc/(π·D)；實際 Vc = π·D·n/1000</li>
          <li>理論 Ra ≈ f²/(32·r)（f 進給 mm/rev、r 刀尖圓角 mm）；實測通常粗 1.5–3 倍</li>
          <li>Vc 參考（碳化鎢）：鋁約 200、低碳鋼約 120、不鏽鋼約 80 m/min，{TEACHING_NOTE}</li>
        </ul>
      </div>
      <OptionButtons
        label="工件材料"
        options={LATHE_MATERIALS.map((m) => ({ id: m.id, label: `${m.label}，Vc≈${m.refVc}` }))}
        value={materialId}
        onChange={setMaterialId}
      />
      <svg viewBox="0 0 360 130" className="block w-full rounded-xl border bg-slate-50 dark:bg-slate-900" role="img" aria-label="車床切削示意">
        <rect x={24} y={34} width={52} height={62} fill="#475569" />
        <text x={50} y={112} textAnchor="middle" fontSize={11} fill="#475569">夾頭</text>
        <rect x={76} y={44} width={220} height={42} fill={workpieceColor} opacity={0.85} />
        {Array.from({ length: grooveCount }, (_, i) => (
          <line
            key={i}
            x1={84 + (i * 204) / grooveCount}
            y1={44}
            x2={84 + (i * 204) / grooveCount}
            y2={86}
            stroke="#334155"
            strokeWidth={result.finishOk ? 0.7 : 1.8}
            opacity={0.55}
          />
        ))}
        {result.chatterRisk &&
          Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M ${96 + i * 24} 40 q 6 -8 12 0`} fill="none" stroke="#dc2626" strokeWidth={2} />
          ))}
        <path d="M 250 96 L 268 62 L 286 96 Z" fill="#2563eb" />
        <rect x={244} y={96} width={48} height={14} fill="#334155" />
        <text x={268} y={124} textAnchor="middle" fontSize={11} fill="#475569">車刀</text>
        <text x={186} y={24} textAnchor="middle" fontSize={12} fontWeight="bold" fill={result.overheated ? "#dc2626" : "#334155"}>
          {result.overheated ? "🔥 過熱：燒刀/變色" : result.rubbing ? "摩擦中：積屑瘤、表面撕裂" : result.chatterRisk ? "震刀：表面波紋" : "切削狀態"}
        </text>
      </svg>
      <SliderRow label="主軸轉速" value={rpm} min={100} max={4000} step={50} unit="rpm" onChange={setRpm} />
      <SliderRow label="進給 f" value={feed} min={0.02} max={0.4} step={0.01} unit="mm/rev" format={(v) => v.toFixed(2)} onChange={setFeed} />
      <SliderRow label="切深 ap" value={depth} min={0.1} max={4} step={0.1} unit="mm" format={(v) => v.toFixed(1)} onChange={setDepth} />
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <p className="rounded-lg border p-2">實際 Vc<br /><strong>{result.vcMMin.toFixed(0)} m/min</strong></p>
        <p className="rounded-lg border p-2">建議轉速<br /><strong>{Math.round(result.recommendedRpm)} rpm</strong></p>
        <p className="rounded-lg border p-2">理論 Ra<br /><strong className={result.finishOk ? "text-green-700" : "text-red-600"}>{result.raUm.toFixed(2)} µm</strong></p>
        <p className="rounded-lg border p-2">進給速度<br /><strong>{Math.round(rpm * feed)} mm/min</strong></p>
      </div>
      <button type="button" className={simButtonClass} onClick={check}>
        試切判定
      </button>
      {feedback && <SimFeedback kind={feedback.kind} text={feedback.text} />}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 7. 銑床順逆銑與夾持（machining-7） ----------------

const MILLING_RPM = 1800;
const MILLING_TEETH = 4;

export function MillingDirectionSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [mode, setMode] = useState<MillingMode>("climb");
  const [chipLoad, setChipLoad] = useState(0.12);
  const [clamping, setClamping] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  const result = millingResult({
    mode,
    machineHasBacklash: true,
    chipLoadMm: chipLoad,
    teeth: MILLING_TEETH,
    rpm: MILLING_RPM,
    clamping,
  });

  const check = () => {
    if (result.passed) {
      setFeedback({
        kind: "ok",
        text: `逆銑＋每齒進給 ${chipLoad.toFixed(2)} mm（vf=${Math.round(result.feedRateMmMin)} mm/min）＋虎鉗夾持正確。CNC 無背隙時順銑表面較佳，但手動機台先求安全穩定。`,
      });
      pass({
        sim: "milling-direction",
        mode,
        chipLoadMm: chipLoad,
        feedRateMmMin: Math.round(result.feedRateMmMin),
        attempts: attempts + 1,
      });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "milling-direction", mode, chipLoadMm: chipLoad });
    const hints: string[] = [];
    if (result.tablePullRisk) hints.push("手動銑床有絲桿背隙：順銑時銑刀會拉動工作台竄進切削區，可能斷刀或工件飛出，改逆銑");
    if (result.chipLoadStatus === "too-heavy") hints.push(`每齒進給 ${chipLoad.toFixed(2)} mm 太大：切削力暴增、震刀斷刀（教學範圍 0.03–0.08 mm/tooth）`);
    if (result.chipLoadStatus === "too-light") hints.push("每齒進給太小：刀刃摩擦不切削、鋁材黏刀表面撕裂（教學範圍 0.03–0.08 mm/tooth）");
    if (!result.clampingOk) hints.push("夾持錯誤：銑削力大，工件要用虎鉗＋平行墊鐵夾緊貼實；手扶危險、磁鐵吸不住鋁件");
    setFeedback({ kind: "error", text: hints.join("；") + "。" });
  };

  // 俯視圖：銑刀順時針旋轉（由上往下看），工件在刀具下方
  const feedDir = mode === "climb" ? 1 : -1;

  return (
    <SimShell
      title="⚙️ 銑床順銑/逆銑、進給與夾持"
      goal={`手動銑床（絲桿有背隙）銑鋁板側面：Ø10 四刃銑刀、${MILLING_RPM} rpm。選對銑削方向、每齒進給與夾持方式。`}
      passed={passed}
    >
      <svg viewBox="0 0 360 190" className="block w-full rounded-xl border bg-slate-50 dark:bg-slate-900" role="img" aria-label="順銑逆銑俯視示意">
        <rect x={60} y={118} width={240} height={44} fill="#f59e0b" stroke="#b45309" />
        <text x={180} y={146} textAnchor="middle" fontSize={12} fill="#713f12">工件（虎鉗夾持）</text>
        <circle cx={180} cy={84} r={36} fill="#cbd5e1" stroke="#475569" strokeWidth={2} />
        {Array.from({ length: MILLING_TEETH }, (_, i) => {
          const a = (i * Math.PI) / 2 + 0.4;
          return (
            <line
              key={i}
              x1={180 + Math.cos(a) * 14}
              y1={84 + Math.sin(a) * 14}
              x2={180 + Math.cos(a) * 36}
              y2={84 + Math.sin(a) * 36}
              stroke="#475569"
              strokeWidth={4}
            />
          );
        })}
        <path d="M 150 52 A 40 40 0 0 1 212 54" fill="none" stroke="#2563eb" strokeWidth={3} />
        <path d="M 212 44 l 2 12 l -11 -4 Z" fill="#2563eb" />
        <text x={180} y={34} textAnchor="middle" fontSize={11} fill="#2563eb">銑刀旋轉方向</text>
        <line x1={180 - feedDir * 70} y1={176} x2={180 + feedDir * 70} y2={176} stroke={result.tablePullRisk ? "#dc2626" : "#16a34a"} strokeWidth={4} />
        <path
          d={`M ${180 + feedDir * 70} 176 l ${-feedDir * 12} -6 v 12 Z`}
          fill={result.tablePullRisk ? "#dc2626" : "#16a34a"}
        />
        <text x={180} y={168} textAnchor="middle" fontSize={11} fontWeight="bold" fill={result.tablePullRisk ? "#dc2626" : "#16a34a"}>
          工件進給方向（{mode === "climb" ? "順銑" : "逆銑"}）
        </text>
        {result.tablePullRisk && (
          <text x={180} y={100} textAnchor="middle" fontSize={12} fontWeight="bold" fill="#dc2626">
            ⚠ 工作台被拉動竄進！
          </text>
        )}
      </svg>
      <OptionButtons
        label="1. 銑削方向"
        options={[
          { id: "climb", label: "順銑（進給與刀刃切削方向相同）" },
          { id: "conventional", label: "逆銑（進給與刀刃切削方向相反）" },
        ]}
        value={mode}
        onChange={(id) => setMode(id as MillingMode)}
      />
      <SliderRow
        label="2. 每齒進給 fz"
        value={chipLoad}
        min={0.01}
        max={0.15}
        step={0.01}
        unit="mm/tooth"
        format={(v) => v.toFixed(2)}
        onChange={setChipLoad}
      />
      <p className="text-sm text-muted-foreground">
        進給速度 vf = fz·z·n = {chipLoad.toFixed(2)}×{MILLING_TEETH}×{MILLING_RPM} ={" "}
        <strong>{Math.round(result.feedRateMmMin)} mm/min</strong>
        （教學範圍 fz 0.03–0.08，{TEACHING_NOTE}）
      </p>
      <OptionButtons
        label="3. 鋁板夾持方式"
        options={[
          { id: "vise-parallels", label: "機用虎鉗＋平行墊鐵，敲實貼合" },
          { id: "hand", label: "手扶著慢慢推" },
          { id: "magnet", label: "磁性吸盤吸住鋁板" },
        ]}
        value={clamping}
        onChange={setClamping}
      />
      <button type="button" className={simButtonClass} onClick={check}>
        開機判定
      </button>
      {feedback && <SimFeedback kind={feedback.kind} text={feedback.text} />}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 8. 依圖排工序（machining-9） ----------------

const PROCESS_STEPS = [
  { id: "tap", label: "攻 M6 螺紋（加攻牙油、進退斷屑）" },
  { id: "cut", label: "下料鋸切毛坯（留修整餘量）" },
  { id: "inspect", label: "首件全尺寸量測＋試配，合格才批量" },
  { id: "read", label: "讀工程圖：材料、版次、孔註記、公差" },
  { id: "drill", label: "尋邊定位、鑽孔（間隙孔＋底孔）" },
  { id: "deburr", label: "去毛邊、清潔、標示零件名與版次" },
  { id: "plan", label: "寫工序表：設備、刀具、夾持、檢查點" },
  { id: "datum", label: "銑基準面與外形到尺寸" },
] as const;

// 先後約束：讀圖→工序表→下料→基準面→鑽孔→攻牙→去毛邊→首件檢查
const PROCESS_CONSTRAINTS: readonly (readonly [string, string])[] = [
  ["read", "plan"],
  ["plan", "cut"],
  ["cut", "datum"],
  ["datum", "drill"],
  ["drill", "tap"],
  ["tap", "deburr"],
  ["deburr", "inspect"],
];

export function ProcessPlanningSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [order, setOrder] = useState<string[]>(PROCESS_STEPS.map((s) => s.id));
  const [clamping, setClamping] = useState("");
  const [measureTiming, setMeasureTiming] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  const check = () => {
    const precedence = precedenceResult(
      order,
      PROCESS_CONSTRAINTS,
      PROCESS_STEPS.map((s) => s.id),
    );
    const clampingOk = clamping === "vise";
    const timingOk = measureTiming === "before-remove";
    if (precedence.passed && clampingOk && timingOk) {
      setFeedback({ kind: "ok", text: "工序順序、夾持與量測時機都正確。想清楚再動手，是老師傅與新手最大的差別。" });
      pass({ sim: "process-planning", attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "process-planning", violations: precedence.violations.length });
    const labelOf = (id: string) => PROCESS_STEPS.find((s) => s.id === id)?.label ?? id;
    const hints: string[] = [];
    if (!precedence.passed) {
      const [before, after] = precedence.violations[0];
      hints.push(`工序順序有 ${precedence.violations.length} 處先後錯誤，例如「${labelOf(before)}」必須在「${labelOf(after)}」之前（先讀圖規劃、先基準面、粗後精、孔以完成面為基準）`);
    }
    if (!clampingOk) hints.push("夾持錯誤：板件銑削要用虎鉗（鉗口清潔、平行墊鐵貼實），手扶與膠帶都固定不住銑削力");
    if (!timingOk) hints.push("量測時機錯誤：關鍵尺寸在拆下工件前量測，錯誤還能同裝夾修正；拆下重夾基準就跑了");
    setFeedback({ kind: "error", text: hints.join("；") + "。" });
  };

  return (
    <SimShell
      title="🗂️ 依圖加工：排工序"
      goal="依下方工程圖把八道工序排成合理順序（先後關係正確即可），並選對夾持與量測時機。"
      passed={passed}
    >
      <svg viewBox="0 0 360 170" className="block w-full rounded-xl border bg-white dark:bg-slate-900" role="img" aria-label="支架板工程圖示意">
        <rect x={80} y={24} width={200} height={110} fill="none" stroke="#334155" strokeWidth={2} />
        {[
          [110, 49],
          [250, 49],
          [110, 109],
          [250, 109],
        ].map(([cx, cy], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r={9} fill="none" stroke="#334155" strokeWidth={1.5} />
            <line x1={cx - 13} y1={cy} x2={cx + 13} y2={cy} stroke="#94a3b8" strokeDasharray="4 3" />
            <line x1={cx} y1={cy - 13} x2={cx} y2={cy + 13} stroke="#94a3b8" strokeDasharray="4 3" />
          </g>
        ))}
        <circle cx={180} cy={79} r={10} fill="none" stroke="#dc2626" strokeWidth={1.5} />
        <text x={180} y={150} textAnchor="middle" fontSize={11} fill="#334155">
          支架板 80×50×6，6061 鋁 · 4×Ø5.5 間隙孔 · 中央 M6×1.0 螺紋 · 孔距 ±0.1
        </text>
        <text x={180} y={164} textAnchor="middle" fontSize={10} fill="#64748b">
          （教學示意圖，實際加工依正式圖面與版次）
        </text>
      </svg>
      <div className="space-y-2">
        <p className="text-sm font-medium">1. 工序排序（用 ↑↓ 調整）</p>
        <OrderList items={PROCESS_STEPS} order={order} onChange={setOrder} />
      </div>
      <OptionButtons
        label="2. 銑基準面與鑽孔時的夾持方式"
        options={[
          { id: "vise", label: "機用虎鉗＋平行墊鐵，基準面貼實" },
          { id: "hand", label: "手扶板件靠重量壓住" },
          { id: "tape", label: "雙面膠黏在工作台上" },
        ]}
        value={clamping}
        onChange={setClamping}
      />
      <OptionButtons
        label="3. 孔距（關鍵尺寸）什麼時候量測？"
        options={[
          { id: "before-remove", label: "工件還在虎鉗上、拆下前量測" },
          { id: "after-batch", label: "整批做完再一起量" },
          { id: "skip", label: "不用量，圖面畫多少就是多少" },
        ]}
        value={measureTiming}
        onChange={setMeasureTiming}
      />
      <button type="button" className={simButtonClass} onClick={check}>
        檢查工序表
      </button>
      {feedback && <SimFeedback kind={feedback.kind} text={feedback.text} />}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 9. 品檢與高度規（machining-10） ----------------

const INSPECTION_ITEMS = [
  { id: "length", label: "板長 80 ±0.1，量得 80.06", measuredMm: 80.06, nominalMm: 80, plusMm: 0.1, minusMm: 0.1 },
  { id: "hole-dist", label: "孔距 56 ±0.1，量得 56.14", measuredMm: 56.14, nominalMm: 56, plusMm: 0.1, minusMm: 0.1 },
  { id: "shaft", label: "軸徑 Ø12 −0.01/−0.03，量得 11.98", measuredMm: 11.98, nominalMm: 12, plusMm: -0.01, minusMm: 0.03 },
  { id: "thickness", label: "板厚 6 ±0.2，量得 5.76", measuredMm: 5.76, nominalMm: 6, plusMm: 0.2, minusMm: 0.2 },
  { id: "bore", label: "軸承孔 Ø22 +0.02/0，量得 22.02", measuredMm: 22.02, nominalMm: 22, plusMm: 0.02, minusMm: 0 },
] as const;

const HEIGHT_STEP_MM = 38.64;

export function QualityInspectionSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [judgments, setJudgments] = useState<Record<string, string>>({});
  const [scriber, setScriber] = useState(30);
  const [readingInput, setReadingInput] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean> | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  const aligned = heightGaugeAligned(scriber, HEIGHT_STEP_MM);
  const readingOk =
    readingInput !== "" && Math.abs(Number(readingInput) - scriber) <= 0.04;

  const check = () => {
    const boolJudgments: Record<string, boolean | undefined> = {};
    for (const item of INSPECTION_ITEMS) {
      boolJudgments[item.id] =
        judgments[item.id] === undefined ? undefined : judgments[item.id] === "pass";
    }
    const outcome = inspectionResult(INSPECTION_ITEMS, boolJudgments);
    setChecked(outcome.perItem);
    if (outcome.passed && aligned && readingOk) {
      setFeedback({ kind: "ok", text: `品檢判定全對，高度規對位並讀出 ${scriber.toFixed(2)} mm。判定與數據一起記錄，事後才可追溯。` });
      pass({ sim: "quality-inspection", correct: outcome.correct, heightMm: scriber, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "quality-inspection", correct: outcome.correct });
    const hints: string[] = [];
    if (!outcome.passed) hints.push(`判定表有 ${outcome.total - outcome.correct} 項錯誤：逐項算合格範圍（含邊界），注意軸徑是雙負偏差、軸承孔是 +0.02/0`);
    if (!aligned) hints.push("高度規劃線爪還沒對齊台階頂面：移動滑桿讓爪尖剛好貼齊台階上緣");
    else if (!readingOk) hints.push("高度規讀值不對：主尺整數 mm＋游標對齊格×0.02 mm，讀到小數兩位");
    setFeedback({ kind: "error", text: hints.join("；") + "。" });
  };

  // 高度規 SVG：主尺 0–50mm，台階高 HEIGHT_STEP_MM
  const baseY = 168;
  const mmPx = 3;
  const scriberY = baseY - scriber * mmPx;
  const stepY = baseY - HEIGHT_STEP_MM * mmPx;
  const mainMm = Math.floor(scriber);
  const vernierIndex = Math.round((scriber - mainMm) / 0.02);

  return (
    <SimShell
      title="✅ 品檢判定與高度規讀數"
      goal="五項量測數據逐項判定合格/不合格；再用高度規量台階高：對齊劃線爪並正確讀值（分度值 0.02 mm）。"
      passed={passed}
    >
      <div className="space-y-2">
        {INSPECTION_ITEMS.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl border p-2 text-sm">
            <span className="flex-1 font-medium">
              {item.label} mm
              {checked && (
                <span className={checked[item.id] ? "ml-2 font-bold text-green-700" : "ml-2 font-bold text-red-600"}>
                  {checked[item.id] ? "✓" : "✗"}
                </span>
              )}
            </span>
            <span className="flex flex-wrap gap-2" role="radiogroup" aria-label={`${item.label} 判定`} onKeyDown={radioGroupKeyDown}>
            {[
              { id: "pass", label: "合格" },
              { id: "fail", label: "不合格" },
            ].map((option, optionIdx) => (
              <button
                key={option.id}
                type="button"
                role="radio" aria-checked={judgments[item.id] === option.id} tabIndex={radioTabIndex(optionIdx, judgments[item.id] === "pass" ? 0 : judgments[item.id] === "fail" ? 1 : null)}
                onClick={() => setJudgments((p) => ({ ...p, [item.id]: option.id }))}
                className={`min-h-11 rounded-xl border px-4 py-2 ${
                  judgments[item.id] === option.id
                    ? "border-blue-600 bg-blue-50 font-medium dark:bg-blue-950"
                    : ""
                }`}
              >
                {option.label}
              </button>
            ))}
            </span>
          </div>
        ))}
      </div>
      <svg viewBox="0 0 360 200" className="block w-full rounded-xl border bg-slate-50 dark:bg-slate-900" role="img" aria-label="高度規量測台階示意">
        <rect x={16} y={baseY} width={328} height={14} fill="#64748b" />
        <text x={330} y={baseY + 26} textAnchor="end" fontSize={10} fill="#475569">平台（基準面）</text>
        {/* 工件台階 */}
        <path d={`M 210 ${baseY} V ${stepY} H 300 V ${baseY} Z`} fill="#f59e0b" stroke="#b45309" />
        <text x={255} y={baseY - 8} textAnchor="middle" fontSize={11} fill="#713f12">工件台階</text>
        {/* 高度規立柱與主尺 */}
        <rect x={52} y={baseY - 50 * mmPx} width={16} height={50 * mmPx} fill="#94a3b8" stroke="#475569" />
        {Array.from({ length: 11 }, (_, i) => i * 5).map((mm) => (
          <g key={mm}>
            <line x1={52} y1={baseY - mm * mmPx} x2={mm % 10 === 0 ? 40 : 46} y2={baseY - mm * mmPx} stroke="#334155" />
            {mm % 10 === 0 && (
              <text x={36} y={baseY - mm * mmPx + 3} textAnchor="end" fontSize={9} fill="#475569">{mm}</text>
            )}
          </g>
        ))}
        {/* 滑座與劃線爪 */}
        <rect x={44} y={scriberY - 12} width={34} height={24} fill="#2563eb" opacity={0.9} />
        <path d={`M 78 ${scriberY} H 212 l -10 7 h -124 Z`} fill="#2563eb" opacity={0.9} />
        <line x1={78} y1={scriberY} x2={330} y2={scriberY} stroke={aligned ? "#16a34a" : "#dc2626"} strokeDasharray="5 4" />
        <text x={180} y={22} textAnchor="middle" fontSize={12} fontWeight="bold" fill={aligned ? "#16a34a" : "#334155"}>
          {aligned ? "✓ 劃線爪已對齊台階頂面" : "移動滑桿，讓爪尖對齊台階頂面"}
        </text>
        <text x={96} y={scriberY - 16} fontSize={11} fill="#334155">
          主尺 {mainMm} mm＋游標第 {vernierIndex} 格
        </text>
      </svg>
      <SliderRow
        label="高度規劃線爪高度"
        value={scriber}
        min={20}
        max={50}
        step={0.02}
        unit="mm"
        format={(v) => v.toFixed(2)}
        onChange={setScriber}
      />
      <label className="block text-sm font-medium">
        高度規讀值（mm）＝主尺整數＋游標格×0.02
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          value={readingInput}
          onChange={(e) => setReadingInput(e.target.value)}
          placeholder="例如 38.64"
          className="mt-1 block min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:w-48"
        />
      </label>
      <button type="button" className={simButtonClass} onClick={check}>
        送出品檢結果
      </button>
      {feedback && <SimFeedback kind={feedback.kind} text={feedback.text} />}
      <p className="text-xs text-muted-foreground">
        高度規分度值與型式依隊內設備調整；邊界值（含公差上下限）判定為合格，貼近邊界時換更精密量具複測。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}
