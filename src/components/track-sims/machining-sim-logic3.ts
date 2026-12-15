// 加工模擬器第三批判定純函式（2026-12-15）：度量衡單位換算（unit-conversion）
// 與成形原理（forming-process）。元件在 machining-sims3.tsx；本檔無 import，
// 可由 scripts/test-machining-sims3.mjs 直接以 node 載入（.ts 型別剝除）測試。
//
// 查證註記（標準定義/常識，非隊內庫存宣稱）：
// - 1 inch = 25.4 mm 為國際英吋精確定義（1959 年國際碼磅協議）。
// - 1 mil（又稱 thou）= 0.001 inch = 0.0254 mm，英制加工/電子常用。
// - 英制分數尺寸：3/8" = 0.375" = 9.525 mm、5/16" = 7.9375 mm、
//   5/8" = 15.875 mm，皆由分數×25.4 直接推得。
// - 英制螺紋標示「公稱徑-TPI」：TPI = 每英吋牙數，螺距 = 25.4/TPI mm。
//   1/4-20：大徑 1/4" = 6.35 mm、20 TPI → 螺距 1.27 mm；
//   公制 M6 粗牙為 Ø6 mm、螺距 1.0 mm，兩者大徑與螺距都不同、不可互換。
// - 號碼螺絲（number screw）大徑公式：Ø = 0.060" + 0.013"×號碼，
//   故 #10 = 0.190" ≈ 4.83 mm；#10-32 螺距 = 25.4/32 ≈ 0.79 mm。
//   公制 M5 粗牙為 Ø5 mm、螺距 0.8 mm，與 #10-32 接近但大徑不同、不可互換
//   （硬鎖會滑牙或卡死），FRC 市售零件常見 #10-32，辨識時不可當 M5。
// - 成形分類為製造程序常識：切削（刀具去除材料）、砂磨（磨粒微量去除、
//   改善表面）、雷射（聚焦光束熔化/汽化沿路徑切斷）、熔融（熱塑性材料
//   加熱熔融後沉積/澆注、冷卻凝固）、固化（樹脂交聯化學反應硬化，
//   如環氧樹脂/碳纖維複材）、沖壓/折彎（板材塑性變形、不去除材料）。

const EPS = 1e-9;

/** 本批新增的 simId 清單（供 index.tsx 註冊時對照；註冊不在本檔）。 */
export const MACHINING_SIM3_IDS = ["unit-conversion", "forming-process"] as const;

export type MachiningSim3Id = (typeof MACHINING_SIM3_IDS)[number];

// ---------- 度量衡換算（unit-conversion） ----------

export const MM_PER_INCH = 25.4;
export const MM_PER_MIL = 0.0254;

export function inchToMm(inch: number): number {
  return inch * MM_PER_INCH;
}

export function mmToInch(mm: number): number {
  return mm / MM_PER_INCH;
}

export function milToMm(mil: number): number {
  return mil * MM_PER_MIL;
}

export function mmToMil(mm: number): number {
  return mm / MM_PER_MIL;
}

/** 英制分數尺寸換 mm：如 fractionInchToMm(3, 8) = 9.525。分母 ≤ 0 回 NaN。 */
export function fractionInchToMm(numerator: number, denominator: number): number {
  if (denominator <= 0) return NaN;
  return (numerator / denominator) * MM_PER_INCH;
}

/** 英制螺紋螺距（mm）：TPI 為每英吋牙數，螺距 = 25.4 / TPI。 */
export function tpiToPitchMm(tpi: number): number {
  if (tpi <= 0) return NaN;
  return MM_PER_INCH / tpi;
}

/** 號碼螺絲大徑（mm）：Ø = (0.060 + 0.013×號碼) inch，如 #10 ≈ 4.826 mm。 */
export function numberScrewMajorMm(number: number): number {
  return (0.06 + 0.013 * number) * MM_PER_INCH;
}

/** 數值題判定：|輸入 − 正解| ≤ 容差（含邊界）；非有限數一律不過。 */
export function numericAnswerCorrect(input: number, expected: number, tolerance: number): boolean {
  return (
    Number.isFinite(input) &&
    Number.isFinite(expected) &&
    tolerance >= 0 &&
    Math.abs(input - expected) <= tolerance + EPS
  );
}

export interface UnitNumericQuestion {
  id: string;
  kind: "numeric";
  prompt: string;
  /** 輸入框後顯示的單位 */
  unit: string;
  expected: number;
  tolerance: number;
  /** 答錯時顯示的換算步驟（給公式與代入，不直接給答案數值） */
  hint: string;
}

