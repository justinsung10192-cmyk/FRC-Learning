// 出席率報表（2026-12-14）：管理員/幹部限定（後端 requireModerator 把關，
// 前端 canModerate 先擋一般學員）。個人出席率、全隊趨勢（週/月）、
// 期間篩選、匯出 CSV。定義與後端一致並在介面註明。
import { useCallback, useEffect, useMemo, useState } from "react";
import { useProfile } from "@/context/ProfileContext";
import {
  attendanceCsv, fetchAttendanceReport, type AttendanceReport as Report,
} from "@/lib/features-api";
import { EmptyState, LoadError, PageHeader, SearchField, matchesQuery } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { attendanceRangeInvalidFieldIds, multiFieldErrorProps } from "@/lib/form-errors";
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";

function taipeiToday(offsetDays = 0): string {
  return new Date(Date.now() + 8 * 3600 * 1000 + offsetDays * 86400000)
    .toISOString().slice(0, 10);
}

const RANGE_PRESETS = [[30, "近 30 天"], [90, "近 90 天"], [365, "近一年"]] as const;

export default function AttendanceReport() {
  const { canModerate } = useProfile();
  const [from, setFrom] = useState(() => taipeiToday(-89));
  const [to, setTo] = useState(() => taipeiToday());
  const [granularity, setGranularity] = useState<"week" | "month">("week");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"rate" | "name" | "days">("rate");
  const rangeError = !from || !to ? "請選擇起始日與結束日。" : from > to ? "起始日不能晚於結束日，請調整日期後再查詢。" : "";
  const rangeInvalidIds = attendanceRangeInvalidFieldIds(from, to);

  const load = useCallback(async () => {
    if (!from || !to || from > to) return;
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
      <div className="space-y-4">
        <PageHeader title="📊 出席率報表" />
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm dark:bg-red-950">
          只有管理者或幹部可以查看出席率報表。如需查看自己的簽到紀錄，請到「簽到」頁。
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
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const maxRate = Math.max(1, ...(report?.trend.map((t) => t.teamRate || 0) || [0]));
  const members = useMemo(() => (report?.members ?? [])
    .filter((m) => matchesQuery(query, [m.name]))
    .slice()
    .sort((a, b) => sort === "name"
      ? a.name.localeCompare(b.name, "zh-Hant")
      : sort === "days"
        ? b.attendedDays - a.attendedDays || a.name.localeCompare(b.name, "zh-Hant")
        : (b.rate ?? -1) - (a.rate ?? -1) || a.name.localeCompare(b.name, "zh-Hant")),
  [report, query, sort]);
  const applyPreset = (days: number) => {
    setFrom(taipeiToday(-(days - 1)));
    setTo(taipeiToday());
  };
  // 目前日期區間若正好對應某個快速期間，標示該選項（自訂區間則全未選）。
  const activePresetIndex = to === taipeiToday()
    ? RANGE_PRESETS.findIndex(([days]) => from === taipeiToday(-(days - 1)))
    : -1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="📊 出席率報表"
        description={report?.definition ||
          "個人出席率 = 本人有簽到天數 ÷ 期間內全隊有簽到活動天數（台北日期）；全隊出席率 = 全員出席天數總和 ÷（活動天數 × 成員數）。"}
      />

      <section className="flex flex-wrap items-end gap-3 rounded-2xl border p-4">
        <label className="text-sm font-medium">
          起始日
          <input id="attendance-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)}
            {...multiFieldErrorProps(rangeError, "attendance-range-error", "attendance-from", rangeInvalidIds)}
            className="mt-1 block min-h-11 rounded-lg border bg-background px-3 py-2 text-base md:text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </label>
        <label className="text-sm font-medium">
          結束日
          <input id="attendance-to" type="date" value={to} onChange={(e) => setTo(e.target.value)}
            {...multiFieldErrorProps(rangeError, "attendance-range-error", "attendance-to", rangeInvalidIds)}
            className="mt-1 block min-h-11 rounded-lg border bg-background px-3 py-2 text-base md:text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </label>
        <div className="flex gap-2" role="radiogroup" aria-label="趨勢粒度" onKeyDown={radioGroupKeyDown}>
          {([["week", "每週趨勢"], ["month", "每月趨勢"]] as const).map(([id, label], gIdx, arr) => (
            <button type="button" key={id} role="radio" aria-checked={granularity === id}
              tabIndex={radioTabIndex(gIdx, arr.findIndex(([x]) => x === granularity) >= 0 ? arr.findIndex(([x]) => x === granularity) : null)}
              onClick={() => setGranularity(id)}
              className={`min-h-11 rounded-xl px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${granularity === id ? "bg-blue-600 font-medium text-white" : "border"}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="快速期間" onKeyDown={radioGroupKeyDown}>
          {RANGE_PRESETS.map(([days, label], pIdx) => (
            <button key={days} type="button" role="radio" aria-checked={activePresetIndex === pIdx}
              tabIndex={radioTabIndex(pIdx, activePresetIndex >= 0 ? activePresetIndex : null)}
              onClick={() => applyPreset(days)}
              className={`min-h-11 rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${activePresetIndex === pIdx ? "bg-blue-600 font-medium text-white" : "border"}`}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => void load()} disabled={loading || !!rangeError}
          className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          {loading ? "查詢中…" : "查詢"}
        </button>
        <button type="button" onClick={exportCsv} disabled={!report}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          匯出 CSV
        </button>
        {rangeError && <p id="attendance-range-error" role="alert" className="w-full text-sm text-destructive">{rangeError}</p>}
        <p className="w-full text-xs text-muted-foreground">改日期或粒度後按「查詢」才會重新計算；快速期間只填日期。</p>
      </section>

      {error && <LoadError message={error} onRetry={() => void load()} />}
      {loading && !report && (
        <div role="status" aria-busy="true" className="space-y-3" aria-label="出席率報表載入中">
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      )}
      {report && (
        <div className="space-y-6" aria-busy={loading}>
          {loading && (
            <p role="status" className="sr-only">出席率報表查詢中，以下仍是上一次查詢結果。</p>
          )}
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
              <EmptyState title="期間內沒有簽到紀錄"
                hint="換一段期間查詢，或確認成員是否已在「簽到」頁簽到。" />
            )}
            <div className="space-y-2">
              {report.trend.map((t) => (
                <div key={t.bucket} className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="w-28 shrink-0 font-mono">{t.bucket}</span>
                  <div className="h-4 min-w-[6rem] flex-1 overflow-hidden rounded bg-slate-200" role="img"
                    aria-label={`${t.bucket} 全隊出席率 ${t.teamRate == null ? "無資料" : `${t.teamRate}%`}`}>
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

          <section className="rounded-2xl border p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">個人出席率</h2>
              <SearchField id="report-search" label="搜尋成員" placeholder="搜尋成員姓名"
                value={query} onChange={setQuery} />
              <label htmlFor="report-sort" className="sr-only">個人出席率排序</label>
              <select id="report-sort" value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="min-h-11 rounded-xl border bg-background px-3 py-2 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="rate">出席率高到低</option>
                <option value="days">出席天數多到少</option>
                <option value="name">姓名</option>
              </select>
            </div>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="個人出席率表（可左右捲動）">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <caption className="sr-only">個人出席率，期間 {report.from} 到 {report.to}</caption>
              <thead>
                <tr>
                  <th scope="col" className="border px-2 py-2 text-left">姓名</th>
                  <th scope="col" className="border px-2 py-2 text-left">角色</th>
                  <th scope="col" className="border px-2 py-2 text-left">出席天數</th>
                  <th scope="col" className="border px-2 py-2 text-left">簽到次數</th>
                  <th scope="col" className="border px-2 py-2 text-left">在場時間</th>
                  <th scope="col" className="border px-2 py-2 text-left">出席率</th>
                </tr>
              </thead>
              <tbody>
                {members.length === 0 && (
                  <tr><td colSpan={6} className="border px-2 py-3">
                    {query ? "沒有符合搜尋的成員，清除搜尋可看全部。" : "尚無成員資料。"}
                  </td></tr>
                )}
                {members.map((m) => (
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
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
