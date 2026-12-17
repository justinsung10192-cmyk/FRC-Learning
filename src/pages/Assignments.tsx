import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { copyText } from "@/lib/clipboard";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CalendarDays,
  ClipboardList,
  Copy,
  ExternalLink,
  FileCode,
  FolderGit2,
  GitBranch,
  Github,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Settings2,
  Trash2,
  Upload,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { useUserRole } from "@/hooks/use-user-role";
import { EmptyState, LoadError, LoadingState, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { NewWindowHint } from "@/components/external-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiGet, apiPost, apiPut, asArray } from "@/lib/api";
import {
  startFileUpload,
  type FileUploadHandle,
  type FileUploadResult,
  type UploadProgress,
} from "@/lib/file-upload";
import { ServerFileImage, signFileRef } from "@/components/server-file-link";
import { UploadProgressView } from "@/components/upload-progress";
import { DateTime } from "@/components/date-time";
import { SUBMIT_SHORTCUT_HINT, submitShortcutHandler } from "@/lib/submit-shortcut";
import {
  fetchFileBlobUrl,
  fetchFileText,
  githubFileUrl,
  isImageFile,
  isTextFile,
  listBranches,
  listRepoFiles,
  parseRepo,
  encodedPath,
  type RepoFile,
} from "@/lib/github";
import type { Assignment, Profile, Submission } from "@/lib/types";

const EMPTY_FORM = {
  title: "",
  description: "",
  due_date: "",
  allow_github: true,
  allow_image: true,
  allow_text: true,
};

const EMPTY_SUBMIT = {
  branch: "",
  image: null as File | null,
  text: "",
};

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "發生未知錯誤";
}

