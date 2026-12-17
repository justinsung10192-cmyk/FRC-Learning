// 賽季工具組 API（2026-12-17）：偵查／賽程／對手資料庫／檢錄清單。
// 全部走 lib/api.ts（Bearer token）；後端逐端點驗權限，前端只隱藏入口。
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import type { TeamStatLike } from "@/lib/season-tools-calc";

export type { TeamStatLike };

export interface ScoutRecord {
  id: string;
  eventName: string;
  matchLabel: string;
  teamNumber: number;
  allianceColor: "red" | "blue";
  autoScore: number;
  teleopScore: number;
  endgameScore: number;
  totalScore: number;
  defenseRating: number;
  breakdown: boolean;
  breakdownNote: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScoutInput {
  eventName: string;
  matchLabel: string;
  teamNumber: number;
  allianceColor: "red" | "blue";
  autoScore: number;
  teleopScore: number;
  endgameScore: number;
  defenseRating: number;
  breakdown: boolean;
  breakdownNote: string;
  notes: string;
}

export interface ScheduleEntry {
  id: string;
  eventName: string;
  matchLabel: string;
  scheduledAt: string;
  red: (number | null)[];
  blue: (number | null)[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleInput {
  eventName: string;
  matchLabel: string;
  scheduledAt: string;
  red: (number | null)[];
  blue: (number | null)[];
  notes: string;
}

export interface OpponentTeam {
  id: string;
  teamNumber: number;
  year: number;
  teamName: string;
  robotName: string;
  specs: string;
  abilities: string;
  eventResults: string;
  resultType: "official" | "simulated";
  sourceLabel: string;
  sourceUrl: string;
  notes: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type OpponentInput = Omit<
  OpponentTeam,
  "id" | "createdByName" | "createdAt" | "updatedAt"
>;

export interface InspectionItem {
  id: string;
  itemKey: string;
  category: string;
  label: string;
  checked: boolean;
  note: string;
  checkedByName: string;
  checkedAt: string | null;
}

export interface InspectionRound {
  id: string;
  title: string;
  status: "open" | "completed";
  createdByName: string;
  createdAt: string;
  completedByName: string;
  completedAt: string | null;
  items: InspectionItem[];
}

export interface InspectionHistory {
  id: string;
  title: string;
  status: "open" | "completed";
  createdAt: string;
  completedByName: string;
  completedAt: string | null;
}

const q = (params: Record<string, string>) => {
  const s = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== ""),
  ).toString();
  return s ? `?${s}` : "";
};

export const fetchScout = (event: string) =>
  apiGet<{ ok: true; records: ScoutRecord[]; events: string[] }>(
    `/api/season/scout${q({ event })}`,
  );
export const fetchScoutStats = (event: string) =>
  apiGet<{ ok: true; stats: TeamStatLike[] }>(
    `/api/season/scout/stats${q({ event })}`,
  );
export const createScout = (input: ScoutInput) =>
  apiPost<{ ok: true; id: string }>("/api/season/scout", input);
export const updateScout = (id: string, input: ScoutInput) =>
  apiPut<{ ok: true }>(`/api/season/scout/${encodeURIComponent(id)}`, input);
export const deleteScout = (id: string) =>
  apiDelete<{ ok: true }>(`/api/season/scout/${encodeURIComponent(id)}`);

export const fetchSchedule = (event: string) =>
  apiGet<{ ok: true; schedule: ScheduleEntry[] }>(
    `/api/season/schedule${q({ event })}`,
  );
export const createSchedule = (input: ScheduleInput) =>
  apiPost<{ ok: true; id: string }>("/api/season/schedule", input);
export const updateSchedule = (id: string, input: ScheduleInput) =>
  apiPut<{ ok: true }>(`/api/season/schedule/${encodeURIComponent(id)}`, input);
export const deleteSchedule = (id: string) =>
  apiDelete<{ ok: true }>(`/api/season/schedule/${encodeURIComponent(id)}`);

export const fetchOpponents = (team: string, year: string) =>
  apiGet<{ ok: true; opponents: OpponentTeam[] }>(
    `/api/season/opponents${q({ team, year })}`,
  );
export const createOpponent = (input: OpponentInput) =>
  apiPost<{ ok: true; id: string }>("/api/season/opponents", input);
export const updateOpponent = (id: string, input: OpponentInput) =>
  apiPut<{ ok: true }>(`/api/season/opponents/${encodeURIComponent(id)}`, input);
export const deleteOpponent = (id: string) =>
  apiDelete<{ ok: true }>(`/api/season/opponents/${encodeURIComponent(id)}`);

export const fetchInspection = () =>
  apiGet<{ ok: true; round: InspectionRound; history: InspectionHistory[] }>(
    "/api/season/inspection",
  );
export const updateInspectionItem = (
  id: string,
  patch: { checked?: boolean; note?: string },
) =>
  apiPut<{ ok: true }>(
    `/api/season/inspection/items/${encodeURIComponent(id)}`,
    patch,
  );
export const completeInspection = (roundId: string) =>
  apiPost<{ ok: true; round: InspectionRound }>(
    `/api/season/inspection/rounds/${encodeURIComponent(roundId)}/complete`,
    {},
  );
export const newInspectionRound = (title: string) =>
  apiPost<{ ok: true; round: InspectionRound }>(
    "/api/season/inspection/rounds",
    { title },
  );
