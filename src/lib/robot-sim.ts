import { getActiveEngineConfig } from "./engine-config.ts";
// 實戰主線機器人課程模擬引擎（課 6-20 共用介面，本檔含課 6-20 全部 task）。
//
// 設計原則：
// - 純邏輯、無 DOM 依賴：draw(ctx: any, w, h) 只用 canvas 2D 基本 API，
//   因此本檔可被 Node 直接載入測試（Node >= 22.18 型別剝離，見
//   scripts/test-robot-course.mjs 檔頭），也可進前端 bundle。
// - 參考解不在本檔（放 scripts/robot-reference.mjs），避免進 UI bundle。
// - tick 固定 20ms；學員寫 WPILib 風格子系統 periodic()，伺服器模式真編譯、
//   瀏覽器備援（src/lib/harness-fallback.ts）把裝置輸出映射成 outputFields
//   傳給 step()。本檔 starter/sensorNames/outputFields 是內部物理映射與
//   測試夾具，學員看到的 starter 來自 server/harness/starters（單一來源）。
// - 物理簡化但行為真實：馬達一階慣性（時間常數）、左右馬達小偏差、
//   轉向角速度上限、斜坡擾動（課 10）等，皆寫明於各課 apiDoc/goal。
// - 方向慣例：學員介面照真 WPILib（gyro 逆時針正、arcadeDrive zRotation
//   正值向左、Xbox getLeftY 上推為負、tx 正值目標在右邊、Dashboard
//   HeadingError 正值目標在左邊）；本檔內部物理仍用舊慣例（turn 順時針正、
//   headingError 目標在右邊為正、gyroDeg 順時針正），換算在 harness-fallback。

export const ROBOT_TICK_SEC = 0.02;

export interface RobotTask {
  lessonId: string;
  goal: string; // 驗收條件（顯示）
  apiDoc: string[]; // 子系統 API 說明（繁中，含常數與方向慣例）
  sensorNames: string[]; // 內部物理感測名稱（備援映射用）
  outputFields: string[]; // 內部物理輸出欄位（備援映射用）
  starter: string; // 內部測試夾具（舊 calculate 骨架）；學員 starter 見 harness-starters
  hint: string;
  timeoutSec: number;
  create(): RobotSimState;
}

export interface RobotStepResult {
  done: boolean;
  passed: boolean;
  message: string;
  metrics?: Record<string, number>;
}

export interface RobotSimState {
  sensors(): Record<string, number>;
  step(output: Record<string, number>): RobotStepResult;
  draw(ctx: any, w: number, h: number): void;
  statusText(): string;
}

// ---------- 共用工具（後續批次課 11-20 沿用） ----------