export interface UnitChoiceQuestion {
  id: string;
  kind: "choice";
  prompt: string;
  options: readonly { id: string; label: string }[];
  answer: string;
  hint: string;
}

export type UnitQuestion = UnitNumericQuestion | UnitChoiceQuestion;

export const UNIT_QUESTIONS: readonly UnitQuestion[] = [
  {
    id: "inch-to-mm",
    kind: "numeric",
    prompt: "市售鋁擠型標示長 2.5 inch，換算成 mm 是多少？",
    unit: "mm",
    expected: inchToMm(2.5),
    tolerance: 0.1,
    hint: "步驟：inch → mm 乘以 25.4。算 2.5 × 25.4（可拆 2×25.4 + 0.5×25.4）。",
  },
  {
    id: "mm-to-inch",
    kind: "numeric",
    prompt: "圖面尺寸 50.8 mm，換算成 inch 是多少？",
    unit: "inch",
    expected: mmToInch(50.8),
    tolerance: 0.01,
    hint: "步驟：mm → inch 除以 25.4。算 50.8 ÷ 25.4（想想 25.4 的幾倍是 50.8）。",
  },
  {
    id: "mil-to-mm",
    kind: "numeric",
    prompt: "板厚標示 500 mil（thou），換算成 mm 是多少？",
    unit: "mm",
    expected: milToMm(500),
    tolerance: 0.05,
    hint: "步驟：1 mil = 0.001 inch = 0.0254 mm。算 500 × 0.0254（500 mil 就是 0.5 inch）。",
  },
  {
    id: "mm-to-mil",
    kind: "numeric",
    prompt: "間隙量得 0.254 mm，換算成 mil 是多少？",
    unit: "mil",
    expected: mmToMil(0.254),
    tolerance: 0.5,
    hint: "步驟：mm → mil 除以 0.0254。算 0.254 ÷ 0.0254（小數點同時右移三位）。",
  },
  {
    id: "fraction-3-8",
    kind: "numeric",
    prompt: "鑽頭標示 3/8 inch，換算成 mm 是多少？",
    unit: "mm",
    expected: fractionInchToMm(3, 8),
    tolerance: 0.05,
    hint: "步驟：先把分數化小數 3 ÷ 8 = 0.375 inch，再乘 25.4 換 mm。",
  },
  {
    id: "fraction-5-16",
    kind: "numeric",
    prompt: "軸徑標示 5/16 inch，換算成 mm 是多少？",
    unit: "mm",
    expected: fractionInchToMm(5, 16),
    tolerance: 0.05,
    hint: "步驟：5 ÷ 16 = 0.3125 inch，再乘 25.4 換 mm（1/16 inch = 1.5875 mm，可用 5 × 1.5875）。",
  },
  {
    id: "mm-to-fraction-inch",
    kind: "numeric",
    prompt: "量得零件寬 15.875 mm，它等於幾分之幾英吋？以小數 inch 輸入（例如 0.25 表示 1/4\"）。",
    unit: "inch",
    expected: mmToInch(15.875),
    tolerance: 0.005,
    hint: "步驟：15.875 ÷ 25.4 得小數 inch；再想這個小數是 8 分之幾（0.125 的倍數）。",
  },
  {
    id: "thread-10-32-pitch",
    kind: "numeric",
    prompt: "螺絲標示 #10-32，其中 32 是每英吋牙數（TPI）。它的螺距換算成 mm 是多少？",
    unit: "mm",
    expected: tpiToPitchMm(32),
    tolerance: 0.02,
    hint: "步驟：螺距 = 1 inch ÷ 牙數 = 25.4 ÷ 32 mm。注意 #10 是號碼徑（約 Ø4.83 mm），不是 10 mm。",
  },
  {
    id: "thread-10-32-meaning",
    kind: "choice",
    prompt: "「#10-32」螺絲標示的正確判讀是？",
    options: [
      { id: "dia10-pitch32", label: "大徑 10 mm、螺距 32 mm" },
      { id: "number10-tpi32", label: "#10 號碼徑（大徑約 Ø4.83 mm）、每英吋 32 牙" },
      { id: "length32", label: "大徑 #10、長度 32 mm" },
      { id: "same-m5", label: "等同公制 M5，可直接互換使用" },
    ],
    answer: "number10-tpi32",
    hint: "判讀：# 號碼徑公式 Ø = 0.060\" + 0.013\"×號碼，#10 = 0.190\" ≈ 4.83 mm；後面的 32 是 TPI（每英吋牙數），不是長度也不是螺距 mm。它接近 M5（Ø5、螺距 0.8）但大徑不同，不可互換。",
  },
  {
    id: "thread-quarter-20-vs-m6",
    kind: "choice",
    prompt: "「1/4-20」螺絲與公制 M6 粗牙的關係，下列何者正確？",
    options: [
      { id: "same", label: "兩者規格相同，只是標示方式不同" },
      { id: "quarter-smaller", label: "1/4-20 大徑較小、螺距較細，可鎖進 M6 螺孔" },
      { id: "different", label: "1/4-20 大徑 Ø6.35 mm、螺距 1.27 mm；M6 為 Ø6 mm、螺距 1.0 mm，不可互換" },
      { id: "pitch20mm", label: "1/4-20 的 20 表示螺距 20 mm，比 M6 粗很多" },
    ],
    answer: "different",
    hint: "判讀：1/4\" = 6.35 mm（大徑），20 TPI → 螺距 25.4 ÷ 20 = 1.27 mm；M6 粗牙大徑 6 mm、螺距 1.0 mm。大徑與螺距都不同，硬鎖會滑牙或卡死。",
  },
];

