// 2D 模擬：Canvas 實作，共 5 種
// chassis（底盤駕駛）、flywheel（PID 飛輪）、autonomous（自動模式）、
// shooter（2020 射手）、limelight（Limelight 瞄準）。
// 數值皆經過夾取（clamp）與固定時間步進，避免數值失控。
// 飛輪模擬：目標 3500 RPM，穩定後收斂到約 3475 RPM（容許誤差內）。

export const SIMULATION_TYPES = ["chassis", "flywheel", "autonomous", "shooter", "limelight"];

export const SIMULATION_META = {
  chassis: { title: "底盤駕駛模擬", description: "用方向鍵駕駛機器人，W/S 前進後退、A/D 左右轉向。" },
  flywheel: { title: "PID 飛輪模擬", description: "設定目標轉速，觀察飛輪如何收斂。目標 3500 RPM 時會穩定在約 3475 RPM。" },
  autonomous: { title: "自動模式模擬", description: "自動流程：前進取球、移動到射擊點、射球得分。" },
  shooter: { title: "2020 射手模擬", description: "飛輪加速到目標轉速後射球，命中內側目標得 3 分。" },
  limelight: { title: "Limelight 瞄準模擬", description: "用 tx 水平偏移角驅動轉向，直到對準目標（tx 接近 0）。" }
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// 飛輪物理：固定時間步進 0.02 秒，一階響應，輸出夾取在 0~12 伏特。
// 前饋電壓（目標轉速 ÷ 每伏特轉速）加上比例修正，目標 3500 RPM 時穩態約 3476 RPM。
export function simulateFlywheelStep(state, targetRpm, dt) {
  const step = clamp(dt, 0.001, 0.05);
  const feedforward = targetRpm * 0.00309;
  const proportional = (targetRpm - state.rpm) * 0.002;
  const voltage = clamp(feedforward + proportional, 0, 12);
  const steadyRpm = voltage * 320;
  const next = state.rpm + (steadyRpm - state.rpm) * (1 - Math.exp(-step / 0.35));
  return { rpm: clamp(next, 0, 5000), voltage };
}

export function flywheelSettlesNearTarget(targetRpm = 3500, steps = 400) {
  let state = { rpm: 0 };
  for (let i = 0; i < steps; i++) {
    state = simulateFlywheelStep(state, targetRpm, 0.02);
  }
  return state.rpm;
}

function drawField(ctx, width, height) {
  ctx.fillStyle = "#1a2b1a";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#3a5a3a";
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.beginPath();
  ctx.moveTo(width / 2, 10);
  ctx.lineTo(width / 2, height - 10);
  ctx.stroke();
}

function drawRobot(ctx, x, y, angle, color = "#f5a623") {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.fillRect(-18, -14, 36, 28);
  ctx.fillStyle = "#222";
  ctx.fillRect(8, -10, 10, 20);
  ctx.restore();
}

function drawTarget(ctx, x, y, label) {
  ctx.fillStyle = "#e74c3c";
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + 4);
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
export function createChassisSim(canvas) {
  const ctx = canvas.getContext("2d");
  const state = { x: 120, y: 150, angle: 0, speed: 0, keys: {} };
  let running = false;
  let raf = 0;

  function step() {
    const turn = (state.keys["a"] ? -1 : 0) + (state.keys["d"] ? 1 : 0);
    const throttle = (state.keys["w"] ? 1 : 0) + (state.keys["s"] ? -1 : 0);
    state.angle += turn * 0.06;
    state.speed = clamp(state.speed + throttle * 0.4 - state.speed * 0.06, -3, 3);
    state.x = clamp(state.x + Math.cos(state.angle) * state.speed, 30, canvas.width - 30);
    state.y = clamp(state.y + Math.sin(state.angle) * state.speed, 30, canvas.height - 30);
    drawField(ctx, canvas.width, canvas.height);
    drawRobot(ctx, state.x, state.y, state.angle);
    ctx.fillStyle = "#fff";
    ctx.font = "13px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("方向鍵 W/A/S/D 駕駛，速度 " + state.speed.toFixed(1), 16, 28);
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
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      raf = requestAnimationFrame(step);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    }
  };
}

