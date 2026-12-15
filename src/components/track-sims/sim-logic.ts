// 模擬器判定純函式（2026-12-14）：每個模擬器的「答對/達成」判定都抽到這裡，
// 元件只負責畫面與互動，判定邏輯可由 scripts/test-track-sims.mjs 直接測試。
// 本檔無 import（node 直接載入 .ts 型別剝除）。

export interface SimPassMetrics {
  [key: string]: string | number | boolean;
}

export interface SimProps {
  /** 達成任務時呼叫一次（元件內部保證不重複），metrics 會記錄到進度。 */
  onPass: (metrics: SimPassMetrics) => void;
  /** 每次嘗試未通過時呼叫（選用），供頁面記錄 attempted。 */
  onAttempt?: (metrics: SimPassMetrics) => void;
}

export const SIM_IDS = [
  "caliper",
  "micrometer",
  "drill-tap",
  "safety-hazard",
  "material-tool",
  "sketch-constraint",
  "extrude-preview",
  "assembly-interference",
  "sketch-basics",
  "feature-fillet",
  "shaft-fit",
  "bracket-hole-layout",
  "sheet-metal-bend",
  "gear-mesh",
  "drawing-views",
  "export-format",
  "frc-design-check",
  "ppe-emergency",
  "tolerance-judge",
  "hand-tool",
  "counterbore-countersink",
  "sheet-cutting",
  "lathe-turning",
  "milling-direction",
  "process-planning",
  "quality-inspection",
  "power-path",
  "breaker-wire",
  "connector-check",
  "can-chain",
  "sensor-signal",
  "pneumatic-pressure",
  "cylinder-force",
  "fault-tree",
  "rule-triage",
  "inspection-check",
  "match-call",
  "pit-triage",
  "scout-data",
  "match-plan",
  "picklist",
  "drive-review",
  "project-plan",
  "sponsor-pitch",
  "media-check",
  "impact-metrics",
  "award-evidence",
  "event-plan",
  "unit-conversion",
  "forming-process",
] as const;

export type SimId = (typeof SIM_IDS)[number];

export function isSimId(value: unknown): value is SimId {
  return typeof value === "string" && (SIM_IDS as readonly string[]).includes(value);
}

const EPS = 1e-9;

// ---------- 游標卡尺（caliper） ----------
// 0.05 mm 游標卡尺：主尺 1 mm 一格，游標 20 格 = 19 mm，每格差 0.05 mm。
// 讀值 = 主尺整數 mm + 對齊游標線序號 × 0.05 mm（量測學標準讀法）。

export const CALIPER_RESOLUTION_MM = 0.05;

export function caliperReading(jawMm: number): { mainMm: number; vernierIndex: number; readingMm: number } {
  const snapped = Math.round(jawMm / CALIPER_RESOLUTION_MM) * CALIPER_RESOLUTION_MM;
  const mainMm = Math.floor(snapped + EPS);
  const vernierIndex = Math.round((snapped - mainMm) / CALIPER_RESOLUTION_MM);
  return { mainMm, vernierIndex, readingMm: Math.round(snapped * 100) / 100 };
}

/** 夾緊判定：卡爪位置與物件寬度差在容差內才算夾住（太鬆/壓入都不行）。 */
export function caliperClamped(jawMm: number, objectMm: number, tolMm = 0.1): boolean {
  return Math.abs(jawMm - objectMm) <= tolMm + EPS;
}

/** 讀值判定：學生輸入讀值與物件真值差 ≤ 0.05 mm（一格游標）才算讀對。 */
export function caliperReadingCorrect(inputMm: number, objectMm: number, tolMm = 0.05): boolean {
  return Number.isFinite(inputMm) && Math.abs(inputMm - objectMm) <= tolMm + EPS;
}

// ---------- 千分尺（micrometer） ----------
// 外徑千分尺：螺距 0.5 mm，套筒（thimble）50 格，每格 0.01 mm。
// 讀值 = 套管主尺 mm + 半 mm 線（0 或 0.5）+ 套筒格數 × 0.01 mm。

export function micrometerReading(mainMm: number, halfMm: boolean, thimbleDiv: number): number {
  return Math.round((mainMm + (halfMm ? 0.5 : 0) + thimbleDiv * 0.01) * 100) / 100;
}

export function micrometerReadingCorrect(inputMm: number, trueMm: number, tolMm = 0.01): boolean {
  return Number.isFinite(inputMm) && Math.abs(inputMm - trueMm) <= tolMm + EPS;
}

// ---------- 鑽孔攻牙與轉速進給（drill-tap） ----------
// 公式來源（查證註記，2026-12-14）：
// - 主軸轉速 n = 1000·Vc / (π·D)：Vc 切削速度 m/min、D 刀具直徑 mm、n rpm。
//   機械加工標準公式，見 Sandvik Coromant「Machining formulas」與
//   Machinery's Handbook 切削速度章節；Vc 參考值依材料/刀具材質而異，
//   本模擬器給的 Vc 是教學參考值，實作以刀具廠商建議與隊內設備為準。
// - 進給速度 vf = f · n：f 每轉進給 mm/rev、vf mm/min（同上來源）。
// - 公制螺紋攻牙底孔（約 75% 螺紋高）≈ 公稱直徑 − 螺距：
//   例 M6×1.0 → 5.0 mm、M5×0.8 → 4.2 mm、M4×0.7 → 3.3 mm、M3×0.5 → 2.5 mm，
//   與標準攻牙底孔表一致（ISO 公制粗牙）。

