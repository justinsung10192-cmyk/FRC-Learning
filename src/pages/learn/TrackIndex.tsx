// 繪圖/加工主線課表（2026-12-14）：/learn/fusion、/learn/machining。
// 進度、鎖定（加工安全課）、我的簽核狀態、主線證書。
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useCourseState } from "@/components/course-content-provider";
import { getTrackLessons } from "@/lib/track-courses";
import {
  ACCEPTANCE_LABEL,
  SIGNOFF_STATUS_LABEL,
  TRACK_META,
  fetchMySignoffs,
  fetchMyTracksProgress,
  isLessonLocked,
  latestSignoffFor,
  lessonSimIds,
  passedLessonIds,
  progressByLesson,
  safetyLesson,
  trackCompletion,
  type SignoffSubmission,
  type TrackId,
  type TrackProgressRow,
} from "@/lib/tracks-api";
import { SIM_LABELS, isSimId } from "@/components/track-sims";
import { TrackCertificateCard } from "@/components/certificate-card";
import { pickContinueLesson, searchLessons } from "@/lib/teaching";
import { LoadError } from "@/components/page-header";

export default function TrackIndex({ track }: { track: TrackId }) {
  const courseVersion = useCourseState().version;
  const lessons = useMemo(
    () => getTrackLessons(track), [track, courseVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const meta = TRACK_META[track];
  const [progress, setProgress] = useState<TrackProgressRow[]>([]);
  const [signoffs, setSignoffs] = useState<SignoffSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    Promise.all([
      fetchMyTracksProgress(),
      fetchMySignoffs().catch(() => [] as SignoffSubmission[]),
    ])
      .then(([progressData, signoffData]) => {
        if (cancelled) return;
        setProgress(progressData.records);
        setSignoffs(signoffData);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message || "讀取進度失敗。");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [track, reloadKey]);

  const passedIds = passedLessonIds(progress, track);
  const byLesson = progressByLesson(progress, track);
  const completion = trackCompletion(lessons, passedIds);
  const safety = safetyLesson(lessons);
  const safetyPassed = !safety || passedIds.has(safety.id);
  const continuePick = pickContinueLesson(
    lessons.map((lesson) => ({
      ...lesson,
      passed: passedIds.has(lesson.id),
      attempted: byLesson.has(lesson.id) && !passedIds.has(lesson.id),
      updatedAt: byLesson.get(lesson.id)?.updatedAt ?? null,
      locked: isLessonLocked(track, lesson, lessons, passedIds),
    })),
  );
  const continueLesson = continuePick?.lesson ?? null;
  const visibleLessons = query.trim()
    ? searchLessons(
        lessons.map((l) => ({
          ...l,
          keywords: `${l.task} ${l.content.join(" ")} ${(l.checklist || []).join(" ")}`,
        })),
        query,
      ).map((r) => r.lesson)
    : lessons;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div className="space-y-2">
        <Link to="/learn" className="text-sm text-blue-600 underline">
          ← 技能主線入口
        </Link>
        <h1 className="text-2xl font-bold">
          {meta.icon} {meta.label}
        </h1>
        <p className="text-sm text-muted-foreground">{meta.description}</p>
        <p className="text-sm text-muted-foreground">
          驗收方式誠實標示：概念模擬（瀏覽器互動判定）／幾何驗證（STL 包絡尺寸與體積）／
          幹部簽核（上傳後人工核准）。真 Fusion、真機台、真配電與真駕駛無法在瀏覽器取代，不假裝。
        </p>
      </div>

      {track === "machining" && (
        <p className="rounded-xl border border-blue-300 bg-blue-50 p-3 text-sm dark:bg-blue-950">
          本課程僅教原理，不含機具操作；實際操作依隊內訓練與指導。
        </p>
      )}

      {error && <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {loading && <p role="status" aria-busy="true" className="text-sm text-muted-foreground">進度載入中…</p>}

      <section className="space-y-3 rounded-2xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">我的進度</h2>
          <span className="text-sm text-muted-foreground">
            已完成 {completion.passed} / {completion.total} 課（{completion.pct}%）
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-green-600"
            style={{ width: `${completion.pct}%` }}
          />
        </div>
        {(track === "machining" || track === "electrical") && !safetyPassed && safety && (
          <p className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm dark:bg-red-950">
            🔒 安全第一課尚未通過，後續課程驗收鎖定中。先完成第 {safety.number} 課「{safety.title}」
            （測驗全對＋安全模擬）。
          </p>
        )}
        {continueLesson ? (
          <Link
            to={`/learn/${track}/${continueLesson.id}`}
            className="inline-block min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            繼續學習：第 {continueLesson.number} 課 {continueLesson.title} →
            {continuePick && (
              <span className="block text-xs font-normal opacity-90">{continuePick.reason}</span>
            )}
          </Link>
        ) : (
          completion.complete && (
            <p className="text-sm font-medium text-green-700">
              🎉 {meta.label}全部完成！下方可以產生主線完成證書。
            </p>
          )
        )}
      </section>

      <label className="block text-sm font-medium">
        搜尋本主線課程（標題/關鍵字）
        <input
          type="search" autoComplete="off" enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) setQuery("");
            if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
          }}
          placeholder="例如：草圖、干涉、攻牙、量測"
          className="mt-1 min-h-11 w-full rounded-xl border px-3 py-2 text-base font-normal"
        />
      </label>
      {query.trim() && visibleLessons.length === 0 && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">
          沒有符合「{query}」的課程，換個關鍵字或清除搜尋看完整課表。
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {visibleLessons.map((lesson) => {
          const done = passedIds.has(lesson.id);
          const row = byLesson.get(lesson.id);
          const locked = isLessonLocked(track, lesson, lessons, passedIds);
          const signoff = latestSignoffFor(signoffs, track, lesson.id);
          const simLabels = lessonSimIds(lesson)
            .filter(isSimId)
            .map((id) => SIM_LABELS[id]);
          return (
            <article
              key={lesson.id}
              className={`space-y-2 rounded-2xl border p-4 ${done ? "border-green-300 bg-green-50 dark:bg-green-950" : ""} ${locked ? "opacity-75" : ""}`}
            >
              <h3 className="font-bold">
                第 {lesson.number} 課：{lesson.title}
              </h3>
              <p className="text-sm text-muted-foreground">{lesson.summary}</p>
              <div className="flex flex-wrap gap-2 text-xs">
                <span
                  className={`rounded-full px-2 py-0.5 ${
                    done
                      ? "bg-green-600 font-bold text-white"
                      : locked
                        ? "bg-red-100 font-bold text-red-800"
                        : row
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {done ? "已通過 ✓" : locked ? "🔒 安全課未過" : row ? "嘗試中" : "未開始"}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {ACCEPTANCE_LABEL[lesson.acceptance]}
                  {lesson.acceptance === "quiz" && simLabels.length > 0 ? "＋模擬器" : ""}
                </span>
                {simLabels.map((label) => (
                  <span
                    key={label}
                    className="rounded-full bg-blue-100 px-2 py-0.5 text-blue-800 dark:bg-blue-950 dark:text-blue-200"
                  >
                    {label}
                  </span>
                ))}
                {row && row.attempts > 0 && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                    嘗試 {row.attempts} 次
                  </span>
                )}
                {signoff && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${
                      signoff.status === "approved"
                        ? "bg-green-100 text-green-800"
                        : signoff.status === "rejected"
                          ? "bg-red-100 text-red-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    簽核：{SIGNOFF_STATUS_LABEL[signoff.status]}
                  </span>
                )}
              </div>
              {signoff?.comment && (
                <p className={`rounded-lg p-2 text-xs ${signoff.status === "rejected" ? "bg-red-50 font-medium text-red-800" : "text-muted-foreground"}`}>
                  幹部評語：{signoff.comment}
                  {signoff.status === "rejected" && "（依評語修改後進課程重新提交）"}
                </p>
              )}
              <Link
                to={`/learn/${track}/${lesson.id}`}
                className={`inline-block min-h-11 rounded-xl px-4 py-2 text-sm font-medium ${
                  locked ? "border" : "bg-blue-600 text-white"
                }`}
              >
                {done ? "回顧課程" : locked ? "預覽內容（驗收鎖定）" : row ? "繼續挑戰" : "進入課程"}
              </Link>
            </article>
          );
        })}
      </div>

      <TrackCertificateCard track={track} />
    </div>
  );
}
