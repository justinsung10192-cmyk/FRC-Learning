// 模擬「寫程式控制」：學員寫 Java 子集（欄位 + double calculate(...) 方法），
// 白名單檢查後轉成 JS，在 Web Worker 隔離執行，每 20ms 一 tick 驅動模擬。
// 設計沿用已驗證原型（workspace/proactivity/frc-sim-code-prototype/prototype.mjs）：
// 欄位變成 closure 變數，integral/prevError 等狀態跨 tick 保存，像 Java class field。
// 限制（介面明說）：不支援陣列、字串、class、WPILib 物件；只能用 Math 的常用函式。
import type { SimulationType } from "./simulations";

export interface SimCodeTask {
  goal: string;
  apiDoc: string[];
  sensorNames: string[]; // calculate 參數順序
  outputFields: string[] | null; // null = 用 calculate 回傳值；否則讀這些欄位
  starter: string;
  hint: string;
  timeoutSec: number;
}

export const SIM_CODE_TASKS: Record<SimulationType, SimCodeTask> = {
  flywheel: {
    goal: "寫 PID＋前饋控制，讓飛輪達到 3500 RPM 並穩定在 ±50 RPM 內 1 秒（限時 15 秒）。",
    apiDoc: [
      "calculate(targetRpm, currentRpm)：每 20ms 呼叫一次",
      "回傳電壓 voltage（0～12 V），飛輪穩態轉速約 voltage × 473 RPM",
      "欄位（如 integral）會跨 tick 保存，可用來累積誤差"
    ],
    sensorNames: ["targetRpm", "currentRpm"],
    outputFields: null,
    starter: `// 任務：讓飛輪穩定在 targetRpm（3500 RPM）±50 內
double integral = 0;
double prevError = 0;

double calculate(double targetRpm, double currentRpm) {
  double error = targetRpm - currentRpm;
  // 待完成 1：更新 integral（誤差 × 0.02 秒累加）
  // 待完成 2：算出電壓 = 前饋 + P 項 + I 項
  //         前饋提示：NEO 約 473 RPM/V，維持轉速需要的電壓約 targetRpm / 473
  double voltage = 0;
  // 待完成 3：把 voltage 夾在 0～12 之間再回傳
  prevError = error;
  return voltage;
}`,
    hint: "先只用前饋 targetRpm / 473 看轉速落在哪，再加 P 項（error × 小係數，如 0.002）修正落差；I 項係數要很小（如 integral × 0.00005），太大會震盪。符號寫反飛輪會完全轉不起來。",
    timeoutSec: 15
  },
  chassis: {
    goal: "寫自動駕駛控制，讓機器人開到場上橘色目標點附近（距離 < 30）停下（限時 20 秒）。",
    apiDoc: [
      "calculate(distance, headingError, speed)：每 20ms 呼叫一次",
      "distance：到目標點的距離；headingError：目標方向與車頭的夾角（度，正值目標在右邊）",
      "把輸出寫進欄位 throttle（前進 -1～1）與 turn（轉向 -1～1，正值向右轉）"
    ],
    sensorNames: ["distance", "headingError", "speed"],
    outputFields: ["throttle", "turn"],
    starter: `// 任務：開到橘色目標點附近停下
double throttle = 0;
double turn = 0;

double calculate(double distance, double headingError, double speed) {
  // 待完成 1：turn 依 headingError 比例修正（夾在 -1～1）
  // 待完成 2：throttle 依 distance 決定，越接近目標越慢，避免衝過頭
  //         夾角太大時先轉向、少前進
  return 0;
}`,
    hint: "turn = headingError × 0.03 再夾取；throttle 可用 distance / 200 夾在 0～1，接近目標自動減速。headingError 超過 60 度時 throttle 先給 0，原地轉向對準再走。",
    timeoutSec: 20
  },
  autonomous: {
    goal: "寫自動模式路徑跟隨：先到取球點拿 3 顆球，再到射擊點射球得分，15 秒內完成（自動模式時限）。",
    apiDoc: [
      "calculate(distance, headingError, waypointIndex)：每 20ms 呼叫一次",
      "distance / headingError：到目前路徑點的距離與夾角（度，正值目標在右邊）",
      "waypointIndex：0 = 前往取球點，1 = 前往射擊點，2 = 射球中（不用控制）",
      "把輸出寫進欄位 throttle（-1～1）與 turn（-1～1，正值向右轉）"
    ],
    sensorNames: ["distance", "headingError", "waypointIndex"],
    outputFields: ["throttle", "turn"],
    starter: `// 任務：依序開到取球點、射擊點，15 秒內完成自動模式
double throttle = 0;
double turn = 0;

double calculate(double distance, double headingError, double waypointIndex) {
  // 待完成：跟底盤駕駛一樣，用 headingError 算 turn、distance 算 throttle
  //       自動模式有時間壓力，throttle 可以比手動駕駛更積極，
  //       但接近路徑點仍要減速，否則會繞圈進不了判定範圍
  return 0;
}`,
    hint: "turn = headingError × 0.04 夾取；throttle = distance / 120 夾在 0.25～1（給下限避免太慢），夾角 > 70 度先原地轉。兩個路徑點判定半徑都是 35。",
    timeoutSec: 15
  },
  shooter: {
    goal: "寫射手控制：飛輪加速到 3500 RPM 後射球，3 球全進內側目標得 9 分（限時 20 秒）。轉速差太多就射會打偏。",
    apiDoc: [
      "calculate(targetRpm, currentRpm, ballsRemaining)：每 20ms 呼叫一次",
      "回傳電壓 voltage（0～12 V）控制飛輪；把欄位 shoot 設為 1 表示射球（射完自動歸零）",
      "射球後轉速會掉約 500 RPM，要重新加速；兩次射球至少間隔 1 秒",
      "命中條件：射出瞬間轉速在目標 ±100 RPM 內"
    ],
    sensorNames: ["targetRpm", "currentRpm", "ballsRemaining"],
    outputFields: ["shoot"],
    starter: `// 任務：飛輪到速後射球，3 球全進
double integral = 0;
double shoot = 0;

double calculate(double targetRpm, double currentRpm, double ballsRemaining) {
  double error = targetRpm - currentRpm;
  // 待完成 1：跟飛輪模擬一樣算 voltage（前饋 + P + I，夾 0～12）
  double voltage = 0;
  // 待完成 2：轉速夠接近目標時把 shoot 設為 1，否則設為 0
  shoot = 0;
  return voltage;
}`,
    hint: "voltage 沿用飛輪的 PID＋前饋；shoot 條件用 Math.abs(error) < 50，比命中範圍 ±100 更嚴，留安全邊際。射完轉速會掉，等重新到速再射下一球。",
    timeoutSec: 20
  },
  limelight: {
    goal: "寫 Limelight 瞄準控制，用 tx 偏移角轉向對準目標（|tx| < 1 度並穩定 0.5 秒，限時 10 秒）。",
    apiDoc: [
      "calculate(tx)：每 20ms 呼叫一次，tx 是目標水平偏移角（度，正值目標在右邊）",
      "回傳 turn（-1～1，正值向右轉），tx 每 tick 減少 turn × 0.8 度",
      "轉太快會衝過頭來回震盪，接近目標要減速"
    ],
    sensorNames: ["tx"],
    outputFields: null,
    starter: `// 任務：用 tx 把機器人轉到對準目標（tx 接近 0）
double calculate(double tx) {
  // 待完成：turn 依 tx 比例計算（tx 正值要向右轉），夾在 -1～1
  //       |tx| 很小時回傳 0，避免在目標附近抖動
  double turn = 0;
  return turn;
}`,
    hint: "turn = tx × 0.04 夾取就是比例控制：tx 大轉得快、tx 小自動減速。符號寫反會越轉越偏，tx 直接衝到上限。",
    timeoutSec: 10
  }
};

