// 繪圖（Fusion）概念模擬器第二批判定純函式（2026-12-14）：
// sketch-basics / feature-fillet / shaft-fit / bracket-hole-layout /
// sheet-metal-bend / gear-mesh / drawing-views / export-format / frc-design-check。
// 元件在 fusion-sims2.tsx；本檔無 import，可由 scripts/test-fusion-sims2.mjs 直接測試。
// 誠實標示：瀏覽器概念模擬，不是真 Fusion；公式依公開標準，來源註記於各段。

const EPS = 1e-9;

// ---------- sketch-basics（fusion-1 草圖入門） ----------
// 單位換算：1 inch = 25.4 mm（國際英吋定義，1959 國際碼磅協議）。
export const MM_PER_INCH = 25.4;

export function inchToMm(inch: number): number {
  return inch * MM_PER_INCH;
}

/** 平板零件草圖平面：XY 平面往 Z 拉伸厚度（課程慣例，非軟體限制）。 */
export function sketchPlaneCorrect(plane: string): boolean {
  return plane === "XY";
}

/** 矩形中心對齊原點：中心偏移在容差內（預設 ±0.5 mm）。 */
export function sketchCenteredAtOrigin(offsetXMm: number, offsetYMm: number, tolMm = 0.5): boolean {
  return Math.hypot(offsetXMm, offsetYMm) <= tolMm + EPS;
}

/** 單位換算答題判定：輸入 mm 值與 inch 換算結果差 ≤ 0.1 mm。 */
export function unitConversionCorrect(inputMm: number, inch: number, tolMm = 0.1): boolean {
  return Number.isFinite(inputMm) && Math.abs(inputMm - inchToMm(inch)) <= tolMm + EPS;
}

export function sketchBasicsPassed(
  plane: string,
  offsetXMm: number,
  offsetYMm: number,
  inputMm: number,
  inch: number,
): boolean {
  return (
    sketchPlaneCorrect(plane) &&
    sketchCenteredAtOrigin(offsetXMm, offsetYMm) &&
    unitConversionCorrect(inputMm, inch)
  );
}

// ---------- feature-fillet（fusion-3 圓角/抽殼/陣列） ----------
// 圓角半徑上限：相鄰兩邊長的一半（幾何限制，超過會自交失敗）。
// 抽殼（Shell）壁厚本題以目標區間 1.5–2.5 mm 判定（強度/重量取捨）；
// shellWallValid 僅檢查幾何上抽得出來（壁厚小於板厚），不是通則上限。陣列（Pattern）：孔陣列總跨距 = (數量-1)×間距，
// 兩端孔心加邊距不得超出板長。

export function filletRadiusValid(radiusMm: number, edgeLengthMm: number): boolean {
  return radiusMm > 0 && radiusMm <= edgeLengthMm / 2 + EPS;
}

export function shellWallValid(wallMm: number, partThicknessMm: number): boolean {
  return wallMm > 0 && wallMm < partThicknessMm - EPS;
}

export function patternSpanMm(count: number, spacingMm: number): number {
  if (count < 1) return 0;
  return (count - 1) * spacingMm;
}

export function patternFitsPlate(
  count: number,
  spacingMm: number,
  plateLengthMm: number,
  edgeMarginMm: number,
): boolean {
  return patternSpanMm(count, spacingMm) + 2 * edgeMarginMm <= plateLengthMm + EPS;
}

/**
 * 任務判定：板 100×60×6 mm。
 * - 四角圓角 R 在 4–8 mm（去尖角且不吃掉孔位區，教學目標區間）
 * - 抽殼壁厚 1.5–2.5 mm（且符合 shellWallValid）
 * - 孔陣列：數量 ≥4、間距使總跨距落在板長內（邊距 12 mm）
 */
export function featureFilletPassed(input: {
  filletRadiusMm: number;
  shellWallMm: number;
  patternCount: number;
  patternSpacingMm: number;
}): boolean {
  return (
    input.filletRadiusMm >= 4 - EPS &&
    input.filletRadiusMm <= 8 + EPS &&
    filletRadiusValid(input.filletRadiusMm, 60) &&
    input.shellWallMm >= 1.5 - EPS &&
    input.shellWallMm <= 2.5 + EPS &&
    shellWallValid(input.shellWallMm, 6) &&
    input.patternCount >= 4 &&
    patternFitsPlate(input.patternCount, input.patternSpacingMm, 100, 12)
  );
}

