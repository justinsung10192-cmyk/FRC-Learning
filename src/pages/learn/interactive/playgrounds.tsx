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

/** 邊緣偵測試玩：點按切換感測器訊號，看波形、上升邊緣計數 vs 每圈都加的錯誤計數。 */
export function EdgeDetectPlayground() {
  const [signal, setSignal] = useState<boolean[]>([]);
  const [now, setNow] = useState(false);
  const edges = signal.filter((v, i) => v && !(signal[i - 1] ?? false)).length;
  const naive = signal.filter(Boolean).length;
  const tick = (value: boolean) => {
    setNow(value);
    setSignal((prev) => [...prev.slice(-39), value]);
  };
  const pts = signal
    .map((v, i) => `${(i / 39) * 300},${v ? 15 : 65}`)
    .join(" ");
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">📈 試玩：邊緣偵測波形（自己製造球通過）</p>
      <p className="text-sm leading-relaxed">
        按「球擋住感測器」製造一顆球通過：按住概念上是連續很多圈 true，
        放開變 false。試著製造 3 顆球（擋→放→擋→放→擋→放），
        觀察正確計數（上升邊緣）與錯誤計數（每圈 true 都加）差多少。
        每按一次按鈕代表 periodic() 跑了好幾圈（簡化顯示）。
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { tick(true); tick(true); tick(true); }}
          className="min-h-11 rounded-xl bg-emerald-600 px-4 py-2 font-medium text-white">
          球擋住感測器（true）
        </button>
        <button type="button" onClick={() => { tick(false); tick(false); }}
          className="min-h-11 rounded-xl border px-4 py-2 font-medium">
          球通過了（false）
        </button>
        <button type="button" onClick={() => { setSignal([]); setNow(false); }}
          className="min-h-11 rounded-xl border px-4 py-2 font-medium">
          重置
        </button>
      </div>
      <svg viewBox="0 0 300 80" className="w-full rounded-xl bg-muted" role="img"
        aria-label="感測器訊號波形圖">
        <line x1="0" y1="15" x2="300" y2="15" stroke="currentColor" opacity="0.25" />
        <line x1="0" y1="65" x2="300" y2="65" stroke="currentColor" opacity="0.25" />
        {signal.length > 1 && (
          <polyline points={pts} fill="none" stroke="#059669" strokeWidth="2.5" />
        )}
      </svg>
      <p className="text-sm leading-relaxed" role="status">
        目前訊號 <strong className="font-mono">{now ? "true" : "false"}</strong>。
        上升邊緣計數（正確）= <strong>{edges} 顆</strong>；
        每圈 true 都加（錯誤）= <strong>{naive} 顆</strong>
        {naive > edges && "——同一顆球被重複數了，這就是數狀態不數邊緣的下場。"}
      </p>
    </div>
  );
}

type IntakeState = "IDLE" | "INTAKING" | "INDEXING" | "FULL";

const STATE_INFO: Record<IntakeState, { label: string; motors: string }> = {
  IDLE: { label: "待命 IDLE", motors: "Intake 停、Indexer 停" },
  INTAKING: { label: "取球 INTAKING", motors: "Intake 開、Indexer 停" },
  INDEXING: { label: "推進 INDEXING", motors: "Intake 停、Indexer 開把球送進倉庫" },
  FULL: { label: "滿球 FULL", motors: "兩者都停，等射球" },
};

