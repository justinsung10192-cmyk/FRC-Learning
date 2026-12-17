// 學習強化（2026-12-17）：錯題本間隔複習、程式碼審查、成就與證書彙總。
// - 錯題本：測驗答錯自動收集，僅本人可見；到期才可複習，答對才給詳解、
//   答錯只給提示（沿用題庫規則），答對拉長間隔、精通移出，答錯重置。
// - 程式碼審查：幹部/管理員對學員 robot_code 程式留言批改，學員看自己
//   收到的審查並回覆；權限以後端為準，前端只隱藏無權入口。
// - 成就：徽章進度、六主線完成進度與證書（PNG/PDF/分享連結）彙總。
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useProfile } from "@/context/ProfileContext";
import { LoadError, LoadingState, PageHeader, matchesQuery } from "@/components/page-header";
import { CertificateCard, TrackCertificateCard } from "@/components/certificate-card";
import { fetchLeaderboard, type LeaderboardData } from "@/lib/features-api";
import { LESSONS } from "@/data/robot-course";
import { getTrackLessons } from "@/lib/track-courses";
import type { TrackId } from "@/lib/tracks-api";
import {
  deleteCodeReview,
  deleteWrongItem,
  editCodeReview,
  fetchCertificateStatuses,
  fetchCodeReviewTargets,
  fetchCodeReviewThread,
  fetchMyCodeReviewLessons,
  fetchWrongBook,
  postCodeReview,
  reviewWrongItem,
  type CertificateStatus,
  type CodeReview,
  type CodeReviewTarget,
  type CodeReviewThread,
  type ReviewResult,
  type WrongBookData,
  type WrongItem,
} from "@/lib/learning-plus-api";
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";

type Tab = "wrong" | "review" | "achievements";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "wrong", label: "📕 錯題本複習" },
  { id: "review", label: "💬 程式碼審查" },
  { id: "achievements", label: "🏆 成就與證書" },
];

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-TW", {
    timeZone: "Asia/Taipei", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
}

function lessonLink(item: WrongItem): string {
  return item.track === "programming"
    ? `/learn/${item.lessonId}`
    : `/learn/${item.track}/${item.lessonId}`;
}

/** 選項顯示洗牌（避免記位置）：以題目 id＋到期時間為種子，同一輪穩定。 */
function shuffledOptionIndexes(item: WrongItem): number[] {
  const order = item.options.map((_, i) => i);
  let seed = 0;
  const key = `${item.id}:${item.nextReviewAt}:${item.wrongCount}`;
  for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) >>> 0;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const LEVEL_LABELS = ["首複習（10 分鐘）", "間隔 1 天", "間隔 3 天", "間隔 7 天"];

