// 課程作業（對照 A 的 view-assignments / renderAssignments）：列表、繳交、管理者建立作業。
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LESSONS, getLesson } from "../../data/robot-course";
import { apiGet, apiPost } from "../../lib/api";
import { useProfile } from "../../context/ProfileContext";
import { EmptyState, LoadError } from "../../components/page-header";
import { SUBMIT_SHORTCUT_HINT, submitShortcutHandler } from "../../lib/submit-shortcut";

function uid(): string {
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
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

export default function LearnAssignments() {
  const { profile, canModerate } = useProfile();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [contents, setContents] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [lessonId, setLessonId] = useState(LESSONS[0]?.id || "");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [a, s] = await Promise.all([apiGet("/api/assignments"), apiGet("/api/submissions")]);
      setAssignments((a as { assignments?: AssignmentRow[] }).assignments || (Array.isArray(a) ? (a as AssignmentRow[]) : []));
      setSubmissions((s as { submissions?: SubmissionRow[] }).submissions || (Array.isArray(s) ? (s as SubmissionRow[]) : []));
    } catch (err) {
      setError(err instanceof Error ? err.message : "讀取作業失敗。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (assignmentId: string) => {
    if (!profile) {
      setNotice("請先建立帳號再繳交作業。");
      return;
    }
    const content = (contents[assignmentId] || "").trim();
    if (!content) {
      setNotice("請先填寫繳交內容。");
      return;
    }
    try {
      await apiPost("/api/submissions", {
        id: uid(),
        assignmentId,
        profileId: profile.id,
        content,
        createdAt: new Date().toISOString(),
      });
      setNotice("已繳交。");
      setContents((prev) => ({ ...prev, [assignmentId]: "" }));
      await load();
    } catch (err) {
      setNotice("繳交失敗：" + (err instanceof Error ? err.message : "未知錯誤"));
    }
  };

  const createAssignment = async () => {
    if (!title.trim()) {
      setNotice("請填寫作業標題。");
      return;
    }
    if (!profile) {
      setNotice("請先建立帳號。");
      return;
    }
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
      setNotice("已建立作業。");
      await load();
    } catch (err) {
      setNotice("建立作業失敗：" + (err instanceof Error ? err.message : "未知錯誤"));
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold">課程作業</h1>
        <p className="text-sm text-muted-foreground">幹部出題後會出現在這裡，學員可以繳交程式碼或文字說明，幹部會批改分數與評語。</p>
      </div>

      {!profile && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          請先建立帳號再繳交作業。
          <Link to="/account" className="ml-2 font-medium text-blue-600 underline">
            前往建立帳號
          </Link>
        </div>
      )}
      {error && <LoadError message={error} onRetry={() => void load()} />}
      {loading && <p role="status" aria-busy="true" className="text-sm text-muted-foreground">作業載入中…</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}

      {canModerate && (
        <section className="space-y-3 rounded-2xl border p-4">
          <h2 className="text-lg font-bold">建立作業（幹部）</h2>
          <label className="block text-sm font-medium">
            作業標題
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：寫出飛輪 PID 控制器" className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
          </label>
          <label className="block text-sm font-medium">
            對應課程
            <select value={lessonId} onChange={(e) => setLessonId(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-sm font-normal">
              {LESSONS.map((l) => (
                <option key={l.id} value={l.id}>
                  第 {l.number} 堂：{l.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            作業說明
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="寫清楚要完成什麼、繳交格式與截止時間。" className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
          </label>
          <label className="block text-sm font-medium">
            截止日期
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-1 rounded-lg border px-3 py-2 text-sm font-normal" />
          </label>
          <button type="button" onClick={createAssignment} className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            建立作業
          </button>
        </section>
      )}

      {loading || error ? null : assignments.length === 0 ? (
        <EmptyState title="目前還沒有作業" hint="幹部出作業後會出現在這裡；幹部可以在教學管理或上方「建立作業」出題。" />
      ) : (
        <div className="space-y-4">
          {assignments.map((a) => {
            const mine = submissions.filter((s) => s.assignment_id === a.id && profile && s.profile_id === profile.id);
            const graded = mine.find((s) => s.score != null);
            return (
              <div key={a.id} className="space-y-2 rounded-2xl border p-4">
                <h2 className="font-bold">{a.title}</h2>
                <p className="text-sm">{a.description || ""}</p>
                <p className="text-sm text-muted-foreground">
                  對應課程：{(getLesson(a.lesson_id) || {}).title || a.lesson_id}　截止：{a.due_date || "未設定"}
                </p>
                {graded && (
                  <p className="text-sm">
                    已批改：{graded.score} 分　評語：{graded.comment || ""}
                  </p>
                )}
                {mine.length > 0 && !graded && <p className="text-sm text-muted-foreground">已繳交 {mine.length} 件，等待批改。</p>}
                <label className="block text-sm font-medium">
                  繳交內容（程式碼或文字說明）
                  <textarea
                    rows={4}
                    value={contents[a.id] || ""}
                    onChange={(e) => setContents((prev) => ({ ...prev, [a.id]: e.target.value }))}
                    onKeyDown={submitShortcutHandler(() => void submit(a.id))}
                    spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" placeholder="貼上你的程式碼或寫下做法…"
                    className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-sm font-normal"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => submit(a.id)} className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
                    繳交作業
                  </button>
                  <span className="text-xs text-muted-foreground">在繳交內容框內 {SUBMIT_SHORTCUT_HINT}。</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
