// 題庫隨機抽題（2026-12-16 使用者指示）：
// 每課 quiz 欄位是「題庫」（8–12 題），每次作答隨機抽固定題數＋選項洗牌，
// 答錯只給提示方向、不顯示正確答案；送出後要重新作答必須隨機換一組新題目
// （避開上一整組題目，題庫不足才回填；安全課關鍵題仍必出）。
// 安全必過課抽較多題，且標記 key 的關鍵安全題必出。

export interface BankQuestion {
  question: string;
  options: string[];
  /** 正解在 options 中的索引（題庫原始順序） */
  answer: number;
  explanation?: string;
  /** 答錯時顯示的提示方向（不揭露正解） */
  hint?: string;
  /** 關鍵題：安全課抽題時必出 */
  key?: boolean;
}

export interface DrawnQuestion extends BankQuestion {
  /** 選項洗牌後正解的新索引 */
  answer: number;
}

/** 一般課每次抽題數（5 題使 80% 門檻 = 答對 4 題，可容錯一題） */
export const QUIZ_DRAW_COUNT = 5;
/** 安全必過課每次抽題數（涵蓋關鍵安全點） */
export const SAFETY_QUIZ_DRAW_COUNT = 6;

type Rng = () => number;

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 選項洗牌並重算正解索引。 */
export function shuffleOptions(q: BankQuestion, rng: Rng = Math.random): DrawnQuestion {
  const order = shuffled(q.options.map((_, i) => i), rng);
  return {
    ...q,
    options: order.map((i) => q.options[i]),
    answer: order.indexOf(q.answer),
  };
}

/**
 * 從題庫抽 count 題：
 * - key 關鍵題必出（超過 count 時全出，題數以關鍵題數為準）；
 * - 其餘隨機抽，優先避開 avoidQuestions（剛答錯的題目文字集合），
 *   避不開（題庫太小）才回填；
 * - 題目順序與每題選項順序都隨機。
 */
export function drawQuiz(
  pool: readonly BankQuestion[],
  options: {
    count?: number;
    avoidQuestions?: ReadonlySet<string>;
    rng?: Rng;
  } = {},
): DrawnQuestion[] {
  const rng = options.rng ?? Math.random;
  const count = Math.max(1, options.count ?? QUIZ_DRAW_COUNT);
  const avoid = options.avoidQuestions ?? new Set<string>();

  const keyQuestions = pool.filter((q) => q.key);
  const rest = pool.filter((q) => !q.key);
  const fresh = shuffled(rest.filter((q) => !avoid.has(q.question)), rng);
  const stale = shuffled(rest.filter((q) => avoid.has(q.question)), rng);

  const need = Math.max(0, count - keyQuestions.length);
  const picked = [...keyQuestions, ...[...fresh, ...stale].slice(0, need)];
  return shuffled(picked, rng).map((q) => shuffleOptions(q, rng));
}

/**
 * 送出後重新作答：隨機換一組新題目。
 * 避開上一整組題目（不只答錯的），題庫不足以全換時才回填上一組的題；
 * 安全課 key 關鍵題仍必出。其餘題目順序與選項順序都重新洗牌。
 */
export function redrawQuiz(
  pool: readonly BankQuestion[],
  previous: readonly BankQuestion[],
  options: { count?: number; rng?: Rng } = {},
): DrawnQuestion[] {
  return drawQuiz(pool, {
    count: options.count,
    rng: options.rng,
    avoidQuestions: new Set(previous.map((q) => q.question)),
  });
}

/** 答錯提示：優先用題目 hint，否則給通用方向（不揭露正解）。 */
export function wrongAnswerHint(q: BankQuestion): string {
  return q.hint?.trim() || "回想本課課文與檢核清單裡對應的觀念，再判斷一次。";
}