export function clampValue(value: number, min: number, max: number): number {
  if (!isFinite(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

// 角度正規化到 (-180, 180]。
export function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

function out(output: Record<string, number>, field: string, min: number, max: number): number {
  return clampValue(output ? output[field] : 0, min, max);
}

// 差速底盤物理：左右輪速一階響應（慣性），含馬達偏差係數。
// heading 為弧度，0 = 向東（畫面右），正值順時針（畫面 y 向下時視覺順時針）。
interface DriveState {
  x: number;
  y: number;
  heading: number;
  vLeft: number;
  vRight: number;
  wheelAngle: number;
}

function makeDrive(x: number, y: number): DriveState {
  return { x, y, heading: 0, vLeft: 0, vRight: 0, wheelAngle: 0 };
}

const DRIVE_MAX_SPEED = 3.0; // m/s（power = 1 的穩態輪速）
const DRIVE_TAU = 0.25; // 馬達/底盤時間常數（秒）
const DRIVE_TRACK = 0.6; // 輪距（m）
const DRIVE_MAX_OMEGA = 2.5; // 角速度上限（rad/s）

function stepDrive(
  d: DriveState,
  leftPower: number,
  rightPower: number,
  leftBias: number,
  rightBias: number
): { speed: number; omega: number } {
  const k = 1 - Math.exp(-ROBOT_TICK_SEC / DRIVE_TAU);
  d.vLeft += (leftPower * DRIVE_MAX_SPEED * leftBias - d.vLeft) * k;
  d.vRight += (rightPower * DRIVE_MAX_SPEED * rightBias - d.vRight) * k;
  const speed = (d.vLeft + d.vRight) / 2;
  // 向右轉（順時針）為正：左輪比右輪快時順時針轉。
  const omega = clampValue((d.vLeft - d.vRight) / DRIVE_TRACK, -DRIVE_MAX_OMEGA, DRIVE_MAX_OMEGA);
  d.heading += omega * ROBOT_TICK_SEC;
  d.x += Math.cos(d.heading) * speed * ROBOT_TICK_SEC;
  d.y += Math.sin(d.heading) * speed * ROBOT_TICK_SEC;
  d.wheelAngle += speed * ROBOT_TICK_SEC * 4;
  return { speed, omega };
}

// ---------- 共用繪圖（深色場地、藍隊機器人、橘色目標） ----------

function drawField(ctx: any, w: number, h: number): void {
  ctx.fillStyle = "#16261a";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40; x < w; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 40; y < h; y += 40) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, w - 16, h - 16);
}

function drawHud(ctx: any, w: number, h: number, text: string): void {
  ctx.fillStyle = "rgba(2, 6, 23, 0.80)";
  ctx.fillRect(0, h - 26, w, 26);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "13px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(text, 12, h - 8);
}

// 俯視機器人：藍色保險桿、深色底盤、橘色車頭指示。angle 弧度，0 向右、正值順時針。
function drawRobotTop(ctx: any, x: number, y: number, angle: number, size: number): void {
  const s = size;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.beginPath();
  ctx.ellipse(3, 5, s * 0.62, s * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(angle);
  ctx.fillStyle = "#2563eb";
  ctx.fillRect(-s / 2, -s * 0.38, s, s * 0.76);
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(-s / 2 + 3, -s * 0.38 + 3, s - 6, s * 0.76 - 6);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 1;
  ctx.strokeRect(-s / 2 + 3, -s * 0.38 + 3, s - 6, s * 0.76 - 6);
  // 輪子
  ctx.fillStyle = "#0a0a0a";
  const wx = s * 0.3;
  const wy = s * 0.34;
  ctx.fillRect(-wx - 5, -wy - 3, 10, 6);
  ctx.fillRect(wx - 5, -wy - 3, 10, 6);
  ctx.fillRect(-wx - 5, wy - 3, 10, 6);
  ctx.fillRect(wx - 5, wy - 3, 10, 6);
  // 車頭指示
  ctx.fillStyle = "#f5a623";
  ctx.beginPath();
  ctx.moveTo(s / 2 - 2, 0);
  ctx.lineTo(s / 2 - 12, -6);
  ctx.lineTo(s / 2 - 12, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTargetRing(ctx: any, x: number, y: number, r: number, label: string, done: boolean): void {
  ctx.save();
  ctx.strokeStyle = done ? "#22c55e" : "#f97316";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = done ? "#86efac" : "#fdba74";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y - r - 6);
  ctx.restore();
}

// 世界座標（公尺）→ 畫面座標的線性映射，保留底部 HUD 空間。
function makeMapper(w: number, h: number, minX: number, maxX: number, minY: number, maxY: number) {
  const padX = 30;
  const top = 24;
  const bottom = h - 40;
  const sx = (w - padX * 2) / (maxX - minX);
  const sy = (bottom - top) / (maxY - minY);
  const s = Math.min(sx, sy);
  const ox = padX + ((w - padX * 2) - s * (maxX - minX)) / 2;
  const oy = top + ((bottom - top) - s * (maxY - minY)) / 2;
  return {
    px: (x: number) => ox + (x - minX) * s,
    py: (y: number) => oy + (y - minY) * s,
    scale: s
  };
}

// ---------- 課 6：馬達控制器（wpilib-2） ----------
// 直行 3m 停在 ±0.15m。左右馬達有 ±0.5% 小偏差，同輸出會微微偏航，
// 但驗收只看前進方向距離（distanceToTarget = 3 - x），學員專注在
// 「給多少 power、何時減速停下」與慣性滑行。

const L6_TARGET_M = 3;
const L6_TOL_M = 0.15;

const lesson6: RobotTask = {
  lessonId: "wpilib-2",
  goal: "讓機器人直行 3 公尺，停在目標線 ±0.15 公尺內並穩定停下（限時 10 秒）。衝出練習區（超過 5m 或倒退超過 1m）直接失敗。",
  apiDoc: [
    "DriveSubsystem.periodic() 每 20ms 被呼叫一次；目標距離由 SmartDashboard.getNumber(\"TargetDistance\", 3) 讀取（3 公尺）",
    "encoder.getDistance() 已走公尺、encoder.getRate() 速度 m/s（starter 已 setDistancePerPulse 換算）",
    "輸出：leftMotor.set(power) / rightMotor.set(power)（-1~1，正值向前，1 約穩態 3 m/s）；右馬達須 setInverted(true)（starter 建構子已做）；WPILib 2022 起 DifferentialDrive 不再自動反轉右側（舊版預設反轉），反轉須自己在馬達上設定",
    "馬達有慣性：power 歸零後還會滑行；左右馬達有約 ±0.5% 小偏差，同輸出會微微偏航（本課驗收只看前進距離）",
    "驗收：停在目標 ±0.15 公尺內且速度 < 0.08 m/s 持續 0.5 秒；衝出 -1..5m 失敗"
  ],
  sensorNames: ["distanceToTarget", "speed"],
  outputFields: ["leftPower", "rightPower"],
  starter: `// 任務：直行 3 公尺，停在目標線 ±0.15 公尺內
double leftPower = 0;
double rightPower = 0;

double calculate(double distanceToTarget, double speed) {
  // TODO 1：依 distanceToTarget 決定 power 大小（越接近目標越小，避免衝過頭）
  // TODO 2：考慮 speed 與慣性滑行，適時減速；左右給相同輸出保持直行
  // TODO 3：把 power 夾在 -1～1 之間，寫入 leftPower 與 rightPower
  return 0;
}`,
  hint: "方向：輸出隨距離誤差縮小而減小（比例控制），再用速度項提前煞車抵銷慣性滑行；增益量級讓遠處接近滿輸出、近目標明顯收小，左右給相同輸出。一直給固定 power 不停，會衝出練習區失敗。",
  timeoutSec: 10,
  create(): RobotSimState {
    const d = makeDrive(0, 0);
    let speed = 0;
    let ticks = 0;
    let settleTicks = 0;
    const timeoutTicks = Math.round(lesson6.timeoutSec / ROBOT_TICK_SEC);
    const status = () =>
      "距離目標 " + (L6_TARGET_M - d.x).toFixed(2) + " m　速度 " + speed.toFixed(2) +
      " m/s　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson6.timeoutSec + " s";
    return {
      sensors() {
        return { distanceToTarget: L6_TARGET_M - d.x, speed };
      },
      step(output) {
        const left = out(output, "leftPower", -1, 1);
        const right = out(output, "rightPower", -1, 1);
        speed = stepDrive(d, left, right, 0.995, 1.005).speed;
        ticks += 1;
        const err = L6_TARGET_M - d.x;
        settleTicks = Math.abs(err) <= L6_TOL_M && Math.abs(speed) < 0.08 ? settleTicks + 1 : 0;
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, error: err, position: d.x };
        if (settleTicks >= 25) {
          return { done: true, passed: true, message: "停在目標線 " + Math.abs(err).toFixed(2) + " 公尺內，馬達控制成功！", metrics };
        }
        if (d.x > 5 || d.x < -1) {
          return { done: true, passed: false, message: "衝出練習區（位置 " + d.x.toFixed(2) + " m）——接近目標要減速並適時停下。", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "10 秒到，離目標還有 " + err.toFixed(2) + " 公尺，未穩定停在 ±0.15 公尺內。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const m = makeMapper(w, h, -0.6, 5.2, -1.4, 1.4);
        // 目標帶 ±0.15m 與目標線
        ctx.fillStyle = "rgba(249, 115, 22, 0.20)";
        ctx.fillRect(m.px(L6_TARGET_M - L6_TOL_M), m.py(-1.1), L6_TOL_M * 2 * m.scale, 2.2 * m.scale);
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(m.px(L6_TARGET_M), m.py(-1.1));
        ctx.lineTo(m.px(L6_TARGET_M), m.py(1.1));
        ctx.stroke();
        ctx.fillStyle = "#fdba74";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("目標 3m", m.px(L6_TARGET_M), m.py(-1.1) - 6);
        // 起始線
        ctx.strokeStyle = "rgba(226, 232, 240, 0.5)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.px(0), m.py(-1.1));
        ctx.lineTo(m.px(0), m.py(1.1));
        ctx.stroke();
        drawRobotTop(ctx, m.px(d.x), m.py(d.y), d.heading, 42);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 7：搖桿與 Arcade Drive（wpilib-3） ----------
// 模擬扮演駕駛：依目前路徑點產生 joyY/joyX（含小抖動，死區才有意義），
// 學員做 arcade 混控把搖桿值換成左右 power，依序到 3 個路徑點。

const L7_WAYPOINTS = [
  { x: 2.0, y: 0 },
  { x: 3.5, y: 1.5 },
  { x: 5.0, y: 0 }
];
const L7_REACH_M = 0.35;

const lesson7: RobotTask = {
  lessonId: "wpilib-3",
  goal: "寫 Arcade Drive 混控：模擬駕駛會推 Xbox 搖桿依序前往 3 個路徑點，你用 DifferentialDrive.arcadeDrive 把搖桿值換成左右馬達輸出，依序進入每個路徑點 0.35 公尺內（限時 25 秒）。",
  apiDoc: [
    "DriveSubsystem.periodic() 每 20ms 被呼叫一次；模擬駕駛推 XboxController(0) 依序前往 3 個路徑點，你寫混控",
    "真 WPILib 慣例：controller.getLeftY() 上推為負值（前進量 = -getLeftY()）、getRightX() 右推為正值；搖桿有約 ±0.04 抖動，記得 MathUtil.applyDeadband 死區",
    "drive.arcadeDrive(xSpeed, zRotation, squareInputs)：zRotation 正值逆時針（向左轉），想向右轉要給負值；兩參數版本預設 squareInputs=true",
    "輔助資訊：SmartDashboard 的 Distance（到目前路徑點距離 m）、HeadingError（夾角，正值路徑點在左邊/逆時針）、WaypointIndex",
    "驗收：依序進入 3 個路徑點 0.35 公尺內（限時 25 秒）"
  ],
  sensorNames: ["joyY", "joyX", "distance", "headingError"],
  outputFields: ["leftPower", "rightPower"],
  starter: `// 任務：Arcade Drive 混控，依序到 3 個路徑點
double leftPower = 0;
double rightPower = 0;

double calculate(double joyY, double joyX, double distance, double headingError) {
  // TODO 1：死區——|joyY|、|joyX| 小於約 0.05 時視為 0，避免搖桿抖動讓車亂動
  // TODO 2：混控——想向右轉（joyX 正）時哪一邊輪子要比較快？
  // TODO 3：正規化——左右任一超過 1 時，兩邊同除以較大者，再寫入欄位
  return 0;
}`,
  hint: "方向：先把搖桿值套小死區濾掉抖動，再想清楚符號——上推是負值所以前進量要取負，右轉量傳進 arcadeDrive 時符號與 zRotation 相反（z 正值向左）。符號寫反會越轉越偏，永遠到不了路徑點。",
  timeoutSec: 25,
  create(): RobotSimState {
    const d = makeDrive(0, 0);
    let ticks = 0;
    let wpIndex = 0;
    const timeoutTicks = Math.round(lesson7.timeoutSec / ROBOT_TICK_SEC);
    // 模擬駕駛：看著目前路徑點推搖桿（比例式），加固定相位小抖動模擬手抖。
    const driver = () => {
      const wp = L7_WAYPOINTS[Math.min(wpIndex, L7_WAYPOINTS.length - 1)];
      const dx = wp.x - d.x;
      const dy = wp.y - d.y;
      const distance = Math.hypot(dx, dy);
      const headingError = normalizeDeg(((Math.atan2(dy, dx) - d.heading) * 180) / Math.PI);
      let joyY = clampValue(distance / 2.0, 0, 0.8);
      // 夾角大時駕駛會先放慢前進、先轉向
      joyY *= clampValue(Math.cos((headingError * Math.PI) / 180), 0.1, 1);
      let joyX = clampValue(headingError * 0.015, -0.6, 0.6);
      const jitter = Math.sin(ticks * 0.9) * 0.04;
      joyY = clampValue(joyY + jitter, -1, 1);
      joyX = clampValue(joyX + Math.cos(ticks * 1.1) * 0.04, -1, 1);
      return { joyY, joyX, distance, headingError };
    };
    const status = () =>
      "路徑點 " + Math.min(wpIndex + 1, 3) + " / 3　距離 " + driver().distance.toFixed(2) +
      " m　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson7.timeoutSec + " s";
    return {
      sensors() {
        const s = driver();
        return { joyY: s.joyY, joyX: s.joyX, distance: s.distance, headingError: s.headingError };
      },
      step(output) {
        const left = out(output, "leftPower", -1, 1);
        const right = out(output, "rightPower", -1, 1);
        stepDrive(d, left, right, 0.99, 1.01);
        ticks += 1;
        const wp = L7_WAYPOINTS[wpIndex];
        if (wp && Math.hypot(wp.x - d.x, wp.y - d.y) <= L7_REACH_M) wpIndex += 1;
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, waypointsReached: wpIndex };
        if (wpIndex >= L7_WAYPOINTS.length) {
          return { done: true, passed: true, message: "3 個路徑點全部到達，Arcade Drive 混控正確！", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "25 秒到，只到達 " + wpIndex + " / 3 個路徑點——檢查混控符號（右轉時左輪要比較快）。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const m = makeMapper(w, h, -0.6, 5.8, -1.8, 2.4);
        // 路徑
        ctx.strokeStyle = "rgba(245, 166, 35, 0.45)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(m.px(0), m.py(0));
        for (const wp of L7_WAYPOINTS) ctx.lineTo(m.px(wp.x), m.py(wp.y));
        ctx.stroke();
        ctx.setLineDash([]);
        L7_WAYPOINTS.forEach((wp, i) => {
          drawTargetRing(ctx, m.px(wp.x), m.py(wp.y), L7_REACH_M * m.scale,
            "路徑點 " + (i + 1), i < wpIndex);
        });
        drawRobotTop(ctx, m.px(d.x), m.py(d.y), d.heading, 42);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 8：編碼器（sensors-1） ----------
// 只給 encoderTicks，學員自己換算公尺。常數寫在 apiDoc。

const L8_TARGET_M = 2.5;
const L8_TOL_M = 0.05;
export const ENCODER_TICKS_PER_REV = 2048;
export const WHEEL_DIAMETER_M = 0.1524; // 6 吋輪
export const GEAR_RATIO = 8.45; // 馬達轉 8.45 圈，輪子轉 1 圈
export const METERS_PER_TICK =
  (Math.PI * WHEEL_DIAMETER_M) / (ENCODER_TICKS_PER_REV * GEAR_RATIO);

const lesson8: RobotTask = {
  lessonId: "sensors-1",
  goal: "只用編碼器 tick 數控制：開 2.5 公尺，停在 ±0.05 公尺內並穩定停下（限時 12 秒）。衝出練習區（超過 4m 或倒退超過 0.5m）直接失敗。",
  apiDoc: [
    "DriveSubsystem.periodic() 每 20ms 被呼叫一次；目標距離 SmartDashboard.getNumber(\"TargetDistance\", 2.5)",
    "encoder.get() 累計 tick（向前為正）；常數：2048 tick/馬達轉、輪徑 0.1524 m（6 吋）、齒輪比 8.45，輪子一圈走 Math.PI * 0.1524 公尺",
    "輸出：leftMotor.set(power) / rightMotor.set(power)（-1~1，正值向前，1 約穩態 3 m/s，有慣性滑行）；右馬達須 setInverted(true)",
    "驗收：實際位置離 2.5m ≤ 0.05m 且速度 < 0.05 m/s 持續 0.5 秒；衝出 -0.5..4m 失敗"
  ],
  sensorNames: ["encoderTicks", "targetMeters"],
  outputFields: ["power"],
  starter: `// 任務：用編碼器 tick 換算距離，開 2.5 公尺停在 ±0.05 公尺內
double power = 0;

double calculate(double encoderTicks, double targetMeters) {
  // TODO 1：把 encoderTicks 換算成已走公尺數
  //         常數：2048 tick/轉、輪徑 0.1524 m、齒輪比 8.45
  //         提示：輪子一圈走 Math.PI * 0.1524 公尺，馬達要轉 8.45 圈
  // TODO 2：誤差 = targetMeters - 已走距離，依誤差給 power（越接近越小）
  // TODO 3：power 夾在 -1～1 後寫入欄位
  return 0;
}`,
  hint: "方向：依 apiDoc 常數把 tick 換算成公尺（別漏齒輪比，總 tick 量級是數萬），再用距離誤差比例給 power、接近目標減速。忘記除齒輪比會以為走很遠、提早停在離目標很遠處。",
  timeoutSec: 12,
  create(): RobotSimState {
    let x = 0;
    let v = 0;
    let ticks = 0;
    let settleTicks = 0;
    const timeoutTicks = Math.round(lesson8.timeoutSec / ROBOT_TICK_SEC);
    const status = () =>
      "編碼器 " + Math.round(x / METERS_PER_TICK) + " tick　位置 " + x.toFixed(2) +
      " / " + L8_TARGET_M + " m　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson8.timeoutSec + " s";
    return {
      sensors() {
        return { encoderTicks: Math.round(x / METERS_PER_TICK), targetMeters: L8_TARGET_M };
      },
      step(output) {
        const power = out(output, "power", -1, 1);
        const k = 1 - Math.exp(-ROBOT_TICK_SEC / 0.3);
        v += (power * DRIVE_MAX_SPEED - v) * k;
        x += v * ROBOT_TICK_SEC;
        ticks += 1;
        const err = L8_TARGET_M - x;
        settleTicks = Math.abs(err) <= L8_TOL_M && Math.abs(v) < 0.05 ? settleTicks + 1 : 0;
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, error: err, position: x, encoderTicks: Math.round(x / METERS_PER_TICK) };
        if (settleTicks >= 25) {
          return { done: true, passed: true, message: "停在 " + x.toFixed(2) + " 公尺（誤差 " + Math.abs(err).toFixed(3) + " m），編碼器換算正確！", metrics };
        }
        if (x > 4 || x < -0.5) {
          return { done: true, passed: false, message: "衝出練習區（位置 " + x.toFixed(2) + " m）——檢查換算與減速。", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "12 秒到，停在 " + x.toFixed(2) + " 公尺，離目標 " + err.toFixed(2) + " 公尺——常見原因是換算漏了齒輪比 8.45。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const m = makeMapper(w, h, -0.6, 4.4, -1.2, 1.2);
        ctx.fillStyle = "rgba(249, 115, 22, 0.20)";
        ctx.fillRect(m.px(L8_TARGET_M - L8_TOL_M), m.py(-0.9), L8_TOL_M * 2 * m.scale, 1.8 * m.scale);
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(m.px(L8_TARGET_M), m.py(-0.9));
        ctx.lineTo(m.px(L8_TARGET_M), m.py(0.9));
        ctx.stroke();
        ctx.fillStyle = "#fdba74";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("目標 2.5m", m.px(L8_TARGET_M), m.py(-0.9) - 6);
        // 距離刻度
        ctx.fillStyle = "rgba(226, 232, 240, 0.7)";
        ctx.font = "10px sans-serif";
        for (let gx = 0; gx <= 4; gx += 0.5) {
          ctx.fillText(gx.toFixed(1), m.px(gx), m.py(0.95));
        }
        drawRobotTop(ctx, m.px(x), m.py(0), 0, 42);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 9：陀螺儀（sensors-3） ----------
// 起始 -170 度、目標 170 度：最短路徑是向左轉 20 度（跨過 ±180 邊界），
// 必須把誤差正規化；沒正規化會向右繞 340 度，總轉角超限失敗。

const L9_START_DEG = -170;
const L9_TARGET_DEG = 170;
const L9_TOL_DEG = 2;
const L9_MAX_TOTAL_ROT_DEG = 60;

const lesson9: RobotTask = {
  lessonId: "sensors-3",
  goal: "用陀螺儀轉向：起始角度 170 度（逆時針為正），轉到 -170 度（±2 度）並穩定 0.5 秒（限時 10 秒）。必須走最短路徑（逆時針 20 度）：總轉角超過 60 度直接失敗（繞遠路不算過）。",
  apiDoc: [
    "DriveSubsystem.periodic() 每 20ms 被呼叫一次；起始角度 170 度，目標 SmartDashboard.getNumber(\"TargetAngle\", -170)",
    "真 WPILib 慣例：gyro.getAngle()（ADIS16470_IMU）逆時針為正，範圍 -180~180（轉過 180 會跳到 -180）；gyro.getRate() 角速度（逆時針正）",
    "drive.arcadeDrive(0, zRotation, false)：zRotation 正值逆時針（向左轉），1 約 120 度/秒，有慣性",
    "關鍵：誤差 = 目標 - 目前角度 可能算出 -340 度，但最短路徑是逆時針 20 度；誤差先正規化到 -180~180（while 加減 360 或 MathUtil.inputModulus）",
    "驗收：|正規化誤差| ≤ 2 度持續 0.5 秒，且總轉角 ≤ 60 度（繞遠路失敗）"
  ],
  sensorNames: ["gyroDeg", "targetDeg"],
  outputFields: ["turn"],
  starter: `// 任務：轉到目標角度，走最短路徑（逆時針／向左 20 度，不要繞 340 度）
double turn = 0;

double calculate(double gyroDeg, double targetDeg) {
  // TODO 1：誤差 error = targetDeg - gyroDeg
  // TODO 2：把 error 正規化到 -180～180（用 while 迴圈加減 360）
  // TODO 3：turn 依 error 比例計算並與 error 同號（error 負值＝逆時針／向左轉），夾在 -1～1 寫入欄位
  return 0;
}`,
  hint: "方向：先把角度誤差正規化到 ±180 內（加減一整圈），再依誤差比例給轉向輸出、接近目標收小。沒正規化會繞一大圈，總轉角超限失敗。",
  timeoutSec: 10,
  create(): RobotSimState {
    let gyroDeg = L9_START_DEG;
    let omega = 0; // 度/秒
    let totalRot = 0;
    let ticks = 0;
    let settleTicks = 0;
    const timeoutTicks = Math.round(lesson9.timeoutSec / ROBOT_TICK_SEC);
    const errNow = () => normalizeDeg(L9_TARGET_DEG - gyroDeg);
    const status = () =>
      "陀螺儀 " + gyroDeg.toFixed(1) + " 度　目標 " + L9_TARGET_DEG + " 度　誤差 " +
      errNow().toFixed(1) + " 度　總轉角 " + totalRot.toFixed(0) + " 度";
    return {
      sensors() {
        return { gyroDeg, targetDeg: L9_TARGET_DEG };
      },
      step(output) {
        const turn = out(output, "turn", -1, 1);
        const k = 1 - Math.exp(-ROBOT_TICK_SEC / 0.2);
        omega += (turn * 120 - omega) * k;
        const delta = omega * ROBOT_TICK_SEC;
        gyroDeg = normalizeDeg(gyroDeg + delta);
        totalRot += Math.abs(delta);
        ticks += 1;
        const err = errNow();
        settleTicks = Math.abs(err) <= L9_TOL_DEG && Math.abs(omega) < 5 ? settleTicks + 1 : 0;
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, error: err, totalRotationDeg: totalRot };
        if (totalRot > L9_MAX_TOTAL_ROT_DEG) {
          return { done: true, passed: false, message: "總轉角已超過 60 度（繞遠路）——誤差要先正規化到 -180～180，最短只要向左轉 20 度。", metrics };
        }
        if (settleTicks >= 25) {
          return { done: true, passed: true, message: "轉到 " + gyroDeg.toFixed(1) + " 度並穩定，總轉角 " + totalRot.toFixed(0) + " 度，角度正規化正確！", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "10 秒到，目前 " + gyroDeg.toFixed(1) + " 度，誤差 " + err.toFixed(1) + " 度，未穩定在 ±2 度內。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cx = w / 2;
        const cy = (h - 26) / 2;
        const r = Math.min(w, h - 26) * 0.36;
        // 羅盤圈與刻度（0 度向右、順時針為正）
        ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(226, 232, 240, 0.7)";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        for (let deg = -180; deg < 180; deg += 30) {
          const a = (deg * Math.PI) / 180;
          const x1 = cx + Math.cos(a) * (r - 8);
          const y1 = cy + Math.sin(a) * (r - 8);
          const x2 = cx + Math.cos(a) * r;
          const y2 = cy + Math.sin(a) * r;
          ctx.strokeStyle = "rgba(226, 232, 240, 0.4)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.fillText(String(deg), cx + Math.cos(a) * (r + 16), cy + Math.sin(a) * (r + 16) + 4);
        }
        // 目標方向箭頭
        const ta = (L9_TARGET_DEG * Math.PI) / 180;
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ta) * r, cy + Math.sin(ta) * r);
        ctx.stroke();
        ctx.fillStyle = "#fdba74";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText("目標 170°", cx + Math.cos(ta) * (r + 34), cy + Math.sin(ta) * (r + 34));
        drawRobotTop(ctx, cx, cy, (gyroDeg * Math.PI) / 180, 46);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 10：PID 入門（sensors-2） ----------
// 位置 PID 到 4m。地面有斜坡擾動（等效 -0.25 m/s 的持續下滑），
// 純 P 會有約 0.1m 穩態誤差過不了 ±0.03，必須用 I 消除；D（用 velocity）抑制過衝。

const L10_TARGET_M = 4;
const L10_TOL_M = 0.03;
const L10_MAX_OVERSHOOT_M = 0.3;
const L10_DISTURBANCE = 0.25; // 斜坡造成的穩態速度偏移（m/s）

const lesson10: RobotTask = {
  lessonId: "sensors-2",
  goal: "寫位置 PID：開到 4 公尺，停在 ±0.03 公尺內穩定 0.5 秒，過衝不得超過 0.3 公尺（位置不可超過 4.3m），限時 12 秒。地面是斜坡，不加 I 項會停在目標前約 0.1 公尺處。",
  apiDoc: [
    "DriveSubsystem.periodic() 每 20ms 被呼叫一次；目標距離 SmartDashboard.getNumber(\"TargetDistance\", 4)",
    "encoder.getDistance() 位置 m、encoder.getRate() 速度 m/s（starter 已換算）；可用 edu.wpi.first.math.controller.PIDController，或手刻 PID（欄位保存 integral）",
    "輸出：leftMotor.set(power) / rightMotor.set(power) 或 drive.arcadeDrive(power, 0, false)（-1~1，1 約穩態 3.2 m/s）",
    "斜坡擾動：power = 0 時會以約 0.25 m/s 向後滑，純 P 有約 0.1m 穩態誤差，必須用 I 項消除；D 項（用速度）抑制過衝",
    "驗收：停在 4m ±0.03m 內穩定 0.5 秒，過衝 ≤ 0.3m（位置不可超過 4.3m）"
  ],
  sensorNames: ["position", "target", "velocity"],
  outputFields: ["power"],
  starter: `// 任務：位置 PID 開到 4 公尺，停在 ±0.03 公尺內、過衝 < 0.3 公尺
double integral = 0;
double power = 0;

double calculate(double position, double target, double velocity) {
  double error = target - position;
  // TODO 1：integral 累加 error * 0.02，並夾在合理範圍（防 windup）
  // TODO 2：power = Kp*error + Ki*integral - Kd*velocity（D 項用速度煞車）
  // TODO 3：power 夾在 -1～1 後寫入欄位
  return 0;
}`,
  hint: "方向：P 依誤差推、I 累積誤差抵銷斜坡穩態偏差（積分要夾住防 windup）、D 用速度煞車抑制過衝；三者量級由小往大試，I、D 明顯小於 P。沒 I 項會停在目標前；P 太大或沒 D 項會過衝超限。",
  timeoutSec: 12,
  create(): RobotSimState {
    let x = 0;
    let v = 0;
    let maxX = 0;
    let ticks = 0;
    let settleTicks = 0;
    const timeoutTicks = Math.round(lesson10.timeoutSec / ROBOT_TICK_SEC);
    const status = () =>
      "位置 " + x.toFixed(2) + " / " + L10_TARGET_M + " m　速度 " + v.toFixed(2) +
      " m/s　最大過衝 " + Math.max(0, maxX - L10_TARGET_M).toFixed(2) + " m　時間 " +
      (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson10.timeoutSec + " s";
    return {
      sensors() {
        return { position: x, target: L10_TARGET_M, velocity: v };
      },
      step(output) {
        const power = out(output, "power", -1, 1);
        const k = 1 - Math.exp(-ROBOT_TICK_SEC / 0.35);
        v += (power * 3.2 - L10_DISTURBANCE - v) * k;
        x += v * ROBOT_TICK_SEC;
        if (x > maxX) maxX = x;
        ticks += 1;
        const err = L10_TARGET_M - x;
        settleTicks = Math.abs(err) <= L10_TOL_M && Math.abs(v) < 0.08 ? settleTicks + 1 : 0;
        const metrics = {
          timeSec: ticks * ROBOT_TICK_SEC,
          error: err,
          position: x,
          overshoot: Math.max(0, maxX - L10_TARGET_M)
        };
        if (x > L10_TARGET_M + L10_MAX_OVERSHOOT_M) {
          return { done: true, passed: false, message: "過衝超過 0.3 公尺（位置 " + x.toFixed(2) + " m）——降低 Kp 或加大 Kd 用速度煞車。", metrics };
        }
        if (x < -1) {
          return { done: true, passed: false, message: "倒退衝出練習區——檢查 PID 符號。", metrics };
        }
        if (settleTicks >= 25) {
          return { done: true, passed: true, message: "停在 " + x.toFixed(3) + " 公尺，過衝 " + metrics.overshoot.toFixed(2) + " 公尺，PID 調整成功！", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "12 秒到，位置 " + x.toFixed(2) + " 公尺（誤差 " + err.toFixed(2) + " m）——斜坡上純 P 會有穩態誤差，需要 I 項消除。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const m = makeMapper(w, h, -0.6, 5.2, -1.2, 1.2);
        // 斜坡示意：地面線向右上傾斜
        ctx.strokeStyle = "rgba(148, 163, 184, 0.6)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.px(-0.4), m.py(0.55));
        ctx.lineTo(m.px(5), m.py(0.25));
        ctx.stroke();
        ctx.fillStyle = "rgba(148, 163, 184, 0.9)";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("斜坡（會向後滑）", m.px(0.1), m.py(0.75));
        // 目標帶與過衝上限
        ctx.fillStyle = "rgba(34, 197, 94, 0.20)";
        ctx.fillRect(m.px(L10_TARGET_M - L10_TOL_M), m.py(-0.9), L10_TOL_M * 2 * m.scale, 1.8 * m.scale);
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(m.px(L10_TARGET_M), m.py(-0.9));
        ctx.lineTo(m.px(L10_TARGET_M), m.py(0.9));
        ctx.stroke();
        ctx.strokeStyle = "#ef4444";
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(m.px(L10_TARGET_M + L10_MAX_OVERSHOOT_M), m.py(-0.9));
        ctx.lineTo(m.px(L10_TARGET_M + L10_MAX_OVERSHOOT_M), m.py(0.9));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#86efac";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("目標 4m", m.px(L10_TARGET_M), m.py(-0.9) - 6);
        ctx.fillStyle = "#fca5a5";
        ctx.fillText("過衝上限", m.px(L10_TARGET_M + L10_MAX_OVERSHOOT_M), m.py(0.95));
        drawRobotTop(ctx, m.px(x), m.py(0), 0, 42);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 11-15 共用：球、飛輪物理、機構繪圖 ----------

// Power Cell（黃球）俯視/側視通用畫法。
function drawBall(ctx: any, x: number, y: number, r: number): void {
  ctx.save();
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#a16207";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(161, 98, 7, 0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// 飛輪物理（課 14/15 共用，後續課 16/17 沿用）：NEO 直驅約 473 RPM/V，
// 一階慣性 tau = 0.35s；軸承摩擦與負載使穩態比 voltage × 473 低約 90 RPM，
// 所以只給前饋電壓 targetRpm / 473 會停在目標下方約 90 RPM，必須靠回授修正。
export const FLYWHEEL_RPM_PER_VOLT = 473;
export const FLYWHEEL_LOAD_RPM = 90;
export const FLYWHEEL_TARGET_RPM = 3500;

export function stepFlywheelRpm(rpm: number, voltage: number): number {
  // 飛輪參數改讀引擎設定（幹部後台可調，發布前行為驗證把關）；
  // 設定缺失/超出合理範圍時退回課程預設 473/90，行為與改版前相同。
  const params = getActiveEngineConfig().parameters;
  const rpmPerVolt = params && params.flywheelRpmPerVolt >= 50 &&
    params.flywheelRpmPerVolt <= 2000
    ? params.flywheelRpmPerVolt : FLYWHEEL_RPM_PER_VOLT;
  const loadRpm = params && params.flywheelLoadRpm >= 0 &&
    params.flywheelLoadRpm <= 1000
    ? params.flywheelLoadRpm : FLYWHEEL_LOAD_RPM;
  const steady = Math.max(0, voltage * rpmPerVolt - loadRpm);
  const k = 1 - Math.exp(-ROBOT_TICK_SEC / 0.35);
  return clampValue(rpm + (steady - rpm) * k, 0, 6000);
}

// 側視飛輪：輪體 + 輻條（依 angle 旋轉）+ 轉速標籤。
function drawFlywheel(ctx: any, cx: number, cy: number, r: number, angle: number, label: string): void {
  ctx.save();
  ctx.fillStyle = "#1f2937";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const a = angle + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.stroke();
  }
  ctx.fillStyle = "#f5a623";
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, cx, cy + r + 16);
  ctx.restore();
}

// 儲存槽：capacity 個格子，已存的畫黃球。
function drawStorageSlots(ctx: any, x: number, y: number, stored: number, capacity: number): void {
  ctx.save();
  for (let i = 0; i < capacity; i++) {
    const cx = x + i * 44;
    ctx.strokeStyle = "rgba(226, 232, 240, 0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, y, 18, 0, Math.PI * 2);
    ctx.stroke();
    if (i < stored) drawBall(ctx, cx, y, 15);
  }
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("儲存槽 " + stored + " / " + capacity, x + ((capacity - 1) * 44) / 2, y - 28);
  ctx.restore();
}

// ---------- 課 11：進球機構（ir-3） ----------
// 開向球並吸入：intake 開啟（> 0.3）且球在前方 0.65m 內才會被吸入；
// intake 沒開就撞上球，球會被車頭推著走（推太遠出界失敗）。

const L11_BALL_START_M = 2.2;
const L11_INTAKE_RANGE_M = 0.65;

const lesson11: RobotTask = {
  lessonId: "ir-3",
  goal: "開向場上的球並用 intake 吸入 1 顆（hasBallSensor 變 true），限時 15 秒。intake 沒開就撞球，球會被推走；把球推出練習區（超過 5.5m）直接失敗。",
  apiDoc: [
    "RobotProgram.periodic() 每 20ms 被呼叫一次；球距 SmartDashboard.getNumber(\"BallDistance\", 0)（車頭前方幾公尺，起始 2.2）",
    "hasBallSensor.get()（DigitalInput 通道 1）是否已吸到球；intakeMotor.set(power) > 0.3 視為開啟吸入",
    "drive.arcadeDrive(xSpeed, 0, false) 前進（1 約穩態 3 m/s，有慣性）；右馬達須 setInverted(true)",
    "吸入條件：intake 開啟且球在前方 0.65m 內；intake 沒開就撞上球，球會被車頭推著走，推出 5.5m 失敗",
    "驗收：成功吸入 1 顆球（hasBallSensor 變 true）"
  ],
  sensorNames: ["ballDistance", "hasBall"],
  outputFields: ["intakePower", "drivePower"],
  starter: `// 任務：開向球並用 intake 吸入 1 顆
double intakePower = 0;
double drivePower = 0;

double calculate(double ballDistance, double hasBall) {
  // TODO 1：drivePower 依 ballDistance 決定（越接近球越慢，避免撞飛或推走球）
  // TODO 2：intakePower 要在接近球之前就開啟（> 0.3 才吸得進去）
  // TODO 3：兩個輸出都夾在 -1～1 後寫入欄位
  return 0;
}`,
  hint: "方向：intake 在接近球之前就全程開啟，車速隨球距縮小而減速（比例控制、接近時明顯變慢）。只開車不開 intake 會把球一路推到出界。",
  timeoutSec: 15,
  create(): RobotSimState {
    let robotX = 0;
    let v = 0;
    let ballX = L11_BALL_START_M;
    let hasBall = 0;
    let ticks = 0;
    let intakeOn = false;
    const timeoutTicks = Math.round(lesson11.timeoutSec / ROBOT_TICK_SEC);
    const status = () =>
      "球距 " + (ballX - robotX).toFixed(2) + " m　intake " + (intakeOn ? "開啟" : "關閉") +
      "　hasBall " + hasBall + "　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson11.timeoutSec + " s";
    return {
      sensors() {
        return { ballDistance: ballX - robotX, hasBall };
      },
      step(output) {
        const intake = out(output, "intakePower", -1, 1);
        const drive = out(output, "drivePower", -1, 1);
        intakeOn = intake > 0.3;
        const k = 1 - Math.exp(-ROBOT_TICK_SEC / DRIVE_TAU);
        v += (drive * DRIVE_MAX_SPEED - v) * k;
        robotX += v * ROBOT_TICK_SEC;
        ticks += 1;
        const dist = ballX - robotX;
        if (!hasBall) {
          if (intakeOn && dist <= L11_INTAKE_RANGE_M && dist >= -0.1) {
            // 滾輪把球往車內捲：球朝進球口（車頭前方 0.32m）移動。
            const mouth = robotX + 0.32;
            const pull = 1.4 * ROBOT_TICK_SEC;
            ballX += clampValue(mouth - ballX, -pull, pull);
            if (Math.abs(ballX - mouth) <= 0.1) hasBall = 1;
          } else if (dist < 0.38 && dist > -0.5 && v > 0.02) {
            // intake 沒開（或球不在吸入範圍）撞上球：球被車頭推著走。
            ballX = robotX + 0.38;
          }
        }
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, ballDistance: ballX - robotX, hasBall };
        if (hasBall) {
          return { done: true, passed: true, message: "成功吸入 1 顆球，進球機構運作正確！", metrics };
        }
        if (ballX > 5.5 || robotX > 5.5 || robotX < -1) {
          return { done: true, passed: false, message: "球被推出練習區——接近球前要先開啟 intake（> 0.3），不然只會把球推走。", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "15 秒到還沒吸到球（球距 " + (ballX - robotX).toFixed(2) + " m）——檢查 arcadeDrive 前進方向與 intake 是否開啟。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const m = makeMapper(w, h, -0.6, 5.8, -1.4, 1.4);
        // 起始線
        ctx.strokeStyle = "rgba(226, 232, 240, 0.5)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.px(0), m.py(-1.1));
        ctx.lineTo(m.px(0), m.py(1.1));
        ctx.stroke();
        drawRobotTop(ctx, m.px(robotX), m.py(0), 0, 46);
        // intake 滾輪（車頭前方，開啟時亮橘色）
        ctx.fillStyle = intakeOn ? "#f97316" : "#475569";
        ctx.fillRect(m.px(robotX) + 24, m.py(0) - 16, 7, 32);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("intake", m.px(robotX) + 28, m.py(0) - 24);
        if (hasBall) {
          drawBall(ctx, m.px(robotX), m.py(0), 13);
        } else {
          drawBall(ctx, m.px(ballX), m.py(0), 15);
          ctx.fillStyle = "#fde68a";
          ctx.font = "bold 12px sans-serif";
          ctx.fillText("球", m.px(ballX), m.py(0) - 24);
        }
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 12：輸送帶與計數（command-1） ----------
// 球每 3 秒到進球口排隊；intake 開啟把球送進 sensorA 位置（0.4s），
// indexer 開啟把 sensorA 的球推進儲存槽（0.6s，ballsStored +1）。
// 存滿 5 顆後必須停 intake 並維持 4 秒確認，期間再吸入一顆即溢出失敗。

const L12_CAPACITY = 5;
const L12_ENTER_TICKS = 20; // intake 把球送進 sensorA 需 0.4s
const L12_INDEX_TICKS = 30; // indexer 把球推進儲存槽需 0.6s
const L12_FULL_HOLD_TICKS = 200; // 存滿後停 intake 確認 4s

const lesson12: RobotTask = {
  lessonId: "command-1",
  goal: "球會陸續到進球口排隊：用 intake 吸入、indexer 把球推進儲存槽，存滿 5 顆後自動停下 intake 並維持 4 秒（限時 30 秒）。存滿還繼續吸入造成溢出直接失敗。",
  apiDoc: [
    "IntakeSubsystem.periodic() 每 20ms 被呼叫一次；球陸續到進球口排隊",
    "sensorA.get()（DigitalInput 0）輸送帶入口有球等待推進；incomingSensor.get()（DigitalInput 2）進球口有球排隊",
    "SmartDashboard.getNumber(\"BallsStored\", 0) 已存球數（0~5）；intakeMotor/indexerMotor.set(power) > 0.3 視為開啟",
    "流程：intake 開約 0.4 秒球進 sensorA 位置；indexer 開約 0.6 秒球進儲存槽",
    "驗收：存滿 5 顆後停下 intake 維持 4 秒未溢出（存滿再吸入直接失敗）"
  ],
  sensorNames: ["sensorA", "ballsStored", "incoming"],
  outputFields: ["indexerPower", "intakePower"],
  starter: `// 任務：吸球、輸送、計數，存滿 5 顆自動停 intake
double indexerPower = 0;
double intakePower = 0;

double calculate(double sensorA, double ballsStored, double incoming) {
  // TODO 1：sensorA 有球時，indexer 要開啟把球推進儲存槽
  // TODO 2：未存滿（ballsStored < 5）時 intake 開啟吸球
  // TODO 3：存滿 5 顆後 intake 必須停下，否則下一顆進來就溢出
  return 0;
}`,
  hint: "方向：兩個獨立判斷就夠——感測到球就開 indexer 送進儲存槽，存滿就停 intake。intake 一直開著不停，存滿後下一顆球進來就溢出失敗。",
  timeoutSec: 30,
  create(): RobotSimState {
    let stored = 0;
    let staging = false; // 球在 sensorA 位置
    let queue = 0; // 進球口排隊球數
    let supplied = 0;
    let nextArrivalTick = 50; // 第一顆 1s 到，之後每 3s 一顆
    let enterTicks = 0;
    let indexTicks = 0;
    let fullHoldTicks = 0;
    let ticks = 0;
    let intakeOn = false;
    let indexerOn = false;
    const timeoutTicks = Math.round(lesson12.timeoutSec / ROBOT_TICK_SEC);
    const status = () =>
      "已存 " + stored + " / " + L12_CAPACITY + "　sensorA " + (staging ? 1 : 0) +
      "　排隊 " + queue + "　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson12.timeoutSec + " s";
    return {
      sensors() {
        return { sensorA: staging ? 1 : 0, ballsStored: stored, incoming: queue > 0 ? 1 : 0 };
      },
      step(output) {
        const indexer = out(output, "indexerPower", -1, 1);
        const intake = out(output, "intakePower", -1, 1);
        indexerOn = indexer > 0.3;
        intakeOn = intake > 0.3;
        ticks += 1;
        if (ticks >= nextArrivalTick && supplied < 8) {
          queue += 1;
          supplied += 1;
          nextArrivalTick += 150;
        }
        // indexer 推進 sensorA 的球進儲存槽。
        if (staging && indexerOn) {
          indexTicks += 1;
          if (indexTicks >= L12_INDEX_TICKS) {
            staging = false;
            stored += 1;
            indexTicks = 0;
          }
        }
        // intake 把排隊的球送進 sensorA 位置（位置被佔時進不去，球繼續排隊）。
        let overflow = false;
        if (queue > 0 && !staging && intakeOn) {
          enterTicks += 1;
          if (enterTicks >= L12_ENTER_TICKS) {
            queue -= 1;
            staging = true;
            enterTicks = 0;
            if (stored >= L12_CAPACITY) overflow = true;
          }
        }
        // 存滿後 intake 必須停下維持確認期。
        if (stored >= L12_CAPACITY) {
          fullHoldTicks = intakeOn ? 0 : fullHoldTicks + 1;
        }
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, ballsStored: stored, overflow: overflow ? 1 : 0 };
        if (overflow) {
          return { done: true, passed: false, message: "溢出！已存滿 5 顆還繼續吸入——BallsStored 到 5 就要停下 intake。", metrics };
        }
        if (stored >= L12_CAPACITY && fullHoldTicks >= L12_FULL_HOLD_TICKS) {
          return { done: true, passed: true, message: "存滿 5 顆並正確停下 intake，輸送計數成功！", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "30 秒到，只存了 " + stored + " / 5 顆——檢查 intake/indexer 是否依 sensorA 與 BallsStored 控制。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cy = (h - 26) / 2;
        // 機器人本體（側視示意）
        ctx.fillStyle = "#1f2937";
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 3;
        ctx.fillRect(w * 0.3, cy - 62, w * 0.58, 124);
        ctx.strokeRect(w * 0.3, cy - 62, w * 0.58, 124);
        drawStorageSlots(ctx, w * 0.52, cy + 18, stored, L12_CAPACITY);
        // sensorA 位置與光電感測器
        const sx = w * 0.38;
        ctx.strokeStyle = staging ? "#ef4444" : "rgba(226, 232, 240, 0.4)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sx, cy - 56);
        ctx.lineTo(sx, cy + 56);
        ctx.stroke();
        ctx.setLineDash([]);
        if (staging) drawBall(ctx, sx, cy + 18, 15);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("sensorA " + (staging ? 1 : 0), sx, cy - 40);
        // intake 滾輪與排隊的球
        ctx.fillStyle = intakeOn ? "#f97316" : "#475569";
        ctx.fillRect(w * 0.3 - 10, cy - 8, 8, 52);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText("intake", w * 0.3 - 6, cy - 16);
        for (let i = 0; i < Math.min(queue, 3); i++) {
          drawBall(ctx, w * 0.3 - 42 - i * 40, cy + 18, 15);
        }
        if (queue > 0) ctx.fillText("排隊 " + queue, w * 0.3 - 42, cy - 16);
        // indexer 指示
        ctx.fillStyle = indexerOn ? "#22c55e" : "#475569";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText("indexer " + (indexerOn ? "推進中" : "停止"), w * 0.59, cy - 40);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 13：機構協調（command-2） ----------
// 狀態機協調 intake 與 indexer：球每 2 秒到進球口，intake 把球吸到
// intake 位置（hasBallAtIntake）後，必須及時開 indexer 把球送進儲存槽
// （通過 sensorA 光電門）；球卡在 intake 超過 2 秒且 indexer 未動 = 卡球失敗。

const L13_CAPACITY = 5;
const L13_ENTER_TICKS = 20; // intake 吸到定位需 0.4s
const L13_INDEX_TICKS = 40; // indexer 送進儲存槽需 0.8s
const L13_JAM_TICKS = 100; // 卡球判定 2s

const lesson13: RobotTask = {
  lessonId: "command-2",
  goal: "連續進 5 顆球不卡球：intake 把球吸到定位後，及時用 indexer 送進儲存槽（限時 40 秒）。球停在 intake 超過 2 秒且 indexer 沒動，就算卡球失敗。",
  apiDoc: [
    "IntakeSubsystem.periodic() 每 20ms 被呼叫一次；連續進 5 顆球不卡球",
    "hasBallAtIntakeSensor.get()（DigitalInput 1）球已吸到 intake 定位等待輸送；sensorA.get()（DigitalInput 0）儲存槽入口光電門（球被 indexer 送入時短暫為 true）",
    "SmartDashboard.getNumber(\"BallsStored\", 0) 已存球數；intakeMotor/indexerMotor.set(power) > 0.3 視為開啟",
    "流程：intake 開約 0.4 秒球到定位；indexer 開約 0.8 秒球通過 sensorA 進儲存槽",
    "卡球判定：球在 intake 定位停超過 2 秒且 indexer 未開啟，球卡死失敗；驗收存滿 5 顆"
  ],
  sensorNames: ["hasBallAtIntake", "ballsStored", "sensorA"],
  outputFields: ["intakePower", "indexerPower"],
  starter: `// 任務：協調 intake 與 indexer，連續進 5 顆不卡球
double intakePower = 0;
double indexerPower = 0;

double calculate(double hasBallAtIntake, double ballsStored, double sensorA) {
  // TODO 1：hasBallAtIntake == 1 時，哪個機構要動、哪個要停？
  // TODO 2：intake 沒球且未存滿時，開 intake 吸下一顆
  // TODO 3：注意卡球判定——球在 intake 停超過 2 秒且 indexer 沒動就失敗
  return 0;
}`,
  hint: "方向：狀態機兩態就夠——球到 intake 定位就停 intake、開 indexer 把球送走；否則 indexer 停、intake 開（存滿就停）。等 sensorA 亮才開 indexer 會永遠等不到——球還沒被送過去，sensorA 不會亮，之後卡球。",
  timeoutSec: 40,
  create(): RobotSimState {
    let stored = 0;
    let hasBall = false;
    let queue = 0;
    let supplied = 0;
    let nextArrivalTick = 25; // 第一顆 0.5s 到，之後每 2s 一顆
    let enterTicks = 0;
    let indexTicks = 0;
    let jamTicks = 0;
    let maxJamTicks = 0;
    let sensorEdges = 0;
    let prevSensor = 0;
    let ticks = 0;
    let intakeOn = false;
    let indexerOn = false;
    const timeoutTicks = Math.round(lesson13.timeoutSec / ROBOT_TICK_SEC);
    // sensorA：indexer 推進途中球通過光電門（進度 10~39 tick 時為 1）。
    const sensorNow = () => (hasBall && indexTicks >= 10 && indexTicks < L13_INDEX_TICKS ? 1 : 0);
    const status = () =>
      "已存 " + stored + " / " + L13_CAPACITY + "　intake " + (hasBall ? "有球" : "空") +
      "　sensorA " + sensorNow() + "　卡球計時 " + (jamTicks * ROBOT_TICK_SEC).toFixed(1) +
      " s　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson13.timeoutSec + " s";
    return {
      sensors() {
        return { hasBallAtIntake: hasBall ? 1 : 0, ballsStored: stored, sensorA: sensorNow() };
      },
      step(output) {
        const intake = out(output, "intakePower", -1, 1);
        const indexer = out(output, "indexerPower", -1, 1);
        intakeOn = intake > 0.3;
        indexerOn = indexer > 0.3;
        ticks += 1;
        if (ticks >= nextArrivalTick && supplied < 8) {
          queue += 1;
          supplied += 1;
          nextArrivalTick += 100;
        }
        // intake 把排隊的球吸到定位（定位已有球時進不去）。
        if (queue > 0 && !hasBall && intakeOn) {
          enterTicks += 1;
          if (enterTicks >= L13_ENTER_TICKS) {
            queue -= 1;
            hasBall = true;
            enterTicks = 0;
            indexTicks = 0;
            jamTicks = 0;
          }
        }
        // indexer 把定位的球送進儲存槽（途中通過 sensorA）。
        if (hasBall && indexerOn) {
          indexTicks += 1;
          jamTicks = 0;
          if (indexTicks >= L13_INDEX_TICKS) {
            hasBall = false;
            stored += 1;
            indexTicks = 0;
          }
        } else if (hasBall) {
          jamTicks += 1;
          if (jamTicks > maxJamTicks) maxJamTicks = jamTicks;
        }
        const s = sensorNow();
        if (s === 1 && prevSensor === 0) sensorEdges += 1;
        prevSensor = s;
        const metrics = {
          timeSec: ticks * ROBOT_TICK_SEC,
          ballsStored: stored,
          sensorEdges,
          maxJamSec: maxJamTicks * ROBOT_TICK_SEC
        };
        if (stored >= L13_CAPACITY) {
          return { done: true, passed: true, message: "連續進 5 顆不卡球，機構協調狀態機正確！", metrics };
        }
        if (jamTicks > L13_JAM_TICKS) {
          return { done: true, passed: false, message: "卡球！球在 intake 停超過 2 秒且 indexer 沒動——有球時要及時開 indexer 把球送走。", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "40 秒到，只存了 " + stored + " / 5 顆——檢查 intake/indexer 的協調邏輯。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cy = (h - 26) / 2;
        ctx.fillStyle = "#1f2937";
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 3;
        ctx.fillRect(w * 0.3, cy - 62, w * 0.58, 124);
        ctx.strokeRect(w * 0.3, cy - 62, w * 0.58, 124);
        drawStorageSlots(ctx, w * 0.56, cy + 18, stored, L13_CAPACITY);
        // intake 定位與滾輪
        const ix = w * 0.38;
        ctx.fillStyle = intakeOn ? "#f97316" : "#475569";
        ctx.fillRect(w * 0.3 - 10, cy - 8, 8, 52);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("intake", w * 0.3 - 6, cy - 16);
        if (hasBall) {
          // 球依 indexer 進度往儲存槽移動
          const bx = ix + (indexTicks / L13_INDEX_TICKS) * w * 0.14;
          drawBall(ctx, bx, cy + 18, 15);
        }
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText("定位 " + (hasBall ? 1 : 0), ix, cy - 40);
        // sensorA 光電門
        const sx = w * 0.47;
        ctx.strokeStyle = sensorNow() ? "#ef4444" : "rgba(226, 232, 240, 0.4)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sx, cy - 56);
        ctx.lineTo(sx, cy + 56);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText("sensorA " + sensorNow(), sx, cy - 40);
        // 排隊的球
        for (let i = 0; i < Math.min(queue, 3); i++) {
          drawBall(ctx, w * 0.3 - 42 - i * 40, cy + 18, 15);
        }
        if (queue > 0) ctx.fillText("排隊 " + queue, w * 0.3 - 42, cy - 16);
        // indexer 與卡球計時條
        ctx.fillStyle = indexerOn ? "#22c55e" : "#475569";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText("indexer " + (indexerOn ? "推進中" : "停止"), w * 0.72, cy - 40);
        if (hasBall && jamTicks > 0) {
          const ratio = Math.min(1, jamTicks / L13_JAM_TICKS);
          ctx.fillStyle = "rgba(226, 232, 240, 0.25)";
          ctx.fillRect(w * 0.38, cy + 48, w * 0.4, 8);
          ctx.fillStyle = ratio > 0.7 ? "#ef4444" : "#f59e0b";
          ctx.fillRect(w * 0.38, cy + 48, w * 0.4 * ratio, 8);
          ctx.fillStyle = "#fca5a5";
          ctx.font = "11px sans-serif";
          ctx.fillText("卡球計時", w * 0.58, cy + 44);
        }
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 14：飛輪 PID + 前饋（ir-1） ----------
// 3500 ±50 RPM 穩定 1s。穩態約 voltage × 473 - 90（負載），
// 純前饋會停在約 3410 RPM，必須加回授（P 或 PID）修正。

const L14_TOL_RPM = 50;
const L14_SETTLE_TICKS = 50; // 穩定 1s

const lesson14: RobotTask = {
  lessonId: "ir-1",
  goal: "把飛輪轉速控制到 3500 RPM，停在 ±50 RPM 內並穩定 1 秒（限時 15 秒）。",
  apiDoc: [
    "ShooterSubsystem.periodic() 每 20ms 被呼叫一次；目標 SmartDashboard.getNumber(\"TargetRpm\", 3500)",
    "flywheelMotor.getEncoder().getVelocity() 目前 RPM；flywheelMotor.setVoltage(v) 給電壓（0~12）",
    "飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），加速有慣性（時間常數約 0.35 秒）",
    "前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM，必須加回授（P/I 或 PIDController）修正",
    "驗收：|targetRpm - 目前轉速| ≤ 50 持續 1 秒"
  ],
  sensorNames: ["targetRpm", "currentRpm"],
  outputFields: ["voltage"],
  starter: `// 任務：飛輪 PID + 前饋，3500 RPM 穩定在 ±50 內
double integral = 0;
double voltage = 0;

double calculate(double targetRpm, double currentRpm) {
  double error = targetRpm - currentRpm;
  // TODO 1：前饋項——維持轉速約需 targetRpm / 473 伏特
  // TODO 2：回授項——error 乘上小係數修正負載落差（可再加 integral 項）
  // TODO 3：voltage 夾在 0～12 後寫入欄位
  return 0;
}`,
  hint: "方向：電壓 = 前饋（依目標轉速估）＋回授修正（依轉速誤差小量調整）；只給前饋會因負載損失停在目標下方，過不了容差；回授增益太大會震盪，由小往大試。",
  timeoutSec: 15,
  create(): RobotSimState {
    let rpm = 0;
    let angle = 0;
    let settleTicks = 0;
    let ticks = 0;
    const timeoutTicks = Math.round(lesson14.timeoutSec / ROBOT_TICK_SEC);
    const status = () =>
      "轉速 " + Math.round(rpm) + " / " + FLYWHEEL_TARGET_RPM + " RPM　誤差 " +
      Math.round(FLYWHEEL_TARGET_RPM - rpm) + "　穩定 " + (settleTicks * ROBOT_TICK_SEC).toFixed(1) +
      " / 1.0 s　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson14.timeoutSec + " s";
    return {
      sensors() {
        return { targetRpm: FLYWHEEL_TARGET_RPM, currentRpm: rpm };
      },
      step(output) {
        const voltage = out(output, "voltage", 0, 12);
        rpm = stepFlywheelRpm(rpm, voltage);
        angle += (rpm / 60) * Math.PI * 2 * ROBOT_TICK_SEC * 0.05; // 視覺轉速放慢
        ticks += 1;
        const err = FLYWHEEL_TARGET_RPM - rpm;
        settleTicks = Math.abs(err) <= L14_TOL_RPM ? settleTicks + 1 : 0;
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, error: err, rpm };
        if (settleTicks >= L14_SETTLE_TICKS) {
          return { done: true, passed: true, message: "飛輪穩定在 " + Math.round(rpm) + " RPM（誤差 " + Math.abs(Math.round(err)) + "），前饋 + 回授正確！", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "15 秒到，轉速 " + Math.round(rpm) + " RPM（誤差 " + Math.round(err) + "）——純前饋會因負載停在目標下方約 90 RPM，要加回授修正。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cy = (h - 26) / 2;
        drawFlywheel(ctx, w * 0.3, cy - 8, Math.min(64, h * 0.26), angle, "飛輪 " + Math.round(rpm) + " RPM");
        // 轉速量表：0~4500，目標帶 ±50
        const gx = w * 0.52;
        const gw = w * 0.4;
        const gy = cy - 8;
        const toX = (value: number) => gx + (clampValue(value, 0, 4500) / 4500) * gw;
        ctx.fillStyle = "rgba(226, 232, 240, 0.15)";
        ctx.fillRect(gx, gy - 12, gw, 24);
        ctx.fillStyle = "rgba(34, 197, 94, 0.45)";
        ctx.fillRect(toX(FLYWHEEL_TARGET_RPM - L14_TOL_RPM), gy - 12,
          toX(FLYWHEEL_TARGET_RPM + L14_TOL_RPM) - toX(FLYWHEEL_TARGET_RPM - L14_TOL_RPM), 24);
        ctx.fillStyle = Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= L14_TOL_RPM ? "#22c55e" : "#f5a623";
        ctx.fillRect(gx, gy - 12, Math.max(0, toX(rpm) - gx), 24);
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(toX(FLYWHEEL_TARGET_RPM), gy - 20);
        ctx.lineTo(toX(FLYWHEEL_TARGET_RPM), gy + 20);
        ctx.stroke();
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("目標 3500 ±50", toX(FLYWHEEL_TARGET_RPM), gy - 28);
        ctx.fillText(Math.round(rpm) + " RPM", gx + gw / 2, gy + 36);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 15：射球序列（command-3） ----------
// 到速才 feed：射出瞬間 |誤差| ≤ 100 命中，否則打偏；每射一球飛輪掉速
// 約 450 RPM，必須等重新到速再射下一球。3 球全進通過，限 25s。

const L15_BALLS = 3;
const L15_HIT_TOL_RPM = 100;
const L15_SHOT_DROP_RPM = 450;
const L15_FEED_COOLDOWN_TICKS = 25; // 連續 feed 每 0.5s 送一球

const lesson15: RobotTask = {
  lessonId: "command-3",
  goal: "射球序列：飛輪到速（3500 RPM 附近）才送球，3 球全進（限時 25 秒）。射出瞬間轉速誤差超過 ±100 RPM 就打偏；每射一球飛輪會掉速約 450 RPM，要等重新到速。",
  apiDoc: [
    "ShooterSubsystem.periodic() 每 20ms 被呼叫一次；目標 SmartDashboard.getNumber(\"TargetRpm\", 3500)，剩球 SmartDashboard.getNumber(\"BallsRemaining\", 0)",
    "flywheelMotor.setVoltage(v) 控制飛輪（物理同課 14）；indexerMotor.set(power) > 0.3 視為 feed 送球（保持開啟會每 0.5 秒連續送一球）",
    "射出瞬間轉速誤差超過 ±100 RPM 就打偏；每射一球飛輪掉速約 450 RPM，要等重新到速再 feed",
    "驗收：3 球全部命中（球用完未全進失敗）"
  ],
  sensorNames: ["targetRpm", "currentRpm", "ballsRemaining"],
  outputFields: ["voltage", "feed"],
  starter: `// 任務：到速才 feed，3 球全進
double voltage = 0;
double feed = 0;

double calculate(double targetRpm, double currentRpm, double ballsRemaining) {
  double error = targetRpm - currentRpm;
  // TODO 1：voltage 用課 14 的前饋 + 回授控制飛輪到 targetRpm
  // TODO 2：feed 只在 |error| 夠小（到速）時給 1，否則 0 等轉速回復
  // TODO 3：射完一球轉速會掉約 450 RPM，不要連續 feed
  return 0;
}`,
  hint: "方向：飛輪電壓沿用課 14 的前饋＋回授；indexer 只在轉速誤差比命中容差更嚴時才開，留邊際。indexer 一直開著會在飛輪還沒到速時就把球送出去打偏。",
  timeoutSec: 25,
  create(): RobotSimState {
    let rpm = 0;
    let angle = 0;
    let balls = L15_BALLS;
    let hits = 0;
    let shots = 0;
    let cooldownTicks = 0;
    let lastShotError = 0;
    let shotAnimTicks = -1; // >=0 表示射出動畫進行中
    let shotAnimHit = false;
    let ticks = 0;
    const timeoutTicks = Math.round(lesson15.timeoutSec / ROBOT_TICK_SEC);
    const status = () =>
      "轉速 " + Math.round(rpm) + " / " + FLYWHEEL_TARGET_RPM + " RPM　誤差 " +
      Math.round(FLYWHEEL_TARGET_RPM - rpm) + "　命中 " + hits + " / " + L15_BALLS +
      "　剩球 " + balls + "　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson15.timeoutSec + " s";
    return {
      sensors() {
        return { targetRpm: FLYWHEEL_TARGET_RPM, currentRpm: rpm, ballsRemaining: balls };
      },
      step(output) {
        const voltage = out(output, "voltage", 0, 12);
        const feed = out(output, "feed", 0, 1);
        rpm = stepFlywheelRpm(rpm, voltage);
        angle += (rpm / 60) * Math.PI * 2 * ROBOT_TICK_SEC * 0.05;
        ticks += 1;
        if (cooldownTicks > 0) cooldownTicks -= 1;
        if (shotAnimTicks >= 0) shotAnimTicks += 1;
        let shotNow = false;
        if (feed > 0.5 && balls > 0 && cooldownTicks <= 0) {
          const err = FLYWHEEL_TARGET_RPM - rpm;
          lastShotError = err;
          shotAnimHit = Math.abs(err) <= L15_HIT_TOL_RPM;
          if (shotAnimHit) hits += 1;
          shots += 1;
          balls -= 1;
          rpm = Math.max(0, rpm - L15_SHOT_DROP_RPM); // 射球掉速
          cooldownTicks = L15_FEED_COOLDOWN_TICKS;
          shotAnimTicks = 0;
          shotNow = true;
        }
        const metrics = {
          timeSec: ticks * ROBOT_TICK_SEC,
          hits,
          shots,
          ballsRemaining: balls,
          lastShotError,
          rpm
        };
        if (hits >= L15_BALLS) {
          return { done: true, passed: true, message: "3 球全進！到速才 feed、掉速後等回復，射球序列正確。", metrics };
        }
        if (shotNow && balls <= 0) {
          return { done: true, passed: false, message: "球用完了，只進 " + hits + " / 3 球（最後一球射出誤差 " + Math.round(lastShotError) + " RPM）——要等 |誤差| ≤ 100 才 feed。", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "25 秒到，命中 " + hits + " / 3 球——檢查飛輪控制與 feed 時機。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cy = (h - 26) / 2;
        const wheelX = w * 0.24;
        const wheelY = cy + 6;
        // 機器人本體
        ctx.fillStyle = "#1f2937";
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 3;
        ctx.fillRect(w * 0.08, cy - 6, w * 0.3, 62);
        ctx.strokeRect(w * 0.08, cy - 6, w * 0.3, 62);
        drawFlywheel(ctx, wheelX, wheelY - 34, Math.min(42, h * 0.17), angle, Math.round(rpm) + " RPM");
        // 剩球
        for (let i = 0; i < balls; i++) drawBall(ctx, w * 0.13 + i * 36, cy + 26, 13);
        // 到速指示
        const ready = Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= L15_HIT_TOL_RPM;
        ctx.fillStyle = ready ? "#22c55e" : "#f59e0b";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(ready ? "到速 READY" : "加速中…", wheelX, cy - 84);
        // 目標 Power Port（六角形）
        const gx = w * 0.86;
        const gy = cy - 44;
        const gr = Math.min(40, h * 0.16);
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 + Math.PI / 6;
          const px = gx + Math.cos(a) * gr;
          const py = gy + Math.sin(a) * gr;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = "#fdba74";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText("Power Port", gx, gy - gr - 8);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText("命中 " + hits + " / " + L15_BALLS, gx, gy + gr + 20);
        // 射出軌跡動畫（0.6s 拋物線；打偏落點偏移）
        if (shotAnimTicks >= 0 && shotAnimTicks <= 30) {
          const t = shotAnimTicks / 30;
          const endX = shotAnimHit ? gx : gx - 70;
          const endY = shotAnimHit ? gy : gy + 66;
          const bx = wheelX + (endX - wheelX) * t;
          const by = (wheelY - 60) + (endY - (wheelY - 60)) * t - Math.sin(t * Math.PI) * 46;
          drawBall(ctx, bx, by, 12);
        }
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 16-20 共用：瞄準、Power Port、按鈕指示 ----------

// Limelight 瞄準物理：turn 正值向右轉，tx（目標在右邊為正）隨之減小；
// 轉向角速度一階慣性（tau = 0.2s），turn = 1 約 90 度/秒。
// tx 夾在 Limelight 水平視角約 ±29.8 度。
interface AimState {
  tx: number;
  omega: number; // 度/秒，正值向右轉
}

function stepAim(a: AimState, turn: number): void {
  const k = 1 - Math.exp(-ROBOT_TICK_SEC / 0.2);
  a.omega += (turn * 90 - a.omega) * k;
  a.tx = clampValue(a.tx - a.omega * ROBOT_TICK_SEC, -29.8, 29.8);
}

// 2020 Power Port（六角形目標）。
function drawPowerPort(ctx: any, x: number, y: number, r: number, label: string): void {
  ctx.save();
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = "#fdba74";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y - r - 8);
  ctx.restore();
}

// 射出軌跡動畫（0.6s 拋物線；打偏落點偏移）。
function drawShotBall(
  ctx: any, animTicks: number, hit: boolean,
  x1: number, y1: number, x2: number, y2: number
): void {
  if (animTicks < 0 || animTicks > 30) return;
  const t = animTicks / 30;
  const endX = hit ? x2 : x2 - 64;
  const endY = hit ? y2 : y2 + 62;
  const bx = x1 + (endX - x1) * t;
  const by = y1 + (endY - y1) * t - Math.sin(t * Math.PI) * 42;
  drawBall(ctx, bx, by, 12);
}

// 駕駛站按鈕指示燈（亮 = 模擬正在按下）。
function drawButtonIndicator(ctx: any, x: number, y: number, label: string, pressed: boolean): void {
  ctx.save();
  ctx.fillStyle = pressed ? "#f59e0b" : "#334155";
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pressed ? "#fde68a" : "rgba(226, 232, 240, 0.5)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = pressed ? "#451a03" : "#cbd5e1";
  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + 4);
  ctx.restore();
}

function drawStageLabel(ctx: any, text: string): void {
  ctx.save();
  ctx.fillStyle = "rgba(2, 6, 23, 0.75)";
  ctx.fillRect(10, 10, Math.max(170, text.length * 15), 26);
  ctx.fillStyle = "#fde68a";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(text, 18, 28);
  ctx.restore();
}

// ---------- 課 16：Limelight 瞄準（sensors-4） ----------
// tx 起始 +14 度（目標在右邊），turn 比例瞄準到 |tx| < 1 度，
// 飛輪到速（3500 RPM）才 feed，2 球全進。射偏球就浪費，用完未全進失敗。

const L16_BALLS = 2;
const L16_TX_START = 14;
const L16_TY = 6.2; // 距離固定，ty 固定（本課不需用 ty 換算距離）
const L16_ALIGN_TOL_DEG = 1;
const L16_HIT_TOL_RPM = 100;
const L16_SHOT_DROP_RPM = 450;
const L16_FEED_COOLDOWN_TICKS = 25;

const lesson16: RobotTask = {
  lessonId: "sensors-4",
  goal: "用 Limelight 瞄準射球：把 tx 對準到 |tx| < 1 度、飛輪到速 3500 RPM 後才 feed，2 球全進（限時 25 秒）。沒對準或沒到速就射會打偏，球用完未全進就失敗。",
  apiDoc: [
    "RobotProgram.periodic() 每 20ms 被呼叫一次；Limelight 經 NetworkTableInstance.getDefault().getTable(\"limelight\") 讀取",
    "getEntry(\"tx\").getDouble(0) 水平偏移角（正值目標在右邊，起始 +14）；getEntry(\"ty\") 垂直角（本課固定 6.2）、getEntry(\"tv\") 是否看到目標",
    "真 WPILib 慣例：drive.arcadeDrive(0, zRotation, false) 的 zRotation 正值逆時針（向左），tx 正值要向右轉，所以 zRotation 給負值；1 約 90 度/秒，有慣性",
    "flywheelMotor.setVoltage(v) 控制到 SmartDashboard TargetRpm（3500）；indexerMotor > 0.3 為 feed，每射一球掉速約 450 RPM",
    "命中：射出瞬間 |tx| < 1 度且轉速誤差 ≤ 100 RPM；驗收 2 球全進"
  ],
  sensorNames: ["tx", "ty", "currentRpm"],
  outputFields: ["turn", "voltage", "feed"],
  starter: `// 任務：Limelight 瞄準（|tx| < 1 度）+ 飛輪到速才 feed，2 球全進
double turn = 0;
double voltage = 0;
double feed = 0;

double calculate(double tx, double ty, double currentRpm) {
  // TODO 1：turn 依 tx 比例計算（tx 正值目標在右邊，要向右轉），夾在 -1～1
  // TODO 2：voltage 用課 14 的前饋 + 回授把飛輪控制到 3500 RPM
  // TODO 3：feed 只在 |tx| 夠小且轉速誤差夠小時給 1，否則 0
  return 0;
}`,
  hint: "方向：轉向輸出依 tx 比例調整且符號相反（目標在右邊要向右轉、z 給負值），接近對準時收小；飛輪沿用課 14；indexer 同時檢查對準與到速、門檻比驗收更嚴留邊際。z 符號寫反 tx 會越轉越大，永遠對不準。",
  timeoutSec: 25,
  create(): RobotSimState {
    const aim: AimState = { tx: L16_TX_START, omega: 0 };
    let rpm = 0;
    let balls = L16_BALLS;
    let hits = 0;
    let shots = 0;
    let cooldownTicks = 0;
    let shotAnimTicks = -1;
    let shotAnimHit = false;
    let lastShotTx = 0;
    let ticks = 0;
    const timeoutTicks = Math.round(lesson16.timeoutSec / ROBOT_TICK_SEC);
    const status = () =>
      "tx " + aim.tx.toFixed(1) + " 度　ty " + L16_TY + "　轉速 " + Math.round(rpm) +
      " / " + FLYWHEEL_TARGET_RPM + " RPM　命中 " + hits + " / " + L16_BALLS +
      "　剩球 " + balls + "　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson16.timeoutSec + " s";
    return {
      sensors() {
        return { tx: aim.tx, ty: L16_TY, currentRpm: rpm };
      },
      step(output) {
        const turn = out(output, "turn", -1, 1);
        const voltage = out(output, "voltage", 0, 12);
        const feed = out(output, "feed", 0, 1);
        stepAim(aim, turn);
        rpm = stepFlywheelRpm(rpm, voltage);
        ticks += 1;
        if (cooldownTicks > 0) cooldownTicks -= 1;
        if (shotAnimTicks >= 0) shotAnimTicks += 1;
        let shotNow = false;
        if (feed > 0.5 && balls > 0 && cooldownTicks <= 0) {
          lastShotTx = aim.tx;
          shotAnimHit =
            Math.abs(aim.tx) < L16_ALIGN_TOL_DEG &&
            Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= L16_HIT_TOL_RPM;
          if (shotAnimHit) hits += 1;
          shots += 1;
          balls -= 1;
          rpm = Math.max(0, rpm - L16_SHOT_DROP_RPM);
          cooldownTicks = L16_FEED_COOLDOWN_TICKS;
          shotAnimTicks = 0;
          shotNow = true;
        }
        const metrics = {
          timeSec: ticks * ROBOT_TICK_SEC, hits, shots, ballsRemaining: balls,
          tx: aim.tx, lastShotTx, rpm
        };
        if (hits >= L16_BALLS) {
          return { done: true, passed: true, message: "2 球全進！Limelight 瞄準與到速 feed 都正確。", metrics };
        }
        if (shotNow && balls <= 0) {
          return { done: true, passed: false, message: "球用完了，只進 " + hits + " / 2 球（最後一球射出時 tx = " + lastShotTx.toFixed(1) + " 度）——要等 |tx| < 1 度且飛輪到速才 feed。", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "25 秒到，命中 " + hits + " / 2 球，tx = " + aim.tx.toFixed(1) + " 度——檢查 zRotation 符號（tx 正值要向右轉，給負值）與 feed 條件。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cy = (h - 26) / 2;
        const robotX = w * 0.2;
        const robotY = cy + 14;
        const portX = w * 0.86;
        const portY = cy - 34;
        // 瞄準線：車頭方向（tx 正值 = 車頭在目標左邊，車頭角 = -tx）
        const heading = (-aim.tx * Math.PI) / 180;
        ctx.strokeStyle = Math.abs(aim.tx) < L16_ALIGN_TOL_DEG ? "#22c55e" : "rgba(245, 166, 35, 0.6)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(robotX, robotY);
        ctx.lineTo(robotX + Math.cos(heading) * w * 0.62, robotY + Math.sin(heading) * w * 0.62);
        ctx.stroke();
        ctx.setLineDash([]);
        drawPowerPort(ctx, portX, portY, Math.min(38, h * 0.15), "Power Port");
        drawRobotTop(ctx, robotX, robotY, heading, 48);
        for (let i = 0; i < balls; i++) drawBall(ctx, robotX - 12 + i * 30, robotY + 42, 12);
        const aligned = Math.abs(aim.tx) < L16_ALIGN_TOL_DEG;
        const ready = Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= L16_HIT_TOL_RPM;
        ctx.fillStyle = aligned ? "#22c55e" : "#f59e0b";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(aligned ? "已對準 |tx| < 1°" : "瞄準中 tx = " + aim.tx.toFixed(1) + "°", w * 0.52, 30);
        ctx.fillStyle = ready ? "#22c55e" : "#f59e0b";
        ctx.fillText(ready ? "飛輪到速" : "飛輪加速中 " + Math.round(rpm) + " RPM", w * 0.52, 50);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px sans-serif";
        ctx.fillText("命中 " + hits + " / " + L16_BALLS, portX, portY + Math.min(38, h * 0.15) + 20);
        drawShotBall(ctx, shotAnimTicks, shotAnimHit, robotX + 24, robotY - 10, portX, portY);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 17：距離與角度計算（ir-2） ----------
// 三個距離依序出現（2.0 / 3.5 / 5.0 m），targetRpm = 2200 + 400 × distanceM，
// 每個距離只有 1 球：瞄準 |tx| < 1 且轉速在該距離目標 ±100 內才命中，
// 打偏直接失敗（固定轉速在第一個距離就會偏）。

export const SHOOTER_RPM_BASE = 2200;
export const SHOOTER_RPM_PER_METER = 400;
const L17_DISTANCES = [2.0, 3.5, 5.0];
const L17_TX_STARTS = [10, -12, 8];
const L17_HIT_TOL_RPM = 100;
const L17_SHOT_DROP_RPM = 450;
const L17_FEED_COOLDOWN_TICKS = 25;

const lesson17: RobotTask = {
  lessonId: "ir-2",
  goal: "三個射球距離依序出現（2.0、3.5、5.0 公尺），依距離算出目標轉速、瞄準對齊後各射 1 球，3 球全進（限時 40 秒）。每個距離只有 1 球，打偏直接失敗。",
  apiDoc: [
    "RobotProgram.periodic() 每 20ms 被呼叫一次；目前距離 SmartDashboard.getNumber(\"DistanceM\", 0)，三個距離依序 2.0、3.5、5.0 公尺",
    "目標轉速公式 targetRpm = 2200 + 400 * distanceM（2.0m→3000、3.5m→3600、5.0m→4200 RPM）；射進一球後距離與 tx 重置到下一段，每 tick 重算",
    "Limelight tx 正值目標在右邊；arcadeDrive zRotation 正值向左，瞄準符號想清楚（z 約 -tx * 0.04）",
    "flywheelMotor.setVoltage(v) 前饋 + 回授控制到 targetRpm；indexerMotor > 0.3 為 feed，每射一球掉速約 450 RPM",
    "命中：射出瞬間 |tx| < 1 度且轉速誤差 ≤ 100 RPM；每距離只有 1 球，打偏直接失敗；驗收 3 球全進"
  ],
  sensorNames: ["distanceM", "currentRpm", "tx"],
  outputFields: ["turn", "voltage", "feed"],
  starter: `// 任務：依距離算目標轉速，三個距離各射 1 球全進
double turn = 0;
double voltage = 0;
double feed = 0;

double calculate(double distanceM, double currentRpm, double tx) {
  // TODO 1：用 apiDoc 的公式由 distanceM 算出這個距離的 targetRpm
  // TODO 2：turn 依 tx 比例瞄準；voltage 用前饋 + 回授控制到 targetRpm
  // TODO 3：feed 只在 |tx| 夠小且轉速接近 targetRpm 時給 1
  return 0;
}`,
  hint: "方向：目標轉速依 apiDoc 公式隨距離每 tick 重算（距離會變）；瞄準與飛輪控制沿用課 14、16 的方向與量級；indexer 同時檢查對準與到速。固定用同一個轉速射全部距離，近距離那球就會偏掉。",
  timeoutSec: 40,
  create(): RobotSimState {
    let stage = 0;
    const aim: AimState = { tx: L17_TX_STARTS[0], omega: 0 };
    let rpm = 0;
    let hits = 0;
    let shots = 0;
    let cooldownTicks = 0;
    let shotAnimTicks = -1;
    let shotAnimHit = false;
    let lastShotError = 0;
    let ticks = 0;
    const timeoutTicks = Math.round(lesson17.timeoutSec / ROBOT_TICK_SEC);
    const distanceNow = () => L17_DISTANCES[Math.min(stage, L17_DISTANCES.length - 1)];
    const targetNow = () => SHOOTER_RPM_BASE + SHOOTER_RPM_PER_METER * distanceNow();
    const status = () =>
      "距離 " + (stage + 1) + " / 3：" + distanceNow().toFixed(1) + " m　目標 " + targetNow() +
      " RPM　目前 " + Math.round(rpm) + " RPM　tx " + aim.tx.toFixed(1) +
      " 度　命中 " + hits + " / 3　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson17.timeoutSec + " s";
    return {
      sensors() {
        return { distanceM: distanceNow(), currentRpm: rpm, tx: aim.tx };
      },
      step(output) {
        const turn = out(output, "turn", -1, 1);
        const voltage = out(output, "voltage", 0, 12);
        const feed = out(output, "feed", 0, 1);
        stepAim(aim, turn);
        rpm = stepFlywheelRpm(rpm, voltage);
        ticks += 1;
        if (cooldownTicks > 0) cooldownTicks -= 1;
        if (shotAnimTicks >= 0) shotAnimTicks += 1;
        if (feed > 0.5 && stage < L17_DISTANCES.length && cooldownTicks <= 0) {
          const target = targetNow();
          lastShotError = target - rpm;
          shotAnimHit =
            Math.abs(aim.tx) < L16_ALIGN_TOL_DEG &&
            Math.abs(lastShotError) <= L17_HIT_TOL_RPM;
          shots += 1;
          rpm = Math.max(0, rpm - L17_SHOT_DROP_RPM);
          cooldownTicks = L17_FEED_COOLDOWN_TICKS;
          shotAnimTicks = 0;
          const metrics = {
            timeSec: ticks * ROBOT_TICK_SEC, hits: hits + (shotAnimHit ? 1 : 0), shots,
            distanceM: distanceNow(), targetRpm: target, lastShotError, tx: aim.tx, rpm
          };
          if (!shotAnimHit) {
            return { done: true, passed: false, message: distanceNow().toFixed(1) + " 公尺這一球打偏（目標 " + target + " RPM、射出誤差 " + Math.round(lastShotError) + " RPM、tx " + aim.tx.toFixed(1) + " 度）——每個距離只有 1 球，要依距離算轉速並對準才射。", metrics };
          }
          hits += 1;
          stage += 1;
          if (stage >= L17_DISTANCES.length) {
            return { done: true, passed: true, message: "三個距離全部命中！依距離計算轉速與瞄準都正確。", metrics };
          }
          aim.tx = L17_TX_STARTS[stage];
          aim.omega = 0;
        }
        const metrics = {
          timeSec: ticks * ROBOT_TICK_SEC, hits, shots, distanceM: distanceNow(),
          targetRpm: targetNow(), lastShotError, tx: aim.tx, rpm
        };
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "40 秒到，命中 " + hits + " / 3 球（目前距離 " + distanceNow().toFixed(1) + " m、目標 " + targetNow() + " RPM、目前 " + Math.round(rpm) + " RPM、tx " + aim.tx.toFixed(1) + " 度）。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cy = (h - 26) / 2;
        const robotX = w * 0.16;
        const robotY = cy + 16;
        const portX = w * 0.88;
        const portY = cy - 36;
        const heading = (-aim.tx * Math.PI) / 180;
        // 距離標示線
        ctx.strokeStyle = "rgba(148, 163, 184, 0.6)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(robotX, robotY + 34);
        ctx.lineTo(portX, robotY + 34);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(distanceNow().toFixed(1) + " m → 目標 " + targetNow() + " RPM",
          (robotX + portX) / 2, robotY + 52);
        // 瞄準線
        ctx.strokeStyle = Math.abs(aim.tx) < L16_ALIGN_TOL_DEG ? "#22c55e" : "rgba(245, 166, 35, 0.6)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(robotX, robotY);
        ctx.lineTo(robotX + Math.cos(heading) * w * 0.66, robotY + Math.sin(heading) * w * 0.66);
        ctx.stroke();
        ctx.setLineDash([]);
        drawPowerPort(ctx, portX, portY, Math.min(38, h * 0.15), "Power Port");
        drawRobotTop(ctx, robotX, robotY, heading, 48);
        drawBall(ctx, robotX, robotY + 42, 12);
        // 三個距離進度點
        for (let i = 0; i < L17_DISTANCES.length; i++) {
          const px = w * 0.42 + i * 92;
          ctx.fillStyle = i < hits ? "#22c55e" : i === stage ? "#f59e0b" : "#334155";
          ctx.beginPath();
          ctx.arc(px, 28, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#0f172a";
          ctx.font = "bold 10px sans-serif";
          ctx.fillText(L17_DISTANCES[i].toFixed(1) + "m", px, 32);
        }
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px sans-serif";
        ctx.fillText("目前 " + Math.round(rpm) + " RPM　tx " + aim.tx.toFixed(1) + "°", w * 0.52, 56);
        drawShotBall(ctx, shotAnimTicks, shotAnimHit, robotX + 24, robotY - 10, portX, portY);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 18：自動模式（wpilib-1） ----------
// 15 秒自動流程，waypointIndex 由模擬推進：
// 0 開出起始區（到路徑點 0.35m 內，+5 分）→ 1 原地射 3 球（每進 1 球 +4 分）
// → 2 開到球堆撿 2 球（每撿 1 球 +2 分練習計分）→ 3 完成。
// 滿分 21，達標 19（漏進 1 球就達不到）。

const L18_WP0 = { x: 2.5, y: 0 };
const L18_BALL_CLUSTER = { x: 4.3, y: 1.3 };
const L18_REACH_M = 0.35;
const L18_COLLECT_RANGE_M = 0.65;
const L18_COLLECT_TICKS = 25; // intake 開啟 0.5s 撿 1 球
const L18_PASS_SCORE = 19;
const L18_MAX_SCORE = 21;

const lesson18: RobotTask = {
  lessonId: "wpilib-1",
  goal: "15 秒自動模式：開出起始區（+5 分）→ 射進 3 球（每球 +4 分，自動外圈）→ 開到球堆撿 2 球（每球 +2 分，練習計分——正式比賽撿球本身不計分，本課用來獎勵完成撿球），總分達標 19 / 21 分。waypointIndex 告訴你現在進行到哪一段。",
  apiDoc: [
    "RobotProgram.periodic() 每 20ms 被呼叫一次；15 秒自動，階段由 SmartDashboard.getNumber(\"WaypointIndex\", 0) 指示（模擬自動推進）",
    "SmartDashboard：Distance 到目標點距離 m、HeadingError 夾角（正值目標在左邊/逆時針，與 arcadeDrive zRotation 同號）、BallsStored 車上球數、TargetRpm 飛輪目標 3500",
    "階段：0 開向路徑點離開起始區（進 0.35m 內 +5）；1 原地射球（到速才開 indexer feed，> 0.3 送球，每進 +4）；2 開向球堆撿球（0.65m 內且 intake > 0.3，每 0.5 秒撿 1 球 +2 練習計分）；3 完成",
    "drive.arcadeDrive(throttle, zRotation, false) 開車；flywheelMotor.setVoltage(v) 控制飛輪，可全程預轉省時間",
    "計分：離開起始區 5 + 射進每球 4 + 撿到每球 2（練習計分），滿分 21，達標 19；15 秒到未完成失敗"
  ],
  sensorNames: ["distance", "headingError", "waypointIndex", "ballsStored", "currentRpm"],
  outputFields: ["throttle", "turn", "intakePower", "voltage", "feed"],
  starter: `// 任務：15 秒自動——開出起始區、射 3 球、撿 2 球，得分達標 19
double throttle = 0;
double turn = 0;
double intakePower = 0;
double voltage = 0;
double feed = 0;

double calculate(double distance, double headingError, double waypointIndex,
                 double ballsStored, double currentRpm) {
  // TODO 1：waypointIndex == 0 或 2 時開車：throttle 依 distance、turn 依 headingError
  //         （夾角大時先放慢前進、先轉向）
  // TODO 2：waypointIndex == 1 時停車射球：voltage 控制飛輪到 3500，到速才 feed
  // TODO 3：waypointIndex == 2 時記得開 intake 撿球；飛輪可以提早預轉省時間
  return 0;
}`,
  hint: "方向：依 WaypointIndex 分段——開車段油門依距離、轉向依夾角（夾角大先減速轉向）；射球段停車、飛輪沿用課 14、到速才開 indexer；撿球段開車同時開 intake。飛輪全程預轉，進射球段不用等加速。",
  timeoutSec: 15,
  create(): RobotSimState {
    const d = makeDrive(0, 0);
    let waypointIndex = 0;
    let ballsStored = 3;
    let rpm = 0;
    let score = 0;
    let hits = 0;
    let shots = 0;
    let collected = 0;
    let collectTicks = 0;
    let cooldownTicks = 0;
    let shotAnimTicks = -1;
    let shotAnimHit = false;
    let ticks = 0;
    const timeoutTicks = Math.round(lesson18.timeoutSec / ROBOT_TICK_SEC);
    const targetPoint = () =>
      waypointIndex === 0 ? L18_WP0 : waypointIndex === 2 ? L18_BALL_CLUSTER : null;
    const nav = () => {
      const p = targetPoint();
      if (!p) return { distance: 0, headingError: 0 };
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      return {
        distance: Math.hypot(dx, dy),
        headingError: normalizeDeg(((Math.atan2(dy, dx) - d.heading) * 180) / Math.PI)
      };
    };
    const stageNames = ["0 開出起始區", "1 射 3 球", "2 撿 2 球", "3 完成"];
    const status = () =>
      "自動 " + stageNames[Math.min(waypointIndex, 3)] + "　得分 " + score + " / " + L18_MAX_SCORE +
      "（達標 " + L18_PASS_SCORE + "）　球 " + ballsStored + "　轉速 " + Math.round(rpm) +
      " RPM　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson18.timeoutSec + " s";
    return {
      sensors() {
        const n = nav();
        return {
          distance: n.distance, headingError: n.headingError,
          waypointIndex, ballsStored, currentRpm: rpm
        };
      },
      step(output) {
        const throttle = out(output, "throttle", -1, 1);
        const turn = out(output, "turn", -1, 1);
        const intake = out(output, "intakePower", -1, 1);
        const voltage = out(output, "voltage", 0, 12);
        const feed = out(output, "feed", 0, 1);
        stepDrive(d, clampValue(throttle + turn, -1, 1), clampValue(throttle - turn, -1, 1), 0.99, 1.01);
        rpm = stepFlywheelRpm(rpm, voltage);
        ticks += 1;
        if (cooldownTicks > 0) cooldownTicks -= 1;
        if (shotAnimTicks >= 0) shotAnimTicks += 1;
        if (waypointIndex === 0 && nav().distance <= L18_REACH_M) {
          score += 5;
          waypointIndex = 1;
        } else if (waypointIndex === 1) {
          if (feed > 0.5 && ballsStored > 0 && cooldownTicks <= 0) {
            shotAnimHit = Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= L16_HIT_TOL_RPM;
            if (shotAnimHit) { hits += 1; score += 4; }
            shots += 1;
            ballsStored -= 1;
            rpm = Math.max(0, rpm - L16_SHOT_DROP_RPM);
            cooldownTicks = L16_FEED_COOLDOWN_TICKS;
            shotAnimTicks = 0;
            if (ballsStored <= 0) waypointIndex = 2;
          }
        } else if (waypointIndex === 2) {
          if (nav().distance <= L18_COLLECT_RANGE_M && intake > 0.3 && collected < 2) {
            collectTicks += 1;
            if (collectTicks >= L18_COLLECT_TICKS) {
              collectTicks = 0;
              collected += 1;
              ballsStored += 1;
              score += 2;
              if (collected >= 2) waypointIndex = 3;
            }
          } else {
            collectTicks = 0;
          }
        }
        const metrics = {
          timeSec: ticks * ROBOT_TICK_SEC, score, hits, shots, collected,
          ballsStored, waypointIndex, rpm
        };
        if (waypointIndex >= 3) {
          const passed = score >= L18_PASS_SCORE;
          return {
            done: true, passed,
            message: passed
              ? "自動流程完成，得分 " + score + " / " + L18_MAX_SCORE + "，達標！"
              : "自動流程完成但得分 " + score + " / " + L18_MAX_SCORE + "，未達標 " + L18_PASS_SCORE + "（射進 " + hits + " / 3 球）——到速才 feed。",
            metrics
          };
        }
        if (ticks >= timeoutTicks) {
          const unmet: string[] = [];
          if (waypointIndex === 0) unmet.push("未開出起始區（距路徑點還 " + nav().distance.toFixed(2) + " m，要進 0.35 m 內）");
          if (waypointIndex <= 1) unmet.push("射球未完成（射進 " + hits + " / 3 球" + (waypointIndex === 1 ? "，車上還剩 " + ballsStored + " 球未射" : "") + "）");
          if (waypointIndex <= 2) unmet.push("撿球未完成（撿到 " + collected + " / 2 球" + (waypointIndex === 2 ? "，距球堆 " + nav().distance.toFixed(2) + " m，要進 0.65 m 內且 intake 馬達 > 0.3" : "") + "）");
          return { done: true, passed: false, message: "15 秒自動時間到，停在階段 " + stageNames[Math.min(waypointIndex, 3)] + "，得分 " + score + " / " + L18_MAX_SCORE + "。未達成：" + unmet.join("；") + "。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const m = makeMapper(w, h, -0.6, 5.8, -1.9, 2.7);
        // 起始區與 Initiation Line
        ctx.fillStyle = "rgba(37, 99, 235, 0.16)";
        ctx.fillRect(m.px(-0.6), m.py(-1.6), m.px(1.0) - m.px(-0.6), m.py(1.6) - m.py(-1.6));
        ctx.strokeStyle = "#60a5fa";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(m.px(1.0), m.py(-1.6));
        ctx.lineTo(m.px(1.0), m.py(1.6));
        ctx.stroke();
        ctx.fillStyle = "#93c5fd";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("起始區", m.px(0.2), m.py(-1.75));
        drawTargetRing(ctx, m.px(L18_WP0.x), m.py(L18_WP0.y), L18_REACH_M * m.scale,
          "路徑點", waypointIndex > 0);
        // 球堆（剩餘未撿的球）
        const clusterLeft = 2 - collected;
        for (let i = 0; i < clusterLeft; i++) {
          drawBall(ctx, m.px(L18_BALL_CLUSTER.x) + (i - 0.5) * 34, m.py(L18_BALL_CLUSTER.y), 14);
        }
        ctx.fillStyle = "#fde68a";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText("球堆", m.px(L18_BALL_CLUSTER.x), m.py(L18_BALL_CLUSTER.y) - 24);
        drawPowerPort(ctx, m.px(5.35), m.py(-0.7), Math.min(34, h * 0.13), "Power Port");
        drawRobotTop(ctx, m.px(d.x), m.py(d.y), d.heading, 44);
        for (let i = 0; i < ballsStored; i++) {
          drawBall(ctx, m.px(d.x) - 16 + i * 18, m.py(d.y) + 34, 9);
        }
        drawStageLabel(ctx, "自動階段 " + stageNames[Math.min(waypointIndex, 3)]);
        drawShotBall(ctx, shotAnimTicks, shotAnimHit, m.px(d.x) + 20, m.py(d.y) - 8, m.px(5.35), m.py(-0.7));
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 19：按鈕綁定與指令組合（git-2） ----------
// 按鈕腳本：t=1s 按吸球鈕 0.5s；吸到球 1s 後按射球鈕 0.5s。
// 按鈕只是瞬間觸發，學員要用欄位 latch 住序列狀態：
// 一鍵吸球（intake + indexer 把球送進來）→ 一鍵瞄準+射球（turn 對準 tx、
// 飛輪到速才 feed）。只在按鈕按住時才輸出，序列做不完。

const L19_TX_START = 13;
const L19_INTAKE_BUTTON_TICK = 50; // t = 1.0s
const L19_BUTTON_HOLD_TICKS = 25; // 按住 0.5s
const L19_COLLECT_TICKS = 50; // intake + indexer 同時開 1s 吸到球

const lesson19: RobotTask = {
  lessonId: "git-2",
  goal: "按鈕綁定一鍵序列：駕駛按一下 A 鈕（吸球），機器人自動吸球；再按一下 B 鈕（射球），自動瞄準（|tx| < 1 度）+ 飛輪到速後射進 1 球（限時 40 秒）。按鈕只按 0.5 秒，序列要自己 latch 住做完（或用 Trigger 綁定）。",
  apiDoc: [
    "RobotProgram.periodic() 每 20ms 被呼叫一次；駕駛按一下 A 鈕（吸球）自動吸球，再按一下 B 鈕（射球）自動瞄準射進 1 球，按鈕只按 0.5 秒，序列要自己 latch",
    "controller.getAButton() / getBButton()（XboxController），也可改用 CommandXboxController 的 Trigger 綁定（pad.a().onTrue(Commands.runOnce(...))）",
    "hasBallSensor.get() 是否吸到球；Limelight tx 正值目標在右邊（起始 +13）；arcadeDrive zRotation 正值向左，瞄準 z 給負值",
    "吸球：intake 與 indexer 同時開啟累計 1 秒吸到球（只開一個吸不到）；indexer 在射球時兼 feed——吸到球後要停下 indexer，等瞄準到速再開，否則立刻射偏",
    "flywheelMotor.setVoltage(v) 控制到 3500 RPM；命中需 |tx| < 1 度且轉速誤差 ≤ 100 RPM，只有 1 球"
  ],
  sensorNames: ["buttonIntake", "buttonShoot", "hasBall", "currentRpm", "tx"],
  outputFields: ["intakePower", "indexerPower", "voltage", "feed", "turn"],
  starter: `// 任務：一鍵吸球、一鍵瞄準射球（按鈕瞬間觸發，序列要 latch）
double state = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;
double turn = 0;

double calculate(double buttonIntake, double buttonShoot, double hasBall,
                 double currentRpm, double tx) {
  // TODO 1：buttonIntake 被按時把 state 切到吸球序列；吸球中 intake 與 indexer 都要開
  // TODO 2：hasBall == 1 後等 buttonShoot，再把 state 切到射球序列
  // TODO 3：射球序列 turn 瞄準 tx、voltage 控制飛輪，|tx| 小且到速才 feed
  return 0;
}`,
  hint: "方向：用 state 狀態機 latch 住序列——A 鈕進吸球（intake 與 indexer 都開），吸到球後停 indexer 等 B 鈕，B 鈕進射球（瞄準＋到速才開 indexer feed）。按鈕邏輯寫反或沒 latch（只在按住時輸出）都完不成序列；也可用 CommandXboxController Trigger 綁定取代手刻 latch。",
  timeoutSec: 40,
  create(): RobotSimState {
    const aim: AimState = { tx: L19_TX_START, omega: 0 };
    let rpm = 0;
    let hasBall = 0;
    let collectTicks = 0;
    let shootButtonTick = -1; // hasBall 後 1s 排程
    let hits = 0;
    let shots = 0;
    let shotAnimTicks = -1;
    let shotAnimHit = false;
    let ticks = 0;
    const timeoutTicks = Math.round(lesson19.timeoutSec / ROBOT_TICK_SEC);
    const buttonIntakeNow = () =>
      ticks >= L19_INTAKE_BUTTON_TICK && ticks < L19_INTAKE_BUTTON_TICK + L19_BUTTON_HOLD_TICKS ? 1 : 0;
    const buttonShootNow = () =>
      shootButtonTick >= 0 && ticks >= shootButtonTick &&
      ticks < shootButtonTick + L19_BUTTON_HOLD_TICKS ? 1 : 0;
    const status = () =>
      "吸球鈕 " + buttonIntakeNow() + "　射球鈕 " + buttonShootNow() + "　hasBall " + hasBall +
      "　tx " + aim.tx.toFixed(1) + " 度　轉速 " + Math.round(rpm) + " RPM　時間 " +
      (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson19.timeoutSec + " s";
    return {
      sensors() {
        return {
          buttonIntake: buttonIntakeNow(), buttonShoot: buttonShootNow(),
          hasBall, currentRpm: rpm, tx: aim.tx
        };
      },
      step(output) {
        const intake = out(output, "intakePower", -1, 1);
        const indexer = out(output, "indexerPower", -1, 1);
        const voltage = out(output, "voltage", 0, 12);
        const feed = out(output, "feed", 0, 1);
        const turn = out(output, "turn", -1, 1);
        stepAim(aim, turn);
        rpm = stepFlywheelRpm(rpm, voltage);
        ticks += 1;
        if (shotAnimTicks >= 0) shotAnimTicks += 1;
        if (!hasBall && intake > 0.3 && indexer > 0.3) {
          collectTicks += 1;
          if (collectTicks >= L19_COLLECT_TICKS) {
            hasBall = 1;
            shootButtonTick = ticks + 50;
          }
        }
        let shotNow = false;
        if (feed > 0.5 && hasBall) {
          shotAnimHit =
            Math.abs(aim.tx) < L16_ALIGN_TOL_DEG &&
            Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= L16_HIT_TOL_RPM;
          if (shotAnimHit) hits += 1;
          shots += 1;
          hasBall = 0;
          rpm = Math.max(0, rpm - L16_SHOT_DROP_RPM);
          shotAnimTicks = 0;
          shotNow = true;
        }
        const metrics = {
          timeSec: ticks * ROBOT_TICK_SEC, hits, shots, hasBall,
          buttonIntakePresses: 1,
          buttonShootPresses: shootButtonTick >= 0 ? 1 : 0,
          tx: aim.tx, rpm
        };
        if (hits >= 1) {
          return { done: true, passed: true, message: "一鍵吸球 + 一鍵瞄準射球完成，按鈕綁定序列正確！", metrics };
        }
        if (shotNow) {
          return { done: true, passed: false, message: "射偏了（射出時 tx = " + aim.tx.toFixed(1) + " 度、轉速 " + Math.round(rpm + L16_SHOT_DROP_RPM) + " RPM），只有 1 球——射球序列要等對準且到速才 feed。", metrics };
        }
        if (ticks >= timeoutTicks) {
          return { done: true, passed: false, message: "40 秒到，序列未完成（hasBallSensor = " + hasBall + "）——按鈕只按 0.5 秒，要用欄位 latch 住序列；吸球需 intake 與 indexer 同時開啟。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cy = (h - 26) / 2;
        const robotX = w * 0.2;
        const robotY = cy + 16;
        const portX = w * 0.86;
        const portY = cy - 34;
        const heading = (-aim.tx * Math.PI) / 180;
        ctx.strokeStyle = Math.abs(aim.tx) < L16_ALIGN_TOL_DEG ? "#22c55e" : "rgba(245, 166, 35, 0.6)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(robotX, robotY);
        ctx.lineTo(robotX + Math.cos(heading) * w * 0.6, robotY + Math.sin(heading) * w * 0.6);
        ctx.stroke();
        ctx.setLineDash([]);
        drawPowerPort(ctx, portX, portY, Math.min(38, h * 0.15), "Power Port");
        drawRobotTop(ctx, robotX, robotY, heading, 48);
        if (hasBall) {
          drawBall(ctx, robotX, robotY, 13);
        } else if (shots === 0) {
          drawBall(ctx, robotX - 52, robotY + 30, 14);
          ctx.fillStyle = "#fde68a";
          ctx.font = "11px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("待吸入", robotX - 52, robotY + 56);
        }
        // 駕駛站按鈕
        drawButtonIndicator(ctx, w * 0.44, 34, "吸球", buttonIntakeNow() === 1);
        drawButtonIndicator(ctx, w * 0.44 + 52, 34, "射球", buttonShootNow() === 1);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("駕駛站按鈕", w * 0.44 + 26, 66);
        // 序列清單
        const aligned = Math.abs(aim.tx) < L16_ALIGN_TOL_DEG;
        const steps = [
          "1 吸球 " + (hasBall || hits ? "✓" : "…"),
          "2 瞄準 " + (aligned ? "✓" : "…"),
          "3 射球 " + (hits ? "✓" : "…")
        ];
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "left";
        steps.forEach((s, i) => {
          ctx.fillStyle = s.includes("✓") ? "#86efac" : "#cbd5e1";
          ctx.fillText(s, 14, 30 + i * 20);
        });
        drawShotBall(ctx, shotAnimTicks, shotAnimHit, robotX + 24, robotY - 10, portX, portY);
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 課 20：完整比賽與匯出（ir-4） ----------
// 自動 15s（phase = 0）+ 手動（phase = 1），waypoint 流程模擬推進：
// 0 開出起始區（+5）→ 1 自動射 3 球（每球 +4，tx 起始 +7 要瞄準）
// → 2 撿 2 球 → 3 手動射球（駕駛按射球鈕後一鍵瞄準射 2 球，每球 +2）
// → 4 開到第二球堆撿 2 球 → 5 手動再射 2 球（按鈕再觸發，每球 +2）→ 6 完成。
// 滿分 25，達標 21。自動未做完 15s 一到直接切手動段（分數就拿不到）。

const L20_AUTO_TICKS = 750; // 15s
const L20_WP0 = { x: 2.5, y: 0 };
const L20_CLUSTER_AUTO = { x: 4.3, y: 1.3 };
const L20_CLUSTER_TELEOP = { x: 5.6, y: -1.1 };
const L20_PASS_SCORE = 21;
const L20_MAX_SCORE = 25;

const lesson20: RobotTask = {
  lessonId: "ir-4",
  goal: "完整比賽：自動 15 秒（開出起始區 +5、射 3 球每球 +4、撿 2 球不計分）接手動（按 B 鈕一鍵瞄準射 2 球、再撿 2 球不計分、再射 2 球，手動每球 +2），總分達標 21 / 25 分（總限時 45 秒）。撿球本身不計分（與正式比賽相同），分數來自離開起始區與射進的球。通過後即可匯出你的完整 WPILib 專案。",
  apiDoc: [
    "RobotProgram.periodic() 每 20ms 被呼叫一次；自動 15 秒接手動，總限時 45 秒",
    "SmartDashboard：Phase（0 自動/1 手動）、WaypointIndex 階段、Distance/HeadingError（正值目標在左邊/逆時針）、BallsStored、TargetRpm；Limelight tx 正值目標在右邊，arcadeDrive zRotation 正值向左",
    "階段：0 開出起始區（+5）→ 1 自動射 3 球（tx 起始 +7，每球 +4）→ 2 撿 2 球（intake+indexer 都開，不計分）→ 3 手動射球（等 B 鈕觸發，tx -11，每球 +2）→ 4 再撿 2 球 → 5 手動再射（tx +10）→ 6 完成",
    "controller.getBButton() 手動射球鈕（按 0.5 秒，要 latch，換段重置）；indexer > 0.3 為 feed，|tx| < 1 度且飛輪到速才命中",
    "自動 15 秒一到未做完直接跳階段 3，沒拿到的分數補不回來；總分達標 21 / 25"
  ],
  sensorNames: ["phase", "distance", "headingError", "waypointIndex", "ballsStored", "currentRpm", "tx", "buttonShoot"],
  outputFields: ["throttle", "turn", "intakePower", "indexerPower", "voltage", "feed"],
  starter: `// 任務：完整比賽——自動 15 秒 + 手動兩輪射球，總分達標 21
double shootLatch = 0;
double lastWaypoint = -1;
double throttle = 0;
double turn = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;

double calculate(double phase, double distance, double headingError,
                 double waypointIndex, double ballsStored, double currentRpm,
                 double tx, double buttonShoot) {
  // TODO 1：開車段（waypointIndex 0、2、4）：throttle 依 distance、turn 依 headingError，
  //         撿球段（2、4）同時開 intake 與 indexer
  // TODO 2：射球段（1、3、5）：turn 瞄準 tx、voltage 控制飛輪，|tx| 小且到速才 feed
  // TODO 3：手動射球段要等 buttonShoot 觸發後才射（latch，換段時重置）
  return 0;
}`,
  hint: "方向：把前面學的組合起來——開車段同課 18（油門依距離、轉向依夾角，夾角大先減速），撿球段 intake 與 indexer 都開；射球段同課 16（瞄準、飛輪前饋＋回授、對準且到速才開 indexer）；手動段用 latch 記住 B 鈕，換段時重置 latch。飛輪全程預轉省時間。",
  timeoutSec: 45,
  create(): RobotSimState {
    const d = makeDrive(0, 0);
    const aim: AimState = { tx: 0, omega: 0 };
    let waypointIndex = 0;
    let ballsStored = 3;
    let rpm = 0;
    let score = 0;
    let hits = 0;
    let autoHits = 0;
    let teleopHits = 0;
    let shots = 0;
    let collectedThisStage = 0;
    let collectTicks = 0;
    let cooldownTicks = 0;
    let shootEnabled = false; // 手動射球段安全互鎖
    let shootButtonTick = -1;
    let shotAnimTicks = -1;
    let shotAnimHit = false;
    let ticks = 0;
    const timeoutTicks = Math.round(lesson20.timeoutSec / ROBOT_TICK_SEC);
    const phaseNow = () => (ticks < L20_AUTO_TICKS ? 0 : 1);
    const isShootStage = () => waypointIndex === 1 || waypointIndex === 3 || waypointIndex === 5;
    const targetPoint = () =>
      waypointIndex === 0 ? L20_WP0 :
      waypointIndex === 2 ? L20_CLUSTER_AUTO :
      waypointIndex === 4 ? L20_CLUSTER_TELEOP : null;
    const nav = () => {
      const p = targetPoint();
      if (!p) return { distance: 0, headingError: 0 };
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      return {
        distance: Math.hypot(dx, dy),
        headingError: normalizeDeg(((Math.atan2(dy, dx) - d.heading) * 180) / Math.PI)
      };
    };
    const buttonShootNow = () =>
      shootButtonTick >= 0 && ticks >= shootButtonTick &&
      ticks < shootButtonTick + L19_BUTTON_HOLD_TICKS ? 1 : 0;
    const enterShootStage = (stage: number, txStart: number, buttonDelayTicks: number) => {
      waypointIndex = stage;
      aim.tx = txStart;
      aim.omega = 0;
      shootEnabled = stage === 1; // 自動射球不需按鈕
      shootButtonTick = buttonDelayTicks >= 0 ? ticks + buttonDelayTicks : -1;
    };
    const stageNames = [
      "0 開出起始區", "1 自動射 3 球", "2 撿 2 球",
      "3 手動射球", "4 再撿 2 球", "5 手動再射", "6 完成"
    ];
    const status = () =>
      (phaseNow() === 0
        ? "自動 AUTO 剩 " + Math.max(0, (L20_AUTO_TICKS - ticks) * ROBOT_TICK_SEC).toFixed(1) + " s"
        : "手動 TELEOP") +
      "　階段 " + stageNames[Math.min(waypointIndex, 6)] + "　得分 " + score + " / " + L20_MAX_SCORE +
      "（達標 " + L20_PASS_SCORE + "）　球 " + ballsStored + "　tx " + aim.tx.toFixed(1) +
      " 度　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / " + lesson20.timeoutSec + " s";
    return {
      sensors() {
        const n = nav();
        return {
          phase: phaseNow(), distance: n.distance, headingError: n.headingError,
          waypointIndex, ballsStored, currentRpm: rpm, tx: aim.tx,
          buttonShoot: buttonShootNow()
        };
      },
      step(output) {
        const throttle = out(output, "throttle", -1, 1);
        const turn = out(output, "turn", -1, 1);
        const intake = out(output, "intakePower", -1, 1);
        const indexer = out(output, "indexerPower", -1, 1);
        const voltage = out(output, "voltage", 0, 12);
        const feed = out(output, "feed", 0, 1);
        if (isShootStage()) {
          stepAim(aim, turn);
          stepDrive(d, clampValue(throttle + turn, -1, 1), clampValue(throttle - turn, -1, 1), 0.99, 1.01);
        } else {
          stepDrive(d, clampValue(throttle + turn, -1, 1), clampValue(throttle - turn, -1, 1), 0.99, 1.01);
        }
        rpm = stepFlywheelRpm(rpm, voltage);
        ticks += 1;
        if (cooldownTicks > 0) cooldownTicks -= 1;
        if (shotAnimTicks >= 0) shotAnimTicks += 1;
        if (buttonShootNow() === 1) shootEnabled = true;
        // 自動時間到：未做完直接切手動射球段。
        if (ticks === L20_AUTO_TICKS && waypointIndex < 3) {
          enterShootStage(3, -11, 50);
        }
        if (waypointIndex === 0 && nav().distance <= L18_REACH_M) {
          score += 5;
          enterShootStage(1, 7, -1);
        } else if (isShootStage()) {
          if (feed > 0.5 && shootEnabled && ballsStored > 0 && cooldownTicks <= 0) {
            shotAnimHit =
              Math.abs(aim.tx) < L16_ALIGN_TOL_DEG &&
              Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= L16_HIT_TOL_RPM;
            if (shotAnimHit) {
              hits += 1;
              if (waypointIndex === 1) { autoHits += 1; score += 4; }
              else { teleopHits += 1; score += 2; }
            }
            shots += 1;
            ballsStored -= 1;
            rpm = Math.max(0, rpm - L16_SHOT_DROP_RPM);
            cooldownTicks = L16_FEED_COOLDOWN_TICKS;
            shotAnimTicks = 0;
          }
          if (ballsStored <= 0) {
            if (waypointIndex === 1) {
              waypointIndex = 2;
              collectedThisStage = 0;
              collectTicks = 0;
            } else if (waypointIndex === 3 && phaseNow() === 1) {
              waypointIndex = 4;
              collectedThisStage = 0;
              collectTicks = 0;
            } else if (waypointIndex === 5) {
              waypointIndex = 6;
            }
          }
        } else if (waypointIndex === 2 || waypointIndex === 4) {
          if (nav().distance <= L18_COLLECT_RANGE_M && intake > 0.3 && indexer > 0.3 &&
              collectedThisStage < 2) {
            collectTicks += 1;
            if (collectTicks >= L18_COLLECT_TICKS) {
              collectTicks = 0;
              collectedThisStage += 1;
              ballsStored += 1;
              if (collectedThisStage >= 2) {
                if (waypointIndex === 2) {
                  // 自動撿完等手動段開始（按鈕在 phase 切換後 1 秒觸發）。
                  enterShootStage(3, -11, Math.max(0, L20_AUTO_TICKS - ticks) + 50);
                } else {
                  enterShootStage(5, 10, 50);
                }
              }
            }
          } else {
            collectTicks = 0;
          }
        }
        const metrics = {
          timeSec: ticks * ROBOT_TICK_SEC, score, hits, autoHits, teleopHits, shots,
          ballsStored, waypointIndex, phase: phaseNow(), tx: aim.tx, rpm
        };
        if (waypointIndex >= 6) {
          const passed = score >= L20_PASS_SCORE;
          return {
            done: true, passed,
            message: passed
              ? "完整比賽打完，總分 " + score + " / " + L20_MAX_SCORE + "，達標！可以匯出你的機器人程式了。"
              : "比賽打完但總分 " + score + " / " + L20_MAX_SCORE + "，未達標 " + L20_PASS_SCORE + "（自動進 " + autoHits + " 球、手動進 " + teleopHits + " 球）——瞄準對齊且到速才 feed。",
            metrics
          };
        }
        if (ticks >= timeoutTicks) {
          const unmet: string[] = [];
          if (waypointIndex === 0) unmet.push("未開出起始區（距路徑點還 " + nav().distance.toFixed(2) + " m）");
          if (waypointIndex <= 1) unmet.push("自動射球未完成（自動射進 " + autoHits + " / 3 球）");
          if (waypointIndex === 2 || waypointIndex === 4) unmet.push("撿球未完成（本段撿到 " + collectedThisStage + " / 2 球，距球堆 " + nav().distance.toFixed(2) + " m，要進 0.65 m 內且 intake、indexer 都 > 0.3）");
          else if (waypointIndex < 2) unmet.push("尚未撿到自動段的 2 球");
          if (waypointIndex === 3 || waypointIndex === 5) unmet.push("手動射球未完成（手動射進 " + teleopHits + " 球，車上還剩 " + ballsStored + " 球；檢查按鈕 latch、|tx| < 1 度與飛輪到速才 feed）");
          else if (waypointIndex < 3) unmet.push("尚未進入手動射球");
          if (waypointIndex === 4) unmet.push("尚未完成最後手動射球");
          return { done: true, passed: false, message: "45 秒到，比賽未打完（階段 " + stageNames[Math.min(waypointIndex, 6)] + "，得分 " + score + " / " + L20_MAX_SCORE + "，達標 " + L20_PASS_SCORE + "）。未達成：" + unmet.join("；") + "。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const m = makeMapper(w, h, -0.6, 6.6, -2.2, 2.7);
        ctx.fillStyle = "rgba(37, 99, 235, 0.16)";
        ctx.fillRect(m.px(-0.6), m.py(-1.8), m.px(1.0) - m.px(-0.6), m.py(1.8) - m.py(-1.8));
        ctx.strokeStyle = "#60a5fa";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(m.px(1.0), m.py(-1.8));
        ctx.lineTo(m.px(1.0), m.py(1.8));
        ctx.stroke();
        ctx.fillStyle = "#93c5fd";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("起始區", m.px(0.2), m.py(-1.95));
        drawTargetRing(ctx, m.px(L20_WP0.x), m.py(L20_WP0.y), L18_REACH_M * m.scale,
          "路徑點", waypointIndex > 0);
        const autoClusterLeft = waypointIndex < 2 ? 2 :
          waypointIndex === 2 ? 2 - collectedThisStage : 0;
        for (let i = 0; i < autoClusterLeft; i++) {
          drawBall(ctx, m.px(L20_CLUSTER_AUTO.x) + (i - 0.5) * 34, m.py(L20_CLUSTER_AUTO.y), 14);
        }
        const teleopClusterLeft = waypointIndex < 4 ? 2 :
          waypointIndex === 4 ? 2 - collectedThisStage : 0;
        for (let i = 0; i < teleopClusterLeft; i++) {
          drawBall(ctx, m.px(L20_CLUSTER_TELEOP.x) + (i - 0.5) * 34, m.py(L20_CLUSTER_TELEOP.y), 14);
        }
        ctx.fillStyle = "#fde68a";
        ctx.font = "bold 11px sans-serif";
        ctx.fillText("球堆", m.px(L20_CLUSTER_AUTO.x), m.py(L20_CLUSTER_AUTO.y) - 24);
        ctx.fillText("球堆 2", m.px(L20_CLUSTER_TELEOP.x), m.py(L20_CLUSTER_TELEOP.y) + 34);
        drawPowerPort(ctx, m.px(6.25), m.py(0.4), Math.min(34, h * 0.13), "Power Port");
        drawRobotTop(ctx, m.px(d.x), m.py(d.y), d.heading, 44);
        for (let i = 0; i < ballsStored; i++) {
          drawBall(ctx, m.px(d.x) - 16 + i * 18, m.py(d.y) + 34, 9);
        }
        drawStageLabel(ctx, (phaseNow() === 0 ? "自動 AUTO" : "手動 TELEOP") +
          "　階段 " + stageNames[Math.min(waypointIndex, 6)]);
        drawButtonIndicator(ctx, w - 44, 34, "射球", buttonShootNow() === 1);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "right";
        ctx.fillText("得分 " + score + " / " + L20_MAX_SCORE, w - 84, 40);
        drawShotBall(ctx, shotAnimTicks, shotAnimHit, m.px(d.x) + 20, m.py(d.y) - 8, m.px(6.25), m.py(0.4));
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};


// ---------- 部件進階課 21：控制盤轉盤 Router（router-1） ----------
// 2020 Infinite Recharge：旋轉控制同方向 3–5 圈停下（超過 5 圈失敗），
// 之後 FMS 給指定顏色，位置控制把該顏色對齊感測器並維持（模擬 1 秒，
// 真實比賽 5 秒）。顏色 0=紅 1=黃 2=藍 3=綠，盤面 8 扇區循環。

const PANEL_COLORS = ["#ef4444", "#eab308", "#3b82f6", "#22c55e"];
const PANEL_COLOR_NAMES = ["紅", "黃", "藍", "綠"];

const lesson21: RobotTask = {
  lessonId: "router-1",
  goal: "控制盤轉盤：先同方向轉 3–5 圈停下（旋轉控制，超過 5 圈失敗），再依 FMS 指定顏色把該顏色對齊顏色感測器並維持（位置控制，模擬維持 1 秒、真實比賽 5 秒）。限時 45 秒。",
  apiDoc: [
    "ControlPanelSubsystem.periodic() 每 20ms 呼叫；routerMotor.set(power) 帶動摩擦輪轉盤（power 1 約 0.75 圈/秒，勿超速）",
    "colorSensor.getColor() 回傳 Color（red/green/blue 0–1），用最接近的校正值判色；SmartDashboard: ControlPanelCurrentColor 目前顏色編號（0紅1黃2藍3綠）、ControlPanelRotations 已轉圈數、ControlPanelTargetColor FMS 指定顏色（位置控制階段才出現，未出現為 -1）",
    "旋轉控制：同方向轉滿 3 圈後停下（3–5 圈內），停穩 0.5 秒進入位置控制；超過 5 圈計數重置＝失敗",
    "位置控制：慢速轉到目前顏色 = FMS 指定顏色後停下維持（模擬 1 秒，真實 5 秒）；顏色感測器位置與計分感測器有偏移時真機要校正，本模擬同位置",
    "驗收：旋轉控制 3–5 圈＋位置控制對齊維持，兩段都完成"
  ],
  sensorNames: ["currentColor", "targetColor", "rotations", "phase"],
  outputFields: ["routerPower"],
  starter: `// TODO 任務：轉盤旋轉控制 3-5 圈停下，再對齊 FMS 顏色
double routerPower = 0;
double calculate(double currentColor, double targetColor, double rotations, double phase) {
  return 0;
}`,
  hint: "方向：階段 0 中速轉、接近 3 圈減速停下（不要衝過 5 圈）；階段 1 慢速轉，顏色對了就停。顏色邊界會混色，停穩才算數。",
  timeoutSec: 45,
  create(): RobotSimState {
    let angle = 0; // 盤面累計角度（度）
    let vel = 0; // 度/秒
    let phase = 0;
    let targetColor = -1;
    let stopTicks = 0;
    let holdTicks = 0;
    let ticks = 0;
    const colorAt = () => {
      const sector = Math.floor((((angle % 360) + 360) % 360) / 45);
      return sector % 4;
    };
    const rotations = () => Math.abs(angle) / 360;
    const status = () =>
      (phase === 0 ? "旋轉控制：已轉 " + rotations().toFixed(2) + " / 3–5 圈" :
        "位置控制：目前 " + PANEL_COLOR_NAMES[colorAt()] + "、FMS 指定 " +
        (targetColor >= 0 ? PANEL_COLOR_NAMES[targetColor] : "?")) +
      "　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / 45 s";
    return {
      sensors() {
        return { currentColor: colorAt(), targetColor, rotations: rotations(), phase };
      },
      step(output) {
        const power = out(output, "routerPower", -1, 1);
        const k = 1 - Math.exp(-ROBOT_TICK_SEC / 0.3);
        vel += (power * 270 - vel) * k;
        angle += vel * ROBOT_TICK_SEC;
        ticks += 1;
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, rotations: rotations(), phase, currentColor: colorAt(), targetColor };
        if (phase === 0) {
          if (rotations() > 5.05) {
            return { done: true, passed: false, message: "轉超過 5 圈，旋轉控制計數重置——接近 3 圈就要減速停下。", metrics };
          }
          if (rotations() >= 3 && Math.abs(vel) < 8) {
            stopTicks += 1;
            if (stopTicks >= 25) {
              phase = 1;
              targetColor = (colorAt() + 2) % 4;
              holdTicks = 0;
            }
          } else stopTicks = 0;
        } else {
          if (colorAt() === targetColor && Math.abs(vel) < 8) {
            holdTicks += 1;
            if (holdTicks >= 50) {
              return { done: true, passed: true, message: "旋轉控制＋FMS 顏色位置控制完成！真實比賽位置控制要維持 5 秒。", metrics };
            }
          } else holdTicks = 0;
        }
        if (ticks >= Math.round(lesson21.timeoutSec / ROBOT_TICK_SEC)) {
          return { done: true, passed: false, message: "45 秒到還沒完成——先轉滿 3 圈停下，再慢速對齊 FMS 顏色。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cx = w / 2, cy = (h - 26) / 2, r = Math.min(w, h - 26) * 0.36;
        for (let i = 0; i < 8; i++) {
          const a0 = ((i * 45 + angle) * Math.PI) / 180;
          ctx.fillStyle = PANEL_COLORS[i % 4];
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, r, a0, a0 + Math.PI / 4);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = "#0f172a";
        ctx.beginPath(); ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2); ctx.fill();
        // 感測器位置（盤面上方）
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy - r - 18); ctx.lineTo(cx + 10, cy - r - 18); ctx.lineTo(cx, cy - r - 2);
        ctx.closePath(); ctx.fill();
        ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("顏色感測器：" + PANEL_COLOR_NAMES[colorAt()], cx, cy - r - 26);
        if (phase === 1 && targetColor >= 0) {
          ctx.fillStyle = PANEL_COLORS[targetColor];
          ctx.fillText("FMS 指定：" + PANEL_COLOR_NAMES[targetColor], cx, cy + r + 22);
        }
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 部件進階課 22：吊掛 Climber（climber-1） ----------
// 伸縮臂勾桿（armPower）→ 雙絞盤同步拉升（left/rightWinchPower），
// 電流限制與平衡（tilt）判定；臂未伸出就拉升或全功率硬拉電流超限失敗。

const lesson22: RobotTask = {
  lessonId: "climber-1",
  goal: "吊掛：先伸出伸縮臂勾住橫桿，再用雙絞盤同步把機器人拉升到 1.15m 以上並保持平衡（傾斜 ≤3 度）維持 1 秒。電流超過安全上限持續 0.5 秒失敗（臂未勾好就拉、全功率硬拉都會超限）。限時 35 秒。",
  apiDoc: [
    "ClimberSubsystem.periodic() 每 20ms 呼叫；armMotor.set(power) 伸縮臂（>0.3 伸出，約 1.5 秒全伸）",
    "leftWinchMotor/rightWinchMotor.set(power) 雙絞盤（CAN 7/8）；SmartDashboard: ClimberHeight 高度 m、ClimberCurrent 電流 A；tilt 由陀螺儀概念提供（Dashboard 無，模擬感測）",
    "臂未全伸（勾桿）就拉升：電流暴增；winch power 太大電流也超限——安全電流限制約 40A，模擬持續 >55A 失敗",
    "左右絞盤出力不一致會傾斜；到達高度後給小 holding power 防下滑並維持平衡",
    "驗收：高度 ≥1.15m、|傾斜| ≤3 度、維持 1 秒，電流未超限"
  ],
  sensorNames: ["heightM", "tiltDeg", "currentAmps", "armExtended"],
  outputFields: ["armPower", "leftWinchPower", "rightWinchPower"],
  starter: `// TODO 任務：伸臂勾桿、雙絞盤同步拉升、保持平衡
double armPower = 0;
double leftWinchPower = 0;
double rightWinchPower = 0;
double calculate(double heightM, double tiltDeg, double currentAmps, double armExtended) {
  return 0;
}`,
  hint: "方向：狀態機分段——先伸臂等勾好，再雙絞盤同出力中速拉升（電流看 ClimberCurrent），接近目標減速，小出力保持高度與平衡。",
  timeoutSec: 35,
  create(): RobotSimState {
    let arm = 0; // 0..1
    let height = 0;
    let tilt = 0;
    let current = 0;
    let overTicks = 0;
    let holdTicks = 0;
    let ticks = 0;
    const status = () =>
      "高度 " + height.toFixed(2) + " / 1.15 m　傾斜 " + tilt.toFixed(1) + "°　電流 " +
      current.toFixed(0) + " A　臂 " + Math.round(arm * 100) + "%　時間 " +
      (ticks * ROBOT_TICK_SEC).toFixed(1) + " / 35 s";
    return {
      sensors() {
        return { heightM: height, tiltDeg: tilt, currentAmps: current, armExtended: arm };
      },
      step(output) {
        const armPower = out(output, "armPower", -1, 1);
        const left = out(output, "leftWinchPower", -1, 1);
        const right = out(output, "rightWinchPower", -1, 1);
        ticks += 1;
        if (armPower > 0.3) arm = Math.min(1, arm + ROBOT_TICK_SEC / 1.5);
        else if (armPower < -0.3) arm = Math.max(0, arm - ROBOT_TICK_SEC / 1.5);
        const avg = (left + right) / 2;
        current = 8 + Math.max(0, avg) * 55 + (arm < 0.9 && avg > 0.3 ? 35 : 0);
        if (arm >= 0.9) {
          height += (avg * 0.35 - (avg < 0.12 ? 0.05 : 0)) * ROBOT_TICK_SEC;
          height = clampValue(height, 0, 1.45);
        }
        tilt += ((left - right) * 10 - tilt * 0.15) * ROBOT_TICK_SEC;
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, heightM: height, tiltDeg: tilt, currentAmps: current, armExtended: arm };
        if (current > 55) {
          overTicks += 1;
          if (overTicks >= 25) {
            return { done: true, passed: false, message: "電流超限持續過久——臂先勾好、絞盤不要全功率硬拉（安全電流限制）。", metrics };
          }
        } else overTicks = 0;
        if (Math.abs(tilt) > 12) {
          return { done: true, passed: false, message: "傾斜過大——雙絞盤要同步出力保持平衡。", metrics };
        }
        if (height >= 1.15 && Math.abs(tilt) <= 3) {
          holdTicks += 1;
          if (holdTicks >= 50) {
            return { done: true, passed: true, message: "吊掛完成：高度達標、平衡維持、電流在安全範圍！", metrics };
          }
        } else holdTicks = 0;
        if (ticks >= Math.round(lesson22.timeoutSec / ROBOT_TICK_SEC)) {
          return { done: true, passed: false, message: "35 秒到還沒吊掛完成（高度 " + height.toFixed(2) + "m）——先伸臂勾桿，再同步拉升。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const groundY = h - 70;
        const barY = 60;
        const pxPerM = (groundY - barY) / 1.6;
        ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(w * 0.2, barY); ctx.lineTo(w * 0.8, barY); ctx.stroke();
        ctx.fillStyle = "#e2e8f0"; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("橫桿", w / 2, barY - 10);
        const robotY = groundY - height * pxPerM;
        ctx.save();
        ctx.translate(w / 2, robotY);
        ctx.rotate((tilt * Math.PI) / 180);
        ctx.fillStyle = "#2563eb";
        ctx.fillRect(-55, -18, 110, 36);
        ctx.fillStyle = "#1f2937";
        ctx.fillRect(-48, -12, 96, 24);
        ctx.restore();
        // 伸縮臂
        ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(w / 2, robotY - 18);
        ctx.lineTo(w / 2, robotY - 18 - arm * Math.max(0, robotY - 18 - barY));
        ctx.stroke();
        ctx.strokeStyle = "rgba(226,232,240,0.6)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(20, groundY + 18); ctx.lineTo(w - 20, groundY + 18); ctx.stroke();
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 部件進階課 23：視覺辨識擴充（vision-2） ----------
// Limelight tx/ty/tv：ty 三角距離估算、光線干擾 tv 閃斷時不可射球、
// AprilTag 概念（課文）；兩段距離各射 1 球。

const lesson23: RobotTask = {
  lessonId: "vision-2",
  goal: "視覺擴充：用 Limelight ty 估算距離、tx 自動瞄準、飛輪依距離到速後射球，兩個距離各進 1 球。光線干擾會讓 tv 閃斷（看不到目標），tv=0 時射球必失手——先確認 tv 再射。限時 40 秒。",
  apiDoc: [
    "RobotProgram.periodic() 每 20ms 呼叫；limelight NetworkTable: tx 水平偏移角（正=目標在右）、ty 垂直偏移角、tv 是否看到目標（1/0）",
    "距離估算：相機高 0.6m、仰角 25 度、目標高 2.6m，distance = (2.6-0.6) / tan(25°+ty)；目標轉速 = 2200 + 400×distance",
    "drive.arcadeDrive(0, zRotation, false) 瞄準（z 正=向左，tx 正要給負）；flywheelMotor.setVoltage(v) 前饋+回授；indexerMotor >0.3 送球",
    "光線干擾：tv 會週期性閃斷約 0.6 秒，期間 tx/ty 不可信，禁止射球；命中需 |tx|<1 度、轉速誤差 ≤100 RPM、tv=1",
    "驗收：兩段距離（2.5m、4.0m）各進 1 球"
  ],
  sensorNames: ["tx", "ty", "tv", "currentRpm"],
  outputFields: ["turn", "voltage", "feed"],
  starter: `// TODO 任務：ty 估距、tx 瞄準、tv 確認後射球
double turn = 0;
double voltage = 0;
double feed = 0;
double calculate(double tx, double ty, double tv, double currentRpm) {
  return 0;
}`,
  hint: "方向：距離用 ty 公式算（不要用 ta 面積），轉速隨距離變；射球條件三個一起看：tv=1、|tx| 夠小、轉速到速。tv 閃斷時停手等它回來。",
  timeoutSec: 40,
  create(): RobotSimState {
    const distances = [2.5, 4.0];
    const txStarts = [12, -10];
    let stage = 0;
    let tx = txStarts[0];
    let turnVel = 0;
    let rpm = 0;
    let ticks = 0;
    let feedCooldown = 0;
    const distance = () => distances[Math.min(stage, 1)];
    const ty = () => (Math.atan2(2.0, distance()) * 180) / Math.PI - 25;
    const tv = () => (ticks % 220 >= 190 ? 0 : 1); // 每 4.4 秒閃斷 0.6 秒
    const status = () =>
      "距離 " + distance().toFixed(1) + " m　tx " + tx.toFixed(1) + "°　ty " + ty().toFixed(1) +
      "°　tv " + tv() + "　飛輪 " + Math.round(rpm) + " RPM　已進 " + stage + " / 2　時間 " +
      (ticks * ROBOT_TICK_SEC).toFixed(1) + " / 40 s";
    return {
      sensors() {
        return { tx, ty: ty(), tv: tv(), currentRpm: rpm };
      },
      step(output) {
        const turn = out(output, "turn", -1, 1);
        const voltage = out(output, "voltage", 0, 12);
        const feed = out(output, "feed", 0, 1);
        ticks += 1;
        const k = 1 - Math.exp(-ROBOT_TICK_SEC / 0.25);
        turnVel += (turn * 90 - turnVel) * k; // turn 正=向左，tx 減小
        tx -= turnVel * ROBOT_TICK_SEC;
        rpm = stepFlywheelRpm(rpm, voltage);
        if (feedCooldown > 0) feedCooldown -= 1;
        const targetRpm = 2200 + 400 * distance();
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, tx, ty: ty(), tv: tv(), rpm, targetRpm, ballsRemaining: 2 - stage, distanceM: distance() };
        if (feed > 0.3 && feedCooldown === 0) {
          feedCooldown = 25;
          if (tv() === 0) {
            return { done: true, passed: false, message: "tv=0（光線干擾看不到目標）時射球失手——射球前先確認 tv。", metrics };
          }
          if (Math.abs(tx) >= 1 || Math.abs(rpm - targetRpm) > 100) {
            return { done: true, passed: false, message: "沒對準或飛輪未到速就射球打偏（|tx|=" + Math.abs(tx).toFixed(1) + "°、轉速誤差 " + Math.round(Math.abs(rpm - targetRpm)) + " RPM）。", metrics };
          }
          stage += 1;
          rpm -= 450;
          if (stage >= 2) {
            return { done: true, passed: true, message: "兩段距離都命中：ty 估距、tx 瞄準、tv 確認都正確！", metrics };
          }
          tx = txStarts[stage];
        }
        if (ticks >= Math.round(lesson23.timeoutSec / ROBOT_TICK_SEC)) {
          return { done: true, passed: false, message: "40 秒到還沒射完——ty 算距離、tx 瞄準、tv=1 且到速才送球。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cx = w / 2, cy = (h - 26) / 2;
        drawRobotTop(ctx, cx - 140, cy, 0, 52);
        drawPowerPort(ctx, cx + 150, cy - tx * 4, 34, "目標 " + distance().toFixed(1) + "m");
        ctx.strokeStyle = tv() ? "rgba(34,197,94,0.7)" : "rgba(239,68,68,0.7)";
        ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx - 110, cy); ctx.lineTo(cx + 150, cy - tx * 4); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#e2e8f0"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(tv() ? "tv=1 看到目標" : "tv=0 光線干擾", cx, 28);
        drawFlywheel(ctx, cx - 140, cy + 70, 22, ticks * 0.3, Math.round(rpm) + " RPM");
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 部件進階課 24：旋轉砲塔 Turret（turret-1） ----------
// 砲塔角度閉迴路追蹤 tx（不轉車身）、軟限位 ±120 度、飛輪到速射球。

const lesson24: RobotTask = {
  lessonId: "turret-1",
  goal: "旋轉砲塔進階：車身不動，用砲塔馬達追蹤 Limelight tx 對準目標、飛輪到速後射球，兩個方向（+40 度、-55 度）各進 1 球。砲塔軟限位 ±120 度，撞限位硬推失敗。限時 35 秒。",
  apiDoc: [
    "TurretSubsystem.periodic() 每 20ms 呼叫；turretMotor.set(power) 轉砲塔（CAN 9，power 1 約 90 度/秒）",
    "limelight tx：目標相對砲塔瞄準線的偏移（正=目標在右，砲塔要向右轉）；SmartDashboard TurretAngle 砲塔角度、TargetRpm 3500",
    "飛輪 flywheelMotor.setVoltage(v) 前饋+回授；indexerMotor >0.3 送球；命中需 |tx|<1.5 度且轉速誤差 ≤100 RPM",
    "軟限位 ±120 度：接近限位要減速停下，撞限位還硬推（|power|>0.3）失敗——線纜纏繞保護",
    "驗收：兩方向各進 1 球，未撞限位"
  ],
  sensorNames: ["tx", "turretAngle", "currentRpm"],
  outputFields: ["turretPower", "voltage", "feed"],
  starter: `// TODO 任務：砲塔追蹤 tx、飛輪到速射球、守軟限位
double turretPower = 0;
double voltage = 0;
double feed = 0;
double calculate(double tx, double turretAngle, double currentRpm) {
  return 0;
}`,
  hint: "方向：砲塔 power 依 tx 比例（tx 正向右轉給正 power），接近對準減速；角度接近 ±120 度主動停。飛輪全程預轉，到速且對準才送球。",
  timeoutSec: 35,
  create(): RobotSimState {
    const targetAngles = [40, -55];
    let stage = 0;
    let angle = 0;
    let vel = 0;
    let rpm = 0;
    let ticks = 0;
    let feedCooldown = 0;
    const tx = () => targetAngles[Math.min(stage, 1)] - angle;
    const status = () =>
      "砲塔 " + angle.toFixed(0) + "°　tx " + tx().toFixed(1) + "°　飛輪 " + Math.round(rpm) +
      " / 3500 RPM　已進 " + stage + " / 2　時間 " + (ticks * ROBOT_TICK_SEC).toFixed(1) + " / 35 s";
    return {
      sensors() {
        return { tx: tx(), turretAngle: angle, currentRpm: rpm };
      },
      step(output) {
        const power = out(output, "turretPower", -1, 1);
        const voltage = out(output, "voltage", 0, 12);
        const feed = out(output, "feed", 0, 1);
        ticks += 1;
        const k = 1 - Math.exp(-ROBOT_TICK_SEC / 0.2);
        vel += (power * 90 - vel) * k;
        angle = clampValue(angle + vel * ROBOT_TICK_SEC, -125, 125);
        rpm = stepFlywheelRpm(rpm, voltage);
        if (feedCooldown > 0) feedCooldown -= 1;
        const metrics = { timeSec: ticks * ROBOT_TICK_SEC, tx: tx(), turretAngle: angle, rpm, ballsRemaining: 2 - stage };
        if (Math.abs(angle) >= 120 && Math.abs(power) > 0.3) {
          return { done: true, passed: false, message: "砲塔撞軟限位還硬推——接近 ±120 度要減速停下保護線纜。", metrics };
        }
        if (feed > 0.3 && feedCooldown === 0) {
          feedCooldown = 25;
          if (Math.abs(tx()) >= 1.5 || Math.abs(rpm - 3500) > 100) {
            return { done: true, passed: false, message: "砲塔沒對準或飛輪未到速就射球打偏（|tx|=" + Math.abs(tx()).toFixed(1) + "°）。", metrics };
          }
          stage += 1;
          rpm -= 450;
          if (stage >= 2) {
            return { done: true, passed: true, message: "砲塔兩方向都命中：追蹤、到速、限位都正確，可採用進匯出！", metrics };
          }
        }
        if (ticks >= Math.round(lesson24.timeoutSec / ROBOT_TICK_SEC)) {
          return { done: true, passed: false, message: "35 秒到還沒射完——砲塔依 tx 比例追蹤，飛輪預轉到速。", metrics };
        }
        return { done: false, passed: false, message: "", metrics };
      },
      draw(ctx, w, h) {
        drawField(ctx, w, h);
        const cx = w / 2, cy = (h - 26) / 2;
        drawRobotTop(ctx, cx, cy, 0, 64);
        const a = (angle * Math.PI) / 180;
        ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(-a) * 80, cy + Math.sin(-a) * 80);
        ctx.stroke();
        const ta = (targetAngles[Math.min(stage, 1)] * Math.PI) / 180;
        drawPowerPort(ctx, cx + Math.cos(-ta) * 170, cy + Math.sin(-ta) * 170, 30,
          "目標 " + targetAngles[Math.min(stage, 1)] + "°");
        drawFlywheel(ctx, cx - 150, cy + 70, 22, ticks * 0.3, Math.round(rpm) + " RPM");
        drawHud(ctx, w, h, status());
      },
      statusText: status
    };
  }
};

// ---------- 任務註冊表（課 6-24） ----------

export const ROBOT_TASKS: Record<string, RobotTask> = {
  [lesson6.lessonId]: lesson6,
  [lesson7.lessonId]: lesson7,
  [lesson8.lessonId]: lesson8,
  [lesson9.lessonId]: lesson9,
  [lesson10.lessonId]: lesson10,
  [lesson11.lessonId]: lesson11,
  [lesson12.lessonId]: lesson12,
  [lesson13.lessonId]: lesson13,
  [lesson14.lessonId]: lesson14,
  [lesson15.lessonId]: lesson15,
  [lesson16.lessonId]: lesson16,
  [lesson17.lessonId]: lesson17,
  [lesson18.lessonId]: lesson18,
  [lesson19.lessonId]: lesson19,
  [lesson20.lessonId]: lesson20,
  [lesson21.lessonId]: lesson21,
  [lesson22.lessonId]: lesson22,
  [lesson23.lessonId]: lesson23,
  [lesson24.lessonId]: lesson24
};

export const ROBOT_TASK_ORDER: string[] = [
  "wpilib-2", // 課 6 馬達控制器
  "wpilib-3", // 課 7 搖桿與 Arcade Drive
  "sensors-1", // 課 8 編碼器
  "sensors-3", // 課 9 陀螺儀
  "sensors-2", // 課 10 PID 入門
  "ir-3", // 課 11 進球機構
  "command-1", // 課 12 輸送帶與計數
  "command-2", // 課 13 機構協調
  "ir-1", // 課 14 飛輪 PID + 前饋
  "command-3", // 課 15 射球序列
  "sensors-4", // 課 16 Limelight 瞄準
  "ir-2", // 課 17 距離與角度計算
  "wpilib-1", // 課 18 自動模式
  "git-2", // 課 19 按鈕綁定與指令組合
  "ir-4", // 課 20 完整比賽與匯出
  "router-1", // 課 21 控制盤轉盤
  "climber-1", // 課 22 吊掛
  "vision-2", // 課 23 視覺辨識擴充
  "turret-1" // 課 24 旋轉砲塔
];
