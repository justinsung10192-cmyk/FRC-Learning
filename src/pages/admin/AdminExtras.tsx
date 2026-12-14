// 教學管理新增分頁（2026-12-14）：全班徽章總覽、賽季日曆編輯。
// 徽章資料走 /api/leaderboard（管理員看全班）；賽季隊伍日期走
// /api/admin/season-calendar（admin 限定，後端驗證），官網公開讀取。
import { useEffect, useState } from "react";
import {
  fetchLeaderboard, fetchSeasonTeamEvents, saveSeasonTeamEvents,
  type LeaderboardData, type SeasonEventKind, type SeasonTeamEvent,
} from "@/lib/features-api";
import { OFFICIAL_SEASON_EVENTS } from "@/lib/season";

export function BadgesAdmin() {
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard()
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err: Error) => { if (!cancelled) setError(err.message || "讀取徽章總覽失敗。"); });
    return () => { cancelled = true; };
  }, []);
  const badgeById = new Map((data?.badgeDefs || []).map((b) => [b.id, b]));
  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h2 className="text-lg font-bold">全班徽章總覽</h2>
      <p className="text-sm text-muted-foreground">
        依三主線完成課數（程式/繪圖/加工）、判題 AC 與出席天數即時判定；{data?.scoring || ""}
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="text-sm text-muted-foreground">載入中…</p>}
      {data && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="border px-2 py-1 text-left">姓名</th>
                <th className="border px-2 py-1 text-left">綜合分</th>
                <th className="border px-2 py-1 text-left">程式</th>
                <th className="border px-2 py-1 text-left">繪圖</th>
                <th className="border px-2 py-1 text-left">加工</th>
                <th className="border px-2 py-1 text-left">判題 AC</th>
                <th className="border px-2 py-1 text-left">出席天數</th>
                <th className="border px-2 py-1 text-left">徽章（{data.badgeDefs.length} 種）</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.length === 0 && (
                <tr><td colSpan={6} className="border px-2 py-1">尚無學員資料。</td></tr>
              )}
              {data.entries.map((e, i) => (
                <tr key={`${e.name}-${i}`}>
                  <td className="border px-2 py-1">{e.name}</td>
                  <td className="border px-2 py-1">{e.score}</td>
                  <td className="border px-2 py-1">{e.completedLessons} / {e.totalLessons}</td>
                  <td className="border px-2 py-1">{e.fusionPassed ?? 0}</td>
                  <td className="border px-2 py-1">{e.machiningPassed ?? 0}</td>
                  <td className="border px-2 py-1">{e.ojAc}</td>
                  <td className="border px-2 py-1">{e.attendanceDays}</td>
                  <td className="border px-2 py-1">
                    <span className="flex flex-wrap gap-1">
                      {e.badges.length === 0 && <span className="text-xs text-muted-foreground">尚無徽章</span>}
                      {e.badges.map((id) => {
                        const def = badgeById.get(id);
                        return def ? (
                          <span key={id} title={def.description}
                            className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                            {def.icon} {def.label}
                          </span>
                        ) : null;
                      })}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const KIND_OPTIONS: Array<{ id: SeasonEventKind; label: string }> = [
  { id: "regional", label: "區域賽" },
  { id: "camp", label: "營隊" },
  { id: "competition", label: "競賽" },
  { id: "other", label: "其他隊伍活動" },
];

function emptyEvent(): SeasonTeamEvent {
  return {
    id: `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    kind: "regional", titleZh: "", titleEn: "", date: "", endDate: null, noteZh: "", noteEn: "",
  };
}

export function SeasonCalendarAdmin() {
  const [events, setEvents] = useState<SeasonTeamEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchSeasonTeamEvents()
      .then((evs) => { if (!cancelled) { setEvents(evs); setLoaded(true); } })
      .catch(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, []);

  const update = (idx: number, patch: Partial<SeasonTeamEvent>) =>
    setEvents((prev) => prev.map((e, i) => (i === idx ? { ...e, ...patch } : e)));

  const save = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await saveSeasonTeamEvents(events);
      setEvents(saved);
      setNotice(`已儲存 ${saved.length} 筆隊伍日期，官網賽季倒數區塊已同步。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "儲存賽季日期失敗。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border p-4">
      <div>
        <h2 className="text-lg font-bold">賽季日曆（隊伍專屬日期）</h2>
        <p className="text-sm text-muted-foreground">
          區域賽、營隊等隊伍日期在此編輯，儲存後顯示在官網「賽季倒數」區塊；
          清單為空時官網顯示「日期公布後更新」。FIRST 官方日期（Kickoff{" "}
          {OFFICIAL_SEASON_EVENTS[0].dateLabelZh} 等）已內建並附官方來源，不需在此設定。
        </p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {notice && <p className="text-sm text-green-700">{notice}</p>}
      {!loaded && <p className="text-sm text-muted-foreground">載入中…</p>}
      {loaded && events.length === 0 && (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          目前尚未設定隊伍日期，官網顯示「日期公布後更新」。按「新增日期」填入區域賽／營隊日期。
        </p>
      )}
      {events.map((e, idx) => (
        <div key={e.id} className="space-y-3 rounded-xl border p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">
              標題（中文，必填）
              <input value={e.titleZh} onChange={(ev) => update(idx, { titleZh: ev.target.value })}
                placeholder="例如：2027 New Taipei City Regional"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-sm font-medium">
              標題（英文）
              <input value={e.titleEn} onChange={(ev) => update(idx, { titleEn: ev.target.value })}
                placeholder="e.g. 2027 New Taipei City Regional"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-sm font-medium">
              類型
              <select value={e.kind}
                onChange={(ev) => update(idx, { kind: ev.target.value as SeasonEventKind })}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal">
                {KIND_OPTIONS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-medium">
                開始日（必填）
                <input type="date" value={e.date} onChange={(ev) => update(idx, { date: ev.target.value })}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-sm font-medium">
                結束日（選填）
                <input type="date" value={e.endDate || ""}
                  onChange={(ev) => update(idx, { endDate: ev.target.value || null })}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
              </label>
            </div>
            <label className="text-sm font-medium">
              備註（中文）
              <input value={e.noteZh} onChange={(ev) => update(idx, { noteZh: ev.target.value })}
                placeholder="例如：新北市 · 隊伍參賽"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-sm font-medium">
              備註（英文）
              <input value={e.noteEn} onChange={(ev) => update(idx, { noteEn: ev.target.value })}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
            </label>
          </div>
          <button onClick={() => setEvents((prev) => prev.filter((_, i) => i !== idx))}
            className="rounded-lg border border-red-300 px-3 py-1 text-sm text-red-700">
            刪除此日期
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setEvents((prev) => [...prev, emptyEvent()])}
          className="rounded-xl border px-4 py-2 text-sm font-medium">
          ＋ 新增日期
        </button>
        <button onClick={() => void save()} disabled={saving || !loaded}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {saving ? "儲存中…" : "儲存並發布到官網"}
        </button>
      </div>
    </section>
  );
}
