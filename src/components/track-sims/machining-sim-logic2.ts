// 加工模擬器第二批判定純函式（2026-12-14）：手工具、切割下料、車床、銑床、
// 依圖排工序、品檢，及 PPE/緊急處置、公差判定、沉孔沉頭三個深化模擬。
// 元件在 machining-sims2.tsx；本檔無 import，可由 scripts/test-machining-sims2.mjs
// 直接以 node 載入（.ts 型別剝除）測試。
//
// 參數查證註記（2026-12-14，教學參考值，實作依刀具廠商建議與隊內設備調整）：
// - 切削速度公式 n = 1000·Vc/(π·D)、進給 vf = f·n、銑削 vf = fz·z·n：
//   機械加工標準公式，見 Sandvik Coromant「Machining formulas」、
//   Machinery's Handbook 切削速度章節（與 sim-logic.ts 同源）。
// - 車削理論表面粗糙度 Ra ≈ f²/(32·rε)、Rz ≈ f²/(8·rε)
//   （f 每轉進給 mm/rev、rε 刀尖圓角半徑 mm，結果 mm，×1000 換 µm）：
//   刀尖圓角留下的波峰幾何推導，見 Sandvik/Mitsubishi 表面粗糙度說明與
//   ISO 1302 粗糙度等級（N6=0.8、N7=1.6、N8=3.2 µm）。實測通常比理論值
//   粗 1.5–3 倍（震動、刀具磨損、積屑瘤），UI 有明示為理論值。
// - 沉孔（counterbore）：ISO 4762 內六角圓柱頭螺栓頭徑/頭高
//   （M5：Ø8.5×5.0、M6：Ø10×6.0）、DIN 974-1 沉孔徑/深
//   （M5：Ø10×5.4、M6：Ø11×6.5）、ISO 273 間隙孔中級
//   （M5：Ø5.5、M6：Ø6.6）。沉頭（countersink）：公制沉頭螺栓
//   ISO 10642 夾角 90°（英制 82°，不可混用），M5 理論頭徑 Ø11.2。
// - 扳手規格：ISO 4017 六角頭對邊寬 M4=7、M5=8、M6=10、M8=13 mm；
//   ISO 4762 內六角扳手 M4=3、M5=4、M6=5 mm。
// - 量具十分之一法則（ten-to-one rule）：量具分辨力應 ≤ 公差帶寬的 1/10，
//   量測學常用選具原則；是教學指引非硬性標準，隊內判定依幹部規定。
// - 帶鋸齒距：至少 3 齒同時接觸材料（課程第 5 課既有內容）；
//   手與鋸齒安全距離、車床單刀切深上限、銑削每齒進給範圍等
//   皆為教學參考值，依隊內設備與規定調整，UI 有明示。

const EPS = 1e-9;

/** 本批新增的 simId 清單（供 index.tsx 註冊時對照；註冊不在本檔）。 */
export const MACHINING_SIM2_IDS = [
  "ppe-emergency",
  "tolerance-judge",
  "hand-tool",
  "counterbore-countersink",
  "sheet-cutting",
  "lathe-turning",
  "milling-direction",
  "process-planning",
  "quality-inspection",
] as const;

export type MachiningSim2Id = (typeof MACHINING_SIM2_IDS)[number];

// ---------- 通用：選擇題 / 集合 / 順序 ----------

/** 多題單選判定：selections 與 answerKey 全對才通過，附逐題結果。 */
export function choiceQuizResult(
  selections: Record<string, string | undefined>,
  answerKey: Record<string, string>,
): { correct: number; total: number; passed: boolean; perItem: Record<string, boolean> } {
  const ids = Object.keys(answerKey);
  const perItem: Record<string, boolean> = {};
  let correct = 0;
  for (const id of ids) {
    perItem[id] = selections[id] === answerKey[id];
    if (perItem[id]) correct += 1;
  }
  return { correct, total: ids.length, passed: ids.length > 0 && correct === ids.length, perItem };
}

