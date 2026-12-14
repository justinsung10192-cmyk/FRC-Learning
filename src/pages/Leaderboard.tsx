// 學員排行榜與成就徽章（2026-12-14）：綜合排行涵蓋三主線完成課數
// （程式/繪圖/加工同權重）/判題 AC/出席天數，可切換單項排行；
// 下方我的徽章（已獲得/未獲得）與三主線完成證書入口。
// 後端只回姓名與統計，不含 email/學號。
import { useEffect, useMemo, useState } from "react";
import {
  fetchLeaderboard, type LeaderboardData, type LeaderboardEntry,
} from "@/lib/features-api";
import { CertificateCard, TrackCertificateCard } from "@/components/certificate-card";
import { getTrackLessons } from "@/lib/track-courses";

type SortKey =
  | "score" | "completedLessons" | "fusionPassed" | "machiningPassed"
  | "ojAc" | "attendanceDays";
const SORT_TABS: Array<{ id: SortKey; label: string }> = [
  { id: "score", label: "綜合排行" },
  { id: "completedLessons", label: "程式主線" },
  { id: "fusionPassed", label: "繪圖主線" },
  { id: "machiningPassed", label: "加工主線" },
  { id: "ojAc", label: "判題 AC" },
  { id: "attendanceDays", label: "出席天數" },
];
const MEDALS = ["🥇", "🥈", "🥉"];

export default function Leaderboard() {
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("score");

  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard()
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err: Error) => { if (!cancelled) setError(err.message || "讀取排行榜失敗。"); });
    return () => { cancelled = true; };
  }, []);

  const sorted = useMemo(() => {
    if (!data) return [];
    return [...data.entries].sort((a, b) =>
      (b[sortKey] ?? 0) - (a[sortKey] ?? 0) || b.score - a.score ||
      a.name.localeCompare(b.name, "zh-Hant"));
  }, [data, sortKey]);

  const badgeById = useMemo(
    () => new Map((data?.badgeDefs || []).map((b) => [b.id, b])),
    [data],
  );
  const myBadges = new Set(data?.me?.badges || []);

  const renderBadges = (entry: LeaderboardEntry) => (
    <span className="flex flex-wrap gap-1">
      {entry.badges.length === 0 && <span className="text-xs text-muted-foreground">—</span>}
      {entry.badges.map((id) => {
        const def = badgeById.get(id);
        return def ? (
          <span key={id} title={`${def.label}：${def.description}`}
            className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
            {def.icon} {def.label}
          </span>
        ) : null;
      })}
    </span>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold">🏆 學員排行榜與成就徽章</h1>
        <p className="text-sm text-muted-foreground">
          {data?.scoring || "綜合分 = 三主線完成課數（程式+繪圖+加工）×10 + 判題 AC 題數×5 + 出席天數×2"}；
          出席天數以台北日期計算{data ? `（全隊共 ${data.totalActivityDays} 個簽到活動日）` : ""}。
          排行榜僅顯示姓名與統計。
        </p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="text-sm text-muted-foreground">排行榜載入中…</p>}

      {data && (
        <>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="排行方式">
            {SORT_TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={sortKey === t.id}
                onClick={() => setSortKey(t.id)}
                className={`rounded-xl px-4 py-2 text-sm ${sortKey === t.id ? "bg-blue-600 font-medium text-white" : "border"}`}>
                {t.label}
              </button>
            ))}
          </div>

          <section className="overflow-x-auto rounded-2xl border p-4">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border px-2 py-1 text-left">名次</th>
                  <th className="border px-2 py-1 text-left">姓名</th>
                  <th className="border px-2 py-1 text-left">綜合分</th>
                  <th className="border px-2 py-1 text-left">程式主線</th>
                  <th className="border px-2 py-1 text-left">繪圖主線</th>
                  <th className="border px-2 py-1 text-left">加工主線</th>
                  <th className="border px-2 py-1 text-left">判題 AC</th>
                  <th className="border px-2 py-1 text-left">出席天數</th>
                  <th className="border px-2 py-1 text-left">徽章</th>
                </tr>
              </thead>
              <tbody>
                {sorted.length === 0 && (
                  <tr><td colSpan={9} className="border px-2 py-1">尚無學員資料。</td></tr>
                )}
                {sorted.map((e, i) => {
                  // 並列名次：與前一名同分（依目前排序欄位）共用名次/獎牌，
                  // 不因姓名排序把同分者硬分高下。
                  const rank = i > 0 && (sorted[i - 1][sortKey] ?? 0) === (e[sortKey] ?? 0)
                    ? sorted.findIndex((x) => (x[sortKey] ?? 0) === (e[sortKey] ?? 0)) + 1
                    : i + 1;
                  return (
                  <tr key={`${e.name}-${i}`} className={e.isMe ? "bg-blue-50 font-medium dark:bg-blue-950" : ""}>
                    <td className="border px-2 py-1">{MEDALS[rank - 1] || rank}</td>
                    <td className="border px-2 py-1">{e.name}{e.isMe ? "（你）" : ""}</td>
                    <td className="border px-2 py-1">{e.score}</td>
                    <td className="border px-2 py-1">{e.completedLessons} / {e.totalLessons}</td>
                    <td className="border px-2 py-1">{e.fusionPassed ?? 0} / {getTrackLessons("fusion").length}</td>
                    <td className="border px-2 py-1">{e.machiningPassed ?? 0} / {getTrackLessons("machining").length}</td>
                    <td className="border px-2 py-1">{e.ojAc}</td>
                    <td className="border px-2 py-1">{e.attendanceDays}</td>
                    <td className="border px-2 py-1">{renderBadges(e)}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section className="space-y-3 rounded-2xl border p-4">
            <h2 className="text-lg font-bold">
              我的成就徽章（{myBadges.size} / {data.badgeDefs.length}）
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.badgeDefs.map((def) => {
                const earned = myBadges.has(def.id);
                return (
                  <div key={def.id}
                    className={`rounded-xl border p-3 ${earned ? "border-amber-300 bg-amber-50 dark:bg-amber-950" : "opacity-55"}`}>
                    <p className="font-bold">{def.icon} {def.label}{earned ? " ✓" : ""}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{def.description}</p>
                  </div>
                );
              })}
            </div>
          </section>

          <CertificateCard />
          <div className="grid gap-4 md:grid-cols-2">
            <TrackCertificateCard track="fusion" />
            <TrackCertificateCard track="machining" />
          </div>
        </>
      )}
    </div>
  );
}
