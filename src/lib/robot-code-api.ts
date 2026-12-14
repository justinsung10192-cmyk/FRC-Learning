// 實戰主線課程程式碼 API（worker robot_code）：自己的紀錄、驗收嘗試寫入、
// 完成標記。形狀對照 worker/src/index.js 的 robotRecord / robotProgressSummary。
import { apiGet, apiPost, apiPut } from "./api";

export interface RobotCodeRecord {
  lessonId: string;
  code: string | null;
  passedCode: string | null;
  passed: boolean;
  attempts: number;
  metrics: Record<string, number> | null;
  updatedAt: string | null;
}

export interface RobotCodeSummary {
  records: RobotCodeRecord[];
  byLesson: Record<string, RobotCodeRecord>;
  completedLessons: number;
  currentLessonId: string | null;
  totalLessons: number;
}

/** GET /api/robot-code：自己的全部紀錄（含 code / passedCode）。 */
export async function fetchMyRobotCode(): Promise<RobotCodeSummary> {
  const data = await apiGet<{
    records?: RobotCodeRecord[];
    completedLessons?: number;
    currentLessonId?: string | null;
    totalLessons?: number;
  }>("/api/robot-code");
  const records = data.records || [];
  const byLesson: Record<string, RobotCodeRecord> = {};
  records.forEach((r) => {
    byLesson[r.lessonId] = r;
  });
  return {
    records,
    byLesson,
    completedLessons: data.completedLessons ?? records.filter((r) => r.passed).length,
    currentLessonId: data.currentLessonId ?? null,
    totalLessons: data.totalLessons ?? 20,
  };
}

/**
 * PUT /api/robot-code：每次驗收嘗試呼叫一次（attempts+1）。
 * passed 一旦 true 不倒退；code 保存最新嘗試版，passedCode 保存最近通過版。
 */
export async function putRobotCodeAttempt(
  lessonId: string,
  code: string,
  passed: boolean,
  metrics?: Record<string, number> | null,
): Promise<RobotCodeRecord | null> {
  const data = await apiPut<{ record?: RobotCodeRecord }>("/api/robot-code", {
    lessonId,
    code,
    passed,
    ...(metrics ? { metrics } : {}),
  });
  return data.record || null;
}

/**
 * 通過驗收後同步標記課程完成。
 * 注意：worker 只認 completed === true（布林），傳 1 會被當成未提供。
 */
export async function markLessonComplete(lessonId: string, profileId: string): Promise<void> {
  await apiPost("/api/progress", { lessonId, profileId, completed: true });
}

const METRIC_LABELS: Record<string, string> = {
  timeSec: "用時（秒）",
  error: "誤差",
  score: "得分",
  balls: "球數",
  ballsStored: "存球數",
  shots: "射球數",
  hits: "命中數",
  distance: "距離（公尺）",
  finalError: "最終誤差",
  maxOvershoot: "最大過衝（公尺）",
  rpmError: "轉速誤差（RPM）",
  position: "位置（公尺）",
  encoderTicks: "編碼器 ticks",
  totalRotationDeg: "總轉角（度）",
  waypointsReached: "到達路徑點數",
  ballDistance: "與球距離（公尺）",
  hasBall: "已吸到球（1/0）",
  overflow: "溢出（1/0）",
  overshoot: "過衝（公尺）",
  sensorEdges: "感測器邊緣計數",
  maxJamSec: "最長卡球時間（秒）",
  rpm: "飛輪轉速（RPM）",
  ballsRemaining: "剩餘球數",
  lastShotError: "最後一球轉速誤差（RPM）",
  lastShotTx: "最後一球 tx（度）",
  tx: "tx 水平偏移（度）",
  distanceM: "距離（公尺）",
  targetRpm: "目標轉速（RPM）",
  collected: "撿到球數",
  waypointIndex: "流程階段",
  autoHits: "自動命中數",
  teleopHits: "手動命中數",
  phase: "階段（0 自動/1 手動）",
  buttonIntakePresses: "吸球鈕觸發",
  buttonShootPresses: "射球鈕觸發",
};

/** metrics 顯示：已知 key 用中文標籤，未知 key 原樣顯示。 */
export function formatMetrics(metrics: Record<string, number> | null | undefined): string {
  if (!metrics) return "—";
  const entries = Object.entries(metrics).filter(([, v]) => typeof v === "number" && isFinite(v));
  if (entries.length === 0) return "—";
  return entries
    .map(([k, v]) => `${METRIC_LABELS[k] || k}：${Number.isInteger(v) ? v : v.toFixed(2)}`)
    .join(" · ");
}

/** ISO 時間 → 台北時間顯示（管理頁最後活動 / 最後送出）。 */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });
}