/** 狀態機轉移圖試玩：點事件按鈕走轉移，非法事件被擋下並說明。 */
export function StateMachinePlayground() {
  const [state, setState] = useState<IntakeState>("IDLE");
  const [balls, setBalls] = useState(0);
  const [msg, setMsg] = useState("從待命開始：按「開始取球」走一遍進球流程。");
  const fire = (event: string) => {
    if (event === "start" && state === "IDLE") {
      setState("INTAKING"); setMsg("轉移成立：IDLE → INTAKING，Intake 開始轉。");
    } else if (event === "ballAtIntake" && state === "INTAKING") {
      setState("INDEXING"); setMsg("感測器看到球到定位：INTAKING → INDEXING，Indexer 及時把球接走（不接走就卡球）。");
    } else if (event === "ballStored" && state === "INDEXING") {
      const next = balls + 1;
      setBalls(next);
      if (next >= 5) { setState("FULL"); setMsg("第 5 顆進倉庫：INDEXING → FULL，兩者都停，滿球保護。"); }
      else { setState("INTAKING"); setMsg(`球通過感測器、計數變 ${next}：INDEXING → INTAKING，吸下一顆。`); }
    } else if (event === "shoot" && state === "FULL") {
      setBalls((b) => Math.max(0, b - 1));
      setState("INTAKING"); setMsg("射掉一顆、球數小於 5：FULL → INTAKING，恢復吸球。");
    } else {
      setMsg(`事件「${event}」在 ${STATE_INFO[state].label} 狀態不成立——狀態機直接擋下，不可能的組合不會發生。`);
    }
  };
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">🔀 試玩：進球協調狀態機轉移圖</p>
      <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
        {(Object.keys(STATE_INFO) as IntakeState[]).map((s) => (
          <span key={s}
            className={`rounded-full px-3 py-1 font-medium ${s === state ? "bg-emerald-600 text-white" : "bg-muted"}`}>
            {STATE_INFO[s].label}
          </span>
        ))}
        <span className="font-mono">已存 {balls} / 5 顆</span>
      </div>
      <p className="text-sm">目前馬達行為：<strong>{STATE_INFO[state].motors}</strong></p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => fire("start")}
          className="min-h-11 rounded-xl border px-3 py-2 text-sm font-medium">開始取球</button>
        <button type="button" onClick={() => fire("ballAtIntake")}
          className="min-h-11 rounded-xl border px-3 py-2 text-sm font-medium">球到 Intake 定位</button>
        <button type="button" onClick={() => fire("ballStored")}
          className="min-h-11 rounded-xl border px-3 py-2 text-sm font-medium">球通過感測器進倉庫</button>
        <button type="button" onClick={() => fire("shoot")}
          className="min-h-11 rounded-xl border px-3 py-2 text-sm font-medium">射掉一顆</button>
        <button type="button" onClick={() => { setState("IDLE"); setBalls(0); setMsg("已重置回待命。"); }}
          className="min-h-11 rounded-xl border px-3 py-2 text-sm font-medium">重置</button>
      </div>
      <p className="text-sm leading-relaxed" role="status">{msg}</p>
      <p className="text-sm text-muted-foreground">
        試試在滿球時按「開始取球」：狀態機不接受這個轉移——這正是它防錯的方式。
      </p>
    </div>
  );
}

/** 飛輪試玩（階段 4）：電壓滑桿看穩態轉速與就緒窗口，feed 掉速 450 RPM。
 * 物理與模擬驗收同模型：穩態約 voltage × 473 − 90，目標 3500 ±50。 */
