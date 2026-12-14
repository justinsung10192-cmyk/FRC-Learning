// 2D 模擬：Canvas 實作，共 5 種
// chassis（底盤駕駛）、flywheel（PID 飛輪）、autonomous（自動模式）、
// shooter（2020 射手）、limelight（Limelight 瞄準）。
// 數值皆經過夾取（clamp）與固定時間步進，避免數值失控。
// 飛輪模擬：目標 3500 RPM，穩定後收斂到約 3488 RPM（容許誤差內）。
//
// 畫面：全部模擬共用 640×280 邏輯座標，canvas 背存依 devicePixelRatio 放大，
// Retina／iPhone 上依然清晰。場地、機器人、球與目標以漸層、陰影、光暈繪製，
// 並有軌跡、粒子、動態儀表等效果。物理數值與對外 API 完全不變。

// 模擬型別（寬鬆宣告；函式與物理參數一字不動）。
export type SimulationType = "chassis" | "flywheel" | "autonomous" | "shooter" | "limelight";

export interface FlywheelState {
  rpm: number;
}

export interface CodeOutput {
  value: number;
  fields: Record<string, number>;
}

export interface CodeTickResult {
  sensors: Record<string, number>;
  done: boolean;
  success: boolean;
  detail: string;
}

export interface SimulationHandle {
  start(): void;
  stop(): void;
  setTarget?: (rpm: number) => void;
  // 寫程式控制模式：codeReset 重置並回傳初始感測值；
  // codeStep 以學員程式輸出推進一個 20ms tick 並重繪。
  codeReset?: () => Record<string, number>;
  codeStep?: (output: CodeOutput) => CodeTickResult;
}

export const SIMULATION_TYPES: SimulationType[] = ["chassis", "flywheel", "autonomous", "shooter", "limelight"];

export const SIMULATION_META: Record<string, { title: string; description: string }> = {
  chassis: { title: "底盤駕駛模擬", description: "用方向鍵駕駛機器人，W/S 前進後退、A/D 左右轉向。" },
  flywheel: { title: "PID 飛輪模擬", description: "設定目標轉速，觀察飛輪如何收斂。目標 3500 RPM 時會穩定在約 3488 RPM。" },
  autonomous: { title: "自動模式模擬", description: "自動流程：離開起始線（+5 分）、前進取球、移動到射擊點、射內側目標（每球 +6 分）。為簡化示範，開場預載球數以 0 計、直接在場上取 3 顆球。" },
  shooter: { title: "2020 射手模擬", description: "飛輪加速到目標轉速後射球，命中內側目標得 3 分（手動模式計分）。" },
  limelight: { title: "Limelight 瞄準模擬", description: "用 tx 水平偏移角驅動轉向，直到對準目標（tx 接近 0）。" }
};

// 全部模擬共用的邏輯座標尺寸（物理與繪圖都以此為準，不隨背存尺寸改變）。
const VIEW_W = 640;
const VIEW_H = 280;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// 飛輪物理：固定時間步進 0.02 秒，一階響應，輸出夾取在 0~12 伏特。
// 前饋電壓（目標轉速 ÷ 每伏特轉速，NEO 直驅約 473 RPM/V）加上比例修正，目標 3500 RPM 時穩態約 3488 RPM。
export function simulateFlywheelStep(state: FlywheelState, targetRpm: number, dt: number): { rpm: number; voltage: number } {
  const step = clamp(dt, 0.001, 0.05);
  const feedforward = targetRpm * 0.0021;
  const proportional = (targetRpm - state.rpm) * 0.002;
  const voltage = clamp(feedforward + proportional, 0, 12);
  const steadyRpm = voltage * 473;
  const next = state.rpm + (steadyRpm - state.rpm) * (1 - Math.exp(-step / 0.35));
  return { rpm: clamp(next, 0, 6000), voltage };
}

export function flywheelSettlesNearTarget(targetRpm: number = 3500, steps: number = 400): number {
  let state = { rpm: 0 };
  for (let i = 0; i < steps; i++) {
    state = simulateFlywheelStep(state, targetRpm, 0.02);
  }
  return state.rpm;
}

// ---------- 共用繪圖工具 ----------

// 依 devicePixelRatio 放大 canvas 背存，繪圖一律用 640×280 邏輯座標。
// 測試用的假 Canvas 沒有 clientWidth，自動退回邏輯尺寸，行為不變。
// 只有顯示尺寸改變時才重設背存，避免每幀重設造成閃爍。
function makeFitter(canvas, ctx) {
  let fittedW = 0;
  let fittedH = 0;
  return function fit() {
    const dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
    const cssW = canvas.clientWidth || VIEW_W;
    const cssH = canvas.clientHeight || VIEW_H;
    const scale = Math.min(dpr, 2);
    const bw = Math.max(1, Math.round(cssW * scale));
    const bh = Math.max(1, Math.round(cssH * scale));
    if (bw !== fittedW || bh !== fittedH) {
      canvas.width = bw;
      canvas.height = bh;
      ctx.setTransform(bw / VIEW_W, 0, 0, bh / VIEW_H, 0, 0);
      fittedW = bw;
      fittedH = bh;
    }
  };
}