/** 多選集合判定（PPE 選配）：選到的集合須與正確集合完全相同（多選少選都不過）。 */
export function setSelectionResult(
  selected: readonly string[],
  correct: readonly string[],
): { passed: boolean; missing: string[]; extra: string[] } {
  const sel = new Set(selected);
  const cor = new Set(correct);
  const missing = correct.filter((id) => !sel.has(id));
  const extra = selected.filter((id) => !cor.has(id));
  return { passed: missing.length === 0 && extra.length === 0, missing, extra };
}

/** 嚴格順序判定（緊急處置步驟）：順序完全相同才通過，附每個位置是否正確。 */
export function sequenceResult(
  order: readonly string[],
  correctOrder: readonly string[],
): { passed: boolean; correctPositions: number; total: number } {
  let correctPositions = 0;
  for (let i = 0; i < correctOrder.length; i += 1) {
    if (order[i] === correctOrder[i]) correctPositions += 1;
  }
  return {
    passed: order.length === correctOrder.length && correctPositions === correctOrder.length,
    correctPositions,
    total: correctOrder.length,
  };
}

/**
 * 工序先後約束判定（依圖排工序）：constraints 為 [先, 後] 配對，
 * 只要不違反任何先後關係即合格（容許合理彈性，不要求唯一順序）。
 * 缺步驟視為違反（回報缺漏）。
 */
export function precedenceResult(
  order: readonly string[],
  constraints: readonly (readonly [string, string])[],
  requiredSteps: readonly string[],
): { passed: boolean; violations: [string, string][]; missing: string[] } {
  const pos = new Map(order.map((id, i) => [id, i]));
  const missing = requiredSteps.filter((id) => !pos.has(id));
  const violations: [string, string][] = [];
  for (const [before, after] of constraints) {
    const b = pos.get(before);
    const a = pos.get(after);
    if (b === undefined || a === undefined || b > a) violations.push([before, after]);
  }
  return { passed: missing.length === 0 && violations.length === 0, violations, missing };
}

// ---------- 手工具（hand-tool） ----------

/** 扳手與螺栓對邊寬配對：相等才完全咬合；小了套不進、大了會滑牙轉圓。 */
export function wrenchFitResult(
  boltAcrossFlatsMm: number,
  wrenchSizeMm: number,
): { status: "exact" | "too-small" | "too-loose"; passed: boolean } {
  if (Math.abs(wrenchSizeMm - boltAcrossFlatsMm) <= EPS) return { status: "exact", passed: true };
  return wrenchSizeMm < boltAcrossFlatsMm
    ? { status: "too-small", passed: false }
    : { status: "too-loose", passed: false };
}

// ---------- 公差判定與量具選用（tolerance-judge / quality-inspection） ----------

/** 公差帶判定：合格範圍 [nominal−minusMm, nominal+plusMm]（含邊界）。
 * 雙負偏差 Ø12 −0.01/−0.03 代入 plusMm=−0.01、minusMm=0.03。 */
export function toleranceJudge(
  measuredMm: number,
  nominalMm: number,
  plusMm: number,
  minusMm: number,
): { passed: boolean; lowerMm: number; upperMm: number; deviationMm: number } {
  const lowerMm = nominalMm - minusMm;
  const upperMm = nominalMm + plusMm;
  return {
    passed: Number.isFinite(measuredMm) && measuredMm >= lowerMm - EPS && measuredMm <= upperMm + EPS,
    lowerMm,
    upperMm,
    deviationMm: measuredMm - nominalMm,
  };
}

/** 十分之一法則：量具分辨力 ≤ 公差帶寬/10 才有足夠判定能力（教學指引）。 */
export function gaugeAdequate(resolutionMm: number, toleranceBandMm: number): boolean {
  return resolutionMm > 0 && toleranceBandMm > 0 && resolutionMm <= toleranceBandMm / 10 + EPS;
}

export interface InspectionItem {
  id: string;
  measuredMm: number;
  nominalMm: number;
  plusMm: number;
  minusMm: number;
}