export function FlywheelPlayground() {
  const [voltage, setVoltage] = useState(7.4);
  const [drop, setDrop] = useState(0);
  const steady = Math.max(0, voltage * 473 - 90);
  const rpm = Math.max(0, steady - drop);
  const err = 3500 - rpm;
  const ready = Math.abs(err) <= 50;
  const hit = Math.abs(err) <= 100;
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">🌀 試玩：飛輪電壓與就緒窗口（目標 3500 ±50 RPM）</p>
      <p className="text-sm leading-relaxed">
        拖電壓滑桿：穩態轉速約電壓 × 473 − 90（負載損失）。
        先試純前饋 7.4 V（3500 ÷ 473）停在哪裡，再微調電壓把轉速推進
        3450–3550 就緒窗口。按「feed 送一球」看轉速掉 450 RPM 後還能不能射。
      </p>
      <Slider label="飛輪電壓" value={voltage} min={0} max={12} step={0.05}
        format={(v) => `${v.toFixed(2)} V`} onChange={(v) => { setVoltage(v); setDrop(0); }} />
      <div className="h-4 overflow-hidden rounded-full bg-muted" role="img"
        aria-label={`目前轉速 ${Math.round(rpm)} RPM`}>
        <div className={`h-full transition-all ${ready ? "bg-emerald-500" : "bg-amber-500"}`}
          style={{ width: `${Math.min(100, (rpm / 4500) * 100)}%` }} />
      </div>
      <p className="text-sm leading-relaxed" role="status">
        目前轉速 <strong className="font-mono">{Math.round(rpm)} RPM</strong>，
        誤差 <strong className="font-mono">{Math.round(err)} RPM</strong>。
        {ready
          ? "在 ±50 就緒窗口內，可以 feed ✅"
          : hit
            ? "誤差在 ±100 命中範圍內但還沒進 ±50 就緒窗口——驗收 ir-1 要 ±50 穩定 1 秒。"
            : err > 0
              ? "轉速不足：純前饋停在目標下方約 90 RPM，這截要靠回授補。"
              : "轉速過高：電壓收一點，過衝一樣射偏。"}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setDrop(450)}
          className="min-h-11 rounded-xl bg-emerald-600 px-4 py-2 font-medium text-white">
          feed 送一球（掉速 450 RPM）
        </button>
        <button type="button" onClick={() => setDrop(0)}
          className="min-h-11 rounded-xl border px-4 py-2 font-medium">
          等回速（恢復穩態）
        </button>
      </div>
      {drop > 0 && (
        <p className="text-sm leading-relaxed">
          射出一球後掉到 {Math.round(rpm)} RPM——這時立刻再 feed，
          誤差 {Math.round(Math.abs(err))} RPM 超過 ±100 就打偏。
          正確節奏：等回速進窗口再送下一顆。
        </p>
      )}
    </div>
  );
}

/** Limelight 瞄準試玩（階段 4）：tx 滑桿＋增益看 zRotation 符號，tv 開關看閃斷。
 * 慣例與驗收相同：tx 正值目標在右邊，arcadeDrive zRotation 正值向左，瞄準給負值。 */
export function LimelightAimPlayground() {
  const [tx, setTx] = useState(14);
  const [gain, setGain] = useState(0.04);
  const [tv, setTv] = useState(true);
  const z = tv ? Math.max(-0.6, Math.min(0.6, -tx * gain)) : 0;
  const aligned = tv && Math.abs(tx) < 1;
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">🎯 試玩：tx 比例瞄準與 tv 檢查（驗收起始 tx = +14°）</p>
      <p className="text-sm leading-relaxed">
        tx 正值＝目標在右邊；arcadeDrive 的 zRotation 正值＝向左轉，
        所以瞄準輸出要給<strong>負值</strong>：z = −tx × 增益（夾 ±0.6）。
        拖 tx 看輸出怎麼隨誤差縮小；把 tv 切成 0（目標消失）看輸出歸零。
      </p>
      <Slider label="tx 水平偏移角" value={tx} min={-25} max={25} step={0.5}
        format={(v) => `${v.toFixed(1)}°`} onChange={setTx} />
      <Slider label="瞄準增益" value={gain} min={0.01} max={0.1} step={0.005}
        format={(v) => v.toFixed(3)} onChange={setGain} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTv(!tv)}
          className="min-h-11 rounded-xl border px-4 py-2 font-medium" aria-pressed={!tv}>
          {tv ? "模擬目標消失（tv = 0）" : "目標重新出現（tv = 1）"}
        </button>
        <button type="button" onClick={() => setTx(0.5)}
          className="min-h-11 rounded-xl border px-4 py-2 font-medium">
          跳到接近對準（tx = 0.5°）
        </button>
      </div>
      <p className="text-sm leading-relaxed" role="status">
        tv = <strong className="font-mono">{tv ? 1 : 0}</strong>，
        tx = <strong className="font-mono">{tx.toFixed(1)}°</strong>，
        zRotation = <strong className="font-mono">{z.toFixed(3)}</strong>。
        {!tv
          ? "沒看到目標：轉向歸零、不射球——tx 這時是舊值或 0，不可信。"
          : aligned
            ? "|tx| < 1° 已對準 ✅ 飛輪也到速就能 feed。"
            : tx > 0
              ? "目標在右邊，z 給負值向右轉，tx 會變小。"
              : "目標在左邊，z 給正值向左轉，tx 會變大回 0。"}
      </p>
    </div>
  );
}

