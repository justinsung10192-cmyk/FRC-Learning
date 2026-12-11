// 課程總覽：5 階段、20 堂課卡片、個人完成率（對照 A 的 view-lessons / renderLessons）。
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { STAGES, LESSONS, getLessonsByStage } from "../../data/curriculum";
import { apiGet } from "../../lib/api";
import { useProfile } from "../../context/ProfileContext";

interface ProgressRow {
  profile_id: string;
  lesson_id: string;
  completed: number | boolean;
  quiz_score: number | null;
}

export default function LearnIndex() {
  const { profile } = useProfile();
  const [progress, setProgress] = useState<Record<string, ProgressRow>>({});
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    apiGet(`/api/progress?profileId=${encodeURIComponent(profile.id)}`)
      .then((data: unknown) => {
        if (cancelled) return;
        const rows = (data as { progress?: ProgressRow[] }).progress || (Array.isArray(data) ? (data as ProgressRow[]) : []);
        const map: Record<string, ProgressRow> = {};
        rows.forEach((r) => {
          map[r.lesson_id] = r;
        });
        setProgress(map);
      })
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err.message || "讀取進度失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [profile]);

  const doneCount = LESSONS.filter((l) => {
    const p = progress[l.id];
    return p && (p.completed === 1 || p.completed === true);
  }).length;
  const pct = Math.round((doneCount / LESSONS.length) * 100);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold">課程總覽</h1>
        <p className="text-sm text-muted-foreground">
          5 個階段、20 堂課。點進一堂課可以看教學內容、範例程式碼逐行說明、寫 Java 程式、做實作題、執行程式檢查、做測驗、玩 2D 模擬。
        </p>
      </div>

      {!profile && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          請先建立帳號，進度才會記在你的帳號上。<Link to="/account" className="ml-2 font-medium text-blue-600 underline">前往建立帳號</Link>
        </div>
      )}
      {loadError && <p className="text-sm text-red-600">{loadError}</p>}

      <div className="rounded-2xl border p-4">
        <div className="flex items-center justify-between text-sm">
          <span>我的完成率</span>
          <span>
            {doneCount} / {LESSONS.length} 堂
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-green-600" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {STAGES.map((stage) => {
        const lessons = getLessonsByStage(stage.id);
        return (
          <section key={stage.id} className="space-y-3">
            <h2 className="text-lg font-bold">{stage.title}</h2>
            <p className="text-sm text-muted-foreground">{stage.description}</p>
            <div className="grid gap-4 md:grid-cols-2">
              {lessons.map((l) => {
                const p = progress[l.id];
                const done = Boolean(p && (p.completed === 1 || p.completed === true));
                return (
                  <div key={l.id} className="rounded-2xl border p-4">
                    <h3 className="font-bold">
                      第 {l.number} 堂：{l.title}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {l.summary}
                      {p && p.quiz_score != null ? ` · 測驗 ${p.quiz_score}%` : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      <span className={`rounded-full px-2 py-0.5 ${done ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>
                        {done ? "已完成" : "未完成"}
                      </span>
                      {l.simulation ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">2D 模擬</span> : null}
                      {l.exercises ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">實作 {l.exercises.length} 題</span> : null}
                    </div>
                    <Link
                      to={`/learn/${l.id}`}
                      className="mt-3 inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                    >
                      進入課程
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
