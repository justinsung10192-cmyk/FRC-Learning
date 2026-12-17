// 模擬「寫程式控制」：學員寫 Java 子集（欄位 + double calculate(...) 方法），
// 白名單檢查後轉成 JS，在 Web Worker 隔離執行，每 20ms 一 tick 驅動模擬。
// 設計沿用已驗證原型（workspace/proactivity/frc-sim-code-prototype/prototype.mjs）：
// 欄位變成 closure 變數，integral/prevError 等狀態跨 tick 保存，像 Java class field。
// 限制（介面明說）：不支援陣列、字串、class、WPILib 物件；只能用 Math 的常用函式。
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
  // 保留換行，讓錯誤訊息的行號對得上學員原始程式。
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/.*$/gm, "");
}

/** 字元位置 → 行號（1 起算）。 */
function lineOf(source: string, index: number): number {
  return source.slice(0, Math.max(0, index)).split("\n").length;
}

/** 把 JS 引擎的英文錯誤翻成中文教學訊息（常見錯誤對照）。 */
export function translateSimError(message: string): string {
  const m = String(message || "");
  const notDefined = m.match(/([A-Za-z_$][\w$]*) is not defined/);
  if (notDefined) {
    return "變數「" + notDefined[1] + "」尚未宣告——檢查拼字，或先用 double " + notDefined[1] + " = 0; 宣告（欄位寫在 calculate 外、區域變數寫在使用前）。";
  }
  const notFunction = m.match(/([\w$.]+) is not a function/);
  if (notFunction) {
    return "「" + notFunction[1] + "」不是可呼叫的函式——檢查 Math 函式名稱拼字（如 Math.abs、Math.min、Math.max）。";
  }
  if (/Unexpected end of input/.test(m)) {
    return "程式突然結束——多半少了結尾的 } 或 )，逐一檢查每個 { 是否都有對應的 }。";
  }
  const unexpected = m.match(/Unexpected token '?([^'\s]+)'?/);
  if (unexpected) {
    return "語法錯誤：這裡不該出現「" + unexpected[1] + "」——常見原因：上一行少了分號 ;、運算子後面少了數字/變數、或括號沒有配對。";
  }
  const unexpectedId = m.match(/Unexpected identifier '?([^'\s]+)'?/);
  if (unexpectedId) {
    return "語法錯誤：「" + unexpectedId[1] + "」出現在不該出現的位置——常見原因：上一行少了分號 ;，或宣告寫法不對（型別 名稱 = 值;）。";
  }
  if (/missing \) after argument list|Unexpected token '\)'/.test(m)) {
    return "括號沒有配對——檢查每個 ( 是否都有對應的 )。";
  }
  if (/Invalid or unexpected token/.test(m)) {
    return "有看不懂的字元——檢查是否打了全形符號（；、（、））或不支援的字串/陣列寫法，程式符號要用半形。";
  }
  if (/Assignment to constant/.test(m)) {
    return "試圖修改常數——final 宣告的值不能再改，要改就拿掉 final。";
  }
  if (/Maximum call stack/.test(m)) {
    return "呼叫層數過深——檢查迴圈或重複呼叫是否停不下來。";
  }
  return m;
}

/** 常見寫法錯誤預檢（附行號）：括號不配對、if 條件用 = 比較（運算子後缺值等語法錯誤由引擎訊息翻譯）。 */
function checkCommonMistakes(clean: string): void {
  const stack: { ch: string; index: number }[] = [];
  const pairs: Record<string, string> = { "}": "{", ")": "(" };
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === "{" || ch === "(") stack.push({ ch, index: i });
    else if (ch === "}" || ch === ")") {
      const top = stack.pop();
      if (!top || top.ch !== pairs[ch]) {
        throw new Error("第 " + lineOf(clean, i) + " 行：多了一個「" + ch + "」，沒有對應的「" + pairs[ch] + "」——檢查括號配對。");
      }
    }
  }
  if (stack.length > 0) {
    const top = stack[stack.length - 1];
    throw new Error("第 " + lineOf(clean, top.index) + " 行的「" + top.ch + "」沒有對應的結尾——少了「" + (top.ch === "{" ? "}" : ")") + "」。");
  }
  const ifAssign = clean.match(/\bif\s*\([^)]*?(?<![=!<>+\-*/%&|^])=(?!=)[^)]*\)/);
  if (ifAssign && ifAssign.index != null) {
    throw new Error("第 " + lineOf(clean, ifAssign.index) + " 行：if 條件裡用了 =（存值），比較相等要寫 ==，大小比較用 >、<、>=、<=。");
  }
}

