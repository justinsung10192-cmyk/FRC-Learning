// 幹部簽核提交表單（2026-12-14）：說明文字 + 選用檔案（走既有 Google Drive
// 分段上傳元件 upload-progress / drive-upload）或貼上 https 連結。
// 同課已有 pending 時後端更新該筆；退回後可修改重交。
import { useRef, useState } from "react";
import { apiPost } from "@/lib/api";
import {
  startDriveUpload,
  type DriveUploadHandle,
  type DriveUploadResult,
  type UploadProgress,
} from "@/lib/drive-upload";
import { UploadProgressView } from "@/components/upload-progress";
import {
  SIGNOFF_STATUS_LABEL,
  submitSignoff,
  type SignoffSubmission,
  type TrackId,
  type TrackLesson,
} from "@/lib/tracks-api";

export function SignoffStatusCard({ submission }: { submission: SignoffSubmission }) {
  const styles = {
    pending: "border-amber-300 bg-amber-50 dark:bg-amber-950",
    approved: "border-green-300 bg-green-50 dark:bg-green-950",
    rejected: "border-red-300 bg-red-50 dark:bg-red-950",
  } as const;
  return (
    <div className={`space-y-1 rounded-xl border p-3 text-sm ${styles[submission.status]}`}>
      <p className="font-bold">
        我的簽核狀態：{SIGNOFF_STATUS_LABEL[submission.status]}
        {submission.createdAt && (
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            提交於 {new Date(submission.createdAt).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}
          </span>
        )}
      </p>
      {submission.content && <p className="whitespace-pre-wrap">{submission.content}</p>}
      {submission.fileUrl && (
        <p>
          附件：
          <a href={submission.fileUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">
            {submission.fileName || submission.fileUrl}
          </a>
        </p>
      )}
      {submission.comment && (
        <p>
          <span className="font-medium">幹部評語：</span>
          {submission.comment}
        </p>
      )}
      {submission.status === "pending" && (
        <p className="text-muted-foreground">幹部審核中；重新提交會更新這筆待簽核內容。</p>
      )}
      {submission.status === "rejected" && (
        <p className="text-muted-foreground">依評語修改後，在下方重新提交。</p>
      )}
    </div>
  );
}

export function SignoffForm({
  track,
  lesson,
  existing,
  prefillContent = "",
  onSubmitted,
}: {
  track: TrackId;
  lesson: TrackLesson;
  existing: SignoffSubmission | null;
  prefillContent?: string;
  onSubmitted: (submission: SignoffSubmission | null) => void;
}) {
  const [content, setContent] = useState(prefillContent);
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadHandleRef = useRef<DriveUploadHandle | null>(null);
  // 已上傳成功的檔案快取：簽核 POST 失敗重試時不重傳整檔（避免 Drive 重複檔）。
  const uploadedRef = useRef<{ file: File; url: string; name: string } | null>(null);

  if (existing?.status === "approved") {
    return (
      <p className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">
        ✓ 本課已由幹部核准通過，不需再提交。
      </p>
    );
  }

  const submit = async () => {
    if (busy) return;
    setError("");
    setNotice("");
    const trimmedLink = link.trim();
    if (trimmedLink && !/^https:\/\//i.test(trimmedLink)) {
      setError("檔案連結必須是 https 開頭。");
      return;
    }
    if (!content.trim() && !file && !trimmedLink) {
      setError("請填寫提交說明，或附上檔案/連結（至少一項）。");
      return;
    }
    setBusy(true);
    setUploadError(null);
    setUploadProgress(null);

    let fileUrl: string | null = trimmedLink || null;
    let fileName: string | null = null;

    if (file && uploadedRef.current?.file === file) {
      fileUrl = uploadedRef.current.url;
      fileName = uploadedRef.current.name;
    } else if (file) {
      try {
        const handle = startDriveUpload(
          file,
          {
            createSession: (f) =>
              apiPost<{ sessionUrl: string }>("/api/drive/upload-session", {
                fileName: f.name,
                fileType: f.type || undefined,
                fileSize: f.size,
              }),
            finalize: (fileId) =>
              apiPost<DriveUploadResult>("/api/drive/finalize", { fileId }),
          },
          setUploadProgress,
        );
        uploadHandleRef.current = handle;
        const driveFile = await handle.promise;
        const url = driveFile.webViewLink || driveFile.downloadUrl || null;
        if (!url) {
          throw new Error("檔案已上傳但未取得連結，請改貼上檔案連結後再提交。");
        }
        fileUrl = url;
        fileName = driveFile.name || file.name;
        uploadedRef.current = { file, url, name: fileName };
      } catch (err) {
        const message = err instanceof Error ? err.message : "上傳失敗，請重新上傳。";
        setBusy(false);
        setUploadProgress(null);
        if (message !== "已取消上傳") {
          setUploadError(message);
          setError(`檔案上傳失敗：${message}`);
        }
        return;
      } finally {
        uploadHandleRef.current = null;
      }
    }

    try {
      const { submission, updated } = await submitSignoff({
        track,
        lessonId: lesson.id,
        content: content.trim(),
        fileUrl,
        fileName,
      });
      setNotice(
        updated
          ? "已更新待簽核內容，幹部會看到最新版本。"
          : "已提交待簽核，幹部審核後會通知你。",
      );
      setFile(null);
      uploadedRef.current = null;
      onSubmitted(submission);
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交失敗，請稍後再試。");
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">
        提交說明（做了什麼、量測結果、遇到什麼問題）
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={4}
          maxLength={4000}
          placeholder="例如：完成支架加工，孔距量測 60.1 mm，附上成品照片。"
          className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal"
        />
      </label>
      <label className="block text-sm font-medium">
        附上檔案（選用，照片/截圖/STL/STEP 等，上傳至隊上 Google Drive）
        <input
          type="file"
          onChange={(e) => { uploadedRef.current = null; setFile(e.target.files?.[0] ?? null); }}
          className="mt-1 block w-full text-sm font-normal"
        />
      </label>
      {file && <p className="text-xs text-muted-foreground">已選擇：{file.name}</p>}
      <label className="block text-sm font-medium">
        或貼上檔案連結（選用，https）
        <input
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://…"
          className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-sm font-normal"
        />
      </label>
      <UploadProgressView
        progress={uploadProgress}
        fileName={file?.name}
        error={uploadError}
        onCancel={() => uploadHandleRef.current?.cancel()}
        onRetry={() => void submit()}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      {notice && <p className="text-sm font-medium text-green-700">{notice}</p>}
      <button
        type="button"
        disabled={busy}
        onClick={() => void submit()}
        className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? "提交中…" : existing?.status === "pending" ? "更新待簽核內容" : "提交幹部簽核"}
      </button>
    </div>
  );
}