// ---------- shaft-fit（fusion-4 軸與軸承/軸套配合） ----------
// 配合分類（ISO 286 概念）：孔徑 − 軸徑 = 直徑間隙。
// 名義間隙 >0 間隙配合（Clearance）、<0 干涉配合（Interference）；
// 接近 0（±0.01 mm 內）教學簡化稱過渡（Transition）——實際分類看
// 孔與軸公差帶是否重疊，名義值接近 0 時成品可能微緊也可能微鬆，
// 不可直接報干涉。
// 滑動軸套教學目標：直徑間隙 0.03–0.20 mm（能滑動調整又不晃，
// 實際公差依加工能力與用途，依隊內設備調整）。

export type FitKind = "clearance" | "transition" | "interference";

export function diametralClearanceMm(boreDiameterMm: number, shaftDiameterMm: number): number {
  return boreDiameterMm - shaftDiameterMm;
}

export function fitKind(boreDiameterMm: number, shaftDiameterMm: number): FitKind {
  const c = diametralClearanceMm(boreDiameterMm, shaftDiameterMm);
  if (c > 0.01 + EPS) return "clearance";
  if (c < -0.01 - EPS) return "interference";
  return "transition";
}

export function slidingFitOk(boreDiameterMm: number, shaftDiameterMm: number): boolean {
  const c = diametralClearanceMm(boreDiameterMm, shaftDiameterMm);
  return c >= 0.03 - EPS && c <= 0.2 + EPS;
}

/** 軸套體積 = π(R²−r²)×長（空心圓柱）。 */
export function spacerVolumeMm3(
  outerDiameterMm: number,
  boreDiameterMm: number,
  lengthMm: number,
): number {
  const R = outerDiameterMm / 2;
  const r = boreDiameterMm / 2;
  return Math.PI * (R * R - r * r) * lengthMm;
}

export function shaftFitPassed(input: {
  boreDiameterMm: number;
  shaftDiameterMm: number;
  chosenFit: string;
  lengthMm: number;
  targetLengthMm: number;
}): boolean {
  return (
    slidingFitOk(input.boreDiameterMm, input.shaftDiameterMm) &&
    input.chosenFit === fitKind(input.boreDiameterMm, input.shaftDiameterMm) &&
    Math.abs(input.lengthMm - input.targetLengthMm) <= 0.5 + EPS
  );
}

// ---------- bracket-hole-layout（fusion-5 支架孔位佈局） ----------
// 邊距準則：受力安裝孔孔心到板邊 ≥ 1.5×孔徑（1.5D），重要處 2D。
// 經驗法則（非法規），見課程第 5 課與一般機械設計手冊
// （如 Machinery's Handbook 螺栓接頭邊距章節、Shigley 螺栓接頭設計）。
// 孔距 = 板長 − 2×邊距（對稱佈局）。

export const EDGE_DISTANCE_FACTOR = 1.5;

export function minEdgeDistanceMm(holeDiameterMm: number): number {
  return EDGE_DISTANCE_FACTOR * holeDiameterMm;
}

export function edgeDistanceOk(edgeDistanceMm: number, holeDiameterMm: number): boolean {
  return edgeDistanceMm >= minEdgeDistanceMm(holeDiameterMm) - EPS;
}

export function holeSpacingMm(plateLengthMm: number, edgeDistanceMm: number): number {
  return plateLengthMm - 2 * edgeDistanceMm;
}

