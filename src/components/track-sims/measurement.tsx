// 量測模擬器（2026-12-14）：游標卡尺拖動夾量 + 讀值判定、千分尺讀數判定。
// 讀法依量測學標準：卡尺 0.05mm 游標（20 格=19mm）、千分尺螺距 0.5mm/套筒 50 格。
import { useRef, useState, type PointerEvent } from "react";
import {
  caliperClamped,
  caliperReadingCorrect,
  micrometerReading,
  micrometerReadingCorrect,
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
  simRangeClass,
} from "./shared";

// ---------------- 游標卡尺 ----------------

const CALIPER_OBJECTS = [12.35, 15.9, 18.7, 23.65, 27.15, 31.45, 35.55, 42.8] as const;
const PX_PER_MM = 7;
const ORIGIN_X = 70;

export function CaliperSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [objectMm, setObjectMm] = useState<number>(() => pickRandom(CALIPER_OBJECTS));
  const [jawMm, setJawMm] = useState(8);
  const [phase, setPhase] = useState<"clamp" | "read">("clamp");
  const [readingInput, setReadingInput] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error" | "info"; text: string }>({
    kind: "info",
    text: "拖動藍色活動卡爪（或用下方滑桿）把物件夾緊：太鬆量不準，壓太緊會讓卡爪變形。",
  });
  const svgRef = useRef<SVGSVGElement>(null);
  const draggingRef = useRef(false);

  const jawX = ORIGIN_X + jawMm * PX_PER_MM;
  const objectWidthPx = objectMm * PX_PER_MM;

  const setJawFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * 560;
    const mm = (svgX - ORIGIN_X) / PX_PER_MM;
    setJawMm(Math.max(0, Math.min(60, Math.round(mm / 0.05) * 0.05)));
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (phase !== "clamp") return;
    draggingRef.current = true;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setJawFromClientX(e.clientX);
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (draggingRef.current && phase === "clamp") setJawFromClientX(e.clientX);
  };
  const stopDrag = () => {
    draggingRef.current = false;
  };

  const checkClamp = () => {
    if (caliperClamped(jawMm, objectMm)) {
      setPhase("read");
      setFeedback({
        kind: "ok",
        text: "夾緊了！現在讀值：主尺上游標 0 線左邊的整數 mm，加上游標對齊線序號 × 0.05 mm。",
      });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "caliper", stage: "clamp" });
      setFeedback({
        kind: "warn",
        text:
          jawMm < objectMm
            ? "卡爪已壓入物件（壓太緊），稍微鬆開一點，剛好貼住即可。"
            : "還沒夾到物件（太鬆），把活動卡爪再往左推到貼住物件右側。",
      });
    }
  };

  const checkReading = () => {
    const input = Number(readingInput);
    if (caliperReadingCorrect(input, objectMm)) {
      setFeedback({ kind: "ok", text: `讀值正確：${objectMm.toFixed(2)} mm。` });
      pass({ sim: "caliper", objectMm, readingMm: input, attempts: attempts + 1 });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "caliper", stage: "read" });
      setFeedback({
        kind: "error",
        text: "讀值不對。提示：先看游標 0 線左邊主尺的整數 mm，再找游標上與主尺刻線完全對齊的那一條，序號 × 0.05 mm 後相加。",
      });
    }
  };

  const newObject = () => {
    setObjectMm(pickRandom(CALIPER_OBJECTS));
    setJawMm(8);
    setPhase("clamp");
    setReadingInput("");
    setFeedback({ kind: "info", text: "新物件：拖動活動卡爪夾緊它。" });
  };

  const mainTicks = [];
  for (let mm = 0; mm <= 65; mm += 1) {
    const x = ORIGIN_X + mm * PX_PER_MM;
    const long = mm % 10 === 0;
    const mid = mm % 5 === 0;
    mainTicks.push(
      <g key={mm}>
        <line x1={x} y1={150} x2={x} y2={150 + (long ? 16 : mid ? 12 : 8)} stroke="currentColor" strokeWidth={long ? 1.4 : 0.8} />
        {long && (
          <text x={x} y={182} textAnchor="middle" fontSize={11} fill="currentColor">
            {mm}
          </text>
        )}
      </g>,
    );
  }
  const vernierTicks = [];
  for (let i = 0; i <= 20; i += 1) {
    const x = jawX + i * 0.95 * PX_PER_MM;
    const long = i % 5 === 0;
    vernierTicks.push(
      <g key={i}>
        <line x1={x} y1={196} x2={x} y2={196 - (long ? 14 : 9)} stroke="#2563eb" strokeWidth={i === 0 ? 2 : 1} />
        {long && (
          <text x={x} y={212} textAnchor="middle" fontSize={10} fill="#2563eb">
            {i}
          </text>
        )}
      </g>,
    );
  }

  return (
    <SimShell
      title="📏 游標卡尺量測"
      goal="把物件夾緊（誤差 ±0.1 mm 內），再正確讀出尺寸（±0.05 mm 內）。"
      passed={passed}
    >
      <div className="overflow-x-auto rounded-xl border bg-slate-50 p-2 text-slate-800 dark:bg-slate-900 dark:text-slate-100" tabIndex={0} role="group" aria-label="游標卡尺示意圖（可左右捲動）">
        <svg
          ref={svgRef}
          viewBox="0 0 560 220"
          className="w-full min-w-[340px] touch-none select-none"
          role="img"
          aria-label="游標卡尺示意圖：拖動活動卡爪夾住物件"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
        >
          {/* 尺身 */}
          <rect x={30} y={140} width={510} height={26} rx={4} fill="#cbd5e1" stroke="#64748b" />
          {/* 固定卡爪 */}
          <path d={`M ${ORIGIN_X} 140 L ${ORIGIN_X} 55 L ${ORIGIN_X - 16} 55 L ${ORIGIN_X - 16} 166 L 30 166 L 30 140 Z`} fill="#94a3b8" stroke="#475569" />
          {/* 物件 */}
          <rect x={ORIGIN_X} y={72} width={objectWidthPx} height={46} rx={3} fill="#f59e0b" stroke="#b45309" strokeWidth={1.5} />
          <text x={ORIGIN_X + objectWidthPx / 2} y={99} textAnchor="middle" fontSize={12} fontWeight={700} fill="#451a03">
            物件
          </text>
          {/* 活動卡爪 + 游標板 */}
          <path d={`M ${jawX} 140 L ${jawX} 55 L ${jawX + 16} 55 L ${jawX + 16} 140 Z`} fill="#3b82f6" stroke="#1d4ed8" strokeWidth={1.5} />
          <rect x={jawX - 6} y={166} width={150} height={34} rx={4} fill="#dbeafe" stroke="#2563eb" />
          {mainTicks}
          {vernierTicks}
          <text x={36} y={205} fontSize={10} fill="currentColor">主尺 mm</text>
          <text x={jawX + 120} y={178} fontSize={10} fill="#2563eb">游標</text>
        </svg>
      </div>

      {phase === "clamp" ? (
        <div className="space-y-2">
          <label className="block text-sm font-medium">
            活動卡爪位置（拖圖或滑桿微調，刻意不顯示數值）
            <input
              type="range"
              min={0}
              max={60}
              step={0.05}
              value={jawMm}
              onChange={(e) => setJawMm(Number(e.target.value))}
              className={simRangeClass}
              aria-label="活動卡爪位置（數值刻意不顯示，請讀游標尺）"
              aria-valuetext="位置調整中，數值不顯示，請讀游標尺刻度"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={simButtonClass} onClick={checkClamp}>
              夾緊了，確認
            </button>
            <button type="button" className={simSecondaryButtonClass} onClick={newObject}>
              換一個物件
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block text-sm font-medium">
            你的讀值（mm）
            <input
              type="number"
              inputMode="decimal"
              step="0.05"
              value={readingInput}
              onChange={(e) => setReadingInput(e.target.value)}
              placeholder="例如 23.65"
              className={`${simInputClass} mt-1 block`}
            />
          </label>
          <button type="button" className={simButtonClass} onClick={checkReading}>
            送出讀值
          </button>
          <button type="button" className={simSecondaryButtonClass} onClick={newObject}>
            換一個物件重練
          </button>
        </div>
      )}
      <SimFeedback kind={feedback.kind} text={feedback.text} />
      <p className="text-xs text-muted-foreground">
        讀法：主尺整數 mm ＋ 游標對齊線序號 × 0.05 mm（本卡尺解析度 0.05 mm）。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- 千分尺 ----------------

interface MicrometerQuestion {
  mainMm: number;
  halfMm: boolean;
  thimbleDiv: number;
}

function randomMicrometerQuestion(): MicrometerQuestion {
  return {
    mainMm: 4 + Math.floor(Math.random() * 17), // 4–20
    halfMm: Math.random() < 0.5,
    thimbleDiv: Math.floor(Math.random() * 50),
  };
}

export function MicrometerSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [question, setQuestion] = useState<MicrometerQuestion>(randomMicrometerQuestion);
  const [input, setInput] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error" | "info"; text: string }>({
    kind: "info",
    text: "看套管露出的刻度（整數 mm 與半 mm 線），再看套筒哪一格對齊基準線。",
  });

  const trueMm = micrometerReading(question.mainMm, question.halfMm, question.thimbleDiv);
  // 套筒邊緣位置：以 0mm 在 x=70、每 mm 13px 呈現套管刻度。
  // 邊緣略過最後一條露出刻度 3px，半 mm 線露出時才看得見（真千分尺讀法）。
  const edgeX = 70 + (question.mainMm + (question.halfMm ? 0.5 : 0)) * 13 + 3;

  const sleeveTicks = [];
  for (let mm = 0; mm <= 22; mm += 1) {
    const x = 70 + mm * 13;
    sleeveTicks.push(
      <g key={`m${mm}`}>
        <line x1={x} y1={100} x2={x} y2={82} stroke="currentColor" strokeWidth={1} />
        {mm % 5 === 0 && (
          <text x={x} y={74} textAnchor="middle" fontSize={11} fill="currentColor">
            {mm}
          </text>
        )}
        <line x1={x + 6.5} y1={100} x2={x + 6.5} y2={114} stroke="currentColor" strokeWidth={0.8} />
      </g>,
    );
  }
  const thimbleTicks = [];
  for (let k = -10; k <= 10; k += 1) {
    const div = (question.thimbleDiv + k + 50) % 50;
    const y = 100 - k * 5.2;
    const long = div % 5 === 0;
    thimbleTicks.push(
      <g key={k}>
        <line
          x1={edgeX}
          y1={y}
          x2={edgeX + (long ? 28 : 16)}
          y2={y}
          stroke={k === 0 ? "#dc2626" : "#1d4ed8"}
          strokeWidth={k === 0 ? 2 : 1}
        />
        {long && (
          <text x={edgeX + 34} y={y + 4} fontSize={11} fill="#1d4ed8">
            {div}
          </text>
        )}
      </g>,
    );
  }

  const check = () => {
    const value = Number(input);
    if (micrometerReadingCorrect(value, trueMm)) {
      setFeedback({ kind: "ok", text: `讀值正確：${trueMm.toFixed(2)} mm。` });
      pass({ sim: "micrometer", readingMm: trueMm, attempts: attempts + 1 });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "micrometer" });
      setFeedback({
        kind: "error",
        text: "不對。讀法：套管整數 mm ＋（半 mm 線露出加 0.5）＋ 套筒對齊格數 × 0.01 mm。注意半 mm 線在基準線下方。",
      });
    }
  };

  const newQuestion = () => {
    setQuestion(randomMicrometerQuestion());
    setInput("");
    setFeedback({ kind: "info", text: "新題目：讀出這個千分尺的尺寸。" });
  };

  return (
    <SimShell
      title="🔩 千分尺讀數"
      goal="正確讀出千分尺尺寸（±0.01 mm 內）。解析度 0.01 mm，比卡尺更精密。"
      passed={passed}
    >
      <div className="overflow-x-auto rounded-xl border bg-slate-50 p-2 text-slate-800 dark:bg-slate-900 dark:text-slate-100" tabIndex={0} role="group" aria-label="千分尺刻度示意圖（可左右捲動）">
        <svg viewBox="0 0 560 190" className="w-full min-w-[340px] select-none" role="img" aria-label="千分尺套管與套筒刻度示意圖">
          {/* 套管 */}
          <rect x={40} y={62} width={330} height={76} rx={8} fill="#cbd5e1" stroke="#64748b" />
          <line x1={46} y1={100} x2={edgeX} y2={100} stroke="#dc2626" strokeWidth={1.6} />
          {sleeveTicks}
          {/* 套筒（蓋住邊緣右側的套管刻度） */}
          <rect x={edgeX} y={40} width={150} height={120} rx={10} fill="#dbeafe" stroke="#2563eb" strokeWidth={1.6} />
          {thimbleTicks}
          <text x={46} y={158} fontSize={11} fill="currentColor">套管（上：整數 mm／下：半 mm 線）</text>
          <text x={edgeX + 60} y={178} fontSize={11} fill="#2563eb">套筒（50 格）</text>
        </svg>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block text-sm font-medium">
          你的讀值（mm）
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="例如 12.87"
            className={`${simInputClass} mt-1 block`}
          />
        </label>
        <button type="button" className={simButtonClass} onClick={check}>
          送出讀值
        </button>
        <button type="button" className={simSecondaryButtonClass} onClick={newQuestion}>
          換一題
        </button>
      </div>
      <SimFeedback kind={feedback.kind} text={feedback.text} />
      <p className="text-xs text-muted-foreground">
        讀法：套管整數 mm ＋ 半 mm 線（露出加 0.5）＋ 套筒格數 × 0.01 mm。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}