// Java 子集 → JS。回傳 factory 本體原始碼，嵌入 Blob Worker 執行（免 eval）。
// 任何不合規都丟出中文錯誤訊息，指出問題。
export function transpileStudentJava(source: string): TranspiledStudentCode {
  if (!source || !source.trim()) throw new Error("程式是空的，請先寫 calculate 方法。");
  if (source.length > 8000) throw new Error("程式太長（上限 8000 字），請精簡。");
  const clean = stripComments(source);
  const banned = clean.match(BANNED);
  if (banned && banned.index != null) {
    throw new Error("第 " + lineOf(clean, banned.index) + " 行：不允許使用「" + banned[1] + "」，模擬程式只能做數值計算。");
  }
  const arrayOrString = clean.match(/[[\]`"']/);
  if (arrayOrString && arrayOrString.index != null) {
    throw new Error("第 " + lineOf(clean, arrayOrString.index) + " 行：目前不支援陣列、字串或字串模板，只能用數值與 Math 函式。");
  }
  const arrow = clean.match(/=>/);
  if (arrow && arrow.index != null) {
    throw new Error("第 " + lineOf(clean, arrow.index) + " 行：目前不支援箭頭函式，請用一般 if / for / while 寫法。");
  }
  checkCommonMistakes(clean);
  // 點號存取只允許 Math.xxx（白名單函式）與小數點。
  const dotRe = /([A-Za-z_$][\w$]*)?\s*\.\s*([A-Za-z_$][\w$]*)/g;
  let dm: RegExpExecArray | null;
  while ((dm = dotRe.exec(clean)) !== null) {
    if (dm[1] !== "Math" || !MATH_ALLOWED.has(dm[2])) {
      throw new Error(
        "第 " + lineOf(clean, dm.index) + " 行：不支援「" + (dm[1] || "") + "." + dm[2] + "」，只能用 Math 的常用函式（如 Math.abs、Math.min、Math.max）。小數如 0.5 不受影響。"
      );
    }
  }
  const m = clean.match(/double\s+calculate\s*\(([^)]*)\)\s*\{([\s\S]*)\}\s*$/);
  if (!m) {
    throw new Error("找不到 double calculate(...) 方法。格式：欄位宣告在前，最後是 double calculate(參數) { ... }，且 calculate 要放在最後、結尾大括號後不要再寫其他程式。");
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
        const at = clean.indexOf(s);
        throw new Error("第 " + lineOf(clean, at >= 0 ? at : 0) + " 行：calculate 方法外只能宣告欄位（如 double integral = 0;），這一行看不懂：「" + s.slice(0, 40) + "」");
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
// 轉譯後 JS 直接嵌入 Worker 原始碼成 factory 本體，不用 eval /
// new Function，因此全站 CSP 維持 script-src 'self'、不需 unsafe-eval
// （CSP worker-src blob: 允許 Blob Worker）。學員 JS 語法錯誤會讓
// Worker 解析失敗走 onerror，改以中文編譯錯誤提示（無引擎行號）。
export function buildSimCodeWorkerSource(studentJs: string): string {
  return `
"use strict";
const __post = self.postMessage.bind(self);
// 中和 Worker 全域的網路/逃逸入口（學員程式另有白名單檢查；比照 harness-fallback）。
["fetch", "importScripts", "XMLHttpRequest", "WebSocket", "Worker", "EventSource"].forEach(function (k) {
  try { Object.defineProperty(self, k, { value: undefined, writable: true, configurable: true }); } catch (e) {}
});
const __studentFactory = function () {
${studentJs}
};
let student = null;
self.onmessage = function (e) {
  const msg = e.data || {};
  try {
    if (msg.type === "init") {
      student = __studentFactory();
      __post({ type: "ready" });
    } else if (msg.type === "tick") {
      if (!student) throw new Error("程式尚未初始化，請重新執行。");
      const value = student.calculate.apply(null, msg.inputs);
      const rawFields = student.snapshot();
      const fields = {};
      for (const k in rawFields) {
        if (typeof rawFields[k] === "number" && isFinite(rawFields[k])) fields[k] = rawFields[k];
      }
      __post({
        type: "output",
        id: msg.id,
        value: typeof value === "number" && isFinite(value) ? value : 0,
        fields: fields
      });
    }
  } catch (err) {
    __post({
      type: "error",
      id: msg.id,
      message: err && err.message ? String(err.message) : String(err)
    });
  }
};
`;
}

export interface StudentTickOutput {
  value: number;
  fields: Record<string, number>;
}

// 瀏覽器端 runner：init/tick 都有逾時，逾時視為無限迴圈並終止 Worker。
export class StudentCodeRunner {
  private worker: Worker;
  private blobUrl: string;
  private seq = 0;
  private pending: Map<number, { resolve: (v: StudentTickOutput) => void; reject: (e: Error) => void }> = new Map();
  private initWaiter: { resolve: () => void; reject: (e: Error) => void } | null = null;
  private dead = false;

  constructor(js: string) {
    const blob = new Blob([buildSimCodeWorkerSource(js)], { type: "text/javascript" });
    this.blobUrl = URL.createObjectURL(blob);
    this.worker = new Worker(this.blobUrl);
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
        const err = new Error("程式執行錯誤：" + translateSimError(msg.message));
        if (this.initWaiter) {
          this.initWaiter.reject(new Error("程式編譯錯誤：" + translateSimError(msg.message)));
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
      const err = new Error(
        this.initWaiter
          ? "程式編譯錯誤：語法不正確，請檢查括號、分號與寫法。"
          : "程式執行環境錯誤，已停止。",
      );
      if (this.initWaiter) { this.initWaiter.reject(err); this.initWaiter = null; }
      this.pending.forEach((p) => p.reject(err));
      this.pending.clear();
    };
  }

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
      this.worker.postMessage({ type: "init" });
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
    // 釋放 Worker 的 blob URL（比照 harness-fallback），避免每次執行洩漏一個。
    try { URL.revokeObjectURL(this.blobUrl); } catch { /* 已釋放 */ }
  }
}

// 五種模擬「寫程式控制」任務定義（2026-12-16 補齊：sim-code-panel 已引用
// SIM_CODE_TASKS 但此匯出缺失，導致 tsc/build 失敗；感測器與輸出欄位依
// simulations.ts 各 codeReset/codeStep 的實際定義）。
export interface SimCodeTask {
  goal: string;
  sensorNames: string[];
  outputFields?: string[];
  starter: string;
  apiDoc: string[];
  hint: string;
}

export const SIM_CODE_TASKS: Record<string, SimCodeTask> = {
  chassis: {
    goal: "寫程式駕駛底盤到目標點（距離小於 30 判定到達，限時 20 秒）。",
    sensorNames: ["distance", "headingError", "speed"],
    outputFields: ["throttle", "turn"],
    starter:
      "// 輸出欄位：throttle 前進（-1~1）、turn 轉向（-1~1）\n" +
      "double throttle = 0;\n" +
      "double turn = 0;\n\n" +
      "double calculate(double distance, double headingError, double speed) {\n" +
      "  // TODO：依 headingError 轉向、依 distance 調整油門\n" +
      "  throttle = 0;\n" +
      "  turn = 0;\n" +
      "  return 0;\n" +
      "}\n",
    apiDoc: [
      "distance：到目標點的距離（像素）",
      "headingError：目標方向與車頭的夾角（度，左正右負）",
      "speed：目前速度",
      "輸出欄位 throttle（-1~1）、turn（-1~1）"
    ],
    hint: "先 turn = headingError * 0.02 轉向目標，再 throttle 依距離給值，接近時減速避免衝過頭。"
  },
  flywheel: {
    goal: "寫 PID 讓飛輪穩定在目標轉速 ±50 RPM 內持續 1 秒（限時 15 秒）。",
    sensorNames: ["targetRpm", "currentRpm"],
    starter:
      "// 回傳電壓 0~12（V）；integral 等欄位會跨 tick 保存\n" +
      "double integral = 0;\n" +
      "double prevError = 0;\n\n" +
      "double calculate(double targetRpm, double currentRpm) {\n" +
      "  double error = targetRpm - currentRpm;\n" +
      "  // TODO：加上 P / I / D 項（前饋約 targetRpm / 473）\n" +
      "  prevError = error;\n" +
      "  return 0;\n" +
      "}\n",
    apiDoc: [
      "targetRpm：目標轉速（RPM）",
      "currentRpm：目前轉速（RPM）",
      "回傳值：馬達電壓 0~12（V）"
    ],
    hint: "前饋 targetRpm / 473 先給約略電壓，再用 P 項修誤差、I 項消除穩態誤差。"
  },
  autonomous: {
    goal: "寫自動模式程式依序到達兩個路徑點（取球→射擊點），完成射球得分（限時 15 秒）。",
    sensorNames: ["distance", "headingError", "waypointIndex"],
    outputFields: ["throttle", "turn"],
    starter:
      "// 輸出欄位：throttle 前進（-1~1）、turn 轉向（-1~1）\n" +
      "double throttle = 0;\n" +
      "double turn = 0;\n\n" +
      "double calculate(double distance, double headingError, double waypointIndex) {\n" +
      "  // TODO：轉向目前路徑點並前進，接近時減速\n" +
      "  throttle = 0;\n" +
      "  turn = 0;\n" +
      "  return 0;\n" +
      "}\n",
    apiDoc: [
      "distance：到目前路徑點的距離（像素）",
      "headingError：路徑點方向與車頭的夾角（度，左正右負）",
      "waypointIndex：目前路徑點編號（0 取球、1 射擊點）",
      "輸出欄位 throttle（-1~1）、turn（-1~1）"
    ],
    hint: "跟底盤駕駛相同：先對準 headingError 再前進；到達射擊點後射球由模擬自動進行。"
  },
  shooter: {
    goal: "控制飛輪電壓並在轉速接近目標時射球，3 球全進內側目標（限時 20 秒）。",
    sensorNames: ["targetRpm", "currentRpm", "ballsRemaining"],
    outputFields: ["shoot"],
    starter:
      "// 回傳電壓 0~12（V）；shoot 欄位 >= 1 時射出一球\n" +
      "double shoot = 0;\n\n" +
      "double calculate(double targetRpm, double currentRpm, double ballsRemaining) {\n" +
      "  double error = targetRpm - currentRpm;\n" +
      "  // TODO：控制電壓讓轉速接近目標，誤差夠小時 shoot = 1\n" +
      "  shoot = 0;\n" +
      "  return 0;\n" +
      "}\n",
    apiDoc: [
      "targetRpm：目標轉速（RPM）",
      "currentRpm：目前轉速（RPM）",
      "ballsRemaining：剩餘球數",
      "回傳值：飛輪電壓 0~12（V）；輸出欄位 shoot（>=1 射球）"
    ],
    hint: "射出瞬間轉速要在目標 ±100 RPM 內才命中；射後轉速會掉約 500 RPM，要等回穩再射下一球。"
  },
  limelight: {
    goal: "用 Limelight tx 偏移角寫轉向控制，穩定對準目標 0.5 秒（限時 10 秒）。",
    sensorNames: ["tx"],
    starter:
      "// 回傳轉向輸出 -1~1（正值向右轉，tx 會減小）\n" +
      "double calculate(double tx) {\n" +
      "  // TODO：依 tx 給比例轉向輸出\n" +
      "  return 0;\n" +
      "}\n",
    apiDoc: [
      "tx：目標水平偏移角（度，目標在右為正）",
      "回傳值：轉向輸出 -1~1"
    ],
    hint: "return tx * 0.05 這類 P 控制即可；增益太大會左右震盪，對不準穩定判定。"
  }
};