/** 品檢判定表：學員對每項標合格/不合格，與公差帶真值全對才通過。 */
export function inspectionResult(
  items: readonly InspectionItem[],
  judgments: Record<string, boolean | undefined>,
): { correct: number; total: number; passed: boolean; perItem: Record<string, boolean>; truth: Record<string, boolean> } {
  const perItem: Record<string, boolean> = {};
  const truth: Record<string, boolean> = {};
  let correct = 0;
  for (const item of items) {
    const ok = toleranceJudge(item.measuredMm, item.nominalMm, item.plusMm, item.minusMm).passed;
    truth[item.id] = ok;
    perItem[item.id] = judgments[item.id] === ok;
    if (perItem[item.id]) correct += 1;
  }
  return {
    correct,
    total: items.length,
    passed: items.length > 0 && correct === items.length,
    perItem,
    truth,
  };
}

/**
 * 高度規（游標式）讀值：主尺整數 mm + 游標對齊格 × 分度值。
 * 常見分度值 0.02 mm（游標 50 格）或 0.05 mm（20 格），依隊內設備調整。
 */
export function heightGaugeReading(mainMm: number, vernierIndex: number, resolutionMm = 0.02): number {
  return Math.round((mainMm + vernierIndex * resolutionMm) * 1000) / 1000;
}

/** 高度規對位判定：劃線爪位置與工件台階高差在容差內（預設 0.04 mm）。 */
export function heightGaugeAligned(scriberMm: number, stepMm: number, tolMm = 0.04): boolean {
  return Number.isFinite(scriberMm) && Math.abs(scriberMm - stepMm) <= tolMm + EPS;
}

// ---------- 沉孔沉頭（counterbore-countersink） ----------

/**
 * 沉孔配合：沉孔徑須大於螺栓頭徑（留間隙）、沉孔深須 ≥ 頭高（頭不凸出）
 * 且不超過頭高 + maxSinkMm（沉太深浪費板厚、鎖固面下陷）。
 */
export function counterboreFit(
  headDiameterMm: number,
  headHeightMm: number,
  boreDiameterMm: number,
  boreDepthMm: number,
  maxSinkMm = 0.8,
): {
  diameterClearanceMm: number;
  sinkMm: number;
  status: "head-wont-fit" | "head-proud" | "too-deep" | "flush-ok";
  passed: boolean;
} {
  const diameterClearanceMm = boreDiameterMm - headDiameterMm;
  const sinkMm = boreDepthMm - headHeightMm;
  if (diameterClearanceMm <= EPS) return { diameterClearanceMm, sinkMm, status: "head-wont-fit", passed: false };
  if (sinkMm < -EPS) return { diameterClearanceMm, sinkMm, status: "head-proud", passed: false };
  if (sinkMm > maxSinkMm + EPS) return { diameterClearanceMm, sinkMm, status: "too-deep", passed: false };
  return { diameterClearanceMm, sinkMm, status: "flush-ok", passed: true };
}

/**
 * 沉頭配合：刀具夾角須與螺栓頭夾角相同（公制 ISO 10642 為 90°），
 * 沉頭大徑須 ≥ 頭徑（齊平）且不超過頭徑 + maxOversizeMm（過大會沉陷/薄邊）。
 */
export function countersinkFit(
  screwAngleDeg: number,
  headDiameterMm: number,
  toolAngleDeg: number,
  countersinkDiameterMm: number,
  maxOversizeMm = 0.6,
): {
  angleOk: boolean;
  oversizeMm: number;
  status: "angle-mismatch" | "head-proud" | "too-large" | "flush-ok";
  passed: boolean;
} {
  const angleOk = Math.abs(toolAngleDeg - screwAngleDeg) <= EPS;
  const oversizeMm = countersinkDiameterMm - headDiameterMm;
  if (!angleOk) return { angleOk, oversizeMm, status: "angle-mismatch", passed: false };
  if (oversizeMm < -EPS) return { angleOk, oversizeMm, status: "head-proud", passed: false };
  if (oversizeMm > maxOversizeMm + EPS) return { angleOk, oversizeMm, status: "too-large", passed: false };
  return { angleOk, oversizeMm, status: "flush-ok", passed: true };
}

