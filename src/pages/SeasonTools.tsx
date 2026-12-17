// 賽季工具組（2026-12-17）：偵查系統、統計排名、賽程與聯盟模擬、
// 對手資料庫、檢錄清單。手機優先（現場填表），繁中 UI。
// 資料為隊內記錄（偵查/試算非官方成績）；對手成績標示官方/模擬與來源。
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import {
  EmptyState, LoadError, LoadingState, PageHeader, SearchField, matchesQuery,
} from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { NewWindowHint } from "@/components/external-link";
import { scrollBehavior } from "@/lib/motion";
import { DateTime } from "@/components/date-time";
import { estimateAlliance, type TeamStatLike } from "@/lib/season-tools-calc";
import {
  completeInspection, createOpponent, createSchedule, createScout,
  deleteOpponent, deleteSchedule, deleteScout, fetchInspection,
  fetchOpponents, fetchSchedule, fetchScout, fetchScoutStats,
  newInspectionRound, updateInspectionItem, updateOpponent,
  updateSchedule, updateScout,
  type InspectionHistory, type InspectionRound, type OpponentTeam,
  type ScheduleEntry, type ScoutRecord,
} from "@/lib/season-tools-api";

const num = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const FmtTime = ({ iso }: { iso: string | null }) =>
  iso ? <DateTime value={iso} withTime /> : <>—</>;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