// drive_images 欄位沿用：新值 srv:<fileId>（校內伺服器），舊值 Drive id/URL（待遷移）。
function legacyImageLink(value: string | undefined): string | undefined {
  if (!value || value.startsWith("srv:")) return undefined;
  if (/^https?:\/\//.test(value)) return value;
  return `https://drive.google.com/file/d/${encodeURIComponent(value)}/view`;
}

export default function Assignments() {
  const { profile } = useProfile();
  const { canModerate, isAdmin } = useUserRole();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [mySubmissions, setMySubmissions] = useState<Record<string, Submission>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "todo" | "done" | "overdue">("all");
  const [visible, setVisible] = useState(20);
  const [githubRepo, setGithubRepo] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [repoInput, setRepoInput] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);

  const [submitting, setSubmitting] = useState<Assignment | null>(null);
  const [submitForm, setSubmitForm] = useState(EMPTY_SUBMIT);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [feedbackBusyIds, setFeedbackBusyIds] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadHandleRef = useRef<FileUploadHandle | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchesError, setBranchesError] = useState("");

  const [deleting, setDeleting] = useState<{ label: string; path: string; after?: () => void } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [reviewing, setReviewing] = useState<Assignment | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const [previewing, setPreviewing] = useState<Submission | null>(null);
  const [previewFiles, setPreviewFiles] = useState<RepoFile[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  // 離開頁面時釋放預覽圖 blob URL（開新檔/關閉預覽已各自釋放，重複 revoke 無害）。
  useEffect(() => () => {
    if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
  }, [previewImageUrl]);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [fileError, setFileError] = useState("");

  const loadRepo = useCallback(async () => {
    if (!profile) return;
    try {
      const data = await apiGet("/api/app-settings");
      const body = data as { settings?: Record<string, string>; github_repo?: string };
      setGithubRepo(body.settings?.github_repo ?? body.github_repo ?? null);
    } catch {
      // 設定讀不到時不擋作業列表
    }
  }, [profile]);

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      const [assignmentsRes, subsRes] = await Promise.all([
        apiGet("/api/team/assignments"),
        apiGet(`/api/team/submissions?profileId=${encodeURIComponent(profile.id)}`),
      ]);
      setAssignments(asArray<Assignment>(assignmentsRes, "assignments"));
      const map: Record<string, Submission> = {};
      for (const sub of asArray<Submission>(subsRes, "submissions")) map[sub.assignment_id] = sub;
      setMySubmissions(map);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "讀取作業失敗");
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void load();
    void loadRepo();
  }, [load, loadRepo]);

  useEffect(() => {
    if (!submitting?.allow_github) return;
    if (!githubRepo) {
      setBranches([]);
      setBranchesError("管理員尚未設定追蹤儲存庫，無法繳交 GitHub 內容");
      return;
    }
    let cancelled = false;
    setBranchesLoading(true);
    setBranchesError("");
    listBranches(githubRepo)
      .then((list) => {
        if (!cancelled) setBranches(list);
      })
      .catch((err: Error) => {
        if (!cancelled) setBranchesError(err.message);
      })
      .finally(() => {
        if (!cancelled) setBranchesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [submitting, githubRepo]);

  function openCreate() {
    setForm(EMPTY_FORM);
    setCreateOpen(true);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!profile || saving) return;
    setSaving(true);
    try {
      await apiPost("/api/team/assignments", {
        title: form.title.trim(),
        description: form.description.trim() || null,
        // datetime-local 視為台北時間（與後端 parseDueDate 一致），
        // 不依賴裝置時區。
        dueDate: form.due_date
          ? new Date(form.due_date.length === 16 ? `${form.due_date}:00+08:00` : `${form.due_date}+08:00`).toISOString()
          : null,
        allowGithub: form.allow_github,
        allowImage: form.allow_image,
        allowText: form.allow_text,
      });
    } catch (e) {
      setSaving(false);
      toast.error(e instanceof Error ? e.message : "發布作業失敗，請稍後再試");
      return;
    }
    setSaving(false);
    toast.success("作業已發布");
    setCreateOpen(false);
    void load();
  }

  function openSettings() {
    setRepoInput(githubRepo ?? "");
    setSettingsOpen(true);
  }

  async function saveSettings() {
    const trimmed = repoInput.trim();
    if (!trimmed) {
      toast.error("請輸入追蹤儲存庫");
      return;
    }
    if (!parseRepo(trimmed)) {
      toast.error("格式錯誤，請使用「擁有者/儲存庫」格式");
      return;
    }
    setSettingsBusy(true);
    try {
      await apiPost("/api/app-settings", { github_repo: trimmed });
    } catch (e) {
      setSettingsBusy(false);
      toast.error(e instanceof Error ? e.message : "儲存設定失敗，請稍後再試");
      return;
    }
    setSettingsBusy(false);
    toast.success("追蹤儲存庫已更新");
    setGithubRepo(trimmed);
    setSettingsOpen(false);
  }

  function openSubmit(assignment: Assignment) {
    setSubmitting(assignment);
    const existing = mySubmissions[assignment.id];
    setSubmitForm({
      branch: existing?.github_branch ?? "",
      image: null,
      text: existing?.text_content ?? "",
    });
    setBranches([]);
    setBranchesError("");
    setUploadProgress(null);
    setUploadError(null);
  }

  async function doSubmit() {
    if (!profile || !submitting || submitBusy) return;
    if (submitting.allow_github && githubRepo && branches.length > 0 && !submitForm.branch) {
      toast.error("請選擇 GitHub 分支");
      return;
    }

    setSubmitBusy(true);
    setUploadError(null);
    setUploadProgress(null);
    const existing = mySubmissions[submitting.id];
    let uploadedImageId: string | null = null;

    if (submitting.allow_image && submitForm.image) {
      try {
        // 分段直傳 校內伺服器：顯示進度條、速度與預估剩餘時間，可取消。
        const handle = startFileUpload(
          submitForm.image,
          {
            createSession: (f) =>
              apiPost("/api/files/upload-session", {
                fileName: f.name,
                fileType: f.type || undefined,
                fileSize: f.size,
              }),
            finalize: (fileId, f) =>
              apiPost<FileUploadResult>("/api/files/finalize", {
                fileId, fileName: f.name, fileType: f.type || undefined, fileSize: f.size,
              }),
          },
          setUploadProgress,
        );
        uploadHandleRef.current = handle;
        const uploadedFile = await handle.promise;
        if (!uploadedFile?.id) throw new Error("上傳失敗：未取得 校內伺服器 檔案 ID，請重新上傳。");
        uploadedImageId = uploadedFile.id;
      } catch (e) {
        setSubmitBusy(false);
        setUploadProgress(null);
        const message = errorMessage(e);
        if (message !== "已取消上傳") {
          setUploadError(message);
          toast.error(message);
        }
        return;
      } finally {
        uploadHandleRef.current = null;
      }
    }

    const driveImages = { ...(existing?.drive_images ?? {}) };
    if (uploadedImageId) driveImages.preview = uploadedImageId;

    const githubUrl =
      submitting.allow_github && submitForm.branch && githubRepo
        ? `https://github.com/${encodedPath(githubRepo)}/tree/${encodedPath(submitForm.branch)}`
        : existing?.github_url ?? null;

    // 更新繳交時帶上既有 id（Worker 端以 id upsert）；新繳交由 Worker 產生 id。
    const payload = {
      ...(existing ? { id: existing.id } : {}),
      assignmentId: submitting.id,
      profileId: profile.id,
      githubUrl: submitting.allow_github ? githubUrl : null,
      githubBranch: submitting.allow_github ? submitForm.branch || null : null,
      textContent: submitting.allow_text ? submitForm.text.trim() || null : null,
      driveImages: submitting.allow_image ? driveImages : {},
    };

    try {
      await apiPost("/api/team/submissions", payload);
    } catch (e) {
      setSubmitBusy(false);
      setUploadProgress(null);
      const message = e instanceof Error ? e.message : "繳交失敗";
      setUploadError(`繳交儲存失敗：${message}`);
      toast.error(message);
      return;
    }
    setSubmitBusy(false);
    setUploadProgress(null);
    toast.success(existing ? "作業已更新" : "作業已繳交");
    setSubmitting(null);
    void load();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void doSubmit();
  }

  async function openReview(assignment: Assignment) {
    setReviewing(assignment);
    try {
      const [subsRes, membersRes] = await Promise.all([
        apiGet(`/api/team/submissions?assignmentId=${encodeURIComponent(assignment.id)}`),
        apiGet("/api/team/members"),
      ]);
      setSubmissions(asArray<Submission>(subsRes, "submissions"));
      const map: Record<string, Profile> = {};
      for (const p of asArray<Profile>(membersRes, "members")) map[p.id] = p;
      setProfiles(map);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "讀取繳交失敗，請稍後再試");
    }
  }

  async function saveFeedback(submission: Submission, feedback: string) {
    // 內容沒變就不送出，避免每次失焦都重複儲存並跳成功訊息。
    if (feedback === (submission.officer_feedback ?? "")) return;
    if (feedbackBusyIds.includes(submission.id)) return;
    setFeedbackBusyIds((prev) => [...prev, submission.id]);
    try {
      await apiPost(
        `/api/team/submissions/${encodeURIComponent(submission.id)}/feedback`,
        { feedback },
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "儲存回饋失敗，請稍後再試");
      return;
    } finally {
      setFeedbackBusyIds((prev) => prev.filter((id) => id !== submission.id));
    }
    toast.success("回饋已儲存");
    setSubmissions((prev) =>
      prev.map((s) => (s.id === submission.id ? { ...s, officer_feedback: feedback } : s)),
    );
  }

  async function copyImageUrl(url: string | undefined) {
    if (!url) return;
    if (await copyText(url)) toast.success("已複製圖片連結");
    else toast.error("複製失敗，請手動複製");
  }

  async function openPreview(submission: Submission) {
    setPreviewing(submission);
    setPreviewFiles([]);
    setPreviewPath(null);
    setPreviewText(null);
    setPreviewImageUrl(null);
    setPreviewError("");
    setFileError("");
    if (!githubRepo || !submission.github_branch) {
      setPreviewError("尚無可預覽的 GitHub 內容");
      return;
    }
    setPreviewLoading(true);
    try {
      const files = await listRepoFiles(githubRepo, submission.github_branch);
      setPreviewFiles(files.sort((a, b) => a.path.localeCompare(b.path)));
    } catch (err) {
      setPreviewError((err as Error).message);
    } finally {
      setPreviewLoading(false);
    }
  }

  async function openFile(path: string) {
    if (!githubRepo || !previewing?.github_branch) return;
    setPreviewPath(path);
    setPreviewText(null);
    if (previewImageUrl) {
      URL.revokeObjectURL(previewImageUrl);
      setPreviewImageUrl(null);
    }
    setFileError("");
    setPreviewBusy(true);
    try {
      if (isImageFile(path)) {
        const url = await fetchFileBlobUrl(githubRepo, previewing.github_branch, path);
        setPreviewImageUrl(url);
      } else if (isTextFile(path)) {
        const text = await fetchFileText(githubRepo, previewing.github_branch, path);
        setPreviewText(text);
      }
    } catch (err) {
      setFileError((err as Error).message);
    } finally {
      setPreviewBusy(false);
    }
  }

  function closePreview() {
    if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    setPreviewing(null);
    setPreviewFiles([]);
    setPreviewPath(null);
    setPreviewText(null);
    setPreviewImageUrl(null);
  }

  const isPastDue = (assignment: Assignment) =>
    assignment.due_date != null && new Date(assignment.due_date).getTime() < Date.now();

  const filtered = useMemo(() => assignments
    .filter((a) => {
      if (filter === "done") return !!mySubmissions[a.id];
      if (filter === "todo") return !mySubmissions[a.id];
      if (filter === "overdue") return isPastDue(a) && !mySubmissions[a.id];
      return true;
    })
    .filter((a) => matchesQuery(query, [a.title, a.description]))
    .slice()
    .sort((a, b) => {
      // 未繳且快截止的排前面，方便先處理；無截止日排後面。
      const rank = (x: Assignment) => (mySubmissions[x.id] ? 2 : x.due_date ? 0 : 1);
      return rank(a) - rank(b) || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");
    }),
  // isPastDue 為純函式衍生，不需列入依賴。
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [assignments, mySubmissions, filter, query]);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiDelete(deleting.path);
    } catch (e) {
      setDeleteBusy(false);
      toast.error(e instanceof Error ? e.message : "刪除失敗，請稍後再試");
      return;
    }
    setDeleteBusy(false);
    toast.success("已刪除");
    deleting.after?.();
    setDeleting(null);
    void load();
  }

  const existingImage = submitting ? mySubmissions[submitting.id]?.drive_images?.preview : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="作業中心"
        description={canModerate ? "發布作業並檢視繳交與回饋" : "繳交作業並查看回饋"}
        actions={
          canModerate ? (
            <div className="flex items-center gap-2">
              {isAdmin && (
                <Button variant="outline" onClick={openSettings}>
                  <Settings2 className="mr-2 h-4 w-4" />
                  GitHub 設定
                </Button>
              )}
              <Button onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                發布作業
              </Button>
            </div>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="assign-search" label="搜尋作業" placeholder="搜尋作業標題或說明"
          value={query} onChange={(v) => { setQuery(v); setVisible(20); }} />
        {!canModerate && (
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="作業狀態篩選" onKeyDown={radioGroupKeyDown}>
          {([["all", "全部"], ["todo", "未繳交"], ["done", "已繳交"], ["overdue", "已逾期未繳"]] as const).map(([id, label], idIdx, arr) => (
          <Button key={id} size="sm" variant={filter === id ? "default" : "outline"}
            className="min-h-11 rounded-lg" role="radio" aria-checked={filter === id}
            tabIndex={radioTabIndex(idIdx, arr.findIndex(([x]) => x === filter) >= 0 ? arr.findIndex(([x]) => x === filter) : null)}
            onClick={() => { setFilter(id); setVisible(20); }}>
            {label}
          </Button>
          ))}
          </div>
        )}
      </div>
      {loadError && !loading && <LoadError message={loadError} onRetry={() => void load()} />}
      {loading ? (
        <LoadingState label="作業載入中…">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </LoadingState>
      ) : loadError ? null : filtered.length === 0 ? (
        <EmptyState
          title={query || filter !== "all" ? "沒有符合條件的作業" : "尚無作業"}
          hint={query || filter !== "all" ? "清除搜尋或切回「全部」看其他作業。" : canModerate ? "按右上角「發布作業」發布第一份作業。" : "幹部發布作業後會顯示在這裡，未繳且快截止的會排在前面。"}
          action={query || filter !== "all" ? (
            <Button variant="outline" className="mt-2 min-h-11 rounded-xl"
              onClick={() => { setQuery(""); setFilter("all"); }}>清除篩選</Button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-3">
          {filtered.slice(0, visible).map((assignment) => {
            const submitted = mySubmissions[assignment.id];
            return (
              <Card key={assignment.id} className="rounded-2xl">
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <ClipboardList className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold">{assignment.title}</h2>
                      {submitted && (
                        <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                          已繳交
                        </Badge>
                      )}
                      {assignment.due_date && (
                        <Badge variant={isPastDue(assignment) ? "destructive" : "outline"}>
                          <CalendarDays className="mr-1 h-3 w-3" />
                          <DateTime value={assignment.due_date} withTime /> 截止
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {assignment.description ?? "尚無作業說明"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {assignment.allow_github && (
                        <Badge variant="secondary">
                          <Github className="mr-1 h-3 w-3" />
                          GitHub
                        </Badge>
                      )}
                      {assignment.allow_image && (
                        <Badge variant="secondary">
                          <ImageIcon className="mr-1 h-3 w-3" />
                          圖片
                        </Badge>
                      )}
                      {assignment.allow_text && (
                        <Badge variant="secondary">
                          <MessageSquare className="mr-1 h-3 w-3" />
                          文字
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {!canModerate && (
                      <Button
                        variant={submitted ? "outline" : "default"}
                        size="sm"
                        className="min-h-11 rounded-xl"
                        aria-label={`${submitted ? "更新繳交" : "繳交作業"}：${assignment.title}`}
                        onClick={() => openSubmit(assignment)}
                      >
                        <Send className="mr-2 h-4 w-4" />
                        {submitted ? "更新繳交" : "繳交作業"}
                      </Button>
                    )}
                    {canModerate && (
                      <Button variant="outline" size="sm" className="min-h-11 rounded-xl" aria-label={`檢視繳交：${assignment.title}`} onClick={() => void openReview(assignment)}>
                        檢視繳交
                      </Button>
                    )}
                    {isAdmin && (
                      <Button variant="ghost" size="sm" className="min-h-11 rounded-xl text-muted-foreground hover:text-destructive"
                        aria-label={`刪除作業：${assignment.title}`}
                        onClick={() => setDeleting({ label: `作業「${assignment.title}」與其全部繳交`, path: `/api/team/assignments/${encodeURIComponent(assignment.id)}` })}>
                        <Trash2 className="mr-1.5 h-4 w-4" />刪除
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
          <ShowMore shown={visible} total={filtered.length} unit="份作業"
            onMore={() => setVisible((v) => v + 20)} />
        </div>
      )}

      {/* 發布作業 */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>發布作業</DialogTitle>
            <DialogDescription>設定作業內容與允許的繳交格式</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">作業名稱</Label>
              <Input
                id="title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">作業說明</Label>
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="due">截止時間</Label>
              <Input
                id="due"
                type="datetime-local"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-3 rounded-xl border p-4">
              <p className="text-sm font-medium">允許繳交格式</p>
              <label className="flex min-h-11 items-center justify-between">
                <span className="text-sm">GitHub 分支</span>
                <Switch
                  checked={form.allow_github}
                  onCheckedChange={(v) => setForm({ ...form, allow_github: v })}
                />
              </label>
              <label className="flex min-h-11 items-center justify-between">
                <span className="text-sm">圖片（上傳檔案）</span>
                <Switch
                  checked={form.allow_image}
                  onCheckedChange={(v) => setForm({ ...form, allow_image: v })}
                />
              </label>
              <label className="flex min-h-11 items-center justify-between">
                <span className="text-sm">文字說明</span>
                <Switch
                  checked={form.allow_text}
                  onCheckedChange={(v) => setForm({ ...form, allow_text: v })}
                />
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" aria-busy={saving} disabled={saving}>
                {saving ? "發布中…" : "發布作業"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* GitHub 設定 */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>GitHub 追蹤設定</DialogTitle>
            <DialogDescription>設定社員繳交時可選擇分支的追蹤儲存庫</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="repo">儲存庫</Label>
              <Input
                id="repo"
                autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                aria-describedby="repo-hint"
                placeholder="擁有者/儲存庫，例如 octocat/Hello-World"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <p id="repo-hint" className="text-xs text-muted-foreground">
              僅支援公開儲存庫。設定後，社員繳交 GitHub 作業時可自行選擇此儲存庫中的分支，管理員也能直接預覽檔案內容。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSettingsOpen(false)}>
              取消
            </Button>
            <Button onClick={() => void saveSettings()} disabled={settingsBusy}>
              {settingsBusy ? "儲存中…" : "儲存設定"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 繳交作業 */}
      <Dialog
        open={!!submitting}
        onOpenChange={(open) => {
          // 上傳／繳交中不關閉對話框，避免上傳被中斷或狀態遺失。
          if (!open && submitBusy) return;
          if (!open) setSubmitting(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>繳交作業</DialogTitle>
            <DialogDescription>{submitting?.title}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {submitting?.allow_github && (
              <div className="space-y-2">
                <Label>GitHub 分支</Label>
                {githubRepo ? (
                  <>
                    <Select
                      value={submitForm.branch || undefined}
                      onValueChange={(v) => setSubmitForm({ ...submitForm, branch: v })}
                    >
                      <SelectTrigger className="w-full rounded-xl" aria-label="GitHub 分支"
                        aria-describedby={branchesError ? "submission-branch-error" : "submission-branch-hint"}>
                        <SelectValue
                          placeholder={branchesLoading ? "載入分支中…" : "選擇分支"}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {branches.map((b) => (
                          <SelectItem key={b} value={b}>
                            {b}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {branchesError ? (
                      <p id="submission-branch-error" role="alert" className="text-xs text-destructive">{branchesError}</p>
                    ) : (
                      <p id="submission-branch-hint" className="text-xs text-muted-foreground">
                        從追蹤儲存庫 {githubRepo} 選擇分支
                      </p>
                    )}
                  </>
                ) : (
                  <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">
                    管理員尚未設定追蹤儲存庫，目前無法繳交 GitHub 內容
                  </p>
                )}
              </div>
            )}
            {submitting?.allow_image && (
              <div className="space-y-2">
                <Label>圖片（上傳檔案）</Label>
                {existingImage && !submitForm.image && (
                  <ServerFileImage
                    fileRef={existingImage}
                    alt="已上傳圖片"
                    className="h-20 w-20 rounded-lg border object-cover"
                  />
                )}
                <label
                  htmlFor="submission-image"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  <Upload className="h-4 w-4" />
                  <span className="min-w-0 break-all">
                    {submitForm.image ? submitForm.image.name : "點擊選擇圖片"}
                  </span>
                </label>
                <input
                  id="submission-image"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={submitBusy}
                  onChange={(e) => {
                    setSubmitForm({ ...submitForm, image: e.target.files?.[0] ?? null });
                    e.target.value = "";
                    setUploadError(null);
                    setUploadProgress(null);
                  }}
                />
              </div>
            )}
            {submitting?.allow_text && (
              <div className="space-y-2">
                <Label htmlFor="text">文字說明</Label>
                <Textarea
                  id="text"
                  placeholder="說明你的作業內容…"
                  value={submitForm.text}
                  onChange={(e) => setSubmitForm({ ...submitForm, text: e.target.value })}
                  onKeyDown={submitShortcutHandler(() => void doSubmit())}
                  className="rounded-xl"
                />
                <p className="text-xs text-muted-foreground">在文字說明框內 {SUBMIT_SHORTCUT_HINT}。</p>
              </div>
            )}
            <UploadProgressView
              progress={uploadProgress}
              fileName={submitForm.image?.name}
              error={uploadError}
              onCancel={() => uploadHandleRef.current?.cancel()}
              onRetry={() => void doSubmit()}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={submitBusy}
                onClick={() => setSubmitting(null)}
              >
                取消
              </Button>
              <Button type="submit" aria-busy={submitBusy} disabled={submitBusy}>
                {submitBusy ? "繳交中…" : "繳交作業"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 檢視繳交 */}
      <Dialog open={!!reviewing} onOpenChange={(open) => !open && setReviewing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>檢視繳交</DialogTitle>
            <DialogDescription>{reviewing?.title}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-y-auto">
            {submissions.length === 0 ? (
              <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
                尚無繳交紀錄。學員繳交後會出現在這裡，可在此給回饋。
              </p>
            ) : (
              submissions.map((s) => {
                const name = profiles[s.profile_id]?.name ?? "未知成員";
                const imageUrls = Object.values(s.drive_images).filter(Boolean);
                return (
                  <div key={s.id} className="rounded-xl border p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold">{name}</p>
                      <div className="flex items-center gap-2">
                        <p className="text-xs text-muted-foreground"><DateTime value={s.submitted_at} withTime /></p>
                        {isAdmin && (
                          <Button variant="ghost" size="sm" className="min-h-11 rounded-lg text-muted-foreground hover:text-destructive"
                            aria-label={`刪除繳交：${name}`}
                            onClick={() => setDeleting({
                              label: `${name} 的這筆繳交`,
                              path: `/api/team/submissions/${encodeURIComponent(s.id)}`,
                              after: () => setSubmissions((prev) => prev.filter((x) => x.id !== s.id)),
                            })}>
                            <Trash2 className="mr-1 h-3.5 w-3.5" />刪除繳交
                          </Button>
                        )}
                      </div>
                    </div>
                    {s.github_url && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <a
                          href={s.github_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                        >
                          <ExternalLink className="h-4 w-4" />
                          GitHub 連結<NewWindowHint />
                        </a>
                        {s.github_branch && (
                          <Badge variant="secondary">
                            <GitBranch className="mr-1 h-3 w-3" />
                            {s.github_branch}
                          </Badge>
                        )}
                        {s.github_branch && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="rounded-lg"
                            onClick={() => void openPreview(s)}
                          >
                            <FolderGit2 className="mr-1 h-3.5 w-3.5" />
                            預覽內容
                          </Button>
                        )}
                      </div>
                    )}
                    {s.text_content && (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                        {s.text_content}
                      </p>
                    )}
                    {imageUrls.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-3">
                        {imageUrls.map((url) => (
                          <div key={url} className="flex flex-col gap-1.5">
                            <button
                              type="button"
                              onClick={() => setZoomImage(url)}
                              className="group relative overflow-hidden rounded-lg border transition-transform hover:scale-[1.03]"
                              aria-label={`放大檢視 ${name} 的繳交圖片`}
                            >
                              <ServerFileImage fileRef={url} alt="" className="h-24 w-24 object-cover" />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                                <ZoomIn className="h-6 w-6 text-white" />
                              </span>
                            </button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="min-h-11 gap-1 rounded-lg px-2 text-xs"
                              onClick={() => void (url.startsWith("srv:") ? signFileRef(url).then(copyImageUrl).catch(() => toast.error("校內伺服器離線，暫時無法取得連結")) : copyImageUrl(legacyImageLink(url)))}
                            >
                              <Copy className="h-3.5 w-3.5" />
                              複製連結
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="mt-3 space-y-2">
                      <Label htmlFor={`feedback-${s.id}`} className="text-xs">幹部回饋（輸入後點其他地方自動儲存）</Label>
                      {s.profile_id === profile?.id ? (
                        <p className="text-sm text-muted-foreground">這是你的繳交，請由其他幹部或管理員回饋。</p>
                      ) : (
                      <Textarea
                        id={`feedback-${s.id}`}
                        rows={2}
                        placeholder="輸入回饋…"
                        defaultValue={s.officer_feedback ?? ""}
                        disabled={feedbackBusyIds.includes(s.id)}
                        aria-busy={feedbackBusyIds.includes(s.id)}
                        onBlur={(e) => void saveFeedback(s, e.target.value)}
                        className="rounded-xl"
                      />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* 刪除確認（管理員） */}
      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>確認刪除？</DialogTitle>
            <DialogDescription>{deleting?.label}將被永久刪除，無法復原。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>取消</Button>
            <Button variant="destructive" disabled={deleteBusy} onClick={() => void handleDelete()}>
              {deleteBusy ? "刪除中…" : "刪除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 放大檢視圖片 */}
      <Dialog open={!!zoomImage} onOpenChange={(open) => !open && setZoomImage(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>圖片檢視</DialogTitle>
            <DialogDescription>放大檢視社員繳交的圖片</DialogDescription>
          </DialogHeader>
          {zoomImage && (
            <ServerFileImage
              fileRef={zoomImage}
              alt="繳交圖片放大檢視"
              eager
              className="aspect-video max-h-[70vh] w-full rounded-2xl border object-contain" />
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => { if (!zoomImage) return; if (zoomImage.startsWith("srv:")) { void signFileRef(zoomImage).then((u) => window.open(u, "_blank", "noopener,noreferrer")).catch(() => toast.error("校內伺服器離線，暫時無法開啟")); } else window.open(legacyImageLink(zoomImage), "_blank", "noopener,noreferrer"); }}
            >
              <ExternalLink className="mr-2 h-4 w-4" />
              開啟原圖<NewWindowHint />
            </Button>
            <Button type="button" onClick={() => { if (!zoomImage) return; void (zoomImage.startsWith("srv:") ? signFileRef(zoomImage).then(copyImageUrl).catch(() => toast.error("校內伺服器離線，暫時無法取得連結")) : copyImageUrl(legacyImageLink(zoomImage))); }}>
              <Copy className="mr-2 h-4 w-4" />
              複製連結
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 預覽 GitHub 內容 */}
      <Dialog open={!!previewing} onOpenChange={(open) => !open && closePreview()}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>預覽 GitHub 內容</DialogTitle>
            <DialogDescription>
              {githubRepo}
              {previewing?.github_branch ? ` · ${previewing.github_branch}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[220px_minmax(0,1fr)]">
            <div className="rounded-xl border">
              <div className="flex items-center justify-between border-b px-3 py-2">
                <span className="text-xs font-medium text-muted-foreground">檔案列表</span>
                <span className="text-xs text-muted-foreground">{previewFiles.length}</span>
              </div>
              <div className="max-h-[55vh] overflow-y-auto p-1">
                {previewLoading ? (
                  <div role="status" aria-busy="true" className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    載入中…
                  </div>
                ) : previewError ? (
                  <p role="alert" className="p-3 text-sm text-destructive">{previewError}</p>
                ) : previewFiles.length === 0 ? (
                  <p className="p-3 text-sm text-muted-foreground">尚無檔案</p>
                ) : (
                  previewFiles.map((file) => (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => void openFile(file.path)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted ${
                        previewPath === file.path ? "bg-primary/10 font-medium text-primary" : ""
                      }`}
                    >
                      <FileCode className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 break-all">{file.path}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
            <div className="max-h-[55vh] min-h-[300px] overflow-auto rounded-xl border p-4" tabIndex={0} role="region" aria-label="檔案預覽內容（可捲動）">
              {!previewPath ? (
                <p className="text-sm text-muted-foreground">點擊左側檔案以預覽內容</p>
              ) : previewBusy ? (
                <div role="status" aria-busy="true" className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  載入中…
                </div>
              ) : fileError ? (
                <p role="alert" className="text-sm text-destructive">{fileError}</p>
              ) : previewImageUrl ? (
                <img src={previewImageUrl} alt={`圖片預覽：${previewPath}`} decoding="async" className="max-h-[50vh] min-h-48 w-full rounded-lg object-contain" loading="eager" fetchPriority="high" />
              ) : previewText != null ? (
                <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">
                  {previewText}
                </pre>
              ) : (
                <div className="flex flex-col items-center gap-3 p-6 text-center">
                  <FileCode className="h-8 w-8 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">此檔案無法於站內預覽</p>
                  {githubFileUrl(githubRepo ?? "", previewing?.github_branch ?? "", previewPath) && (
                    <a
                      href={githubFileUrl(githubRepo ?? "", previewing?.github_branch ?? "", previewPath) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      <ExternalLink className="h-4 w-4" />
                      在 GitHub 開啟<NewWindowHint />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
