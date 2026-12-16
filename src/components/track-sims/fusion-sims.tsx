import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
// 繪圖（Fusion）概念模擬器（2026-12-14）：草圖約束/尺寸驅動、拉伸/旋轉
// Canvas 3D 預覽、組裝干涉概念。誠實標示：這是瀏覽器概念模擬，不是真 Fusion；
// DOF 模型為教學簡化（見 sim-logic.ts），實作仍要在 Fusion 裡完成並以
// STL 幾何驗證或幹部簽核驗收。
import { useEffect, useRef, useState } from "react";
import {
  depthSettingCorrect,
  extrudeVolumeMm3,
  interferenceCheck,
  revolveVolumeMm3,
  sketchDof,
  sketchTaskPassed,
  type SimProps,
  type SketchConstraints,
} from "./sim-logic";
import {
  SimShell,
  SimFeedback,
  useSimPass,
  simButtonClass,
  simSecondaryButtonClass,
  simRangeClass,
} from "./shared";

// ---------------- 草圖約束 ----------------

const SKETCH_TARGET = { width: 60, height: 40 };

const CONSTRAINT_DEFS: Array<{
  id: keyof SketchConstraints;
  label: string;
  description: string;
}> = [
  { id: "horizontal", label: "水平約束", description: "上下兩邊保持水平" },
  { id: "vertical", label: "垂直約束", description: "左右兩邊保持垂直" },
  { id: "symmetricAboutOrigin", label: "對稱於原點", description: "矩形中心固定在原點" },
  { id: "widthDimension", label: "寬度尺寸", description: "用尺寸驅動寬度" },
  { id: "heightDimension", label: "高度尺寸", description: "用尺寸驅動高度" },
  { id: "tangent", label: "相切約束", description: "讓邊與圓相切" },
];