export default function SeasonTools() {
  const { profile, canModerate } = useProfile();
  const [tab, setTab] = useState("scout");
  const [eventFilter, setEventFilter] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [records, setRecords] = useState<ScoutRecord[]>([]);
  const [stats, setStats] = useState<TeamStatLike[]>([]);
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([]);
  const [opponents, setOpponents] = useState<OpponentTeam[]>([]);
  const [round, setRound] = useState<InspectionRound | null>(null);
  const [history, setHistory] = useState<InspectionHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    try {
      const [scout, st, sched, opp, insp] = await Promise.all([
        fetchScout(eventFilter), fetchScoutStats(eventFilter),
        fetchSchedule(eventFilter), fetchOpponents("", ""), fetchInspection(),
      ]);
      setRecords(scout.records);
      setEvents(scout.events);
      setStats(st.stats);
      setSchedule(sched.schedule);
      setOpponents(opp.opponents);
      setRound(insp.round);
      setHistory(insp.history);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "讀取賽季工具資料失敗，請重新整理再試");
    } finally {
      setLoading(false);
    }
  }, [eventFilter]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="賽季工具組"
        description="偵查、賽程、選聯盟試算、對手資料庫與檢錄清單。偵查與試算為隊內記錄推估，非官方成績；對手成績會標示官方/模擬與來源。"
      />
      <Field label="賽事篩選（偵查／統計／賽程共用，空白＝全部）">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="賽事篩選（偵查／統計／賽程共用，空白＝全部）"
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            placeholder="例：2026 台灣區域賽"
            className="min-h-11 max-w-xs"
            list="season-events"
          />
          <datalist id="season-events">
            {events.map((e) => <option key={e} value={e} />)}
          </datalist>
          {eventFilter && (
            <Button type="button" variant="outline" className="min-h-11"
              onClick={() => setEventFilter("")}>清除篩選</Button>
          )}
        </div>
      </Field>
      {loadError ? (
        <LoadError message={loadError} onRetry={() => void load()} />
      ) : loading ? (
        <LoadingState label="賽季工具資料載入中"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></LoadingState>
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex h-auto flex-wrap justify-start">
            <TabsTrigger value="scout" className="min-h-11">偵查填表</TabsTrigger>
            <TabsTrigger value="stats" className="min-h-11">統計排名</TabsTrigger>
            <TabsTrigger value="schedule" className="min-h-11">賽程與聯盟</TabsTrigger>
            <TabsTrigger value="opponents" className="min-h-11">對手資料庫</TabsTrigger>
            <TabsTrigger value="inspection" className="min-h-11">檢錄清單</TabsTrigger>
          </TabsList>
          <TabsContent value="scout">
            <ScoutTab records={records} defaultEvent={eventFilter}
              myId={profile?.id ?? ""} canModerate={canModerate} reload={load} />
          </TabsContent>
          <TabsContent value="stats">
            <StatsTab stats={stats} />
          </TabsContent>
          <TabsContent value="schedule">
            <ScheduleTab schedule={schedule} stats={stats} opponents={opponents}
              defaultEvent={eventFilter} canModerate={canModerate} reload={load} />
          </TabsContent>
          <TabsContent value="opponents">
            <OpponentsTab opponents={opponents} stats={stats}
              canModerate={canModerate} reload={load} />
          </TabsContent>
          <TabsContent value="inspection">
            <InspectionTab round={round} history={history}
              canModerate={canModerate} reload={load} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

// ---------------- 偵查填表 ----------------
function ScoutTab({ records, defaultEvent, myId, canModerate, reload }: {
  records: ScoutRecord[]; defaultEvent: string; myId: string;
  canModerate: boolean; reload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<ScoutRecord | null>(null);
  const [form, setForm] = useState({
    eventName: defaultEvent, matchLabel: "", teamNumber: "",
    allianceColor: "red" as "red" | "blue", autoScore: "0",
    teleopScore: "0", endgameScore: "0", defenseRating: "0",
    breakdown: false, breakdownNote: "", notes: "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: string | boolean) =>
    setForm((f) => ({ ...f, [k]: v }));

  const startEdit = (r: ScoutRecord) => {
    setEditing(r);
    setForm({
      eventName: r.eventName, matchLabel: r.matchLabel,
      teamNumber: String(r.teamNumber), allianceColor: r.allianceColor,
      autoScore: String(r.autoScore), teleopScore: String(r.teleopScore),
      endgameScore: String(r.endgameScore),
      defenseRating: String(r.defenseRating), breakdown: r.breakdown,
      breakdownNote: r.breakdownNote, notes: r.notes,
    });
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  const submit = async () => {
    if (!form.eventName.trim() || !form.matchLabel.trim() || !form.teamNumber) {
      toast.error("賽事、場次、隊號必填。");
      return;
    }
    setSaving(true);
    try {
      const input = {
        eventName: form.eventName.trim(), matchLabel: form.matchLabel.trim(),
        teamNumber: Math.trunc(num(form.teamNumber)),
        allianceColor: form.allianceColor, autoScore: num(form.autoScore),
        teleopScore: num(form.teleopScore), endgameScore: num(form.endgameScore),
        defenseRating: Math.min(5, Math.trunc(num(form.defenseRating))),
        breakdown: form.breakdown, breakdownNote: form.breakdownNote.trim(),
        notes: form.notes.trim(),
      };
      if (editing) await updateScout(editing.id, input);
      else await createScout(input);
      toast.success(editing ? "偵查紀錄已更新。" : "偵查紀錄已儲存（隊內記錄）。");
      setEditing(null);
      setForm((f) => ({ ...f, matchLabel: "", teamNumber: "", autoScore: "0",
        teleopScore: "0", endgameScore: "0", defenseRating: "0",
        breakdown: false, breakdownNote: "", notes: "" }));
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "儲存失敗，請檢查網路後再試一次");
    } finally { setSaving(false); }
  };

  const remove = async (r: ScoutRecord) => {
    if (!window.confirm(`確定刪除 ${r.matchLabel} 隊號 ${r.teamNumber} 的偵查紀錄？`)) return;
    try {
      await deleteScout(r.id);
      toast.success("已刪除。");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "刪除失敗，請稍後再試");
    }
  };

  return (
    <div className="space-y-4">
      <Card><CardContent className="space-y-3 pt-4">
        <h2 className="font-bold">{editing ? "編輯偵查紀錄" : "新增偵查紀錄"}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="賽事 *">
            <Input aria-label="賽事 *" className="min-h-11" value={form.eventName}
              onChange={(e) => set("eventName", e.target.value)} placeholder="2026 台灣區域賽" />
          </Field>
          <Field label="場次 *">
            <Input aria-label="場次 *" className="min-h-11" value={form.matchLabel}
              onChange={(e) => set("matchLabel", e.target.value)} placeholder="Q12 / SF1-2" />
          </Field>
          <Field label="隊號 *">
            <Input aria-label="隊號 *" className="min-h-11" inputMode="numeric" value={form.teamNumber}
              onChange={(e) => set("teamNumber", e.target.value)} placeholder="7526" />
          </Field>
          <Field label="聯盟色">
            <div className="flex gap-2">
              {(["red", "blue"] as const).map((c) => (
                <Button key={c} type="button" className="min-h-11 flex-1"
                  variant={form.allianceColor === c ? "default" : "outline"}
                  onClick={() => set("allianceColor", c)}>
                  {c === "red" ? "紅聯盟" : "藍聯盟"}
                </Button>
              ))}
            </div>
          </Field>
          <Field label="Auto 得分">
            <Input aria-label="Auto 得分" className="min-h-11" inputMode="decimal" value={form.autoScore}
              onChange={(e) => set("autoScore", e.target.value)} />
          </Field>
          <Field label="Teleop 得分">
            <Input aria-label="Teleop 得分" className="min-h-11" inputMode="decimal" value={form.teleopScore}
              onChange={(e) => set("teleopScore", e.target.value)} />
          </Field>
          <Field label="Endgame 得分">
            <Input aria-label="Endgame 得分" className="min-h-11" inputMode="decimal" value={form.endgameScore}
              onChange={(e) => set("endgameScore", e.target.value)} />
          </Field>
          <Field label="防守評分（0–5）">
            <Input aria-label="防守評分（0–5）" className="min-h-11" inputMode="numeric" min={0} max={5}
              value={form.defenseRating}
              onChange={(e) => set("defenseRating", e.target.value)} />
          </Field>
        </div>
        <label className="flex min-h-11 items-center gap-2">
          <Checkbox checked={form.breakdown}
            onCheckedChange={(v) => set("breakdown", v === true)} />
          <span className="text-sm font-medium">本場有故障／斷線／無法移動</span>
        </label>
        {form.breakdown && (
          <Field label="故障說明">
            <Input aria-label="故障說明" className="min-h-11" value={form.breakdownNote}
              onChange={(e) => set("breakdownNote", e.target.value)}
              placeholder="例：teleop 中段斷線約 30 秒" />
          </Field>
        )}
        <Field label="備註">
          <Textarea aria-label="備註" value={form.notes} rows={2}
            onChange={(e) => set("notes", e.target.value)}
            placeholder="例：射球穩、爬升快、被防守時易失誤" />
        </Field>
        <div className="flex gap-2">
          <Button type="button" className="min-h-11" disabled={saving}
            onClick={() => void submit()}>
            {saving ? "儲存中…" : editing ? "儲存修改" : "儲存偵查紀錄"}
          </Button>
          {editing && (
            <Button type="button" variant="outline" className="min-h-11"
              onClick={() => setEditing(null)}>取消編輯</Button>
          )}
        </div>
      </CardContent></Card>

      {records.length === 0 ? (
        <EmptyState title="尚無偵查紀錄"
          hint="用上方表單記錄第一場：賽事、場次、隊號與各階段得分。" />
      ) : (
        <div className="space-y-2">
          {records.map((r) => (
            <Card key={r.id}><CardContent className="space-y-1 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">隊號 {r.teamNumber}</span>
                <Badge variant={r.allianceColor === "red" ? "destructive" : "default"}>
                  {r.allianceColor === "red" ? "紅" : "藍"}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {r.eventName}・{r.matchLabel}
                </span>
                {r.breakdown && <Badge variant="outline">故障</Badge>}
              </div>
              <p className="text-sm">
                Auto {r.autoScore}／Teleop {r.teleopScore}／Endgame {r.endgameScore}
                ＝總分 {r.totalScore}・防守 {r.defenseRating}/5
              </p>
              {(r.breakdownNote || r.notes) && (
                <p className="text-sm text-muted-foreground">
                  {[r.breakdownNote, r.notes].filter(Boolean).join("；")}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                紀錄者 {r.createdByName || "—"}・<FmtTime iso={r.createdAt} />
              </p>
              {(canModerate || r.createdBy === myId) && (
                <div className="flex gap-2 pt-1">
                  <Button type="button" size="sm" variant="outline" className="min-h-11"
                    onClick={() => startEdit(r)}><Pencil className="mr-1 h-4 w-4" />編輯</Button>
                  <Button type="button" size="sm" variant="outline" className="min-h-11"
                    onClick={() => void remove(r)}><Trash2 className="mr-1 h-4 w-4" />刪除</Button>
                </div>
              )}
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------- 統計排名 ----------------
function StatsTab({ stats }: { stats: TeamStatLike[] }) {
  const [sortKey, setSortKey] = useState<keyof TeamStatLike>("avgTotal");
  const sorted = useMemo(
    () => [...stats].sort((a, b) => Number(b[sortKey]) - Number(a[sortKey])),
    [stats, sortKey],
  );
  if (stats.length === 0) {
    return <EmptyState title="尚無可統計的偵查紀錄"
      hint="先到「偵查填表」記錄比賽，這裡會依隊號彙總平均、最高分、故障率與場次。" />;
  }
  const cols: { key: keyof TeamStatLike; label: string }[] = [
    { key: "avgTotal", label: "場均總分" },
    { key: "maxTotal", label: "最高總分" },
    { key: "avgAuto", label: "Auto 均" },
    { key: "avgTeleop", label: "Teleop 均" },
    { key: "avgEndgame", label: "Endgame 均" },
    { key: "breakdownRate", label: "故障率%" },
    { key: "avgDefense", label: "防守均" },
    { key: "matches", label: "場次" },
  ];
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        依隊號彙總隊內偵查紀錄（非官方成績）。點欄位標題可改排序。
      </p>
      <div className="overflow-x-auto rounded-2xl border" tabIndex={0} role="region" aria-label="偵查統計排名表（可橫向捲動）">
        <table className="w-full min-w-[640px] text-sm" aria-label="偵查統計排名">
          <thead>
            <tr className="border-b bg-muted/50 text-left">
              <th scope="col" className="p-3">名次</th>
              <th scope="col" className="p-3">隊號</th>
              {cols.map((c) => (
                <th key={c.key} scope="col" className="p-3">
                  <button type="button" className="min-h-11 font-semibold underline-offset-2 hover:underline"
                    onClick={() => setSortKey(c.key)}>
                    {c.label}{sortKey === c.key ? " ↓" : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((s, i) => (
              <tr key={s.teamNumber} className="border-b last:border-0">
                <td className="p-3">{i + 1}</td>
                <td className="p-3 font-bold">{s.teamNumber}</td>
                {cols.map((c) => <td key={c.key} className="p-3">{s[c.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------- 賽程與聯盟模擬 ----------------
function ScheduleTab({ schedule, stats, opponents, defaultEvent, canModerate, reload }: {
  schedule: ScheduleEntry[]; stats: TeamStatLike[]; opponents: OpponentTeam[];
  defaultEvent: string; canModerate: boolean; reload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<ScheduleEntry | null>(null);
  const [form, setForm] = useState({
    eventName: defaultEvent, matchLabel: "", scheduledAt: "",
    red: ["", "", ""], blue: ["", "", ""], notes: "",
  });
  const [picks, setPicks] = useState<string[]>(["", "", ""]);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setTeam = (side: "red" | "blue", i: number, v: string) =>
    setForm((f) => ({ ...f, [side]: f[side].map((t, j) => (j === i ? v : t)) }));

  const submit = async () => {
    if (!form.eventName.trim() || !form.matchLabel.trim()) {
      toast.error("賽事與場次必填。");
      return;
    }
    const parse = (arr: string[]) =>
      arr.map((t) => (t.trim() === "" ? null : Math.trunc(num(t))));
    try {
      const input = {
        eventName: form.eventName.trim(), matchLabel: form.matchLabel.trim(),
        scheduledAt: form.scheduledAt, red: parse(form.red),
        blue: parse(form.blue), notes: form.notes.trim(),
      };
      if (editing) await updateSchedule(editing.id, input);
      else await createSchedule(input);
      toast.success(editing ? "賽程已更新。" : "賽程已建立。");
      setEditing(null);
      setForm((f) => ({ ...f, matchLabel: "", scheduledAt: "",
        red: ["", "", ""], blue: ["", "", ""], notes: "" }));
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "儲存失敗，請檢查網路後再試一次");
    }
  };

  const pickedStats = picks
    .map((p) => stats.find((s) => s.teamNumber === Number(p)))
    .filter((s): s is TeamStatLike => Boolean(s));
  const estimate = estimateAlliance(pickedStats);

  return (
    <div className="space-y-4">
      {canModerate && (
        <Card><CardContent className="space-y-3 pt-4">
          <h2 className="font-bold">{editing ? "編輯賽程" : "新增賽程（幹部）"}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="賽事 *">
              <Input aria-label="賽事 *" className="min-h-11" value={form.eventName}
                onChange={(e) => set("eventName", e.target.value)} />
            </Field>
            <Field label="場次 *">
              <Input aria-label="場次 *" className="min-h-11" value={form.matchLabel}
                onChange={(e) => set("matchLabel", e.target.value)} placeholder="Q12" />
            </Field>
            <Field label="場次時間">
              <Input aria-label="場次時間" className="min-h-11" type="datetime-local" value={form.scheduledAt}
                onChange={(e) => set("scheduledAt", e.target.value)} />
            </Field>
          </div>
          {(["red", "blue"] as const).map((side) => (
            <div key={side} className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <Field key={i} label={`${side === "red" ? "紅" : "藍"}聯盟隊號 ${i + 1}`}>
                  <Input aria-label={`${side === "red" ? "紅" : "藍"}聯盟隊號 ${i + 1}`} className="min-h-11" inputMode="numeric" value={form[side][i]}
                    onChange={(e) => setTeam(side, i, e.target.value)} />
                </Field>
              ))}
            </div>
          ))}
          <Field label="備註">
            <Input aria-label="備註" className="min-h-11" value={form.notes}
              onChange={(e) => set("notes", e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button type="button" className="min-h-11" onClick={() => void submit()}>
              {editing ? "儲存修改" : "建立賽程"}
            </Button>
            {editing && (
              <Button type="button" variant="outline" className="min-h-11"
                onClick={() => setEditing(null)}>取消編輯</Button>
            )}
          </div>
        </CardContent></Card>
      )}

      {schedule.length === 0 ? (
        <EmptyState title="尚無賽程"
          hint={canModerate ? "用上方表單建立第一場賽程。" : "幹部建立賽程後會顯示在這裡。"} />
      ) : (
        <div className="space-y-2">
          {schedule.map((s) => (
            <Card key={s.id}><CardContent className="space-y-1 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{s.matchLabel}</span>
                <span className="text-sm text-muted-foreground">
                  {s.eventName}{s.scheduledAt ? `・${s.scheduledAt.replace("T", " ")}` : ""}
                </span>
              </div>
              <p className="text-sm">
                <span className="font-medium text-red-600 dark:text-red-400">
                  紅：{s.red.map((t) => t ?? "—").join(" / ")}
                </span>
                {"　"}
                <span className="font-medium text-blue-600 dark:text-blue-400">
                  藍：{s.blue.map((t) => t ?? "—").join(" / ")}
                </span>
              </p>
              {s.notes && <p className="text-sm text-muted-foreground">{s.notes}</p>}
              {canModerate && (
                <div className="flex gap-2 pt-1">
                  <Button type="button" size="sm" variant="outline" className="min-h-11"
                    onClick={() => {
                      setEditing(s);
                      setForm({
                        eventName: s.eventName, matchLabel: s.matchLabel,
                        scheduledAt: s.scheduledAt,
                        red: s.red.map((t) => (t ? String(t) : "")),
                        blue: s.blue.map((t) => (t ? String(t) : "")),
                        notes: s.notes,
                      });
                      window.scrollTo({ top: 0, behavior: scrollBehavior() });
                    }}><Pencil className="mr-1 h-4 w-4" />編輯</Button>
                  <Button type="button" size="sm" variant="outline" className="min-h-11"
                    onClick={() => {
                      if (!window.confirm(`確定刪除賽程 ${s.matchLabel}？`)) return;
                      void deleteSchedule(s.id)
                        .then(async () => { toast.success("已刪除。"); await reload(); })
                        .catch((err) => toast.error(err instanceof Error ? err.message : "刪除失敗，請稍後再試"));
                    }}><Trash2 className="mr-1 h-4 w-4" />刪除</Button>
                </div>
              )}
            </CardContent></Card>
          ))}
        </div>
      )}

      <Card><CardContent className="space-y-3 pt-4">
        <h2 className="font-bold">選聯盟試算（純前端推估）</h2>
        <p className="text-sm text-muted-foreground">
          從偵查統計挑三隊，以場均試算聯盟總分與互補提示；同隊號的歷年對手資料會一併顯示對照。
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Field key={i} label={`聯盟隊伍 ${i + 1}`}>
              <select
                aria-label={`聯盟隊伍 ${i + 1}`}
                className="min-h-11 w-full rounded-md border bg-background px-3"
                value={picks[i]}
                onChange={(e) =>
                  setPicks((p) => p.map((v, j) => (j === i ? e.target.value : v)))}
              >
                <option value="">（未選）</option>
                {stats.map((s) => (
                  <option key={s.teamNumber} value={s.teamNumber}>
                    {s.teamNumber}（場均 {s.avgTotal}・{s.matches} 場）
                  </option>
                ))}
              </select>
            </Field>
          ))}
        </div>
        {pickedStats.length > 0 && (
          <div className="space-y-2 text-sm">
            <p>
              推估場均總分 <strong>{estimate.avgTotal}</strong>
              （Auto {estimate.avgAuto}／Teleop {estimate.avgTeleop}／
              Endgame {estimate.avgEndgame}）；各隊最高分合計 {estimate.maxTotal}；
              平均故障率 {estimate.avgBreakdownRate}%
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {estimate.hints.map((h) => <li key={h}>{h}</li>)}
            </ul>
            {pickedStats.map((s) => {
              const hist = opponents.filter((o) => o.teamNumber === s.teamNumber);
              if (hist.length === 0) return null;
              return (
                <div key={s.teamNumber} className="rounded-xl border p-3">
                  <p className="font-semibold">隊號 {s.teamNumber} 歷年資料（對手資料庫）</p>
                  <ul className="mt-1 space-y-1">
                    {hist.map((o) => (
                      <li key={o.id}>
                        {o.year} 年{o.robotName ? `・${o.robotName}` : ""}
                        {o.abilities ? `・能力：${o.abilities}` : ""}
                        {o.eventResults
                          ? `・成績（${o.resultType === "official" ? "官方" : "模擬"}）：${o.eventResults}`
                          : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </CardContent></Card>
    </div>
  );
}

// ---------------- 對手資料庫 ----------------
function OpponentsTab({ opponents, stats, canModerate, reload }: {
  opponents: OpponentTeam[]; stats: TeamStatLike[];
  canModerate: boolean; reload: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<OpponentTeam | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    teamNumber: "", year: String(new Date().getFullYear()), teamName: "",
    robotName: "", specs: "", abilities: "", eventResults: "",
    resultType: "official" as "official" | "simulated",
    sourceLabel: "", sourceUrl: "", notes: "",
  });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const visible = opponents.filter((o) =>
    matchesQuery(query, [String(o.teamNumber), String(o.year), o.teamName,
      o.robotName, o.specs, o.abilities, o.eventResults]));

  const submit = async () => {
    if (!form.teamNumber || !form.year) {
      toast.error("隊號與年份必填。");
      return;
    }
    if (form.sourceUrl.trim() && !form.sourceUrl.trim().startsWith("https://")) {
      toast.error("來源連結需為 https 開頭。");
      return;
    }
    try {
      const input = {
        teamNumber: Math.trunc(num(form.teamNumber)),
        year: Math.trunc(num(form.year)), teamName: form.teamName.trim(),
        robotName: form.robotName.trim(), specs: form.specs.trim(),
        abilities: form.abilities.trim(), eventResults: form.eventResults.trim(),
        resultType: form.resultType, sourceLabel: form.sourceLabel.trim(),
        sourceUrl: form.sourceUrl.trim(), notes: form.notes.trim(),
      };
      if (editing) await updateOpponent(editing.id, input);
      else await createOpponent(input);
      toast.success(editing ? "對手資料已更新。" : "對手資料已建檔。");
      setEditing(null); setShowForm(false);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "儲存失敗，請檢查網路後再試一次");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="opponent-search" value={query} onChange={setQuery}
          label="搜尋對手資料" placeholder="搜尋隊號／年份／機器人…" />
        {canModerate && (
          <Button type="button" className="min-h-11"
            onClick={() => { setEditing(null); setShowForm((v) => !v); }}>
            <Plus className="mr-1 h-4 w-4" />新增對手資料（幹部）
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        幹部手動建檔為主；公開資料（如 The Blue Alliance）僅標示來源連結，不自動爬取。
        成績一律標示官方／模擬。
      </p>
      {canModerate && showForm && (
        <Card><CardContent className="space-y-3 pt-4">
          <h2 className="font-bold">{editing ? "編輯對手資料" : "新增對手資料"}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="隊號 *">
              <Input aria-label="隊號 *" className="min-h-11" inputMode="numeric" value={form.teamNumber}
                onChange={(e) => set("teamNumber", e.target.value)} />
            </Field>
            <Field label="年份 *">
              <Input aria-label="年份 *" className="min-h-11" inputMode="numeric" value={form.year}
                onChange={(e) => set("year", e.target.value)} />
            </Field>
            <Field label="隊名">
              <Input aria-label="隊名" className="min-h-11" value={form.teamName}
                onChange={(e) => set("teamName", e.target.value)} />
            </Field>
            <Field label="機器人名稱">
              <Input aria-label="機器人名稱" className="min-h-11" value={form.robotName}
                onChange={(e) => set("robotName", e.target.value)} />
            </Field>
          </div>
          <Field label="機器人規格">
            <Textarea aria-label="機器人規格" rows={2} value={form.specs}
              onChange={(e) => set("specs", e.target.value)}
              placeholder="例：swerve、重量、尺寸、射球機構" />
          </Field>
          <Field label="能力">
            <Textarea aria-label="能力" rows={2} value={form.abilities}
              onChange={(e) => set("abilities", e.target.value)}
              placeholder="例：auto 穩定得分、可爬升、防守強" />
          </Field>
          <Field label="賽事成績">
            <Textarea aria-label="賽事成績" rows={2} value={form.eventResults}
              onChange={(e) => set("eventResults", e.target.value)}
              placeholder="例：區域賽八強、聯盟隊長" />
          </Field>
          <Field label="成績性質">
            <div className="flex gap-2">
              {(["official", "simulated"] as const).map((t) => (
                <Button key={t} type="button" className="min-h-11"
                  variant={form.resultType === t ? "default" : "outline"}
                  onClick={() => setForm((f) => ({ ...f, resultType: t }))}>
                  {t === "official" ? "官方成績" : "模擬／練習賽"}
                </Button>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="來源標示">
              <Input aria-label="來源標示" className="min-h-11" value={form.sourceLabel}
                onChange={(e) => set("sourceLabel", e.target.value)}
                placeholder="例：The Blue Alliance／現場偵查" />
            </Field>
            <Field label="來源連結（https）">
              <Input aria-label="來源連結（https）" className="min-h-11" value={form.sourceUrl}
                onChange={(e) => set("sourceUrl", e.target.value)}
                placeholder="https://www.thebluealliance.com/team/…" />
            </Field>
          </div>
          <Field label="備註">
            <Textarea aria-label="備註" rows={2} value={form.notes}
              onChange={(e) => set("notes", e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button type="button" className="min-h-11" onClick={() => void submit()}>
              {editing ? "儲存修改" : "建檔"}
            </Button>
            <Button type="button" variant="outline" className="min-h-11"
              onClick={() => { setShowForm(false); setEditing(null); }}>取消</Button>
          </div>
        </CardContent></Card>
      )}
      {visible.length === 0 ? (
        <EmptyState title="尚無對手資料"
          hint={canModerate ? "點「新增對手資料」手動建檔第一筆。" : "幹部建檔後，學員可在此查詢歷年各隊資料。"} />
      ) : (
        <div className="space-y-2">
          {visible.map((o) => {
            const stat = stats.find((s) => s.teamNumber === o.teamNumber);
            return (
              <Card key={o.id}><CardContent className="space-y-1 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">隊號 {o.teamNumber}・{o.year} 年</span>
                  {o.teamName && <span>{o.teamName}</span>}
                  {o.robotName && <Badge variant="outline">{o.robotName}</Badge>}
                  <Badge variant={o.resultType === "official" ? "default" : "secondary"}>
                    {o.resultType === "official" ? "官方成績" : "模擬成績"}
                  </Badge>
                </div>
                {o.specs && <p className="text-sm">規格：{o.specs}</p>}
                {o.abilities && <p className="text-sm">能力：{o.abilities}</p>}
                {o.eventResults && <p className="text-sm">成績：{o.eventResults}</p>}
                {stat && (
                  <p className="text-sm text-muted-foreground">
                    本賽季偵查對照：場均 {stat.avgTotal}・{stat.matches} 場・
                    故障率 {stat.breakdownRate}%（隊內記錄）
                  </p>
                )}
                {o.notes && <p className="text-sm text-muted-foreground">{o.notes}</p>}
                <p className="text-xs text-muted-foreground">
                  來源：{o.sourceLabel || "幹部手動建檔"}
                  {o.sourceUrl && (
                    <>・<a className="underline" href={o.sourceUrl}
                      target="_blank" rel="noopener noreferrer">來源連結<NewWindowHint /></a></>
                  )}
                  ・建檔 {o.createdByName || "—"}
                </p>
                {canModerate && (
                  <div className="flex gap-2 pt-1">
                    <Button type="button" size="sm" variant="outline" className="min-h-11"
                      onClick={() => {
                        setEditing(o); setShowForm(true);
                        setForm({
                          teamNumber: String(o.teamNumber), year: String(o.year),
                          teamName: o.teamName, robotName: o.robotName,
                          specs: o.specs, abilities: o.abilities,
                          eventResults: o.eventResults, resultType: o.resultType,
                          sourceLabel: o.sourceLabel, sourceUrl: o.sourceUrl,
                          notes: o.notes,
                        });
                        window.scrollTo({ top: 0, behavior: scrollBehavior() });
                      }}><Pencil className="mr-1 h-4 w-4" />編輯</Button>
                    <Button type="button" size="sm" variant="outline" className="min-h-11"
                      onClick={() => {
                        if (!window.confirm(`確定刪除隊號 ${o.teamNumber} ${o.year} 年資料？`)) return;
                        void deleteOpponent(o.id)
                          .then(async () => { toast.success("已刪除。"); await reload(); })
                          .catch((err) => toast.error(err instanceof Error ? err.message : "刪除失敗，請稍後再試"));
                      }}><Trash2 className="mr-1 h-4 w-4" />刪除</Button>
                  </div>
                )}
              </CardContent></Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------- 檢錄清單 ----------------
function InspectionTab({ round, history, canModerate, reload }: {
  round: InspectionRound | null; history: InspectionHistory[];
  canModerate: boolean; reload: () => Promise<void>;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!round) {
    return <EmptyState title="檢錄清單載入中" hint="若持續空白請重新整理。" />;
  }
  const done = round.items.filter((i) => i.checked).length;
  const completed = round.status === "completed";

  const toggle = async (id: string, checked: boolean) => {
    try {
      await updateInspectionItem(id, { checked });
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "更新失敗，請稍後再試");
    }
  };
  const saveNote = async (id: string) => {
    try {
      await updateInspectionItem(id, { note: notes[id] ?? "" });
      toast.success("備註已儲存。");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "儲存失敗，請檢查網路後再試一次");
    }
  };

  return (
    <div className="space-y-4">
      <Card><CardContent className="space-y-2 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-bold">{round.title}</h2>
          <Badge variant={completed ? "default" : "secondary"}>
            {completed ? "已簽核完成" : "進行中"}
          </Badge>
          <span className="text-sm text-muted-foreground">
            {done}/{round.items.length} 項完成
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          預設檢錄項目僅供隊內自檢，實際檢錄標準以當季官方手冊（Game Manual）與現場檢錄員判定為準。
        </p>
        {completed && (
          <p className="text-sm">
            簽核人 {round.completedByName || "—"}・<FmtTime iso={round.completedAt} />
          </p>
        )}
        {canModerate && (
          <div className="flex flex-wrap gap-2">
            {!completed && (
              <Button type="button" className="min-h-11" disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void completeInspection(round.id)
                    .then(async () => { toast.success("檢錄已簽核完成。"); await reload(); })
                    .catch((err) => toast.error(err instanceof Error ? err.message : "簽核失敗，請稍後再試"))
                    .finally(() => setBusy(false));
                }}>
                幹部簽核完成（需全部打勾）
              </Button>
            )}
            <Button type="button" variant="outline" className="min-h-11" disabled={busy}
              onClick={() => {
                if (!window.confirm("確定開新一輪檢錄？目前這一輪紀錄會保留在歷史中。")) return;
                setBusy(true);
                void newInspectionRound("檢錄清單")
                  .then(async () => { toast.success("已開新一輪檢錄。"); await reload(); })
                  .catch((err) => toast.error(err instanceof Error ? err.message : "重置失敗，請稍後再試"))
                  .finally(() => setBusy(false));
              }}>
              重置（開新一輪）
            </Button>
          </div>
        )}
      </CardContent></Card>

      <div className="space-y-2">
        {round.items.map((item) => (
          <Card key={item.id}><CardContent className="space-y-2 pt-4">
            <label className="flex min-h-11 items-start gap-3">
              <Checkbox className="mt-1" checked={item.checked} disabled={completed}
                onCheckedChange={(v) => void toggle(item.id, v === true)} />
              <span>
                <Badge variant="outline" className="mr-2">{item.category}</Badge>
                <span className={item.checked ? "line-through opacity-70" : ""}>
                  {item.label}
                </span>
              </span>
            </label>
            {item.checked && (
              <p className="text-xs text-muted-foreground">
                打勾：{item.checkedByName || "—"}・<FmtTime iso={item.checkedAt} />
              </p>
            )}
            <div className="flex gap-2">
              <Input aria-label="檢錄項目備註" className="min-h-11" placeholder="備註（例：實測 54.2 kg）"
                disabled={completed}
                value={notes[item.id] ?? item.note}
                onChange={(e) => setNotes((n) => ({ ...n, [item.id]: e.target.value }))} />
              {!completed && (
                <Button type="button" variant="outline" className="min-h-11 shrink-0"
                  onClick={() => void saveNote(item.id)}>存備註</Button>
              )}
            </div>
          </CardContent></Card>
        ))}
      </div>

      {history.length > 1 && (
        <Card><CardContent className="space-y-1 pt-4">
          <h3 className="font-bold">檢錄歷史</h3>
          {history.map((h) => (
            <p key={h.id} className="text-sm text-muted-foreground">
              {h.title}・{h.status === "completed" ? "已簽核" : "進行中"}・
              建立 <FmtTime iso={h.createdAt} />
              {h.completedAt
                ? `・簽核 ${h.completedByName || "—"} $<FmtTime iso={h.completedAt} />` : ""}
            </p>
          ))}
        </CardContent></Card>
      )}
    </div>
  );
}
