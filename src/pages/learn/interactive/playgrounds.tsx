// 階段 2 互動試玩元件（2026-12-19）：搖桿死區/曲線、編碼器換算、
// 角度正規化、PID 滑桿。純前端即時計算，手機滑桿可操作；
// 物理模型為教學簡化（與模擬驗收同方向、同量級，門檻以驗收為準）。
import { useMemo, useState } from "react";

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between font-medium">
        <span>{label}</span>
        <span className="font-mono">{format(value)}</span>
      </span>
      <input
        type="range"
        className="mt-1 w-full accent-emerald-600"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
      />
    </label>
  );
}

const applyDeadband = (v: number, d: number) =>
  Math.abs(v) <= d ? 0 : Math.sign(v) * ((Math.abs(v) - d) / (1 - d));

/** 搖桿管線試玩：原始輸入 → 死區（重縮放）→ 可選平方曲線。 */
export function DeadbandCurvePlayground() {
  const [input, setInput] = useState(0.04);
  const [deadband, setDeadband] = useState(0.05);
  const [square, setSquare] = useState(true);
  const afterDead = applyDeadband(input, deadband);
  const output = square ? afterDead * Math.abs(afterDead) : afterDead;
  const pts = useMemo(() => {
    const arr: string[] = [];
    for (let x = -1; x <= 1.0001; x += 0.05) {
      const d = applyDeadband(x, deadband);
      const y = square ? d * Math.abs(d) : d;
      arr.push(`${((x + 1) / 2) * 200},${100 - ((y + 1) / 2) * 100}`);
    }
    return arr.join(" ");
  }, [deadband, square]);
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">🕹️ 試玩：死區與平方曲線</p>
      <p className="text-sm leading-relaxed">
        先把「搖桿原始值」停在 0.04（放開後的小抖動）：沒有死區時機器人會蠕動。
        再慢慢推大，觀察死區外輸出如何從 0 平順長大（applyDeadband 會重縮放），
        以及平方曲線如何讓小推力更細膩、推到底仍是 1。
      </p>
      <Slider label="搖桿原始值" value={input} min={-1} max={1} step={0.01}
        format={(v) => v.toFixed(2)} onChange={setInput} />
      <Slider label="死區門檻" value={deadband} min={0} max={0.3} step={0.01}
        format={(v) => v.toFixed(2)} onChange={setDeadband} />
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={square}
          onChange={(e) => setSquare(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
        平方曲線（輸出 = 輸入 × |輸入|）
      </label>
      <svg viewBox="0 0 200 100" className="w-full rounded-xl bg-muted" role="img"
        aria-label="輸入對輸出曲線圖">
        <line x1="100" y1="0" x2="100" y2="100" stroke="currentColor" opacity="0.25" />
        <line x1="0" y1="50" x2="200" y2="50" stroke="currentColor" opacity="0.25" />
        <polyline points={pts} fill="none" stroke="#059669" strokeWidth="2.5" />
        <circle cx={((input + 1) / 2) * 200} cy={100 - ((output + 1) / 2) * 100} r="4" fill="#f97316" />
      </svg>
      <p className="text-sm" role="status">
        原始 {input.toFixed(2)} → 死區後 {afterDead.toFixed(3)} → 最終輸出{" "}
        <strong className="font-mono">{output.toFixed(3)}</strong>
        {output === 0 && input !== 0 ? "（抖動被死區吃掉，機器人不蠕動）" : ""}
      </p>
    </div>
  );
}

/** 編碼器換算試玩：ticks → 馬達圈 → 輪子圈 → 公尺（可關齒輪比看災難）。 */
export function EncoderPlayground() {
  const [ticks, setTicks] = useState(90363);
  const [useGear, setUseGear] = useState(true);
  const motorRev = ticks / 2048;
  const wheelRev = useGear ? motorRev / 8.45 : motorRev;
  const meters = wheelRev * Math.PI * 0.1524;
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">📏 試玩：ticks 一步步換成公尺</p>
      <Slider label="encoder.get() 累計 ticks" value={ticks} min={0} max={200000} step={100}
        format={(v) => Math.round(v).toLocaleString()} onChange={setTicks} />
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={useGear}
          onChange={(e) => setUseGear(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
        除以齒輪比 8.45（取消勾選看忘記除的災難）
      </label>
      <ol className="list-decimal space-y-1 pl-5 text-sm leading-relaxed" role="status">
        <li>馬達圈數 = {Math.round(ticks).toLocaleString()} ÷ 2048 = <strong>{motorRev.toFixed(2)} 圈</strong></li>
        <li>輪子圈數 = {motorRev.toFixed(2)} {useGear ? "÷ 8.45" : "（沒除！）"} = <strong>{wheelRev.toFixed(2)} 圈</strong></li>
        <li>距離 = {wheelRev.toFixed(2)} × π × 0.1524 = <strong>{meters.toFixed(3)} 公尺</strong>
          {!useGear && "——放大 8.45 倍，程式會以為早就到了、提早停車"}</li>
      </ol>
      <p className="text-sm text-muted-foreground">
        綜合挑戰目標 2.5 公尺 ≈ 90,363 ticks。數字很大很正常，ticks 是細粒度單位。
      </p>
    </div>
  );
}

export const normalizeDeg = (deg: number) => {
  let e = deg;
  while (e > 180) e -= 360;
  while (e < -180) e += 360;
  return e;
};

/** 角度正規化試玩：目前/目標角度 → 原始誤差 vs 正規化誤差與轉向。 */
export function AngleNormalizePlayground() {
  const [current, setCurrent] = useState(170);
  const [target, setTarget] = useState(-170);
  const raw = target - current;
  const norm = normalizeDeg(raw);
  const dir = norm > 0 ? "逆時針（向左）" : norm < 0 ? "順時針（向右）" : "不用轉";
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">🧭 試玩：誤差正規化（走最短路）</p>
      <p className="text-sm leading-relaxed">
        預設就是綜合挑戰情境：目前 170°、目標 -170°。直接相減得到 -340°，
        但跨過 ±180° 邊界其實只要逆時針轉 20°。拖動滑桿換其他組合驗證。
      </p>
      <Slider label="目前角度 gyro.getAngle()" value={current} min={-180} max={180} step={5}
        format={(v) => `${v}°`} onChange={setCurrent} />
      <Slider label="目標角度 TargetAngle" value={target} min={-180} max={180} step={5}
        format={(v) => `${v}°`} onChange={setTarget} />
      <p className="text-sm leading-relaxed" role="status">
        原始誤差 = {target} − {current} = <strong>{raw}°</strong>
        {raw !== norm && <> → 正規化（{raw < -180 ? "加 360" : "減 360"}）= <strong>{norm}°</strong></>}
        {raw === norm && <>（已在 -180~180 內，不用折）</>}
        <br />該做的事：<strong>{dir}轉 {Math.abs(norm)}°</strong>
        {Math.abs(raw) > 180 && "，而不是繞遠路轉 " + Math.abs(raw) + "°（驗收總轉角超過 60° 直接失敗）"}
      </p>
    </div>
  );
}

interface PidResult {
  points: string;
  finalPos: number;
  overshoot: number;
  settleErr: number;
  passed: boolean;
}

/** PID 滑桿試玩：斜坡地面（power=0 往後滑）開 4m，與 sensors-2 同情境量級。 */
export function PidPlayground({ showID = true }: { showID?: boolean }) {
  const [kP, setKP] = useState(0.3);
  const [kI, setKI] = useState(0);
  const [kD, setKD] = useState(0);
  const result: PidResult = useMemo(() => {
    const dt = 0.02, target = 4;
    let pos = 0, vel = 0, integral = 0, maxPos = 0;
    const pts: string[] = [];
    for (let t = 0; t <= 12; t += dt) {
      const error = target - pos;
      integral = Math.max(-1, Math.min(1, integral + error * dt));
      const power = Math.max(-1, Math.min(1, kP * error + kI * integral - kD * vel));
      // 斜坡：power=0 時穩態速度約 -0.25 m/s（往後滑），與驗收情境同量級
      vel += (power * 3 - 0.25 - vel) * (1 - Math.exp(-dt / 0.3));
      pos += vel * dt;
      maxPos = Math.max(maxPos, pos);
      if (Math.round(t / dt) % 10 === 0)
        pts.push(`${(t / 12) * 300},${110 - (Math.max(-0.5, Math.min(5, pos)) / 5) * 110}`);
    }
    const overshoot = Math.max(0, maxPos - target);
    const settleErr = Math.abs(target - pos);
    return {
      points: pts.join(" "), finalPos: pos, overshoot, settleErr,
      passed: settleErr <= 0.03 && overshoot < 0.3,
    };
  }, [kP, kI, kD]);
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">🎚️ 試玩：PID 滑桿（斜坡上開 4 公尺停定點）</p>
      <p className="text-sm leading-relaxed">
        地面是斜坡：不出力會往後滑。驗收標準：停在 4 ± 0.03 公尺、過衝 &lt; 0.3 公尺。
        先只調 kP 看看能不能過，再依調參順序加 {showID ? "kD、kI" : "下一課的 I/D"}。
      </p>
      <Slider label="kP（比例）" value={kP} min={0} max={1.5} step={0.05}
        format={(v) => v.toFixed(2)} onChange={setKP} />
      {showID && (
        <>
          <Slider label="kD（微分煞車）" value={kD} min={0} max={0.4} step={0.02}
            format={(v) => v.toFixed(2)} onChange={setKD} />
          <Slider label="kI（積分收尾）" value={kI} min={0} max={0.5} step={0.05}
            format={(v) => v.toFixed(2)} onChange={setKI} />
        </>
      )}
      <svg viewBox="0 0 300 110" className="w-full rounded-xl bg-muted" role="img"
        aria-label="位置對時間曲線圖">
        <line x1="0" y1={110 - (4 / 5) * 110} x2="300" y2={110 - (4 / 5) * 110}
          stroke="#f97316" strokeWidth="2" strokeDasharray="5 4" />
        <polyline points={result.points} fill="none" stroke="#059669" strokeWidth="2.5" />
      </svg>
      <p className="text-sm leading-relaxed" role="status">
        橘虛線是目標 4 公尺。最後停在 <strong>{result.finalPos.toFixed(3)} 公尺</strong>
        （誤差 {result.settleErr.toFixed(3)}）、過衝 {result.overshoot.toFixed(3)} 公尺 →{" "}
        {result.passed
          ? <strong className="text-emerald-600">達到驗收標準 ✓</strong>
          : <strong className="text-amber-600">還沒達到驗收標準</strong>}
        {kI === 0 && result.settleErr > 0.03 && result.overshoot < 0.3 &&
          "。停不到位是斜坡造成的穩態誤差——純 P 的天生毛病，I 項就是來收這個尾的。"}
        {result.overshoot >= 0.3 && "。衝過頭了：kP 太大或缺 D 項煞車。"}
      </p>
    </div>
  );
}