// 禁用關鍵字：逃逸沙箱與存取外部環境的手段全擋。
const BANNED =
  /\b(window|document|fetch|eval|Function|constructor|prototype|__proto__|globalThis|localStorage|sessionStorage|XMLHttpRequest|import|require|process|setTimeout|setInterval|Worker|postMessage|self|location|navigator|alert|prompt|this|new|class|extends|delete|void|yield|async|await)\b/;
const TYPES = /\b(double|float|int|long|boolean|var)\s+(?=[A-Za-z_$])/g;
const MATH_ALLOWED = new Set([
  "abs", "pow", "sqrt", "min", "max", "PI", "sin", "cos", "tan", "atan2",
  "asin", "acos", "atan", "floor", "ceil", "round", "signum", "exp", "log"
]);

export interface TranspiledStudentCode {
  js: string;
  params: string[];
  fields: string[];
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/.*$/gm, "");
}

// Java 子集 → JS。回傳可交給 Worker 以 new Function 執行的 factory 原始碼。
// 任何不合規都丟出中文錯誤訊息，指出問題。
export function transpileStudentJava(source: string): TranspiledStudentCode {
  if (!source || !source.trim()) throw new Error("程式是空的，請先寫 calculate 方法。");
  if (source.length > 8000) throw new Error("程式太長（上限 8000 字），請精簡。");
  const clean = stripComments(source);
  const banned = clean.match(BANNED);
  if (banned) throw new Error("不允許使用「" + banned[1] + "」，模擬程式只能做數值計算。");
  if (/[[\]`"']/.test(clean)) throw new Error("目前不支援陣列、字串或字串模板，只能用數值與 Math 函式。");
  if (/=>/.test(clean)) throw new Error("目前不支援箭頭函式，請用一般 if / for / while 寫法。");
  // 點號存取只允許 Math.xxx（白名單函式）與小數點。
  const dotRe = /([A-Za-z_$][\w$]*)?\s*\.\s*([A-Za-z_$][\w$]*)/g;
  let dm: RegExpExecArray | null;
  while ((dm = dotRe.exec(clean)) !== null) {
    if (dm[1] !== "Math" || !MATH_ALLOWED.has(dm[2])) {
      throw new Error(
        "不支援「" + (dm[1] || "") + "." + dm[2] + "」，只能用 Math 的常用函式（如 Math.abs、Math.min、Math.max）。"
      );
    }
  }
  const m = clean.match(/double\s+calculate\s*\(([^)]*)\)\s*\{([\s\S]*)\}\s*$/);
  if (!m) {
    throw new Error("找不到 double calculate(...) 方法。格式：欄位宣告在前，最後是 double calculate(參數) { ... }。");
  }
  const fieldsSrc = clean.slice(0, m.index).trim();
  const params = m[1]
    .split(",")
    .map((s) => s.trim().split(/\s+/).pop() || "")
    .filter(Boolean);
  // 欄位區只能是宣告：每句 [修飾詞] 型別 名稱 [= 運算式];
  const fields: string[] = [];
  if (fieldsSrc) {
    for (const stmt of fieldsSrc.split(";")) {
      const s = stmt.trim();
      if (!s) continue;
      const fm = s.match(/^(?:public|private|protected|static|final|\s)*?(?:double|float|int|long|boolean|var)\s+([A-Za-z_$][\w$]*)\s*(=[\s\S]*)?$/);
      if (!fm) {
        throw new Error("calculate 方法外只能宣告欄位（如 double integral = 0;），這一行看不懂：「" + s.slice(0, 40) + "」");
      }
      fields.push(fm[1]);
    }
  }
  const fieldsJs = fieldsSrc
    .replace(/\b(public|private|protected|static|final)\s+/g, "")
    .replace(TYPES, "let ");
  const bodyJs = m[2].replace(TYPES, "let ").replace(/Math\.signum/g, "Math.sign");
  const snapshot = fields.length
    ? "({ " + fields.map((f) => f + ": " + f).join(", ") + " })"
    : "({})";
  const js =
    '"use strict";\n' +
    fieldsJs +
    "\nfunction calculate(" + params.join(", ") + ") {" + bodyJs + "}\n" +
    "return { calculate: calculate, snapshot: function() { return " + snapshot + "; } };";
  return { js, params, fields };
}

// Worker 原始碼（Blob URL 載入）：學員程式只在 Worker 裡執行，
// 無限迴圈時主執行緒逾時 terminate，頁面不會凍結。
export const SIM_CODE_WORKER_SOURCE = `
"use strict";
let student = null;
self.onmessage = function (e) {
  const msg = e.data || {};
  try {
    if (msg.type === "init") {
      const factory = new Function(msg.js);
      student = factory();
      self.postMessage({ type: "ready" });
    } else if (msg.type === "tick") {
      if (!student) throw new Error("程式尚未初始化");
      const value = student.calculate.apply(null, msg.inputs);
      const rawFields = student.snapshot();
      const fields = {};
      for (const k in rawFields) {
        if (typeof rawFields[k] === "number" && isFinite(rawFields[k])) fields[k] = rawFields[k];
      }
      self.postMessage({
        type: "output",
        id: msg.id,
        value: typeof value === "number" && isFinite(value) ? value : 0,
        fields: fields
      });
    }
  } catch (err) {
    self.postMessage({
      type: "error",
      id: msg.id,
      message: err && err.message ? String(err.message) : String(err)
    });
  }
};
`;

export interface StudentTickOutput {
  value: number;
  fields: Record<string, number>;
}

// 瀏覽器端 runner：init/tick 都有逾時，逾時視為無限迴圈並終止 Worker。
export class StudentCodeRunner {
  private worker: Worker;
  private seq = 0;
  private pending: Map<number, { resolve: (v: StudentTickOutput) => void; reject: (e: Error) => void }> = new Map();
  private initWaiter: { resolve: () => void; reject: (e: Error) => void } | null = null;
  private dead = false;

  constructor(js: string) {
    const blob = new Blob([SIM_CODE_WORKER_SOURCE], { type: "text/javascript" });
    this.worker = new Worker(URL.createObjectURL(blob));
    this.worker.onmessage = (e: MessageEvent) => {
      const msg = e.data || {};
      if (msg.type === "ready" && this.initWaiter) {
        this.initWaiter.resolve();
        this.initWaiter = null;
      } else if (msg.type === "output") {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          p.resolve({ value: msg.value, fields: msg.fields || {} });
        }
      } else if (msg.type === "error") {
        const err = new Error("程式執行錯誤：" + msg.message);
        if (this.initWaiter) {
          this.initWaiter.reject(new Error("程式編譯錯誤：" + msg.message));
          this.initWaiter = null;
        } else if (msg.id != null) {
          const p = this.pending.get(msg.id);
          if (p) {
            this.pending.delete(msg.id);
            p.reject(err);
          }
        }
      }
    };
    this.worker.onerror = () => {
      const err = new Error("程式執行環境錯誤，已停止。");
      if (this.initWaiter) { this.initWaiter.reject(err); this.initWaiter = null; }
      this.pending.forEach((p) => p.reject(err));
      this.pending.clear();
    };
    this.js = js;
  }

  private js: string;

  async init(timeoutMs = 1000): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.terminate();
        reject(new Error("程式初始化逾時（欄位初始值可能有無限迴圈），已停止。"));
      }, timeoutMs);
      this.initWaiter = {
        resolve: () => { clearTimeout(timer); resolve(); },
        reject: (e) => { clearTimeout(timer); reject(e); }
      };
      this.worker.postMessage({ type: "init", js: this.js });
    });
  }

  async tick(inputs: number[], timeoutMs = 150): Promise<StudentTickOutput> {
    if (this.dead) throw new Error("程式已停止。");
    const id = ++this.seq;
    return new Promise<StudentTickOutput>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.terminate();
        reject(new Error("程式執行逾時，已強制停止——檢查是不是有無限迴圈（while 條件永遠成立）。"));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); }
      });
      this.worker.postMessage({ type: "tick", id, inputs });
    });
  }

  terminate(): void {
    this.dead = true;
    try { this.worker.terminate(); } catch { /* 已終止 */ }
  }
}