export function spindleRpm(cuttingSpeedMMin: number, toolDiameterMm: number): number {
  if (toolDiameterMm <= 0) return NaN;
  return (cuttingSpeedMMin * 1000) / (Math.PI * toolDiameterMm);
}

export function feedRateMmMin(rpm: number, feedPerRevMm: number): number {
  return rpm * feedPerRevMm;
}

export function tapDrillDiameterMm(majorDiameterMm: number, pitchMm: number): number {
  return Math.round((majorDiameterMm - pitchMm) * 10) / 10;
}

/** 計算題判定：相對誤差在 tolPct 內（預設 5%，容許四捨五入到機台可設定值）。 */
export function withinPct(input: number, expected: number, tolPct = 5): boolean {
  if (!Number.isFinite(input) || !Number.isFinite(expected) || expected === 0) return false;
  return Math.abs(input - expected) / Math.abs(expected) <= tolPct / 100 + EPS;
}

// ---------- 安全找危險（safety-hazard） ----------

export function hazardResult(
  foundCount: number,
  totalHazards: number,
  mistakes: number,
  maxMistakes = 1,
): { complete: boolean; passed: boolean } {
  const complete = foundCount >= totalHazards;
  return { complete, passed: complete && mistakes <= maxMistakes };
}

// ---------- 材料刀具配對（material-tool） ----------

export function matchingResult(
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

// ---------- 草圖約束（sketch-constraint） ----------
// 概念簡化模型（非 Fusion 求解器）：矩形草圖自由度 DOF 起始 6
// （位置 x/y、寬、高、旋轉、形狀歪斜各計入的教學簡化），
// 每種約束扣減對應 DOF，DOF=0 即全約束（Fusion 中線條變黑；綠色是 Fix 鎖定）。
// 寬高尺寸另外必須等於任務目標才算達成（尺寸驅動）。

export interface SketchConstraints {
  horizontal: boolean;
  vertical: boolean;
  symmetricAboutOrigin: boolean;
  widthDimension: boolean;
  heightDimension: boolean;
  /** 干擾選項：相切對矩形無作用，不扣 DOF。 */
  tangent: boolean;
}

export const SKETCH_INITIAL_DOF = 6;

export function sketchDof(c: SketchConstraints): number {
  let dof = SKETCH_INITIAL_DOF;
  if (c.horizontal) dof -= 1;
  if (c.vertical) dof -= 1;
  if (c.symmetricAboutOrigin) dof -= 2;
  if (c.widthDimension) dof -= 1;
  if (c.heightDimension) dof -= 1;
  // tangent 對直線矩形不產生有效約束，DOF 不變（教學重點）。
  return Math.max(0, dof);
}

export function sketchTaskPassed(
  c: SketchConstraints,
  widthMm: number,
  heightMm: number,
  targetWidthMm: number,
  targetHeightMm: number,
): boolean {
  return (
    sketchDof(c) === 0 &&
    Math.abs(widthMm - targetWidthMm) <= EPS &&
    Math.abs(heightMm - targetHeightMm) <= EPS
  );
}

// ---------- 拉伸/旋轉預覽（extrude-preview） ----------
// 拉伸體積 = 截面積 × 拉伸深度；旋轉體積以 Pappus 定理概念估算
// （截面積 × 形心繞軸路徑長），教學用途標示為估算。

export function extrudeVolumeMm3(profileAreaMm2: number, depthMm: number): number {
  return profileAreaMm2 * depthMm;
}

export function revolveVolumeMm3(
  profileAreaMm2: number,
  centroidRadiusMm: number,
  angleDeg: number,
): number {
  return profileAreaMm2 * (2 * Math.PI * centroidRadiusMm) * (angleDeg / 360);
}

/** 深度設定判定：與目標深度差 ≤ 0.5 mm。 */
export function depthSettingCorrect(inputMm: number, targetMm: number, tolMm = 0.5): boolean {
  return Number.isFinite(inputMm) && Math.abs(inputMm - targetMm) <= tolMm + EPS;
}

// ---------- 組裝干涉（assembly-interference） ----------
// 軸與孔：孔徑 − 軸徑 = 直徑間隙，徑向可用間隙為其一半。
// 軸心偏移量 > 徑向間隙 → 軸與孔壁重疊 = 干涉（interference）。
// 任務要求：無干涉且對中誤差 ≤ 任務容差。

export function radialClearanceMm(boreDiameterMm: number, shaftDiameterMm: number): number {
  return (boreDiameterMm - shaftDiameterMm) / 2;
}

export function interferenceCheck(
  offsetXMm: number,
  offsetYMm: number,
  boreDiameterMm: number,
  shaftDiameterMm: number,
  centerTolMm = 0.3,
): { offsetMm: number; clearanceMm: number; interfering: boolean; centered: boolean; passed: boolean } {
  const offsetMm = Math.hypot(offsetXMm, offsetYMm);
  const clearanceMm = radialClearanceMm(boreDiameterMm, shaftDiameterMm);
  const interfering = offsetMm > clearanceMm + EPS;
  const centered = offsetMm <= centerTolMm + EPS;
  return {
    offsetMm,
    clearanceMm,
    interfering,
    centered,
    passed: !interfering && centered,
  };
}