/** 通過門檻：10 題至少答對 9 題（答錯題仍顯示換算步驟供訂正）。 */
export const UNIT_PASS_MIN_CORRECT = 9;

/**
 * 度量衡判定：answers 為題 id → 作答字串（數值題輸入文字、選擇題選項 id）。
 * 數值題以 parseFloat 解析並依各題容差判定；未作答/無法解析視為答錯。
 */
export function unitConversionResult(
  answers: Record<string, string | undefined>,
  questions: readonly UnitQuestion[] = UNIT_QUESTIONS,
  minCorrect: number = UNIT_PASS_MIN_CORRECT,
): {
  correct: number;
  total: number;
  passed: boolean;
  perItem: Record<string, boolean>;
  wrongIds: string[];
} {
  const perItem: Record<string, boolean> = {};
  const wrongIds: string[] = [];
  let correct = 0;
  for (const q of questions) {
    const raw = answers[q.id];
    let ok = false;
    if (q.kind === "numeric") {
      const value = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
      ok = numericAnswerCorrect(value, q.expected, q.tolerance);
    } else {
      ok = raw === q.answer;
    }
    perItem[q.id] = ok;
    if (ok) correct += 1;
    else wrongIds.push(q.id);
  }
  return {
    correct,
    total: questions.length,
    passed: questions.length > 0 && correct >= Math.min(minCorrect, questions.length),
    perItem,
    wrongIds,
  };
}

// ---------- 成形原理（forming-process） ----------

export const FORMING_PROCESSES = [
  { id: "cutting", label: "切削（銑削/車削/鑽削）", blurb: "刀具去除材料成形，尺寸與孔位精度高" },
  { id: "abrasive", label: "砂磨（研磨/砂紙打磨）", blurb: "磨粒微量去除，修毛邊、改善表面粗糙度" },
  { id: "laser", label: "雷射切割", blurb: "聚焦光束熔化/汽化材料，沿路徑切出平面輪廓" },
  { id: "melting", label: "熔融（熔融沉積/澆注）", blurb: "材料加熱熔融後沉積或澆入模具，冷卻凝固" },
  { id: "curing", label: "固化（樹脂交聯硬化）", blurb: "樹脂經化學交聯反應硬化，如環氧樹脂、複材" },
  { id: "press-bend", label: "沖壓/折彎", blurb: "板材塑性變形或模具沖剪，不去除材料（沖剪除外）" },
] as const;

export type FormingProcessId = (typeof FORMING_PROCESSES)[number]["id"];

export interface FormingQuestion {
  id: string;
  scenario: string;
  /** 成形方式選項（process id 子集，正解位置已平衡分布） */
  processOptions: readonly FormingProcessId[];
  answerProcess: FormingProcessId;
  /** 理由選項（正解位置已平衡分布） */
  reasonOptions: readonly { id: string; label: string }[];
  answerReason: string;
  explanation: string;
}

