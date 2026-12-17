// 傳承與招募管理（幹部/管理員，2026-12-17）：招募報名審核、校友牆、
// 歷屆機器人檔案、贊助商資料與官網曝光統計。
// 個資邊界：報名資料僅幹部可見；校友本人同意才公開；贊助等級僅為
// 感謝呈現分類（不對應金額/回饋）。照片/logo 用 https 連結
// （校內伺服器未上線，尚無上傳）。
import { useCallback, useEffect, useState } from "react";
import { Download, GraduationCap, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import {
  createLegacyItem, deleteLegacyItem, deleteRecruitApplication,
  fetchLegacyAdmin, fetchRecruitApplications, updateLegacyItem,
  updateRecruitApplication,
  RECRUIT_GROUPS, RECRUIT_STATUSES, SPONSOR_TIERS,
  type Alumni, type LegacyAdminData,
  type RecruitApplication, type RecruitStatus, type RobotArchive,
  type SponsorRecord,
} from "@/lib/legacy-api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/page-header";
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";

const inputCls = "min-h-11 w-full rounded-xl border bg-background px-3 py-2 text-base sm:text-sm";
const labelCls = "block text-sm font-bold";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

const TABS = [
  { key: "applications", label: "招募報名" },
  { key: "alumni", label: "校友牆" },
  { key: "robots", label: "歷屆機器人" },
  { key: "sponsors", label: "贊助商" },
  { key: "stats", label: "曝光統計" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default function LegacyAdmin() {
  const { canModerate } = useProfile();
  const [tab, setTab] = useState<TabKey>("applications");
  const [data, setData] = useState<LegacyAdminData | null>(null);
  const [applications, setApplications] = useState<RecruitApplication[]>([]);
  const [statusFilter, setStatusFilter] = useState<RecruitStatus | "all">("all");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, apps] = await Promise.all([
        fetchLegacyAdmin(),
        fetchRecruitApplications(statusFilter === "all" ? undefined : statusFilter),
      ]);
      setData(d);
      setApplications(apps);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "載入失敗（限幹部/管理員）");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { if (canModerate) void load(); }, [canModerate, load]);

  if (!canModerate) {
    return (
      <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
        <LoadError message="這個頁面限幹部/管理員使用。" onRetry={() => window.location.reload()} />
      </div>
    );
  }
  if (loading) return <p role="status" aria-busy="true" className="p-6 text-muted-foreground">載入中…</p>;
  if (error || !data) {
    return (
      <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
        <LoadError message={error ?? "載入失敗"} onRetry={() => { setLoading(true); void load(); }} />
      </div>
    );
  }

  const run = async (fn: () => Promise<void>, okMsg: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast.success(okMsg);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失敗，請稍後再試");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <GraduationCap className="h-6 w-6" aria-hidden />傳承與招募
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          招募報名審核、校友牆（本人同意才公開）、歷屆機器人（成績標官方/模擬）、
          贊助商資料（等級僅為感謝呈現，不對應金額）與官網曝光統計。
          照片/logo 請貼 https 連結（校內伺服器未上線，尚無上傳功能）。
          {data.pendingApplications > 0 && `目前有 ${data.pendingApplications} 筆待審報名。`}
        </p>
      </div>

      <div role="radiogroup" aria-label="傳承與招募分頁" onKeyDown={radioGroupKeyDown} className="flex flex-wrap gap-2">
        {TABS.map((t, i) => (
          <button key={t.key} type="button" role="radio" aria-checked={tab === t.key}
            tabIndex={radioTabIndex(i, TABS.findIndex((x) => x.key === tab))}
            onClick={() => setTab(t.key)}
            className={`min-h-11 rounded-full px-4 py-2 text-sm font-bold transition-colors ${tab === t.key
              ? "bg-blue-700 text-white" : "border bg-card text-muted-foreground hover:text-foreground"}`}>
            {t.label}
            {t.key === "applications" && data.pendingApplications > 0
              ? `（待審 ${data.pendingApplications}）` : ""}
          </button>
        ))}
      </div>

      {tab === "applications" && (
        <ApplicationsTab
          applications={applications} statusFilter={statusFilter}
          onFilter={setStatusFilter} busy={busy} run={run}
        />
      )}
      {tab === "alumni" && (
        <AlumniTab items={data.alumni} busy={busy} run={run} />
      )}
      {tab === "robots" && (
        <RobotsTab items={data.robots} busy={busy} run={run} />
      )}
      {tab === "sponsors" && (
        <SponsorsTab items={data.sponsors} busy={busy} run={run} />
      )}
      {tab === "stats" && <StatsTab data={data} />}
    </div>
  );
}