// 安全漸層：測試用的假 Canvas 回傳的漸層物件沒有 addColorStop，
// 這時回傳中間色，測試不報錯；真實瀏覽器則使用真正的漸層。
function linearGradient(ctx, x0, y0, x1, y1, stops) {
  let g = null;
  try { g = ctx.createLinearGradient(x0, y0, x1, y1); } catch (err) { g = null; }
  if (g && typeof g.addColorStop === "function") {
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  return stops[Math.floor(stops.length / 2)][1];
}

function radialGradient(ctx, x0, y0, r0, x1, y1, r1, stops) {
  let g = null;
  try { g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1); } catch (err) { g = null; }
  if (g && typeof g.addColorStop === "function") {
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  return stops[Math.floor(stops.length / 2)][1];
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// 底部狀態列（每幀最後繪製，文字格式與原本相同）。
function drawHudBar(ctx, text) {
  ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
  ctx.fillRect(0, VIEW_H - 26, VIEW_W, 26);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "13px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(text, 14, VIEW_H - 8);
}

// ---------- 2020 場地與物件 ----------

let fieldFloorCache = null;
function fieldFloorFill(ctx) {
  if (!fieldFloorCache) {
    fieldFloorCache = linearGradient(ctx, 0, 0, 0, VIEW_H, [[0, "#223522"], [0.5, "#1a2b1a"], [1, "#131f13"]]);
  }
  return fieldFloorCache;
}

// 2020 Infinite Recharge 俯視場地：聯盟站、裝載區、壕溝、護盾產生器、中線。
function drawField2020(ctx) {
  ctx.fillStyle = fieldFloorFill(ctx);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.07)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40; x < VIEW_W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, VIEW_H); }
  for (let y = 40; y < VIEW_H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); }
  ctx.stroke();
  // 聯盟站：左藍右紅
  ctx.fillStyle = "rgba(37, 99, 235, 0.20)";
  ctx.fillRect(12, 12, 64, VIEW_H - 24);
  ctx.fillStyle = "rgba(220, 38, 38, 0.20)";
  ctx.fillRect(VIEW_W - 76, 12, 64, VIEW_H - 24);
  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(147, 197, 253, 0.9)";
  ctx.fillText("藍隊", 44, 28);
  ctx.fillStyle = "rgba(252, 165, 165, 0.9)";
  ctx.fillText("紅隊", VIEW_W - 44, 28);
  // 裝載區（左上）
  ctx.strokeStyle = "rgba(147, 197, 253, 0.45)";
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(84, 12, 60, 44);
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(147, 197, 253, 0.75)";
  ctx.font = "10px sans-serif";
  ctx.fillText("裝載區", 114, 36);
  // 壕溝（底部中央）
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  roundRectPath(ctx, 250, 224, 140, 26, 6);
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 166, 35, 0.65)";
  ctx.setLineDash([6, 4]);
  roundRectPath(ctx, 250, 224, 140, 26, 6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(245, 166, 35, 0.85)";
  ctx.font = "11px sans-serif";
  ctx.fillText("壕溝", 320, 241);
  // 護盾產生器（中央結構）
  ctx.save();
  ctx.translate(320, 132);
  ctx.fillStyle = "rgba(100, 116, 139, 0.45)";
  roundRectPath(ctx, -24, -40, 48, 80, 8);
  ctx.fill();
  ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, -24, -40, 48, 80, 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-24, -13); ctx.lineTo(24, -13);
  ctx.moveTo(-24, 13); ctx.lineTo(24, 13);
  ctx.stroke();
  ctx.restore();
  // 中線
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2, 12);
  ctx.lineTo(VIEW_W / 2, VIEW_H - 12);
  ctx.stroke();
  ctx.setLineDash([]);
  // 邊框
  ctx.strokeStyle = "rgba(226, 232, 240, 0.55)";
  ctx.lineWidth = 2;
  roundRectPath(ctx, 10, 10, VIEW_W - 20, VIEW_H - 20, 10);
  ctx.stroke();
}

// 黃色能量球（Power Cell），帶立體漸層與光暈。
function drawPowerCell(ctx, x, y, r) {
  ctx.save();
  ctx.shadowColor = "rgba(255, 213, 79, 0.75)";
  ctx.shadowBlur = 10;
  ctx.fillStyle = radialGradient(ctx, x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r, [[0, "#fff8dc"], [0.45, "#ffd54f"], [1, "#f59e0b"]]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y - r * 0.4, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

// 內外側目標（同心圓＋光暈），label 顯示在圓心。
function drawGoal(ctx, x, y, label) {
  ctx.save();
  ctx.shadowColor = "rgba(239, 68, 68, 0.9)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(x, y, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = radialGradient(ctx, x - 4, y - 4, 2, x, y, 12, [[0, "#fef3c7"], [1, "#fbbf24"]]);
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + 4);
}

function drawWheel(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#0a0a0a";
  roundRectPath(ctx, -5, -4, 10, 8, 2);
  ctx.fill();
  ctx.rotate(angle);
  ctx.strokeStyle = "#9ca3af";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-3.5, 0); ctx.lineTo(3.5, 0);
  ctx.moveTo(0, -2.5); ctx.lineTo(0, 2.5);
  ctx.stroke();
  ctx.restore();
}