export const FORMING_QUESTIONS: readonly FormingQuestion[] = [
  {
    id: "alu-bracket-holes",
    scenario:
      "6 mm 鋁合金板要做支架：外形與多個軸承孔，孔徑公差 ±0.05 mm、孔壁要垂直，數量只有 4 件。",
    processOptions: ["cutting", "laser", "press-bend", "melting"],
    answerProcess: "cutting",
    reasonOptions: [
      { id: "no-force", label: "無刀具接觸力，薄板不會變形" },
      { id: "mass", label: "模具一次成形，適合大量生產" },
      { id: "precision", label: "刀具去除材料，孔徑、孔位與垂直度精度可控" },
      { id: "melt-flow", label: "熔融材料流動填滿複雜型腔" },
    ],
    answerReason: "precision",
    explanation:
      "厚板＋緊公差孔位是切削（CNC 銑削/鑽削）的強項；雷射切厚鋁板會有錐度與熱影響，孔徑精度難以守 ±0.05 mm。",
  },
  {
    id: "steel-shaft-turning",
    scenario: "圓鋼棒要做成 Ø12 mm 傳動軸，外徑公差 −0.01/−0.03 mm，表面要光滑配合軸承。",
    processOptions: ["abrasive", "cutting", "melting", "curing"],
    answerProcess: "cutting",
    reasonOptions: [
      { id: "crosslink", label: "樹脂交聯後硬度足以支撐軸承" },
      { id: "cast-round", label: "澆注凝固自然形成精密圓柱面" },
      { id: "grit-shape", label: "磨粒可快速去除大量材料塑出軸形" },
      { id: "lathe-rotate", label: "車床旋轉工件、刀具進給切削，可控制外徑到百分之幾 mm" },
    ],
    answerReason: "lathe-rotate",
    explanation:
      "軸類零件以車削（切削）控制外徑與同心度；砂磨只適合最後微量修整，無法從圓棒高效成形到尺寸。",
  },
  {
    id: "deburr-finish",
    scenario: "鋁板切削完成後邊緣有毛邊、表面有刀痕，要修整到不刮手並降低粗糙度，但尺寸幾乎不能改變。",
    processOptions: ["cutting", "laser", "abrasive", "curing"],
    answerProcess: "abrasive",
    reasonOptions: [
      { id: "micro-remove", label: "磨粒每次只去除微量材料，適合去毛邊與改善表面" },
      { id: "remelt-edge", label: "把邊緣重新熔融讓它自己變圓滑" },
      { id: "coat-cure", label: "塗上樹脂固化後毛邊就被包住消失" },
      { id: "recut", label: "再切一刀把毛邊整片切掉最快" },
    ],
    answerReason: "micro-remove",
    explanation:
      "砂磨（砂紙/研磨）以磨粒微量去除，專門處理毛邊與表面粗糙度；再切削容易改變尺寸，熔融/固化則不是修整手段。",
  },
  {
    id: "acrylic-panel",
    scenario: "3 mm 壓克力板要切出複雜平面輪廓與許多鏤空圖案，做展示面板，邊緣要乾淨。",
    processOptions: ["press-bend", "cutting", "abrasive", "laser"],
    answerProcess: "laser",
    reasonOptions: [
      { id: "die-punch", label: "模具沖剪可一次打出所有鏤空" },
      { id: "beam-path", label: "聚焦光束沿路徑熔化/汽化材料，無刀具力、細節解析高" },
      { id: "sand-shape", label: "砂磨慢慢磨出複雜輪廓最精確" },
      { id: "mill-force", label: "銑刀側向力能把薄壓克力壓平固定" },
    ],
    answerReason: "beam-path",
    explanation:
      "薄板複雜平面輪廓是雷射切割的典型應用（壓克力切邊可熔融拋光）；操作時須抽風排煙並遵守設備規定。沖壓需開模具，不適合少量複雜圖案。",
  },
  {
    id: "fdm-prototype",
    scenario: "用 PLA 線材做感測器支架原型：形狀有懸空與內部空腔，數量 2 件，之後還會改版。",
    processOptions: ["melting", "curing", "press-bend", "laser"],
    answerProcess: "melting",
    reasonOptions: [
      { id: "uv-cure", label: "PLA 受紫外線照射交聯固化成形" },
      { id: "bend-wire", label: "把線材折彎堆疊即可黏合成支架" },
      { id: "melt-deposit", label: "熱塑性 PLA 加熱熔融擠出、逐層沉積，冷卻凝固" },
      { id: "laser-fuse", label: "雷射把粉末燒結成實心支架" },
    ],
    answerReason: "melt-deposit",
    explanation:
      "FDM 3D 列印屬熔融沉積：熱塑性材料熔融後擠出、冷卻凝固，適合少量快速原型；PLA 不是靠交聯固化（那是光固化樹脂/環氧樹脂）。",
  },
  {
    id: "carbon-fiber-plate",
    scenario: "碳纖維布疊層浸潤環氧樹脂，要做輕量高剛性板，成形後不能再熔化重塑。",
    processOptions: ["melting", "curing", "abrasive", "cutting"],
    answerProcess: "curing",
    reasonOptions: [
      { id: "melt-cloth", label: "碳纖維布加熱熔融後冷卻成板" },
      { id: "sand-flat", label: "砂磨把布面磨平壓實即可成板" },
      { id: "cut-plate", label: "直接切削整塊碳板最省事" },
      { id: "crosslink", label: "環氧樹脂分子交聯反應硬化，纖維提供強度與剛性" },
    ],
    answerReason: "crosslink",
    explanation:
      "複材成形靠樹脂固化（交聯化學反應），硬化後為熱固性、不可再熔；碳纖維本身不熔融。這與 PLA 的熔融沉積原理不同。",
  },
  {
    id: "l-bracket-bend",
    scenario: "2 mm 鋁板已下料成矩形，要沿一條直線彎成 90° L 形支架，彎折處不能切斷。",
    processOptions: ["laser", "melting", "press-bend", "abrasive"],
    answerProcess: "press-bend",
    reasonOptions: [
      { id: "plastic-deform", label: "板材受力超過降伏點產生塑性變形，厚度大致不變" },
      { id: "score-fold", label: "先雷射刻深痕再沿痕折斷黏合" },
      { id: "melt-line", label: "沿彎線加熱熔融後自然垂下成直角" },
      { id: "grind-angle", label: "砂磨磨出 90° 斜面再對接" },
    ],
    answerReason: "plastic-deform",
    explanation:
      "折彎是板材塑性變形：材料不去除、厚度大致保留，設計時要算折彎裕量（bend allowance）與最小彎曲半徑，避免外側龜裂。",
  },
  {
    id: "washer-mass",
    scenario: "薄鋼片墊圈要生產 5,000 件，每件外形與中心孔完全相同，要求速度快、單件成本低。",
    processOptions: ["cutting", "laser", "melting", "press-bend"],
    answerProcess: "press-bend",
    reasonOptions: [
      { id: "cnc-each", label: "CNC 逐件切削精度最高，量大更划算" },
      { id: "die-shear", label: "沖頭與模具沖剪一次成形，速度快、重複性高、攤提模具成本" },
      { id: "cast-each", label: "熔融澆注薄墊圈凝固最均勻" },
      { id: "laser-mass", label: "雷射逐件描邊是量產最快的方式" },
    ],
    answerReason: "die-shear",
    explanation:
      "大量相同薄板件是沖壓的典型場景：模具成本由產量攤提，單件時間遠低於逐件切削或雷射描邊；少量時則相反，不值得開模。",
  },
];

