// 校內伺服器分段上傳（取代 Google Drive，2026-12-17）。
// 流程：向 Worker POST /api/files/upload-session 取得 fileId + 簽名 token +
// tunnel 直連網址，再以 XMLHttpRequest 分段（8MB）PUT 直傳校內伺服器，
// 支援進度/速度/ETA、取消、失敗後查 offset 斷點續傳；完成後呼叫
// /api/files/finalize 登記。校內伺服器離線時 Worker 回 503 明確訊息。

export const UPLOAD_CHUNK_SIZE = 8 * 1024 * 1024;
export const UPLOAD_MAX_BYTES = 20 * 1024 * 1024 * 1024; // 與後端一致：20 GB
const MAX_CONSECUTIVE_FAILURES = 5;

export interface FileUploadResult {
  /** srv:<fileId> 參照（存入課程/繳交資料）。 */
  id: string;
  fileId?: string;
  name?: string;
  mimeType?: string;
  size?: number | string;
  webViewLink?: string;
  downloadUrl?: string;
  previewUrl?: string;
}

export type UploadPhase = "preparing" | "uploading" | "finalizing" | "done";

export interface UploadProgress {
  phase: UploadPhase;
  loaded: number;
  total: number;
  percent: number;
  speedBps: number | null;
  etaSeconds: number | null;
}

export type FileUploadErrorCode =
  | "not-configured"
  | "cancelled"
  | "too-large"
  | "empty-file"
  | "network"
  | "server";