// 俯視機器人：陰影、保險桿、底盤漸層、四個會轉的輪子、射擊口與方向指示。
// color 為保險桿顏色（藍隊 #2563eb／紅隊 #dc2626）。
function drawRobot(ctx, x, y, angle, color, wheelAngle, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.beginPath();
  ctx.ellipse(3, 6, 26, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(angle + (tilt || 0));
  ctx.fillStyle = color || "#2563eb";
  roundRectPath(ctx, -21, -16, 42, 32, 7);
  ctx.fill();
  ctx.fillStyle = linearGradient(ctx, -18, -14, 18, 14, [[0, "#4b5563"], [0.5, "#1f2937"], [1, "#111827"]]);
  roundRectPath(ctx, -18, -14, 36, 28, 5);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 1;
  roundRectPath(ctx, -18, -14, 36, 28, 5);
  ctx.stroke();
  drawWheel(ctx, -13, -13, wheelAngle || 0);
  drawWheel(ctx, 13, -13, wheelAngle || 0);
  drawWheel(ctx, -13, 13, wheelAngle || 0);
  drawWheel(ctx, 13, 13, wheelAngle || 0);
  // 射擊口／進球口（前方）
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(10, -7, 8, 14);
  // 方向指示
  ctx.fillStyle = "#f5a623";
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(9, -5);
  ctx.lineTo(9, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------- 粒子與漂浮文字（純視覺，不影響物理） ----------

function burst(particles, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1 + Math.random() * 3;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 1, color });
  }
}
function updateParticles(particles) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.08;
    p.life -= 0.03;
    if (p.life <= 0) particles.splice(i, 1);
  }
}
function drawParticles(ctx, particles) {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3 * p.life + 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawFloatTexts(ctx, list) {
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i];
    t.y -= 0.7;
    t.life -= 0.025;
    if (t.life <= 0) { list.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, Math.min(1, t.life));
    ctx.fillStyle = "#fde047";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

function normalizeKey(key) {
  const k = key.toLowerCase();
  if (k === "arrowup") return "w";
  if (k === "arrowdown") return "s";
  if (k === "arrowleft") return "a";
  if (k === "arrowright") return "d";
  return k;
}

// 底盤駕駛：方向鍵或 WASD 控制，速度夾取，場地邊界限制。
// 寫程式模式：學員程式輸出 throttle/turn，開到目標點 (480, 80) 附近。
export function createChassisSim(canvas: HTMLCanvasElement): SimulationHandle {
  const ctx = canvas.getContext("2d");
  const fit = makeFitter(canvas, ctx);
  const state = { x: 120, y: 150, angle: 0, speed: 0, keys: {}, codeMode: false, codeTicks: 0 };
  const CODE_TARGET = { x: 480, y: 80 };
  const visual = { wheelAngle: 0, tilt: 0, frame: 0, tracks: [] };
  let running = false;
  let raf = 0;

  function codeSensors() {
    const dx = CODE_TARGET.x - state.x;
    const dy = CODE_TARGET.y - state.y;
    let err = Math.atan2(dy, dx) - state.angle;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    return {
      distance: Math.hypot(dx, dy),
      headingError: (err * 180) / Math.PI,
      speed: state.speed
    };
  }

  function drive(throttle, turn) {
    state.angle += turn * 0.06;
    state.speed = clamp(state.speed + throttle * 0.4 - state.speed * 0.06, -3, 3);
    state.x = clamp(state.x + Math.cos(state.angle) * state.speed, 30, VIEW_W - 30);
    state.y = clamp(state.y + Math.sin(state.angle) * state.speed, 30, VIEW_H - 30);
  }

  function draw(turn) {
    // 純視覺：輪子轉動、車身側傾、輪胎痕
    visual.frame += 1;
    visual.wheelAngle += state.speed * 0.3;
    const targetTilt = clamp(turn * state.speed * 0.02, -0.1, 0.1);
    visual.tilt += (targetTilt - visual.tilt) * 0.15;
    if (Math.abs(state.speed) > 0.8 && visual.frame % 3 === 0) {
      const bx = state.x - Math.cos(state.angle) * 16;
      const by = state.y - Math.sin(state.angle) * 16;
      const px = Math.sin(state.angle);
      const py = -Math.cos(state.angle);
      visual.tracks.push({ x: bx + px * 10, y: by + py * 10, life: 1 });
      visual.tracks.push({ x: bx - px * 10, y: by - py * 10, life: 1 });
      if (visual.tracks.length > 160) visual.tracks.splice(0, visual.tracks.length - 160);
    }
    for (let i = visual.tracks.length - 1; i >= 0; i--) {
      visual.tracks[i].life -= 0.008;
      if (visual.tracks[i].life <= 0) visual.tracks.splice(i, 1);
    }

    fit();
    drawField2020(ctx);
    // 場上散落的能量球（裝飾）
    drawPowerCell(ctx, 480, 210, 8);
    drawPowerCell(ctx, 505, 228, 8);
    drawPowerCell(ctx, 160, 66, 8);
    // 寫程式模式的目標點
    if (state.codeMode) {
      ctx.save();
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(CODE_TARGET.x, CODE_TARGET.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#fdba74";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("目標", CODE_TARGET.x, CODE_TARGET.y - 34);
      ctx.restore();
    }
    // 輪胎痕
    for (let i = 0; i < visual.tracks.length; i++) {
      const t = visual.tracks[i];
      ctx.globalAlpha = t.life * 0.35;
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.ellipse(t.x, t.y, 3, 2, state.angle, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 高速時的速度線
    if (Math.abs(state.speed) > 2) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      const dx = Math.cos(state.angle);
      const dy = Math.sin(state.angle);
      for (let i = 0; i < 4; i++) {
        const off = 26 + i * 12 + ((visual.frame * 7 + i * 13) % 8);
        const sx = state.x - dx * off;
        const sy = state.y - dy * off;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - dx * 10, sy - dy * 10);
      }
      ctx.stroke();
    }
    drawRobot(ctx, state.x, state.y, state.angle, "#2563eb", visual.wheelAngle, visual.tilt);
    if (state.codeMode) {
      const s = codeSensors();
      drawHudBar(ctx, "程式控制中　距離目標 " + s.distance.toFixed(0) + "　夾角 " + s.headingError.toFixed(0) + " 度　速度 " + state.speed.toFixed(1));
    } else {
      drawHudBar(ctx, "方向鍵 W/A/S/D 駕駛，速度 " + state.speed.toFixed(1));
    }
  }

  function step() {
    const turn = (state.keys["a"] ? -1 : 0) + (state.keys["d"] ? 1 : 0);
    const throttle = (state.keys["w"] ? 1 : 0) + (state.keys["s"] ? -1 : 0);
    drive(throttle, turn);
    draw(turn);
    if (running) raf = requestAnimationFrame(step);
  }

  function onKeyDown(e) {
    if (e.key.startsWith("Arrow")) e.preventDefault();
    state.keys[normalizeKey(e.key)] = true;
  }
  function onKeyUp(e) { state.keys[normalizeKey(e.key)] = false; }

  return {
    start() {
      running = true;
      state.codeMode = false;
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      raf = requestAnimationFrame(step);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    },
    codeReset() {
      running = false;
      cancelAnimationFrame(raf);
      state.x = 120; state.y = 150; state.angle = 0; state.speed = 0;
      state.codeMode = true; state.codeTicks = 0;
      visual.tracks = [];
      draw(0);
      return codeSensors();
    },
    codeStep(output) {
      const throttle = clamp(output.fields.throttle || 0, -1, 1);
      const turn = clamp(output.fields.turn || 0, -1, 1);
      drive(throttle, turn);
      state.codeTicks += 1;
      draw(turn);
      const sensors = codeSensors();
      if (sensors.distance < 30) {
        return { sensors, done: true, success: true, detail: "到達目標點（距離 " + sensors.distance.toFixed(0) + "）" };
      }
      if (state.codeTicks >= 1000) {
        return { sensors, done: true, success: false, detail: "20 秒到，距離目標還有 " + sensors.distance.toFixed(0) };
      }
      return { sensors, done: false, success: false, detail: "" };
    }
  };
}

// ---------- PID 飛輪 ----------

// 圓弧儀表：轉速弧、刻度、目標刻度、指針、中央旋轉飛輪、就緒綠光。
function drawGauge(ctx, cx, cy, r, rpm, target, ready, rot, time) {
  ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
  roundRectPath(ctx, cx - r - 24, cy - r - 24, (r + 24) * 2, (r + 24) * 2, 14);
  ctx.fill();
  // 底弧
  ctx.lineWidth = 13;
  ctx.strokeStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  // 數值弧
  const frac = clamp(rpm / 6000, 0, 1);
  const arcColor = ready ? "#22c55e" : frac > 0.75 ? "#f59e0b" : "#f5a623";
  ctx.save();
  ctx.shadowColor = arcColor;
  ctx.shadowBlur = ready ? 16 : 8;
  ctx.strokeStyle = arcColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
  // 目標刻度
  const ta = Math.PI * 0.75 + clamp(target / 6000, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(ta) * (r - 10), cy + Math.sin(ta) * (r - 10));
  ctx.lineTo(cx + Math.cos(ta) * (r + 10), cy + Math.sin(ta) * (r + 10));
  ctx.stroke();
  // 刻度數字
  ctx.fillStyle = "#94a3b8";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "center";
  for (let i = 0; i <= 4; i++) {
    const a = Math.PI * 0.75 + (i / 4) * Math.PI * 1.5;
    ctx.fillText(String(i * 1000), cx + Math.cos(a) * (r + 16), cy + Math.sin(a) * (r + 16) + 3);
  }
  // 指針
  const na = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 18), cy + Math.sin(na) * (r - 18));
  ctx.stroke();
  // 中央飛輪（旋轉輻條）
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(rot);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(20, 0);
    ctx.stroke();
  }
  ctx.restore();
  // 數字
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(Math.round(rpm)), cx, cy + 52);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px sans-serif";
  ctx.fillText("RPM", cx, cy + 66);
  // 就緒提示
  if (ready) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    ctx.save();
    ctx.globalAlpha = 0.55 + pulse * 0.45;
    ctx.fillStyle = "#22c55e";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("● 就緒", cx, cy + r + 36);
    ctx.restore();
  }
}