/** ty 估距計算器（階段 4）：高度/仰角/ty 滑桿算距離，再查表內插得 targetRpm。
 * 公式：距離 =（目標高 − 鏡頭高）÷ tan（仰角 + ty），角度先轉弧度。 */
export function TyDistancePlayground() {
  const [targetH, setTargetH] = useState(2.5);
  const [cameraH, setCameraH] = useState(0.8);
  const [mountDeg, setMountDeg] = useState(25);
  const [ty, setTy] = useState(6.2);
  const dist = (targetH - cameraH) / Math.tan(((mountDeg + ty) * Math.PI) / 180);
  const formulaRpm = 2200 + 400 * dist;
  const table: [number, number][] = [[2.0, 3000], [3.5, 3600], [5.0, 4200]];
  const interp = (() => {
    if (dist <= table[0][0]) return table[0][1];
    if (dist >= table[2][0]) return table[2][1];
    for (let i = 0; i < 2; i++) {
      const [d1, r1] = table[i];
      const [d2, r2] = table[i + 1];
      if (dist >= d1 && dist <= d2) return r1 + ((dist - d1) / (d2 - d1)) * (r2 - r1);
    }
    return formulaRpm;
  })();
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">📐 試玩：ty 估距計算器＋查表內插</p>
      <p className="text-sm leading-relaxed">
        距離 =（目標高 − 鏡頭高）÷ tan（鏡頭仰角 + ty）。
        拖 ty：目標越遠 ty 越小。算出距離後用兩種方式換轉速：
        公式 2200 + 400 × 距離，或查實測表（2.0m→3000、3.5m→3600、5.0m→4200）
        在兩點之間內插——兩者應該很接近。
      </p>
      <Slider label="ty 垂直偏移角" value={ty} min={-10} max={20} step={0.2}
        format={(v) => `${v.toFixed(1)}°`} onChange={setTy} />
      <Slider label="鏡頭仰角（安裝常數）" value={mountDeg} min={5} max={45} step={1}
        format={(v) => `${v.toFixed(0)}°`} onChange={setMountDeg} />
      <Slider label="目標高度" value={targetH} min={1} max={3.5} step={0.1}
        format={(v) => `${v.toFixed(1)} m`} onChange={setTargetH} />
      <Slider label="鏡頭高度" value={cameraH} min={0.2} max={1.5} step={0.1}
        format={(v) => `${v.toFixed(1)} m`} onChange={setCameraH} />
      <p className="text-sm leading-relaxed" role="status">
        高度差 {(targetH - cameraH).toFixed(1)} m ÷ tan({(mountDeg + ty).toFixed(1)}°)
        ＝距離 <strong className="font-mono">{dist.toFixed(2)} m</strong>；
        公式 targetRpm = <strong className="font-mono">{Math.round(formulaRpm)}</strong>，
        查表內插 = <strong className="font-mono">{Math.round(interp)}</strong> RPM。
        {dist > 5 && "距離超出查表範圍（>5m）只能外推或夾住——實戰寧可開近一點再射。"}
        {dist < 2 && "距離比查表最近點還近，內插夾在 3000——太近公式算太低球推不出去。"}
      </p>
      <p className="text-sm text-muted-foreground">
        校準提醒：高度與仰角量錯 1 度，距離就差一截。安裝後用捲尺量真距離，
        反推修正常數，再把算出值與捲尺對照——這叫校準。
      </p>
    </div>
  );
}

/** 自動步驟時間軸試玩（階段 5）：三步秒數滑桿＋飛輪預轉（平行）＋逾時保險，
 * 看總時間是否塞進 15 秒、得分預估。計分與 wpilib-1 驗收相同：
 * 開出起始區 +5、射進每球 +4、撿到每球 +2（練習計分），滿分 21、達標 19。 */