// ---------- 板材排版與鋸切下料（sheet-cutting） ----------

/**
 * 矩形排版（同向網格）：板材 sheetL×sheetW 切 partL×partW 毛坯，
 * 切縫 kerf 計入間距。回傳件數、利用率與餘料面積。
 * rotated=true 表示毛坯轉 90° 排版。教學簡化：不做混合方向最佳化。
 */
export function nestingLayout(
  sheetLengthMm: number,
  sheetWidthMm: number,
  partLengthMm: number,
  partWidthMm: number,
  kerfMm: number,
  rotated: boolean,
): { cols: number; rows: number; count: number; utilizationPct: number; wasteAreaMm2: number } {
  const pl = rotated ? partWidthMm : partLengthMm;
  const pw = rotated ? partLengthMm : partWidthMm;
  const cols = Math.max(0, Math.floor((sheetLengthMm + kerfMm) / (pl + kerfMm) + EPS));
  const rows = Math.max(0, Math.floor((sheetWidthMm + kerfMm) / (pw + kerfMm) + EPS));
  const count = cols * rows;
  const sheetArea = sheetLengthMm * sheetWidthMm;
  const usedArea = count * partLengthMm * partWidthMm;
  return {
    cols,
    rows,
    count,
    utilizationPct: sheetArea > 0 ? (usedArea / sheetArea) * 100 : 0,
    wasteAreaMm2: sheetArea - usedArea,
  };
}

/** 修整餘量判定：毛坯每邊比成品大 allowancePerSideMm，課程建議 0.5–1 mm。 */
export function blankAllowanceOk(
  allowancePerSideMm: number,
  minMm = 0.5,
  maxMm = 1,
): { status: "too-little" | "ok" | "too-much"; passed: boolean } {
  if (allowancePerSideMm < minMm - EPS) return { status: "too-little", passed: false };
  if (allowancePerSideMm > maxMm + EPS) return { status: "too-much", passed: false };
  return { status: "ok", passed: true };
}

/** 鋸切安全距離判定（教學參考值，依隊內規定調整）：手距鋸齒 ≥ minMm。 */
export function sawHandDistanceOk(distanceMm: number, minMm = 50): boolean {
  return Number.isFinite(distanceMm) && distanceMm >= minMm - EPS;
}

// ---------- 車床（lathe-turning） ----------

/** 理論表面粗糙度 Ra（µm）：Ra ≈ f²/(32·rε)，f mm/rev、rε mm。 */
export function theoreticalRaUm(feedMmRev: number, noseRadiusMm: number): number {
  if (noseRadiusMm <= 0) return NaN;
  return ((feedMmRev * feedMmRev) / (32 * noseRadiusMm)) * 1000;
}

/** 由轉速反算實際切削速度 Vc（m/min）：Vc = π·D·n/1000。 */
export function actualCuttingSpeed(diameterMm: number, rpm: number): number {
  return (Math.PI * diameterMm * rpm) / 1000;
}

export interface LatheCutInput {
  diameterMm: number;
  rpm: number;
  feedMmRev: number;
  depthMm: number;
  noseRadiusMm: number;
  /** 材料/刀具的教學參考切削速度 m/min（依刀具廠商與隊內設備調整）。 */
  refVcMMin: number;
  /** 目標理論 Ra 上限 µm。 */
  targetRaUm: number;
  /** 教學參考單刀切深上限 mm（小型車床/學員練習，依隊內設備調整）。 */
  maxDepthMm?: number;
}

/**
 * 車削參數判定：轉速使實際 Vc 落在參考值 ±15% 內、理論 Ra 達標、
 * 切深不超過教學上限且 ≥ 0.2 mm（太淺只摩擦不切削）。
 * 後果旗標：overheated（Vc > 1.5 倍參考，燒刀/工件變色）、
 * rubbing（Vc < 0.5 倍，摩擦積屑瘤、表面撕裂）、chatterRisk（切深過大震刀）。
 */