export function SketchConstraintSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [constraints, setConstraints] = useState<SketchConstraints>({
    horizontal: false,
    vertical: false,
    symmetricAboutOrigin: false,
    widthDimension: false,
    heightDimension: false,
    tangent: false,
  });
  const [width, setWidth] = useState(45);
  const [height, setHeight] = useState(55);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<{ kind: "ok" | "warn" | "error" | "info"; text: string }>({
    kind: "info",
    text: "加上需要的約束，並把尺寸改成目標值，讓自由度 DOF 歸零（全約束）。",
  });

  const dof = sketchDof(constraints);
  const fullyConstrained = dof === 0;
  const scale = 3.4;
  const rectW = width * scale;
  const rectH = height * scale;
  const cx = 280;
  const cy = 150;

  const check = () => {
    if (sketchTaskPassed(constraints, width, height, SKETCH_TARGET.width, SKETCH_TARGET.height)) {
      setMessage({
        kind: "ok",
        text: `全約束完成：${SKETCH_TARGET.width}×${SKETCH_TARGET.height} mm，DOF = 0，線條變黑（Fusion 中綠色是 Fix 鎖定、不是全約束）。之後改尺寸，形狀會被尺寸驅動而不會亂跑。`,
      });
      pass({ sim: "sketch-constraint", widthMm: width, heightMm: height, attempts: attempts + 1 });
      return;
    }
    setAttempts((a) => a + 1);
    onAttempt?.({ sim: "sketch-constraint", dof });
    const problems: string[] = [];
    if (!fullyConstrained) problems.push(`還剩 DOF ${dof}（草圖還能被拖動變形）`);
    if (width !== SKETCH_TARGET.width) problems.push(`寬度目前 ${width} mm，目標 ${SKETCH_TARGET.width} mm`);
    if (height !== SKETCH_TARGET.height) problems.push(`高度目前 ${height} mm，目標 ${SKETCH_TARGET.height} mm`);
    if (constraints.tangent) problems.push("相切約束對直線矩形沒有效果，想想它適用在哪種幾何");
    setMessage({ kind: "warn", text: problems.join("；") + "。" });
  };

  return (
    <SimShell
      title="✏️ 草圖約束與尺寸驅動"
      goal={`把矩形草圖做成全約束（DOF = 0），尺寸 ${SKETCH_TARGET.width}×${SKETCH_TARGET.height} mm 且對稱於原點。`}
      passed={passed}
    >
      <div className="overflow-x-auto rounded-xl border bg-slate-50 p-2 dark:bg-slate-900" tabIndex={0} role="group" aria-label="矩形草圖約束示意圖（可左右捲動）">
        <svg viewBox="0 0 560 300" className="w-full min-w-[320px] select-none" role="img" aria-label="矩形草圖約束示意圖">
          {/* 座標軸與原點 */}
          <line x1={30} y1={cy} x2={530} y2={cy} stroke="#94a3b8" strokeDasharray="5 5" />
          <line x1={cx} y1={16} x2={cx} y2={284} stroke="#94a3b8" strokeDasharray="5 5" />
          <circle cx={cx} cy={cy} r={4} fill="#dc2626" />
          <text x={cx + 9} y={cy - 8} fontSize={11} fill="#dc2626">原點</text>
          {/* 矩形：未全約束藍色、全約束黑色（Fusion 慣例：全約束變黑，綠色是 Fix 鎖定） */}
          <rect
            x={cx - rectW / 2}
            y={cy - rectH / 2}
            width={rectW}
            height={rectH}
            fill={fullyConstrained ? "rgba(17,24,39,0.08)" : "rgba(37,99,235,0.10)"}
            stroke={fullyConstrained ? "#111827" : "#2563eb"}
            strokeWidth={2.5}
          />
          {constraints.symmetricAboutOrigin && (
            <g stroke="#374151" strokeWidth={1.6}>
              <line x1={cx - rectW / 2} y1={cy} x2={cx + rectW / 2} y2={cy} strokeDasharray="3 4" />
              <line x1={cx} y1={cy - rectH / 2} x2={cx} y2={cy + rectH / 2} strokeDasharray="3 4" />
            </g>
          )}
          {constraints.widthDimension && (
            <g fill="#334155" fontSize={13} fontWeight={700}>
              <line x1={cx - rectW / 2} y1={cy + rectH / 2 + 22} x2={cx + rectW / 2} y2={cy + rectH / 2 + 22} stroke="#334155" />
              <text x={cx} y={cy + rectH / 2 + 42} textAnchor="middle">{width} mm</text>
            </g>
          )}
          {constraints.heightDimension && (
            <g fill="#334155" fontSize={13} fontWeight={700}>
              <line x1={cx + rectW / 2 + 22} y1={cy - rectH / 2} x2={cx + rectW / 2 + 22} y2={cy + rectH / 2} stroke="#334155" />
              <text x={cx + rectW / 2 + 32} y={cy + 4}>{height} mm</text>
            </g>
          )}
          <text x={36} y={40} fontSize={15} fontWeight={800} fill={fullyConstrained ? "#111827" : "#b45309"}>
            DOF = {dof}{fullyConstrained ? "（全約束）" : ""}
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap gap-2">
        {CONSTRAINT_DEFS.map((def) => {
          const active = constraints[def.id];
          return (
            <button
              key={def.id}
              type="button"
              aria-pressed={active}
              title={def.description}
              onClick={() =>
                setConstraints((prev) => ({ ...prev, [def.id]: !prev[def.id] }))
              }
              className={`min-h-11 rounded-xl border px-3 py-2 text-sm ${
                active
                  ? "border-slate-900 bg-slate-100 font-bold text-slate-900 dark:border-slate-100 dark:bg-slate-800 dark:text-slate-100"
                  : ""
              }`}
            >
              {active ? "✓ " : ""}{def.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          寬度尺寸：{width} mm（目標 {SKETCH_TARGET.width}）
          <input
            type="range" min={20} max={90} step={5} value={width} aria-valuetext={`${width} mm`}
            onChange={(e) => setWidth(Number(e.target.value))}
            className={simRangeClass} aria-label="寬度尺寸"
          />
        </label>
        <label className="block text-sm font-medium">
          高度尺寸：{height} mm（目標 {SKETCH_TARGET.height}）
          <input
            type="range" min={20} max={90} step={5} value={height} aria-valuetext={`${height} mm`}
            onChange={(e) => setHeight(Number(e.target.value))}
            className={simRangeClass} aria-label="高度尺寸"
          />
        </label>
      </div>

      <button type="button" className={simButtonClass} onClick={check}>
        檢查是否全約束
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        概念簡化：DOF 扣減方式為教學模型，Fusion 實際求解以軟體顯示為準；重點是「約束＋尺寸讓草圖不再亂跑」。
        嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- 拉伸 / 旋轉預覽 ----------------

type ExtrudeMode = "extrude" | "revolve";
const EXTRUDE_TARGET_DEPTH = 25;
const PROFILE = { widthMm: 40, heightMm: 30, holeDiameterMm: 10 };
const PROFILE_AREA =
  PROFILE.widthMm * PROFILE.heightMm - Math.PI * (PROFILE.holeDiameterMm / 2) ** 2;

export function ExtrudePreviewSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [stage, setStage] = useState<1 | 2>(1);
  const [mode, setMode] = useState<ExtrudeMode>("extrude");
  const [depth, setDepth] = useState(12);
  const [angle, setAngle] = useState(180);
  const [viewAngle, setViewAngle] = useState(35);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<{ kind: "ok" | "warn" | "error" | "info"; text: string }>({
    kind: "info",
    text: "第一關：支架底板截面 40×30 mm（含 Ø10 孔），選對特徵並把深度設為 25 mm。",
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, W, H);

    if (mode === "extrude") {
      // 等角投影風格：正面矩形 + 依深度/視角偏移的背面 + 連接邊，含通孔。
      const rad = (viewAngle * Math.PI) / 180;
      const dx = depth * 3.2 * Math.cos(rad);
      const dy = -depth * 1.7 * Math.sin(rad) - depth * 0.6;
      const x0 = 150;
      const y0 = 120;
      const w = PROFILE.widthMm * 5;
      const h = PROFILE.heightMm * 5;
      const holeR = (PROFILE.holeDiameterMm / 2) * 5;

      ctx.strokeStyle = "#1d4ed8";
      ctx.lineWidth = 2;
      // 側面
      ctx.fillStyle = "rgba(59,130,246,0.25)";
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + dx, y0 + dy);
      ctx.lineTo(x0 + w + dx, y0 + dy);
      ctx.lineTo(x0 + w, y0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(59,130,246,0.18)";
      ctx.beginPath();
      ctx.moveTo(x0 + w, y0);
      ctx.lineTo(x0 + w + dx, y0 + dy);
      ctx.lineTo(x0 + w + dx, y0 + h + dy);
      ctx.lineTo(x0 + w, y0 + h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 背面
      ctx.fillStyle = "rgba(147,197,253,0.5)";
      ctx.fillRect(x0 + dx, y0 + dy, w, h);
      ctx.strokeRect(x0 + dx, y0 + dy, w, h);
      // 正面（含孔）
      ctx.fillStyle = "rgba(219,234,254,0.9)";
      ctx.fillRect(x0, y0, w, h);
      ctx.strokeRect(x0, y0, w, h);
      const holeCx = x0 + w / 2;
      const holeCy = y0 + h / 2;
      ctx.beginPath();
      ctx.ellipse(holeCx + dx, holeCy + dy, holeR, holeR, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(holeCx - holeR, holeCy);
      ctx.lineTo(holeCx - holeR + dx, holeCy + dy);
      ctx.moveTo(holeCx + holeR, holeCy);
      ctx.lineTo(holeCx + holeR + dx, holeCy + dy);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(holeCx, holeCy, holeR, holeR, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1e3a8a";
      ctx.font = "700 16px sans-serif";
      ctx.fillText(`拉伸深度 ${depth.toFixed(1)} mm`, 24, 34);
      ctx.font = "14px sans-serif";
      ctx.fillText(
        `體積 ≈ 截面積 ${PROFILE_AREA.toFixed(0)} mm² × 深度 = ${extrudeVolumeMm3(PROFILE_AREA, depth).toFixed(0)} mm³`,
        24,
        H - 20,
      );
    } else {
      // 旋轉：軸水平，截面矩形繞軸掃掠 angle 度；以橢圓弧表示掃掠範圍。
      const axisY = 190;
      const x0 = 140;
      const lengthPx = 260;
      const radiusPx = 78;
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(60, axisY);
      ctx.lineTo(500, axisY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#dc2626";
      ctx.font = "14px sans-serif";
      ctx.fillText("旋轉軸", 64, axisY - 10);

      const sweep = (angle / 360) * Math.PI * 2;
      ctx.fillStyle = "rgba(167,139,250,0.35)";
      ctx.strokeStyle = "#7c3aed";
      ctx.lineWidth = 2;
      // 外圓柱面（以上下邊界 + 右端橢圓弧近似）
      ctx.beginPath();
      ctx.moveTo(x0, axisY - radiusPx);
      ctx.lineTo(x0 + lengthPx, axisY - radiusPx);
      ctx.ellipse(x0 + lengthPx, axisY, 26, radiusPx, 0, -Math.PI / 2, -Math.PI / 2 + sweep);
      ctx.lineTo(x0, axisY + (angle >= 360 ? radiusPx : -radiusPx * Math.cos(sweep)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 截面矩形（起始位置）
      ctx.fillStyle = "rgba(221,214,254,0.9)";
      ctx.fillRect(x0, axisY - radiusPx, lengthPx, radiusPx);
      ctx.strokeRect(x0, axisY - radiusPx, lengthPx, radiusPx);
      ctx.fillStyle = "#4c1d95";
      ctx.font = "700 16px sans-serif";
      ctx.fillText(`旋轉角度 ${angle}°`, 24, 34);
      ctx.font = "14px sans-serif";
      const profileArea = 30 * 10;
      ctx.fillText(
        `體積估算（Pappus）：截面積 ${profileArea} mm² × 形心路徑 ≈ ${revolveVolumeMm3(profileArea, 15, angle).toFixed(0)} mm³`,
        24,
        H - 20,
      );
    }
  }, [mode, depth, angle, viewAngle]);

  const check = () => {
    if (stage === 1) {
      if (mode === "extrude" && depthSettingCorrect(depth, EXTRUDE_TARGET_DEPTH)) {
        setStage(2);
        setMode("extrude");
        setMessage({
          kind: "ok",
          text: "第一關完成！第二關：車床軸類零件要用「旋轉」特徵，把截面繞軸旋轉完整 360°。",
        });
      } else {
        setAttempts((a) => a + 1);
        onAttempt?.({ sim: "extrude-preview", stage: 1 });
        setMessage({
          kind: "warn",
          text:
            mode !== "extrude"
              ? "底板是等截面平板，應該用「拉伸」而不是旋轉。"
              : `深度目前 ${depth.toFixed(1)} mm，目標 ${EXTRUDE_TARGET_DEPTH} mm（±0.5 內）。`,
        });
      }
      return;
    }
    if (mode === "revolve" && angle === 360) {
      setMessage({ kind: "ok", text: "兩關都完成：拉伸做平板、旋轉做軸類零件，特徵選擇正確。" });
      pass({ sim: "extrude-preview", depthMm: depth, angleDeg: angle, attempts: attempts + 1 });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "extrude-preview", stage: 2 });
      setMessage({
        kind: "warn",
        text:
          mode !== "revolve"
            ? "軸類零件是截面繞軸轉出來的，選「旋轉」特徵。"
            : `旋轉角度目前 ${angle}°，完整軸類零件要 360°。`,
      });
    }
  };

  return (
    <SimShell
      title="🧊 拉伸 / 旋轉 3D 預覽"
      goal="兩關：底板用拉伸設深度 25 mm；軸類零件用旋轉轉滿 360°。拖視角滑桿可換角度看。"
      passed={passed}
    >
      <canvas
        ref={canvasRef}
        width={560}
        height={360}
        className="w-full rounded-xl border"
        role="img"
        aria-label={mode === "extrude" ? "拉伸特徵 3D 預覽" : "旋轉特徵 3D 預覽"}
      />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="特徵選擇" onKeyDown={radioGroupKeyDown}>
        {(
          [
            { id: "extrude", label: "拉伸 Extrude" },
            { id: "revolve", label: "旋轉 Revolve" },
          ] as Array<{ id: ExtrudeMode; label: string }>
        ).map((option, optionIdx) => (
          <button
            key={option.id}
            type="button"
            role="radio" aria-checked={mode === option.id} tabIndex={radioTabIndex(optionIdx, mode === "extrude" ? 0 : 1)}
            onClick={() => setMode(option.id)}
            className={`min-h-11 rounded-xl border px-4 py-2 text-sm ${
              mode === option.id ? "border-blue-600 bg-blue-50 font-bold dark:bg-blue-950" : ""
            }`}
          >
            {option.label}
          </button>
        ))}
        <span className="flex items-center text-sm text-muted-foreground">第 {stage} / 2 關</span>
      </div>

      {mode === "extrude" ? (
        <label className="block text-sm font-medium">
          拉伸深度：{depth.toFixed(1)} mm
          <input
            type="range" min={5} max={50} step={0.5} value={depth} aria-valuetext={`${depth.toFixed(1)} mm`}
            onChange={(e) => setDepth(Number(e.target.value))}
            className={simRangeClass} aria-label="拉伸深度"
          />
        </label>
      ) : (
        <label className="block text-sm font-medium">
          旋轉角度：{angle}°
          <input
            type="range" min={90} max={360} step={15} value={angle} aria-valuetext={`${angle} 度`}
            onChange={(e) => setAngle(Number(e.target.value))}
            className={simRangeClass} aria-label="旋轉角度"
          />
        </label>
      )}
      <label className="block text-sm font-medium">
        預覽視角：{viewAngle}°
        <input
          type="range" min={0} max={80} step={5} value={viewAngle} aria-valuetext={`${viewAngle} 度`}
          onChange={(e) => setViewAngle(Number(e.target.value))}
          className={simRangeClass} aria-label="預覽視角"
        />
      </label>

      <button type="button" className={simButtonClass} onClick={check}>
        確認第 {stage} 關
      </button>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        Canvas 概念預覽（非 Fusion 渲染）；體積為公式估算。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}

// ---------------- 組裝干涉 ----------------

const BORE_DIAMETER = 21.0;
const SHAFT_DIAMETER = 20.0;
const CENTER_TOL = 0.3;

export function AssemblyInterferenceSim({ onPass, onAttempt }: SimProps) {
  const { passed, pass } = useSimPass(onPass);
  const [offsetX, setOffsetX] = useState(0.8);
  const [offsetY, setOffsetY] = useState(-0.6);
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState<{ kind: "ok" | "warn" | "error" | "info"; text: string }>({
    kind: "info",
    text: "軸心偏掉了，軸與孔壁正在干涉（紅色）。調整 X/Y 偏移讓軸對中且無干涉。",
  });

  const result = interferenceCheck(offsetX, offsetY, BORE_DIAMETER, SHAFT_DIAMETER, CENTER_TOL);
  // 顯示放大：1 mm 偏移畫 36px（實際比例看不出來，UI 有標示）。
  const shaftCx = 280 + offsetX * 36;
  const shaftCy = 170 + offsetY * 36;

  const check = () => {
    if (result.passed) {
      setMessage({
        kind: "ok",
        text: `組裝成功：偏移 ${result.offsetMm.toFixed(2)} mm，無干涉且對中（≤ ${CENTER_TOL} mm）。在 Fusion 用 Inspect → Interference 檢查就是這個概念。`,
      });
      pass({
        sim: "assembly-interference",
        offsetMm: Math.round(result.offsetMm * 100) / 100,
        attempts: attempts + 1,
      });
    } else {
      setAttempts((a) => a + 1);
      onAttempt?.({ sim: "assembly-interference", interfering: result.interfering });
      setMessage({
        kind: "warn",
        text: result.interfering
          ? `仍在干涉：偏移 ${result.offsetMm.toFixed(2)} mm 超過徑向間隙 ${result.clearanceMm.toFixed(2)} mm，零件裝不進去（實體上會卡住/刮傷）。`
          : `無干涉了，但偏移 ${result.offsetMm.toFixed(2)} mm 還沒對中（需 ≤ ${CENTER_TOL} mm），軸會偏心運轉。`,
      });
    }
  };

  const reset = () => {
    setOffsetX(0.8);
    setOffsetY(-0.6);
    setMessage({ kind: "info", text: "已重置偏移，重新對中。" });
  };

  return (
    <SimShell
      title="⚙️ 組裝干涉檢查"
      goal={`把 Ø${SHAFT_DIAMETER} 軸裝進 Ø${BORE_DIAMETER} 孔：無干涉（偏移 ≤ 徑向間隙 ${result.clearanceMm.toFixed(2)} mm）且對中誤差 ≤ ${CENTER_TOL} mm。`}
      passed={passed}
    >
      <div className="overflow-x-auto rounded-xl border bg-slate-50 p-2 dark:bg-slate-900" tabIndex={0} role="group" aria-label="軸與孔組裝干涉示意圖（可左右捲動）">
        <svg viewBox="0 0 560 340" className="w-full min-w-[320px] select-none" role="img" aria-label="軸與孔組裝干涉示意圖">
          {/* 軸承座外形 */}
          <circle cx={280} cy={170} r={132} fill="#e2e8f0" stroke="#64748b" strokeWidth={2} />
          {/* 孔 */}
          <circle cx={280} cy={170} r={88} fill="#ffffff" stroke="#334155" strokeWidth={2} />
          {/* 軸 */}
          <circle
            cx={shaftCx}
            cy={shaftCy}
            r={80}
            fill={result.interfering ? "rgba(220,38,38,0.35)" : "rgba(59,130,246,0.35)"}
            stroke={result.interfering ? "#dc2626" : "#2563eb"}
            strokeWidth={2.5}
          />
          {/* 中心線 */}
          <g stroke="#dc2626" strokeWidth={1.4}>
            <line x1={262} y1={170} x2={298} y2={170} />
            <line x1={280} y1={152} x2={280} y2={188} />
          </g>
          <g stroke="#1d4ed8" strokeWidth={1.4}>
            <line x1={shaftCx - 14} y1={shaftCy} x2={shaftCx + 14} y2={shaftCy} />
            <line x1={shaftCx} y1={shaftCy - 14} x2={shaftCx} y2={shaftCy + 14} />
          </g>
          <text x={280} y={30} textAnchor="middle" fontSize={13} fill="#334155">
            軸承座 Ø{BORE_DIAMETER} 孔
          </text>
          <text x={shaftCx} y={shaftCy + 44} textAnchor="middle" fontSize={13} fontWeight={700} fill="#1e3a8a">
            Ø{SHAFT_DIAMETER} 軸
          </text>
          <text
            x={280}
            y={326}
            textAnchor="middle"
            fontSize={14}
            fontWeight={800}
            fill={result.interfering ? "#dc2626" : "#16a34a"}
          >
            {result.interfering
              ? `⚠ 干涉中：偏移 ${result.offsetMm.toFixed(2)} mm > 間隙 ${result.clearanceMm.toFixed(2)} mm`
              : `無干涉：偏移 ${result.offsetMm.toFixed(2)} mm`}
          </text>
        </svg>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          X 偏移：{offsetX.toFixed(2)} mm
          <input
            type="range" min={-1} max={1} step={0.05} value={offsetX} aria-valuetext={`${offsetX.toFixed(2)} mm`}
            onChange={(e) => setOffsetX(Number(e.target.value))}
            className={simRangeClass} aria-label="X 偏移"
          />
        </label>
        <label className="block text-sm font-medium">
          Y 偏移：{offsetY.toFixed(2)} mm
          <input
            type="range" min={-1} max={1} step={0.05} value={offsetY} aria-valuetext={`${offsetY.toFixed(2)} mm`}
            onChange={(e) => setOffsetY(Number(e.target.value))}
            className={simRangeClass} aria-label="Y 偏移"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={simButtonClass} onClick={check}>
          確認組裝
        </button>
        <button type="button" className={simSecondaryButtonClass} onClick={reset}>
          重置偏移
        </button>
      </div>
      <SimFeedback kind={message.kind} text={message.text} />
      <p className="text-xs text-muted-foreground">
        偏移量在圖上放大顯示以便觀察；徑向間隙 =（孔徑 − 軸徑）÷ 2。嘗試次數：{attempts}
      </p>
    </SimShell>
  );
}