export default function LearningHub() {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("tab");
  const tab: Tab = tabParam === "review" || tabParam === "achievements"
    ? tabParam : "wrong";
  const initialLesson = params.get("lesson") || "";
  return (
    <div className="space-y-6">
      <PageHeader
        title="📚 學習強化"
        description="錯題本間隔複習、程式碼審查與成就證書彙總。錯題與審查僅本人（與幹部）可見，證書分享預設不公開。"
      />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="學習強化分頁"
        onKeyDown={radioGroupKeyDown}>
        {TABS.map((t, i) => (
          <button key={t.id} type="button" role="radio" aria-checked={tab === t.id}
            tabIndex={radioTabIndex(i, TABS.findIndex((x) => x.id === tab))}
            onClick={() => setParams(t.id === "wrong" ? {} : { tab: t.id })}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${tab === t.id ? "bg-blue-600 font-medium text-white" : "border"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "wrong" && <WrongBookSection />}
      {tab === "review" && <CodeReviewSection initialLesson={initialLesson} />}
      {tab === "achievements" && <AchievementsSection />}
    </div>
  );
}

function WrongBookSection() {
  const [data, setData] = useState<WrongBookData | null>(null);
  const [status, setStatus] = useState<"active" | "mastered">("active");
  const [error, setError] = useState("");
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [results, setResults] = useState<Record<string, ReviewResult>>({});
  const [busyId, setBusyId] = useState("");

  const reload = useCallback(() => {
    setError("");
    fetchWrongBook(status)
      .then(setData)
      .catch((err: Error) => setError(err.message || "讀取錯題本失敗。"));
  }, [status]);
  useEffect(reload, [reload]);

  const submit = async (item: WrongItem) => {
    const chosen = choices[item.id];
    if (chosen == null || busyId) return;
    setBusyId(item.id);
    try {
      const result = await reviewWrongItem(item.id, chosen);
      setResults((prev) => ({ ...prev, [item.id]: result }));
      setData((prev) => prev ? {
        ...prev,
        items: prev.items.map((x) => (x.id === item.id ? result.item : x)),
      } : prev);
    } catch (err) {
      setError(err instanceof Error ? err.message : "複習送出失敗，請稍後再試。");
    } finally {
      setBusyId("");
    }
  };

  const remove = async (item: WrongItem) => {
    if (!window.confirm("確定把這題從錯題本移除？之後測驗再答錯會重新加入。")) return;
    try {
      await deleteWrongItem(item.id);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "移除失敗，請稍後再試。");
    }
  };

  return (
    <section className="space-y-4" aria-label="錯題本">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-2" role="radiogroup" aria-label="錯題狀態"
          onKeyDown={radioGroupKeyDown}>
          {([["active", "待複習"], ["mastered", "已精通"]] as const).map(([id, label], i) => (
            <button key={id} type="button" role="radio" aria-checked={status === id}
              tabIndex={radioTabIndex(i, status === "active" ? 0 : 1)}
              onClick={() => setStatus(id)}
              className={`min-h-11 rounded-xl px-4 py-2 text-sm ${status === id ? "bg-blue-600 font-medium text-white" : "border"}`}>
              {label}
              {data ? `（${id === "active" ? data.summary.active : data.summary.mastered}）` : ""}
            </button>
          ))}
        </div>
        {data && data.summary.due > 0 && status === "active" && (
          <span role="status" className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-900">
            現在到期可複習 {data.summary.due} 題
          </span>
        )}
      </div>
      {data?.intervalsLabel && (
        <p className="text-sm text-muted-foreground">{data.intervalsLabel}
          複習答對才顯示正解與詳解，答錯只給提示。錯題本僅本人可見。</p>
      )}
      {error && <LoadError message={error} onRetry={reload} />}
      {!data && !error && <LoadingState label="錯題本載入中…"><div aria-hidden className="h-24 rounded-2xl bg-slate-100 dark:bg-slate-800" /></LoadingState>}
      {data && data.items.length === 0 && (
        <p className="rounded-2xl border p-4 text-sm text-muted-foreground">
          {status === "active"
            ? "目前沒有待複習的錯題。之後測驗答錯的題目會自動收集到這裡，依間隔排複習。"
            : "還沒有精通的題目。複習依間隔答對到最後一輪，題目就會移到這裡。"}
        </p>
      )}
      {data?.items.map((item) => {
        const result = results[item.id];
        const order = shuffledOptionIndexes(item);
        return (
          <article key={item.id} className="space-y-3 rounded-2xl border p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {item.trackLabel}
              </span>
              <Link to={lessonLink(item)} className="text-blue-600 underline">
                {item.lessonTitle || item.lessonId}
              </Link>
              <span>錯 {item.wrongCount} 次</span>
              <span>最近答錯 {fmtTime(item.lastWrongAt)}</span>
              {!item.masteredAt && (
                <span>{LEVEL_LABELS[item.reviewLevel] || ""} · {item.due
                  ? "已到期可複習"
                  : `下次複習 ${fmtTime(item.nextReviewAt)}`}</span>
              )}
              {item.masteredAt && <span>精通於 {fmtTime(item.masteredAt)}</span>}
            </div>
            <p className="text-sm font-medium">{item.question}</p>
            {!item.masteredAt && (
              <>
                <div className="space-y-1" role="radiogroup"
                  aria-label={`錯題選項：${item.question}`}
                  onKeyDown={radioGroupKeyDown}>
                  {order.map((oi, pos) => (
                    <label key={oi}
                      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${choices[item.id] === oi ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : ""}`}>
                      <input type="radio" name={`wrong-${item.id}`}
                        checked={choices[item.id] === oi}
                        tabIndex={radioTabIndex(pos,
                          choices[item.id] == null ? null : order.indexOf(choices[item.id]))}
                        disabled={!item.due || Boolean(result)}
                        onChange={() => setChoices((prev) => ({ ...prev, [item.id]: oi }))}
                        className="h-5 w-5 shrink-0" />
                      {item.options[oi]}
                    </label>
                  ))}
                </div>
                {!result && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button"
                      disabled={!item.due || choices[item.id] == null || busyId === item.id}
                      onClick={() => void submit(item)}
                      className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">
                      送出複習答案
                    </button>
                    {!item.due && (
                      <span role="status" className="text-sm text-muted-foreground">
                        還沒到複習時間（{fmtTime(item.nextReviewAt)}），先想提示：{item.hint || "回想本課觀念。"}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
            {result && (
              <div role="status" className={`rounded-xl border p-3 text-sm ${result.correct
                ? "border-green-300 bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100"
                : "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100"}`}>
                {result.correct ? (
                  <>
                    <p className="font-medium">
                      答對了！{result.mastered
                        ? "這題已精通，移出待複習。"
                        : `下次複習 ${fmtTime(result.item.nextReviewAt)}。`}
                    </p>
                    <p className="mt-1">正解：{result.correctOption}</p>
                    {result.explanation && <p className="mt-1">詳解：{result.explanation}</p>}
                  </>
                ) : (
                  <p>答錯了，先不公布答案。提示：{result.hint}
                    間隔已重置，下次複習 {fmtTime(result.item.nextReviewAt)}。</p>
                )}
              </div>
            )}
            <button type="button" onClick={() => void remove(item)}
              className="min-h-11 rounded-xl border px-3 py-1.5 text-sm text-muted-foreground">
              從錯題本移除
            </button>
          </article>
        );
      })}
    </section>
  );
}

// ---- 程式碼審查 ----
function programmingLessonTitle(lessonId: string): string {
  const lesson = LESSONS.find((l) => l.id === lessonId);
  return lesson ? lesson.title : lessonId;
}

function ReviewItem({
  review, isAdmin, onChanged,
}: {
  review: CodeReview;
  isAdmin: boolean;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(review.body);
  const [error, setError] = useState("");
  const roleLabel = review.authorRole === "admin" ? "管理員"
    : review.authorRole === "officer" ? "幹部" : "學員";
  const save = async () => {
    try {
      await editCodeReview(review.id, draft.trim());
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "修改失敗，請稍後再試。");
    }
  };
  const remove = async () => {
    if (!window.confirm(review.parentId
      ? "確定刪除這則留言？"
      : "確定刪除這串審查（含全部回覆）？")) return;
    try {
      await deleteCodeReview(review.id);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "刪除失敗，請稍後再試。");
    }
  };
  return (
    <div className="space-y-1 rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{review.authorName || "隊員"}</span>
        （{roleLabel}）· {fmtTime(review.createdAt)}
        {review.updatedAt !== review.createdAt ? " · 已編輯" : ""}
      </p>
      {editing ? (
        <div className="space-y-2">
          <label className="block text-sm">
            <span className="sr-only">編輯審查留言</span>
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)}
              rows={3} maxLength={4000}
              className="w-full rounded-xl border px-3 py-2 text-base md:text-sm" />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => void save()} disabled={!draft.trim()}
              className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              儲存
            </button>
            <button type="button" onClick={() => setEditing(false)}
              className="min-h-11 rounded-xl border px-4 py-2 text-sm">取消</button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap break-words text-sm">{review.body}</p>
      )}
      {!editing && (review.mine || isAdmin) && (
        <div className="flex gap-2">
          {review.mine && (
            <button type="button" onClick={() => { setDraft(review.body); setEditing(true); }}
              className="min-h-11 rounded-xl border px-3 py-1.5 text-sm">編輯</button>
          )}
          <button type="button" onClick={() => void remove()}
            className="min-h-11 rounded-xl border px-3 py-1.5 text-sm text-red-600">刪除</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

function CodeReviewSection({ initialLesson }: { initialLesson: string }) {
  const { profile, canModerate, isAdmin } = useProfile();
  const [targets, setTargets] = useState<CodeReviewTarget[] | null>(null);
  const [myLessons, setMyLessons] = useState<
    Array<{ lessonId: string; threads: number; latestAt: string }> | null>(null);
  const [selected, setSelected] = useState<{ profileId: string; lessonId: string } | null>(
    profile && initialLesson ? { profileId: profile.id, lessonId: initialLesson } : null);
  const [thread, setThread] = useState<CodeReviewThread | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [newBody, setNewBody] = useState("");
  const [replyBody, setReplyBody] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (canModerate) {
      fetchCodeReviewTargets().then(setTargets)
        .catch((err: Error) => setError(err.message || "讀取學員程式清單失敗。"));
    }
    fetchMyCodeReviewLessons().then(setMyLessons).catch(() => setMyLessons([]));
  }, [canModerate]);

  const loadThread = useCallback(() => {
    if (!selected) { setThread(null); return; }
    fetchCodeReviewThread(selected.profileId, selected.lessonId)
      .then(setThread)
      .catch((err: Error) => setError(err.message || "讀取審查失敗。"));
  }, [selected]);
  useEffect(loadThread, [loadThread]);

  const post = async (parentId: string | null) => {
    if (!selected || busy) return;
    const text = (parentId ? replyBody[parentId] : newBody)?.trim();
    if (!text) return;
    setBusy(true);
    setError("");
    try {
      await postCodeReview({
        profileId: selected.profileId, lessonId: selected.lessonId,
        body: text, parentId,
      });
      if (parentId) setReplyBody((prev) => ({ ...prev, [parentId]: "" }));
      else setNewBody("");
      loadThread();
    } catch (err) {
      setError(err instanceof Error ? err.message : "留言失敗，請稍後再試。");
    } finally {
      setBusy(false);
    }
  };

  const shownTargets = useMemo(() => {
    return (targets || []).filter((t) => matchesQuery(query,
      [t.name, t.lessonId, programmingLessonTitle(t.lessonId)]));
  }, [targets, query]);

  const roots = (thread?.reviews || []).filter((r) => !r.parentId);
  const repliesOf = (rootId: string) =>
    (thread?.reviews || []).filter((r) => r.parentId === rootId);
  const currentCode = thread?.code?.passedCode || thread?.code?.code || "";

  return (
    <section className="space-y-4" aria-label="程式碼審查">
      <p className="text-sm text-muted-foreground">
        {canModerate
          ? "幹部/管理員可對學員的程式主線程式留言批改（不可批改自己的）；學員只看得到自己收到的審查並可回覆。留言者可改刪自己，管理員可刪任何留言（留審計）。"
          : "這裡是你收到的程式碼審查：幹部對你的程式主線程式的批改留言，你可以回覆討論。"}
      </p>
      {error && <LoadError message={error} onRetry={loadThread} />}

      {myLessons && myLessons.length > 0 && profile && (
        <div className="space-y-2">
          <h2 className="text-base font-bold">我收到的審查</h2>
          <div className="flex flex-wrap gap-2">
            {myLessons.map((l) => (
              <button key={l.lessonId} type="button"
                onClick={() => setSelected({ profileId: profile.id, lessonId: l.lessonId })}
                className={`min-h-11 rounded-xl px-4 py-2 text-sm ${selected?.profileId === profile.id && selected.lessonId === l.lessonId ? "bg-blue-600 font-medium text-white" : "border"}`}>
                {programmingLessonTitle(l.lessonId)}（{l.threads} 串）
              </button>
            ))}
          </div>
        </div>
      )}
      {myLessons && myLessons.length === 0 && !canModerate && (
        <p className="rounded-2xl border p-4 text-sm text-muted-foreground">
          目前還沒有收到審查。幹部批改你的程式後，留言會出現在這裡並通知你。
        </p>
      )}

      {canModerate && (
        <div className="space-y-2">
          <h2 className="text-base font-bold">學員程式（幹部批改）</h2>
          <label className="block text-sm">
            <span className="sr-only">搜尋學員或課程</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋學員姓名或課程"
              className="min-h-11 w-full rounded-xl border px-3 py-2 text-base md:text-sm sm:max-w-sm" />
          </label>
          {!targets && !error && <LoadingState label="學員程式清單載入中…"><div aria-hidden className="h-24 rounded-2xl bg-slate-100 dark:bg-slate-800" /></LoadingState>}
          {targets && shownTargets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              沒有符合的學員程式紀錄。學員在程式主線寫過程式後會出現在這裡。</p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {shownTargets.slice(0, 60).map((t) => (
              <button key={`${t.profileId}-${t.lessonId}`} type="button"
                onClick={() => setSelected({ profileId: t.profileId, lessonId: t.lessonId })}
                className={`min-h-11 rounded-xl border p-3 text-left text-sm ${selected?.profileId === t.profileId && selected.lessonId === t.lessonId ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : ""}`}>
                <span className="font-medium">{t.name}{t.isMe ? "（你）" : ""}</span>
                {" · "}{programmingLessonTitle(t.lessonId)}
                <span className="block text-xs text-muted-foreground">
                  {t.passed ? "已通過" : "未通過"} · 嘗試 {t.attempts} 次 · 審查 {t.reviewCount} 串 · {fmtTime(t.updatedAt)}
                </span>
              </button>
            ))}
          </div>
          {shownTargets.length > 60 && (
            <p className="text-xs text-muted-foreground">
              只顯示前 60 筆，請用搜尋縮小範圍（共 {shownTargets.length} 筆）。</p>
          )}
        </div>
      )}

      {thread && (
        <div className="space-y-4 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">
            {thread.student.name} · {programmingLessonTitle(thread.lessonId)}
          </h2>
          {currentCode ? (
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">
                {thread.code?.passedCode ? "通過版程式" : "最新嘗試程式"}
                {thread.code?.passed ? "（本課已通過）" : ""} · 更新 {fmtTime(thread.code?.updatedAt ?? null)}
              </p>
              <pre tabIndex={0} aria-label="學員程式碼（可左右捲動）"
                className="max-h-96 overflow-auto rounded-xl bg-slate-950 p-3 text-xs leading-relaxed text-slate-100">
                {currentCode}
              </pre>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">本課尚無程式紀錄。</p>
          )}

          {roots.length === 0 && (
            <p className="text-sm text-muted-foreground">這課還沒有審查留言。</p>
          )}
          {roots.map((root) => (
            <div key={root.id} className="space-y-2">
              <ReviewItem review={root} isAdmin={isAdmin} onChanged={loadThread} />
              {root.codeSnapshot && root.codeSnapshot !== currentCode && (
                <details className="rounded-xl border p-3">
                  <summary className="min-h-11 cursor-pointer text-sm font-medium">
                    批改當下的程式快照
                  </summary>
                  <pre tabIndex={0} aria-label="批改當下程式快照（可左右捲動）"
                    className="mt-2 max-h-80 overflow-auto rounded-xl bg-slate-950 p-3 text-xs leading-relaxed text-slate-100">
                    {root.codeSnapshot}
                  </pre>
                </details>
              )}
              <div className="space-y-2 pl-4 sm:pl-8">
                {repliesOf(root.id).map((reply) => (
                  <ReviewItem key={reply.id} review={reply} isAdmin={isAdmin}
                    onChanged={loadThread} />
                ))}
                <div className="space-y-2">
                  <label className="block text-sm">
                    <span className="sr-only">回覆這串審查</span>
                    <textarea
                      value={replyBody[root.id] || ""}
                      onChange={(e) => setReplyBody((prev) => ({
                        ...prev, [root.id]: e.target.value }))}
                      rows={2} maxLength={4000} placeholder="回覆這串審查…"
                      className="w-full rounded-xl border px-3 py-2 text-base md:text-sm" />
                  </label>
                  <button type="button" disabled={busy || !(replyBody[root.id] || "").trim()}
                    onClick={() => void post(root.id)}
                    className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium disabled:opacity-50">
                    送出回覆
                  </button>
                </div>
              </div>
            </div>
          ))}

          {thread.canReview && (
            <div className="space-y-2 border-t pt-4">
              <label className="block text-sm font-medium">
                新增批改留言
                <textarea value={newBody} onChange={(e) => setNewBody(e.target.value)}
                  rows={4} maxLength={4000}
                  placeholder="指出程式的問題、做得好的地方與下一步建議…"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-base md:text-sm font-normal" />
              </label>
              <button type="button" disabled={busy || !newBody.trim()}
                onClick={() => void post(null)}
                className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                送出批改（通知學員）
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ---- 成就與證書 ----
function AchievementsSection() {
  const [board, setBoard] = useState<LeaderboardData | null>(null);
  const [certs, setCerts] = useState<CertificateStatus[] | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => {
    setError("");
    Promise.all([fetchLeaderboard(), fetchCertificateStatuses()])
      .then(([b, c]) => { setBoard(b); setCerts(c); })
      .catch((err: Error) => setError(err.message || "讀取成就失敗。"));
  }, []);
  useEffect(reload, [reload]);

  const myBadges = new Set(board?.me?.badges || []);
  const badgePct = board && board.badgeDefs.length > 0
    ? Math.round((myBadges.size / board.badgeDefs.length) * 100) : 0;

  return (
    <section className="space-y-6" aria-label="成就與證書">
      {error && <LoadError message={error} onRetry={reload} />}
      {!board && !error && <LoadingState label="成就載入中…"><div aria-hidden className="h-24 rounded-2xl bg-slate-100 dark:bg-slate-800" /></LoadingState>}
      {board && (
        <div className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">
            我的徽章進度（{myBadges.size} / {board.badgeDefs.length}，{badgePct}%）
          </h2>
          <div className="h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
            role="progressbar" aria-valuenow={badgePct} aria-valuemin={0} aria-valuemax={100}
            aria-label="徽章收集進度">
            <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400"
              style={{ width: `${badgePct}%` }} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {board.badgeDefs.map((def) => {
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
          <Link to="/leaderboard"
            className="inline-block min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">
            看全隊排行榜 →
          </Link>
        </div>
      )}

      {certs && (
        <div className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">六主線完成進度</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {certs.map((c) => {
              const pct = c.totalLessons > 0
                ? Math.round((c.completedLessons / c.totalLessons) * 100) : 0;
              return (
                <div key={c.track} className="space-y-1 rounded-xl border p-3">
                  <p className="flex flex-wrap justify-between gap-2 text-sm font-medium">
                    <span>{c.label}</span>
                    <span>{c.completedLessons} / {c.totalLessons} 課
                      {c.eligible ? " · 證書可下載 ✓" : ""}</span>
                  </p>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                    role="progressbar" aria-valuenow={pct} aria-valuemin={0}
                    aria-valuemax={100} aria-label={`${c.label}完成進度`}>
                    <div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600"
                      style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-sm text-muted-foreground">
            任一主線全部完成即可下載 PNG／PDF 證書；分享連結預設不公開，
            本人同意後才公開姓名與完成資訊。
          </p>
        </div>
      )}

      <CertificateCard />
      <div className="grid gap-4 md:grid-cols-2">
        {(["fusion", "machining", "electrical", "competition", "outreach"] as TrackId[])
          .map((track) => (
            <TrackCertificateCard key={track} track={track} />
          ))}
      </div>
      {/* 主線課數對照（避免證書門檻與課表漂移時無從察覺） */}
      <p className="sr-only">
        主線課數：繪圖 {getTrackLessons("fusion").length} 課、加工 {getTrackLessons("machining").length} 課。
      </p>
    </section>
  );
}
