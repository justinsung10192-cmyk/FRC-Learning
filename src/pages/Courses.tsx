import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Clock,
  Download,
  Eye,
  FileText,
  Film,
  Plus,
  Trash2,
  Upload,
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiGet, apiPost, apiPut, asArray } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import {
  formatBytes,
  startFileUpload,
  type FileUploadHandle,
  type FileUploadResult,
  type UploadProgress,
} from "@/lib/file-upload";
import { UploadProgressView } from "@/components/upload-progress";
import type { Course } from "@/lib/types";

const CATEGORY_BADGE: Record<string, string> = {
  程式設計: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  機器人: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  電子電路: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  專題: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
};

const EMPTY_FORM = {
  title: "",
  description: "",
  category: "",
  duration_minutes: "",
};

// 檔案網址由後端簽發（校內伺服器簽名連結；舊 Drive 檔唯讀保留待遷移）。
function getFileUrls(course: Course | null | undefined) {
  if (!course?.drive_file_id) return null;
  if (!course.downloadUrl && !course.previewUrl) return null;
  return {
    download: course.downloadUrl || course.previewUrl || "",
    preview: course.previewUrl || course.downloadUrl || "",
    thumbnail: course.previewUrl || course.downloadUrl || "",
  };
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "發生未知錯誤";
}