/** 通過門檻：8 個情境至少 7 個「方式＋理由」全對。 */
export const FORMING_PASS_MIN_BOTH_CORRECT = 7;

/**
 * 成形原理判定：selections 為題 id → { process, reason }。
 * 每題方式與理由各計 1 分；passed 以「兩者全對題數」達門檻為準。
 */
export function formingResult(
  selections: Record<string, { process?: string; reason?: string } | undefined>,
  questions: readonly FormingQuestion[] = FORMING_QUESTIONS,
  minBothCorrect: number = FORMING_PASS_MIN_BOTH_CORRECT,
): {
  points: number;
  maxPoints: number;
  bothCorrect: number;
  total: number;
  passed: boolean;
  perItem: Record<string, { processOk: boolean; reasonOk: boolean; bothOk: boolean }>;
  wrongIds: string[];
} {
  const perItem: Record<string, { processOk: boolean; reasonOk: boolean; bothOk: boolean }> = {};
  const wrongIds: string[] = [];
  let points = 0;
  let bothCorrect = 0;
  for (const q of questions) {
    const sel = selections[q.id];
    const processOk = sel?.process === q.answerProcess;
    const reasonOk = sel?.reason === q.answerReason;
    const bothOk = processOk && reasonOk;
    perItem[q.id] = { processOk, reasonOk, bothOk };
    points += (processOk ? 1 : 0) + (reasonOk ? 1 : 0);
    if (bothOk) bothCorrect += 1;
    else wrongIds.push(q.id);
  }
  return {
    points,
    maxPoints: questions.length * 2,
    bothCorrect,
    total: questions.length,
    passed: questions.length > 0 && bothCorrect >= Math.min(minBothCorrect, questions.length),
    perItem,
    wrongIds,
  };
}
