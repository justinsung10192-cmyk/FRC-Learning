// 學員排行榜與成就徽章（2026-12-14）：綜合排行涵蓋技能主線完成課數
// （各技能主線同權重）/歷史判題 AC/出席天數，可切換單項排行；
// 下方我的徽章（已獲得/未獲得）與技能主線完成證書入口。
// 後端只回姓名與統計，不含 email/學號。
import { useEffect, useMemo, useState } from "react";
import {
  fetchLeaderboard, type LeaderboardData, type LeaderboardEntry,
} from "@/lib/features-api";
import { CertificateCard, TrackCertificateCard } from "@/components/certificate-card";
import { getTrackLessons } from "@/lib/track-courses";
import { LoadError, LoadingState, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";

type SortKey =
  | "score" | "completedLessons" | "fusionPassed" | "machiningPassed"
  | "electricalPassed" | "competitionPassed" | "outreachPassed"
  | "ojAc" | "attendanceDays";
const SORT_TABS: Array<{ id: SortKey; label: string }> = [
  { id: "score", label: "綜合排行" },
  { id: "completedLessons", label: "程式主線" },
  { id: "fusionPassed", label: "繪圖主線" },
  { id: "machiningPassed", label: "加工主線" },
  { id: "electricalPassed", label: "配電氣動" },
  { id: "competitionPassed", label: "比賽實務" },
  { id: "outreachPassed", label: "公關行政" },
  { id: "ojAc", label: "歷史判題 AC" },
  { id: "attendanceDays", label: "出席天數" },
];
const MEDALS = ["🥇", "🥈", "🥉"];

export default function Leaderboard() {
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(30);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError("");
    fetchLeaderboard()
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err: Error) => { if (!cancelled) setError(err.message || "讀取排行榜失敗。"); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const sorted = useMemo(() => {
    if (!data) return [];
    return [...data.entries].sort((a, b) =>
      (b[sortKey] ?? 0) - (a[sortKey] ?? 0) || b.score - a.score ||
      a.name.localeCompare(b.name, "zh-Hant"));
  }, [data, sortKey]);
  // 搜尋只縮小顯示範圍，名次仍以全體排序計算（下方用 sorted 的 index）。
  const shown = useMemo(
    () => sorted.map((e, i) => ({ e, rankIndex: i })).filter(({ e }) => matchesQuery(query, [e.name])),
    [sorted, query],
  );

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
            <span aria-hidden>{def.icon}</span> {def.label}
            <span className="sr-only">：{def.description}</span>
          </span>
        ) : null;
      })}
    </span>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="🏆 學員排行榜與成就徽章"
        description={`${data?.scoring || "綜合分 = 技能主線完成課數（程式+繪圖+加工+配電氣動+比賽實務+公關行政）×10 + 歷史判題 AC 題數×5（線上判題已移除，歷史分數保留） + 出席天數×2"}；出席天數以台北日期計算${data ? `（全隊共 ${data.totalActivityDays} 個簽到活動日）` : ""}。排行榜僅顯示姓名與統計。`}
      />
      {error && <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {!data && !error && (
        <LoadingState label="排行榜載入中…">
          <Skeleton className="h-10 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </LoadingState>
      )}

      {data && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="排行方式" onKeyDown={radioGroupKeyDown}>
              {SORT_TABS.map((t, tIdx) => (
                <button type="button" key={t.id} role="radio" aria-checked={sortKey === t.id}
                  tabIndex={radioTabIndex(tIdx, SORT_TABS.findIndex((x) => x.id === sortKey) >= 0 ? SORT_TABS.findIndex((x) => x.id === sortKey) : null)}
                  onClick={() => { setSortKey(t.id); setVisible(30); }}
                  className={`min-h-11 rounded-xl px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${sortKey === t.id ? "bg-blue-600 font-medium text-white" : "border"}`}>
                  {t.label}
                </button>
              ))}
            </div>
            <SearchField id="lb-search" label="搜尋學員" placeholder="搜尋姓名（名次不變）"
              value={query} onChange={(v) => { setQuery(v); setVisible(30); }} />
          </div>

          <section className="overflow-x-auto rounded-2xl border p-4" tabIndex={0} aria-label="學員排行榜表（可左右捲動）">
            <table className="w-full min-w-[1080px] border-collapse text-sm">
              <caption className="sr-only">學員排行榜，依目前選擇的排行方式排序</caption>
              <thead>
                <tr>
                  <th scope="col" className="border px-2 py-2 text-left">名次</th>
                  <th scope="col" className="border px-2 py-2 text-left">姓名</th>
                  <th scope="col" className="border px-2 py-2 text-left">綜合分</th>
                  <th scope="col" className="border px-2 py-2 text-left">程式主線</th>
                  <th scope="col" className="border px-2 py-2 text-left">繪圖主線</th>
                  <th scope="col" className="border px-2 py-2 text-left">加工主線</th>
                  <th scope="col" className="border px-2 py-2 text-left">配電氣動</th>
                  <th scope="col" className="border px-2 py-2 text-left">比賽實務</th>
                  <th scope="col" className="border px-2 py-2 text-left">公關行政</th>
                  <th scope="col" className="border px-2 py-2 text-left">歷史判題 AC</th>
                  <th scope="col" className="border px-2 py-2 text-left">出席天數</th>
                  <th scope="col" className="border px-2 py-2 text-left">徽章</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr><td colSpan={12} className="border px-2 py-3">
                    {query ? "沒有符合搜尋的學員，清除搜尋可看全部名次。" : "尚無學員資料。完成課程、判題或簽到後，統計會出現在這裡。"}
                  </td></tr>
                )}
                {shown.slice(0, visible).map(({ e, rankIndex: i }) => {
                  // 並列名次：與前一名同分（依目前排序欄位）共用名次/獎牌，
                  // 不因姓名排序把同分者硬分高下。
                  const rank = i > 0 && (sorted[i - 1][sortKey] ?? 0) === (e[sortKey] ?? 0)
                    ? sorted.findIndex((x) => (x[sortKey] ?? 0) === (e[sortKey] ?? 0)) + 1
                    : i + 1;
                  return (
                  <tr key={`${e.name}-${i}`} className={e.isMe ? "bg-blue-50 font-medium dark:bg-blue-950" : ""}>
                    <td className="border px-2 py-1">
                      {MEDALS[rank - 1]
                        ? <><span aria-hidden>{MEDALS[rank - 1]}</span> {rank}<span className="sr-only">（第 {rank} 名）</span></>
                        : rank}
                    </td>
                    <td className="border px-2 py-1">{e.name}{e.isMe ? "（你）" : ""}</td>
                    <td className="border px-2 py-1">{e.score}</td>
                    <td className="border px-2 py-1">{e.completedLessons} / {e.totalLessons}</td>
                    <td className="border px-2 py-1">{e.fusionPassed ?? 0} / {getTrackLessons("fusion").length}</td>
                    <td className="border px-2 py-1">{e.machiningPassed ?? 0} / {getTrackLessons("machining").length}</td>
                    <td className="border px-2 py-1">{e.electricalPassed ?? 0} / {getTrackLessons("electrical").length}</td>
                    <td className="border px-2 py-1">{e.competitionPassed ?? 0} / {getTrackLessons("competition").length}</td>
                    <td className="border px-2 py-1">{e.outreachPassed ?? 0} / {getTrackLessons("outreach").length}</td>
                    <td className="border px-2 py-1">{e.ojAc}</td>
                    <td className="border px-2 py-1">{e.attendanceDays}</td>
                    <td className="border px-2 py-1">{renderBadges(e)}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            <ShowMore shown={visible} total={shown.length} unit="位學員"
              onMore={() => setVisible((v) => v + 30)} />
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
                    <p className="font-bold">
                      <span aria-hidden>{def.icon}</span> {def.label}
                      {earned ? <span aria-hidden> ✓</span> : null}
                      <span className="sr-only">（{earned ? "已獲得" : "尚未獲得"}）</span>
                    </p>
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
            <TrackCertificateCard track="electrical" />
            <TrackCertificateCard track="competition" />
            <TrackCertificateCard track="outreach" />
          </div>
        </>
      )}
    </div>
  );
}
