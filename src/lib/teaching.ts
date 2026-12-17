// 教學純邏輯：從 A 的 frontend/app.js 抽出（stripJavaComments / runChecks / escapeHtml），
// 加上測驗計分 scoreQuiz（與 A 的 btn-submit-quiz 計分方式一致）。
// 內容與行為一字不動；本檔不碰 DOM、不碰 localStorage、不呼叫後端。
import type { CheckRule, QuizQuestion } from "../data/curriculum";

export function escapeHtml(text: unknown): string {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

// 檢查前先移除 Java 註解再比對，註解裡寫的程式碼不算數。
// 注意：字串裡的 // 也會被移除，教學用的簡易檢查可接受此限制。
export function stripJavaComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

export interface CheckResult {
  id: string;
  label: string;
  hint: string;
  /** 是否通過（與 passed 同值；ok 為本模組對外慣用名）。 */
  ok: boolean;
  passed: boolean;
}

export interface CheckReport {
  results: CheckResult[];
  passed: number;
  total: number;
}

export function runChecks(code: string, lesson: { checks?: CheckRule[] }): CheckReport {
  const clean = stripJavaComments(code);
  const results: CheckResult[] = (lesson.checks || []).map((check) => {
    let passed = false;
    try {
      passed = new RegExp(check.pattern).test(clean);
    } catch {
      passed = false;
    }
    return { id: check.id, label: check.label, hint: check.hint, ok: passed, passed };
  });
  return { results, passed: results.filter((r) => r.passed).length, total: results.length };
}

/** 測驗計分：答對題數 / 總題數，四捨五入成 0–100 分（與 A 的送出測驗一致）。 */
export function scoreQuiz(lesson: { quiz?: QuizQuestion[] }, answers: Record<number, number>): number {
  const quiz = lesson.quiz || [];
  if (quiz.length === 0) return 0;
  let correct = 0;
  quiz.forEach((q, qi) => {
    if (answers[qi] === q.answerIndex) correct += 1;
  });
  return Math.round((correct / quiz.length) * 100);
}

// ---------- 錯誤回饋教學化（2026-12-15） ----------
// 把 javac / 執行期錯誤與行為判定失敗訊息翻成「下一步做什麼」，
// 純函式、不碰 DOM，scripts/test-learn-ux.mjs 直接驗證。

export interface ErrorExplanation {
  /** 學員看得懂的問題名稱 */
  title: string;
  /** 下一步具體動作 */
  nextStep: string;
  /** 原始訊息指出的行號（抓得到才有） */
  line: number | null;
}

interface ErrorRule {
  pattern: RegExp;
  title: string;
  nextStep: string;
}

const COMPILE_RULES: ErrorRule[] = [
  {
    pattern: /';' expected/,
    title: "少了分號（;）",
    nextStep:
      "Java 每句敘述結尾要加 ;。錯誤指的那一行通常沒事，缺分號的往往是它「上一行」——先看上一行結尾有沒有 ;。",
  },
  {
    pattern: /cannot find symbol/,
    title: "找不到這個名字（變數/方法拼錯或未宣告）",
    nextStep:
      "對照 symbol: 那行寫的名字：檢查拼字與大小寫（Java 分大小寫）、變數是否先宣告、方法是否寫在正確的類別裡。WPILib 方法名照 starter 的 apiDoc 抄，不要自己發明。",
  },
  {
    pattern: /incompatible types|possible lossy conversion/,
    title: "型別不合（把小數塞進整數之類）",
    nextStep:
      "看訊息裡的兩個型別：double 不能直接存進 int，要嘛把變數改成 double，要嘛明確轉型 (int) 值（小數會被截掉）。球數用 int、轉速/距離/輸出用 double。",
  },
  {
    pattern: /reached end of file while parsing|class, interface, or enum expected|illegal start of (expression|type)/,
    title: "大括號 { } 沒配對",
    nextStep:
      "數一數每個 { 是否都有對應的 }：方法、if、迴圈各一對。用編輯器縮排檢查——同一層的程式碼應該對齊，歪掉的那段就是少/多了一個 }。",
  },
  {
    pattern: /missing return statement/,
    title: "方法少了 return",
    nextStep:
      "宣告了回傳型別（例如 boolean / double）的方法，每條路徑都要 return。檢查 if/else 是否有一邊忘了回傳值，或在方法最後補一個預設 return。",
  },
  {
    pattern: /variable .* might not have been initialized/,
    title: "變數還沒給值就使用",
    nextStep:
      "宣告時先給初始值（例如 double power = 0;），或確保 if 的每個分支都有賦值。區域變數不會自動變成 0。",
  },
  {
    pattern: /(no suitable method|method .* cannot be applied|actual and formal argument lists differ)/,
    title: "方法參數不對（個數或型別）",
    nextStep:
      "對照 apiDoc/starter 的方法簽名：參數個數、順序、型別要一模一樣。例如 arcadeDrive(xSpeed, zRotation, squareInputs) 是三個參數，少給或給反都會報這個錯。",
  },
  {
    pattern: /package .* does not exist|cannot access/,
    title: "import 的套件不存在",
    nextStep:
      "檢查 import 拼字；教學 harness 只提供 starter 已 import 的 WPILib/REV 子集，刪掉自己加的、starter 沒有的 import 再試。",
  },
  {
    pattern: /unreachable statement/,
    title: "有程式碼永遠執行不到",
    nextStep:
      "return 或 break 後面的敘述永遠不會跑。把那段移到 return 之前，或刪掉多餘的 return。",
  },
  {
    pattern: /bad operand types|operator .* cannot be applied/,
    title: "運算子用在不合的型別上",
    nextStep:
      "常見是把 boolean 當數字、或字串直接做算術。比較用 == / >=，賦值用 =；判斷結果是 boolean，不能再拿去加減。",
  },
  {
    pattern: /is public, should be declared in a file named/,
    title: "public 類別名稱與檔名不一致",
    nextStep: "不要改 starter 的 public class 名稱；把類別名改回 starter 原本的名字。",
  },
  {
    pattern: /not a statement/,
    title: "這一行的寫法 Java 看不懂",
    nextStep:
      "先看錯誤行：是否用了全形符號（；、（）、＝）、少了運算子，或把 = 和 == 寫反。全形標點是最常見元兇，全部換成半形。",
  },
];

const RUNTIME_RULES: ErrorRule[] = [
  {
    pattern: /NullPointerException/,
    title: "用到還沒建立的物件（null）",
    nextStep:
      "錯誤行呼叫了某個物件的方法，但那個物件還沒 new。檢查欄位宣告處是否漏了 = new ...(...)，或在建構子裡初始化。",
  },
  {
    pattern: /ArrayIndexOutOfBounds|IndexOutOfBounds/,
    title: "陣列/清單索引超出範圍",
    nextStep:
      "索引從 0 開始、最大是 length-1。檢查迴圈條件是否用了 <= length（應為 < length），或空清單就取第 0 個。",
  },
  {
    pattern: /ArithmeticException.*\/ by zero/,
    title: "整數除以零",
    nextStep:
      "除法前先確認分母不是 0（例如 count 可能為 0 時先 if 擋下）。小數除以 0.0 不會報錯但會得到 Infinity，也要擋。",
  },
  {
    pattern: /(InputMismatch|NoSuchElement)/,
    title: "讀不到輸入，或輸入型別不對",
    nextStep:
      "對照題目輸入說明：讀的順序與型別（nextInt / nextDouble / next）要和輸入一致；讀太多次也會在輸入用完時報這個錯。",
  },
  {
    pattern: /StackOverflow/,
    title: "遞迴或呼叫自己停不下來",
    nextStep:
      "方法直接或間接呼叫自己且沒有停止條件。檢查遞迴的 base case，或 periodic() 裡是否呼叫了自己。",
  },
  {
    pattern: /NumberFormatException/,
    title: "把非數字字串轉成數字",
    nextStep: "Integer.parseInt / Double.parseDouble 吃到的字串不是數字格式，先 trim 並確認來源內容。",
  },
];

function firstLineNumber(text: string): number | null {
  const m = text.match(/\.java:(\d+)|line (\d+)/i);
  if (!m) return null;
  const n = Number(m[1] ?? m[2]);
  return Number.isFinite(n) ? n : null;
}

/** 把編譯/執行錯誤原文翻成教學化說明；認不得時給通用排查順序（不假裝懂）。 */
export function explainJavaError(raw: string | null | undefined): ErrorExplanation[] {
  if (!raw || !raw.trim()) return [];
  const line = firstLineNumber(raw);
  const found: ErrorExplanation[] = [];
  for (const rule of [...COMPILE_RULES, ...RUNTIME_RULES]) {
    if (rule.pattern.test(raw) && !found.some((f) => f.title === rule.title)) {
      found.push({ title: rule.title, nextStep: rule.nextStep, line });
    }
    if (found.length >= 3) break;
  }
  if (found.length === 0) {
    found.push({
      title: "先看第一個 error",
      nextStep:
        "編譯器常一次報一串，後面多半是連鎖反應。只修第一個 error 指的那一行（看行號），修好再送一次，錯誤通常會少一大半。",
      line,
    });
  }
  return found;
}

/** WA 輸出差異：指出第一行不同、是否只是空白/小數位數差。 */
export function diffOutputs(expected: string, actual: string): string {
  const e = expected.replace(/\r\n/g, "\n").split("\n");
  const a = actual.replace(/\r\n/g, "\n").split("\n");
  const max = Math.max(e.length, a.length);
  for (let i = 0; i < max; i++) {
    const ev = e[i] ?? "（沒有這一行）";
    const av = a[i] ?? "（沒有這一行）";
    if (ev === av) continue;
    if (ev.trim() === av.trim()) {
      return `第 ${i + 1} 行內容一樣、差在空白：預期「${ev}」你輸出「${av}」。檢查 printf 格式與多印的空格。`;
    }
    const en = Number(ev.trim());
    const an = Number(av.trim());
    if (
      Number.isFinite(en) &&
      Number.isFinite(an) &&
      en !== an &&
      Math.abs(en - an) <= Math.max(0.01, Math.abs(en) * 0.02)
    ) {
      return `第 ${i + 1} 行數值很接近但不相等：預期 ${ev.trim()}、你輸出 ${av.trim()}。多半是小數位數（printf 的 %.2f）或整數除法截斷，檢查輸出格式與除法型別。`;
    }
    return `第一處不同在第 ${i + 1} 行：預期「${ev}」、你輸出「${av}」。先用這組輸入手算一次，確認是公式錯還是格式錯。`;
  }
  return "輸出看起來相同但判定不同：檢查結尾是否多印空白行，或小數位數與題目要求不符。";
}

// 行為判定失敗 → 下一步。依訊息關鍵字對照常見病因；只給方向與調整量級，
// 不洩漏判定內部參數。回傳 1–3 條，認不得時給通用除錯順序。
const BEHAVIOR_RULES: Array<{ pattern: RegExp; step: string }> = [
  {
    pattern: /過衝|震盪|振盪|來回|衝出練習區|衝過頭/,
    step: "衝過頭/震盪：增益太大或煞車太晚。先把 Kp（或比例係數）調小約 30–50%，或加大 Kd 用速度煞車；接近目標時輸出要隨誤差變小，不要全速衝到最後一刻。",
  },
  {
    pattern: /符號|反了|繞遠路|越轉越|方向.*反|倒退衝出/,
    step: "方向/符號疑似反了：先只給一個小正值輸出、看機器人往哪動，確認正負號慣例（搖桿上推為負、gyro 逆時針正、arcadeDrive zRotation 正值向左、tx 正值目標在右要給負 z），再把公式符號對齊。",
  },
  {
    pattern: /卡球|溢出|互鎖|沒.*停下|還繼續|打偏|未到速|沒對準|射偏/,
    step: "機構互鎖沒做好：送球/進球前要先檢查條件（存滿就停 intake、飛輪到速且對準才 feed、有球在入口就開 indexer）。把條件寫成 if 擋在動作前面，條件不成立就輸出 0，不要無條件一直開。",
  },
  {
    pattern: /穩態|停在目標前|誤差.*未|還差|離目標還有|轉速.*誤差|停在約/,
    step: "差一點到不了（穩態誤差）：純比例/純前饋會停在目標前。加 I 項消除長期誤差（記得夾 integral 範圍），或前饋之外再加回授修正 error × 小係數。",
  },
  {
    pattern: /齒輪比|換算|ticks|tick/,
    step: "換算疑似漏項：距離 = ticks ÷ 每轉 ticks ÷ 齒輪比 × π × 輪徑。逐項核對單位（公尺/公分、半徑/直徑），先印出換算結果驗證再寫控制。",
  },
  {
    pattern: /正規化|-340|340|180/,
    step: "角度誤差要先正規化到 -180～180（while error>180 減 360、error<-180 加 360），不然會繞遠路。",
  },
  {
    pattern: /latch|按鈕|序列未完成|只按/,
    step: "按鈕只按一下下：要用欄位（狀態變數）把序列 latch 住，之後每圈 periodic() 依狀態繼續做完；只在「按住當下」輸出會半途停掉。",
  },
  {
    pattern: /時間到|逾時|只到達|只存了|只進|未完成|未達成/,
    step: "時間內沒做完：先看你完成了幾分之幾、卡在哪一段。把每段的完成條件印到 Dashboard 確認有沒有觸發；常見是條件寫太嚴（永遠不成立）或輸出太小太慢。",
  },
];

export function explainBehaviorFailure(
  message: string | null | undefined,
  failedAssertionNames: string[] = [],
): string[] {
  const text = `${message ?? ""} ${failedAssertionNames.join(" ")}`;
  const steps: string[] = [];
  for (const rule of BEHAVIOR_RULES) {
    if (rule.pattern.test(text)) steps.push(rule.step);
    if (steps.length >= 3) break;
  }
  if (steps.length === 0) {
    steps.push(
      "先看上方未通過的驗收項（✗）差多少，再開除錯面板看 Dashboard 數值：把誤差、輸出、感測器值印出來，確認是「沒輸出」「輸出太小」還是「方向反了」，一次只改一個地方再送。",
    );
  }
  return steps;
}

// ---------- 提示漸進分層（方向 → 概念 → 接近答案） ----------

export interface HintTier {
  level: 1 | 2 | 3;
  label: string;
  text: string;
  /** 需要的失敗次數（0 = 隨時可看） */
  requiredFailures: number;
  unlocked: boolean;
}

const CONCEPT_KEYWORDS = [
  "PID", "前饋", "死區", "deadband", "正規化", "狀態機", "latch", "互鎖",
  "邊緣偵測", "齒輪比", "換算", "clamp", "夾", "Scanner", "printf", "迴圈",
  "if", "boolean", "static", "多載", "git", "commit", "arcadeDrive",
  "zRotation", "tx", "indexer", "intake", "integral", "Kp", "Ki", "Kd",
];

/**
 * 把既有單段提示分層呈現：第 1 層只給方向（重讀目標、先確認什麼），
 * 第 2 層點出涉及概念（從提示抽關鍵字，不給公式），第 3 層才是完整提示。
 * 解鎖：失敗 1 次開第 2 層、3 次開第 3 層；已通過者全開。
 */
export function hintTiers(
  hint: string,
  goal: string | undefined,
  failedAttempts: number,
  passed = false,
): HintTier[] {
  const concepts = CONCEPT_KEYWORDS.filter((k) =>
    hint.toLowerCase().includes(k.toLowerCase()),
  ).slice(0, 4);
  const direction = goal
    ? `先重讀驗收條件：「${goal}」把條件拆成「要量什麼、要控制什麼、什麼時候停」三件事，先確認輸出方向與單位對不對，再想公式。`
    : "先重讀題目：輸入是什麼、輸出格式是什麼、邊界值（剛好等於門檻）歸哪邊。先用範例輸入手算一次預期輸出。";
  const concept = concepts.length
    ? `這題的關鍵概念：${concepts.join("、")}。先回課程內容找這幾個概念的段落，確認每個量的定義與正負號，再回來寫。`
    : "想想本課教的核心概念是什麼，先把步驟用中文寫在紙上（讀什麼、算什麼、印什麼），再翻成程式。";
  const tiers: Array<Omit<HintTier, "unlocked">> = [
    { level: 1, label: "提示 1：方向", text: direction, requiredFailures: 0 },
    { level: 2, label: "提示 2：關鍵概念", text: concept, requiredFailures: 1 },
    { level: 3, label: "提示 3：接近答案的做法", text: hint, requiredFailures: 3 },
  ];
  return tiers.map((t) => ({
    ...t,
    unlocked: passed || failedAttempts >= t.requiredFailures,
  }));
}

// ---------- 課程搜尋 / 續學建議 / 匯出檢查（純邏輯） ----------

export interface SearchableLesson {
  id: string;
  title: string;
  summary: string;
  /** 額外可搜文字（內容、任務、關鍵字） */
  keywords?: string;
}

function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 0xfee0),
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** 多關鍵字 AND 搜尋；標題命中權重最高，其次摘要、內文。空查詢回傳全部。 */
export function searchLessons<T extends SearchableLesson>(
  lessons: T[],
  query: string,
): Array<{ lesson: T; score: number }> {
  const tokens = normalizeSearch(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return lessons.map((lesson) => ({ lesson, score: 0 }));
  const results: Array<{ lesson: T; score: number }> = [];
  for (const lesson of lessons) {
    const title = normalizeSearch(lesson.title);
    const summary = normalizeSearch(lesson.summary);
    const keywords = normalizeSearch(lesson.keywords ?? "");
    let score = 0;
    let allHit = true;
    for (const token of tokens) {
      if (title.includes(token)) score += 10;
      else if (summary.includes(token)) score += 5;
      else if (keywords.includes(token)) score += 2;
      else {
        allHit = false;
        break;
      }
    }
    if (allHit) results.push({ lesson, score });
  }
  return results.sort((a, b) => b.score - a.score);
}

export interface ContinueCandidate {
  id: string;
  number: number;
  passed: boolean;
  attempted: boolean;
  /** 最近活動時間（ISO），沒有為 null */
  updatedAt?: string | null;
  locked?: boolean;
}

/**
 * 續學建議：優先「嘗試過未通過且最近有活動」的課，其次第一堂未通過未鎖定的課。
 * 全部通過回 null。
 */
export function pickContinueLesson<T extends ContinueCandidate>(
  lessons: T[],
): { lesson: T; reason: string } | null {
  const open = lessons.filter((l) => !l.passed && !l.locked);
  if (open.length === 0) return null;
  const attempted = open
    .filter((l) => l.attempted)
    .sort((a, b) =>
      String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")),
    );
  if (attempted.length > 0) {
    return { lesson: attempted[0], reason: "你上次在這堂課還沒通過，接著挑戰" };
  }
  const first = [...open].sort((a, b) => a.number - b.number)[0];
  const anyPassed = lessons.some((l) => l.passed);
  return {
    lesson: first,
    reason: anyPassed ? "照順序的下一堂課" : "從第一堂課開始",
  };
}

export interface ExportReadiness {
  readyCount: number;
  total: number;
  missing: Array<{ id: string; number: number; title: string }>;
  complete: boolean;
  hardwareReminders: string[];
}

/** 匯出前檢查：哪些課還沒通過（會以骨架匯出）＋上實機硬體提醒。 */
export function exportReadiness(
  order: string[],
  lessons: Array<{ id: string; number: number; title: string }>,
  passedIds: Set<string>,
): ExportReadiness {
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const missing = order
    .filter((id) => !passedIds.has(id))
    .map((id) => byId.get(id) ?? { id, number: 0, title: id });
  return {
    readyCount: order.length - missing.length,
    total: order.length,
    missing,
    complete: missing.length === 0,
    hardwareReminders: [
      "CAN ID：把程式裡的馬達/感測器 ID 改成實機接線的 ID，不要照抄範例值。",
      "馬達型號與反轉：確認馬達控制器型號（REV/CTRE）與左右側是否需要以 SparkMaxConfig.inverted 反轉。",
      "感測器：編碼器每轉 ticks、齒輪比、輪徑、陀螺儀型號與 Limelight 名稱要換成實機值。",
      "先架高機器人離地測試方向與輸出，再落地；PID/前饋增益上實機要重新調，不要直接全速跑。",
    ],
  };
}