// PID 飛輪：目標轉速可調，顯示即時轉速與電壓，收斂後顯示就緒。
export function createFlywheelSim(canvas, statusEl) {
  const ctx = canvas.getContext("2d");
  const state = { rpm: 0, target: 3500, voltage: 0, time: 0, history: [] };
  let running = false;
  let raf = 0;
  let last = 0;

  function step(ts) {
    const dt = last ? clamp((ts - last) / 1000, 0.001, 0.05) : 0.02;
    last = ts;
    const next = simulateFlywheelStep(state, state.target, dt);
    state.rpm = next.rpm;
    state.voltage = next.voltage;
    state.time += dt;
    state.history.push(state.rpm);
    if (state.history.length > 200) state.history.shift();

    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#3a5a3a";
    ctx.strokeRect(30, 20, canvas.width - 60, 140);
    ctx.strokeStyle = "#f5a623";
    ctx.lineWidth = 2;
    ctx.beginPath();
    state.history.forEach((rpm, i) => {
      const x = 30 + (i / 200) * (canvas.width - 60);
      const y = 160 - clamp(rpm / 4000, 0, 1) * 140;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.strokeStyle = "#e74c3c";
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    const ty = 160 - clamp(state.target / 4000, 0, 1) * 140;
    ctx.moveTo(30, ty);
    ctx.lineTo(canvas.width - 30, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#fff";
    ctx.font = "14px sans-serif";
    ctx.textAlign = "left";
    const ready = Math.abs(state.rpm - state.target) <= 50;
    ctx.fillText("目標 " + state.target + " RPM　目前 " + state.rpm.toFixed(0) + " RPM　電壓 " + state.voltage.toFixed(1) + " V　" + (ready ? "就緒，可以射球" : "加速中…"), 16, 190);
    if (statusEl) statusEl.textContent = "目前 " + state.rpm.toFixed(0) + " RPM（目標 " + state.target + " RPM）" + (ready ? "：已就緒" : "：加速中");
    if (running) raf = requestAnimationFrame(step);
  }

  return {
    // 物理上限：12V × 320 RPM/V = 3840 RPM，目標超過上限沒有意義，直接夾取。
    setTarget(rpm) { state.target = clamp(rpm, 0, 3840); },
    start() { running = true; last = 0; raf = requestAnimationFrame(step); },
    stop() { running = false; cancelAnimationFrame(raf); }
  };
}

// 自動模式：依序執行前進、取球、移動、射球，跑完顯示得分。
export function createAutonomousSim(canvas, statusEl) {
  const ctx = canvas.getContext("2d");
  const state = { phase: 0, x: 60, y: 150, score: 0, balls: 0, frame: 0, phaseFrames: 0 };
  const phases = ["前進取球", "移動到射擊點", "瞄準", "射球得分", "完成"];
  let running = false;
  let raf = 0;

  function step() {
    state.frame += 1;
    if (state.phase === 0) {
      state.x = clamp(state.x + 2, 60, 200);
      if (state.x >= 200) { state.phase = 1; state.balls = 3; state.phaseFrames = 0; }
    } else if (state.phase === 1) {
      state.x = clamp(state.x + 2, 200, 380);
      state.y = clamp(state.y - 1, 60, 150);
      if (state.x >= 380) { state.phase = 2; state.phaseFrames = 0; }
    } else if (state.phase === 2) {
      // 瞄準 1 秒（50 幀，每幀 0.02 秒），用整數幀數判斷，不用浮點數取餘。
      state.phaseFrames += 1;
      if (state.phaseFrames >= 50) { state.phase = 3; state.phaseFrames = 0; }
    } else if (state.phase === 3) {
      // 每 0.5 秒（25 幀）射一球，共 3 球。
      state.phaseFrames += 1;
      if (state.balls > 0 && state.phaseFrames >= 25) { state.balls -= 1; state.score += 3; state.phaseFrames = 0; }
      if (state.balls <= 0) state.phase = 4;
    }
    drawField(ctx, canvas.width, canvas.height);
    drawTarget(ctx, canvas.width - 50, 60, "目標");
    drawRobot(ctx, state.x, state.y, 0);
    ctx.fillStyle = "#fff";
    ctx.font = "14px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("階段：" + phases[state.phase] + "　球數：" + state.balls + "　得分：" + state.score, 16, 28);
    if (statusEl) statusEl.textContent = "階段：" + phases[state.phase] + "，得分 " + state.score + " 分";
    if (running && state.phase < 4) raf = requestAnimationFrame(step);
    else if (state.phase >= 4) running = false;
  }

  return {
    start() { running = true; state.phase = 0; state.x = 60; state.y = 150; state.score = 0; state.balls = 0; state.frame = 0; state.phaseFrames = 0; raf = requestAnimationFrame(step); },
    stop() { running = false; cancelAnimationFrame(raf); }
  };
}

// 2020 射手：飛輪加速到 3500 RPM 後射球，命中內側目標得 3 分。
export function createShooterSim(canvas, statusEl) {
  const ctx = canvas.getContext("2d");
  const state = { rpm: 0, target: 3500, score: 0, shots: 0, balls: [0, 0, 0], flying: [], ticks: 0 };
  let running = false;
  let raf = 0;
  let last = 0;

  function step(ts) {
    const dt = last ? clamp((ts - last) / 1000, 0.001, 0.05) : 0.02;
    last = ts;
    const next = simulateFlywheelStep(state, state.target, dt);
    state.rpm = next.rpm;
    const ready = Math.abs(state.rpm - state.target) <= 50;
    if (ready && state.shots < 3 && state.ticks % 30 === 0) {
      // 球以拋物線飛向內側目標（起點 80,200；初速 vx=6、vy=-5.6，每幀重力 +0.1），
      // 約 84 幀後抵達 x=580、y≈78，落在目標判定範圍內。
      state.flying.push({ x: 80, y: 200, vx: 6, vy: -5.6 });
      state.shots += 1;
    }
    state.ticks += 1;
    state.flying = state.flying.filter((ball) => {
      ball.vy += 0.1;
      ball.x += ball.vx;
      ball.y += ball.vy;
      if (ball.x >= canvas.width - 60 && Math.abs(ball.y - 80) < 30) {
        state.score += 3;
        return false;
      }
      return ball.x < canvas.width && ball.y > 0;
    });

    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawTarget(ctx, canvas.width - 60, 80, "內側");
    ctx.fillStyle = "#f5a623";
    ctx.fillRect(60, 190, 40, 30);
    ctx.fillStyle = "#fff";
    ctx.font = "14px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("飛輪 " + state.rpm.toFixed(0) + " RPM（目標 " + state.target + "）" + (ready ? "　就緒" : "　加速中") + "　已射 " + state.shots + " 球　得分 " + state.score, 16, 250);
    state.flying.forEach((ball) => {
      ctx.fillStyle = "#ffd54f";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 8, 0, Math.PI * 2);
      ctx.fill();
    });
    if (statusEl) statusEl.textContent = "飛輪 " + state.rpm.toFixed(0) + " RPM，已射 " + state.shots + " 球，得分 " + state.score + " 分";
    if (running) raf = requestAnimationFrame(step);
  }

  return {
    start() { running = true; last = 0; state.rpm = 0; state.score = 0; state.shots = 0; state.flying = []; state.ticks = 0; raf = requestAnimationFrame(step); },
    stop() { running = false; cancelAnimationFrame(raf); }
  };
}

// Limelight 瞄準：tx 從初始偏移逐步趨近 0，顯示對準狀態。
export function createLimelightSim(canvas, statusEl) {
  const ctx = canvas.getContext("2d");
  const state = { tx: 18, targetX: canvas.width / 2 };
  let running = false;
  let raf = 0;

  function step() {
    state.tx += (0 - state.tx) * 0.03;
    state.tx = clamp(state.tx, -30, 30);
    const offsetPx = state.tx * 6;
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#3a5a3a";
    ctx.strokeRect(40, 40, canvas.width - 80, 160);
    ctx.strokeStyle = "#e74c3c";
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 40);
    ctx.lineTo(canvas.width / 2, 200);
    ctx.stroke();
    ctx.fillStyle = "#2ecc71";
    ctx.beginPath();
    ctx.arc(canvas.width / 2 + offsetPx, 120, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "14px sans-serif";
    ctx.textAlign = "left";
    const aligned = Math.abs(state.tx) < 1;
    ctx.fillText("tx = " + state.tx.toFixed(1) + " 度　" + (aligned ? "已對準，可以射球" : "轉向瞄準中…"), 16, 230);
    if (statusEl) statusEl.textContent = "tx = " + state.tx.toFixed(1) + " 度" + (aligned ? "：已對準" : "：瞄準中");
    if (running && !aligned) raf = requestAnimationFrame(step);
    else if (aligned) running = false;
  }

  return {
    start() { running = true; state.tx = 18; raf = requestAnimationFrame(step); },
    stop() { running = false; cancelAnimationFrame(raf); }
  };
}

export function createSimulation(type, canvas, statusEl) {
  if (type === "chassis") return createChassisSim(canvas);
  if (type === "flywheel") return createFlywheelSim(canvas, statusEl);
  if (type === "autonomous") return createAutonomousSim(canvas, statusEl);
  if (type === "shooter") return createShooterSim(canvas, statusEl);
  if (type === "limelight") return createLimelightSim(canvas, statusEl);
  return null;
}
