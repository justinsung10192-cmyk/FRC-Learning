// 加工模擬器第三批判定邏輯測試（2026-12-15）：machining-sim-logic3.ts 純函式。
// 用法：node scripts/test-machining-sims3.mjs
import {
  FORMING_PASS_MIN_BOTH_CORRECT,
  FORMING_PROCESSES,
  FORMING_QUESTIONS,
  MACHINING_SIM3_IDS,
  MM_PER_INCH,
  MM_PER_MIL,
  UNIT_PASS_MIN_CORRECT,
  UNIT_QUESTIONS,
  formingResult,
  fractionInchToMm,
  inchToMm,
  milToMm,
  mmToInch,
  mmToMil,
  numberScrewMajorMm,
  numericAnswerCorrect,
  tpiToPitchMm,
  unitConversionResult,
} from "../src/components/track-sims/machining-sim-logic3.ts";

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

console.log("\n== simId 清單 ==");
{
  check(
    "新增 2 個 simId 且不重複",
    MACHINING_SIM3_IDS.length === 2 &&
      new Set(MACHINING_SIM3_IDS).size === 2 &&
      MACHINING_SIM3_IDS.includes("unit-conversion") &&
      MACHINING_SIM3_IDS.includes("forming-process"),
  );
}

console.log("\n== 基本換算 ==");
{
  check("1 inch = 25.4 mm", MM_PER_INCH === 25.4 && inchToMm(1) === 25.4);
  check("2.5 inch = 63.5 mm", near(inchToMm(2.5), 63.5));
  check("50.8 mm = 2 inch", near(mmToInch(50.8), 2));
  check("1 mil = 0.0254 mm", MM_PER_MIL === 0.0254 && milToMm(1) === 0.0254);
  check("500 mil = 12.7 mm（= 0.5 inch）", near(milToMm(500), 12.7) && near(milToMm(500), inchToMm(0.5)));
  check("0.254 mm = 10 mil", near(mmToMil(0.254), 10));
  check("inch↔mm 來回換算一致", near(mmToInch(inchToMm(3.7)), 3.7));
  check("mil↔mm 來回換算一致", near(mmToMil(milToMm(123)), 123));
}

console.log("\n== 英制分數 ==");
{
  check('3/8" = 9.525 mm', near(fractionInchToMm(3, 8), 9.525));
  check('5/16" = 7.9375 mm', near(fractionInchToMm(5, 16), 7.9375));
  check('1/4" = 6.35 mm、1/2" = 12.7 mm', near(fractionInchToMm(1, 4), 6.35) && near(fractionInchToMm(1, 2), 12.7));
  check('15.875 mm = 5/8"（0.625 inch）', near(mmToInch(15.875), 0.625) && near(fractionInchToMm(5, 8), 15.875));
  check("分母 0 回 NaN", Number.isNaN(fractionInchToMm(1, 0)));
}

console.log("\n== 螺紋規格判讀 ==");
{
  check("#10-32 螺距 = 25.4/32 ≈ 0.7938 mm", near(tpiToPitchMm(32), 0.79375));
  check("1/4-20 螺距 = 1.27 mm", near(tpiToPitchMm(20), 1.27));
  check("#10 號碼徑 ≈ Ø4.826 mm（非 10 mm、非 M5 的 5 mm）", near(numberScrewMajorMm(10), 4.826));
  check("#8 號碼徑 = 0.164 inch ≈ 4.1656 mm", near(numberScrewMajorMm(8), 4.1656));
  check("TPI ≤ 0 回 NaN", Number.isNaN(tpiToPitchMm(0)));
}

console.log("\n== 數值容差判定 ==");
{
  check("正解通過", numericAnswerCorrect(9.525, 9.525, 0.05));
  check("容差內通過（9.55 vs 9.525 ±0.05）", numericAnswerCorrect(9.55, 9.525, 0.05));
  check("容差邊界通過（含邊界）", numericAnswerCorrect(9.575, 9.525, 0.05));
  check("超出容差不過（9.6）", !numericAnswerCorrect(9.6, 9.525, 0.05));
  check("差一個數量級不過（95.25）", !numericAnswerCorrect(95.25, 9.525, 0.05));
  check("NaN/Infinity 不過", !numericAnswerCorrect(NaN, 9.525, 0.05) && !numericAnswerCorrect(Infinity, 9.525, 0.05));
}

