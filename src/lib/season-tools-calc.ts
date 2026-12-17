// 賽季工具組純前端試算（2026-12-17）：選聯盟試算與互補提示。
// 無外部相依，scripts/test-season-tools.mjs 直接匯入驗證。

export interface TeamStatLike {
  teamNumber: number;
  matches: number;
  avgAuto: number;
  avgTeleop: number;
  avgEndgame: number;
  avgTotal: number;
  maxTotal: number;
  breakdownRate: number; // 百分比 0–100
  avgDefense: number; // 0–5
}

export interface AllianceEstimate {
  teams: number[];
  avgAuto: number;
  avgTeleop: number;
  avgEndgame: number;
  avgTotal: number;
  maxTotal: number;
  avgBreakdownRate: number;
  hints: string[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// 以偵查統計的場均試算聯盟總分（隊內記錄推估，非官方成績）。
export function estimateAlliance(picks: TeamStatLike[]): AllianceEstimate {
  const sum = (f: (s: TeamStatLike) => number) =>
    round1(picks.reduce((acc, s) => acc + f(s), 0));
  const hints: string[] = [];
  if (picks.length === 0) {
    return {
      teams: [], avgAuto: 0, avgTeleop: 0, avgEndgame: 0, avgTotal: 0,
      maxTotal: 0, avgBreakdownRate: 0, hints: ["尚未挑選隊伍。"],
    };
  }
  if (picks.every((s) => s.avgEndgame <= 0)) {
    hints.push("三隊 endgame 場均皆為 0：終局得分可能全空，考慮換一隊能爬升/停靠的隊伍。");
  }
  if (picks.every((s) => s.avgAuto <= 0)) {
    hints.push("三隊 auto 場均皆為 0：自動階段可能無得分，先確認偵查紀錄是否漏記。");
  }
  const risky = picks.filter((s) => s.breakdownRate >= 34);
  for (const s of risky) {
    hints.push(`${s.teamNumber} 故障率 ${s.breakdownRate}% 偏高，聯盟穩定性風險大。`);
  }
  const defenders = picks.filter((s) => s.avgDefense >= 4);
  if (defenders.length > 0) {
    hints.push(`${defenders.map((s) => s.teamNumber).join("、")} 防守評分高，可安排防守角色。`);
  }
  const scorers = picks.filter((s) => s.avgTeleop > 0);
  if (scorers.length === 1 && picks.length >= 3) {
    hints.push(`teleop 得分集中在 ${scorers[0].teamNumber} 一隊，被防守時聯盟得分易崩。`);
  }
  const thin = picks.filter((s) => s.matches < 2);
  for (const s of thin) {
    hints.push(`${s.teamNumber} 只有 ${s.matches} 場偵查紀錄，場均參考價值低。`);
  }
  if (hints.length === 0) hints.push("三隊得分分工看起來均衡（依目前偵查紀錄）。");
  return {
    teams: picks.map((s) => s.teamNumber),
    avgAuto: sum((s) => s.avgAuto),
    avgTeleop: sum((s) => s.avgTeleop),
    avgEndgame: sum((s) => s.avgEndgame),
    avgTotal: sum((s) => s.avgTotal),
    maxTotal: sum((s) => s.maxTotal),
    avgBreakdownRate: round1(
      picks.reduce((acc, s) => acc + s.breakdownRate, 0) / picks.length,
    ),
    hints,
  };
}
