// 幹部簽核提交表單（2026-12-14）：說明文字 + 選用檔案（走既有 校內伺服器
// 分段上傳元件 upload-progress / file-upload）或貼上 https 連結。
// 同課已有 pending 時後端更新該筆；退回後可修改重交。
import { useId, useRef, useState } from "react";
import { NewWindowHint } from "@/components/external-link";
import { apiPost } from "@/lib/api";
import {
  startFileUpload,
  type FileUploadHandle,
  type FileUploadResult,
  type UploadProgress,
} from "@/lib/file-upload";
import { ServerFileLink } from "@/components/server-file-link";
import { UploadProgressView } from "@/components/upload-progress";
import {
  SIGNOFF_STATUS_LABEL,
  submitSignoff,
  type SignoffSubmission,
  type TrackId,
  type TrackLesson,
} from "@/lib/tracks-api";
import { signoffReadiness } from "@/lib/track-model";
import { SUBMIT_SHORTCUT_HINT, submitShortcutHandler } from "@/lib/submit-shortcut";
import { fieldErrorProps, signoffErrorFieldSuffix } from "@/lib/form-errors";
import { formatDate } from "@/lib/format";
import { DateTime } from "@/components/date-time";

export function SignoffStatusCard({ submission }: { submission: SignoffSubmission }) {
  // 走共用 formatDate：後端時間若損壞顯示「—」而非英文 Invalid Date。
  const submittedLabel = formatDate(submission.createdAt, true);
  const reviewedLabel = formatDate(submission.reviewedAt, true);
  const styles = {
    pending: "border-amber-300 bg-amber-50 dark:bg-amber-950",
    approved: "border-green-300 bg-green-50 dark:bg-green-950",
    rejected: "border-red-300 bg-red-50 dark:bg-red-950",
  } as const;
  return (
    <div className={`space-y-1 rounded-xl border p-3 text-sm ${styles[submission.status]}`}>
      <p className="font-bold">
        我的簽核狀態：{SIGNOFF_STATUS_LABEL[submission.status]}
        {submittedLabel !== "—" && (
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            提交於 <DateTime value={submission.createdAt} withTime />
          </span>
        )}
      </p>
      {submission.content && <p className="whitespace-pre-wrap">{submission.content}</p>}
      {submission.fileUrl && (
        <p>
          附件：
          <ServerFileLink fileRef={submission.fileUrl} fileName={submission.fileName} className="text-blue-600 underline">
            {submission.fileName || (submission.fileUrl.startsWith("srv:") ? "開啟附件" : submission.fileUrl)}<NewWindowHint />
          </ServerFileLink>
        </p>
      )}
      {submission.comment && (
        <p className={submission.status === "rejected" ? "rounded-lg bg-white/60 p-2 font-medium" : ""}>
          <span className="font-medium">
            幹部評語{submission.reviewerName ? `（${submission.reviewerName}）` : ""}：
          </span>
          {submission.comment}
        </p>
      )}
      {reviewedLabel !== "—" && submission.status !== "pending" && (
        <p className="text-xs text-muted-foreground">
          審核於 <DateTime value={submission.reviewedAt} withTime />
        </p>
      )}
      {submission.status === "pending" && (
        <p className="text-muted-foreground">
          下一步：等幹部審核即可，不用重複提交；若要補資料，在下方重新提交會更新這筆待簽核內容。
        </p>
      )}
      {submission.status === "rejected" && (
        <p className="font-medium">
          下一步：依上方評語逐項修改，改完在下方重新提交（說明裡寫清楚這次改了什麼）。
        </p>
      )}
      {submission.status === "approved" && (
        <p className="text-muted-foreground">下一步：本課已通過，前往下一課。</p>
      )}
    </div>
  );
}