export function bracketHolePassed(input: {
  plateWidthMm: number;
  plateHeightMm: number;
  holeDiameterMm: number;
  edgeXMm: number;
  edgeYMm: number;
  targetSpacingXMm: number;
  targetSpacingYMm: number;
  tolMm?: number;
}): boolean {
  const tol = input.tolMm ?? 1;
  return (
    edgeDistanceOk(input.edgeXMm, input.holeDiameterMm) &&
    edgeDistanceOk(input.edgeYMm, input.holeDiameterMm) &&
    Math.abs(holeSpacingMm(input.plateWidthMm, input.edgeXMm) - input.targetSpacingXMm) <= tol + EPS &&
    Math.abs(holeSpacingMm(input.plateHeightMm, input.edgeYMm) - input.targetSpacingYMm) <= tol + EPS
  );
}

// ---------- sheet-metal-bend（fusion-5 鈑金折彎展開） ----------
// 折彎裕量 Bend Allowance：BA = (π/180) × 折彎角° × (內半徑 r + K×板厚 t)
// K 因子為中性軸位置比（一般鋼/鋁約 0.3–0.5，依材料與模具而定，
// 本模擬取 K=0.44 教學值，實際依隊內設備調整）。
// 來源：鈑金展開標準公式（Machinery's Handbook 鈑金章節、
// Autodesk Fusion Sheet Metal 文件的 Bend Allowance 說明）。
// 90° 折彎、腿長量到外側尖點（apex）時：
//   Setback = r + t；Flat = 腿1 + 腿2 − 2×Setback + BA。

export const BEND_K_FACTOR = 0.44;

export function bendAllowanceMm(
  angleDeg: number,
  innerRadiusMm: number,
  thicknessMm: number,
  kFactor: number = BEND_K_FACTOR,
): number {
  return (Math.PI / 180) * angleDeg * (innerRadiusMm + kFactor * thicknessMm);
}

export function flatLengthMm(
  leg1Mm: number,
  leg2Mm: number,
  innerRadiusMm: number,
  thicknessMm: number,
  kFactor: number = BEND_K_FACTOR,
): number {
  const setback = innerRadiusMm + thicknessMm;
  return leg1Mm + leg2Mm - 2 * setback + bendAllowanceMm(90, innerRadiusMm, thicknessMm, kFactor);
}

/**
 * 任務判定：板厚 3 mm、腿長 50+40 mm。
 * - 內折彎半徑 r 在 3–6 mm（教學：r < 板厚易裂，過大佔空間）
 * - 下料長度與展開長度差 ≤ 0.5 mm
 */
export function sheetMetalBendPassed(input: {
  innerRadiusMm: number;
  blankLengthMm: number;
  leg1Mm?: number;
  leg2Mm?: number;
  thicknessMm?: number;
}): boolean {
  const leg1 = input.leg1Mm ?? 50;
  const leg2 = input.leg2Mm ?? 40;
  const t = input.thicknessMm ?? 3;
  const flat = flatLengthMm(leg1, leg2, input.innerRadiusMm, t);
  return (
    input.innerRadiusMm >= t - EPS &&
    input.innerRadiusMm <= 2 * t + EPS &&
    Math.abs(input.blankLengthMm - flat) <= 0.5 + EPS
  );
}

// ---------- gear-mesh（fusion-6 齒輪嚙合） ----------
// 標準直齒圓柱齒輪（ISO 53 基本齒條）：節圓直徑 d = m×z，
// 中心距 a = m(z1+z2)/2，齒頂圓 da ≈ d + 2m（齒頂高 = 1.0m），
// 減速比 i = z2/z1，輸出轉速 n2 = n1 / i。
// 20° 壓力角全齒高不根切最少齒數 z_min = 2/sin²20° ≈ 17.1。
// 來源：ISO 53、一般齒輪設計手冊（課程第 6 課同）。

export function gearPitchDiameterMm(moduleMm: number, teeth: number): number {
  return moduleMm * teeth;
}

export function gearCenterDistanceMm(moduleMm: number, teeth1: number, teeth2: number): number {
  return (moduleMm * (teeth1 + teeth2)) / 2;
}

export function gearTipDiameterMm(moduleMm: number, teeth: number): number {
  return gearPitchDiameterMm(moduleMm, teeth) + 2 * moduleMm;
}

export function gearRatio(teeth1: number, teeth2: number): number {
  return teeth2 / teeth1;
}