// RPM 折線圖：格線、目標虛線、漸層填滿的曲線。
function drawRpmChart(ctx, history, target) {
  const x0 = 225, y0 = 16, w = 400, h = 180;
  ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
  roundRectPath(ctx, x0, y0, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 4; i++) {
    const y = y0 + h - (i / 4) * h;
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + w, y);
  }
  ctx.stroke();
  ctx.fillStyle = "#64748b";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "right";
  for (let i = 0; i <= 4; i++) {
    const y = y0 + h - (i / 4) * h;
    ctx.fillText(String(i * 1000), x0 - 6, y + 3);
  }
  // 目標虛線
  const ty = y0 + h - clamp(target / 6000, 0, 1) * h;
  ctx.strokeStyle = "#f5a623";
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(x0, ty);
  ctx.lineTo(x0 + w, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#f5a623";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("目標 " + target, x0 + 6, ty - 5);
  // 曲線＋漸層填滿
  if (history.length > 1) {
    ctx.beginPath();
    history.forEach((rpm, i) => {
      const x = x0 + (i / 200) * w;
      const y = y0 + h - clamp(rpm / 6000, 0, 1) * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.save();
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.shadowColor = "rgba(251, 191, 36, 0.8)";
    ctx.shadowBlur = 6;
    ctx.stroke();
    ctx.restore();
    ctx.lineTo(x0 + ((history.length - 1) / 200) * w, y0 + h);
    ctx.lineTo(x0, y0 + h);
    ctx.closePath();
    ctx.fillStyle = linearGradient(ctx, 0, y0, 0, y0 + h, [[0, "rgba(251, 191, 36, 0.35)"], [1, "rgba(251, 191, 36, 0)"]]);
    ctx.fill();
  }
}

// PID 飛輪：目標轉速可調，顯示即時轉速與電壓，收斂後顯示就緒。
export function createFlywheelSim(canvas: HTMLCanvasElement, statusEl: HTMLElement | null): SimulationHandle {
  const ctx = canvas.getContext("2d");
  const fit = makeFitter(canvas, ctx);
  const state = { rpm: 0, target: 3500, voltage: 0, time: 0, history: [], codeTicks: 0, settleTicks: 0 };
  const visual = { rot: 0 };
  let running = false;
  let raf = 0;
  let last = 0;

  function draw() {
    const ready = Math.abs(state.rpm - state.target) <= 50;
    fit();
    ctx.fillStyle = linearGradient(ctx, 0, 0, 0, VIEW_H, [[0, "#0f172a"], [1, "#111827"]]);
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawGauge(ctx, 108, 128, 66, state.rpm, state.target, ready, visual.rot, state.time);
    drawRpmChart(ctx, state.history, state.target);
    drawHudBar(ctx, "目標 " + state.target + " RPM　目前 " + state.rpm.toFixed(0) + " RPM　電壓 " + state.voltage.toFixed(1) + " V　" + (ready ? "就緒，可以射球" : "加速中…"));
    if (statusEl) statusEl.textContent = "目前 " + state.rpm.toFixed(0) + " RPM（目標 " + state.target + " RPM）" + (ready ? "：已就緒" : "：加速中");
    return ready;
  }

  function step(ts) {
    const dt = last ? clamp((ts - last) / 1000, 0.001, 0.05) : 0.02;
    last = ts;
    const next = simulateFlywheelStep(state, state.target, dt);
    state.rpm = next.rpm;
    state.voltage = next.voltage;
    state.time += dt;
    state.history.push(state.rpm);
    if (state.history.length > 200) state.history.shift();
    visual.rot += (state.rpm / 6000) * 0.3;
    draw();
    if (running) raf = requestAnimationFrame(step);
  }

  return {
    // 物理上限：NEO 直驅 12V × 473 RPM/V = 5676 RPM，目標超過上限沒有意義，直接夾取。
    setTarget(rpm) { state.target = clamp(rpm, 0, 5676); },
    start() { running = true; last = 0; raf = requestAnimationFrame(step); },
    stop() { running = false; cancelAnimationFrame(raf); },
    codeReset() {
      running = false;
      cancelAnimationFrame(raf);
      state.rpm = 0; state.target = 3500; state.voltage = 0; state.time = 0;
      state.history = []; state.codeTicks = 0; state.settleTicks = 0;
      draw();
      return { targetRpm: state.target, currentRpm: state.rpm };
    },
    codeStep(output) {
      const voltage = clamp(output.value || 0, 0, 12);
      state.voltage = voltage;
      state.rpm = clamp(state.rpm + (voltage * 473 - state.rpm) * (1 - Math.exp(-0.02 / 0.35)), 0, 6000);
      state.time += 0.02;
      state.history.push(state.rpm);
      if (state.history.length > 200) state.history.shift();
      visual.rot += (state.rpm / 6000) * 0.3;
      state.codeTicks += 1;
      const ready = draw();
      state.settleTicks = ready ? state.settleTicks + 1 : 0;
      const sensors = { targetRpm: state.target, currentRpm: state.rpm };
      if (state.settleTicks >= 50) {
        return { sensors, done: true, success: true, detail: "穩定在 " + state.rpm.toFixed(0) + " RPM（目標 ±50 內持續 1 秒）" };
      }
      if (state.codeTicks >= 750) {
        return { sensors, done: true, success: false, detail: "15 秒到，目前 " + state.rpm.toFixed(0) + " RPM，未穩定在目標 ±50 內" };
      }
      return { sensors, done: false, success: false, detail: "" };
    }
  };
}

// ---------- 自動模式 ----------

function drawPhaseBanner(ctx, text, phase, flash) {
  const label = "第 " + (phase + 1) + " 階段 · " + text;
  const w = 210;
  const x = (VIEW_W - w) / 2;
  const y = 14;
  ctx.save();
  if (flash > 0) ctx.globalAlpha = 0.85 + flash * 0.15;
  ctx.fillStyle = "rgba(2, 6, 23, 0.75)";
  roundRectPath(ctx, x, y, w, 26, 13);
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 166, 35, 0.8)";
  ctx.lineWidth = 1;
  roundRectPath(ctx, x, y, w, 26, 13);
  ctx.stroke();
  ctx.fillStyle = "#fde68a";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, VIEW_W / 2, y + 18);
  ctx.restore();
}