type RunFn = (fn: () => Promise<void>, okMsg: string) => Promise<void>;

function ApplicationsTab({ applications, statusFilter, onFilter, busy, run }: {
  applications: RecruitApplication[];
  statusFilter: RecruitStatus | "all";
  onFilter: (s: RecruitStatus | "all") => void;
  busy: boolean; run: RunFn;
}) {
  const [drafts, setDrafts] = useState<Record<string, { status: RecruitStatus; note: string }>>({});
  const draftOf = (a: RecruitApplication) =>
    drafts[a.id] ?? { status: a.status, note: a.officerNote };
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle as="h2">招募報名</CardTitle>
        <CardDescription>
          報名資料僅幹部/管理員可見、不公開。系統不會自動建帳號或寄信，請依聯絡方式主動聯繫對方。
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="依狀態篩選" onKeyDown={radioGroupKeyDown}>
          {(["all", ...RECRUIT_STATUSES.map((s) => s.key)] as const).map((s, i, arr) => (
            <button key={s} type="button" onClick={() => onFilter(s)} role="radio"
              aria-checked={statusFilter === s}
              tabIndex={radioTabIndex(i, arr.indexOf(statusFilter))}
              className={`min-h-11 rounded-full px-4 py-2 text-sm font-bold ${statusFilter === s
                ? "bg-blue-700 text-white" : "border bg-card text-muted-foreground"}`}>
              {s === "all" ? "全部" : RECRUIT_STATUSES.find((x) => x.key === s)?.zh}
            </button>
          ))}
        </div>
        {applications.length === 0 && (
          <EmptyState title="目前沒有報名資料" hint="官網「加入我們」區的報名表送出後會出現在這裡，並通知幹部。" />
        )}
        {applications.map((a) => {
          const d = draftOf(a);
          const group = RECRUIT_GROUPS.find((g) => g.key === a.groupInterest)?.zh ?? a.groupInterest;
          return (
            <article key={a.id} className="rounded-2xl border p-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="font-black">{a.name}</h3>
                <span className="text-sm text-muted-foreground">
                  {a.school}{a.grade ? `・${a.grade}` : ""}・想加入{group}
                </span>
                <span className="rounded-full bg-blue-700/10 px-2.5 py-0.5 text-xs font-bold text-blue-800 dark:text-sky-200">
                  {RECRUIT_STATUSES.find((s) => s.key === a.status)?.zh}
                </span>
                <time className="text-xs text-muted-foreground" dateTime={a.createdAt}>
                  {new Date(a.createdAt).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}
                </time>
              </div>
              <p className="mt-2 break-all text-sm">
                <span className="font-bold">聯絡方式：</span>{a.contact}
              </p>
              {a.intro && (
                <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">
                  {a.intro}
                </p>
              )}
              {a.reviewedByName && (
                <p className="mt-1 text-xs text-muted-foreground">
                  最後處理：{a.reviewedByName}
                  {a.reviewedAt ? `（${new Date(a.reviewedAt).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}）` : ""}
                </p>
              )}
              <div className="mt-3 grid gap-3 sm:grid-cols-[10rem_1fr_auto_auto] sm:items-end">
                <Field label={`狀態（${a.name}）`}>
                  <select className={inputCls} value={d.status} aria-label={`報名狀態：${a.name}`}
                    onChange={(e) => setDrafts((m) => ({
                      ...m, [a.id]: { ...d, status: e.target.value as RecruitStatus },
                    }))}>
                    {RECRUIT_STATUSES.map((s) => (
                      <option key={s.key} value={s.key}>{s.zh}</option>
                    ))}
                  </select>
                </Field>
                <Field label="幹部備註（不公開）">
                  <Input value={d.note} maxLength={2000} aria-label={`幹部備註：${a.name}`}
                    onChange={(e) => setDrafts((m) => ({
                      ...m, [a.id]: { ...d, note: e.target.value },
                    }))} />
                </Field>
                <Button disabled={busy} aria-label={`儲存報名處理：${a.name}`}
                  onClick={() => void run(async () => {
                    await updateRecruitApplication(a.id, d.status, d.note);
                  }, "已儲存")}>
                  儲存
                </Button>
                <Button variant="ghost" disabled={busy} aria-label={`刪除報名：${a.name}`}
                  onClick={() => {
                    if (!window.confirm(`刪除「${a.name}」的報名資料？此操作無法復原。`)) return;
                    void run(async () => { await deleteRecruitApplication(a.id); }, "已刪除");
                  }}>
                  <Trash2 className="mr-1 h-4 w-4" aria-hidden />刪除
                </Button>
              </div>
            </article>
          );
        })}
      </CardContent>
    </Card>
  );
}