export function gearOutputRpm(inputRpm: number, teeth1: number, teeth2: number): number {
  return inputRpm / gearRatio(teeth1, teeth2);
}

export const GEAR_MIN_TEETH_NO_UNDERCUT = 17;

export function gearMeshPassed(input: {
  moduleMm: number;
  teeth1: number;
  teeth2: number;
  targetRatio: number;
  targetCenterDistanceMm: number;
  ratioTol?: number;
  centerTolMm?: number;
}): boolean {
  const ratioTol = input.ratioTol ?? 0.05;
  const centerTol = input.centerTolMm ?? 1;
  return (
    input.moduleMm > 0 &&
    input.teeth1 >= 8 &&
    input.teeth2 >= 8 &&
    Math.abs(gearRatio(input.teeth1, input.teeth2) - input.targetRatio) <= ratioTol + EPS &&
    Math.abs(
      gearCenterDistanceMm(input.moduleMm, input.teeth1, input.teeth2) -
        input.targetCenterDistanceMm,
    ) <= centerTol + EPS
  );
}

// ---------- drawing-views（fusion-8 三視圖與標註判讀） ----------
// 第三角投影（課程慣例選定後標示）：上視圖在主視圖上方、
// 右側視圖在主視圖右方。題目答案以物件對照判定。

export interface DrawingViewAnswers {
  top: string;
  front: string;
  side: string;
  holeNote: string;
}

export const DRAWING_VIEW_KEY: DrawingViewAnswers = {
  top: "top-view",
  front: "front-view",
  side: "side-view",
  holeNote: "four-holes-6.5-through",
};

export function drawingViewsResult(answers: Partial<DrawingViewAnswers>): {
  correct: number;
  total: number;
  passed: boolean;
  perItem: Record<keyof DrawingViewAnswers, boolean>;
} {
  const keys = Object.keys(DRAWING_VIEW_KEY) as Array<keyof DrawingViewAnswers>;
  const perItem = {} as Record<keyof DrawingViewAnswers, boolean>;
  let correct = 0;
  for (const k of keys) {
    perItem[k] = answers[k] === DRAWING_VIEW_KEY[k];
    if (perItem[k]) correct += 1;
  }
  return { correct, total: keys.length, passed: correct === keys.length, perItem };
}

// ---------- export-format（fusion-9 輸出格式/單位檢查） ----------
// DXF：2D 輪廓給雷射/CNC 路由切割；STEP：精確 3D 實體交換給 CNC/組裝；
// STL：三角網格給 3D 列印與幾何驗證（課程第 9 課）。
// 單位事故判讀：量到尺寸 / 預期尺寸 ≈ 25.4 → inch/mm 混淆。

export const EXPORT_FORMAT_KEY: Record<string, string> = {
  "laser-cut": "DXF",
  "cnc-3d": "STEP",
  "print-3d": "STL",
  "unit-error": "inch-mm-mixup",
};

export function exportFormatResult(answers: Record<string, string | undefined>): {
  correct: number;
  total: number;
  passed: boolean;
  perItem: Record<string, boolean>;
} {
  const ids = Object.keys(EXPORT_FORMAT_KEY);
  const perItem: Record<string, boolean> = {};
  let correct = 0;
  for (const id of ids) {
    perItem[id] = answers[id] === EXPORT_FORMAT_KEY[id];
    if (perItem[id]) correct += 1;
  }
  return { correct, total: ids.length, passed: correct === ids.length, perItem };
}

/** 量測比例判讀：回傳最接近的錯誤類型。 */
export function unitErrorKind(measuredMm: number, expectedMm: number): string {
  if (expectedMm <= 0 || measuredMm <= 0) return "unknown";
  const ratio = measuredMm / expectedMm;
  if (Math.abs(ratio - MM_PER_INCH) / MM_PER_INCH < 0.02) return "inch-mm-mixup";
  if (Math.abs(ratio - 1 / MM_PER_INCH) * MM_PER_INCH < 0.02) return "mm-inch-mixup";
  if (Math.abs(ratio - 1) < 0.02) return "ok";
  return "other";
}