// 自動模式：依序執行前進、取球、移動、射球，跑完顯示得分。計分採自動模式規則：離開起始線 +5 分，內側目標每球 +6 分。
export function createAutonomousSim(canvas: HTMLCanvasElement, statusEl: HTMLElement | null): SimulationHandle {
  const ctx = canvas.getContext("2d");
  const fit = makeFitter(canvas, ctx);
  const state = { phase: 0, x: 60, y: 150, score: 0, balls: 0, frame: 0, phaseFrames: 0, angle: 0, speed: 0, codeMode: false, codeTicks: 0, waypointIndex: 0 };
  const phases = ["前進取球", "移動到射擊點", "瞄準", "射球得分", "完成"];
  const WAYPOINTS = [{ x: 200, y: 150 }, { x: 380, y: 60 }];
  const visual = { path: [], wheelAngle: 0, particles: [], floats: [], shots: [], prevPhase: 0, prevScore: 0, prevBalls: 0, flash: 0 };
  let running = false;
  let raf = 0;

  function codeSensors() {
    const wp = WAYPOINTS[Math.min(state.waypointIndex, 1)];
    const dx = wp.x - state.x;
    const dy = wp.y - state.y;
    let err = Math.atan2(dy, dx) - state.angle;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    return {
      distance: Math.hypot(dx, dy),
      headingError: (err * 180) / Math.PI,
      waypointIndex: state.waypointIndex
    };
  }

  function drawAuto() {
    // 純視覺：路徑軌跡、階段切換閃光、射球動畫、命中粒子
    if (state.phase !== visual.prevPhase) { visual.flash = 1; visual.prevPhase = state.phase; }
    if (state.phase === 0 || state.phase === 1) visual.wheelAngle += 0.25;
    visual.path.push({ x: state.x, y: state.y });
    if (visual.path.length > 300) visual.path.shift();
    if (visual.flash > 0) visual.flash -= 0.04;
    if (state.balls < visual.prevBalls) {
      visual.shots.push({ x: state.x, y: state.y, t: 0 });
    }
    visual.prevBalls = state.balls;
    if (state.score > visual.prevScore) {
      burst(visual.particles, VIEW_W - 50, 60, "#fde047", 16);
      burst(visual.particles, VIEW_W - 50, 60, "#f97316", 10);
      visual.floats.push({ x: VIEW_W - 50, y: 40, text: "+" + (state.score - visual.prevScore), life: 1 });
      visual.prevScore = state.score;
    }
    for (let i = visual.shots.length - 1; i >= 0; i--) {
      const s = visual.shots[i];
      s.t += 1;
      if (s.t >= 18) visual.shots.splice(i, 1);
    }
    updateParticles(visual.particles);

    fit();
    drawField2020(ctx);
    // 移動路徑軌跡（越新越亮）
    for (let i = 0; i < visual.path.length; i += 3) {
      const p = visual.path[i];
      ctx.globalAlpha = (i / visual.path.length) * 0.45;
      ctx.fillStyle = "#f5a623";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 待取的球（階段 0 時在取球點）
    if (state.phase === 0) {
      drawPowerCell(ctx, 200, 138, 9);
      drawPowerCell(ctx, 200, 150, 9);
      drawPowerCell(ctx, 200, 162, 9);
    }
    drawGoal(ctx, VIEW_W - 50, 60, "目標");
    // 飛向目標的球
    for (let i = 0; i < visual.shots.length; i++) {
      const s = visual.shots[i];
      const p = s.t / 18;
      const bx = s.x + (VIEW_W - 50 - s.x) * p;
      const by = s.y + (60 - s.y) * p - Math.sin(p * Math.PI) * 24;
      drawPowerCell(ctx, bx, by, 7);
    }
    drawRobot(ctx, state.x, state.y, state.codeMode ? state.angle : 0, "#2563eb", visual.wheelAngle, 0);
    if (state.balls > 0) {
      ctx.fillStyle = "#ffd54f";
      ctx.beginPath();
      ctx.arc(state.x - 6, state.y - 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    drawParticles(ctx, visual.particles);
    drawFloatTexts(ctx, visual.floats);
    drawPhaseBanner(ctx, phases[state.phase], state.phase, visual.flash);
    drawHudBar(ctx, "階段：" + phases[state.phase] + "　球數：" + state.balls + "　得分：" + state.score);
    if (statusEl) statusEl.textContent = "階段：" + phases[state.phase] + "，得分 " + state.score + " 分";
  }

  function step() {
    state.frame += 1;
    if (state.phase === 0) {
      state.x = clamp(state.x + 2, 60, 200);
      if (state.x >= 200) { state.phase = 1; state.balls = 3; state.phaseFrames = 0; state.score += 5; }
    } else if (state.phase === 1) {
      state.x = clamp(state.x + 2, 200, 380);
      state.y = clamp(state.y - 1, 60, 150);
      if (state.x >= 380) { state.phase = 2; state.phaseFrames = 0; }
    } else if (state.phase === 2) {
      // 瞄準 1 秒（50 幀，每幀 0.02 秒），用整數幀數判斷，不用浮點數取餘。
      state.phaseFrames += 1;
      if (state.phaseFrames >= 50) { state.phase = 3; state.phaseFrames = 0; }
    } else if (state.phase === 3) {
      // 每 0.5 秒（25 幀）射一球，共 3 球；自動模式內側目標每球 6 分。
      state.phaseFrames += 1;
      if (state.balls > 0 && state.phaseFrames >= 25) { state.balls -= 1; state.score += 6; state.phaseFrames = 0; }
      if (state.balls <= 0) state.phase = 4;
    }
    drawAuto();
    if (running && state.phase < 4) raf = requestAnimationFrame(step);
    else if (state.phase >= 4) running = false;
  }

  function resetState() {
    state.phase = 0; state.x = 60; state.y = 150; state.score = 0; state.balls = 0;
    state.frame = 0; state.phaseFrames = 0; state.angle = 0; state.speed = 0;
    state.codeTicks = 0; state.waypointIndex = 0;
    visual.path = []; visual.particles = []; visual.floats = []; visual.shots = [];
    visual.prevPhase = 0; visual.prevScore = 0; visual.prevBalls = 0; visual.flash = 0;
  }

  return {
    start() {
      running = true;
      state.codeMode = false;
      resetState();
      raf = requestAnimationFrame(step);
    },
    stop() { running = false; cancelAnimationFrame(raf); },
    codeReset() {
      running = false;
      cancelAnimationFrame(raf);
      resetState();
      state.codeMode = true;
      drawAuto();
      return codeSensors();
    },
    codeStep(output) {
      state.codeTicks += 1;
      state.frame += 1;
      if (state.waypointIndex < 2) {
        const throttle = clamp(output.fields.throttle || 0, -1, 1);
        const turn = clamp(output.fields.turn || 0, -1, 1);
        state.angle += turn * 0.06;
        state.speed = clamp(state.speed + throttle * 0.4 - state.speed * 0.06, -3, 3);
        state.x = clamp(state.x + Math.cos(state.angle) * state.speed, 30, VIEW_W - 30);
        state.y = clamp(state.y + Math.sin(state.angle) * state.speed, 30, VIEW_H - 30);
        visual.wheelAngle += state.speed * 0.25;
        const sensorsNow = codeSensors();
        if (sensorsNow.distance < 35) {
          if (state.waypointIndex === 0) {
            state.balls = 3; state.score += 5; state.phase = 1; state.waypointIndex = 1;
          } else {
            state.phase = 3; state.waypointIndex = 2; state.phaseFrames = 0; state.speed = 0;
          }
        }
      } else {
        // 射球階段：每 0.5 秒射一球，共 3 球，每球 +6 分。
        state.phaseFrames += 1;
        if (state.balls > 0 && state.phaseFrames >= 25) {
          state.balls -= 1; state.score += 6; state.phaseFrames = 0;
        }
        if (state.balls <= 0) state.phase = 4;
      }
      drawAuto();
      const sensors = codeSensors();
      if (state.phase >= 4) {
        return { sensors, done: true, success: true, detail: "自動模式完成，得分 " + state.score + " 分" };
      }
      if (state.codeTicks >= 750) {
        return { sensors, done: true, success: false, detail: "15 秒到，停在「" + phases[state.phase] + "」階段，得分 " + state.score + " 分" };
      }
      return { sensors, done: false, success: false, detail: "" };
    }
  };
}

// ---------- 2020 射手 ----------

function drawSpinWheel(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#6b7280";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(rot);
  ctx.strokeStyle = "#d1d5db";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-r + 2, 0);
    ctx.lineTo(r - 2, 0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = "#f5a623";
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
}

// 側視內外目標：外圈紅、內圈橘、中心黃，帶球網紋路。
function drawSideGoal(ctx, x, y) {
  ctx.save();
  ctx.shadowColor = "rgba(239, 68, 68, 0.9)";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = radialGradient(ctx, x - 6, y - 6, 2, x, y, 14, [[0, "#fef3c7"], [1, "#fbbf24"]]);
  ctx.beginPath();
  ctx.arc(x, y, 14, 0, Math.PI * 2);
  ctx.fill();
  // 球網紋路
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 18, y); ctx.lineTo(x + 18, y);
  ctx.moveTo(x, y - 18); ctx.lineTo(x, y + 18);
  ctx.stroke();
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("內側", x, y + 46);
}

// 射手側視場景：發射機構、旋轉飛輪、料斗、右側內外目標。
function drawShooterScene(ctx, state, visual, ready) {
  ctx.fillStyle = linearGradient(ctx, 0, 0, 0, VIEW_H, [[0, "#0b1220"], [0.6, "#111827"], [1, "#1f2937"]]);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 地板
  ctx.fillStyle = linearGradient(ctx, 0, 232, 0, VIEW_H, [[0, "#374151"], [1, "#1f2937"]]);
  ctx.fillRect(0, 232, VIEW_W, VIEW_H - 232);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.beginPath();
  ctx.moveTo(0, 232);
  ctx.lineTo(VIEW_W, 232);
  ctx.stroke();
  // 右側牆面與目標
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fillRect(VIEW_W - 40, 0, 40, VIEW_H);
  drawSideGoal(ctx, VIEW_W - 60, 80);
  // 料斗（待發射的球）
  const remaining = 3 - state.shots;
  for (let i = 0; i < remaining; i++) {
    drawPowerCell(ctx, 48, 216 - i * 20, 8);
  }
  // 發射機構底座
  ctx.fillStyle = linearGradient(ctx, 60, 190, 110, 235, [[0, "#4b5563"], [1, "#1f2937"]]);
  roundRectPath(ctx, 58, 196, 52, 38, 6);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  roundRectPath(ctx, 58, 196, 52, 38, 6);
  ctx.stroke();
  // 旋轉飛輪（兩個）
  drawSpinWheel(ctx, 76, 188, 13, visual.rot);
  drawSpinWheel(ctx, 98, 182, 13, -visual.rot);
  // 就緒指示燈
  ctx.save();
  if (ready) { ctx.shadowColor = "#22c55e"; ctx.shadowBlur = 12; }
  ctx.fillStyle = ready ? "#22c55e" : "#f59e0b";
  ctx.beginPath();
  ctx.arc(64, 204, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // 飛行中的球：軌跡拖尾＋本體
  for (let i = 0; i < state.flying.length; i++) {
    const ball = state.flying[i];
    for (let j = 0; j < ball.trail.length; j++) {
      const p = ball.trail[j];
      ctx.globalAlpha = (j / ball.trail.length) * 0.4;
      ctx.fillStyle = "#ffd54f";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawPowerCell(ctx, ball.x, ball.y, 8);
  }
  drawParticles(ctx, visual.particles);
  drawFloatTexts(ctx, visual.floats);
}

// 2020 射手：飛輪加速到 3500 RPM 後射球，命中內側目標得 3 分。
export function createShooterSim(canvas: HTMLCanvasElement, statusEl: HTMLElement | null): SimulationHandle {
  const ctx = canvas.getContext("2d");
  const fit = makeFitter(canvas, ctx);
  const state = { rpm: 0, target: 3500, score: 0, shots: 0, balls: [0, 0, 0], flying: [], ticks: 0, codeTicks: 0, cooldown: 0 };
  const visual = { particles: [], floats: [], rot: 0, prevScore: 0 };
  let running = false;
  let raf = 0;
  let last = 0;

  function updateFlying() {
    state.flying = state.flying.filter((ball) => {
      ball.vy += 0.1;
      ball.x += ball.vx;
      ball.y += ball.vy;
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 14) ball.trail.shift();
      if (ball.x >= VIEW_W - 60 && Math.abs(ball.y - 80) < 30) {
        state.score += 3;
        return false;
      }
      return ball.x < VIEW_W && ball.y > 0;
    });
  }

  function draw() {
    const ready = Math.abs(state.rpm - state.target) <= 50;
    visual.rot += (state.rpm / 6000) * 0.35;
    if (state.score > visual.prevScore) {
      burst(visual.particles, VIEW_W - 60, 80, "#fde047", 18);
      burst(visual.particles, VIEW_W - 60, 80, "#f97316", 12);
      visual.floats.push({ x: VIEW_W - 60, y: 48, text: "+3", life: 1 });
      visual.prevScore = state.score;
    }
    updateParticles(visual.particles);
    fit();
    drawShooterScene(ctx, state, visual, ready);
    drawHudBar(ctx, "飛輪 " + state.rpm.toFixed(0) + " RPM（目標 " + state.target + "）" + (ready ? "　就緒" : "　加速中") + "　已射 " + state.shots + " 球　得分 " + state.score);
    if (statusEl) statusEl.textContent = "飛輪 " + state.rpm.toFixed(0) + " RPM，已射 " + state.shots + " 球，得分 " + state.score + " 分";
    return ready;
  }

  function step(ts) {
    const dt = last ? clamp((ts - last) / 1000, 0.001, 0.05) : 0.02;
    last = ts;
    const next = simulateFlywheelStep(state, state.target, dt);
    state.rpm = next.rpm;
    const ready = Math.abs(state.rpm - state.target) <= 50;
    if (ready && state.shots < 3 && state.ticks % 30 === 0) {
      // 球以拋物線飛向內側目標（起點 80,200；初速 vx=6、vy=-5.6，每幀重力 +0.1），
      // 約 84 幀後抵達 x=580、y≈78，落在目標判定範圍內。
      state.flying.push({ x: 80, y: 200, vx: 6, vy: -5.6, trail: [] });
      state.shots += 1;
    }
    state.ticks += 1;
    updateFlying();
    draw();
    if (running) raf = requestAnimationFrame(step);
  }

  function resetState() {
    state.rpm = 0; state.score = 0; state.shots = 0; state.flying = [];
    state.ticks = 0; state.codeTicks = 0; state.cooldown = 0;
    visual.particles = []; visual.floats = []; visual.prevScore = 0;
  }

  return {
    start() { running = true; last = 0; resetState(); raf = requestAnimationFrame(step); },
    stop() { running = false; cancelAnimationFrame(raf); },
    codeReset() {
      running = false;
      cancelAnimationFrame(raf);
      resetState();
      draw();
      return { targetRpm: state.target, currentRpm: state.rpm, ballsRemaining: 3 - state.shots };
    },
    codeStep(output) {
      const voltage = clamp(output.value || 0, 0, 12);
      state.rpm = clamp(state.rpm + (voltage * 473 - state.rpm) * (1 - Math.exp(-0.02 / 0.35)), 0, 6000);
      if (state.cooldown > 0) state.cooldown -= 1;
      // 射球：轉速在目標 ±100 內命中，太慢打低、太快打高；射後轉速掉 500 RPM。
      if ((output.fields.shoot || 0) >= 1 && state.cooldown === 0 && state.shots < 3) {
        const err = state.rpm - state.target;
        const vy = Math.abs(err) <= 100 ? -5.6 : err < 0 ? -4.6 : -6.6;
        state.flying.push({ x: 80, y: 200, vx: 6, vy, trail: [] });
        state.shots += 1;
        state.rpm = Math.max(0, state.rpm - 500);
        state.cooldown = 50;
      }
      state.codeTicks += 1;
      updateFlying();
      draw();
      const sensors = { targetRpm: state.target, currentRpm: state.rpm, ballsRemaining: 3 - state.shots };
      if (state.score >= 9) {
        return { sensors, done: true, success: true, detail: "3 球全進內側目標，得分 9 分" };
      }
      if (state.shots >= 3 && state.flying.length === 0) {
        return { sensors, done: true, success: false, detail: "3 球射完，得分 " + state.score + " 分（射出瞬間轉速要在目標 ±100 RPM 內才命中）" };
      }
      if (state.codeTicks >= 1000) {
        return { sensors, done: true, success: false, detail: "20 秒到，得分 " + state.score + " 分，已射 " + state.shots + " 球" };
      }
      return { sensors, done: false, success: false, detail: "" };
    }
  };
}

// ---------- Limelight 瞄準 ----------

// Limelight 攝影機視角：暗角、刻度、準星、反光膠帶目標、鎖定動畫。
function drawCameraView(ctx, state, offsetPx, aligned, pulse) {
  ctx.fillStyle = "#05070a";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 細格
  ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40; x < VIEW_W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, VIEW_H); }
  for (let y = 40; y < VIEW_H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); }
  ctx.stroke();
  // 角度刻度（上方）
  const cx = VIEW_W / 2;
  ctx.fillStyle = "#64748b";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "center";
  ctx.strokeStyle = "rgba(148, 163, 184, 0.5)";
  let tick = 0;
  for (let d = -30; d <= 30; d += 5, tick++) {
    const x = cx + d * 6;
    const major = tick % 2 === 0;
    const len = major ? 10 : 5;
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, 12 + len);
    ctx.stroke();
    if (major) ctx.fillText(String(d) + "°", x, 34);
  }
  // 反光膠帶目標（兩條豎條）
  const tx = cx + offsetPx;
  const tapeY = 85;
  const tapeH = 80;
  ctx.save();
  ctx.shadowColor = "#22c55e";
  ctx.shadowBlur = aligned ? 24 : 12;
  ctx.fillStyle = radialGradient(ctx, tx, tapeY + tapeH / 2, 4, tx, tapeY + tapeH / 2, 60, [[0, "#86efac"], [1, "#16a34a"]]);
  roundRectPath(ctx, tx - 22, tapeY, 12, tapeH, 4);
  ctx.fill();
  roundRectPath(ctx, tx + 10, tapeY, 12, tapeH, 4);
  ctx.fill();
  ctx.restore();
  // 目標框（接近時出現）
  if (Math.abs(state.tx) < 10) {
    ctx.strokeStyle = aligned ? "#22c55e" : "rgba(34, 197, 94, 0.6)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(tx - 30, tapeY - 10, 60, tapeH + 20);
    ctx.setLineDash([]);
  }
  // 準星
  ctx.strokeStyle = "rgba(248, 250, 252, 0.85)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, 44);
  ctx.lineTo(cx, 200);
  ctx.moveTo(cx - 60, 122);
  ctx.lineTo(cx + 60, 122);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, 122, 26, 0, Math.PI * 2);
  ctx.stroke();
  // 四角取景框
  ctx.strokeStyle = "rgba(248, 250, 252, 0.6)";
  ctx.lineWidth = 2;
  const m = 14, L = 22;
  ctx.beginPath();
  ctx.moveTo(m, m + L); ctx.lineTo(m, m); ctx.lineTo(m + L, m);
  ctx.moveTo(VIEW_W - m - L, m); ctx.lineTo(VIEW_W - m, m); ctx.lineTo(VIEW_W - m, m + L);
  ctx.moveTo(VIEW_W - m, VIEW_H - m - L); ctx.lineTo(VIEW_W - m, VIEW_H - m); ctx.lineTo(VIEW_W - m - L, VIEW_H - m);
  ctx.moveTo(m + L, VIEW_H - m); ctx.lineTo(m, VIEW_H - m); ctx.lineTo(m, VIEW_H - m - L);
  ctx.stroke();
  // 暗角
  ctx.fillStyle = radialGradient(ctx, cx, 122, 80, cx, 122, 340, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.55)"]]);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 鎖定動畫
  if (aligned) {
    const rr = 34 + Math.sin(pulse) * 6;
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#22c55e";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, 122, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#4ade80";
    ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("已鎖定 LOCK", cx, 62);
  }
}