export function AutoTimelinePlayground() {
  const [driveSec, setDriveSec] = useState(3);
  const [shootSec, setShootSec] = useState(5);
  const [collectSec, setCollectSec] = useState(5);
  const [preSpin, setPreSpin] = useState(true);
  const [timeoutGuard, setTimeoutGuard] = useState(true);
  // 飛輪預轉與開車平行：射球段省下約 1.2 秒加速等待（教學簡化量級）
  const saved = preSpin ? 1.2 : 0;
  const total = driveSec + Math.max(0, shootSec - saved) + collectSec;
  const within = total <= 15;
  const score = within ? 21 : timeoutGuard ? 17 : 5;
  const seg = (sec: number) => `${Math.min(100, (sec / 15) * 100)}%`;
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">⏱️ 試玩：自動步驟時間軸（15 秒預算）</p>
      <p className="text-sm leading-relaxed">
        三步：開出起始區（+5）→ 射 3 球（每球 +4）→ 撿 2 球（每球 +2 練習計分），
        滿分 21、達標 19。拖秒數看總時間；開「飛輪預轉」讓加速與開車平行，
        射球段省約 1.2 秒等待。總時間超過 15 秒時，有沒有逾時保險差很多。
      </p>
      <Slider label="步驟 0 開出起始區（秒）" value={driveSec} min={1} max={8} step={0.5}
        format={(v) => `${v.toFixed(1)} s`} onChange={setDriveSec} />
      <Slider label="步驟 1 射 3 球（秒，含等回速）" value={shootSec} min={2} max={10} step={0.5}
        format={(v) => `${v.toFixed(1)} s`} onChange={setShootSec} />
      <Slider label="步驟 2 撿 2 球（秒）" value={collectSec} min={1} max={8} step={0.5}
        format={(v) => `${v.toFixed(1)} s`} onChange={setCollectSec} />
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={preSpin}
          onChange={(e) => setPreSpin(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
        飛輪預轉（開車同時加速，平行執行）
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={timeoutGuard}
          onChange={(e) => setTimeoutGuard(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
        每步逾時保險（跑太久跳下一步）
      </label>
      <div className="flex h-5 overflow-hidden rounded-full bg-muted" role="img"
        aria-label={`自動總時間 ${total.toFixed(1)} 秒，預算 15 秒`}>
        <div className="bg-sky-500" style={{ width: seg(driveSec) }} />
        <div className="bg-emerald-500" style={{ width: seg(Math.max(0, shootSec - saved)) }} />
        <div className="bg-amber-500" style={{ width: seg(collectSec) }} />
      </div>
      <p className="text-sm leading-relaxed" role="status">
        總時間 <strong className="font-mono">{total.toFixed(1)} / 15 秒</strong>
        {preSpin && `（預轉省下 ${saved.toFixed(1)} 秒）`}，
        預估得分 <strong>{score} / 21</strong>。
        {within
          ? score >= 19
            ? "塞得進 15 秒且達標 ✅ 留一點緩衝給打滑與起始位置誤差。"
            : "時間夠但分數未達標，檢查哪一步沒得分。"
          : timeoutGuard
            ? "超時：逾時保險讓流程跳步保住部分分數（約 17 分），但仍未達標 19——要嘛加速、要嘛預轉重疊。"
            : "超時又沒保險：流程卡在慢的那一步，後面分數全丟，只剩開出起始區的 5 分。"}
      </p>
    </div>
  );
}

type BindState = 0 | 1 | 2 | 3 | 4;

/** 按鈕綁定模擬（階段 5）：A/B 只按 0.5 秒，latch 狀態機自己跑完序列。
 * 與 git-2 驗收同腳本量級：吸球 intake+indexer 同開、吸到停 indexer、
 * tx 起始 +13、|tx|<1 且到速才 feed、只有 1 球。關掉 latch 看序列中斷。 */
export function ButtonBindingPlayground() {
  const [latch, setLatch] = useState(true);
  const [state, setState] = useState<BindState>(0);
  const [tx, setTx] = useState(13);
  const [rpm, setRpm] = useState(0);
  const [msg, setMsg] = useState("待命：按一下 A 鈕（只按 0.5 秒）啟動吸球序列。");
  const labels = ["0 待命", "1 吸球中", "2 有球等 B", "3 瞄準射球中", "4 完成"];
  const pressA = () => {
    if (state !== 0) { setMsg("A 鈕在目前狀態被忽略——仲裁：序列進行中不重複啟動。"); return; }
    if (!latch) { setMsg("沒有 latch：A 只按 0.5 秒，intake/indexer 轉一下就停，球吸不進來（驗收需要同時開累計 1 秒）。"); return; }
    setState(1); setMsg("A 按下瞬間 state 切到 1 並 latch 住：放開按鈕序列繼續，intake 與 indexer 同時開。按「推進」模擬時間流逝。");
  };
  const pressB = () => {
    if (state !== 2) { setMsg("B 鈕現在沒用：還沒吸到球就射，只會空轉飛輪。先完成吸球。"); return; }
    if (!latch) { setMsg("沒有 latch：B 只按 0.5 秒，瞄準與加速做不完就停。"); return; }
    setState(3); setMsg("B 按下瞬間 state 切到 3 並 latch：瞄準 tx（起始 +13°）、飛輪加速，放開不中斷。按「推進」看 tx 與轉速收斂。");
  };
  const advance = () => {
    if (state === 1) {
      setState(2);
      setMsg("吸到球（hasBall=true）：state 切到 2，indexer 立刻停下——不停會把球直接送進飛輪射偏。等 B 鈕。");
    } else if (state === 3) {
      const nextTx = tx * 0.35;
      const nextRpm = Math.min(3500, rpm + 1400);
      setTx(nextTx); setRpm(nextRpm);
      if (Math.abs(nextTx) < 1 && Math.abs(3500 - nextRpm) <= 50) {
        setState(4);
        setMsg(`|tx| = ${Math.abs(nextTx).toFixed(2)}° < 1 且轉速 ${Math.round(nextRpm)} 到速：feed 開啟，命中 ✅ 序列完成，輸出回安全狀態。`);
      } else {
        setMsg(`瞄準中：tx = ${nextTx.toFixed(1)}°、轉速 ${Math.round(nextRpm)} RPM，還沒雙條件成立，feed 保持關閉。再推進一次。`);
      }
    } else {
      setMsg("目前狀態推進沒有事發生——序列由按鈕啟動、由感測器條件切換。");
    }
  };
  const reset = () => {
    setState(0); setTx(13); setRpm(0);
    setMsg("已重置回待命。試試關掉 latch 再按 A，看序列為什麼做不完。");
  };
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold">🎮 試玩：按鈕綁定 latch 模擬（A 吸球、B 一鍵射球）</p>
      <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
        {labels.map((label, i) => (
          <span key={label}
            className={`rounded-full px-3 py-1 font-medium ${i === state ? "bg-emerald-600 text-white" : "bg-muted"}`}>
            {label}
          </span>
        ))}
        <span className="font-mono">tx {tx.toFixed(1)}°・{Math.round(rpm)} RPM</span>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={latch}
          onChange={(e) => setLatch(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
        latch 住序列（onTrue 精神：按一下跑完整套；取消勾選看失敗）
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={pressA}
          className="min-h-11 rounded-xl bg-emerald-600 px-4 py-2 font-medium text-white">
          按一下 A（吸球，0.5 秒）
        </button>
        <button type="button" onClick={pressB}
          className="min-h-11 rounded-xl bg-emerald-600 px-4 py-2 font-medium text-white">
          按一下 B（射球，0.5 秒）
        </button>
        <button type="button" onClick={advance}
          className="min-h-11 rounded-xl border px-4 py-2 font-medium">
          推進時間（periodic 很多圈）
        </button>
        <button type="button" onClick={reset}
          className="min-h-11 rounded-xl border px-4 py-2 font-medium">
          重置
        </button>
      </div>
      <p className="text-sm leading-relaxed" role="status">{msg}</p>
    </div>
  );
}
