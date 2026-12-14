// 出席率報表（2026-12-14）：管理員/幹部限定（後端 requireModerator 把關，
// 前端 canModerate 先擋一般學員）。個人出席率、全隊趨勢（週/月）、
// 期間篩選、匯出 CSV。定義與後端一致並在介面註明。
import { useCallback, useEffect, useState } from "react";
import { useProfile } from "@/context/ProfileContext";
import {
  attendanceCsv, fetchAttendanceReport, type AttendanceReport as Report,
} from "@/lib/features-api";

function taipeiToday(offsetDays = 0): string {
  return new Date(Date.now() + 8 * 3600 * 1000 + offsetDays * 86400000)
    .toISOString().slice(0, 10);
}

export default function AttendanceReport() {
  const { canModerate } = useProfile();
  const [from, setFrom] = useState(() => taipeiToday(-89));
  const [to, setTo] = useState(() => taipeiToday());
  const [granularity, setGranularity] = useState<"week" | "month">("week");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setReport(await fetchAttendanceReport(from, to, granularity));
    } catch (err) {
      setError(err instanceof Error ? err.message : "讀取出席率報表失敗。");
    } finally {
      setLoading(false);
    }
  }, [from, to, granularity]);

  useEffect(() => {
    if (canModerate) void load();
    // 只在進入頁面時自動載入；之後改條件按「查詢」。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canModerate]);

  if (!canModerate) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-4">
        <h1 className="text-2xl font-bold">出席率報表</h1>
        <p className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm">
          只有管理者或幹部可以查看出席率報表。
        </p>
      </div>
    );
  }

  const exportCsv = () => {
    if (!report) return;
    const blob = new Blob([attendanceCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${report.from}-${report.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxRate = Math.max(1, ...(report?.trend.map((t) => t.teamRate || 0) || [0]));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold">📊 出席率報表</h1>
        <p className="text-sm text-muted-foreground">
          {report?.definition ||
            "個人出席率 = 本人有簽到天數 ÷ 期間內全隊有簽到活動天數（台北日期）；全隊出席率 = 全員出席天數總和 ÷（活動天數 × 成員數）。"}
        </p>
      </div>

      <section className="flex flex-wrap items-end gap-3 rounded-2xl border p-4">
        <label className="text-sm font-medium">
          起始日
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
            className="mt-1 block rounded-lg border px-3 py-2 text-sm font-normal" />
        </label>
        <label className="text-sm font-medium">
          結束日
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
            className="mt-1 block rounded-lg border px-3 py-2 text-sm font-normal" />
        </label>
        <div className="flex gap-2" role="tablist" aria-label="趨勢粒度">
          {([["week", "每週趨勢"], ["month", "每月趨勢"]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={granularity === id}
              onClick={() => setGranularity(id)}
              className={`rounded-xl px-4 py-2 text-sm ${granularity === id ? "bg-blue-600 font-medium text-white" : "border"}`}>
              {label}
            </button>
          ))}
        </div>
        <button onClick={() => void load()} disabled={loading}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {loading ? "查詢中…" : "查詢"}
        </button>
        <button onClick={exportCsv} disabled={!report}
          className="rounded-xl border px-4 py-2 text-sm font-medium disabled:opacity-50">
          匯出 CSV
        </button>
      </section>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {report && (
        <>
          <p className="text-sm text-muted-foreground">
            期間 {report.from} ~ {report.to}：成員 {report.memberCount} 人 ·
            簽到活動日 {report.totalActivityDays} 天 ·
            全隊出席率 {report.teamRate == null ? "—（期間內無簽到活動）" : `${report.teamRate}%`}
          </p>

          <section className="space-y-3 rounded-2xl border p-4">
            <h2 className="text-lg font-bold">
              全隊出席率趨勢（{report.granularity === "month" ? "每月" : "每週，週一起算"}）
            </h2>
            {report.trend.length === 0 && (
              <p className="text-sm text-muted-foreground">期間內沒有簽到紀錄。</p>
            )}
            <div className="space-y-2">
              {report.trend.map((t) => (
                <div key={t.bucket} className="flex items-center gap-3 text-sm">
                  <span className="w-28 shrink-0 font-mono">{t.bucket}</span>
                  <div className="h-4 flex-1 overflow-hidden rounded bg-slate-200">
                    <div className="h-full rounded bg-gradient-to-r from-blue-600 to-violet-600"
                      style={{ width: `${((t.teamRate || 0) / maxRate) * 100}%` }} />
                  </div>
                  <span className="w-44 shrink-0 text-muted-foreground">
                    {t.teamRate == null ? "—" : `${t.teamRate}%`}（活動 {t.activityDays} 天 · 出席 {t.personDays} 人天）
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-x-auto rounded-2xl border p-4">
            <h2 className="mb-3 text-lg font-bold">個人出席率</h2>
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border px-2 py-1 text-left">姓名</th>
                  <th className="border px-2 py-1 text-left">角色</th>
                  <th className="border px-2 py-1 text-left">出席天數</th>
                  <th className="border px-2 py-1 text-left">簽到次數</th>
                  <th className="border px-2 py-1 text-left">在場時間</th>
                  <th className="border px-2 py-1 text-left">出席率</th>
                </tr>
              </thead>
              <tbody>
                {report.members.length === 0 && (
                  <tr><td colSpan={6} className="border px-2 py-1">尚無成員資料。</td></tr>
                )}
                {report.members.map((m) => (
                  <tr key={m.name}>
                    <td className="border px-2 py-1">{m.name}</td>
                    <td className="border px-2 py-1">
                      {m.role === "admin" ? "管理者" : m.teamRole === "officer" ? "幹部" : "學員"}
                    </td>
                    <td className="border px-2 py-1">{m.attendedDays} / {report.totalActivityDays}</td>
                    <td className="border px-2 py-1">{m.checkins}</td>
                    <td className="border px-2 py-1">
                      {Math.floor(m.totalMinutes / 60)} 小時 {m.totalMinutes % 60} 分
                    </td>
                    <td className="border px-2 py-1">{m.rate == null ? "—" : `${m.rate}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
