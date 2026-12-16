// 加工模擬器（2026-12-14）：鑽孔攻牙/轉速進給計算、場景找危險、材料刀具配對。
// 公式與參數查證註記見 sim-logic.ts（n=1000Vc/(πD)、vf=f·n、底孔≈公稱−螺距）；
// Vc 為教學參考值，實作以刀具廠商建議與隊內設備為準，UI 有明示。
import { useMemo, useState } from "react";
import {
  feedRateMmMin,
  hazardResult,
  matchingResult,
  spindleRpm,
  tapDrillDiameterMm,
  withinPct,
  type SimProps,
} from "./sim-logic";
import {
  SimShell,
  SimFeedback,
  useSimPass,
  pickRandom,
  simButtonClass,
  simSecondaryButtonClass,
  simInputClass,
} from "./shared";

// ---------------- 鑽孔攻牙與轉速進給 ----------------

interface DrillTapQuestion {
  threadLabel: string;
  majorMm: number;
  pitchMm: number;
  materialLabel: string;
  cuttingSpeed: number;
  toolDiameterMm: number;
  feedRpm: number;
  feedPerRev: number;
}

const DRILL_TAP_QUESTIONS: DrillTapQuestion[] = [
  { threadLabel: "M6×1.0", majorMm: 6, pitchMm: 1.0, materialLabel: "鋁合金 6061（HSS 鑽頭）", cuttingSpeed: 60, toolDiameterMm: 6, feedRpm: 1200, feedPerRev: 0.12 },
  { threadLabel: "M5×0.8", majorMm: 5, pitchMm: 0.8, materialLabel: "低碳鋼（HSS 鑽頭）", cuttingSpeed: 25, toolDiameterMm: 8, feedRpm: 800, feedPerRev: 0.15 },
  { threadLabel: "M4×0.7", majorMm: 4, pitchMm: 0.7, materialLabel: "不鏽鋼 304（HSS 鑽頭）", cuttingSpeed: 15, toolDiameterMm: 5, feedRpm: 600, feedPerRev: 0.08 },
  { threadLabel: "M8×1.25", majorMm: 8, pitchMm: 1.25, materialLabel: "鋁合金 6061（碳化鎢銑刀）", cuttingSpeed: 80, toolDiameterMm: 10, feedRpm: 2000, feedPerRev: 0.2 },
  { threadLabel: "M3×0.5", majorMm: 3, pitchMm: 0.5, materialLabel: "低碳鋼（HSS 鑽頭）", cuttingSpeed: 25, toolDiameterMm: 4, feedRpm: 1000, feedPerRev: 0.1 },
];