export function SignoffForm({
  track,
  lesson,
  existing,
  prefillContent = "",
  checklistTotal = 0,
  checklistChecked = 0,
  onSubmitted,
}: {
  track: TrackId;
  lesson: TrackLesson;
  existing: SignoffSubmission | null;
  prefillContent?: string;
  checklistTotal?: number;
  checklistChecked?: number;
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
  const [selfChecks, setSelfChecks] = useState({
    taskMatched: false,
    resultDescribed: false,
    attachmentOpenable: false,
  });
  const uploadHandleRef = useRef<FileUploadHandle | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const errorSuffix = signoffErrorFieldSuffix(error);
  const errorFieldId = errorSuffix ? `${uid}-${errorSuffix}` : null;
  // 已上傳成功的檔案快取：簽核 POST 失敗重試時不重傳整檔（避免 Drive 重複檔）。
  const uploadedRef = useRef<{ file: File; url: string; name: string } | null>(null);

  if (existing?.status === "approved") {
    return (
      <p className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">
        ✓ 本課已由幹部核准通過，不需再提交。
      </p>
    );
  }

  const readiness = signoffReadiness({
    content,
    hasFile: Boolean(file),
    link,
    checklistTotal,
    checklistChecked,
    selfChecks,
  });

  const submit = async () => {
    if (busy) return;
    if (!readiness.canSubmit) {
      const first = readiness.items.find((i) => !i.ok);
      setError(`提交前檢查未完成：${first?.fix ?? "請完成下方檢查清單。"}`);
      return;
    }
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
        const uploadedFile = await handle.promise;
        const url = uploadedFile.id || null;
        if (!url) {
          throw new Error("檔案已上傳但未取得編號，請重新上傳。");
        }
        fileUrl = url;
        fileName = uploadedFile.name || file.name;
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
          onKeyDown={submitShortcutHandler(() => void submit())}
          rows={4}
          maxLength={4000}
          placeholder="例如：完成支架加工，孔距量測 60.1 mm，附上成品照片。"
          className="mt-1 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal"
        />
      </label>
      <label className="block text-sm font-medium">
        附上檔案（選用，照片/截圖/STL/STEP 等，上傳至隊上 校內伺服器）
        <input
          id={`${uid}-file`}
          {...fieldErrorProps(error, `${uid}-error`, `${uid}-file`, errorFieldId)}
          type="file"
          onChange={(e) => { uploadedRef.current = null; setFile(e.target.files?.[0] ?? null); e.target.value = ""; }}
          className="mt-1 block w-full text-sm font-normal"
        />
      </label>
      {file && <p role="status" className="text-xs text-muted-foreground">已選擇：{file.name}</p>}
      <label className="block text-sm font-medium">
        或貼上檔案連結（選用，https）
        <input
          id={`${uid}-link`}
          {...fieldErrorProps(error, `${uid}-error`, `${uid}-link`, errorFieldId)}
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://…"
          className="mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal"
        />
      </label>
      <UploadProgressView
        progress={uploadProgress}
        fileName={file?.name}
        error={uploadError}
        onCancel={() => uploadHandleRef.current?.cancel()}
        onRetry={() => void submit()}
      />
      <fieldset className="space-y-1 rounded-xl border p-3">
        <legend className="px-1 text-sm font-medium">提交前檢查（全部完成才能送出）</legend>
        {readiness.items.map((item) => {
          const selfKey =
            item.id === "self-task"
              ? "taskMatched"
              : item.id === "self-result"
                ? "resultDescribed"
                : item.id === "self-attachment"
                  ? "attachmentOpenable"
                  : null;
          if (selfKey) {
            return (
              <label key={item.id} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selfChecks[selfKey]}
                  onChange={(e) =>
                    setSelfChecks((prev) => ({ ...prev, [selfKey]: e.target.checked }))
                  }
                  className="h-5 w-5 shrink-0"
                />
                <span>{item.label}</span>
              </label>
            );
          }
          return (
            <p key={item.id} className={`flex min-h-11 items-center gap-2 text-sm ${item.ok ? "text-green-700" : "text-amber-800"}`}>
              <span aria-hidden>{item.ok ? "✓" : "○"}</span>
              <span>
                {item.label}
                {!item.ok && <span className="block text-xs">{item.fix}</span>}
              </span>
            </p>
          );
        })}
      </fieldset>
      {error && <p id={`${uid}-error`} role="alert" className="text-sm text-red-600">{error}</p>}
      {notice && <p role="status" className="text-sm font-medium text-green-700">{notice}</p>}
      <button
        type="button"
        disabled={busy || !readiness.canSubmit}
        onClick={() => void submit()}
        className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? "提交中…" : existing?.status === "pending" ? "更新待簽核內容" : "提交幹部簽核"}
      </button>
      <span className="ml-2 text-xs text-muted-foreground">在提交說明框內 {SUBMIT_SHORTCUT_HINT}（檢查清單未完成時會提示缺項，不會直接送出）。</span>
    </div>
  );
}