export class FileUploadError extends Error {
  code: FileUploadErrorCode;
  constructor(code: FileUploadErrorCode, message: string) {
    super(message);
    this.name = "FileUploadError";
    this.code = code;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let i = 1; i < units.length && value >= 1024; i++) {
    value /= 1024;
    unit = units[i];
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${unit}`;
}

export function formatSpeed(speedBps: number | null): string {
  if (speedBps == null || !Number.isFinite(speedBps) || speedBps <= 0) return "計算中…";
  return `${formatBytes(speedBps)}/s`;
}

export function formatEta(etaSeconds: number | null): string {
  if (etaSeconds == null || !Number.isFinite(etaSeconds) || etaSeconds < 0) return "計算中…";
  const s = Math.ceil(etaSeconds);
  if (s < 60) return `約 ${s} 秒`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 === 0 ? `約 ${m} 分` : `約 ${m} 分 ${s % 60} 秒`;
  const h = Math.floor(m / 60);
  return m % 60 === 0 ? `約 ${h} 小時` : `約 ${h} 小時 ${m % 60} 分`;
}

export class SpeedTracker {
  private lastLoaded: number | null = null;
  private lastTimeMs: number | null = null;
  private emaBps: number | null = null;

  sample(loaded: number, nowMs: number): number | null {
    if (this.lastLoaded == null || this.lastTimeMs == null) {
      this.lastLoaded = loaded;
      this.lastTimeMs = nowMs;
      return this.emaBps;
    }
    const dtMs = nowMs - this.lastTimeMs;
    const dBytes = loaded - this.lastLoaded;
    if (dBytes < 0) {
      this.lastLoaded = loaded;
      this.lastTimeMs = nowMs;
      return this.emaBps;
    }
    if (dtMs < 100) return this.emaBps;
    const instant = (dBytes / dtMs) * 1000;
    const alpha = 1 - Math.exp(-dtMs / 3000);
    this.emaBps = this.emaBps == null ? instant : this.emaBps + alpha * (instant - this.emaBps);
    this.lastLoaded = loaded;
    this.lastTimeMs = nowMs;
    return this.emaBps;
  }

  get speedBps(): number | null {
    return this.emaBps;
  }
}

export interface UploadSession {
  fileId: string;
  token: string;
  uploadBaseUrl: string;
  chunkSize?: number;
}

export interface FileUploadDeps {
  createSession: (file: File) => Promise<UploadSession>;
  finalize: (fileId: string, file: File) => Promise<FileUploadResult>;
  xhrFactory?: () => XMLHttpRequest;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  chunkSize?: number;
}

export interface FileUploadHandle {
  promise: Promise<FileUploadResult>;
  cancel: () => void;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function startFileUpload(
  file: File,
  deps: FileUploadDeps,
  onProgress?: (progress: UploadProgress) => void,
): FileUploadHandle {
  const total = file.size;
  const xhrFactory = deps.xhrFactory ?? (() => new XMLHttpRequest());
  const fetchFn = deps.fetchFn ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? (() => Date.now());
  const tracker = new SpeedTracker();

  let cancelled = false;
  let currentXhr: XMLHttpRequest | null = null;

  function emit(phase: UploadPhase, loaded: number) {
    if (!onProgress) return;
    const clamped = Math.max(0, Math.min(loaded, total));
    const speed = phase === "uploading" ? tracker.sample(clamped, now()) : tracker.speedBps;
    const remaining = total - clamped;
    onProgress({
      phase,
      loaded: clamped,
      total,
      percent: total > 0 ? Math.min(100, (clamped / total) * 100) : 0,
      speedBps: speed,
      etaSeconds: speed && speed > 0 ? remaining / speed : null,
    });
  }

  function putChunk(session: UploadSession, offset: number, blob: Blob): Promise<{ status: number; offset?: number }> {
    return new Promise((resolve, reject) => {
      const xhr = xhrFactory();
      currentXhr = xhr;
      xhr.open("PUT", `${session.uploadBaseUrl}/chunk?offset=${offset}`);
      xhr.setRequestHeader("X-File-Token", session.token);
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) emit("uploading", offset + event.loaded);
      };
      xhr.onload = () => {
        currentXhr = null;
        let serverOffset: number | undefined;
        try {
          const data = JSON.parse(xhr.responseText || "{}");
          if (typeof data.offset === "number") serverOffset = data.offset;
        } catch { /* 忽略 */ }
        resolve({ status: xhr.status, offset: serverOffset });
      };
      xhr.onerror = () => {
        currentXhr = null;
        reject(new FileUploadError("network", "網路連線中斷"));
      };
      xhr.onabort = () => {
        currentXhr = null;
        reject(new FileUploadError("cancelled", "已取消上傳"));
      };
      xhr.send(blob);
    });
  }

  async function queryOffset(session: UploadSession): Promise<number | null> {
    try {
      const res = await fetchFn(`${session.uploadBaseUrl}/status`, {
        headers: { "X-File-Token": session.token },
      });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      return data && typeof data.offset === "number" ? data.offset : null;
    } catch {
      return null;
    }
  }

  async function run(): Promise<FileUploadResult> {
    if (total <= 0) throw new FileUploadError("empty-file", "檔案是空的，無法上傳。");
    if (total > UPLOAD_MAX_BYTES) throw new FileUploadError("too-large", "檔案太大，單一檔案上限為 20 GB。");
    emit("preparing", 0);
    let session: UploadSession;
    try {
      session = await deps.createSession(file);
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message.includes("離線") || message.includes("尚未設定")) {
        throw new FileUploadError("not-configured", "校內伺服器目前離線，上傳暫時不可用，請稍後再試。");
      }
      // 準備階段（建立上傳工作階段）網路失敗時瀏覽器只給英文
      // 「Failed to fetch」等訊息，換成中文＋下一步；後端回的中文
      // 具體原因（權限/容量等）原樣保留，不被泛用文案蓋掉。
      if (!/[\u4e00-\u9fff]/.test(message)) {
        throw new FileUploadError("network", "上傳準備失敗，請檢查網路後重新上傳。");
      }
      throw err;
    }
    if (cancelled) throw new FileUploadError("cancelled", "已取消上傳");
    const chunkSize = deps.chunkSize ?? session.chunkSize ?? UPLOAD_CHUNK_SIZE;
    let offset = 0;
    let failures = 0;
    emit("uploading", 0);
    while (offset < total) {
      if (cancelled) throw new FileUploadError("cancelled", "已取消上傳");
      const end = Math.min(offset + chunkSize, total);
      try {
        const res = await putChunk(session, offset, file.slice(offset, end));
        if (res.status >= 200 && res.status < 300) {
          offset = typeof res.offset === "number" ? res.offset : end;
          failures = 0;
          emit("uploading", offset);
        } else if (res.status === 409 && typeof res.offset === "number") {
          // 伺服器已收到不同 offset（斷點續傳對齊）。
          offset = res.offset;
          failures = 0;
        } else if (res.status === 507) {
          throw new FileUploadError("server", "校內伺服器儲存空間不足，請聯絡管理者。");
        } else if (res.status === 401 || res.status === 403) {
          throw new FileUploadError("server", "上傳授權已失效，請重新上傳。");
        } else {
          throw new FileUploadError("network", `上傳失敗（HTTP ${res.status}），將自動重試…`);
        }
      } catch (err) {
        if (err instanceof FileUploadError && (err.code === "cancelled" || err.code === "server")) throw err;
        failures++;
        if (failures > MAX_CONSECUTIVE_FAILURES) {
          throw new FileUploadError("network", "網路連線中斷多次，上傳失敗。請確認網路後重新上傳（已上傳部分會續傳）。");
        }
        await sleep(Math.min(1000 * 2 ** failures, 15000));
        const serverOffset = await queryOffset(session);
        if (serverOffset != null) offset = serverOffset;
      }
    }
    emit("finalizing", total);
    // 通知校內伺服器完成（寫 meta），再向 Worker 登記。
    const completeRes = await fetchFn(`${session.uploadBaseUrl}/complete`, {
      method: "POST",
      headers: { "X-File-Token": session.token },
    }).catch(() => null);
    if (!completeRes || !completeRes.ok) {
      throw new FileUploadError("server", "上傳完成確認失敗，請重新上傳（已上傳部分會續傳）。");
    }
    const result = await deps.finalize(session.fileId, file);
    if (!result?.id) throw new Error("上傳失敗：未取得檔案編號，請重新上傳。");
    emit("done", total);
    return result;
  }

  const promise = run();
  return {
    promise,
    cancel: () => {
      cancelled = true;
      currentXhr?.abort();
    },
  };
}
