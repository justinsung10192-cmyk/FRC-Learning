// 繪圖/加工主線管理（2026-12-14）：待簽核清單（核准/退回＋評語）、
// 技能主線全班總覽。權限 moderator（admin/officer，後端 requireModerator 驗證）；
// 教學管理分頁（admin）與 /admin/tracks（幹部）共用這兩個區塊。
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useProfile } from "@/context/ProfileContext";
import { getTrackLessons, trackLessonTitle } from "@/lib/track-courses";
import { EmptyState, LoadError, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { NewWindowHint } from "@/components/external-link";
import { DateTime } from "@/components/date-time";
import { Skeleton } from "@/components/ui/skeleton";
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { RefreshCcw } from "lucide-react";
import { LESSONS } from "@/data/robot-course";
import {
  SIGNOFF_STATUS_LABEL,
  TRACK_META,
  fetchAdminSignoffs,
  fetchTracksOverview,
  reviewSignoff,
  type SignoffStatus,
  type SignoffSubmission,
  type TrackOverviewMember,
} from "@/lib/tracks-api";
import { ServerFileLink } from "@/components/server-file-link";

const STATUS_FILTERS: Array<{ id: SignoffStatus | "all"; label: string }> = [
  { id: "pending", label: "待簽核" },
  { id: "approved", label: "已核准" },
  { id: "rejected", label: "已退回" },
  { id: "all", label: "全部" },
];

export function SignoffReviewAdmin() {
  const { profile } = useProfile();
  const [status, setStatus] = useState<SignoffStatus | "all">("pending");
  const [submissions, setSubmissions] = useState<SignoffSubmission[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(20);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchConfirm, setBatchConfirm] = useState(false);
  // 狀態快速切換或審核後重載可能交錯完成：只接受目前狀態且序號最新的回應。
  const statusRef = useRef<SignoffStatus | "all">(status);
  const loadSeqRef = useRef(0);

  const load = useCallback(async (nextStatus: SignoffStatus | "all") => {
    if (nextStatus !== statusRef.current) return;
    const seq = ++loadSeqRef.current;
    const isLatest = () => seq === loadSeqRef.current && nextStatus === statusRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await fetchAdminSignoffs(nextStatus);
      if (!isLatest()) return;
      setSubmissions(data.submissions);
      setPendingCount(data.pendingCount);
      setSelected(new Set());
      setBatchConfirm(false);
    } catch (err) {
      if (isLatest()) setError(err instanceof Error ? err.message : "讀取待簽核清單失敗。");
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(status);
  }, [load, status]);

  const review = async (submission: SignoffSubmission, decision: "approved" | "rejected") => {
    // 個別與批次互斥：任一審核進行中不重入（後端另有 409 冪等防重）。
    if (busyId || batchBusy) return;
    const comment = (comments[submission.id] ?? "").trim();
    if (decision === "rejected" && !comment) {
      setError("退回時請先填評語，學員才知道要改什麼。");
      return;
    }
    setBusyId(submission.id);
    setError("");
    setNotice("");
    try {
      await reviewSignoff(submission.id, decision, comment);
      setNotice(
        decision === "approved"
          ? `已核准 ${submission.profileName ?? "學員"} 的${trackLessonTitle(submission.track, submission.lessonId)}，進度已寫入通過。`
          : `已退回 ${submission.profileName ?? "學員"} 的提交，評語已送出。`,
      );
      await load(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "審核失敗，請重新整理後再試。");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = submissions.filter((s) =>
    matchesQuery(query, [s.profileName, trackLessonTitle(s.track, s.lessonId), TRACK_META[s.track].label]));
  const selectable = filtered.filter((s) => s.status === "pending" && s.profileId !== profile?.id);

  // 批次核准：逐件呼叫既有審核 API（權限與不可審自己仍由後端把關），
  // 部分失敗時保留失敗件並回報，不假裝全部成功。退回需逐件評語，不批次。
  const batchApprove = async () => {
    if (batchBusy || busyId || selected.size === 0) return;
    setBatchBusy(true);
    setError("");
    setNotice("");
    let ok = 0;
    const failed: string[] = [];
    for (const s of selectable.filter((x) => selected.has(x.id))) {
      try {
        await reviewSignoff(s.id, "approved", (comments[s.id] ?? "").trim());
        ok += 1;
      } catch {
        failed.push(s.profileName ?? "學員");
      }
    }
    setBatchBusy(false);
    setBatchConfirm(false);
    if (failed.length) {
      setError(`批次核准完成 ${ok} 件，失敗 ${failed.length} 件（${failed.join("、")}），失敗件仍留在待簽核清單，請逐件確認。`);
    } else {
      setNotice(`已批次核准 ${ok} 件，進度已寫入通過。`);
    }
    await load(status);
  };

  return (
    <section className="space-y-4 rounded-2xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">
          幹部簽核審核
          {pendingCount > 0 && (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
              待簽核 {pendingCount} 件
            </span>
          )}
        </h2>
        <button
          type="button"
          onClick={() => void load(status)}
          className="inline-flex min-h-11 items-center rounded-xl border px-4 py-2 text-sm font-medium"
        >
          <RefreshCcw className="mr-2 h-4 w-4" aria-hidden />
          重新整理
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        核准同時把該課寫入學員通過進度；退回必須附評語。審核結果會推播通知學員（失敗不擋審核）。
      </p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="簽核狀態篩選" onKeyDown={radioGroupKeyDown}>
        {STATUS_FILTERS.map((filter, fIdx) => (
          <button
            key={filter.id}
            type="button"
            role="radio"
            aria-checked={status === filter.id}
            tabIndex={radioTabIndex(fIdx, STATUS_FILTERS.findIndex((x) => x.id === status) >= 0 ? STATUS_FILTERS.findIndex((x) => x.id === status) : null)}
            onClick={() => { statusRef.current = filter.id; setStatus(filter.id); }}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm ${
              status === filter.id ? "bg-blue-600 font-medium text-white" : "border"
            }`}
          >
            {filter.label}
            {filter.id === "pending" && pendingCount > 0 ? `（${pendingCount}）` : ""}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="signoff-search" label="搜尋簽核" placeholder="搜尋學員、主線或課程"
          value={query} onChange={(v) => { setQuery(v); setVisible(20); }} />
        {selectable.length > 0 && (
          <>
            <button type="button"
              onClick={() => setSelected(new Set(selectable.map((s) => s.id)))}
              className="min-h-11 rounded-xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              全選待簽核（{selectable.length}）
            </button>
            {selected.size > 0 && !batchConfirm && (
              <button type="button" onClick={() => setBatchConfirm(true)}
                className="min-h-11 rounded-xl bg-green-600 px-4 py-2 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                批次核准已選 {selected.size} 件
              </button>
            )}
            {selected.size > 0 && batchConfirm && (
              <>
                <span className="text-sm font-medium">確定核准這 {selected.size} 件？進度會直接寫入通過。</span>
                <button type="button" disabled={batchBusy || busyId !== null} aria-busy={batchBusy} onClick={() => void batchApprove()}
                  className="min-h-11 rounded-xl bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                  {batchBusy ? "核准中…" : "確定核准"}
                </button>
                <button type="button" disabled={batchBusy || busyId !== null} onClick={() => setBatchConfirm(false)}
                  className="min-h-11 rounded-xl border px-4 py-2 text-sm">取消</button>
              </>
            )}
          </>
        )}
      </div>
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/50 p-4">
          <p className="min-w-0 text-sm text-destructive">{error}</p>
          <button type="button" onClick={() => void load(status)}
            className="min-h-11 shrink-0 rounded-xl border px-4 py-2 text-sm font-medium">重新載入</button>
        </div>
      )}
      {notice && <p role="status" className="text-sm font-medium text-green-700">{notice}</p>}
      {loading && (
        <div role="status" aria-busy="true" className="space-y-3" aria-label="簽核清單載入中">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      )}
      {!loading && filtered.length === 0 && (
        <EmptyState
          title={query ? "沒有符合搜尋的提交" : status === "pending" ? "目前沒有待簽核提交" : "這個狀態下沒有提交紀錄"}
          hint={query ? "清除搜尋看全部提交。" : status === "pending" ? "都審完了。學員新提交簽核時會出現在這裡，待簽核數也會顯示在上方。" : "切換上方狀態篩選看其他提交。"}
          action={query ? (
            <button type="button" onClick={() => setQuery("")}
              className="mt-2 min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">清除搜尋</button>
          ) : undefined}
        />
      )}
      <div className="space-y-3">
        {filtered.slice(0, visible).map((submission) => (
          <article key={submission.id} className="space-y-2 rounded-xl border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {submission.status === "pending" && submission.profileId !== profile?.id && (
                <input type="checkbox" className="h-5 w-5 shrink-0"
                  aria-label={`選取批次核准：${submission.profileName ?? "學員"} ${trackLessonTitle(submission.track, submission.lessonId)}`}
                  checked={selected.has(submission.id)}
                  onChange={(e) => setSelected((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(submission.id); else next.delete(submission.id);
                    return next;
                  })} />
              )}
              <span className="font-bold">{submission.profileName ?? "（未知學員）"}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                {TRACK_META[submission.track].label}
              </span>
              <span>{trackLessonTitle(submission.track, submission.lessonId)}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  submission.status === "approved"
                    ? "bg-green-100 text-green-800"
                    : submission.status === "rejected"
                      ? "bg-red-100 text-red-800"
                      : "bg-amber-100 text-amber-800"
                }`}
              >
                {SIGNOFF_STATUS_LABEL[submission.status]}
              </span>
              <span className="text-xs text-muted-foreground">
                提交於 <DateTime value={submission.createdAt} withTime />
              </span>
              <Link
                to={`/learn/${submission.track}/${submission.lessonId}`}
                className="text-xs text-blue-600 underline"
              >
                查看課程任務
              </Link>
            </div>
            {submission.content && (
              <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-2 dark:bg-slate-900">
                {submission.content}
              </p>
            )}
            {submission.fileUrl && (
              <p>
                附件：
                <ServerFileLink fileRef={submission.fileUrl} fileName={submission.fileName} className="text-blue-600 underline">
                  {submission.fileName || (submission.fileUrl.startsWith("srv:") ? "開啟附件" : submission.fileUrl)}<NewWindowHint />
                </ServerFileLink>
              </p>
            )}
            {submission.status !== "pending" && (
              <p className="text-xs text-muted-foreground">
                審核於 <DateTime value={submission.reviewedAt} withTime />
                {submission.comment ? `，評語：${submission.comment}` : ""}
              </p>
            )}
            {submission.status === "pending" && submission.profileId === profile?.id && (
              <p className="text-sm text-muted-foreground">這是你的提交，請由其他幹部或管理員審核。</p>
            )}
            {submission.status === "pending" && submission.profileId !== profile?.id && (
              <div className="space-y-2">
                <label className="block text-sm font-medium">
                  評語（核准可留空，退回必填）
                  <textarea
                    value={comments[submission.id] ?? ""}
                    onChange={(e) =>
                      setComments((prev) => ({ ...prev, [submission.id]: e.target.value }))
                    }
                    rows={2}
                    maxLength={1000}
                    placeholder="例如：孔距量測正確，成品邊緣再去毛邊就更好。"
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId !== null || batchBusy} aria-busy={busyId === submission.id}
                    onClick={() => void review(submission, "approved")}
                    className="min-h-11 rounded-xl bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {busyId === submission.id ? "處理中…" : "核准通過"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId !== null || batchBusy} aria-busy={busyId === submission.id}
                    onClick={() => void review(submission, "rejected")}
                    className="min-h-11 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    退回修改
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
        <ShowMore shown={visible} total={filtered.length} unit="件提交"
          onMore={() => setVisible((v) => v + 20)} />
      </div>
    </section>
  );
}

export function TracksOverviewAdmin() {
  const [members, setMembers] = useState<TrackOverviewMember[]>([]);
  const [pendingSignoffs, setPendingSignoffs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"total" | "name" | "pending">("total");

  const fusionTotal = getTrackLessons("fusion").length;
  const machiningTotal = getTrackLessons("machining").length;
  const electricalTotal = getTrackLessons("electrical").length;
  const competitionTotal = getTrackLessons("competition").length;
  const outreachTotal = getTrackLessons("outreach").length;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchTracksOverview();
      setMembers(data.members);
      setPendingSignoffs(data.pendingSignoffs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "讀取技能主線總覽失敗。");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleMembers = useMemo(() => members
    .filter((m) => matchesQuery(query, [m.name]))
    .slice()
    .sort((a, b) => sort === "name"
      ? a.name.localeCompare(b.name, "zh-Hant")
      : sort === "pending"
        ? (b.pendingSignoffs ?? 0) - (a.pendingSignoffs ?? 0)
        : ((b.programmingPassed ?? 0) + b.fusionPassed + b.machiningPassed + b.electricalPassed + b.competitionPassed + b.outreachPassed)
          - ((a.programmingPassed ?? 0) + a.fusionPassed + a.machiningPassed + a.electricalPassed + a.competitionPassed + a.outreachPassed)),
  [members, query, sort]);

  const totals = useMemo(
    () => ({
      programming: members.reduce((sum, m) => sum + (m.programmingPassed ?? 0), 0),
      fusion: members.reduce((sum, m) => sum + m.fusionPassed, 0),
      machining: members.reduce((sum, m) => sum + m.machiningPassed, 0),
      electrical: members.reduce((sum, m) => sum + m.electricalPassed, 0),
      competition: members.reduce((sum, m) => sum + m.competitionPassed, 0),
      outreach: members.reduce((sum, m) => sum + m.outreachPassed, 0),
    }),
    [members],
  );

  const progressCell = (passed: number, total: number) => (
    <span>
      {passed} / {total}
      <span className="mt-1 block h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
        <span
          className="block h-full rounded-full bg-green-600"
          style={{ width: `${total ? Math.min(100, (passed / total) * 100) : 0}%` }}
        />
      </span>
    </span>
  );

  return (
    <section className="space-y-4 rounded-2xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">技能主線全班總覽</h2>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-11 items-center rounded-xl border px-4 py-2 text-sm font-medium"
        >
          <RefreshCcw className="mr-2 h-4 w-4" aria-hidden />
          重新整理
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        程式 {LESSONS.length} 課／繪圖 {fusionTotal} 課／加工 {machiningTotal} 課／配電氣動 {electricalTotal} 課／比賽實務 {competitionTotal} 課／公關行政 {outreachTotal} 課；
        全班累計通過：程式 {totals.programming}、繪圖 {totals.fusion}、加工 {totals.machining}、配電氣動 {totals.electrical}、比賽實務 {totals.competition}、公關行政 {totals.outreach} 課次；
        待簽核共 {pendingSignoffs} 件。
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="tracks-search" label="搜尋學員" placeholder="搜尋學員姓名"
          value={query} onChange={setQuery} />
        <label htmlFor="tracks-sort" className="sr-only">總覽排序</label>
        <select id="tracks-sort" value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          className="min-h-11 rounded-xl border bg-background px-3 py-2 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <option value="total">技能主線完成最多</option>
          <option value="pending">待簽核最多</option>
          <option value="name">姓名</option>
        </select>
      </div>
      {error && <LoadError message={error} onRetry={() => void load()} />}
      {loading && <Skeleton className="h-64 w-full rounded-2xl" aria-label="技能主線總覽載入中" />}
      {!loading && !error && (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="技能主線全班總覽表（可左右捲動）">
          <table className="w-full min-w-[1040px] border-collapse text-sm">
            <caption className="sr-only">技能主線全班總覽</caption>
            <thead>
              <tr>
                <th scope="col" className="border px-2 py-2 text-left">姓名</th>
                <th scope="col" className="border px-2 py-2 text-left">角色</th>
                <th scope="col" className="border px-2 py-2 text-left">程式主線</th>
                <th scope="col" className="border px-2 py-2 text-left">繪圖主線</th>
                <th scope="col" className="border px-2 py-2 text-left">加工主線</th>
                <th scope="col" className="border px-2 py-2 text-left">配電氣動</th>
                <th scope="col" className="border px-2 py-2 text-left">比賽實務</th>
                <th scope="col" className="border px-2 py-2 text-left">公關行政</th>
                <th scope="col" className="border px-2 py-2 text-left">待簽核</th>
              </tr>
            </thead>
            <tbody>
              {visibleMembers.length === 0 && (
                <tr>
                  <td colSpan={9} className="border px-2 py-3">
                    {query ? "沒有符合搜尋的學員，清除搜尋可看全部。" : "尚無學員資料。"}
                  </td>
                </tr>
              )}
              {visibleMembers.map((member, i) => (
                <tr key={`${member.profileId ?? member.name}-${i}`}>
                  <td className="border px-2 py-1 font-medium">{member.name}</td>
                  <td className="border px-2 py-1">
                    {member.role === "admin" ? "管理者" : member.role === "officer" ? "幹部" : "學員"}
                  </td>
                  <td className="border px-2 py-1">
                    {member.programmingPassed == null
                      ? "—"
                      : progressCell(member.programmingPassed, member.programmingTotal ?? LESSONS.length)}
                  </td>
                  <td className="border px-2 py-1">
                    {progressCell(member.fusionPassed, member.fusionTotal ?? fusionTotal)}
                  </td>
                  <td className="border px-2 py-1">
                    {progressCell(member.machiningPassed, member.machiningTotal ?? machiningTotal)}
                  </td>
                  <td className="border px-2 py-1">
                    {progressCell(member.electricalPassed, member.electricalTotal ?? electricalTotal)}
                  </td>
                  <td className="border px-2 py-1">
                    {progressCell(member.competitionPassed, member.competitionTotal ?? competitionTotal)}
                  </td>
                  <td className="border px-2 py-1">
                    {progressCell(member.outreachPassed, member.outreachTotal ?? outreachTotal)}
                  </td>
                  <td className="border px-2 py-1">
                    {member.pendingSignoffs == null ? "—" : member.pendingSignoffs}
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

/** /admin/tracks：幹部（officer）也能進的簽核/總覽頁（教學管理限 admin）。 */
export default function TracksAdminPage() {
  const { canModerate } = useProfile();
  if (!canModerate) {
    return (
      <div className="space-y-4">
        <PageHeader title="主線簽核與總覽" />
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm dark:bg-red-950">
          只有管理者與幹部可以審核簽核、查看全班總覽。
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader title="主線簽核與總覽"
        description="幹部簽核審核與六條技能主線全班進度。" />
      <SignoffReviewAdmin />
      <TracksOverviewAdmin />
    </div>
  );
}
