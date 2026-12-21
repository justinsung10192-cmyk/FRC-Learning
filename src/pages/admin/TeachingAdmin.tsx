import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
// 教學管理：總覽、出作業、批改、簽核、權限總覽（幹部以上可進）；
// 賽季日曆、帳號角色、環境設定分頁限管理員（後端同步把關）。
import { Fragment, useCallback, useEffect, useState } from "react";
import { LESSONS, getLesson } from "../../data/robot-course";
import { formatDateTime, formatMetrics } from "../../lib/robot-code-api";
import { apiDelete, apiGet, apiPost } from "../../lib/api";
import { useProfile } from "../../context/ProfileContext";
import { AuditLogAdmin, BadgesAdmin, DataExportAdmin, SchoolServerAdmin, SeasonCalendarAdmin } from "./AdminExtras";
import { SignoffReviewAdmin, TracksOverviewAdmin } from "./TracksAdmin";
import { PERMISSION_MATRIX, PERMISSION_NOTES } from "../../lib/permission-matrix";
import { EmptyState, LoadError, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { DateTime } from "@/components/date-time";

function uid(): string {
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

interface ProfileRow {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
}

interface ProgressRow {
  profile_id: string;
  lesson_id: string;
  completed: number | boolean;
  quiz_score: number | null;
}

interface AssignmentRow {
  id: string;
  title: string;
  lesson_id: string;
  description: string;
  due_date: string | null;
  created_by: string | null;
  created_at: string;
}

interface SubmissionRow {
  id: string;
  assignment_id: string;
  profile_id: string;
  content: string;
  score: number | null;
  comment: string;
  created_at: string;
}

interface SettingsMap {
  wpilibVersion?: string;
  javaVersion?: string;
  wheelDiameterMeters?: string;
  gearRatio?: string;
  maxRpm?: string;
}

type Tab = "overview" | "robot" | "tracks" | "signoffs" | "badges" | "season" | "assignments" | "grading" | "accounts" | "settings" | "permissions" | "audit" | "export" | "server";

const TABS: Array<{ id: Tab; label: string; adminOnly?: boolean }> = [
  { id: "overview", label: "總覽" },
  { id: "robot", label: "程式主線明細" },
  { id: "signoffs", label: "主線簽核" },
  { id: "tracks", label: "技能主線總覽" },
  { id: "badges", label: "徽章總覽" },
  { id: "season", label: "賽季日曆", adminOnly: true },
  { id: "assignments", label: "出作業" },
  { id: "grading", label: "批改" },
  { id: "accounts", label: "帳號管理", adminOnly: true },
  { id: "settings", label: "環境設定", adminOnly: true },
  { id: "permissions", label: "權限總覽" },
  { id: "audit", label: "操作審計", adminOnly: true },
  { id: "export", label: "資料匯出", adminOnly: true },
  { id: "server", label: "校內伺服器" },
];

export default function TeachingAdmin() {
  const { profile, isAdmin, canModerate } = useProfile();
  const [tab, setTab] = useState<Tab>("tracks");
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [progressRows, setProgressRows] = useState<ProgressRow[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [settings, setSettings] = useState<SettingsMap>({});
  const [ojAc, setOjAc] = useState<Record<string, number>>({});
  const [ojTotal, setOjTotal] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [roleError, setRoleError] = useState("");
  const [loading, setLoading] = useState(true);
  const [memberQuery, setMemberQuery] = useState("");
  const [gradingQuery, setGradingQuery] = useState("");
  const [gradingFilter, setGradingFilter] = useState<"all" | "ungraded" | "graded">("ungraded");
  const [visibleGrading, setVisibleGrading] = useState(20);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // 出作業表單
  const [title, setTitle] = useState("");
  const [lessonId, setLessonId] = useState(LESSONS[0]?.id || "");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");

  // 批改輸入（每件繳交：分數／評語）
  const [grades, setGrades] = useState<Record<string, { score: string; comment: string }>>({});

  // 環境設定表單
  const [wpilib, setWpilib] = useState("2026.1.1");
  const [java, setJava] = useState("17");
  const [wheel, setWheel] = useState("0.1524");
  const [gear, setGear] = useState("8.45");
  const [maxRpm, setMaxRpm] = useState("5000");

  const load = async () => {
    setLoading(true);
    try {
      const [p, pr, a, s, st] = await Promise.all([
        apiGet("/api/profiles"),
        apiGet("/api/progress"),
        apiGet("/api/assignments"),
        apiGet("/api/submissions"),
        apiGet("/api/settings"),
      ]);
      setProfiles((p as { profiles?: ProfileRow[] }).profiles || []);
      setProgressRows((pr as { progress?: ProgressRow[] }).progress || []);
      setAssignments((a as { assignments?: AssignmentRow[] }).assignments || []);
      setSubmissions((s as { submissions?: SubmissionRow[] }).submissions || []);
      const stMap = (st as { settings?: SettingsMap }).settings || {};
      setSettings(stMap);
      try {
        const oj = await apiGet("/api/oj/admin-summary") as { summary?: { profile_id: string; ac_problems: number }[]; totalProblems?: number };
        const map: Record<string, number> = {};
        (oj.summary || []).forEach((r) => { map[r.profile_id] = r.ac_problems; });
        setOjAc(map);
        setOjTotal(oj.totalProblems || 0);
      } catch { /* OJ 統計失敗不影響其他管理功能 */ }
      setWpilib(stMap.wpilibVersion || "2026.1.1");
      setJava(stMap.javaVersion || "17");
      setWheel(stMap.wheelDiameterMeters != null ? String(stMap.wheelDiameterMeters) : "0.1524");
      setGear(stMap.gearRatio != null ? String(stMap.gearRatio) : "8.45");
      setMaxRpm(stMap.maxRpm != null ? String(stMap.maxRpm) : "5000");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "讀取管理資料失敗。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canModerate) load();
  }, [canModerate]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!canModerate) {
    return (
      <div className="space-y-4">
        <PageHeader title="教學管理" />
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm dark:bg-red-950">
          只有管理員或幹部可以進入教學管理。一般學員請從技能主線入口繼續課程。
        </p>
      </div>
    );
  }
  const visibleTabs = TABS.filter((t) => isAdmin || !t.adminOnly);

  const statsByProfile = (): Record<string, { done: number; scores: number[] }> => {
    const stats: Record<string, { done: number; scores: number[] }> = {};
    for (const row of progressRows) {
      if (!stats[row.profile_id]) stats[row.profile_id] = { done: 0, scores: [] };
      if (row.completed === 1 || row.completed === true) stats[row.profile_id].done += 1;
      if (row.quiz_score != null) stats[row.profile_id].scores.push(row.quiz_score);
    }
    return stats;
  };
  const stats = statsByProfile();
  const visibleProfiles = profiles.filter((p) =>
    matchesQuery(memberQuery, [p.name, isAdmin ? p.email : null]));
  const visibleSubmissions = submissions.filter((s) => {
    if (gradingFilter === "ungraded" && s.score != null) return false;
    if (gradingFilter === "graded" && s.score == null) return false;
    const a = assignments.find((x) => x.id === s.assignment_id);
    const p = profiles.find((x) => x.id === s.profile_id);
    return matchesQuery(gradingQuery, [p?.name, a?.title]);
  });

  const createAssignment = async () => {
    if (busyKey) return;
    if (!title.trim()) {
      setNotice({ text: "請填寫作業標題。", error: true });
      return;
    }
    if (!profile) {
      setNotice({ text: "請先建立帳號。", error: true });
      return;
    }
    setBusyKey("create-assignment");
    try {
      await apiPost("/api/assignments", {
        id: uid(),
        title: title.trim(),
        lessonId,
        description: description.trim(),
        dueDate: dueDate || null,
        createdBy: profile.id,
        createdAt: new Date().toISOString(),
      });
      setTitle("");
      setDescription("");
      setDueDate("");
      setNotice({ text: "已建立作業。" });
      await load();
    } catch (err) {
      setNotice({ text: "建立作業失敗：" + (err instanceof Error ? err.message : "未知錯誤"), error: true });
    } finally {
      setBusyKey(null);
    }
  };

  const grade = async (id: string) => {
    if (busyKey) return;
    const g = grades[id] || { score: "", comment: "" };
    // Number("") === 0：未填分數不能被當成 0 分送出（明填 0 仍合法）。
    const score = g.score.trim() === "" ? NaN : Number(g.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      setNotice({ text: "分數必須在 0 到 100 之間。", error: true });
      return;
    }
    setBusyKey(`grade-${id}`);
    try {
      await apiPost(`/api/submissions/${id}/grade`, { score, comment: g.comment });
      setNotice({ text: "已儲存批改。" });
      await load();
    } catch (err) {
      setNotice({ text: "批改失敗：" + (err instanceof Error ? err.message : "未知錯誤"), error: true });
    } finally {
      setBusyKey(null);
    }
  };

  const deleteAssignment = async (a: AssignmentRow) => {
    if (!window.confirm(`刪除作業「${a.title}」與其全部繳交？此動作無法復原。`)) return;
    setBusyKey(`del-assignment-${a.id}`);
    try {
      await apiDelete(`/api/assignments/${encodeURIComponent(a.id)}`);
      setNotice({ text: "已刪除作業。" });
      await load();
    } catch (err) {
      setNotice({ text: "刪除作業失敗：" + (err instanceof Error ? err.message : "未知錯誤"), error: true });
    } finally {
      setBusyKey("");
    }
  };

  const deleteSubmission = async (s: SubmissionRow) => {
    if (!window.confirm("刪除這筆繳交？此動作無法復原。")) return;
    setBusyKey(`del-submission-${s.id}`);
    try {
      await apiDelete(`/api/submissions/${encodeURIComponent(s.id)}`);
      setNotice({ text: "已刪除繳交。" });
      await load();
    } catch (err) {
      setNotice({ text: "刪除繳交失敗：" + (err instanceof Error ? err.message : "未知錯誤"), error: true });
    } finally {
      setBusyKey("");
    }
  };

  const changeRole = async (target: ProfileRow, newRole: string) => {
    if (busyKey) return;
    setBusyKey(`role-${target.id}`);
    setRoleError("");
    try {
      await apiPost(`/api/profiles/${target.id}/role`, { role: newRole });
      setNotice({ text: `已將 ${target.name} 改為${newRole === "admin" ? "管理者" : "學員"}。` });
      await load();
    } catch (err) {
      // 後端對最後一位管理者降級會回錯誤訊息，直接顯示。
      setRoleError("指派角色失敗：" + (err instanceof Error ? err.message : "未知錯誤"));
    } finally {
      setBusyKey(null);
    }
  };

  const saveSettings = async () => {
    if (busyKey) return;
    const nums = [Number(wheel), Number(gear), Number(maxRpm)];
    if (!wpilib.trim() || !java.trim() || nums.some((n) => !Number.isFinite(n) || n <= 0)) {
      setNotice({ text: "環境設定有誤：版本不可空白，輪徑／齒比／最高轉速必須是大於 0 的數字。", error: true });
      return;
    }
    setBusyKey("settings");
    try {
      await apiPost("/api/settings", {
        wpilibVersion: wpilib.trim(),
        javaVersion: java.trim(),
        wheelDiameterMeters: Number(wheel),
        gearRatio: Number(gear),
        maxRpm: Number(maxRpm),
      });
      setNotice({ text: "已儲存環境設定。" });
      await load();
    } catch (err) {
      setNotice({ text: "儲存設定失敗：" + (err instanceof Error ? err.message : "未知錯誤"), error: true });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="教學管理"
        description={`管理員與幹部可出作業、批改繳交、看全班進度與簽核；${isAdmin ? "賽季日曆、帳號角色與環境設定亦在此管理。" : "賽季日曆、帳號管理與環境設定限管理員。"}`}
      />
      {error && <LoadError message={error} onRetry={() => void load()} />}
      {notice && <p role={notice.error ? "alert" : "status"} className={`rounded-xl border p-3 text-sm ${notice.error ? "border-red-300 text-red-700 dark:border-red-800 dark:text-red-300" : ""}`}>{notice.text}</p>}
      {loading && profiles.length === 0 && !error && (
        <p role="status" aria-busy="true" className="text-sm text-muted-foreground">管理資料載入中…</p>
      )}

      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="教學管理分頁" onKeyDown={radioGroupKeyDown}>
        {visibleTabs.map((t, tIdx) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={tab === t.id}
            tabIndex={radioTabIndex(tIdx, visibleTabs.findIndex((x) => x.id === tab) >= 0 ? visibleTabs.findIndex((x) => x.id === tab) : null)}
            onClick={() => setTab(t.id)}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${tab === t.id ? "bg-blue-600 font-medium text-white" : "border"}`}
          >
            {t.label}
            {t.id === "grading" && submissions.some((x) => x.score == null)
              ? `（待批 ${submissions.filter((x) => x.score == null).length}）` : ""}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <section className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">全班進度總覽</h2>
          <p className="text-sm text-muted-foreground">
            帳號 {profiles.length} 人 · 作業 {assignments.length} 份 · 繳交 {submissions.length} 件 · 課程 {LESSONS.length} 堂
          </p>
          <SearchField id="teach-member-search" label="搜尋學員" placeholder={isAdmin ? "搜尋姓名或 Email" : "搜尋姓名"}
            value={memberQuery} onChange={setMemberQuery} />
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="全班進度總覽表（可左右捲動）">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <caption className="sr-only">全班進度總覽表</caption>
            <thead>
              <tr>
                <th scope="col" className="border px-2 py-2 text-left">姓名</th>
                {isAdmin && <th scope="col" className="border px-2 py-2 text-left">Email</th>}
                <th scope="col" className="border px-2 py-2 text-left">角色</th>
                <th scope="col" className="border px-2 py-2 text-left">完成課程</th>
                <th scope="col" className="border px-2 py-2 text-left">測驗平均</th>
                <th scope="col" className="border px-2 py-2 text-left">判題 AC</th>
              </tr>
            </thead>
            <tbody>
              {visibleProfiles.length === 0 && (
                <tr>
                  <td colSpan={6} className="border px-2 py-3">
                    {memberQuery ? "沒有符合搜尋的學員，清除搜尋可看全部。" : "尚無帳號資料。"}
                  </td>
                </tr>
              )}
              {visibleProfiles.map((p) => {
                const s = stats[p.id] || { done: 0, scores: [] };
                const avg = s.scores.length ? Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length) : null;
                return (
                  <tr key={p.id}>
                    <td className="border px-2 py-1">{p.name}</td>
                    {isAdmin && <td className="border px-2 py-1">{p.email}</td>}
                    <td className="border px-2 py-1">{p.role === "admin" ? "管理者" : "學員"}</td>
                    <td className="border px-2 py-1">
                      {s.done} / {LESSONS.length}
                    </td>
                    <td className="border px-2 py-1">{avg != null ? avg + "%" : "—"}</td>
                    <td className="border px-2 py-1">{ojAc[p.id] ?? 0} / {ojTotal}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </section>
      )}

      {tab === "robot" && <RobotCourseAdmin />}
      {tab === "signoffs" && <SignoffReviewAdmin />}
      {tab === "tracks" && <TracksOverviewAdmin />}
      {tab === "badges" && <BadgesAdmin />}
      {tab === "season" && isAdmin && <SeasonCalendarAdmin />}
      {tab === "audit" && isAdmin && <AuditLogAdmin />}
      {tab === "export" && isAdmin && <DataExportAdmin />}
      {tab === "server" && <SchoolServerAdmin />}

      {tab === "assignments" && (
        <section className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">出作業</h2>
          <label className="block text-sm font-medium">
            作業標題
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：寫出飛輪 PID 控制器" className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
          </label>
          <label className="block text-sm font-medium">
            對應課程
            <select value={lessonId} onChange={(e) => setLessonId(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal">
              {LESSONS.map((l) => (
                <option key={l.id} value={l.id}>
                  第 {l.number} 堂：{l.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            作業說明
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="寫清楚要完成什麼、繳交格式與截止時間。" className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
          </label>
          <label className="block text-sm font-medium">
            截止日期
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-1 rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
          </label>
          <button type="button" onClick={createAssignment} disabled={busyKey === "create-assignment" || !title.trim()}
            className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
            {busyKey === "create-assignment" ? "建立中…" : "建立作業"}
          </button>
          {!title.trim() && <p className="text-xs text-muted-foreground">填寫作業標題後即可建立。</p>}
          <h3 className="pt-2 text-base font-bold">已建立的作業</h3>
          {assignments.length === 0 ? (
            <EmptyState title="尚未建立作業" hint="在上方填標題與說明後按「建立作業」，學員就能在作業中心繳交。" />
          ) : (
            assignments.map((a) => (
              <p key={a.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span><strong>{a.title}</strong>（{(getLesson(a.lesson_id) || {}).title || ""}）　截止：{a.due_date || "未設定"}</span>
                {isAdmin && (
                  <button type="button" onClick={() => void deleteAssignment(a)}
                    disabled={busyKey === `del-assignment-${a.id}`}
                    aria-label={`刪除作業：${a.title}`}
                    className="min-h-11 rounded-lg px-2 text-destructive hover:underline disabled:opacity-50">
                    {busyKey === `del-assignment-${a.id}` ? "刪除中…" : "刪除作業"}
                  </button>
                )}
              </p>
            ))
          )}
        </section>
      )}

      {tab === "grading" && (
        <section className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">批改繳交</h2>
          <div className="flex flex-wrap items-center gap-2">
            <SearchField id="grading-search" label="搜尋繳交" placeholder="搜尋學員或作業標題"
              value={gradingQuery} onChange={(v) => { setGradingQuery(v); setVisibleGrading(20); }} />
            <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="批改狀態篩選" onKeyDown={radioGroupKeyDown}>
            {([["ungraded", "待批改"], ["graded", "已批改"], ["all", "全部"]] as const).map(([id, label], idIdx, arr) => (
              <button key={id} type="button" role="radio" aria-checked={gradingFilter === id}
                tabIndex={radioTabIndex(idIdx, arr.findIndex(([x]) => x === gradingFilter))}
                onClick={() => { setGradingFilter(id); setVisibleGrading(20); }}
                className={`min-h-11 rounded-xl px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${gradingFilter === id ? "bg-blue-600 font-medium text-white" : "border"}`}>
                {label}
              </button>
            ))}
            </div>
          </div>
          {visibleSubmissions.length === 0 ? (
            <EmptyState
              title={gradingQuery || gradingFilter !== "all" ? "沒有符合條件的繳交" : "目前沒有繳交"}
              hint={gradingFilter === "ungraded" && !gradingQuery ? "待批改都處理完了，切到「已批改」可回顧分數與評語。" : "學員繳交後會出現在這裡，預設先顯示待批改。"}
              action={gradingQuery ? (
                <button type="button" onClick={() => setGradingQuery("")}
                  className="mt-2 min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">清除搜尋</button>
              ) : undefined}
            />
          ) : (
            <>
            {visibleSubmissions.slice(0, visibleGrading).map((s) => {
              const a = assignments.find((x) => x.id === s.assignment_id);
              const p = profiles.find((x) => x.id === s.profile_id);
              const g = grades[s.id] || { score: s.score != null ? String(s.score) : "", comment: s.comment || "" };
              return (
                <div key={s.id} className="space-y-2 rounded-2xl border p-4">
                  <h3 className="font-bold">{a ? a.title : s.assignment_id}</h3>
                  <p className="text-sm text-muted-foreground">
                    繳交者：{p ? p.name : s.profile_id}　時間：<DateTime value={s.created_at} withTime />
                    {s.score != null ? `　已批改：${s.score} 分` : "　待批改"}
                  </p>
                  <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-sm">{s.content}</pre>
                  <label className="block text-sm font-medium">
                    分數（0–100）
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      value={g.score}
                      onChange={(e) => setGrades((prev) => ({ ...prev, [s.id]: { ...g, score: e.target.value } }))}
                      className="mt-1 w-32 rounded-lg border px-3 py-2 text-base md:text-sm font-normal"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    評語
                    <input
                      type="text"
                      value={g.comment}
                      onChange={(e) => setGrades((prev) => ({ ...prev, [s.id]: { ...g, comment: e.target.value } }))}
                      className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal"
                    />
                  </label>
                  {isAdmin && (
                    <button type="button" onClick={() => void deleteSubmission(s)}
                      disabled={busyKey === `del-submission-${s.id}`}
                      aria-label={`刪除繳交（管理員）：${p ? p.name : s.profile_id}${a ? `・${a.title}` : ""}`}
                      className="min-h-11 rounded-lg px-2 text-sm text-destructive hover:underline disabled:opacity-50">
                      {busyKey === `del-submission-${s.id}` ? "刪除中…" : "刪除繳交（管理員）"}
                    </button>
                  )}
                  {s.profile_id === profile?.id ? (
                    <p className="text-sm text-muted-foreground">這是你的繳交，請由其他幹部或管理員批改。</p>
                  ) : (
                    <button type="button" onClick={() => grade(s.id)} disabled={busyKey === `grade-${s.id}`}
                      aria-label={`儲存批改：${p ? p.name : s.profile_id}`}
                      className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                      {busyKey === `grade-${s.id}` ? "儲存中…" : "儲存批改"}
                    </button>
                  )}
                </div>
              );
            })}
            <ShowMore shown={visibleGrading} total={visibleSubmissions.length} unit="件繳交"
              onMore={() => setVisibleGrading((v) => v + 20)} />
            </>
          )}
        </section>
      )}

      {tab === "accounts" && isAdmin && (
        <section className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">帳號管理</h2>
          <p className="text-sm text-muted-foreground">角色由管理者指派：學員建立帳號時不能自選角色。第一個帳號為初始管理者。</p>
          {roleError && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950">{roleError}</p>}
          <SearchField id="teach-acct-search" label="搜尋帳號" placeholder="搜尋姓名或 Email"
            value={memberQuery} onChange={setMemberQuery} />
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="帳號管理表（可左右捲動）">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <caption className="sr-only">帳號管理表</caption>
            <thead>
              <tr>
                <th scope="col" className="border px-2 py-2 text-left">姓名</th>
                <th scope="col" className="border px-2 py-2 text-left">Email</th>
                <th scope="col" className="border px-2 py-2 text-left">角色</th>
                <th scope="col" className="border px-2 py-2 text-left">操作</th>
              </tr>
            </thead>
            <tbody>
              {visibleProfiles.length === 0 && (
                <tr><td colSpan={4} className="border px-2 py-3">沒有符合搜尋的帳號，清除搜尋可看全部。</td></tr>
              )}
              {visibleProfiles.map((p) => (
                <tr key={p.id}>
                  <td className="border px-2 py-1">{p.name}</td>
                  <td className="border px-2 py-1">{p.email}</td>
                  <td className="border px-2 py-1">{p.role === "admin" ? "管理者" : "學員"}</td>
                  <td className="border px-2 py-1">
                    {p.id === profile?.id ? (
                      "（你自己）"
                    ) : (
                      <button type="button" disabled={busyKey === `role-${p.id}`}
                        aria-label={`將 ${p.name} 改為${p.role === "admin" ? "學員" : "管理者"}`}
                        onClick={() => changeRole(p, p.role === "admin" ? "student" : "admin")}
                        className="min-h-11 rounded-lg border px-3 py-1 text-sm disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {busyKey === `role-${p.id}` ? "處理中…" : `改為${p.role === "admin" ? "學員" : "管理者"}`}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      )}

      {tab === "permissions" && <PermissionsOverview />}
      {tab === "settings" && isAdmin && (
        <section className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">環境設定</h2>
          <label className="block text-sm font-medium">
            WPILib 版本
            <input type="text" value={wpilib} onChange={(e) => setWpilib(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
          </label>
          <label className="block text-sm font-medium">
            Java 版本
            <input type="text" value={java} onChange={(e) => setJava(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
          </label>
          <label className="block text-sm font-medium">
            輪子直徑（公尺）
            <input type="number" inputMode="decimal" step={0.01} value={wheel} onChange={(e) => setWheel(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
          </label>
          <label className="block text-sm font-medium">
            齒輪比
            <input type="number" inputMode="decimal" step={0.1} value={gear} onChange={(e) => setGear(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
          </label>
          <label className="block text-sm font-medium">
            飛輪最高轉速（RPM）
            <input type="number" inputMode="numeric" step={100} value={maxRpm} onChange={(e) => setMaxRpm(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
          </label>
          <button type="button" onClick={saveSettings} disabled={busyKey === "settings"}
            className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
            {busyKey === "settings" ? "儲存中…" : "儲存環境設定"}
          </button>
          <p className="text-sm text-muted-foreground">目前設定：WPILib {settings.wpilibVersion || "—"} · Java {settings.javaVersion || "—"} · 輪徑 {settings.wheelDiameterMeters || "—"} m · 齒比 {settings.gearRatio || "—"} · 最高轉速 {settings.maxRpm || "—"} RPM</p>
        </section>
      )}
    </div>
  );
}

// ---- 程式主線：全班總覽 → 學員逐課明細 → 程式碼唯讀檢視 ----
// 統一 41 課（24 綜合＋17 觀念，2026-12-20／21）：資料來自
// GET /api/admin/robot-overview 與 /api/admin/robot-student/:id
// （admin 或 officer 可讀）。完成定義：綜合課驗收通過、觀念課小關卡全過；
// 匯出狀態依 WPILib 19 課 passed_code 覆蓋（未滿可先匯出骨架版）。

interface RobotLessonMeta {
  id: string;
  kind: "concept" | "comprehensive";
  number: number;
  title: string;
}

interface RobotOverviewStudent {
  profileId: string;
  name: string;
  role: string;
  teamRole: string | null;
  completedLessons: number;
  totalLessons: number;
  percent: number;
  completedLessonIds: string[];
  conceptCompleted: number;
  conceptTotal: number;
  comprehensivePassed: number;
  comprehensiveTotal: number;
  currentLessonId: string | null;
  currentLesson: RobotLessonMeta | null;
  attemptedLessons: number;
  status: "not-started" | "in-progress" | "completed";
  passedCodeCount: number;
  exportReadyCount: number;
  exportTotal: number;
  exportComplete: boolean;
  exportStatus: "complete" | "partial" | "none";
  lastActivity: string | null;
  ojAc: number;
}

interface MiniChallengeRecord {
  index: number;
  title: string;
  kind: string;
  passed: boolean;
  attempts: number;
  wrongAttempts: Array<{ answer: string; attemptNo: number; at: string }>;
  lastCorrect: { answer: string; attemptNo: number; at: string } | null;
}

interface RobotStudentLesson {
  lessonId: string;
  number: number;
  title: string;
  kind: "concept" | "comprehensive";
  status: "passed" | "attempted" | "not-started";
  passed: boolean;
  attempts: number | null;
  miniDone: number | null;
  miniTotal: number | null;
  quizScore: number | null;
  hasPassedCode: boolean;
  metrics: Record<string, number> | null;
  updatedAt: string | null;
  code: string | null;
  passedCode: string | null;
  miniChallenges?: MiniChallengeRecord[];
}

const ROBOT_STATUS_LABEL: Record<RobotStudentLesson["status"], string> = {
  passed: "已完成",
  attempted: "進行中",
  "not-started": "未開始",
};

const STALE_DAYS = 14;

function isStaleStudent(s: RobotOverviewStudent): boolean {
  if (s.status !== "in-progress") return false;
  if (!s.lastActivity) return true;
  const t = Date.parse(s.lastActivity);
  return Number.isNaN(t) || Date.now() - t > STALE_DAYS * 24 * 60 * 60 * 1000;
}

type RobotFilter = "all" | "not-started" | "in-progress" | "completed" | "stale";
const ROBOT_FILTERS: Array<{ id: RobotFilter; label: string }> = [
  { id: "all", label: "全部" },
  { id: "not-started", label: "未開始" },
  { id: "in-progress", label: "進行中" },
  { id: "completed", label: "已完成" },
  { id: "stale", label: `久未活動（${STALE_DAYS} 天）` },
];

function RobotCourseAdmin() {
  const [students, setStudents] = useState<RobotOverviewStudent[]>([]);
  const [lessonMeta, setLessonMeta] = useState<RobotLessonMeta[]>([]);
  const [totalLessons, setTotalLessons] = useState(LESSONS.length);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<RobotOverviewStudent | null>(null);
  const [detail, setDetail] = useState<RobotStudentLesson[] | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [viewingCode, setViewingCode] = useState<RobotStudentLesson | null>(null);
  const [expandedMini, setExpandedMini] = useState<string | null>(null);
  const [ojTotalProblems, setOjTotalProblems] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<RobotFilter>("all");
  const [sortKey, setSortKey] = useState<"completed" | "name" | "lastActivity" | "current" | "ojAc">("completed");
  const [sortAsc, setSortAsc] = useState(false);

  const loadOverview = useCallback(() => {
    setLoading(true);
    setError("");
    apiGet("/api/admin/robot-overview")
      .then((data) => {
        const d = data as {
          students?: RobotOverviewStudent[];
          totalLessons?: number;
          lessons?: RobotLessonMeta[];
        };
        setStudents(d.students || []);
        if (d.totalLessons) setTotalLessons(d.totalLessons);
        if (Array.isArray(d.lessons) && d.lessons.length) setLessonMeta(d.lessons);
      })
      .catch((err: Error) => {
        setError(err.message || "讀取程式主線總覽失敗。");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadOverview();
    apiGet("/api/oj/admin-summary")
      .then((data) => {
        const d = data as { totalProblems?: number };
        if (!cancelled && d.totalProblems) setOjTotalProblems(d.totalProblems);
      })
      .catch(() => {
        // 拿不到 OJ 總題數就不顯示分母，不擋總覽。
      });
    return () => {
      cancelled = true;
    };
  }, [loadOverview]);

  const openStudent = async (student: RobotOverviewStudent) => {
    setSelected(student);
    setDetail(null);
    setViewingCode(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const data = (await apiGet(
        `/api/admin/robot-student/${encodeURIComponent(student.profileId)}`,
      )) as { lessons?: RobotStudentLesson[] };
      setDetail(data.lessons || []);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "讀取學員明細失敗。");
    } finally {
      setDetailLoading(false);
    }
  };

  // 課程清單以 Worker 回傳為準（與彙總同源）；舊版 API 無清單時退回前端 LESSONS。
  const meta: RobotLessonMeta[] = lessonMeta.length
    ? lessonMeta
    : LESSONS.map((l) => ({
        id: l.id,
        kind: l.kind === "concept" ? "concept" : "comprehensive",
        number: l.number,
        title: l.title,
      }));
  const metaById = new Map(meta.map((l) => [l.id, l]));
  const lessonLabel = (lessonId: string | null) => {
    if (!lessonId) return "全部完成";
    const lesson = metaById.get(lessonId) || getLesson(lessonId);
    return lesson ? `第 ${lesson.number} 課：${lesson.title}` : lessonId;
  };
  const kindLabel = (kind: string) => (kind === "concept" ? "觀念" : "綜合");
  const exportLabel = (s: RobotOverviewStudent) =>
    s.exportComplete
      ? `${s.exportReadyCount} / ${s.exportTotal} 完整可匯出`
      : s.exportReadyCount > 0
        ? `${s.exportReadyCount} / ${s.exportTotal} 可先匯出（缺課骨架）`
        : `0 / ${s.exportTotal} 尚無通過程式`;

  const filterCounts: Record<RobotFilter, number> = {
    all: students.length,
    "not-started": students.filter((s) => s.status === "not-started").length,
    "in-progress": students.filter((s) => s.status === "in-progress").length,
    completed: students.filter((s) => s.status === "completed").length,
    stale: students.filter(isStaleStudent).length,
  };
  const visibleStudents = students
    .filter((st) => matchesQuery(search, [st.name]))
    .filter((st) =>
      filter === "all" ? true : filter === "stale" ? isStaleStudent(st) : st.status === filter)
    .slice()
    .sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name, "zh-Hant");
      else if (sortKey === "completed") cmp = a.completedLessons - b.completedLessons;
      else if (sortKey === "ojAc") cmp = a.ojAc - b.ojAc;
      else if (sortKey === "current")
        cmp = (a.currentLesson?.number ?? Number.MAX_SAFE_INTEGER) -
          (b.currentLesson?.number ?? Number.MAX_SAFE_INTEGER);
      else cmp = (a.lastActivity || "").localeCompare(b.lastActivity || "");
      return sortAsc ? cmp : -cmp;
    });

  const lessonPassRates = meta.map((lesson) => {
    const passed = students.filter((st) =>
      (st.completedLessonIds || []).includes(lesson.id),
    ).length;
    return {
      lesson,
      passed,
      total: students.length,
      pct: students.length ? Math.round((passed / students.length) * 100) : 0,
    };
  });

  const exportCsv = () => {
    const esc = (v: string | number) => {
      let text = String(v);
      // CSV injection 防護：以 = + - @ | % 開頭（前置空白亦然）的姓名等
      // 欄位加單引號，避免被當公式。
      if (/^\s*[=+\-@|%]/.test(text)) text = "'" + text;
      return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    };
    const header = [
      "姓名", "角色", "狀態", "完成課數", "總課數", "完成百分比",
      "觀念課完成", "觀念課總數", "綜合課通過", "綜合課總數",
      "卡在哪課", "最近活動", "匯出覆蓋課數", "匯出總課數", "匯出狀態",
      "OJ AC", "OJ 總題數",
      ...meta.map((l) => `第${l.number}課 ${l.title}（${kindLabel(l.kind)}）`),
    ];
    const rows = visibleStudents.map((st) => [
      st.name,
      st.role === "admin" ? "管理者" : st.teamRole === "officer" ? "幹部" : "學員",
      st.status === "completed" ? "已完成" : st.status === "in-progress" ? "進行中" : "未開始",
      st.completedLessons,
      totalLessons,
      `${st.percent}%`,
      st.conceptCompleted,
      st.conceptTotal,
      st.comprehensivePassed,
      st.comprehensiveTotal,
      lessonLabel(st.currentLessonId),
      st.lastActivity ? formatDateTime(st.lastActivity) : "",
      st.exportReadyCount,
      st.exportTotal,
      exportLabel(st),
      st.ojAc,
      ojTotalProblems ?? "",
      ...meta.map((l) => ((st.completedLessonIds || []).includes(l.id) ? "已完成" : "")),
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "robot-course-progress.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="space-y-4 rounded-2xl border p-4">
      <div>
        <h2 className="text-lg font-bold">程式主線全班總覽</h2>
        <p className="text-sm text-muted-foreground">
          共 {totalLessons} 課（觀念 {meta.filter((l) => l.kind === "concept").length}＋
          綜合 {meta.filter((l) => l.kind !== "concept").length}）。
          點學員姓名看逐課明細與程式碼。
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="學員狀態篩選" onKeyDown={radioGroupKeyDown}>
        {ROBOT_FILTERS.map((f, fIdx, arr) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={filter === f.id}
            tabIndex={radioTabIndex(fIdx, arr.findIndex((x) => x.id === filter))}
            onClick={() => setFilter(f.id)}
            className={`min-h-11 rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${filter === f.id ? "bg-blue-600 font-medium text-white" : "border"}`}
          >
            {f.label}（{filterCounts[f.id]}）
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="robot-search" label="搜尋學員" placeholder="搜尋學員姓名"
          value={search} onChange={setSearch} />
        <label className="text-sm">
          排序
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as typeof sortKey)}
            className="ml-1 min-h-11 rounded-lg border px-2 py-2 text-base md:text-sm"
          >
            <option value="completed">完成課數</option>
            <option value="name">姓名</option>
            <option value="current">卡在哪課</option>
            <option value="lastActivity">最近活動</option>
            <option value="ojAc">OJ AC</option>
          </select>
        </label>
        <button
          type="button"
          aria-label={`目前${sortAsc ? "升冪" : "降冪"}，切換排序方向`}
          onClick={() => setSortAsc((v) => !v)}
          className="min-h-11 rounded-xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {sortAsc ? "升冪 ↑" : "降冪 ↓"}
        </button>
        <button
          type="button"
          onClick={exportCsv}
          disabled={visibleStudents.length === 0}
          className="min-h-11 rounded-xl border px-3 py-2 text-sm disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          匯出 CSV（目前篩選）
        </button>
        <span className="text-xs text-muted-foreground">
          顯示 {visibleStudents.length} / {students.length} 人
        </span>
      </div>
      {loading && <p role="status" aria-busy="true" className="text-sm text-muted-foreground">載入中…</p>}
      {error && <LoadError message={error} onRetry={loadOverview} />}
      {!loading && !error && (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="程式主線全班總覽表（可左右捲動）">
          <table className="w-full min-w-[880px] border-collapse text-sm">
            <caption className="sr-only">程式主線全班總覽表</caption>
            <thead>
              <tr>
                <th scope="col" className="border px-2 py-2 text-left">學員</th>
                <th scope="col" className="border px-2 py-2 text-left">完成</th>
                <th scope="col" className="border px-2 py-2 text-left">觀念／綜合</th>
                <th scope="col" className="border px-2 py-2 text-left">卡在哪課</th>
                <th scope="col" className="border px-2 py-2 text-left">最近活動</th>
                <th scope="col" className="border px-2 py-2 text-left">匯出</th>
                <th scope="col" className="border px-2 py-2 text-left">OJ AC</th>
              </tr>
            </thead>
            <tbody>
              {visibleStudents.length === 0 && (
                <tr>
                  <td colSpan={7} className="border px-2 py-3">
                    {students.length === 0
                      ? "尚無學員資料。"
                      : "沒有符合搜尋／篩選的學員，清除搜尋或切回「全部」可看全部。"}
                  </td>
                </tr>
              )}
              {visibleStudents.map((s) => (
                <tr key={s.profileId} className={selected?.profileId === s.profileId ? "bg-blue-50 dark:bg-blue-950" : ""}>
                  <td className="border px-2 py-1">
                    <button
                      type="button"
                      aria-label={`查看 ${s.name} 的逐課明細`}
                      onClick={() => openStudent(s)}
                      className="min-h-11 rounded-lg font-medium text-blue-600 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {s.name}
                    </button>
                    {s.role === "admin" && (
                      <span className="ml-2 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        管理者
                      </span>
                    )}
                    {s.teamRole === "officer" && (
                      <span className="ml-2 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        幹部
                      </span>
                    )}
                    {isStaleStudent(s) && (
                      <span className="ml-2 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        久未活動
                      </span>
                    )}
                  </td>
                  <td className="border px-2 py-1">
                    <span className="font-medium">{s.completedLessons} / {totalLessons}（{s.percent}%）</span>
                    <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
                      <div className="h-full rounded-full bg-green-600" style={{ width: `${s.percent}%` }} />
                    </div>
                  </td>
                  <td className="border px-2 py-1">
                    觀念 {s.conceptCompleted}/{s.conceptTotal}・綜合 {s.comprehensivePassed}/{s.comprehensiveTotal}
                  </td>
                  <td className="border px-2 py-1">
                    {s.currentLesson ? (
                      <>
                        {lessonLabel(s.currentLessonId)}
                        <span className="ml-1 whitespace-nowrap rounded-full bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {kindLabel(s.currentLesson.kind)}
                        </span>
                      </>
                    ) : (
                      "全部完成"
                    )}
                  </td>
                  <td className="border px-2 py-1"><DateTime value={s.lastActivity}>{formatDateTime(s.lastActivity)}</DateTime></td>
                  <td className="border px-2 py-1">{exportLabel(s)}</td>
                  <td className="border px-2 py-1">
                    {s.ojAc}
                    {ojTotalProblems != null ? ` / ${ojTotalProblems}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && students.length > 0 && (
        <div className="space-y-2 rounded-2xl border p-4">
          <h3 className="font-bold">逐課全班完成率（共 {students.length} 人、{meta.length} 課）</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {lessonPassRates.map(({ lesson, passed, total, pct }) => (
              <div key={lesson.id} className="rounded-xl border p-2 text-sm">
                <p className="font-medium">
                  第 {lesson.number} 課：{lesson.title}
                  <span className="ml-1 whitespace-nowrap rounded-full bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {kindLabel(lesson.kind)}
                  </span>
                </p>
                <p className="mt-0.5 text-muted-foreground">
                  {passed} / {total} 人完成（{pct}%）
                </p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
                  <div className="h-full rounded-full bg-green-600" style={{ width: `${pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {selected && (
        <div className="space-y-3 rounded-2xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">
              {selected.name} 的逐課明細（完成 {selected.completedLessons} / {totalLessons} 課，
              觀念 {selected.conceptCompleted}/{selected.conceptTotal}・
              綜合 {selected.comprehensivePassed}/{selected.comprehensiveTotal}）
            </h3>
            <button type="button"
              onClick={() => {
                setSelected(null);
                setDetail(null);
                setViewingCode(null);
              }}
              className="min-h-11 rounded-xl border px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              關閉明細
            </button>
          </div>
          {detailLoading && <p role="status" aria-busy="true" className="text-sm text-muted-foreground">明細載入中…</p>}
          {detailError && <p role="alert" className="text-sm text-red-600">明細載入失敗：{detailError}。請再點一次學員姓名重試。</p>}
          {detail && (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${selected.name} 的逐課明細表（可左右捲動）`}>
              <table className="w-full min-w-[820px] border-collapse text-sm">
              <caption className="sr-only">{selected.name} 的逐課明細表</caption>
                <thead>
                  <tr>
                    <th scope="col" className="border px-2 py-2 text-left">課程</th>
                    <th scope="col" className="border px-2 py-2 text-left">狀態</th>
                    <th scope="col" className="border px-2 py-2 text-left">小關卡</th>
                    <th scope="col" className="border px-2 py-2 text-left">嘗試次數</th>
                    <th scope="col" className="border px-2 py-2 text-left">表現</th>
                    <th scope="col" className="border px-2 py-2 text-left">最後活動</th>
                    <th scope="col" className="border px-2 py-2 text-left">程式碼</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.map((row) => (
                    <Fragment key={row.lessonId}>
                    <tr className={viewingCode?.lessonId === row.lessonId ? "bg-blue-50 dark:bg-blue-950" : ""}>
                      <td className="border px-2 py-1">
                        第 {row.number} 課：{row.title}
                        <span className="ml-1 whitespace-nowrap rounded-full bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {kindLabel(row.kind)}
                        </span>
                      </td>
                      <td className="border px-2 py-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs ${
                            row.status === "passed"
                              ? "bg-green-100 font-bold text-green-800 dark:bg-green-950 dark:text-green-300"
                              : row.status === "attempted"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {ROBOT_STATUS_LABEL[row.status]}
                        </span>
                      </td>
                      <td className="border px-2 py-1">
                        <div>
                          {row.miniDone != null && row.miniTotal != null
                            ? `${row.miniDone} / ${row.miniTotal}`
                            : "—（未記錄）"}
                        </div>
                        <button
                          type="button"
                          aria-expanded={expandedMini === row.lessonId}
                          aria-label={`小關卡作答紀錄：${lessonLabel(row.lessonId)}`}
                          onClick={() =>
                            setExpandedMini(expandedMini === row.lessonId ? null : row.lessonId)
                          }
                          className="mt-1 min-h-11 rounded-lg border px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {expandedMini === row.lessonId ? "收起紀錄" : "作答紀錄"}
                        </button>
                      </td>
                      <td className="border px-2 py-1">{row.attempts ?? "—"}</td>
                      <td className="border px-2 py-1">{formatMetrics(row.metrics)}</td>
                      <td className="border px-2 py-1"><DateTime value={row.updatedAt}>{formatDateTime(row.updatedAt)}</DateTime></td>
                      <td className="border px-2 py-1">
                        {row.code || row.passedCode ? (
                          <button
                            type="button"
                            aria-label={`檢視程式碼：${lessonLabel(row.lessonId)}`}
                            onClick={() => setViewingCode(row)}
                            className="min-h-11 rounded-lg border px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            檢視程式碼{row.hasPassedCode ? "（含通過版）" : ""}
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                    {expandedMini === row.lessonId && (
                      <tr>
                        <td colSpan={7} className="border bg-slate-50 px-3 py-3 dark:bg-slate-900">
                          {row.miniChallenges && row.miniChallenges.length > 0 ? (
                            <ol className="space-y-3">
                              {row.miniChallenges.map((ch) => (
                                <li key={ch.index} className="rounded-xl border bg-background p-3">
                                  <p className="font-medium">
                                    小關卡 {ch.index + 1}：{ch.title || "（無標題）"}{" "}
                                    <span className={ch.passed
                                      ? "font-bold text-green-700 dark:text-green-400"
                                      : "font-bold text-amber-700 dark:text-amber-400"}>
                                      {ch.passed ? "已通過 ✓" : "尚未通過"}
                                    </span>
                                    <span className="ml-2 text-xs text-muted-foreground">
                                      嘗試 {ch.attempts} 次
                                      {ch.wrongAttempts.length > 0 &&
                                        `（答錯 ${ch.wrongAttempts.length} 次）`}
                                    </span>
                                  </p>
                                  {ch.wrongAttempts.length > 0 && (
                                    <ul className="mt-2 space-y-1 text-sm">
                                      {ch.wrongAttempts.map((w) => (
                                        <li key={w.attemptNo} className="rounded-lg bg-amber-50 px-2 py-1 dark:bg-amber-950">
                                          <span className="text-xs text-muted-foreground">
                                            第 {w.attemptNo} 次・
                                            <DateTime value={w.at}>{formatDateTime(w.at)}</DateTime>
                                            ・答錯：
                                          </span>
                                          <span className="whitespace-pre-wrap break-words">{w.answer || "（空白）"}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  {ch.lastCorrect && (
                                    <p className="mt-2 rounded-lg bg-green-50 px-2 py-1 text-sm dark:bg-green-950">
                                      <span className="text-xs text-muted-foreground">
                                        第 {ch.lastCorrect.attemptNo} 次・
                                        <DateTime value={ch.lastCorrect.at}>
                                          {formatDateTime(ch.lastCorrect.at)}
                                        </DateTime>
                                        ・答對：
                                      </span>
                                      <span className="whitespace-pre-wrap break-words">
                                        {ch.lastCorrect.answer || "（空白）"}
                                      </span>
                                    </p>
                                  )}
                                </li>
                              ))}
                            </ol>
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              這課尚無小關卡作答紀錄（功能上線前的作答未記錄，不補造）。
                              學員之後作答會即時出現在這裡。
                            </p>
                          )}
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {viewingCode && (
            <div className="space-y-3 rounded-xl border p-3">
              <h4 className="font-bold">{lessonLabel(viewingCode.lessonId)} 程式碼（唯讀）</h4>
              {viewingCode.passedCode && (
                <div>
                  <p className="text-sm font-medium text-green-700 dark:text-green-400">通過驗收版（passedCode）</p>
                  <pre tabIndex={0} role="group" aria-label="通過驗收版程式碼（可捲動）" className="mt-1 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
                    {viewingCode.passedCode}
                  </pre>
                </div>
              )}
              {viewingCode.code && viewingCode.code !== viewingCode.passedCode && (
                <div>
                  <p className="text-sm font-medium">最新嘗試版（code）</p>
                  <pre tabIndex={0} role="group" aria-label="最新嘗試版程式碼（可捲動）" className="mt-1 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
                    {viewingCode.code}
                  </pre>
                </div>
              )}
              {!viewingCode.code && !viewingCode.passedCode && (
                <p className="text-sm text-muted-foreground">這課尚無保存的程式碼。</p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// 權限總覽（唯讀）：資料來自 lib/permission-matrix，與 docs/權限矩陣.md 共用定義。
function PermissionsOverview() {
  const groups = [...new Set(PERMISSION_MATRIX.map((r) => r.group))];
  return (
    <section className="space-y-4 rounded-2xl border p-4">
      <div>
        <h2 className="text-lg font-bold">權限總覽（唯讀）</h2>
        <p className="text-sm text-muted-foreground">
          各角色可用功能一覽，後端 API 同步把關；完整說明見 docs/權限矩陣.md。
        </p>
      </div>
      {groups.map((group) => (
        <div key={group} className="space-y-2">
          <h3 className="font-bold">{group}</h3>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${group}權限總覽表（可左右捲動）`}>
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <caption className="sr-only">{group}權限總覽表</caption>
              <thead>
                <tr>
                  <th scope="col" className="border px-2 py-2 text-left">功能</th>
                  <th scope="col" className="border px-2 py-2 text-left">未登入</th>
                  <th scope="col" className="border px-2 py-2 text-left">一般學員</th>
                  <th scope="col" className="border px-2 py-2 text-left">幹部</th>
                  <th scope="col" className="border px-2 py-2 text-left">管理員</th>
                  <th scope="col" className="border px-2 py-2 text-left">說明</th>
                </tr>
              </thead>
              <tbody>
                {PERMISSION_MATRIX.filter((r) => r.group === group).map((r) => (
                  <tr key={r.feature}>
                    <td className="border px-2 py-1">{r.feature}</td>
                    <td className="border px-2 py-1">{r.guest}</td>
                    <td className="border px-2 py-1">{r.student}</td>
                    <td className="border px-2 py-1">{r.officer}</td>
                    <td className="border px-2 py-1">{r.admin}</td>
                    <td className="border px-2 py-1 text-muted-foreground">{r.note || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {PERMISSION_NOTES.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
}