console.log("\n== 度量衡題庫與整體判定 ==");
{
  const ids = UNIT_QUESTIONS.map((q) => q.id);
  check("題目 id 不重複", new Set(ids).size === ids.length, `${ids.length} 題`);
  check(
    "題型涵蓋 inch↔mm、mil↔mm、分數、螺紋",
    ["inch-to-mm", "mm-to-inch", "mil-to-mm", "mm-to-mil", "fraction-3-8", "thread-10-32-meaning", "thread-quarter-20-vs-m6"].every(
      (id) => ids.includes(id),
    ),
  );
  check(
    "每題都有答錯提示、數值題容差 > 0、選擇題正解在選項內",
    UNIT_QUESTIONS.every(
      (q) =>
        q.hint.length > 0 &&
        (q.kind === "numeric" ? q.tolerance > 0 && Number.isFinite(q.expected) : q.options.some((o) => o.id === q.answer)),
    ),
  );
  const choicePositions = UNIT_QUESTIONS.filter((q) => q.kind === "choice").map((q) =>
    q.options.findIndex((o) => o.id === q.answer),
  );
  check("螺紋選擇題正解位置不重複", new Set(choicePositions).size === choicePositions.length, `位置 ${choicePositions.join(",")}`);

  const allCorrect = {};
  for (const q of UNIT_QUESTIONS) {
    allCorrect[q.id] = q.kind === "numeric" ? String(q.expected) : q.answer;
  }
  const perfect = unitConversionResult(allCorrect);
  check("全對通過", perfect.passed && perfect.correct === perfect.total && perfect.wrongIds.length === 0);

  // 容差內的小數輸入也算對（學員手算四捨五入）
  const rounded = { ...allCorrect, "fraction-3-8": "9.53", "thread-10-32-pitch": "0.79" };
  check("四捨五入輸入在容差內通過", unitConversionResult(rounded).passed);

  const oneWrong = { ...allCorrect, "inch-to-mm": "25" };
  const oneWrongResult = unitConversionResult(oneWrong);
  check(
    `錯 1 題達門檻（${UNIT_PASS_MIN_CORRECT}/${UNIT_QUESTIONS.length}）仍通過且標出錯題`,
    oneWrongResult.passed && oneWrongResult.wrongIds.includes("inch-to-mm"),
  );

  const twoWrong = { ...oneWrong, "mil-to-mm": "500" };
  check("錯 2 題未達門檻不過", !unitConversionResult(twoWrong).passed);

  check("全部未作答不過", !unitConversionResult({}).passed && unitConversionResult({}).correct === 0);
  check(
    "非數值文字輸入視為答錯不崩潰",
    !unitConversionResult({ ...allCorrect, "inch-to-mm": "abc" }).perItem["inch-to-mm"],
  );
}

console.log("\n== 成形原理題庫完整性 ==");
{
  const ids = FORMING_QUESTIONS.map((q) => q.id);
  check("情境 id 不重複", new Set(ids).size === ids.length, `${ids.length} 個情境`);
  const processIds = new Set(FORMING_PROCESSES.map((p) => p.id));
  check(
    "六大成形分類齊全",
    ["cutting", "abrasive", "laser", "melting", "curing", "press-bend"].every((id) => processIds.has(id)),
  );
  check(
    "每題正解方式在選項內、選項皆為合法分類、理由正解在選項內、有解析",
    FORMING_QUESTIONS.every(
      (q) =>
        q.processOptions.includes(q.answerProcess) &&
        q.processOptions.every((id) => processIds.has(id)) &&
        new Set(q.processOptions).size === q.processOptions.length &&
        q.reasonOptions.some((o) => o.id === q.answerReason) &&
        q.explanation.length > 0,
    ),
  );
  const covered = new Set(FORMING_QUESTIONS.map((q) => q.answerProcess));
  check("每個成形分類至少被一個情境考到", covered.size === FORMING_PROCESSES.length);

  const processPositions = [0, 0, 0, 0];
  const reasonPositions = [0, 0, 0, 0];
  for (const q of FORMING_QUESTIONS) {
    processPositions[q.processOptions.indexOf(q.answerProcess)] += 1;
    reasonPositions[q.reasonOptions.findIndex((o) => o.id === q.answerReason)] += 1;
  }
  const balanced = (arr) => Math.max(...arr) - Math.min(...arr) <= 1;
  check("方式正解位置平衡", balanced(processPositions), processPositions.join("/"));
  check("理由正解位置平衡", balanced(reasonPositions), reasonPositions.join("/"));
}

console.log("\n== 成形原理判定 ==");
{
  const allCorrect = {};
  for (const q of FORMING_QUESTIONS) {
    allCorrect[q.id] = { process: q.answerProcess, reason: q.answerReason };
  }
  const perfect = formingResult(allCorrect);
  check(
    "全對通過且滿分",
    perfect.passed && perfect.bothCorrect === perfect.total && perfect.points === perfect.maxPoints,
  );

  // 錯 1 個情境的理由：bothCorrect 少 1，仍達門檻
  const first = FORMING_QUESTIONS[0];
  const wrongReason = first.reasonOptions.find((o) => o.id !== first.answerReason).id;
  const oneWrong = { ...allCorrect, [first.id]: { process: first.answerProcess, reason: wrongReason } };
  const oneWrongResult = formingResult(oneWrong);
  check(
    `錯 1 情境達門檻（${FORMING_PASS_MIN_BOTH_CORRECT}/${FORMING_QUESTIONS.length}）仍通過`,
    oneWrongResult.passed &&
      oneWrongResult.bothCorrect === FORMING_QUESTIONS.length - 1 &&
      oneWrongResult.perItem[first.id].processOk &&
      !oneWrongResult.perItem[first.id].reasonOk,
  );

  // 錯 2 個情境的方式：未達門檻
  const second = FORMING_QUESTIONS[1];
  const wrongProcess = second.processOptions.find((id) => id !== second.answerProcess);
  const twoWrong = {
    ...oneWrong,
    [second.id]: { process: wrongProcess, reason: second.answerReason },
  };
  const twoWrongResult = formingResult(twoWrong);
  check(
    "錯 2 情境未達門檻不過、逐題標記正確",
    !twoWrongResult.passed &&
      twoWrongResult.wrongIds.length === 2 &&
      !twoWrongResult.perItem[second.id].processOk &&
      twoWrongResult.perItem[second.id].reasonOk,
  );

  check("全部未作答不過且 0 分", !formingResult({}).passed && formingResult({}).points === 0);
  check(
    "只選方式不選理由不算全對",
    !formingResult(
      Object.fromEntries(FORMING_QUESTIONS.map((q) => [q.id, { process: q.answerProcess }])),
    ).passed,
  );
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) {
  console.log(`失敗項目：${failures.join("、")}`);
  process.exit(1);
}
