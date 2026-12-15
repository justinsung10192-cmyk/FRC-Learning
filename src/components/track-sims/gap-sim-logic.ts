// FRC 培訓缺口主線模擬判定（2026-12-15）：配電/氣動、比賽實務、公關行政。
// 純函式、無 import，可由 scripts/test-frc-training-gaps.mjs 直接測試。
// 判定看決策/順序/計算結果並給容差，不要求單一文字答案。

export interface ScenarioResult {
  correct: number;
  total: number;
  passed: boolean;
  perItem: boolean[];
}

export function scenarioResult(
  selections: Record<string, string | undefined>,
  answerKey: Record<string, string>,
  passRatio = 1,
): ScenarioResult {
  const ids = Object.keys(answerKey);
  const perItem = ids.map((id) => selections[id] === answerKey[id]);
  const correct = perItem.filter(Boolean).length;
  return {
    correct,
    total: ids.length,
    passed: ids.length > 0 && correct / ids.length >= passRatio,
    perItem,
  };
}

export function sequenceResult(selected: string[], expected: string[]): ScenarioResult {
  const perItem = expected.map((id, i) => selected[i] === id);
  const correct = perItem.filter(Boolean).length;
  return {
    correct,
    total: expected.length,
    passed: selected.length === expected.length && correct === expected.length,
    perItem,
  };
}

export function withinTolerance(input: number, expected: number, tolerance: number): boolean {
  return Number.isFinite(input) && Math.abs(input - expected) <= tolerance;
}

// 電源：壓降 V = I × R。模擬給每公尺電阻，避免把某品牌線材參數寫死。
export function voltageDropVolts(currentAmps: number, resistanceOhmPerMeter: number, roundTripMeters: number): number {
  return currentAmps * resistanceOhmPerMeter * roundTripMeters;
}

export function breakerChoiceSafe(loadAmps: number, breakerAmps: number, wireRatingAmps: number): boolean {
  // 教學判定：保護裝置需涵蓋正常負載，但不得高於導線可承受電流。
  // 真實選型仍須依當季規則、控制器/馬達規格與製造商資料。
  return loadAmps > 0 && breakerAmps >= loadAmps && breakerAmps <= wireRatingAmps;
}

// CAN：唯一 ID、串鏈、兩端終端；分支星狀拓撲在模擬中視為不合格。
export function canChainValid(input: {
  deviceIds: number[];
  topology: string;
  terminations: number;
  yellowGreenSwapped: boolean;
}): boolean {
  const unique = new Set(input.deviceIds).size === input.deviceIds.length;
  return unique && input.topology === "daisy-chain" && input.terminations === 2 && !input.yellowGreenSwapped;
}

// 氣動：FRC 教學基準為儲壓 ≤120 psi、工作壓 ≤60 psi、洩壓閥約 125 psi；
// 課程明示比賽前仍須核對當季手冊與檢錄表。
export function pneumaticPressuresSafe(storagePsi: number, workingPsi: number, reliefPsi: number): boolean {
  return storagePsi > 0 && storagePsi <= 120 && workingPsi > 0 && workingPsi <= 60 && reliefPsi >= 120 && reliefPsi <= 125;
}

export function cylinderForceLbf(boreInches: number, pressurePsi: number): number {
  if (boreInches <= 0 || pressurePsi <= 0) return 0;
  return Math.PI * (boreInches / 2) ** 2 * pressurePsi;
}

export function cylinderMeetsLoad(boreInches: number, pressurePsi: number, loadLbf: number, safetyFactor = 1.5): boolean {
  return cylinderForceLbf(boreInches, pressurePsi) >= loadLbf * safetyFactor;
}

// Scouting：以「成功/嘗試」與可靠性比較，避免只看單場最高分。
export function successRate(successes: number, attempts: number): number {
  return attempts > 0 ? successes / attempts : 0;
}

export function pickScore(input: {
  scoring: number;
  reliability: number;
  complement: number;
  defense: number;
}): number {
  return input.scoring * 0.35 + input.reliability * 0.3 + input.complement * 0.25 + input.defense * 0.1;
}

export function bestPick<T extends { id: string; scoring: number; reliability: number; complement: number; defense: number }>(
  candidates: T[],
): T | null {
  if (candidates.length === 0) return null;
  return [...candidates].sort((a, b) => pickScore(b) - pickScore(a))[0];
}

// 專案排程：關鍵路徑簡化為相依任務工期總和，平行任務取較長分支。
export function criticalPathDays(tasks: Array<{ id: string; days: number; dependsOn: string[] }>): number {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const memo = new Map<string, number>();
  const visit = (id: string, seen = new Set<string>()): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (seen.has(id)) return Number.POSITIVE_INFINITY;
    const task = byId.get(id);
    if (!task) return Number.POSITIVE_INFINITY;
    seen.add(id);
    const before = task.dependsOn.length
      ? Math.max(...task.dependsOn.map((dep) => visit(dep, new Set(seen))))
      : 0;
    const total = before + task.days;
    memo.set(id, total);
    return total;
  };
  return tasks.length ? Math.max(...tasks.map((t) => visit(t.id))) : 0;
}

export const GAP_SIM_IDS = [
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
] as const;

export type GapSimId = (typeof GAP_SIM_IDS)[number];
