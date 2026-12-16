import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { prefersReducedMotion } from "@/lib/motion";
// 繪圖（Fusion）概念模擬器第二批（2026-12-14）：草圖入門、特徵參數、
// 軸配合、支架孔位、鈑金折彎、齒輪嚙合、三視圖、輸出格式、FRC 規範。
// 誠實標示：瀏覽器概念模擬，不是真 Fusion；判定公式在 fusion-sim-logic2.ts
// （附公開標準來源註記），實作仍要在 Fusion 完成並以 STL/簽核驗收。
// 手機可用：觸控目標 ≥44px、滑桿全寬、SVG 自適應。
import { useEffect, useState } from "react";
import type { SimProps } from "./sim-logic";
import {
  SimShell,
  SimFeedback,
  useSimPass,
  simButtonClass,
  simSecondaryButtonClass,
  simRangeClass,
} from "./shared";
import {
  sketchBasicsPassed,
  sketchCenteredAtOrigin,
  unitConversionCorrect,
  inchToMm,
  featureFilletPassed,
  patternSpanMm,
  patternFitsPlate,
  fitKind,
  diametralClearanceMm,
  slidingFitOk,
  spacerVolumeMm3,
  shaftFitPassed,
  minEdgeDistanceMm,
  edgeDistanceOk,
  holeSpacingMm,
  bracketHolePassed,
  bendAllowanceMm,
  flatLengthMm,
  sheetMetalBendPassed,
  gearPitchDiameterMm,
  gearCenterDistanceMm,
  gearTipDiameterMm,
  gearRatio,
  gearOutputRpm,
  gearMeshPassed,
  GEAR_MIN_TEETH_NO_UNDERCUT,
  drawingViewsResult,
  exportFormatResult,
  unitErrorKind,
  beltTeethNeeded,
  pulleyPitchDiameterMm,
  onHoleGrid,
  frcDesignPassed,
  HOLE_GRID_MM,
} from "./fusion-sim-logic2";

type Msg = { kind: "ok" | "warn" | "error" | "info"; text: string };

function ChoiceRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ id: string; label: string }>;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label} onKeyDown={radioGroupKeyDown}>
        {options.map((o, oIdx) => (
          <button
            key={o.id}
            type="button"
            role="radio" aria-checked={value === o.id} tabIndex={radioTabIndex(oIdx, options.findIndex((x) => x.id === value) >= 0 ? options.findIndex((x) => x.id === value) : null)}
            onClick={() => onChange(o.id)}
            className={`min-h-11 rounded-xl border px-3 py-2 text-sm ${
              value === o.id ? "border-blue-600 bg-blue-50 font-bold dark:bg-blue-950" : ""
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}：{Number.isInteger(step) ? value : value.toFixed(2).replace(/0$/, "")} {unit}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={simRangeClass}
        aria-label={label}
        aria-valuetext={`${Number.isInteger(step) ? value : value.toFixed(2).replace(/0$/, "")} ${unit}`}
      />
    </label>
  );
}

const svgWrap = "overflow-x-auto rounded-xl border bg-slate-50 p-2 dark:bg-slate-900";
const svgClass = "w-full min-w-[320px] select-none";

// ---------------- fusion-1 草圖入門 ----------------

const SKETCH_INCH = 0.5;

export function SketchBasicsSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [plane, setPlane] = useState("");
  const [offsetX, setOffsetX] = useState(18);
  const [offsetY, setOffsetY] = useState(-12);
  const [inputMm, setInputMm] = useState(0.5);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: "三件事：選對草圖平面、把 80×50 矩形中心移到原點、把 0.5 inch 換算成 mm。",
  });

  const centered = sketchCenteredAtOrigin(offsetX, offsetY);
  const unitOk = unitConversionCorrect(inputMm, SKETCH_INCH);
  // 顯示：1 mm = 2.6px，矩形 80×50
  const cx = 280 + offsetX * 2.6;
  const cy = 150 - offsetY * 2.6;

  const check = () => {
    if (sketchBasicsPassed(plane, offsetX, offsetY, inputMm, SKETCH_INCH)) {
      setMessage({
        kind: "ok",
        text: `完成：XY 平面草圖、中心對齊原點、0.5 inch = ${inchToMm(SKETCH_INCH)} mm。進 Fusion 第一張草圖就是這個流程。`,
      });
      pass({ sim: "sketch-basics", plane, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "sketch-basics" });
    const problems: string[] = [];
    if (!plane) problems.push("還沒選草圖平面");
    else if (plane !== "XY") problems.push("平板往 Z 拉伸厚度，草圖應畫在 XY 平面");
    if (!centered)
      problems.push(`矩形中心偏離原點 ${Math.hypot(offsetX, offsetY).toFixed(1)} mm（需 ≤0.5）`);
    if (!unitOk) problems.push(`0.5 inch 不是 ${inputMm} mm（1 inch = 25.4 mm）`);
    setMessage({ kind: "warn", text: problems.join("；") + "。" });
  };

  return (
    <SimShell
      title="📐 草圖入門：平面、原點與單位"
      goal="平板零件：選 XY 平面、矩形中心對齊原點（偏移 ≤0.5 mm）、正確換算 0.5 inch → mm。"
      passed={passed}
    >
      <div className={svgWrap} tabIndex={0} role="group" aria-label="草圖平面與原點示意圖（可左右捲動）">
        <svg viewBox="0 0 560 300" className={svgClass} role="img" aria-label="草圖平面與原點示意圖">
          <line x1={30} y1={150} x2={530} y2={150} stroke="#94a3b8" strokeDasharray="5 5" />
          <line x1={280} y1={16} x2={280} y2={284} stroke="#94a3b8" strokeDasharray="5 5" />
          <rect
            x={cx - 104}
            y={cy - 65}
            width={208}
            height={130}
            fill={centered ? "rgba(22,163,74,0.14)" : "rgba(37,99,235,0.10)"}
            stroke={centered ? "#16a34a" : "#2563eb"}
            strokeWidth={2.5}
          />
          {[-1, 1].map((sx) =>
            [-1, 1].map((sy) => (
              <circle
                key={`${sx}-${sy}`}
                cx={cx + sx * 78}
                cy={cy + sy * 39}
                r={7}
                fill="#fff"
                stroke="#334155"
                strokeWidth={1.8}
              />
            )),
          )}
          <circle cx={280} cy={150} r={4} fill="#dc2626" />
          <text x={289} y={142} fontSize={11} fill="#dc2626">原點</text>
          <circle cx={cx} cy={cy} r={4} fill="#1d4ed8" />
          <text x={cx + 9} y={cy - 8} fontSize={11} fill="#1d4ed8">矩形中心</text>
          <text x={36} y={40} fontSize={14} fontWeight={800} fill={centered ? "#16a34a" : "#b45309"}>
            {centered ? "✓ 中心已對齊原點" : `中心偏移 (${offsetX}, ${offsetY}) mm`}
          </text>
          <text x={36} y={278} fontSize={12} fill="#475569">
            80×50 mm 矩形、四角 Ø5.5 圓（第 1 課作業形狀）
          </text>
        </svg>
      </div>

      <ChoiceRow
        label="1) 平板零件（往 Z 拉伸厚度）的草圖平面"
        value={plane}
        onChange={setPlane}
        options={[
          { id: "XY", label: "XY 平面" },
          { id: "XZ", label: "XZ 平面" },
          { id: "YZ", label: "YZ 平面" },
        ]}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <SliderRow label="2) 中心 X 偏移" value={offsetX} min={-30} max={30} step={1} unit="mm" onChange={setOffsetX} />
        <SliderRow label="中心 Y 偏移" value={offsetY} min={-30} max={30} step={1} unit="mm" onChange={setOffsetY} />
      </div>
      <SliderRow
        label="3) 0.5 inch 換算成 mm"
        value={inputMm}
        min={0}
        max={30}
        step={0.1}
        unit="mm"
        onChange={setInputMm}
      />
      <button type="button" className={simButtonClass} onClick={check}>
        檢查草圖設定
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        概念模擬（非真 Fusion）。1 inch = 25.4 mm；在 Fusion 輸入框打「0.5 in」會自動換算。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- fusion-3 特徵參數（圓角/抽殼/陣列） ----------------

export function FeatureFilletSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [fillet, setFillet] = useState(1);
  const [wall, setWall] = useState(0.5);
  const [count, setCount] = useState(2);
  const [spacing, setSpacing] = useState(30);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: "板 100×60×6 mm：四角圓角 R4–8、抽殼壁厚 1.5–2.5 mm、孔陣列 ≥4 孔且不超出板長（兩端邊距各 12 mm）。",
  });

  const span = patternSpanMm(count, spacing);
  const fits = patternFitsPlate(count, spacing, 100, 12);
  // 顯示比例 4.4px/mm，板 100×60 → 440×264，置於 (60,28)
  const s = 4.4;
  const holes = Array.from({ length: count }, (_, i) => 60 + (50 - span / 2 + i * spacing) * s);

  const check = () => {
    const input = { filletRadiusMm: fillet, shellWallMm: wall, patternCount: count, patternSpacingMm: spacing };
    if (featureFilletPassed(input)) {
      setMessage({
        kind: "ok",
        text: `特徵參數合理：R${fillet} 圓角、壁厚 ${wall} mm、${count} 孔陣列跨距 ${span} mm。Fillet/Shell/Pattern 在 Fusion 就是這樣定參數。`,
      });
      pass({ sim: "feature-fillet", filletMm: fillet, wallMm: wall, patternCount: count, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "feature-fillet" });
    const problems: string[] = [];
    if (fillet < 4) problems.push(`圓角 R${fillet} 太小，尖角還在（目標 R4–8）`);
    if (fillet > 8) problems.push(`圓角 R${fillet} 太大，會吃掉孔位區（目標 R4–8）`);
    if (wall < 1.5) problems.push(`壁厚 ${wall} mm 太薄，抽殼後強度不足（目標 1.5–2.5）`);
    if (wall > 2.5) problems.push(`壁厚 ${wall} mm 超出本題目標區間 1.5–2.5 mm`);
    if (count < 4) problems.push(`陣列只有 ${count} 孔（需 ≥4）`);
    if (!fits) problems.push(`陣列跨距 ${span} mm + 兩端邊距 24 mm 超出板長 100 mm`);
    setMessage({ kind: "warn", text: problems.join("；") + "。" });
  };

  return (
    <SimShell
      title="🪵 特徵參數：圓角 / 抽殼 / 陣列"
      goal="板 100×60×6 mm：圓角 R4–8 mm、抽殼壁厚 1.5–2.5 mm、孔陣列 ≥4 孔且跨距+邊距 ≤ 板長。"
      passed={passed}
    >
      <div className={svgWrap} tabIndex={0} role="group" aria-label="圓角抽殼陣列預覽（可左右捲動）">
        <svg viewBox="0 0 560 330" className={svgClass} role="img" aria-label="圓角抽殼陣列預覽">
          <rect
            x={60}
            y={28}
            width={100 * s}
            height={60 * s}
            rx={fillet * s}
            fill="rgba(59,130,246,0.12)"
            stroke="#2563eb"
            strokeWidth={2.5}
          />
          <rect
            x={60 + wall * s}
            y={28 + wall * s}
            width={(100 - 2 * wall) * s}
            height={(60 - 2 * wall) * s}
            rx={Math.max(0, (fillet - wall) * s)}
            fill="none"
            stroke="#7c3aed"
            strokeWidth={1.8}
            strokeDasharray="6 4"
          />
          {holes.map((hx, i) => (
            <circle
              key={i}
              cx={hx}
              cy={28 + 30 * s}
              r={3.25 * s}
              fill={fits ? "#fff" : "rgba(220,38,38,0.3)"}
              stroke={fits ? "#334155" : "#dc2626"}
              strokeWidth={1.8}
            />
          ))}
          <text x={60} y={322} fontSize={13} fill="#334155">
            藍框＝外形（R{fillet}），紫虛線＝抽殼內壁（壁厚 {wall} mm），圓＝陣列孔 Ø6.5
          </text>
          <text x={500} y={322} textAnchor="end" fontSize={13} fontWeight={800} fill={fits ? "#16a34a" : "#dc2626"}>
            跨距 {span} mm
          </text>
        </svg>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SliderRow label="圓角半徑 R" value={fillet} min={0} max={15} step={0.5} unit="mm" onChange={setFillet} />
        <SliderRow label="抽殼壁厚" value={wall} min={0.5} max={4} step={0.25} unit="mm" onChange={setWall} />
        <SliderRow label="陣列孔數" value={count} min={1} max={8} step={1} unit="孔" onChange={setCount} />
        <SliderRow label="陣列間距" value={spacing} min={10} max={40} step={1} unit="mm" onChange={setSpacing} />
      </div>
      <button type="button" className={simButtonClass} onClick={check}>
        檢查特徵參數
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        概念預覽（非 Fusion 渲染）。圓角上限受相鄰邊長限制；本題抽殼壁厚目標區間 1.5–2.5 mm（強度與重量取捨，實際零件依用途定）。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- fusion-4 軸配合 ----------------

const SHAFT_D = 12.7;
const SPACER_OD = 30;
const SPACER_LEN = 40;

export function ShaftFitSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [bore, setBore] = useState(12.4);
  const [length, setLength] = useState(32);
  const [fit, setFit] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: `軸套要在 Ø${SHAFT_D} 軸上滑動調整：調整內孔讓直徑間隙落在 0.03–0.20 mm，長度設 ${SPACER_LEN} mm，並選對配合種類。`,
  });

  const clearance = diametralClearanceMm(bore, SHAFT_D);
  const kind = fitKind(bore, SHAFT_D);
  const ok = slidingFitOk(bore, SHAFT_D);
  const volume = spacerVolumeMm3(SPACER_OD, bore, length);
  // 剖面顯示：外徑 30 → r 110px，內孔依比例
  const boreR = (bore / SPACER_OD) * 110;
  const shaftR = (SHAFT_D / SPACER_OD) * 110;

  const check = () => {
    if (
      shaftFitPassed({
        boreDiameterMm: bore,
        shaftDiameterMm: SHAFT_D,
        chosenFit: fit,
        lengthMm: length,
        targetLengthMm: SPACER_LEN,
      })
    ) {
      setMessage({
        kind: "ok",
        text: `間隙配合成立：內孔 Ø${bore.toFixed(2)}、直徑間隙 ${clearance.toFixed(2)} mm、長 ${length} mm，體積約 ${Math.round(volume).toLocaleString()} mm³（對照 STL 驗證規格 23,127（內孔 Ø12.8 時））。`,
      });
      pass({ sim: "shaft-fit", boreMm: bore, clearanceMm: Math.round(clearance * 100) / 100, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "shaft-fit", fitKind: kind });
    const problems: string[] = [];
    if (kind === "interference")
      problems.push(`內孔 Ø${bore.toFixed(2)} 明顯小於軸徑，干涉配合，軸套壓不進去也滑不動`);
    else if (kind === "transition")
      problems.push(`間隙 ${clearance.toFixed(2)} mm 接近 0，屬過渡配合（實際成品可能微緊也可能微鬆），不符合滑配目標 0.03–0.20`);
    else if (clearance < 0.03)
      problems.push(`間隙只有 ${clearance.toFixed(2)} mm，加工誤差就可能卡死（目標 0.03–0.20）`);
    else if (clearance > 0.2)
      problems.push(`間隙 ${clearance.toFixed(2)} mm 太大，軸套會晃動偏心（目標 0.03–0.20）`);
    if (fit && fit !== kind) problems.push("配合種類選錯：看間隙正負判斷");
    if (!fit) problems.push("還沒選配合種類");
    if (Math.abs(length - SPACER_LEN) > 0.5) problems.push(`長度 ${length} mm，目標 ${SPACER_LEN} mm`);
    setMessage({ kind: "warn", text: problems.join("；") + "。" });
  };

  return (
    <SimShell
      title="🔩 軸與軸套配合"
      goal={`軸套（外徑 Ø${SPACER_OD}、長 ${SPACER_LEN} mm）套在 Ø${SHAFT_D} 軸上滑動：直徑間隙 0.03–0.20 mm（間隙配合）。`}
      passed={passed}
    >
      <div className={svgWrap} tabIndex={0} role="group" aria-label="軸套剖面配合示意圖（可左右捲動）">
        <svg viewBox="0 0 560 300" className={svgClass} role="img" aria-label="軸套剖面配合示意圖">
          <circle cx={200} cy={150} r={110} fill="#e2e8f0" stroke="#64748b" strokeWidth={2} />
          <circle cx={200} cy={150} r={boreR} fill="#fff" stroke="#334155" strokeWidth={2} />
          <circle
            cx={200}
            cy={150}
            r={shaftR}
            fill={kind === "interference" ? "rgba(220,38,38,0.45)" : kind === "transition" ? "rgba(245,158,11,0.45)" : "rgba(59,130,246,0.4)"}
            stroke={kind === "interference" ? "#dc2626" : kind === "transition" ? "#d97706" : "#2563eb"}
            strokeWidth={2}
          />
          <text x={200} y={154} textAnchor="middle" fontSize={12} fontWeight={700} fill="#1e3a8a">
            軸 Ø{SHAFT_D}
          </text>
          <text x={200} y={30} textAnchor="middle" fontSize={13} fill="#334155">
            軸套外徑 Ø{SPACER_OD}／內孔 Ø{bore.toFixed(2)}
          </text>
          <g fontSize={14} fill="#334155">
            <text x={360} y={90}>直徑間隙：{clearance.toFixed(2)} mm</text>
            <text x={360} y={120}>
              目前配合：
              {kind === "clearance" ? "間隙配合" : kind === "interference" ? "干涉配合" : "過渡配合"}
            </text>
            <text x={360} y={150}>長度：{length} mm</text>
            <text x={360} y={180}>體積 ≈ {Math.round(volume).toLocaleString()} mm³</text>
          </g>
          <text x={360} y={225} fontSize={15} fontWeight={800} fill={ok ? "#16a34a" : "#b45309"}>
            {ok ? "✓ 滑配間隙在目標區間" : kind === "interference" ? "⚠ 干涉：裝不進去" : kind === "transition" ? "過渡配合：間隙≈0，不符滑配目標" : "間隙不在 0.03–0.20 區間"}
          </text>
        </svg>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SliderRow label="軸套內孔 Ø" value={bore} min={12.2} max={13.4} step={0.01} unit="mm" onChange={setBore} />
        <SliderRow label="軸套長度" value={length} min={20} max={60} step={1} unit="mm" onChange={setLength} />
      </div>
      <ChoiceRow
        label="這種配合叫什麼？（依目前間隙判斷）"
        value={fit}
        onChange={setFit}
        options={[
          { id: "clearance", label: "間隙配合" },
          { id: "transition", label: "過渡配合" },
          { id: "interference", label: "干涉配合" },
        ]}
      />
      <button type="button" className={simButtonClass} onClick={check}>
        檢查配合
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        概念模擬：間隙區間為教學目標，實際公差依加工能力調整（依隊內設備）。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- fusion-5 支架孔位佈局 ----------------

const PLATE_W = 100;
const PLATE_H = 60;
const HOLE_D = 6.5;

export function BracketHoleSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [edgeX, setEdgeX] = useState(6);
  const [edgeY, setEdgeY] = useState(20);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: `支架 ${PLATE_W}×${PLATE_H} mm、四孔 Ø${HOLE_D}：調整孔心邊距，讓孔距 = 76×36 mm，且邊距 ≥ 1.5D = ${minEdgeDistanceMm(HOLE_D).toFixed(2)} mm。`,
  });

  const spacingX = holeSpacingMm(PLATE_W, edgeX);
  const spacingY = holeSpacingMm(PLATE_H, edgeY);
  const edgeOk = edgeDistanceOk(edgeX, HOLE_D) && edgeDistanceOk(edgeY, HOLE_D);
  const s = 4.4;
  const holePos = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy) => ({
      x: 60 + (PLATE_W / 2 + (sx * spacingX) / 2) * s,
      y: 28 + (PLATE_H / 2 + (sy * spacingY) / 2) * s,
    })),
  );

  const check = () => {
    if (
      bracketHolePassed({
        plateWidthMm: PLATE_W,
        plateHeightMm: PLATE_H,
        holeDiameterMm: HOLE_D,
        edgeXMm: edgeX,
        edgeYMm: edgeY,
        targetSpacingXMm: 76,
        targetSpacingYMm: 36,
      })
    ) {
      setMessage({
        kind: "ok",
        text: `孔位佈局完成：邊距 ${edgeX}×${edgeY} mm（≥1.5D）、孔距 ${spacingX}×${spacingY} mm。這就是第 5 課支架的孔位。`,
      });
      pass({ sim: "bracket-hole-layout", edgeXMm: edgeX, edgeYMm: edgeY, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "bracket-hole-layout" });
    const problems: string[] = [];
    if (!edgeDistanceOk(edgeX, HOLE_D))
      problems.push(`X 邊距 ${edgeX} mm < 1.5D（${minEdgeDistanceMm(HOLE_D).toFixed(2)} mm），受力會撕裂板邊`);
    if (!edgeDistanceOk(edgeY, HOLE_D))
      problems.push(`Y 邊距 ${edgeY} mm < 1.5D（${minEdgeDistanceMm(HOLE_D).toFixed(2)} mm），受力會撕裂板邊`);
    if (Math.abs(spacingX - 76) > 1) problems.push(`X 孔距目前 ${spacingX} mm，目標 76 mm`);
    if (Math.abs(spacingY - 36) > 1) problems.push(`Y 孔距目前 ${spacingY} mm，目標 36 mm`);
    setMessage({ kind: "warn", text: problems.join("；") + "。" });
  };

  return (
    <SimShell
      title="🕳️ 支架孔位佈局"
      goal={`四孔 Ø${HOLE_D} 對稱佈局：孔距 76×36 mm，且孔心邊距 ≥ 1.5×孔徑 = ${minEdgeDistanceMm(HOLE_D).toFixed(2)} mm。`}
      passed={passed}
    >
      <div className={svgWrap} tabIndex={0} role="group" aria-label="支架孔位佈局示意圖（可左右捲動）">
        <svg viewBox="0 0 560 330" className={svgClass} role="img" aria-label="支架孔位佈局示意圖">
          <rect x={60} y={28} width={PLATE_W * s} height={PLATE_H * s} rx={6 * s} fill="rgba(59,130,246,0.10)" stroke="#2563eb" strokeWidth={2.5} />
          {holePos.map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r={(HOLE_D / 2) * s} fill={edgeOk ? "#fff" : "rgba(220,38,38,0.3)"} stroke={edgeOk ? "#334155" : "#dc2626"} strokeWidth={1.8} />
              <line x1={p.x - 20} y1={p.y} x2={p.x + 20} y2={p.y} stroke="#94a3b8" strokeDasharray="3 3" />
              <line x1={p.x} y1={p.y - 20} x2={p.x} y2={p.y + 20} stroke="#94a3b8" strokeDasharray="3 3" />
            </g>
          ))}
          <text x={60} y={322} fontSize={13} fill="#334155">
            孔距 {spacingX}×{spacingY} mm（目標 76×36）
          </text>
          <text x={500} y={322} textAnchor="end" fontSize={13} fontWeight={800} fill={edgeOk ? "#16a34a" : "#dc2626"}>
            {edgeOk ? "✓ 邊距 ≥1.5D" : "⚠ 邊距不足，會撕裂"}
          </text>
        </svg>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SliderRow label="孔心距左右邊" value={edgeX} min={4} max={30} step={0.5} unit="mm" onChange={setEdgeX} />
        <SliderRow label="孔心距上下邊" value={edgeY} min={4} max={28} step={0.5} unit="mm" onChange={setEdgeY} />
      </div>
      <button type="button" className={simButtonClass} onClick={check}>
        檢查孔位
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        1.5D 邊距為經驗法則（重要處用 2D），高載荷處應再放大並請幹部確認。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- fusion-5 鈑金折彎展開 ----------------

export function SheetMetalBendSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [radius, setRadius] = useState(1.5);
  const [blank, setBlank] = useState(90);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: "L 形支架：腿長 50+40 mm（量到外側尖點）、板厚 3 mm、90° 折彎。選內折彎半徑 r=3–6 mm，再把下料長度調到展開長度 ±0.5 mm。",
  });

  const ba = bendAllowanceMm(90, radius, 3);
  const flat = flatLengthMm(50, 40, radius, 3);
  const blankOk = Math.abs(blank - flat) <= 0.5;
  // L 形剖面顯示
  const s = 3.4;
  const ox = 130;
  const oy = 250;

  const check = () => {
    if (sheetMetalBendPassed({ innerRadiusMm: radius, blankLengthMm: blank })) {
      setMessage({
        kind: "ok",
        text: `展開正確：r=${radius} mm、折彎裕量 BA=${ba.toFixed(2)} mm、展開長度 ${flat.toFixed(2)} mm，下料 ${blank.toFixed(1)} mm。注意展開長度不等於 50+40=90。`,
      });
      pass({ sim: "sheet-metal-bend", radiusMm: radius, flatMm: Math.round(flat * 100) / 100, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "sheet-metal-bend" });
    const problems: string[] = [];
    if (radius < 3) problems.push(`內半徑 r=${radius} mm < 板厚 3 mm，折彎外側容易裂`);
    if (radius > 6) problems.push(`內半徑 r=${radius} mm 太大，佔空間且回彈難控（目標 3–6）`);
    if (!blankOk)
      problems.push(
        `下料 ${blank.toFixed(1)} mm 與展開長度 ${flat.toFixed(2)} mm 差 ${(blank - flat).toFixed(2)} mm（需 ±0.5）；展開 = 50+40 − 2×(r+3) + BA`,
      );
    setMessage({ kind: "warn", text: problems.join("；") + "。" });
  };

  return (
    <SimShell
      title="📐 鈑金折彎展開"
      goal="L 支架腿長 50+40 mm、板厚 3 mm：內半徑 r=3–6 mm，下料長度 = 展開長度（±0.5 mm）。"
      passed={passed}
    >
      <div className={svgWrap} tabIndex={0} role="group" aria-label="鈑金折彎剖面與展開示意圖（可左右捲動）">
        <svg viewBox="0 0 560 310" className={svgClass} role="img" aria-label="鈑金折彎剖面與展開示意圖">
          {/* L 剖面：水平腿 50、垂直腿 40，板厚 3，內半徑 radius */}
          <path
            d={`M ${ox} ${oy} L ${ox + 50 * s} ${oy} L ${ox + 50 * s} ${oy - 3 * s}
                L ${ox + (3 + radius) * s} ${oy - 3 * s}
                Q ${ox + 3 * s} ${oy - 3 * s} ${ox + 3 * s} ${oy - (3 + radius) * s}
                L ${ox + 3 * s} ${oy - 40 * s} L ${ox} ${oy - 40 * s} Z`}
            fill="rgba(59,130,246,0.25)"
            stroke="#2563eb"
            strokeWidth={2}
          />
          <text x={ox + 25 * s} y={oy + 24} textAnchor="middle" fontSize={12} fill="#334155">腿 50 mm</text>
          <text x={ox - 12} y={oy - 20 * s} textAnchor="end" fontSize={12} fill="#334155">腿 40 mm</text>
          <text x={ox + 70} y={oy - 46} fontSize={12} fill="#7c3aed">內半徑 r={radius} mm</text>
          {/* 展開條 */}
          <g>
            <rect x={330} y={70} width={flat * 2.2} height={26} fill="rgba(22,163,74,0.18)" stroke="#16a34a" strokeWidth={2} />
            <rect x={330} y={120} width={blank * 2.2} height={26} fill={blankOk ? "rgba(22,163,74,0.35)" : "rgba(245,158,11,0.35)"} stroke={blankOk ? "#16a34a" : "#d97706"} strokeWidth={2} />
            <text x={330} y={60} fontSize={12} fill="#166534">展開長度 {flat.toFixed(2)} mm（BA={ba.toFixed(2)}）</text>
            <text x={330} y={112} fontSize={12} fill="#92400e">你的下料 {blank.toFixed(1)} mm</text>
            <text x={330} y={180} fontSize={13} fontWeight={800} fill={blankOk ? "#16a34a" : "#b45309"}>
              {blankOk ? "✓ 下料長度對齊展開" : `差 ${(blank - flat).toFixed(2)} mm`}
            </text>
          </g>
        </svg>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SliderRow label="內折彎半徑 r" value={radius} min={1} max={10} step={0.5} unit="mm" onChange={setRadius} />
        <SliderRow label="下料長度" value={blank} min={75} max={95} step={0.1} unit="mm" onChange={setBlank} />
      </div>
      <button type="button" className={simButtonClass} onClick={check}>
        檢查展開
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        BA = (π/180)×90°×(r + K×t)，K=0.44 教學值，實際依材料與模具（依隊內設備調整）；Fusion Sheet Metal 會自動算展開。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- fusion-6 齒輪嚙合 ----------------

const GEAR_TARGET = { ratio: 3, centerMm: 80, inputRpm: 3000 };

function gearPath(cx: number, cy: number, pitchR: number, teeth: number, rotDeg: number): string {
  const tipR = pitchR * 1.12;
  const rootR = pitchR * 0.88;
  const step = (Math.PI * 2) / teeth;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = (rotDeg * Math.PI) / 180 + i * step;
    const seq: Array<[number, number]> = [
      [rootR, 0],
      [tipR, 0.22],
      [tipR, 0.5],
      [rootR, 0.72],
    ];
    for (const [r, f] of seq) {
      const ang = a + step * f;
      pts.push(`${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`);
    }
  }
  return `M ${pts.join(" L ")} Z`;
}

export function GearMeshSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [moduleMm, setModuleMm] = useState(2);
  const [z1, setZ1] = useState(16);
  const [z2, setZ2] = useState(40);
  // 減少動態使用者預設暫停自動旋轉（仍可按「播放動畫」主動開啟）。
  const [running, setRunning] = useState(() => !prefersReducedMotion());
  const [rot, setRot] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: `目標：減速比 ${GEAR_TARGET.ratio}:1、中心距 ${GEAR_TARGET.centerMm} mm。調整模數與齒數（a = m(z1+z2)/2），動畫會即時嚙合。`,
  });

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setRot((r) => (r + 2) % 360), 40);
    return () => clearInterval(id);
  }, [running]);

  const center = gearCenterDistanceMm(moduleMm, z1, z2);
  const ratio = gearRatio(z1, z2);
  const outRpm = gearOutputRpm(GEAR_TARGET.inputRpm, z1, z2);
  const d1 = gearPitchDiameterMm(moduleMm, z1);
  const d2 = gearPitchDiameterMm(moduleMm, z2);
  // 顯示比例：依中心距自動縮放，兩輪節圓相切
  const scale = Math.min(2.6, 330 / Math.max(center, 1));
  const r1 = (d1 / 2) * scale;
  const r2 = (d2 / 2) * scale;
  const cx1 = 280 - (center / 2) * scale;
  const cx2 = 280 + (center / 2) * scale;
  const cy = 160;
  // 從動輪反向旋轉、角速度依齒數比，齒相位錯半齒嚙合（概念動畫）
  const rot2 = -(rot * z1) / z2 + 180 / z2;

  const check = () => {
    if (
      gearMeshPassed({
        moduleMm,
        teeth1: z1,
        teeth2: z2,
        targetRatio: GEAR_TARGET.ratio,
        targetCenterDistanceMm: GEAR_TARGET.centerMm,
      })
    ) {
      setMessage({
        kind: "ok",
        text: `嚙合設計完成：m=${moduleMm}、z1=${z1}、z2=${z2}，中心距 ${center} mm、減速比 ${ratio.toFixed(2)}:1，輸入 ${GEAR_TARGET.inputRpm} rpm → 輸出 ${Math.round(outRpm)} rpm。側板軸孔距就畫 ${center} mm。`,
      });
      pass({ sim: "gear-mesh", moduleMm, teeth1: z1, teeth2: z2, centerMm: center, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "gear-mesh" });
    const problems: string[] = [];
    if (Math.abs(ratio - GEAR_TARGET.ratio) > 0.05)
      problems.push(`減速比目前 ${ratio.toFixed(2)}:1（z2/z1），目標 ${GEAR_TARGET.ratio}:1`);
    if (Math.abs(center - GEAR_TARGET.centerMm) > 1)
      problems.push(`中心距目前 ${center} mm（m(z1+z2)/2），目標 ${GEAR_TARGET.centerMm} mm`);
    setMessage({ kind: "warn", text: problems.join("；") + "。" });
  };

  return (
    <SimShell
      title="⚙️ 齒輪嚙合：模數、齒數、中心距"
      goal={`設計一對齒輪：減速比 ${GEAR_TARGET.ratio}:1、中心距 ${GEAR_TARGET.centerMm} mm（輸入 ${GEAR_TARGET.inputRpm} rpm）。`}
      passed={passed}
    >
      <div className={svgWrap} tabIndex={0} role="group" aria-label="齒輪嚙合動畫（可左右捲動）">
        <svg viewBox="0 0 560 330" className={svgClass} role="img" aria-label="齒輪嚙合動畫">
          <path d={gearPath(cx1, cy, r1, z1, rot)} fill="rgba(59,130,246,0.3)" stroke="#2563eb" strokeWidth={1.6} />
          <path d={gearPath(cx2, cy, r2, z2, rot2)} fill="rgba(245,158,11,0.3)" stroke="#d97706" strokeWidth={1.6} />
          <circle cx={cx1} cy={cy} r={r1} fill="none" stroke="#2563eb" strokeDasharray="4 4" />
          <circle cx={cx2} cy={cy} r={r2} fill="none" stroke="#d97706" strokeDasharray="4 4" />
          <circle cx={cx1} cy={cy} r={5} fill="#1d4ed8" />
          <circle cx={cx2} cy={cy} r={5} fill="#b45309" />
          <line x1={cx1} y1={cy + Math.max(r1, r2) + 26} x2={cx2} y2={cy + Math.max(r1, r2) + 26} stroke="#334155" />
          <text x={280} y={cy + Math.max(r1, r2) + 48} textAnchor="middle" fontSize={13} fontWeight={700} fill="#334155">
            中心距 a = {center} mm
          </text>
          <text x={cx1} y={34} textAnchor="middle" fontSize={12} fill="#1d4ed8">
            主動 z1={z1}（d={d1}、齒頂 Ø{gearTipDiameterMm(moduleMm, z1)}）
          </text>
          <text x={cx2} y={34} textAnchor="middle" fontSize={12} fill="#b45309">
            從動 z2={z2}（d={d2}、齒頂 Ø{gearTipDiameterMm(moduleMm, z2)}）
          </text>
        </svg>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <SliderRow label="模數 m" value={moduleMm} min={1} max={3} step={0.5} unit="mm" onChange={setModuleMm} />
        <SliderRow label="主動齒數 z1" value={z1} min={8} max={40} step={1} unit="齒" onChange={setZ1} />
        <SliderRow label="從動齒數 z2" value={z2} min={8} max={80} step={1} unit="齒" onChange={setZ2} />
      </div>
      <p className="text-sm">
        減速比 {ratio.toFixed(2)}:1；輸出轉速 {Math.round(outRpm)} rpm；中心距 {center} mm
        {z1 < GEAR_MIN_TEETH_NO_UNDERCUT && (
          <span className="text-amber-700 dark:text-amber-300">
            ；注意 z1 &lt; {GEAR_MIN_TEETH_NO_UNDERCUT} 標準齒形會根切，市售小齒輪靠變位設計
          </span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={simButtonClass} onClick={check}>
          檢查齒輪設計
        </button>
        <button type="button" className={simSecondaryButtonClass} onClick={() => setRunning((r) => !r)}>
          {running ? "暫停動畫" : "播放動畫"}
        </button>
      </div>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        虛線＝節圓（算軸距用節圓，不用齒頂圓）；齒形為概念示意，非漸開線精確齒形。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- fusion-8 三視圖與標註判讀 ----------------

function ViewSketch({ kind }: { kind: string }) {
  // L 形支架三視圖概念線稿：front=L 形、top=矩形+孔、side=矩形
  if (kind === "front-view")
    return (
      <svg viewBox="0 0 120 90" className="w-full" role="img" aria-label="視圖 A">
        <path d="M20 80 L20 15 L45 15 L45 55 L100 55 L100 80 Z" fill="rgba(59,130,246,0.12)" stroke="#2563eb" strokeWidth={2} />
        <circle cx={32} cy={32} r={6} fill="#fff" stroke="#334155" strokeWidth={1.6} />
        <circle cx={78} cy={67} r={6} fill="#fff" stroke="#334155" strokeWidth={1.6} />
      </svg>
    );
  if (kind === "top-view")
    return (
      <svg viewBox="0 0 120 90" className="w-full" role="img" aria-label="視圖 B">
        <rect x={15} y={25} width={90} height={40} fill="rgba(59,130,246,0.12)" stroke="#2563eb" strokeWidth={2} />
        <line x1={15} y1={45} x2={105} y2={45} stroke="#94a3b8" strokeDasharray="4 3" />
        <circle cx={78} cy={45} r={6} fill="#fff" stroke="#334155" strokeWidth={1.6} />
        <circle cx={32} cy={45} r={6} fill="none" stroke="#94a3b8" strokeDasharray="3 3" />
      </svg>
    );
  return (
    <svg viewBox="0 0 120 90" className="w-full" role="img" aria-label="視圖 C">
      <rect x={40} y={15} width={25} height={65} fill="rgba(59,130,246,0.12)" stroke="#2563eb" strokeWidth={2} />
      <rect x={65} y={55} width={35} height={25} fill="rgba(59,130,246,0.12)" stroke="#2563eb" strokeWidth={2} />
      <circle cx={52} cy={32} r={6} fill="none" stroke="#94a3b8" strokeDasharray="3 3" />
    </svg>
  );
}

export function DrawingViewsSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: "L 形支架（立牆在左、底板向右伸、兩面各有孔）：指出哪張是主視圖／上視圖／側視圖，再判讀孔註記。",
  });

  const set = (k: string) => (v: string) => setAnswers((a) => ({ ...a, [k]: v }));
  const viewOptions = [
    { id: "front-view", label: "圖 A（L 形）" },
    { id: "top-view", label: "圖 B（長矩形）" },
    { id: "side-view", label: "圖 C（窄矩形）" },
  ];

  const check = () => {
    const r = drawingViewsResult(answers);
    if (r.passed) {
      setMessage({
        kind: "ok",
        text: "三視圖對應與孔註記判讀全對：主視圖看 L 形、上視圖看底板孔位、側視圖看牆厚；「4× Ø6.5 THRU」= 4 個 Ø6.5 通孔。",
      });
      pass({ sim: "drawing-views", correct: r.correct, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "drawing-views", correct: r.correct });
    // 漸進提示：第一次只給方向、第二次給概念、第三次起才給具體對應
    if (attempts === 0) {
      setMessage({ kind: "warn", text: `答對 ${r.correct}/${r.total}。先想：每張圖是從哪個方向看零件？哪個輪廓最能表達 L 形特徵？孔註記可拆成數量、符號、加工方式三部分。` });
      return;
    }
    const hints: string[] = [];
    if (attempts === 1) {
      if (!r.perItem.front) hints.push("主視圖選最能表達零件形狀特徵的那張");
      if (!r.perItem.top) hints.push("上視圖想像從正上方往下投影，立牆會變成什麼");
      if (!r.perItem.side) hints.push("側視圖想像從側面投影，兩個面各剩多寬");
      if (!r.perItem.holeNote) hints.push("孔註記依序讀：數量、直徑符號、是否貫穿");
    } else {
      if (!r.perItem.front) hints.push("主視圖應選最能表達形狀的 L 形輪廓");
      if (!r.perItem.top) hints.push("上視圖從上往下看：底板是長矩形、立牆只剩一條邊");
      if (!r.perItem.side) hints.push("側視圖從側面看：立牆與底板都變窄矩形");
      if (!r.perItem.holeNote) hints.push("「4× Ø6.5 THRU」：4× 是數量、Ø 是直徑、THRU 是通孔");
    }
    setMessage({ kind: "warn", text: `答對 ${r.correct}/${r.total}。` + hints.join("；") + "。" });
  };

  return (
    <SimShell
      title="📏 工程圖三視圖對應與標註判讀"
      goal="L 形支架三張視圖各是哪個方向？孔註記「4× Ø6.5 THRU」是什麼意思？四題全對通過。"
      passed={passed}
    >
      <div className="grid grid-cols-3 gap-2">
        {(["front-view", "top-view", "side-view"] as const).map((k, i) => (
          <figure key={k} className="rounded-xl border p-2">
            <ViewSketch kind={k} />
            <figcaption className="mt-1 text-center text-sm font-bold">圖 {"ABC"[i]}</figcaption>
          </figure>
        ))}
      </div>
      <ChoiceRow label="主視圖（Front View）是哪張？" options={viewOptions} value={answers.front ?? ""} onChange={set("front")} />
      <ChoiceRow label="上視圖（Top View）是哪張？" options={viewOptions} value={answers.top ?? ""} onChange={set("top")} />
      <ChoiceRow label="側視圖（Side View）是哪張？" options={viewOptions} value={answers.side ?? ""} onChange={set("side")} />
      <ChoiceRow
        label="孔註記「4× Ø6.5 THRU」的意思"
        value={answers.holeNote ?? ""}
        onChange={set("holeNote")}
        options={[
          { id: "four-holes-6.5-through", label: "4 個 Ø6.5 mm 通孔" },
          { id: "one-hole-depth", label: "1 個孔深 6.5 mm" },
          { id: "thread", label: "M6.5 螺紋孔 4 個" },
          { id: "radius", label: "半徑 6.5 mm 圓角 4 處" },
        ]}
      />
      <button type="button" className={simButtonClass} onClick={check}>
        檢查判讀
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        概念線稿（非 Fusion Drawing 輸出）；投影法（第一角/第三角）依隊內慣例，圖面須標示。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- fusion-9 輸出格式/單位檢查 ----------------

export function ExportFormatSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: "四個交付情境各選對格式/診斷：2D 切割、3D CNC、3D 列印、單位事故判讀。",
  });

  const set = (k: string) => (v: string) => setAnswers((a) => ({ ...a, [k]: v }));
  const formatOptions = [
    { id: "DXF", label: "DXF" },
    { id: "STEP", label: "STEP" },
    { id: "STL", label: "STL" },
    { id: "PDF", label: "工程圖 PDF" },
  ];
  // 單位事故：預期 100 mm，量到 2540 mm
  const measured = 2540;
  const expected = 100;
  const kind = unitErrorKind(measured, expected);

  const check = () => {
    const r = exportFormatResult(answers);
    if (r.passed) {
      setMessage({
        kind: "ok",
        text: "交付判斷全對：切割給 DXF 輪廓、CNC 給 STEP 精確實體、列印給 STL 網格；2540/100=25.4 倍是 inch/mm 單位混淆。",
      });
      pass({ sim: "export-format", correct: r.correct, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "export-format", correct: r.correct });
    // 漸進提示：第一次只給方向、第二次給概念、第三次起才給具體對應
    if (attempts === 0) {
      setMessage({ kind: "warn", text: `答對 ${r.correct}/${r.total}。先分清每種交付要的是 2D 輪廓、精確 3D 實體還是三角網格；單位題先算量測值與預期值的比例倍數。` });
      return;
    }
    const hints: string[] = [];
    if (attempts === 1) {
      if (!r.perItem["laser-cut"]) hints.push("雷射切割機讀的是平面輪廓");
      if (!r.perItem["cnc-3d"]) hints.push("CNC 加工要精確曲面，三角網格會切出小平面");
      if (!r.perItem["print-3d"]) hints.push("3D 列印切片軟體讀三角網格");
      if (!r.perItem["unit-error"]) hints.push("比例倍數接近哪個常見單位換算常數");
    } else {
      if (!r.perItem["laser-cut"]) hints.push("雷射切割讀 2D 輪廓（材料厚度另外寫交付訊息）");
      if (!r.perItem["cnc-3d"]) hints.push("CNC 加工要精確曲面，三角網格會切出小平面");
      if (!r.perItem["print-3d"]) hints.push("3D 列印切片軟體讀三角網格");
      if (!r.perItem["unit-error"]) hints.push(`量到 ${measured}、預期 ${expected}，比例 ${(measured / expected).toFixed(1)} 倍想想 25.4`);
    }
    setMessage({ kind: "warn", text: `答對 ${r.correct}/${r.total}。` + hints.join("；") + "。" });
  };

  return (
    <SimShell
      title="💾 輸出格式與單位檢查"
      goal="四情境選對交付格式與單位診斷，全對通過。"
      passed={passed}
    >
      <ChoiceRow label="1) 平板支架送雷射切割" options={formatOptions} value={answers["laser-cut"] ?? ""} onChange={set("laser-cut")} />
      <ChoiceRow label="2) 軸承座送 CNC 銑削加工" options={formatOptions} value={answers["cnc-3d"] ?? ""} onChange={set("cnc-3d")} />
      <ChoiceRow label="3) 感測器座送 3D 列印" options={formatOptions} value={answers["print-3d"] ?? ""} onChange={set("print-3d")} />
      <ChoiceRow
        label={`4) 匯出 DXF 後量測：預期 ${expected} mm、量到 ${measured} mm，發生什麼事？`}
        value={answers["unit-error"] ?? ""}
        onChange={set("unit-error")}
        options={[
          { id: "inch-mm-mixup", label: "inch/mm 單位混淆（放大 25.4 倍）" },
          { id: "scale-half", label: "比例尺設成 1:2" },
          { id: "file-corrupt", label: "檔案損壞" },
          { id: kind === "ok" ? "ok" : "kerf", label: "切割縫寬（Kerf）補償" },
        ]}
      />
      <button type="button" className={simButtonClass} onClick={check}>
        檢查交付判斷
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        匯出後重新開啟量一個已知尺寸，是防 25.4 倍事故最便宜的保險。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- fusion-10 FRC 設計規範 ----------------

const BELT_PITCH = 5; // HTD 5M
const PULLEY_TEETH = 24;

export function FrcDesignSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [center, setCenter] = useState(150);
  const [beltTeeth, setBeltTeeth] = useState(70);
  const [holePos, setHolePos] = useState(30);
  const [thickness, setThickness] = useState(3.2);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<Msg>({
    kind: "info",
    text: `HTD 5M 皮帶、兩輪各 ${PULLEY_TEETH}T：中心距 140–160 mm、皮帶齒數與幾何需要差 <0.5 齒、孔位落在 ${HOLE_GRID_MM} mm 格線、齒輪箱側板選對板厚。`,
  });

  const needed = beltTeethNeeded(center, PULLEY_TEETH, PULLEY_TEETH, BELT_PITCH);
  const teethDiff = beltTeeth - needed;
  const beltOk = Math.abs(teethDiff) < 0.5;
  const gridOk = onHoleGrid(holePos);
  const pulleyD = pulleyPitchDiameterMm(PULLEY_TEETH, BELT_PITCH);
  // 顯示：中心距 150mm → 兩輪心距 300px（2px/mm）
  const s = 2;
  const cx1 = 280 - (center / 2) * s;
  const cx2 = 280 + (center / 2) * s;
  const pr = (pulleyD / 2) * s;
  const cy = 120;

  const check = () => {
    if (
      frcDesignPassed({
        centerDistanceMm: center,
        beltTeeth,
        holePositionMm: holePos,
        plateThicknessMm: thickness,
      })
    ) {
      setMessage({
        kind: "ok",
        text: `FRC 規範檢查通過：中心距 ${center} mm 配 ${beltTeeth} 齒皮帶（幾何需要 ${needed.toFixed(2)} 齒）、孔位 ${holePos.toFixed(1)} mm 在格線上、側板 6.35 mm。實務要再用中心距計算器回算精確值並預留張力調整。`,
      });
      pass({ sim: "frc-design-check", centerMm: center, beltTeeth, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "frc-design-check" });
    const problems: string[] = [];
    if (center < 140 || center > 160) problems.push(`中心距 ${center} mm 不在 140–160 目標範圍`);
    if (!beltOk)
      problems.push(
        `幾何需要 ${needed.toFixed(2)} 齒皮帶，你選 ${beltTeeth} 齒差 ${teethDiff.toFixed(2)} 齒（需 <0.5）：太長會鬆跳齒、太短裝不上`,
      );
    if (!gridOk)
      problems.push(`孔位 ${holePos.toFixed(1)} mm 不在 ${HOLE_GRID_MM} mm 格線上（格線點：25.4、38.1、50.8…）`);
    if (Math.abs(thickness - 6.35) > 0.1)
      problems.push(`高載荷齒輪箱側板用 ${thickness} mm 太薄（慣例約 6.35 mm，實際依庫存確認）`);
    setMessage({ kind: "warn", text: problems.join("；") + "。" });
  };

  return (
    <SimShell
      title="🏁 FRC 規範：皮帶中心距 / 孔位格線 / 板厚"
      goal={`HTD 5M、兩輪 ${PULLEY_TEETH}T：中心距 140–160 mm 且皮帶齒數吻合（差 <0.5 齒）、孔位在 ${HOLE_GRID_MM} mm 格線、側板板厚正確。`}
      passed={passed}
    >
      <div className={svgWrap} tabIndex={0} role="group" aria-label="皮帶傳動中心距示意圖（可左右捲動）">
        <svg viewBox="0 0 560 300" className={svgClass} role="img" aria-label="皮帶傳動中心距示意圖">
          <path
            d={`M ${cx1} ${cy - pr} L ${cx2} ${cy - pr} A ${pr} ${pr} 0 0 1 ${cx2} ${cy + pr} L ${cx1} ${cy + pr} A ${pr} ${pr} 0 0 1 ${cx1} ${cy - pr} Z`}
            fill="none"
            stroke={beltOk ? "#16a34a" : "#d97706"}
            strokeWidth={5}
          />
          {[cx1, cx2].map((cx, i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r={pr} fill="rgba(59,130,246,0.18)" stroke="#2563eb" strokeWidth={2} />
              <circle cx={cx} cy={cy} r={6} fill="#1d4ed8" />
              <text x={cx} y={cy + 4} textAnchor="middle" fontSize={10} fill="#fff">{PULLEY_TEETH}T</text>
            </g>
          ))}
          <line x1={cx1} y1={cy + pr + 24} x2={cx2} y2={cy + pr + 24} stroke="#334155" />
          <text x={280} y={cy + pr + 46} textAnchor="middle" fontSize={13} fontWeight={700} fill="#334155">
            中心距 {center} mm｜需要 {needed.toFixed(2)} 齒｜選 {beltTeeth} 齒（差 {teethDiff.toFixed(2)}）
          </text>
          {/* 孔位格線 */}
          <g>
            {Array.from({ length: 7 }, (_, i) => 80 + i * HOLE_GRID_MM * 4).map((x, i) => (
              <g key={i}>
                <line x1={x} y1={248} x2={x} y2={278} stroke="#94a3b8" strokeDasharray="3 3" />
                <text x={x} y={294} textAnchor="middle" fontSize={10} fill="#64748b">
                  {(i * HOLE_GRID_MM).toFixed(1)}
                </text>
              </g>
            ))}
            <circle cx={80 + holePos * 4} cy={263} r={8} fill={gridOk ? "#16a34a" : "#dc2626"} />
            <text x={80} y={240} fontSize={12} fill="#334155">孔位格線（mm，間距 {HOLE_GRID_MM}）</text>
          </g>
        </svg>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SliderRow label="中心距" value={center} min={120} max={180} step={0.5} unit="mm" onChange={setCenter} />
        <SliderRow label="皮帶齒數" value={beltTeeth} min={60} max={95} step={1} unit="齒" onChange={setBeltTeeth} />
        <SliderRow label="孔位位置" value={holePos} min={0} max={76.2} step={0.1} unit="mm" onChange={setHolePos} />
      </div>
      <ChoiceRow
        label="高載荷齒輪箱側板板厚"
        value={String(thickness)}
        onChange={(v) => setThickness(Number(v))}
        options={[
          { id: "1.6", label: "1.6 mm（1/16″）" },
          { id: "3.2", label: "3.2 mm（1/8″）" },
          { id: "6.35", label: "6.35 mm（1/4″）" },
        ]}
      />
      <button type="button" className={simButtonClass} onClick={check}>
        檢查 FRC 規範
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        皮帶長度用節圓幾何精確式（見 fusion-sim-logic2.ts 來源註記）；實務先選齒數再回算精確中心距，並預留張力調整。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}