export default function Courses() {
  const { profile } = useProfile();
  const { canModerate } = useUserRole();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(24);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadHandleRef = useRef<FileUploadHandle | null>(null);

  const [watching, setWatching] = useState<Course | null>(null);
  const [videoQuality, setVideoQuality] = useState<"stream" | "original">("stream");
  const [deleting, setDeleting] = useState<Course | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      const data = await apiGet("/api/courses");
      setCourses(asArray<Course>(data, "courses"));
      setLoadError("");
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(
    () => Array.from(new Set(courses.map((c) => c.category).filter(Boolean))) as string[],
    [courses],
  );
  const filtered = useMemo(
    () => courses
      .filter((c) => filter === "all" || c.category === filter)
      .filter((c) => matchesQuery(query, [c.title, c.description, c.category, c.file_name])),
    [courses, filter, query],
  );

  function openCreate() {
    setForm(EMPTY_FORM);
    setFile(null);
    setUploadProgress(null);
    setUploadError(null);
    setCreateOpen(true);
  }

  async function doCreate() {
    if (!profile || saving) return;
    if (!file) {
      toast.error("請選擇要上傳的檔案");
      return;
    }
    // 上傳前先驗證：標題全空白／長度非整數或負數會被後端退件，
    // 若等上傳完才發現，剛上傳的檔案會被補償刪除、白傳一次。
    if (!form.title.trim()) {
      toast.error("請填寫課程名稱");
      return;
    }
    const durationRaw = form.duration_minutes.trim();
    const durationMinutes = durationRaw === "" ? null : Number(durationRaw);
    if (durationMinutes !== null && (!Number.isInteger(durationMinutes) || durationMinutes < 0)) {
      toast.error("影片長度請填 0 以上的整數分鐘，或留空");
      return;
    }
    setSaving(true);
    setUploadError(null);
    setUploadProgress(null);
    let uploadedFile: FileUploadResult | null = null;
    try {
      // 分段直傳 校內伺服器：顯示進度條、速度與預估剩餘時間，可取消。
      const handle = startFileUpload(
        file,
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
      uploadedFile = await handle.promise;
    } catch (err) {
      setSaving(false);
      setUploadProgress(null);
      const message = errorMessage(err);
      // 取消不算錯誤；其餘失敗顯示在對話框內並可重新上傳。
      if (message !== "已取消上傳") {
        setUploadError(message);
        toast.error(message);
      }
      return;
    } finally {
      uploadHandleRef.current = null;
    }

    if (!uploadedFile?.id) {
      setSaving(false);
      setUploadProgress(null);
      setUploadError("上傳失敗：未取得 校內伺服器 檔案 ID，請重新上傳。");
      return;
    }

    try {
      await apiPost("/api/courses", {
        title: form.title.trim(),
        description: form.description.trim() || null,
        category: form.category.trim() || null,
        uploadedFileId: uploadedFile.id,
        fileName: uploadedFile.name || file.name,
        fileType: uploadedFile.mimeType || file.type || null,
        fileSize: uploadedFile.size != null ? Number(uploadedFile.size) : file.size,
        durationMinutes,
      });
    } catch (err) {
      // 補償刪除：metadata 寫入失敗時刪掉剛上傳的檔案
      try {
        await apiDelete(`/api/files/${encodeURIComponent(uploadedFile.id)}`);
      } catch {
        // ignore
      }
      setSaving(false);
      setUploadProgress(null);
      setUploadError(`課程資料儲存失敗：${errorMessage(err)}`);
      toast.error(errorMessage(err));
      return;
    }
    setSaving(false);
    setUploadProgress(null);
    toast.success("課程已新增");
    setCreateOpen(false);
    void load();
  }

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    void doCreate();
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiDelete(`/api/courses/${encodeURIComponent(deleting.id)}`);
    } catch (err) {
      setDeleteBusy(false);
      toast.error(errorMessage(err));
      return;
    }
    if (deleting.drive_file_id) {
      try {
        await apiDelete(`/api/files/${encodeURIComponent(deleting.drive_file_id)}`);
      } catch {
        // 檔案刪除失敗不擋課程刪除結果
      }
    }
    setDeleteBusy(false);
    toast.success("課程已刪除");
    setDeleting(null);
    void load();
  }

  const fileUrls = watching ? getFileUrls(watching) : null;
  const isVideo = watching?.file_type?.startsWith("video/");
  const isImage = watching?.file_type?.startsWith("image/");
  const isPdf = watching?.file_type === "application/pdf";

  return (
    <div className="space-y-6">
      <PageHeader
        title="課程影片庫"
        description="瀏覽學習影片與教材檔案"
        actions={
          canModerate ? (
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              新增課程
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="course-search" label="搜尋教材" placeholder="搜尋標題、說明或檔名"
          value={query} onChange={(v) => { setQuery(v); setVisible(24); }} />
        {categories.length > 1 && (
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="教材分類篩選" onKeyDown={radioGroupKeyDown}>
            <Button
              variant={filter === "all" ? "default" : "outline"}
              size="sm"
              className="min-h-11 rounded-full"
              role="radio" aria-checked={filter === "all"}
              tabIndex={radioTabIndex(0, filter === "all" ? 0 : categories.indexOf(filter) + 1)}
              onClick={() => { setFilter("all"); setVisible(24); }}
            >
              全部
            </Button>
            {categories.map((cat, catIdx) => (
              <Button
                key={cat}
                variant={filter === cat ? "default" : "outline"}
                size="sm"
                className="min-h-11 rounded-full"
                role="radio" aria-checked={filter === cat}
                tabIndex={radioTabIndex(catIdx + 1, filter === "all" ? 0 : categories.indexOf(filter) + 1)}
                onClick={() => { setFilter(cat); setVisible(24); }}
              >
                {cat}
              </Button>
            ))}
          </div>
        )}
      </div>
      {loadError && !loading && <LoadError message={loadError} onRetry={() => void load()} />}

      {loading ? (
        <LoadingState label="課程載入中…" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 w-full rounded-2xl" />
          ))}
        </LoadingState>
      ) : loadError ? null : filtered.length === 0 ? (
        <EmptyState
          title={query || filter !== "all" ? "沒有符合條件的教材" : "尚無課程"}
          hint={query || filter !== "all" ? "清除搜尋或切回「全部」分類看其他教材。" : canModerate ? "按右上角「新增課程」上傳第一個教材檔案。" : "幹部新增教材後會顯示在這裡。"}
          action={query || filter !== "all" ? (
            <Button variant="outline" className="mt-2 min-h-11 rounded-xl"
              onClick={() => { setQuery(""); setFilter("all"); }}>清除篩選</Button>
          ) : undefined}
        />
      ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.slice(0, visible).map((course) => {
            const hasFile = !!course.drive_file_id;
            const video = course.file_type?.startsWith("video/");
            return (
              <Card key={course.id} className="group flex flex-col rounded-2xl">
                <CardContent className="flex flex-1 flex-col p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    {course.category && (
                      <Badge
                        className={
                          CATEGORY_BADGE[course.category] ??
                          "bg-muted text-muted-foreground"
                        }
                      >
                        {course.category}
                      </Badge>
                    )}
                    {canModerate && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 rounded-lg text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleting(course)}
                        aria-label={`刪除課程：${course.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  <h2 className="font-bold leading-snug">{course.title}</h2>
                  <p className="mt-2 line-clamp-2 flex-1 text-sm text-muted-foreground">
                    {course.description ?? "尚無課程說明"}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    {course.duration_minutes != null && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDuration(course.duration_minutes)}
                      </span>
                    )}
                    {course.file_name && (
                      <span className="inline-flex max-w-full items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 break-all">{course.file_name}</span>
                        {course.file_size != null && `（${formatBytes(course.file_size)}）`}
                      </span>
                    )}
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4 min-h-11 w-full rounded-xl"
                    aria-label={hasFile ? `預覽教材：${course.title}` : `${course.title} 尚無檔案`}
                    disabled={!hasFile}
                    onClick={() => setWatching(course)}
                  >
                    {video ? <Film className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}
                    {hasFile ? "預覽" : "尚無檔案"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <ShowMore shown={visible} total={filtered.length} unit="份教材"
          onMore={() => setVisible((v) => v + 24)} />
        </>
      )}

      {/* 新增課程 */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          // 上傳中不關閉對話框，避免大檔案上傳被中斷或狀態遺失。
          if (!open && saving) return;
          setCreateOpen(open);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>新增課程</DialogTitle>
            <DialogDescription>填寫課程資訊並上傳檔案</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="course-title">課程名稱</Label>
              <Input
                id="course-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="course-desc">課程說明</Label>
              <Textarea
                id="course-desc"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="course-cat">分類</Label>
                <Input
                  id="course-cat"
                  placeholder="例如：程式設計"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="course-duration">影片長度（分鐘）</Label>
                <Input
                  id="course-duration"
                  name="duration-minutes"
                  type="number"
                  inputMode="numeric"
                  autoComplete="off"
                  min={0}
                  placeholder="例如：45"
                  value={form.duration_minutes}
                  onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>課程檔案</Label>
              <label
                htmlFor="course-file"
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <Upload className="h-6 w-6" />
                <span className="max-w-full break-all text-center font-medium">
                  {file ? file.name : "點擊選擇要上傳的檔案"}
                </span>
                {file && (
                  <span className="text-xs opacity-70">{formatBytes(file.size)}</span>
                )}
              </label>
              <input
                id="course-file"
                type="file"
                className="hidden"
                disabled={saving}
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  e.target.value = "";
                  setUploadError(null);
                  setUploadProgress(null);
                }}
              />
              <p className="text-xs text-muted-foreground">
                支援影片、圖片、PDF 與其他檔案，單檔上限 20 GB，數 GB 影片可直接上傳；
                上傳時會顯示進度與預估時間，請勿關閉頁面。影片與圖片可於站內直接預覽
              </p>
            </div>
            <UploadProgressView
              progress={uploadProgress}
              fileName={file?.name}
              error={uploadError}
              onCancel={() => uploadHandleRef.current?.cancel()}
              onRetry={() => void doCreate()}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setCreateOpen(false)}
              >
                取消
              </Button>
              <Button type="submit" aria-busy={saving} disabled={saving}>
                {saving ? "上傳中…" : "新增課程"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 預覽檔案 */}
      <Dialog open={!!watching} onOpenChange={(open) => !open && setWatching(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{watching?.title}</DialogTitle>
            {/* 無課程說明時仍須有描述供 aria-describedby 關聯（Radix 警告），
                以 sr-only 呈現，版面不變。 */}
            <DialogDescription
              className={watching?.description ? undefined : "sr-only"}
            >
              {watching?.description || "課程檔案預覽"}
            </DialogDescription>
          </DialogHeader>
          {watching?.drive_file_id?.startsWith("srv:") && !fileUrls && (
            <p role="alert" className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">
              校內伺服器目前離線，這份檔案暫時無法開啟，請稍後再試。
            </p>
          )}
          {watching?.pendingMigration && (
            <p className="text-xs text-muted-foreground">此檔案尚在舊儲存位置（待遷移至校內伺服器），仍可正常開啟。</p>
          )}
          {fileUrls && isVideo && watching?.drive_file_id?.startsWith("srv:") && (
            <>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">畫質</span>
              <Button type="button" size="sm" variant={videoQuality === "stream" ? "default" : "outline"}
                onClick={() => setVideoQuality("stream")}>串流版 720p（省頻寬）</Button>
              <Button type="button" size="sm" variant={videoQuality === "original" ? "default" : "outline"}
                onClick={() => setVideoQuality("original")}>原畫質</Button>
            </div>
            <video
              key={videoQuality}
              src={videoQuality === "stream" ? `${fileUrls.preview}&variant=stream` : fileUrls.preview}
              poster={`${fileUrls.preview}&variant=thumb`}
              title={`課程影片：${watching?.title || "未命名課程"}`}
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full rounded-2xl border bg-black"
            />
            </>
          )}
          {fileUrls && isVideo && !watching?.drive_file_id?.startsWith("srv:") && (
            <iframe
              src={fileUrls.preview}
              title={`課程影片：${watching?.title || "未命名課程"}`}
              loading="eager"
              allowFullScreen
              allow="autoplay; encrypted-media; fullscreen"
              className="aspect-video w-full rounded-2xl border bg-black"
            />
          )}
          {fileUrls && isImage && (
            <img
              src={fileUrls.thumbnail}
              alt={watching?.title ? "" : "課程圖片"}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="aspect-video max-h-[60vh] w-full rounded-2xl border object-contain"
            />
          )}
          {fileUrls && isPdf && (
            <iframe
              src={fileUrls.preview}
              title={`課程文件（PDF）：${watching?.title || "未命名課程"}`}
              loading="eager"
              className="h-[60vh] w-full rounded-2xl border bg-muted"
            />
          )}
          {fileUrls && !isVideo && !isImage && !isPdf && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border bg-muted p-12 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <FileText className="h-7 w-7" />
              </div>
              <p className="font-semibold">{watching?.file_name ?? "檔案"}</p>
              <p className="text-sm text-muted-foreground">此類型檔案無法直接預覽，請下載後開啟</p>
            </div>
          )}
          {fileUrls && (
            <Button asChild variant="outline" size="sm" className="rounded-xl">
              <a
                href={fileUrls.download}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download className="mr-2 h-4 w-4" />
                下載檔案<NewWindowHint />
              </a>
            </Button>
          )}
        </DialogContent>
      </Dialog>

      {/* 刪除確認 */}
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>刪除課程？</AlertDialogTitle>
            <AlertDialogDescription>
              「{deleting?.title}」刪除後將無法復原。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteBusy}
              onClick={() => void handleDelete()}
            >
              {deleteBusy ? "刪除中…" : "刪除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