export function latheCutResult(input: LatheCutInput): {
  vcMMin: number;
  recommendedRpm: number;
  vcRatio: number;
  raUm: number;
  speedOk: boolean;
  finishOk: boolean;
  depthOk: boolean;
  overheated: boolean;
  rubbing: boolean;
  chatterRisk: boolean;
  passed: boolean;
} {
  const maxDepthMm = input.maxDepthMm ?? 2;
  const vcMMin = actualCuttingSpeed(input.diameterMm, input.rpm);
  const recommendedRpm =
    input.diameterMm > 0 ? (input.refVcMMin * 1000) / (Math.PI * input.diameterMm) : NaN;
  const vcRatio = input.refVcMMin > 0 ? vcMMin / input.refVcMMin : NaN;
  const raUm = theoreticalRaUm(input.feedMmRev, input.noseRadiusMm);
  const speedOk = vcRatio >= 0.85 - EPS && vcRatio <= 1.15 + EPS;
  const finishOk = Number.isFinite(raUm) && raUm <= input.targetRaUm + EPS;
  const depthOk = input.depthMm >= 0.2 - EPS && input.depthMm <= maxDepthMm + EPS;
  return {
    vcMMin,
    recommendedRpm,
    vcRatio,
    raUm,
    speedOk,
    finishOk,
    depthOk,
    overheated: vcRatio > 1.5,
    rubbing: vcRatio < 0.5,
    chatterRisk: input.depthMm > maxDepthMm + EPS,
    passed: speedOk && finishOk && depthOk,
  };
}

// ---------- 銑床（milling-direction） ----------

export type MillingMode = "climb" | "conventional";

/** 銑削進給速度 vf = fz·z·n（fz 每齒進給 mm/tooth、z 齒數、n rpm → mm/min）。 */
export function millingFeedRate(chipLoadMm: number, teeth: number, rpm: number): number {
  return chipLoadMm * teeth * rpm;
}

export interface MillingInput {
  mode: MillingMode;
  /** 手動銑床絲桿有背隙：順銑會拉動工作台竄動，須用逆銑。 */
  machineHasBacklash: boolean;
  chipLoadMm: number;
  teeth: number;
  rpm: number;
  /** 夾持方式 id（"vise-parallels" 為正確：虎鉗＋平行墊鐵）。 */
  clamping: string;
  /** 教學參考每齒進給範圍（依刀具廠商與隊內設備調整）。 */
  chipLoadMinMm?: number;
  chipLoadMaxMm?: number;
}

/**
 * 銑削判定：有背隙的手動機台必須逆銑（conventional）；
 * 無背隙（CNC）兩者皆可、順銑表面較佳；每齒進給在教學範圍內；
 * 夾持須為虎鉗＋平行墊鐵（手扶/磁鐵吸鋁件皆不合格）。
 */
export function millingResult(input: MillingInput): {
  feedRateMmMin: number;
  directionOk: boolean;
  tablePullRisk: boolean;
  chipLoadOk: boolean;
  chipLoadStatus: "too-light" | "ok" | "too-heavy";
  clampingOk: boolean;
  passed: boolean;
} {
  const min = input.chipLoadMinMm ?? 0.03;
  const max = input.chipLoadMaxMm ?? 0.08;
  const tablePullRisk = input.machineHasBacklash && input.mode === "climb";
  const directionOk = !tablePullRisk;
  const chipLoadStatus =
    input.chipLoadMm < min - EPS ? "too-light" : input.chipLoadMm > max + EPS ? "too-heavy" : "ok";
  const chipLoadOk = chipLoadStatus === "ok";
  const clampingOk = input.clamping === "vise-parallels";
  return {
    feedRateMmMin: millingFeedRate(input.chipLoadMm, input.teeth, input.rpm),
    directionOk,
    tablePullRisk,
    chipLoadOk,
    chipLoadStatus,
    clampingOk,
    passed: directionOk && chipLoadOk && clampingOk,
  };
}
