// 繪圖/加工主線管理（2026-12-14）：待簽核清單（核准/退回＋評語）、
// 三主線全班總覽。權限 moderator（admin/officer，後端 requireModerator 驗證）；
// 教學管理分頁（admin）與 /admin/tracks（幹部）共用這兩個區塊。
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useProfile } from "@/context/ProfileContext";
import { getTrackLessons, trackLessonTitle } from "@/lib/track-courses";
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

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("zh-TW", { timeZone: "Asia/Taipei" });
}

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

  const load = useCallback(async (nextStatus: SignoffStatus | "all") => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAdminSignoffs(nextStatus);
      setSubmissions(data.submissions);
      setPendingCount(data.pendingCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "讀取待簽核清單失敗。");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(status);
  }, [load, status]);

  const review = async (submission: SignoffSubmission, decision: "approved" | "rejected") => {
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
          className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium"
        >
          重新整理
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        核准同時把該課寫入學員通過進度；退回必須附評語。審核結果會推播通知學員（失敗不擋審核）。
      </p>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="簽核狀態篩選">
        {STATUS_FILTERS.map((filter) => (
          <button
            key={filter.id}
            type="button"
            role="tab"
            aria-selected={status === filter.id}
            onClick={() => setStatus(filter.id)}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm ${
              status === filter.id ? "bg-blue-600 font-medium text-white" : "border"
            }`}
          >
            {filter.label}
            {filter.id === "pending" && pendingCount > 0 ? `（${pendingCount}）` : ""}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {notice && <p className="text-sm font-medium text-green-700">{notice}</p>}
      {loading && <p className="text-sm text-muted-foreground">載入中…</p>}
      {!loading && submissions.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {status === "pending" ? "目前沒有待簽核提交。" : "這個狀態下沒有提交紀錄。"}
        </p>
      )}
      <div className="space-y-3">
        {submissions.map((submission) => (
          <article key={submission.id} className="space-y-2 rounded-xl border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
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
                提交於 {formatTime(submission.createdAt)}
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
                <a
                  href={submission.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 underline"
                >
                  {submission.fileName || submission.fileUrl}
                </a>
              </p>
            )}
            {submission.status !== "pending" && (
              <p className="text-xs text-muted-foreground">
                審核於 {formatTime(submission.reviewedAt)}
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
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === submission.id}
                    onClick={() => void review(submission, "approved")}
                    className="min-h-11 rounded-xl bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {busyId === submission.id ? "處理中…" : "核准通過"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === submission.id}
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
      </div>
    </section>
  );
}

export function TracksOverviewAdmin() {
  const [members, setMembers] = useState<TrackOverviewMember[]>([]);
  const [pendingSignoffs, setPendingSignoffs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fusionTotal = getTrackLessons("fusion").length;
  const machiningTotal = getTrackLessons("machining").length;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchTracksOverview();
      setMembers(data.members);
      setPendingSignoffs(data.pendingSignoffs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "讀取三主線總覽失敗。");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(
    () => ({
      programming: members.reduce((sum, m) => sum + (m.programmingPassed ?? 0), 0),
      fusion: members.reduce((sum, m) => sum + m.fusionPassed, 0),
      machining: members.reduce((sum, m) => sum + m.machiningPassed, 0),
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
        <h2 className="text-lg font-bold">三主線全班總覽</h2>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium"
        >
          重新整理
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        程式 {LESSONS.length} 課／繪圖 {fusionTotal} 課／加工 {machiningTotal} 課；
        全班累計通過：程式 {totals.programming}、繪圖 {totals.fusion}、加工 {totals.machining} 課次；
        待簽核共 {pendingSignoffs} 件。
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading && <p className="text-sm text-muted-foreground">載入中…</p>}
      {!loading && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="border px-2 py-1 text-left">姓名</th>
                <th className="border px-2 py-1 text-left">角色</th>
                <th className="border px-2 py-1 text-left">程式主線</th>
                <th className="border px-2 py-1 text-left">繪圖主線</th>
                <th className="border px-2 py-1 text-left">加工主線</th>
                <th className="border px-2 py-1 text-left">待簽核</th>
              </tr>
            </thead>
            <tbody>
              {members.length === 0 && (
                <tr>
                  <td colSpan={6} className="border px-2 py-1">尚無學員資料。</td>
                </tr>
              )}
              {members.map((member, i) => (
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
      <div className="mx-auto max-w-6xl space-y-4 p-4">
        <h1 className="text-2xl font-bold">主線簽核與總覽</h1>
        <p className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm dark:bg-red-950">
          只有管理者與幹部可以審核簽核、查看全班總覽。
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold">📐🛠️ 繪圖/加工主線簽核與總覽</h1>
        <p className="text-sm text-muted-foreground">
          幹部簽核審核與三主線（程式/繪圖/加工）全班進度。
        </p>
      </div>
      <SignoffReviewAdmin />
      <TracksOverviewAdmin />
    </div>
  );
}