// Limelight 瞄準：tx 從初始偏移逐步趨近 0，顯示對準狀態。
export function createLimelightSim(canvas: HTMLCanvasElement, statusEl: HTMLElement | null): SimulationHandle {
  const ctx = canvas.getContext("2d");
  const fit = makeFitter(canvas, ctx);
  const state = { tx: 18, targetX: VIEW_W / 2, codeTicks: 0, alignedTicks: 0 };
  const visual = { pulse: 0 };
  let running = false;
  let raf = 0;

  function draw() {
    const offsetPx = state.tx * 6;
    const aligned = Math.abs(state.tx) < 1;
    visual.pulse += 0.15;
    fit();
    drawCameraView(ctx, state, offsetPx, aligned, visual.pulse);
    drawHudBar(ctx, "tx = " + state.tx.toFixed(1) + " 度　" + (aligned ? "已對準，可以射球" : "轉向瞄準中…"));
    if (statusEl) statusEl.textContent = "tx = " + state.tx.toFixed(1) + " 度" + (aligned ? "：已對準" : "：瞄準中");
    return aligned;
  }

  function step() {
    state.tx += (0 - state.tx) * 0.03;
    state.tx = clamp(state.tx, -30, 30);
    const aligned = draw();
    if (running && !aligned) raf = requestAnimationFrame(step);
    else if (aligned) running = false;
  }

  return {
    start() { running = true; state.tx = 18; raf = requestAnimationFrame(step); },
    stop() { running = false; cancelAnimationFrame(raf); },
    codeReset() {
      running = false;
      cancelAnimationFrame(raf);
      state.tx = 18; state.codeTicks = 0; state.alignedTicks = 0;
      draw();
      return { tx: state.tx };
    },
    codeStep(output) {
      const turn = clamp(output.value || 0, -1, 1);
      state.tx = clamp(state.tx - turn * 0.8, -30, 30);
      state.codeTicks += 1;
      const aligned = draw();
      state.alignedTicks = aligned ? state.alignedTicks + 1 : 0;
      const sensors = { tx: state.tx };
      if (state.alignedTicks >= 25) {
        return { sensors, done: true, success: true, detail: "已對準（tx = " + state.tx.toFixed(2) + " 度，穩定 0.5 秒）" };
      }
      if (state.codeTicks >= 500) {
        return { sensors, done: true, success: false, detail: "10 秒到，tx = " + state.tx.toFixed(1) + " 度，未穩定對準" };
      }
      return { sensors, done: false, success: false, detail: "" };
    }
  };
}

export function createSimulation(type: string, canvas: HTMLCanvasElement, statusEl: HTMLElement | null): SimulationHandle | null {
  if (type === "chassis") return createChassisSim(canvas);
  if (type === "flywheel") return createFlywheelSim(canvas, statusEl);
  if (type === "autonomous") return createAutonomousSim(canvas, statusEl);
  if (type === "shooter") return createShooterSim(canvas, statusEl);
  if (type === "limelight") return createLimelightSim(canvas, statusEl);
  return null;
}
