import { AlertCircle, Loader2, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  formatBytes,
  formatEta,
  formatSpeed,
  type UploadProgress,
} from "@/lib/drive-upload";

interface UploadProgressViewProps {
  /** 目前上傳進度；null 且無錯誤時不顯示。 */
  progress: UploadProgress | null;
  fileName?: string;
  /** 失敗訊息（中文）；有值時顯示錯誤與重試按鈕。 */
  error?: string | null;
  onCancel?: () => void;
  onRetry?: () => void;
}

const PHASE_LABEL: Record<UploadProgress["phase"], string> = {
  preparing: "準備上傳…",
  uploading: "上傳中…",
  finalizing: "上傳完成，處理中…",
  done: "上傳完成",
};

/**
 * 檔案上傳進度 UI（課程／作業共用）：進度條、百分比、已上傳／總大小、
 * 目前速度、預估剩餘時間、取消按鈕；失敗顯示中文錯誤與重試。
 */
export function UploadProgressView({
  progress,
  fileName,
  error,
  onCancel,
  onRetry,
}: UploadProgressViewProps) {
  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="break-words text-destructive">{error}</p>
          {onRetry && (
            <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={onRetry}>
              <RotateCcw className="mr-1 h-3.5 w-3.5" />
              重新上傳
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!progress) return null;

  const percent = Math.floor(progress.percent);
  const uploading = progress.phase === "uploading";
  const busy = progress.phase !== "done";

  return (
    <div className="space-y-2 rounded-xl border bg-muted/40 p-3" aria-busy={busy}>
      {/* 只播報階段變化（準備→上傳中→處理中→完成）；百分比/速度/ETA 每秒變動，
          放進 aria-live 會讓螢幕閱讀器反覆播報整段。百分比可由進度條查詢。 */}
      <span role="status" aria-live="polite" className="sr-only">
        {fileName ? `${fileName} · ` : ""}
        {PHASE_LABEL[progress.phase]}
      </span>
      <div className="flex items-center gap-2 text-sm">
        {busy && <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-primary" />}
        <span aria-hidden="true" className="min-w-0 flex-1 break-all font-medium">
          {fileName ? `${fileName} · ` : ""}
          {PHASE_LABEL[progress.phase]}
        </span>
        <span aria-hidden="true" className="shrink-0 tabular-nums font-semibold">{percent}%</span>
        {onCancel && busy && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 shrink-0 rounded-lg px-2 text-destructive hover:text-destructive"
            onClick={onCancel}
          >
            <X className="mr-1 h-3.5 w-3.5" />
            取消上傳
          </Button>
        )}
      </div>
      <Progress value={progress.percent} className="h-2.5" aria-label="上傳進度" />
      <div aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-muted-foreground">
        <span>
          {formatBytes(progress.loaded)} / {formatBytes(progress.total)}
        </span>
        {uploading && (
          <>
            <span>速度 {formatSpeed(progress.speedBps)}</span>
            <span>預估剩餘 {formatEta(progress.etaSeconds)}</span>
          </>
        )}
      </div>
    </div>
  );
}
