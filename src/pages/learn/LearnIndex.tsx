// 課程總覽（實戰主線）：「我的機器人」累積進度（完成課數/20、五子系統狀態、
// 每課通過標記、繼續學習入口）＋ 5 階段 20 課卡片。
// 進度以 robot-code 驗收紀錄為準（通過驗收才算完成該課）。
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { STAGES, LESSONS, getLesson, getLessonsByStage } from "../../data/robot-course";
import { ROBOT_TASKS } from "../../lib/robot-sim";
import { fetchMyRobotCode, type RobotCodeRecord } from "../../lib/robot-code-api";
import { WPILIB_LESSON_ORDER } from "../../lib/wpilib-export";
import { useProfile } from "../../context/ProfileContext";
import { CertificateCard } from "../../components/certificate-card";

export default function LearnIndex() {
  const { profile } = useProfile();
  const [byLesson, setByLesson] = useState<Record<string, RobotCodeRecord>>({});
  const [currentLessonId, setCurrentLessonId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchMyRobotCode()
      .then((summary) => {
        if (cancelled) return;
        setByLesson(summary.byLesson);
        setCurrentLessonId(summary.currentLessonId);
      })
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err.message || "讀取進度失敗。");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile]);

  const isPassed = (lessonId: string) => Boolean(byLesson[lessonId]?.passed);
  const doneCount = LESSONS.filter((l) => isPassed(l.id)).length;
  const pct = Math.round((doneCount / LESSONS.length) * 100);
  const exportReadyCount = WPILIB_LESSON_ORDER.filter(
    (id) => byLesson[id]?.passedCode,
  ).length;
  const continueLesson =
    (currentLessonId && getLesson(currentLessonId)) ||
    LESSONS.find((l) => !isPassed(l.id)) ||
    null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold">實戰主線：組裝你的機器人</h1>
        <p className="text-sm text-muted-foreground">
          5 個階段、20 堂課，一步步組裝一台打 2020 Infinite Recharge 的機器人。階段一判題驗收，課
          6–20 寫程式控制模擬機器人通過驗收；通過的程式會累積起來，隨時可在第 20 課匯出完整 WPILib 專案 zip（未通過的課以骨架標示）。
        </p>
      </div>

      {!profile && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          請先建立帳號，驗收進度與程式才會記在你的帳號上。
          <Link to="/account" className="ml-2 font-medium text-blue-600 underline">
            前往建立帳號
          </Link>
        </div>
      )}
      {loadError && <p className="text-sm text-red-600">{loadError}</p>}
      {loading && <p className="text-sm text-muted-foreground">進度載入中…</p>}

      <section className="space-y-4 rounded-2xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">我的機器人</h2>
          <span className="text-sm text-muted-foreground">
            已完成 {doneCount} / {LESSONS.length} 課（{pct}%）
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-green-600" style={{ width: `${pct}%` }} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <CertificateCard />

      {STAGES.map((stage) => {
            const lessons = getLessonsByStage(stage.id);
            const stageDone = lessons.filter((l) => isPassed(l.id)).length;
            const complete = stageDone === lessons.length;
            return (
              <div
                key={stage.id}
                className={`rounded-xl border p-3 ${complete ? "border-green-300 bg-green-50" : ""}`}
              >
                <p className="text-sm font-bold">
                  {complete ? "✓ " : ""}
                  {stage.subsystem}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {complete
                    ? "子系統完成"
                    : stageDone > 0
                      ? `進行中 ${stageDone} / ${lessons.length} 課`
                      : `尚未開始（共 ${lessons.length} 課）`}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {lessons.map((l) => (
                    <Link
                      key={l.id}
                      to={`/learn/${l.id}`}
                      title={`第 ${l.number} 課：${l.title}${isPassed(l.id) ? "（已通過）" : ""}`}
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        isPassed(l.id)
                          ? "bg-green-600 font-bold text-white"
                          : byLesson[l.id]
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {l.number}
                      {isPassed(l.id) ? " ✓" : ""}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="rounded-xl border p-3 text-sm">
          <p className="font-medium">
            可匯出的機器人程式：已累積 {exportReadyCount} / {WPILIB_LESSON_ORDER.length} 課
            （第 6–20 課模擬驗收通過的程式）
          </p>
          <p className="mt-1 text-muted-foreground">
            {exportReadyCount === WPILIB_LESSON_ORDER.length
              ? "全部累積完成，可以匯出完整的 WPILib 專案。"
              : "不用等全部完成：現在就能先匯出目前累積的版本，尚未通過的課會以骨架標示，之後通過再重新匯出補上。"}
          </p>
          <Link
            to="/learn/ir-4"
            className="mt-2 inline-block rounded-xl border px-4 py-2 text-sm font-medium"
          >
            前往匯出 WPILib 專案（第 20 課）→
          </Link>
        </div>
        {continueLesson ? (
          <Link
            to={`/learn/${continueLesson.id}`}
            className="inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            繼續學習：第 {continueLesson.number} 課 {continueLesson.title} →
          </Link>
        ) : (
          <p className="text-sm font-medium text-green-700">
            20 課全部完成！到第 20 課匯出你的完整 WPILib 專案。
            <Link to="/learn/ir-4" className="ml-2 text-blue-600 underline">
              前往匯出
            </Link>
          </p>
        )}
      </section>

      {STAGES.map((stage) => {
        const lessons = getLessonsByStage(stage.id);
        return (
          <section key={stage.id} className="space-y-3">
            <h2 className="text-lg font-bold">{stage.title}</h2>
            <p className="text-sm text-muted-foreground">{stage.description}</p>
            <div className="grid gap-4 md:grid-cols-2">
              {lessons.map((l) => {
                const record = byLesson[l.id];
                const done = isPassed(l.id);
                const isJudge = l.judgeProblemIds.length > 0;
                const taskReady = isJudge || Boolean(ROBOT_TASKS[l.id]);
                return (
                  <div key={l.id} className="rounded-2xl border p-4">
                    <h3 className="font-bold">
                      第 {l.number} 課：{l.title}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">{l.summary}</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          done
                            ? "bg-green-100 font-bold text-green-800"
                            : record
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {done ? "已通過驗收" : record ? "嘗試中" : "未開始"}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                        {isJudge ? `判題 ${l.judgeProblemIds.length} 題` : "模擬驗收"}
                      </span>
                      {!taskReady && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
                          任務準備中
                        </span>
                      )}
                      {record && record.attempts > 0 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                          嘗試 {record.attempts} 次
                        </span>
                      )}
                    </div>
                    <Link
                      to={`/learn/${l.id}`}
                      className="mt-3 inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                    >
                      {done ? "回顧課程" : record ? "繼續挑戰" : "進入課程"}
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