function AlumniTab({ items, busy, run }: { items: Alumni[]; busy: boolean; run: RunFn }) {
  const blank: Alumni = {
    id: "", name: "", nameEn: "", cohortYear: null, groupLabel: "", groupLabelEn: "",
    destination: "", destinationEn: "", photoUrl: "", sortOrder: 0, consentPublic: false,
  };
  const [editing, setEditing] = useState<Alumni | null>(null);
  const save = (a: Alumni) => run(async () => {
    const body = { ...a, cohortYear: a.cohortYear || null };
    if (a.id) await updateLegacyItem("alumni", a.id, body);
    else await createLegacyItem("alumni", body);
    setEditing(null);
  }, "校友資料已儲存");
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle as="h2">校友牆</CardTitle>
        <CardDescription>
          預設不公開；勾選「本人同意公開」後才出現在官網校友牆。照片請貼 https 連結並確認本人同意。
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {items.length === 0 && <EmptyState title="尚未建立校友資料" hint="按下方新增，取得本人同意後再開啟公開。" />}
        {items.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-4">
            {a.photoUrl && <img src={a.photoUrl} alt="" loading="lazy" decoding="async" width={48} height={48} className="h-12 w-12 rounded-xl object-cover" />}
            <div className="min-w-0 flex-1">
              <p className="font-bold">{a.name}{a.cohortYear ? `（${a.cohortYear} 屆）` : ""}</p>
              <p className="text-sm text-muted-foreground">
                {a.groupLabel}{a.destination ? `・${a.destination}` : ""}・{a.consentPublic ? "已同意公開" : "未公開"}
              </p>
            </div>
            <Button variant="outline" size="sm" aria-label={`編輯校友：${a.name}`}
              onClick={() => setEditing(a)}>編輯</Button>
            <Button variant="ghost" size="sm" disabled={busy} aria-label={`刪除校友：${a.name}`}
              onClick={() => {
                if (!window.confirm(`刪除校友「${a.name}」？`)) return;
                void run(async () => { await deleteLegacyItem("alumni", a.id); }, "已刪除");
              }}>
              <Trash2 className="mr-1 h-4 w-4" aria-hidden />刪除
            </Button>
          </div>
        ))}
        {!editing && (
          <Button variant="outline" className="w-fit" onClick={() => setEditing(blank)}>
            <Plus className="mr-1 h-4 w-4" aria-hidden />新增校友
          </Button>
        )}
        {editing && (
          <form className="grid gap-3 rounded-2xl border bg-muted/30 p-4 sm:grid-cols-2"
            onSubmit={(e) => { e.preventDefault(); void save(editing); }}>
            <Field label="姓名 *">
              <Input required maxLength={60} value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </Field>
            <Field label="英文姓名">
              <Input maxLength={80} value={editing.nameEn}
                onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} />
            </Field>
            <Field label="屆次（入學年份）">
              <Input type="number" inputMode="numeric" min={1990} max={2100} value={editing.cohortYear ?? ""}
                onChange={(e) => setEditing({
                  ...editing, cohortYear: e.target.value ? Number(e.target.value) : null,
                })} />
            </Field>
            <Field label="組別">
              <Input maxLength={60} placeholder="程式配電 / 加工繪圖 / 公關行政"
                value={editing.groupLabel}
                onChange={(e) => setEditing({ ...editing, groupLabel: e.target.value })} />
            </Field>
            <Field label="組別（英文）">
              <Input maxLength={80} value={editing.groupLabelEn}
                onChange={(e) => setEditing({ ...editing, groupLabelEn: e.target.value })} />
            </Field>
            <Field label="照片連結（https）">
              <Input type="url" maxLength={2048} placeholder="https://…"
                value={editing.photoUrl}
                onChange={(e) => setEditing({ ...editing, photoUrl: e.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="去向／現況">
                <textarea rows={2} maxLength={300} className={inputCls}
                  value={editing.destination}
                  onChange={(e) => setEditing({ ...editing, destination: e.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="去向／現況（英文）">
                <textarea rows={2} maxLength={300} className={inputCls}
                  value={editing.destinationEn}
                  onChange={(e) => setEditing({ ...editing, destinationEn: e.target.value })} />
              </Field>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-bold sm:col-span-2">
              <input type="checkbox" className="h-5 w-5" checked={!!editing.consentPublic}
                onChange={(e) => setEditing({ ...editing, consentPublic: e.target.checked })} />
              本人同意公開（未勾選不會出現在官網）
            </label>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={busy} aria-busy={busy}>{busy ? "儲存中…" : "儲存"}</Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>取消</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function RobotsTab({ items, busy, run }: { items: RobotArchive[]; busy: boolean; run: RunFn }) {
  const blank: RobotArchive = {
    id: "", year: new Date().getFullYear(), name: "", nameEn: "", specs: "", specsEn: "",
    abilities: "", abilitiesEn: "", photoUrl: "", results: "", resultsEn: "",
    resultType: "simulated", sortOrder: 0, isPublic: false,
  };
  const [editing, setEditing] = useState<RobotArchive | null>(null);
  const save = (r: RobotArchive) => run(async () => {
    if (r.id) await updateLegacyItem("robots", r.id, r);
    else await createLegacyItem("robots", r);
    setEditing(null);
  }, "機器人檔案已儲存");
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle as="h2">歷屆機器人檔案</CardTitle>
        <CardDescription>
          預設不公開，確認名稱、規格與成績後再開啟公開。成績務必標示官方或模擬/練習賽，
          不得把模擬成績寫成 FIRST 官方獎項。照片請貼 https 連結。
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {items.length === 0 && <EmptyState title="尚未建立機器人檔案" hint="按下方新增歷屆機器人，確認資料後開啟公開。" />}
        {items.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-4">
            {r.photoUrl && <img src={r.photoUrl} alt="" loading="lazy" decoding="async" width={64} height={48} className="h-12 w-16 rounded-xl object-cover" />}
            <div className="min-w-0 flex-1">
              <p className="font-bold">{r.year}・{r.name}</p>
              <p className="text-sm text-muted-foreground">
                {r.results ? `${r.results}（${r.resultType === "official" ? "官方成績" : "模擬/練習賽"}）・` : ""}
                {r.isPublic ? "已公開" : "未公開"}
              </p>
            </div>
            <Button variant="outline" size="sm" aria-label={`編輯機器人：${r.year} ${r.name}`}
              onClick={() => setEditing(r)}>編輯</Button>
            <Button variant="ghost" size="sm" disabled={busy} aria-label={`刪除機器人：${r.year} ${r.name}`}
              onClick={() => {
                if (!window.confirm(`刪除 ${r.year} 機器人「${r.name}」？`)) return;
                void run(async () => { await deleteLegacyItem("robots", r.id); }, "已刪除");
              }}>
              <Trash2 className="mr-1 h-4 w-4" aria-hidden />刪除
            </Button>
          </div>
        ))}
        {!editing && (
          <Button variant="outline" className="w-fit" onClick={() => setEditing(blank)}>
            <Plus className="mr-1 h-4 w-4" aria-hidden />新增機器人
          </Button>
        )}
        {editing && (
          <form className="grid gap-3 rounded-2xl border bg-muted/30 p-4 sm:grid-cols-2"
            onSubmit={(e) => { e.preventDefault(); void save(editing); }}>
            <Field label="年份 *">
              <Input required type="number" inputMode="numeric" min={1992} max={2100} value={editing.year}
                onChange={(e) => setEditing({ ...editing, year: Number(e.target.value) })} />
            </Field>
            <Field label="機器人名稱 *">
              <Input required maxLength={80} value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </Field>
            <Field label="英文名稱">
              <Input maxLength={100} value={editing.nameEn}
                onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} />
            </Field>
            <Field label="照片連結（https）">
              <Input type="url" maxLength={2048} placeholder="https://…"
                value={editing.photoUrl}
                onChange={(e) => setEditing({ ...editing, photoUrl: e.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="規格">
                <textarea rows={2} maxLength={2000} className={inputCls} value={editing.specs}
                  onChange={(e) => setEditing({ ...editing, specs: e.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="規格（英文）">
                <textarea rows={2} maxLength={2000} className={inputCls} value={editing.specsEn}
                  onChange={(e) => setEditing({ ...editing, specsEn: e.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="能力">
                <textarea rows={2} maxLength={2000} className={inputCls} value={editing.abilities}
                  onChange={(e) => setEditing({ ...editing, abilities: e.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="能力（英文）">
                <textarea rows={2} maxLength={2000} className={inputCls} value={editing.abilitiesEn}
                  onChange={(e) => setEditing({ ...editing, abilitiesEn: e.target.value })} />
              </Field>
            </div>
            <Field label="賽事成績">
              <Input maxLength={1000} value={editing.results}
                onChange={(e) => setEditing({ ...editing, results: e.target.value })} />
            </Field>
            <Field label="賽事成績（英文）">
              <Input maxLength={1000} value={editing.resultsEn}
                onChange={(e) => setEditing({ ...editing, resultsEn: e.target.value })} />
            </Field>
            <Field label="成績類型 *">
              <select className={inputCls} value={editing.resultType}
                onChange={(e) => setEditing({
                  ...editing, resultType: e.target.value as RobotArchive["resultType"],
                })}>
                <option value="official">官方成績（FIRST 官方賽事）</option>
                <option value="simulated">模擬／練習賽成績</option>
              </select>
            </Field>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-end font-bold">
              <input type="checkbox" className="h-5 w-5" checked={!!editing.isPublic}
                onChange={(e) => setEditing({ ...editing, isPublic: e.target.checked })} />
              公開顯示
            </label>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={busy} aria-busy={busy}>{busy ? "儲存中…" : "儲存"}</Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>取消</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function SponsorsTab({ items, busy, run }: { items: SponsorRecord[]; busy: boolean; run: RunFn }) {
  const blank: SponsorRecord = {
    id: "", name: "", nameEn: "", logoUrl: "", tier: "supporter", year: null,
    yearsLabel: "", sortOrder: 0, isPublic: false, internalNote: "",
  };
  const [editing, setEditing] = useState<SponsorRecord | null>(null);
  const save = (s: SponsorRecord) => run(async () => {
    const body = { ...s, year: s.year || null };
    if (s.id) await updateLegacyItem("sponsors", s.id, body);
    else await createLegacyItem("sponsors", body);
    setEditing(null);
  }, "贊助商資料已儲存");
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle as="h2">贊助商資料</CardTitle>
        <CardDescription>
          預設不公開，確認對方同意列名後再開啟公開，顯示於官網贊助區感謝分類。
          等級僅為感謝呈現分組，不對應金額、不承諾回饋。logo 請貼 https 連結並確認使用授權。
          （官網內容管理的贊助牆仍可照常維護，兩處互補。）
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {items.length === 0 && <EmptyState title="尚未建立贊助商資料" hint="按下方新增，確認同意列名後開啟公開。" />}
        {items.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-4">
            {s.logoUrl && <img src={s.logoUrl} alt="" loading="lazy" decoding="async" width={112} height={40} className="h-10 w-28 rounded object-contain" />}
            <div className="min-w-0 flex-1">
              <p className="font-bold">{s.name}</p>
              <p className="text-sm text-muted-foreground">
                {SPONSOR_TIERS.find((t) => t.key === s.tier)?.zh}
                {s.yearsLabel || s.year ? `・${s.yearsLabel || s.year}` : ""}
                ・{s.isPublic ? "已公開" : "未公開"}
              </p>
            </div>
            <Button variant="outline" size="sm" aria-label={`編輯贊助商：${s.name}`}
              onClick={() => setEditing(s)}>編輯</Button>
            <Button variant="ghost" size="sm" disabled={busy} aria-label={`刪除贊助商：${s.name}`}
              onClick={() => {
                if (!window.confirm(`刪除贊助商「${s.name}」？`)) return;
                void run(async () => { await deleteLegacyItem("sponsors", s.id); }, "已刪除");
              }}>
              <Trash2 className="mr-1 h-4 w-4" aria-hidden />刪除
            </Button>
          </div>
        ))}
        {!editing && (
          <Button variant="outline" className="w-fit" onClick={() => setEditing(blank)}>
            <Plus className="mr-1 h-4 w-4" aria-hidden />新增贊助商
          </Button>
        )}
        {editing && (
          <form className="grid gap-3 rounded-2xl border bg-muted/30 p-4 sm:grid-cols-2"
            onSubmit={(e) => { e.preventDefault(); void save(editing); }}>
            <Field label="名稱 *">
              <Input required maxLength={120} value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </Field>
            <Field label="英文名稱">
              <Input maxLength={160} value={editing.nameEn}
                onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} />
            </Field>
            <Field label="logo 連結（https）">
              <Input type="url" maxLength={2048} placeholder="https://…"
                value={editing.logoUrl}
                onChange={(e) => setEditing({ ...editing, logoUrl: e.target.value })} />
            </Field>
            <Field label="感謝分類">
              <select className={inputCls} value={editing.tier}
                onChange={(e) => setEditing({
                  ...editing, tier: e.target.value as SponsorRecord["tier"],
                })}>
                {SPONSOR_TIERS.map((t) => (
                  <option key={t.key} value={t.key}>{t.zh}</option>
                ))}
              </select>
            </Field>
            <Field label="年份">
              <Input type="number" inputMode="numeric" min={1990} max={2100} value={editing.year ?? ""}
                onChange={(e) => setEditing({
                  ...editing, year: e.target.value ? Number(e.target.value) : null,
                })} />
            </Field>
            <Field label="年份標示（如 2024–2026）">
              <Input maxLength={60} value={editing.yearsLabel}
                onChange={(e) => setEditing({ ...editing, yearsLabel: e.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="內部備註（不公開）">
                <textarea rows={2} maxLength={1000} className={inputCls}
                  value={editing.internalNote ?? ""}
                  onChange={(e) => setEditing({ ...editing, internalNote: e.target.value })} />
              </Field>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-bold sm:col-span-2">
              <input type="checkbox" className="h-5 w-5" checked={!!editing.isPublic}
                onChange={(e) => setEditing({ ...editing, isPublic: e.target.checked })} />
              公開顯示（已確認對方同意列名）
            </label>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={busy} aria-busy={busy}>{busy ? "儲存中…" : "儲存"}</Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>取消</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function StatsTab({ data }: { data: LegacyAdminData }) {
  const days = [...new Set(data.stats.map((s) => s.day))].sort();
  const byDay = new Map<string, Record<string, number>>();
  for (const s of data.stats) {
    const row = byDay.get(s.day) ?? {};
    row[s.metric] = s.count;
    byDay.set(s.day, row);
  }
  const exportCsv = () => {
    const lines = ["日期,官網瀏覽,贊助區塊曝光"];
    for (const day of days) {
      const row = byDay.get(day) ?? {};
      lines.push(`${day},${row.page_view ?? 0},${row.sponsor_view ?? 0}`);
    }
    lines.push(`累計,${data.statTotals.page_view ?? 0},${data.statTotals.sponsor_view ?? 0}`);
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `frc7526-exposure-stats-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle as="h2">官網曝光統計（給贊助商）</CardTitle>
        <CardDescription>
          統計方式：訪客開啟官網計 1 次瀏覽、捲到贊助區塊計 1 次曝光，
          同一工作階段各計一次；不蒐集 IP、裝置或任何個資。
          數字可能含重複開啟與機器人流量，僅供參考，請勿誇大解讀。
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border p-5 text-center">
            <p className="text-sm font-bold text-muted-foreground">官網瀏覽（累計）</p>
            <p className="mt-1 text-4xl font-black tabular-nums">{data.statTotals.page_view ?? 0}</p>
          </div>
          <div className="rounded-2xl border p-5 text-center">
            <p className="text-sm font-bold text-muted-foreground">贊助區塊曝光（累計）</p>
            <p className="mt-1 text-4xl font-black tabular-nums">{data.statTotals.sponsor_view ?? 0}</p>
          </div>
        </div>
        <Button variant="outline" className="w-fit" onClick={exportCsv}>
          <Download className="mr-1 h-4 w-4" aria-hidden />匯出近 30 天 CSV（給贊助商）
        </Button>
        {days.length === 0 ? (
          <EmptyState title="尚無統計資料" hint="官網開始被瀏覽後，這裡會出現每日瀏覽與贊助區塊曝光次數。" />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="近 30 天每日統計表（可左右捲動）">
            <table className="w-full text-left text-sm">
              <caption className="pb-2 text-left font-bold">近 30 天每日統計（Asia/Taipei）</caption>
              <thead>
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-4">日期</th>
                  <th scope="col" className="py-2 pr-4">官網瀏覽</th>
                  <th scope="col" className="py-2">贊助區塊曝光</th>
                </tr>
              </thead>
              <tbody>
                {[...days].reverse().map((day) => (
                  <tr key={day} className="border-b last:border-0">
                    <td className="py-2 pr-4 tabular-nums">{day}</td>
                    <td className="py-2 pr-4 tabular-nums">{byDay.get(day)?.page_view ?? 0}</td>
                    <td className="py-2 tabular-nums">{byDay.get(day)?.sponsor_view ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