export function DrillTapSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [question, setQuestion] = useState<DrillTapQuestion>(() => pickRandom(DRILL_TAP_QUESTIONS));
  const [drillChoice, setDrillChoice] = useState<string>("");
  const [rpmInput, setRpmInput] = useState("");
  const [feedInput, setFeedInput] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [result, setResult] = useState<{ drill: boolean; rpm: boolean; feed: boolean } | null>(null);

  const correctDrill = tapDrillDiameterMm(question.majorMm, question.pitchMm);
  const drillOptions = useMemo(() => {
    const values = [
      correctDrill,
      question.majorMm,
      Math.round((correctDrill - 0.8) * 10) / 10,
      Math.round((correctDrill + 0.5) * 10) / 10,
    ];
    return [...new Set(values)].sort((a, b) => a - b);
  }, [correctDrill, question.majorMm]);

  const expectedRpm = spindleRpm(question.cuttingSpeed, question.toolDiameterMm);
  const expectedFeed = feedRateMmMin(question.feedRpm, question.feedPerRev);

  const check = () => {
    const next = {
      drill: drillChoice !== "" && Math.abs(Number(drillChoice) - correctDrill) < 1e-9,
      rpm: withinPct(Number(rpmInput), expectedRpm, 5),
      feed: withinPct(Number(feedInput), expectedFeed, 5),
    };
    setResult(next);
    if (next.drill && next.rpm && next.feed) {
      pass({
        sim: "drill-tap",
        thread: question.threadLabel,
        tapDrillMm: correctDrill,
        rpm: Math.round(expectedRpm),
        feedMmMin: Math.round(expectedFeed),
        attempts: attempts + 1,
      });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "drill-tap" });
    }
  };

  const newQuestion = () => {
    setQuestion(pickRandom(DRILL_TAP_QUESTIONS));
    setDrillChoice("");
    setRpmInput("");
    setFeedInput("");
    setResult(null);
  };

  const mark = (ok: boolean | undefined) =>
    ok === undefined ? "" : ok ? " ✓" : " ✗（再算一次）";

  return (
    <SimShell
      title="🕳️ 鑽孔攻牙與轉速進給"
      goal="三題全對：選對攻牙底孔鑽頭、算對主軸轉速與進給速度（計算容差 ±5%）。"
      passed={passed}
    >
      <div className="rounded-xl border bg-slate-50 p-3 text-sm dark:bg-slate-900">
        <p className="font-medium">公式（加工標準公式，參數為教學參考值）</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
          <li>攻牙底孔 ≈ 公稱直徑 − 螺距（約 75% 螺紋高）</li>
          <li>主軸轉速 n = 1000 × Vc ÷ (π × D)（Vc：切削速度 m/min，D：刀具直徑 mm，n：rpm）</li>
          <li>進給速度 vf = f × n（f：每轉進給 mm/rev，vf：mm/min）</li>
          <li>Vc 參考：鋁合金約 60–80、低碳鋼約 25、不鏽鋼約 15 m/min（HSS）；實作以刀具廠商建議與隊內設備為準。</li>
        </ul>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          1. 要攻 {question.threadLabel} 螺紋，底孔鑽頭選哪支？{mark(result?.drill)}
        </legend>
        <div className="flex flex-wrap gap-2">
          {drillOptions.map((value) => (
            <label
              key={value}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                drillChoice === String(value) ? "border-blue-600 bg-blue-50 font-medium dark:bg-blue-950" : ""
              }`}
            >
              <input
                type="radio"
                name="tap-drill"
                value={value}
                checked={drillChoice === String(value)}
                onChange={() => setDrillChoice(String(value))}
                className="h-5 w-5"
              />
              Ø{value.toFixed(1)} mm
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block text-sm font-medium">
        2. {question.materialLabel}，Vc = {question.cuttingSpeed} m/min，刀具 Ø{question.toolDiameterMm} mm，
        主軸轉速約幾 rpm？{mark(result?.rpm)}
        <input
          type="number"
          inputMode="decimal"
          value={rpmInput}
          onChange={(e) => setRpmInput(e.target.value)}
          placeholder="例如 3183"
          className={`${simInputClass} mt-1 block`}
        />
      </label>

      <label className="block text-sm font-medium">
        3. 主軸 {question.feedRpm} rpm、每轉進給 {question.feedPerRev} mm/rev，
        進給速度幾 mm/min？{mark(result?.feed)}
        <input
          type="number"
          inputMode="decimal"
          value={feedInput}
          onChange={(e) => setFeedInput(e.target.value)}
          placeholder="例如 144"
          className={`${simInputClass} mt-1 block`}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={simButtonClass} onClick={check}>
          檢查三題
        </button>
        <button type="button" className={simSecondaryButtonClass} onClick={newQuestion}>
          換一組題目
        </button>
      </div>
      {result && !(result.drill && result.rpm && result.feed) && (
        <SimFeedback
          kind="warn"
          text="有題目還不對（見上方 ✓/✗）。底孔想想「公稱 − 螺距」；轉速注意 Vc 單位 m/min 要 ×1000 換成 mm。"
        />
      )}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 安全找危險 ----------------

interface HazardSpot {
  id: string;
  /** 容器百分比座標。 */
  x: number;
  y: number;
  hazard: boolean;
  label: string;
  explanation: string;
}

const HAZARD_SPOTS: HazardSpot[] = [
  { id: "goggles", x: 20, y: 26, hazard: true, label: "操作者未戴護目鏡", explanation: "鑽孔飛屑可能傷眼，進加工區一律戴護目鏡。" },
  { id: "gloves-hair", x: 33, y: 42, hazard: true, label: "戴手套＋長髮未綁靠近旋轉鑽頭", explanation: "手套與長髮可能被旋轉主軸捲入；旋轉機械旁禁止戴手套，長髮要綁起或戴帽。" },
  { id: "unclamped", x: 52, y: 56, hazard: true, label: "工件未夾緊就鑽孔", explanation: "工件要用虎鉗/夾具固定，禁止手持鑽孔，工件被鑽頭帶轉會甩出傷人。" },
  { id: "puddle", x: 72, y: 84, hazard: true, label: "地面積水/切削液未清", explanation: "濕滑地面易滑倒，灑出的切削液要立刻清理並放警示。" },
  { id: "cable", x: 86, y: 66, hazard: true, label: "電線破皮橫跨通道", explanation: "破損電線有觸電風險，橫跨通道也易絆倒；應停用報修並改走線槽。" },
  { id: "blocked-aisle", x: 90, y: 30, hazard: true, label: "廢料箱擋住通道/出口", explanation: "通道與緊急出口必須保持暢通，廢料定點存放。" },
  { id: "extinguisher", x: 8, y: 78, hazard: false, label: "滅火器定位放置", explanation: "滅火器放在明顯易取處是正確的。" },
  { id: "first-aid", x: 62, y: 14, hazard: false, label: "急救箱", explanation: "急救箱位置明顯是正確的（要知道它在哪）。" },
  { id: "earmuffs", x: 40, y: 14, hazard: false, label: "耳罩掛在掛鉤上", explanation: "切割/研磨噪音大時戴耳罩；掛鉤收納沒問題。" },
  { id: "guard", x: 52, y: 30, hazard: false, label: "鑽床皮帶護罩蓋好", explanation: "傳動護罩蓋好是正確的，不可拆掉運轉。" },
];

export function SafetyHazardSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [found, setFound] = useState<Set<string>>(new Set());
  const [mistakes, setMistakes] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<{ kind: "ok" | "warn" | "error" | "info"; text: string }>({
    kind: "info",
    text: "點出畫面中所有危險點。點到安全設施算一次誤判，誤判超過 1 次要重來。",
  });

  const totalHazards = HAZARD_SPOTS.filter((s) => s.hazard).length;

  const reset = () => {
    setFound(new Set());
    setMistakes(0);
    setMessage({ kind: "info", text: "重新開始：點出所有危險點。" });
  };

  const clickSpot = (spot: HazardSpot) => {
    if (found.has(spot.id)) return;
    if (spot.hazard) {
      const next = new Set(found);
      next.add(spot.id);
      setFound(next);
      const outcome = hazardResult(next.size, totalHazards, mistakes);
      if (outcome.passed) {
        setMessage({ kind: "ok", text: `全部 ${totalHazards} 個危險點都找到了，誤判 ${mistakes} 次。` });
        pass({ sim: "safety-hazard", found: next.size, mistakes, attempts: attempts + 1 });
      } else if (outcome.complete) {
        setAttempts((a) => a + 1);
        onAttempt?.({ sim: "safety-hazard", mistakes });
        setMessage({
          kind: "error",
          text: `危險點找齊了，但誤判 ${mistakes} 次超過 1 次。看完下方說明後按「重新開始」再試一次。`,
        });
      } else {
        setMessage({ kind: "ok", text: `找到危險：${spot.label}。${spot.explanation}` });
      }
    } else {
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      setMessage({
        kind: "warn",
        text: `這不是危險點：${spot.label}。${spot.explanation}（誤判 ${nextMistakes} / 1）`,
      });
    }
  };

  return (
    <SimShell
      title="⚠️ 加工區找危險"
      goal={`找出全部 ${totalHazards} 個危險點，誤判不超過 1 次。`}
      passed={passed}
    >
      <div className="relative overflow-hidden rounded-xl border bg-slate-100 dark:bg-slate-900">
        <svg viewBox="0 0 560 340" className="block w-full" role="img" aria-label="加工區場景示意圖">
          {/* 地面與牆 */}
          <rect x={0} y={0} width={560} height={250} fill="#e2e8f0" />
          <rect x={0} y={250} width={560} height={90} fill="#cbd5e1" />
          <line x1={0} y1={250} x2={560} y2={250} stroke="#94a3b8" />
          {/* 操作者 */}
          <circle cx={112} cy={88} r={20} fill="#fbbf24" stroke="#92400e" />
          <path d="M 96 78 Q 112 55 128 78 L 132 130 L 92 130 Z" fill="#78350f" opacity={0.85} />
          <rect x={94} y={108} width={38} height={80} rx={8} fill="#2563eb" />
          <line x1={128} y1={125} x2={180} y2={145} stroke="#2563eb" strokeWidth={11} strokeLinecap="round" />
          <circle cx={184} cy={146} r={9} fill="#f8fafc" stroke="#334155" />
          {/* 鑽床 */}
          <rect x={270} y={60} width={70} height={44} rx={6} fill="#475569" />
          <rect x={296} y={104} width={10} height={52} fill="#94a3b8" />
          <path d="M 301 156 L 296 182 L 306 182 Z" fill="#334155" />
          <rect x={255} y={196} width={110} height={14} fill="#64748b" />
          <rect x={292} y={210} width={24} height={66} fill="#475569" />
          <rect x={258} y={276} width={92} height={12} fill="#334155" />
          {/* 未夾緊工件 */}
          <rect x={272} y={182} width={58} height={14} fill="#f59e0b" stroke="#b45309" />
          {/* 急救箱 / 耳罩 */}
          <rect x={330} y={34} width={36} height={28} rx={4} fill="#ffffff" stroke="#dc2626" />
          <path d="M 348 40 v16 M 340 48 h16" stroke="#dc2626" strokeWidth={4} />
          <path d="M 208 40 a16 16 0 0 1 32 0" fill="none" stroke="#334155" strokeWidth={5} />
          <rect x={200} y={40} width={12} height={20} rx={4} fill="#334155" />
          <rect x={236} y={40} width={12} height={20} rx={4} fill="#334155" />
          {/* 廢料箱擋通道 */}
          <rect x={478} y={78} width={64} height={52} fill="#a16207" stroke="#713f12" />
          <rect x={490} y={52} width={44} height={30} fill="#ca8a04" stroke="#713f12" />
          <text x={510} y={150} textAnchor="middle" fontSize={11} fill="#475569">出口→</text>
          {/* 積水 */}
          <ellipse cx={403} cy={286} rx={58} ry={13} fill="#38bdf8" opacity={0.75} />
          {/* 破皮電線 */}
          <path d="M 430 300 Q 480 215 520 240" fill="none" stroke="#1f2937" strokeWidth={4} />
          <path d="M 478 226 l8 -12 M 486 232 l12 -8" stroke="#facc15" strokeWidth={3} />
          {/* 滅火器 */}
          <rect x={34} y={238} width={22} height={44} rx={7} fill="#dc2626" />
          <rect x={41} y={228} width={8} height={12} fill="#334155" />
        </svg>
        {HAZARD_SPOTS.map((spot) => {
          const isFound = found.has(spot.id);
          return (
            <button
              key={spot.id}
              type="button"
              aria-label={isFound ? `已找到：${spot.label}` : "檢查這個位置"}
              onClick={() => clickSpot(spot)}
              className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-base font-bold transition ${
                isFound
                  ? "bg-green-600 text-white ring-4 ring-green-300"
                  : "bg-white/25 text-slate-700 ring-2 ring-slate-400/70 backdrop-blur-[1px] hover:bg-amber-200/70"
              }`}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              {isFound ? "✓" : "?"}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-medium">已找到 {found.size} / {totalHazards}</span>
        <span className={mistakes > 1 ? "font-bold text-red-600" : "text-muted-foreground"}>
          誤判 {mistakes} / 1
        </span>
        <button type="button" className={simSecondaryButtonClass} onClick={reset}>
          重新開始
        </button>
      </div>
      <SimFeedback kind={message.kind} text={message.text} />
      {found.size > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {HAZARD_SPOTS.filter((s) => found.has(s.id)).map((s) => (
            <li key={s.id}>
              <span className="font-medium text-foreground">{s.label}</span>：{s.explanation}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">嘗試次數：{attempts}</p>
    </SimShell>
  );
}

// ---------------- 材料刀具配對 ----------------

const MATERIAL_ITEMS = [
  { id: "alu", label: "鋁合金 6061 銑削", hint: "軟、易黏刀" },
  { id: "stainless", label: "不鏽鋼 304 鑽孔/銑削", hint: "易加工硬化" },
  { id: "acrylic", label: "壓克力板切割/銑削", hint: "怕熱、會熔" },
  { id: "mild-steel", label: "低碳鋼鑽孔", hint: "一般結構鋼" },
  { id: "polycarbonate", label: "聚碳酸酯（PC）板鑽孔/切割", hint: "韌、耐衝擊" },
] as const;

const TOOL_OPTIONS = [
  { id: "carbide-coolant-fast", label: "碳化鎢刀具＋切削液防黏刀，中高速切削" },
  { id: "carbide-steady-feed", label: "碳化鎢刀具＋切削液，低切削速度、穩定足夠的每轉進給，避免停留摩擦造成加工硬化" },
  { id: "single-flute-fast", label: "單刃銑刀、較高轉速配快進給、大排屑空間，熱隨切屑帶走，避免摩擦熔化黏刀" },
  { id: "hss-oil", label: "HSS 鑽頭＋切削油，中速鑽孔、適時退屑" },
  { id: "pc-supported", label: "銳利刀具＋背板支撐，溫和轉速與進給，避免熔融與孔邊崩裂" },
] as const;

const MATERIAL_ANSWER_KEY: Record<string, string> = {
  alu: "carbide-coolant-fast",
  stainless: "carbide-steady-feed",
  acrylic: "single-flute-fast",
  "mild-steel": "hss-oil",
  polycarbonate: "pc-supported",
};

export function MaterialToolSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [attempts, setAttempts] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean> | null>(null);

  const check = () => {
    const outcome = matchingResult(selections, MATERIAL_ANSWER_KEY);
    setChecked(outcome.perItem);
    if (outcome.passed) {
      pass({ sim: "material-tool", correct: outcome.correct, attempts: attempts + 1 });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "material-tool", correct: outcome.correct });
    }
  };

  return (
    <SimShell
      title="🧲 材料 × 刀具配對"
      goal="為每種材料選出合適的刀具與切削策略，五題全對才通過。"
      passed={passed}
    >
      <div className="space-y-3">
        {MATERIAL_ITEMS.map((item) => (
          <label key={item.id} className="block rounded-xl border p-3 text-sm">
            <span className="font-medium">
              {item.label}
              <span className="ml-2 text-xs text-muted-foreground">（{item.hint}）</span>
              {checked && (
                <span className={checked[item.id] ? "ml-2 font-bold text-green-700" : "ml-2 font-bold text-red-600"}>
                  {checked[item.id] ? "✓" : "✗"}
                </span>
              )}
            </span>
            <select
              value={selections[item.id] ?? ""}
              onChange={(e) =>
                setSelections((prev) => ({ ...prev, [item.id]: e.target.value }))
              }
              className="mt-2 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm"
              aria-label={`${item.label} 的刀具策略`}
            >
              <option value="">— 選擇刀具與策略 —</option>
              {TOOL_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <button type="button" className={simButtonClass} onClick={check}>
        檢查配對
      </button>
      {checked && !Object.values(checked).every(Boolean) && (
        <SimFeedback
          kind="warn"
          text="還有配錯的。想想材料特性：壓克力怕摩擦熱要大排屑快帶走熱、PC 要支撐防崩裂、易硬化的不能讓刀具在原地摩擦、軟金屬要防黏刀。"
        />
      )}
      <p className="text-xs text-muted-foreground">
        策略為一般教學原則，實際參數依刀具廠商建議與隊內設備調整。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}
