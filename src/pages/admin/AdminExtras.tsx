// 教學管理新增分頁（2026-12-14）：全班徽章總覽、賽季日曆編輯。
// 徽章資料走 /api/leaderboard（管理員看全班）；賽季隊伍日期走
// /api/admin/season-calendar（admin 限定，後端驗證），官網公開讀取。
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchLeaderboard, fetchSeasonTeamEvents, saveSeasonTeamEvents,
  type LeaderboardData, type SeasonEventKind, type SeasonTeamEvent,
} from "@/lib/features-api";
import { OFFICIAL_SEASON_EVENTS } from "@/lib/season";
import { EmptyState, LoadError, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, RefreshCcw } from "lucide-react";
import { multiFieldErrorProps, seasonCalendarFirstInvalid } from "@/lib/form-errors";

export function BadgesAdmin() {
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard()
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err: Error) => { if (!cancelled) setError(err.message || "讀取徽章總覽失敗。"); });
    return () => { cancelled = true; };
  }, [reloadKey]);
  const entries = useMemo(() => (data?.entries ?? [])
    .filter((e) => matchesQuery(query, [e.name]))
    .slice()
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "zh-Hant")),
  [data, query]);
  const badgeById = new Map((data?.badgeDefs || []).map((b) => [b.id, b]));
  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h2 className="text-lg font-bold">全班徽章總覽</h2>
      <p className="text-sm text-muted-foreground">
        依技能主線完成課數、判題 AC 與出席天數即時判定；{data?.scoring || ""}
      </p>
      <SearchField id="badges-search" label="搜尋學員" placeholder="搜尋學員姓名"
        value={query} onChange={setQuery} />
      {error && <LoadError message={error} onRetry={() => { setError(""); setReloadKey((k) => k + 1); }} />}
      {!data && !error && <Skeleton className="h-64 w-full rounded-2xl" aria-label="徽章總覽載入中" />}
      {data && (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="全班徽章總覽表（可左右捲動）">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <caption className="sr-only">全班徽章總覽，依綜合分排序</caption>
            <thead>
              <tr>
                <th scope="col" className="border px-2 py-2 text-left">姓名</th>
                <th scope="col" className="border px-2 py-2 text-left">綜合分</th>
                <th scope="col" className="border px-2 py-2 text-left">程式</th>
                <th scope="col" className="border px-2 py-2 text-left">繪圖</th>
                <th scope="col" className="border px-2 py-2 text-left">加工</th>
                <th scope="col" className="border px-2 py-2 text-left">配電氣動</th>
                <th scope="col" className="border px-2 py-2 text-left">比賽實務</th>
                <th scope="col" className="border px-2 py-2 text-left">公關行政</th>
                <th scope="col" className="border px-2 py-2 text-left">判題 AC</th>
                <th scope="col" className="border px-2 py-2 text-left">出席天數</th>
                <th scope="col" className="border px-2 py-2 text-left">徽章（{data.badgeDefs.length} 種）</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 && (
                <tr><td colSpan={11} className="border px-2 py-3">
                  {query ? "沒有符合搜尋的學員，清除搜尋可看全部。" : "尚無學員資料。"}
                </td></tr>
              )}
              {entries.map((e, i) => (
                <tr key={`${e.name}-${i}`}>
                  <td className="border px-2 py-1">{e.name}</td>
                  <td className="border px-2 py-1">{e.score}</td>
                  <td className="border px-2 py-1">{e.completedLessons} / {e.totalLessons}</td>
                  <td className="border px-2 py-1">{e.fusionPassed ?? 0}</td>
                  <td className="border px-2 py-1">{e.machiningPassed ?? 0}</td>
                  <td className="border px-2 py-1">{e.electricalPassed ?? 0}</td>
                  <td className="border px-2 py-1">{e.competitionPassed ?? 0}</td>
                  <td className="border px-2 py-1">{e.outreachPassed ?? 0}</td>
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
      .catch((err: Error) => {
        if (!cancelled) {
          setLoaded(true);
          setError(`讀取賽季日期失敗：${err.message || "未知錯誤"}。下方清單可能不是目前官網上的內容，請重新整理後再編輯，避免覆蓋。`);
        }
      });
    return () => { cancelled = true; };
  }, []);

  const update = (idx: number, patch: Partial<SeasonTeamEvent>) =>
    setEvents((prev) => prev.map((e, i) => (i === idx ? { ...e, ...patch } : e)));

  const firstInvalid = seasonCalendarFirstInvalid(events);
  const validationError = !firstInvalid ? ""
    : firstInvalid.reason === "title"
      ? `第 ${firstInvalid.index + 1} 筆日期缺少中文標題，請填寫後再儲存。`
      : firstInvalid.reason === "date"
        ? `第 ${firstInvalid.index + 1} 筆「${events[firstInvalid.index].titleZh}」缺少開始日，請選擇日期後再儲存。`
        : `第 ${firstInvalid.index + 1} 筆「${events[firstInvalid.index].titleZh}」結束日早於開始日，請調整。`;

  const save = async () => {
    if (saving || validationError) return;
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
          區域賽等隊伍日期在此編輯，儲存後顯示在官網「賽季倒數」區塊；
          清單為空時官網顯示「日期公布後更新」。FIRST 官方日期（Kickoff{" "}
          {OFFICIAL_SEASON_EVENTS[0].dateLabelZh} 等）已內建並附官方來源，不需在此設定。
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
      {!loaded && <Skeleton className="h-40 w-full rounded-2xl" aria-label="賽季日期載入中" />}
      {loaded && events.length === 0 && (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          目前尚未設定隊伍日期，官網顯示「日期公布後更新」。按「新增日期」填入區域賽日期。
        </p>
      )}
      {events.map((e, idx) => (
        <div key={e.id} className="space-y-3 rounded-xl border p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">
              標題（中文，必填）
              <input id={`season-event-${idx}-title-zh`} aria-required="true" value={e.titleZh} onChange={(ev) => update(idx, { titleZh: ev.target.value })}
                {...multiFieldErrorProps(validationError, "season-calendar-validation-error", `season-event-${idx}-title-zh`, firstInvalid?.fieldIds ?? [])}
                placeholder="例如：2027 New Taipei City Regional"
                className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
            </label>
            <label className="text-sm font-medium">
              標題（英文）
              <input value={e.titleEn} onChange={(ev) => update(idx, { titleEn: ev.target.value })}
                placeholder="e.g. 2027 New Taipei City Regional"
                className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
            </label>
            <label className="text-sm font-medium">
              類型
              <select value={e.kind}
                onChange={(ev) => update(idx, { kind: ev.target.value as SeasonEventKind })}
                className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal">
                {KIND_OPTIONS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-medium">
                開始日（必填）
                <input id={`season-event-${idx}-date`} aria-required="true" type="date" value={e.date} onChange={(ev) => update(idx, { date: ev.target.value })}
                  {...multiFieldErrorProps(validationError, "season-calendar-validation-error", `season-event-${idx}-date`, firstInvalid?.fieldIds ?? [])}
                  className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
              </label>
              <label className="text-sm font-medium">
                結束日（選填）
                <input id={`season-event-${idx}-end-date`} type="date" value={e.endDate || ""}
                  {...multiFieldErrorProps(validationError, "season-calendar-validation-error", `season-event-${idx}-end-date`, firstInvalid?.fieldIds ?? [])}
                  onChange={(ev) => update(idx, { endDate: ev.target.value || null })}
                  className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
              </label>
            </div>
            <label className="text-sm font-medium">
              備註（中文）
              <input value={e.noteZh} onChange={(ev) => update(idx, { noteZh: ev.target.value })}
                placeholder="例如：新北市 · 隊伍參賽"
                className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
            </label>
            <label className="text-sm font-medium">
              備註（英文）
              <input value={e.noteEn} onChange={(ev) => update(idx, { noteEn: ev.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
            </label>
          </div>
          <button type="button" onClick={() => setEvents((prev) => prev.filter((_, i) => i !== idx))}
            aria-label={`刪除此日期：${e.titleZh || `第 ${idx + 1} 筆`}`}
            className="min-h-11 rounded-lg border border-red-300 px-3 py-1 text-sm text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            刪除此日期
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setEvents((prev) => [...prev, emptyEvent()])}
          className="inline-flex min-h-11 items-center rounded-xl border px-4 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Plus className="mr-1 h-4 w-4" aria-hidden />新增日期
        </button>
        <button type="button" onClick={() => void save()} disabled={saving || !loaded || !!validationError}
          className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          {saving ? "儲存中…" : "儲存並發布到官網"}
        </button>
        {validationError && <p id="season-calendar-validation-error" role="alert" className="w-full text-sm text-destructive">{validationError}</p>}
      </div>
    </section>
  );
}

// ---- 操作審計紀錄與資料匯出（2026-12-14，限管理員，後端把關）----
import {
  EXPORT_DATASETS, downloadCsvExport, downloadJsonExport, fetchAuditLogs,
  type AuditLogEntry,
} from "@/lib/team-ops-api";
import { DateTime } from "@/components/date-time";

const AUDIT_ACTION_LABELS: Record<string, string> = {
  "account.delete": "刪除帳號",
  "account.disable": "停用帳號",
  "account.enable": "恢復帳號",
  "account.role_change": "改管理員角色",
  "account.officer_change": "改幹部身分",
  "account.reset_password": "重設他人密碼",
  "account.change_password": "自助改密碼",
  "account.profile_update": "改姓名",
  "account.admin_redeem": "授權碼升管理員",
  "team_key.view": "查看加入金鑰",
  "team_key.regenerate": "重新產生加入金鑰",
  "team_key.customize": "自訂加入金鑰",
  "announcement.create": "發佈公告",
  "announcement.update": "編輯公告",
  "announcement.archive": "下架公告",
  "announcement.republish": "重新上架公告",
  "announcement.delete": "刪除公告",
  "push.send": "推播發送",
  "signoff.review": "簽核審核",
  "assignment.grade": "課程作業批改",
  "assignment.feedback": "隊伍作業回饋",
  "settings.app_update": "app 設定變更",
  "season_calendar.update": "賽季日期編輯",
  "data.export": "資料匯出",
  "whiteboard.delete": "刪除白板",
  "discussion.delete": "刪除討論串",
  "discussion_comment.delete": "刪除討論留言",
  "idea.delete": "刪除提案",
  "idea_comment.delete": "刪除提案留言",
  "assignment.delete": "刪除課程作業",
  "submission.delete": "刪除課程繳交",
  "team_assignment.delete": "刪除隊伍作業",
  "team_submission.delete": "刪除隊伍繳交",
  "meeting.delete": "刪除集會",
  "course.delete": "刪除教材",
};

export function AuditLogAdmin() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [action, setAction] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(50);
  // 篩選快速切換時只接受目前條件且序號最新的回應，避免舊篩選結果覆蓋。
  const actionRef = useRef(action);
  const loadSeqRef = useRef(0);

  const load = async (nextAction: string) => {
    if (nextAction !== actionRef.current) return;
    const seq = ++loadSeqRef.current;
    const isLatest = () => seq === loadSeqRef.current && nextAction === actionRef.current;
    setLoading(true);
    setError("");
    try {
      const nextLogs = await fetchAuditLogs(nextAction);
      if (isLatest()) setLogs(nextLogs);
    } catch (err) {
      if (isLatest()) setError(err instanceof Error ? err.message : "讀取審計紀錄失敗。");
    } finally {
      if (isLatest()) setLoading(false);
    }
  };

  useEffect(() => { void load(""); }, []);
  const filteredLogs = useMemo(() => logs.filter((log) =>
    matchesQuery(query, [log.actorName, AUDIT_ACTION_LABELS[log.action] ?? log.action, log.targetType,
      Object.values(log.detail).map(String).join(" ")])),
  [logs, query]);

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h2 className="text-lg font-bold">操作審計紀錄（僅管理員）</h2>
      <p className="text-sm text-muted-foreground">
        記錄刪帳號、改角色、加入金鑰操作、簽核、公告、推播、匯出等關鍵操作；
        不記錄密碼、金鑰或密鑰內容。保留 2 年。
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={action}
          onChange={(e) => { actionRef.current = e.target.value; setAction(e.target.value); void load(e.target.value); }}
          className="min-h-11 rounded-lg border px-3 py-2 text-base md:text-sm"
          aria-label="依操作類型篩選"
        >
          <option value="">全部操作</option>
          {Object.entries(AUDIT_ACTION_LABELS).map(([id, label]) => (
            <option key={id} value={id}>{label}（{id}）</option>
          ))}
        </select>
        <SearchField id="audit-search" label="搜尋審計紀錄" placeholder="搜尋操作者、操作或詳情"
          value={query} onChange={(v) => { setQuery(v); setVisible(50); }} />
        <button type="button" onClick={() => void load(action)} disabled={loading}
          className="inline-flex min-h-11 items-center rounded-xl border px-4 py-2 text-sm font-medium disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <RefreshCcw className="mr-2 h-4 w-4" aria-hidden />
          {loading ? "載入中…" : "重新整理"}
        </button>
      </div>
      {error && <LoadError message={error} onRetry={() => void load(action)} />}
      {loading && logs.length === 0 && <Skeleton className="h-64 w-full rounded-2xl" aria-label="審計紀錄載入中" />}
      {!loading && !error && filteredLogs.length === 0 && (
        <EmptyState
          title={query || action ? "沒有符合條件的審計紀錄" : "尚無審計紀錄"}
          hint={query || action ? "清除搜尋或改選「全部操作」看其他紀錄。" : "功能上線後的管理操作（改角色、公告、匯出等）會出現在這裡。"}
          action={query || action ? (
            <button type="button" onClick={() => { setQuery(""); actionRef.current = ""; setAction(""); void load(""); }}
              className="mt-2 min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">清除篩選</button>
          ) : undefined}
        />
      )}
      {filteredLogs.length > 0 && (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="操作審計紀錄表（可左右捲動）">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <caption className="sr-only">操作審計紀錄</caption>
            <thead>
              <tr>
                <th scope="col" className="border px-2 py-2 text-left">時間</th>
                <th scope="col" className="border px-2 py-2 text-left">操作者</th>
                <th scope="col" className="border px-2 py-2 text-left">操作</th>
                <th scope="col" className="border px-2 py-2 text-left">對象</th>
                <th scope="col" className="border px-2 py-2 text-left">詳情</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.slice(0, visible).map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap border px-2 py-1"><DateTime value={log.createdAt} withTime /></td>
                  <td className="border px-2 py-1">{log.actorName || "（系統）"}</td>
                  <td className="border px-2 py-1">
                    {AUDIT_ACTION_LABELS[log.action] || log.action}
                    <span className="block text-xs text-muted-foreground">{log.action}</span>
                  </td>
                  <td className="border px-2 py-1">
                    {log.targetType}{log.targetId ? ` · ${log.targetId.slice(0, 8)}…` : ""}
                  </td>
                  <td className="border px-2 py-1 text-xs">
                    {Object.entries(log.detail)
                      .map(([k, v]) => `${k}=${String(v)}`)
                      .join("；") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ShowMore shown={visible} total={filteredLogs.length} unit="筆紀錄"
            onMore={() => setVisible((v) => v + 50)} />
        </div>
      )}
    </section>
  );
}

export function DataExportAdmin() {
  const [dataset, setDataset] = useState<string>("profiles");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const run = async (kind: "json" | "csv") => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (kind === "json") {
        const res = await downloadJsonExport();
        const total = Object.values(res.counts).reduce((a, b) => a + b, 0);
        setNotice(
          `JSON 匯出完成：${Object.keys(res.counts).length} 張表、共 ${total} 列` +
          (res.truncated.length ? `；以下表超過 5000 列已截斷：${res.truncated.join("、")}` : "") +
          "。匯出行為已寫入審計紀錄。",
        );
      } else {
        const res = await downloadCsvExport(dataset);
        setNotice(
          `CSV 匯出完成：${dataset} 共 ${res.rowCount} 列` +
          (res.truncated ? "（超過 5000 列已截斷）" : "") +
          "。匯出行為已寫入審計紀錄。",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "匯出失敗。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border p-4">
      <div>
        <h2 className="text-lg font-bold">資料匯出備份（僅管理員）</h2>
        <p className="text-sm text-muted-foreground">
          匯出隊務資料（成員、簽到、集會、公告、作業、進度、簽核、審計等）。
          不含密碼 hash、登入 session、驗證碼、推播金鑰、加入金鑰與管理員授權碼；
          白板僅匯出中繼資料（不含畫布內容）。每表上限 5000 列。
          匯出檔含成員 email 與學號，請妥善保管、不要公開分享。
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button"
          onClick={() => void run("json")} disabled={busy}
          className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {busy ? "匯出中…" : "匯出全部（JSON）"}
        </button>
        <select
          value={dataset} onChange={(e) => setDataset(e.target.value)}
          className="min-h-11 rounded-lg border px-3 py-2 text-base md:text-sm" aria-label="CSV 資料集"
        >
          {EXPORT_DATASETS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <button type="button"
          onClick={() => void run("csv")} disabled={busy}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {busy ? "匯出中…" : "匯出 CSV"}
        </button>
      </div>
    </section>
  );
}

// 校內伺服器狀態與舊檔案遷移（2026-12-17）：伺服器在線自動啟用判題/檔案/寄信，
// 離線自動降級；舊 Drive 檔案待遷移清單與一鍵遷移（伺服器上線後執行）。
import { apiGet, apiPost } from "@/lib/api";

interface ServerStatus {
  configured: boolean; online: boolean;
  capabilities: Record<string, boolean>;
  storage: { usedBytes?: number; quotaBytes?: number } | null;
  lastSeenAt: string | null;
}
interface MigrationInfo {
  pendingCount: number; serverOnline: boolean;
  pending: Array<{ driveFileId: string; name: string | null; sources: string[] }>;
}

export function SchoolServerAdmin() {
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [migration, setMigration] = useState<MigrationInfo | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    apiGet<ServerStatus>("/api/server/status").then(setStatus).catch(() => setStatus(null));
    apiGet<MigrationInfo>("/api/admin/drive-migration").then(setMigration).catch(() => setMigration(null));
  }, []);
  useEffect(() => { load(); }, [load]);
  const startMigration = async () => {
    setBusy(true); setMessage(null);
    try {
      const res = await apiPost<{ queued: number }>("/api/admin/drive-migration/start", {});
      setMessage({ text: `已排入遷移 ${res.queued} 個檔案，伺服器會在背景搬移，完成後連結自動更新。` });
      load();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "遷移啟動失敗。", error: true });
    } finally { setBusy(false); }
  };
  const gb = (n?: number) => (n == null ? "—" : `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`);
  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h2 className="text-lg font-bold">校內伺服器</h2>
      {!status ? (
        <p className="text-sm text-muted-foreground">讀取狀態中…</p>
      ) : !status.configured ? (
        <p className="text-sm">尚未設定：安裝校內伺服器後，把安裝精靈顯示的密鑰貼到 Cloudflare 後台（Worker secret：SCHOOL_SERVER_SECRET）即自動啟用。在此之前判題走免費備援、上傳停用、驗證碼關閉。</p>
      ) : (
        <ul className="space-y-1 text-sm">
          <li>狀態：{status.online ? "在線" : "離線（自動降級中）"}</li>
          <li>功能：判題 {status.capabilities.judge ? "✓" : "—"}、行為驗收 {status.capabilities.sim ? "✓" : "—"}、檔案 {status.capabilities.files ? "✓" : "—"}、寄信 {status.capabilities.mail ? "✓（驗證碼自動開啟）" : "—"}</li>
          <li>儲存：已用 {gb(status.storage?.usedBytes)} / 配額 {gb(status.storage?.quotaBytes)}</li>
          <li>最後心跳：<DateTime value={status.lastSeenAt} withTime />（台北時間）</li>
        </ul>
      )}
      <div className="space-y-2 border-t pt-3">
        <h3 className="font-semibold">舊檔案遷移</h3>
        {migration ? (
          <>
            <p className="text-sm">待遷移舊檔案：{migration.pendingCount} 個（遷移前連結仍可正常開啟）。</p>
            {migration.pending.slice(0, 20).map((f) => (
              <p key={f.driveFileId} className="text-xs text-muted-foreground">
                {f.name || "（未命名）"} — {f.sources.join("、")}
              </p>
            ))}
            <button type="button" disabled={busy || !migration.serverOnline || migration.pendingCount === 0}
              onClick={startMigration}
              className="min-h-11 rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50">
              {migration.serverOnline ? "開始遷移到校內伺服器" : "伺服器上線後才能遷移"}
            </button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">讀取遷移狀態中…</p>
        )}
        {message && <p role={message.error ? "alert" : "status"} className={`text-sm ${message.error ? "text-red-600 dark:text-red-400" : ""}`}>{message.text}</p>}
      </div>
    </section>
  );
}
