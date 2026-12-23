import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileUp,
  FolderLock,
  Loader2,
  Pencil,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { EmptyState, LoadError, LoadingState, PageHeader, SearchField, matchesQuery } from "@/components/page-header";
import { DateTime } from "@/components/date-time";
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
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { formatBytes, startFileUpload, type UploadProgress } from "@/lib/file-upload";

// 個人檔案區（/my-files）：檔案存校內伺服器，只有本人與管理員可存取。
// API 契約見任務說明：GET /api/personal-files（admin 可 ?ownerId=）、
// 上傳走 /api/files/upload-session（scope:'personal'）+ finalize、
// 下載 /api/files/sign、改名/移動 PATCH /api/personal-files/:id、
// 刪除 DELETE /api/files/:id、管理員配額 /api/admin/personal-files*。
// folder 以空字串代表「未分類」（上傳與移動一致）。

const GB = 1024 * 1024 * 1024;
const DEFAULT_MAX_FILE_BYTES = GB; // 後端未回 maxFileBytes 時的提示值（1 GB）
const ALL_FOLDERS = "__all";
const NO_FOLDER = "__none";

interface PersonalFile {
  id: string;
  name: string;
  type?: string | null;
  size: number;
  folder?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

interface PersonalFilesResponse {
  ok: boolean;
  files: PersonalFile[];
  folders: string[];
  usageBytes: number;
  quotaBytes: number;
  defaultQuotaBytes: number;
  serverOnline: boolean;
  maxFileBytes?: number;
  owner?: { id: string; name: string } | null;
}

interface AdminUserUsage {
  id: string;
  name: string;
  role: string;
  usageBytes: number;
  fileCount: number;
  quotaBytes: number;
  hasCustomQuota: boolean;
}

interface AdminResponse {
  ok: boolean;
  defaultQuotaBytes: number;
  users: AdminUserUsage[];
}

type SortKey = "date-desc" | "date-asc" | "size-desc" | "size-asc" | "name";

interface UploadItem {
  key: string;
  name: string;
  size: number;
  percent: number;
  status: "waiting" | "uploading" | "done" | "error";
  error?: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "管理員",
  officer: "幹部",
  student: "學員",
};

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function bytesToGbInput(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const gb = bytes / GB;
  return String(Math.round(gb * 100) / 100);
}

export default function PersonalFiles() {
  const { profile } = useProfile();
  const isAdmin = profile?.role === "admin";

  const [data, setData] = useState<PersonalFilesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  // admin 查看他人檔案時的使用者 id；null = 看自己的。
  const [ownerId, setOwnerId] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [folderFilter, setFolderFilter] = useState<string>(ALL_FOLDERS);
  const [sort, setSort] = useState<SortKey>("date-desc");

  const [uploadFolder, setUploadFolder] = useState<string>(NO_FOLDER);
  const [newFolder, setNewFolder] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<Map<string, () => void>>(new Map());
  const uploadingRef = useRef(false);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<PersonalFile | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<PersonalFile | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [adminData, setAdminData] = useState<AdminResponse | null>(null);
  const [adminError, setAdminError] = useState("");
  const [defaultQuotaGb, setDefaultQuotaGb] = useState("");
  const [quotaInputs, setQuotaInputs] = useState<Record<string, string>>({});
  const [quotaBusy, setQuotaBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      const path = ownerId
        ? `/api/personal-files?ownerId=${encodeURIComponent(ownerId)}`
        : "/api/personal-files";
      const res = await apiGet<PersonalFilesResponse>(path);
      setData({
        ...res,
        files: Array.isArray(res.files) ? res.files : [],
        folders: Array.isArray(res.folders) ? res.folders : [],
      });
      setLoadError("");
    } catch (err) {
      setLoadError(errorMessage(err, "讀取檔案清單失敗"));
    } finally {
      setLoading(false);
    }
  }, [profile, ownerId]);

  const loadAdmin = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await apiGet<AdminResponse>("/api/admin/personal-files");
      setAdminData({ ...res, users: Array.isArray(res.users) ? res.users : [] });
      setDefaultQuotaGb(bytesToGbInput(res.defaultQuotaBytes));
      setAdminError("");
    } catch (err) {
      setAdminError(errorMessage(err, "讀取管理員用量失敗"));
    }
  }, [isAdmin]);

  useEffect(() => {
    setLoading(true);
    setFolderFilter(ALL_FOLDERS);
    setQuery("");
    void load();
  }, [load]);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  const files = data?.files ?? [];
  const folders = data?.folders ?? [];
  const serverOnline = data?.serverOnline ?? true;
  const maxFileBytes = data?.maxFileBytes && data.maxFileBytes > 0
    ? data.maxFileBytes
    : DEFAULT_MAX_FILE_BYTES;
  const viewingOther = ownerId != null;
  const ownerName = data?.owner?.name
    ?? adminData?.users.find((u) => u.id === ownerId)?.name
    ?? "該使用者";

  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let uncategorized = 0;
    for (const f of files) {
      const folder = (f.folder ?? "").trim();
      if (folder) counts.set(folder, (counts.get(folder) ?? 0) + 1);
      else uncategorized++;
    }
    return { counts, uncategorized };
  }, [files]);

  const visibleFiles = useMemo(() => {
    const filtered = files
      .filter((f) => {
        const folder = (f.folder ?? "").trim();
        if (folderFilter === ALL_FOLDERS) return true;
        if (folderFilter === NO_FOLDER) return !folder;
        return folder === folderFilter;
      })
      .filter((f) => matchesQuery(query, [f.name, f.folder]));
    const byDate = (f: PersonalFile) => f.createdAt ?? f.updatedAt ?? "";
    return filtered.slice().sort((a, b) => {
      switch (sort) {
        case "date-asc": return byDate(a).localeCompare(byDate(b));
        case "size-desc": return (b.size ?? 0) - (a.size ?? 0);
        case "size-asc": return (a.size ?? 0) - (b.size ?? 0);
        case "name": return a.name.localeCompare(b.name, "zh-Hant");
        default: return byDate(b).localeCompare(byDate(a));
      }
    });
  }, [files, folderFilter, query, sort]);

  const usageBytes = data?.usageBytes ?? 0;
  const quotaBytes = data?.quotaBytes ?? 0;
  const usagePercent = quotaBytes > 0
    ? Math.min(100, (usageBytes / quotaBytes) * 100)
    : 0;
  const usageBarClass = usagePercent >= 95
    ? "bg-destructive"
    : usagePercent >= 80
      ? "bg-amber-500"
      : "bg-primary";

  // ---- 上傳（多檔逐檔依序傳，避免同時搶頻寬；逐檔進度條） ----
  async function uploadFiles(selected: File[]) {
    if (!selected.length) return;
    if (!serverOnline) {
      toast.error("校內伺服器離線，上傳暫停，請稍後再試。");
      return;
    }
    const folder = newFolder.trim() || (uploadFolder === NO_FOLDER ? "" : uploadFolder);
    const items: UploadItem[] = selected.map((file) => ({
      key: `${Date.now()}-${Math.random().toString(36).slice(2)}-${file.name}`,
      name: file.name,
      size: file.size,
      percent: 0,
      status: "waiting",
    }));
    setUploads((prev) => [...prev, ...items]);

    // 已有上傳進行中時排隊等它結束，維持逐檔上傳。
    while (uploadingRef.current) {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    uploadingRef.current = true;
    let doneCount = 0;
    try {
      for (let i = 0; i < selected.length; i++) {
        const file = selected[i];
        const key = items[i].key;
        const patch = (p: Partial<UploadItem>) =>
          setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ...p } : u)));
        if (file.size <= 0) {
          patch({ status: "error", error: "檔案是空的，無法上傳。" });
          continue;
        }
        if (file.size > maxFileBytes) {
          patch({
            status: "error",
            error: `超過單檔上限 ${formatBytes(maxFileBytes)}，未上傳。`,
          });
          continue;
        }
        patch({ status: "uploading" });
        try {
          const handle = startFileUpload(
            file,
            {
              createSession: (f) =>
                apiPost("/api/files/upload-session", {
                  fileName: f.name,
                  fileType: f.type || undefined,
                  fileSize: f.size,
                  scope: "personal",
                  folder,
                }),
              finalize: (fileId) =>
                apiPost("/api/files/finalize", { fileId }),
            },
            (progress: UploadProgress) => patch({ percent: progress.percent }),
          );
          cancelRef.current.set(key, handle.cancel);
          await handle.promise;
          patch({ status: "done", percent: 100 });
          doneCount++;
        } catch (err) {
          patch({ status: "error", error: errorMessage(err, "上傳失敗，請重新上傳。") });
        } finally {
          cancelRef.current.delete(key);
        }
      }
    } finally {
      uploadingRef.current = false;
    }
    if (doneCount > 0) {
      toast.success(`已上傳 ${doneCount} 個檔案`);
      setNewFolder("");
      await load();
      void loadAdmin();
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!serverOnline || viewingOther) return;
    void uploadFiles(Array.from(event.dataTransfer.files));
  }

  // ---- 下載 / 改名 / 移動 / 刪除 ----
  async function download(file: PersonalFile) {
    if (downloadingId) return;
    setDownloadingId(file.id);
    try {
      const res = await apiPost<{ url: string }>("/api/files/sign", {
        fileRef: `srv:${file.id}`,
      });
      if (!res.url) throw new Error("未取得下載連結，請稍後再試。");
      const link = document.createElement("a");
      link.href = res.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      toast.error(errorMessage(err, "下載失敗，校內伺服器可能離線，請稍後再試。"));
    } finally {
      setDownloadingId(null);
    }
  }

  async function submitRename() {
    if (!renaming || renameBusy) return;
    const name = renameValue.trim();
    if (!name) {
      toast.error("檔名不可空白");
      return;
    }
    setRenameBusy(true);
    try {
      await apiPatch(`/api/personal-files/${encodeURIComponent(renaming.id)}`, { name });
      toast.success("已改名");
      setRenaming(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, "改名失敗，請稍後再試。"));
    } finally {
      setRenameBusy(false);
    }
  }

  async function moveFile(file: PersonalFile, value: string) {
    const folder = value === NO_FOLDER ? "" : value;
    if (folder === (file.folder ?? "").trim()) return;
    setMovingId(file.id);
    try {
      await apiPatch(`/api/personal-files/${encodeURIComponent(file.id)}`, { folder });
      toast.success(folder ? `已移到「${folder}」` : "已移到未分類");
      await load();
    } catch (err) {
      toast.error(errorMessage(err, "移動失敗，請稍後再試。"));
    } finally {
      setMovingId(null);
    }
  }

  async function submitDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await apiDelete(`/api/files/${encodeURIComponent(deleting.id)}`);
      toast.success("已刪除檔案");
      setDeleting(null);
      await load();
      void loadAdmin();
    } catch (err) {
      toast.error(errorMessage(err, "刪除失敗，請稍後再試。"));
    } finally {
      setDeleteBusy(false);
    }
  }

  // ---- 管理員配額 ----
  async function saveQuota(profileId: string | null, gbText: string) {
    const gb = Number(gbText);
    if (!Number.isFinite(gb) || gb <= 0) {
      toast.error("配額請填大於 0 的 GB 數");
      return;
    }
    const busyKey = profileId ?? "__default";
    setQuotaBusy(busyKey);
    try {
      await apiPatch("/api/admin/personal-files/quota", {
        profileId,
        quotaBytes: Math.round(gb * GB),
      });
      toast.success(profileId ? "已更新個別配額" : "已更新預設配額");
      setQuotaInputs((prev) => {
        const next = { ...prev };
        if (profileId) delete next[profileId];
        return next;
      });
      await loadAdmin();
      await load();
    } catch (err) {
      toast.error(errorMessage(err, "配額更新失敗，請稍後再試。"));
    } finally {
      setQuotaBusy(null);
    }
  }

  const hasFilter = query.trim() !== "" || folderFilter !== ALL_FOLDERS;

  return (
    <div className="space-y-6">
      <PageHeader
        title="我的檔案"
        description="個人檔案存放在校內伺服器，只有本人與管理員可以存取，其他隊員看不到。"
      />

      {viewingOther && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
            管理員檢視中：正在看「{ownerName}」的檔案（上傳已停用，避免傳到自己帳號）。
          </p>
          <Button
            variant="outline"
            className="min-h-11 rounded-xl"
            onClick={() => setOwnerId(null)}
          >
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden />
            返回我的檔案
          </Button>
        </div>
      )}

      {loadError && !loading && <LoadError message={loadError} onRetry={() => void load()} />}

      {loading ? (
        <LoadingState label="檔案清單載入中…">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </LoadingState>
      ) : loadError ? null : (
        <>
          {!serverOnline && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-destructive/50 bg-destructive/5 p-4 text-sm"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
              <p>
                <span className="font-semibold text-destructive">校內伺服器離線。</span>
                檔案清單仍可查看，但上傳與下載暫停，伺服器恢復後即可繼續使用。
              </p>
            </div>
          )}

          {/* 用量條 */}
          <Card className="rounded-2xl">
            <CardContent className="space-y-2 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold">
                  {viewingOther ? `${ownerName} 的用量` : "我的用量"}
                </p>
                <p className="text-sm text-muted-foreground">
                  已用 {formatBytes(usageBytes)} / 配額 {formatBytes(quotaBytes)}
                  {quotaBytes > 0 && `（${usagePercent.toFixed(usagePercent >= 10 ? 0 : 1)}%）`}
                </p>
              </div>
              <div
                role="progressbar"
                aria-label="檔案用量"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(usagePercent)}
                className="h-3 w-full overflow-hidden rounded-full bg-secondary"
              >
                <div
                  className={`h-full rounded-full transition-all ${usageBarClass}`}
                  style={{ width: `${usagePercent}%` }}
                />
              </div>
              {usagePercent >= 80 && (
                <p className={`text-sm ${usagePercent >= 95 ? "text-destructive" : "text-amber-600 dark:text-amber-400"}`}>
                  {usagePercent >= 100
                    ? "已達配額上限，請先刪除不需要的檔案，或請管理員調整配額。"
                    : "用量接近配額上限，建議清理不需要的檔案。"}
                </p>
              )}
            </CardContent>
          </Card>

          {/* 上傳區（看他人檔案時停用） */}
          {!viewingOther && (
            <Card className="rounded-2xl">
              <CardContent className="space-y-4 p-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="upload-folder">上傳到資料夾</Label>
                    <Select
                      value={uploadFolder}
                      onValueChange={setUploadFolder}
                      disabled={!serverOnline}
                    >
                      <SelectTrigger id="upload-folder" className="min-h-11 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_FOLDER}>未分類</SelectItem>
                        {folders.map((folder) => (
                          <SelectItem key={folder} value={folder}>{folder}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-folder">或新增資料夾（填了以此為準）</Label>
                    <Input
                      id="new-folder"
                      value={newFolder}
                      onChange={(e) => setNewFolder(e.target.value)}
                      placeholder="例如：比賽照片"
                      disabled={!serverOnline}
                      className="min-h-11 rounded-xl text-base md:text-sm"
                    />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={serverOnline ? 0 : -1}
                  aria-disabled={!serverOnline}
                  aria-label="選擇檔案上傳，或把檔案拖放到這裡"
                  onClick={() => serverOnline && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (serverOnline && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (serverOnline) setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    dragging ? "border-primary bg-primary/5" : "border-border"
                  } ${serverOnline ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}
                >
                  <FileUp className="h-8 w-8 text-muted-foreground" aria-hidden />
                  <p className="font-medium">
                    {serverOnline ? "點此選擇檔案，或拖放檔案到這裡" : "伺服器離線，上傳暫停"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    可一次選多個檔案；單檔上限 {formatBytes(maxFileBytes)}。
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  aria-hidden
                  tabIndex={-1}
                  onChange={(e) => {
                    void uploadFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />

                {uploads.length > 0 && (
                  <div className="space-y-2">
                    {uploads.map((item) => (
                      <div key={item.key} className="rounded-xl border p-3">
                        <div className="flex items-center gap-2">
                          <p className="min-w-0 flex-1 truncate text-sm font-medium" title={item.name}>
                            {item.name}
                          </p>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {formatBytes(item.size)}
                          </span>
                          {item.status === "uploading" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="min-h-11 shrink-0 rounded-lg"
                              onClick={() => cancelRef.current.get(item.key)?.()}
                            >
                              取消
                            </Button>
                          )}
                          {(item.status === "done" || item.status === "error") && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-11 w-11 shrink-0 rounded-lg"
                              aria-label={`移除上傳紀錄：${item.name}`}
                              onClick={() =>
                                setUploads((prev) => prev.filter((u) => u.key !== item.key))
                              }
                            >
                              <X className="h-4 w-4" aria-hidden />
                            </Button>
                          )}
                        </div>
                        {item.status === "error" ? (
                          <p role="alert" className="mt-1 text-sm text-destructive">{item.error}</p>
                        ) : (
                          <>
                            <div
                              role="progressbar"
                              aria-label={`${item.name} 上傳進度`}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={Math.round(item.percent)}
                              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary"
                            >
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${item.percent}%` }}
                              />
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
                              {item.status === "done"
                                ? "上傳完成"
                                : item.status === "waiting"
                                  ? "等待上傳…"
                                  : `上傳中 ${Math.floor(item.percent)}%`}
                            </p>
                          </>
                        )}
                      </div>
                    ))}
                    {uploads.every((u) => u.status === "done" || u.status === "error") && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 rounded-lg"
                        onClick={() => setUploads([])}
                      >
                        清除上傳紀錄
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* 篩選 / 搜尋 / 排序 */}
          <div className="flex flex-wrap items-center gap-2">
            <SearchField
              id="personal-file-search"
              label="搜尋檔名"
              placeholder="搜尋檔名"
              value={query}
              onChange={setQuery}
            />
            <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <SelectTrigger className="min-h-11 w-40 rounded-xl" aria-label="排序方式">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date-desc">日期：新到舊</SelectItem>
                <SelectItem value="date-asc">日期：舊到新</SelectItem>
                <SelectItem value="size-desc">大小：大到小</SelectItem>
                <SelectItem value="size-asc">大小：小到大</SelectItem>
                <SelectItem value="name">名稱</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="資料夾篩選">
            <Button
              size="sm"
              variant={folderFilter === ALL_FOLDERS ? "default" : "outline"}
              className="min-h-11 rounded-lg"
              aria-pressed={folderFilter === ALL_FOLDERS}
              onClick={() => setFolderFilter(ALL_FOLDERS)}
            >
              全部（{files.length}）
            </Button>
            <Button
              size="sm"
              variant={folderFilter === NO_FOLDER ? "default" : "outline"}
              className="min-h-11 rounded-lg"
              aria-pressed={folderFilter === NO_FOLDER}
              onClick={() => setFolderFilter(NO_FOLDER)}
            >
              未分類（{folderCounts.uncategorized}）
            </Button>
            {folders.map((folder) => (
              <Button
                key={folder}
                size="sm"
                variant={folderFilter === folder ? "default" : "outline"}
                className="min-h-11 rounded-lg"
                aria-pressed={folderFilter === folder}
                onClick={() => setFolderFilter(folder)}
              >
                {folder}（{folderCounts.counts.get(folder) ?? 0}）
              </Button>
            ))}
          </div>

          {/* 檔案清單 */}
          {files.length === 0 ? (
            <EmptyState
              title={viewingOther ? `${ownerName} 還沒有任何檔案` : "還沒有任何檔案"}
              hint={
                viewingOther
                  ? "這位使用者尚未上傳個人檔案。"
                  : serverOnline
                    ? "用上方上傳區選擇或拖放檔案，就會出現在這裡。"
                    : "校內伺服器離線中；恢復後即可上傳檔案。"
              }
            />
          ) : visibleFiles.length === 0 ? (
            <EmptyState
              title="沒有符合條件的檔案"
              hint="清除搜尋或切回「全部」看其他檔案。"
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    className="mt-2 min-h-11 rounded-xl"
                    onClick={() => {
                      setQuery("");
                      setFolderFilter(ALL_FOLDERS);
                    }}
                  >
                    清除篩選
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {visibleFiles.map((file) => {
                const folder = (file.folder ?? "").trim();
                const moveOptions = folder && !folders.includes(folder)
                  ? [folder, ...folders]
                  : folders;
                return (
                  <Card key={file.id} className="rounded-2xl">
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <FolderLock className="h-5 w-5" aria-hidden />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-semibold">{file.name}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                          <span>{formatBytes(file.size ?? 0)}</span>
                          <span aria-hidden>·</span>
                          <DateTime value={file.createdAt ?? file.updatedAt} withTime />
                          {folder ? (
                            <Badge variant="outline">{folder}</Badge>
                          ) : (
                            <Badge variant="secondary">未分類</Badge>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Select
                          value={folder || NO_FOLDER}
                          onValueChange={(v) => void moveFile(file, v)}
                          disabled={movingId === file.id}
                        >
                          <SelectTrigger
                            className="min-h-11 w-36 rounded-xl"
                            aria-label={`移動「${file.name}」到資料夾`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NO_FOLDER}>未分類</SelectItem>
                            {moveOptions.map((option) => (
                              <SelectItem key={option} value={option}>{option}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          variant="outline"
                          className="min-h-11 rounded-xl"
                          disabled={!serverOnline || downloadingId === file.id}
                          title={serverOnline ? undefined : "校內伺服器離線，下載暫停"}
                          onClick={() => void download(file)}
                        >
                          {downloadingId === file.id ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                          ) : (
                            <Download className="mr-2 h-4 w-4" aria-hidden />
                          )}
                          下載
                        </Button>
                        <Button
                          variant="outline"
                          className="min-h-11 rounded-xl"
                          onClick={() => {
                            setRenaming(file);
                            setRenameValue(file.name);
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" aria-hidden />
                          改名
                        </Button>
                        <Button
                          variant="outline"
                          className="min-h-11 rounded-xl text-destructive hover:text-destructive"
                          onClick={() => setDeleting(file)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                          刪除
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* 管理員區 */}
      {isAdmin && (
        <Card className="rounded-2xl">
          <CardContent className="space-y-5 p-5">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <ShieldCheck className="h-5 w-5" aria-hidden />
                管理員：配額與用量
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                設定每位使用者的預設配額，或個別調整；點「查看檔案」可檢視該使用者的檔案。
              </p>
            </div>

            {adminError && <LoadError message={adminError} onRetry={() => void loadAdmin()} />}

            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="default-quota">預設配額（GB）</Label>
                <Input
                  id="default-quota"
                  type="number"
                  min="0"
                  step="0.5"
                  inputMode="decimal"
                  value={defaultQuotaGb}
                  onChange={(e) => setDefaultQuotaGb(e.target.value)}
                  className="min-h-11 w-32 rounded-xl text-base md:text-sm"
                />
              </div>
              <Button
                className="min-h-11 rounded-xl"
                disabled={quotaBusy === "__default"}
                onClick={() => void saveQuota(null, defaultQuotaGb)}
              >
                {quotaBusy === "__default" ? "儲存中…" : "儲存預設配額"}
              </Button>
              {adminData && (
                <p className="pb-2 text-sm text-muted-foreground">
                  目前預設：{formatBytes(adminData.defaultQuotaBytes)}
                </p>
              )}
            </div>

            {!adminData && !adminError ? (
              <LoadingState label="使用者用量載入中…">
                <Skeleton className="h-24 w-full rounded-2xl" />
              </LoadingState>
            ) : adminData && adminData.users.length === 0 ? (
              <EmptyState title="尚無使用者用量資料" hint="有使用者上傳檔案後會顯示在這裡。" />
            ) : adminData ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th scope="col" className="py-2 pr-3 font-medium">使用者</th>
                      <th scope="col" className="py-2 pr-3 font-medium">用量</th>
                      <th scope="col" className="py-2 pr-3 font-medium">檔案數</th>
                      <th scope="col" className="py-2 pr-3 font-medium">配額</th>
                      <th scope="col" className="py-2 pr-3 font-medium">個別配額（GB）</th>
                      <th scope="col" className="py-2 font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adminData.users.map((user) => (
                      <tr key={user.id} className="border-b last:border-0">
                        <td className="py-3 pr-3">
                          <span className="font-medium">{user.name}</span>{" "}
                          <Badge variant="outline">{ROLE_LABELS[user.role] ?? user.role}</Badge>
                          {user.hasCustomQuota && (
                            <Badge variant="secondary" className="ml-1">自訂配額</Badge>
                          )}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          {formatBytes(user.usageBytes)}
                          {user.quotaBytes > 0 &&
                            `（${Math.min(100, (user.usageBytes / user.quotaBytes) * 100).toFixed(0)}%）`}
                        </td>
                        <td className="py-3 pr-3">{user.fileCount}</td>
                        <td className="py-3 pr-3 whitespace-nowrap">{formatBytes(user.quotaBytes)}</td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              min="0"
                              step="0.5"
                              inputMode="decimal"
                              aria-label={`${user.name} 的個別配額（GB）`}
                              placeholder={bytesToGbInput(user.quotaBytes)}
                              value={quotaInputs[user.id] ?? ""}
                              onChange={(e) =>
                                setQuotaInputs((prev) => ({ ...prev, [user.id]: e.target.value }))
                              }
                              className="min-h-11 w-24 rounded-xl text-base md:text-sm"
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              className="min-h-11 rounded-lg"
                              disabled={quotaBusy === user.id || !(quotaInputs[user.id] ?? "").trim()}
                              onClick={() => void saveQuota(user.id, quotaInputs[user.id] ?? "")}
                            >
                              {quotaBusy === user.id ? "儲存中…" : "儲存"}
                            </Button>
                          </div>
                        </td>
                        <td className="py-3">
                          <Button
                            variant={ownerId === user.id ? "default" : "outline"}
                            size="sm"
                            className="min-h-11 rounded-lg whitespace-nowrap"
                            disabled={ownerId === user.id}
                            onClick={() => {
                              setOwnerId(user.id);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                          >
                            {ownerId === user.id ? "檢視中" : "查看檔案"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      {/* 改名對話框 */}
      <Dialog open={!!renaming} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>改名</DialogTitle>
            <DialogDescription>輸入新的檔名（建議保留副檔名）。</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitRename();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="rename-input">檔名</Label>
              <Input
                id="rename-input"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                autoFocus
                className="min-h-11 rounded-xl text-base md:text-sm"
              />
            </div>
            <DialogFooter className="flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 rounded-xl"
                onClick={() => setRenaming(null)}
              >
                取消
              </Button>
              <Button type="submit" className="min-h-11 rounded-xl" disabled={renameBusy}>
                {renameBusy ? "儲存中…" : "儲存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 刪除確認 */}
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>刪除這個檔案？</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              「{deleting?.name}」將從校內伺服器永久刪除，刪除後無法復原。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11 rounded-xl">取消</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteBusy}
              onClick={(e) => {
                e.preventDefault();
                void submitDelete();
              }}
            >
              {deleteBusy ? "刪除中…" : "確定刪除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