// ---------- frc-design-check（fusion-10 皮帶中心距/孔位格線/板厚） ----------
// 時規皮帶節圓直徑 D = z×p/π（p = 節距 pitch，HTD 5M 為 5 mm）。
// 開放式皮帶精確長度（兩輪節圓半徑 R、r，中心距 C）：
//   α = asin((R−r)/C)
//   L = 2C·cosα + π(R+r) + 2α(R−r)
// 來源：皮帶傳動標準幾何（Machinery's Handbook 皮帶章節；
// FRC 常用中心距計算器如 reca.lc 亦用同一幾何）。
// 皮帶齒數 N = L/p 必須接近整數（皮帶以齒為單位販售），
// 實務流程：選齒數 → 回算精確中心距（本模擬以誤差 <0.5 齒判定）。
// 孔位格線：0.5 inch = 12.7 mm 間距（FRC 市售方管/角碼常見慣例，課程第 10 課）。

export const HOLE_GRID_MM = 12.7;

export function pulleyPitchDiameterMm(teeth: number, pitchMm: number): number {
  return (teeth * pitchMm) / Math.PI;
}

export function beltLengthMm(
  centerDistanceMm: number,
  pulley1Teeth: number,
  pulley2Teeth: number,
  pitchMm: number,
): number {
  const R = pulleyPitchDiameterMm(pulley1Teeth, pitchMm) / 2;
  const r = pulleyPitchDiameterMm(pulley2Teeth, pitchMm) / 2;
  const big = Math.max(R, r);
  const small = Math.min(R, r);
  if (centerDistanceMm <= big - small) return NaN;
  const alpha = Math.asin((big - small) / centerDistanceMm);
  return (
    2 * centerDistanceMm * Math.cos(alpha) +
    Math.PI * (big + small) +
    2 * alpha * (big - small)
  );
}

export function beltTeethNeeded(
  centerDistanceMm: number,
  pulley1Teeth: number,
  pulley2Teeth: number,
  pitchMm: number,
): number {
  return beltLengthMm(centerDistanceMm, pulley1Teeth, pulley2Teeth, pitchMm) / pitchMm;
}

/** 孔位是否落在 12.7 mm 格線上（容差預設 ±0.3 mm）。 */
export function onHoleGrid(positionMm: number, tolMm = 0.3): boolean {
  const snapped = Math.round(positionMm / HOLE_GRID_MM) * HOLE_GRID_MM;
  return Math.abs(positionMm - snapped) <= tolMm + EPS;
}

/**
 * 任務判定：
 * - 皮帶：HTD 5M（p=5）、兩輪各 24T，中心距在 140–160 mm，
 *   所選皮帶齒數與幾何需要齒數差 < 0.5 齒
 * - 孔位落在 12.7 mm 格線上
 * - 高載荷齒輪箱側板板厚選 6.35 mm（1/4 inch，課程第 10 課慣例）
 */
export function frcDesignPassed(input: {
  centerDistanceMm: number;
  beltTeeth: number;
  holePositionMm: number;
  plateThicknessMm: number;
  pulleyTeeth?: number;
  pitchMm?: number;
}): boolean {
  const pulleyTeeth = input.pulleyTeeth ?? 24;
  const pitchMm = input.pitchMm ?? 5;
  const needed = beltTeethNeeded(input.centerDistanceMm, pulleyTeeth, pulleyTeeth, pitchMm);
  return (
    input.centerDistanceMm >= 140 - EPS &&
    input.centerDistanceMm <= 160 + EPS &&
    Number.isFinite(needed) &&
    Math.abs(input.beltTeeth - needed) < 0.5 &&
    onHoleGrid(input.holePositionMm) &&
    Math.abs(input.plateThicknessMm - 6.35) <= 0.1 + EPS
  );
}

export const FUSION_SIM_IDS_2 = [
  "sketch-basics",
  "feature-fillet",
  "shaft-fit",
  "bracket-hole-layout",
  "sheet-metal-bend",
  "gear-mesh",
  "drawing-views",
  "export-format",
  "frc-design-check",
] as const;

export type FusionSimId2 = (typeof FUSION_SIM_IDS_2)[number];
