// Google Drive resumable upload（瀏覽器分段直傳 Google Drive）。
//
// 為什麼不用舊的 /api/drive/upload：舊路徑把整包檔案 POST 給 Worker 再轉傳，
// 受 Cloudflare 請求大小與 Worker 記憶體限制，約 100MB 就爆，數 GB 不可能。
// 新架構：先向後端 POST /api/drive/upload-session 拿 Google Drive session URL，
// 再用 XMLHttpRequest 分段（8MB）PUT 直傳 Google Drive，天然有 upload progress；
// 完成後呼叫 /api/drive/finalize 設權限並拿檔案資訊。
//
// 本模組不 import api.ts（後端呼叫用相依注入），方便 scripts/test-upload.mjs
// 用 mock XHR／mock 後端直接 import 本檔測協定邏輯。

import { fetchWithTimeout, BEST_EFFORT_TIMEOUT_MS } from "./fetch-timeout.ts";

export const UPLOAD_CHUNK_SIZE = 8 * 1024 * 1024; // 8MB（須為 256KB 倍數）
export const UPLOAD_MAX_BYTES = 20 * 1024 * 1024 * 1024; // 與後端一致：20 GB
const MAX_CONSECUTIVE_FAILURES = 5; // 連續失敗重試上限（成功一段後重置）

export interface DriveUploadResult {
  id: string;
  name?: string;
  mimeType?: string;
  size?: number | string;
  webViewLink?: string;
  downloadUrl?: string;
  previewUrl?: string;
  thumbnailUrl?: string;
}

export type UploadPhase = "preparing" | "uploading" | "finalizing" | "done";

export interface UploadProgress {
  phase: UploadPhase;
  /** 已確認送達 Google Drive 的位元組數（含目前段落進行中的部分）。 */
  loaded: number;
  total: number;
  /** 0–100。 */
  percent: number;
  /** 近期平均速度（bytes/sec），尚無足夠樣本時為 null。 */
  speedBps: number | null;
  /** 預估剩餘秒數，無法估計時為 null。 */
  etaSeconds: number | null;
}

export type DriveUploadErrorCode =
  | "not-configured"
  | "cancelled"
  | "too-large"
  | "empty-file"
  | "network"
  | "server";

export class DriveUploadError extends Error {
  code: DriveUploadErrorCode;
  constructor(code: DriveUploadErrorCode, message: string) {
    super(message);
    this.name = "DriveUploadError";
    this.code = code;
  }
}

// ---------- 純函數：分段規劃 ----------

export interface ChunkPlan {
  start: number;
  /** 含尾端（Content-Range 用）。 */
  endInclusive: number;
  length: number;
}

/** 從 offset 起的下一段；offset 已達 total 時回 null。 */
export function planChunk(
  offset: number,
  total: number,
  chunkSize: number = UPLOAD_CHUNK_SIZE,
): ChunkPlan | null {
  if (offset >= total) return null;
  const endExclusive = Math.min(offset + chunkSize, total);
  return { start: offset, endInclusive: endExclusive - 1, length: endExclusive - offset };
}

/** 解析 Google Drive 308 回應的 Range header（例如 "bytes=0-8388607"），回下一個 offset。 */
export function parseRangeHeader(header: string | null | undefined): number | null {
  if (!header) return null;
  const m = /^bytes=0-(\d+)$/.exec(header.trim());
  if (!m) return null;
  return Number(m[1]) + 1;
}

export function contentRangeHeader(plan: ChunkPlan, total: number): string {
  return `bytes ${plan.start}-${plan.endInclusive}/${total}`;
}

// ---------- 純函數：格式化 ----------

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

// ---------- 速度追蹤（EMA 防抖） ----------

export class SpeedTracker {
  private lastLoaded: number | null = null;
  private lastTimeMs: number | null = null;
  private emaBps: number | null = null;

  /** 餵入目前累計已上傳量與時間（ms），回傳平滑後的速度（bytes/sec）。 */
  sample(loaded: number, nowMs: number): number | null {
    if (this.lastLoaded == null || this.lastTimeMs == null) {
      this.lastLoaded = loaded;
      this.lastTimeMs = nowMs;
      return this.emaBps;
    }
    const dtMs = nowMs - this.lastTimeMs;
    const dBytes = loaded - this.lastLoaded;
    // 太密集的事件（<100ms）先累積，避免瞬時速度亂跳；倒退（重試續傳）直接重置基準。
    if (dBytes < 0) {
      this.lastLoaded = loaded;
      this.lastTimeMs = nowMs;
      return this.emaBps;
    }
    if (dtMs < 100) return this.emaBps;
    const instant = (dBytes / dtMs) * 1000;
    // 時間加權 EMA：約 3 秒時間常數，速度變化能跟上又不抖。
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

// ---------- 上傳引擎 ----------

export interface DriveUploadDeps {
  /** 向後端建立 session，回傳 Google Drive session URL。 */
  createSession: (file: File) => Promise<{ sessionUrl: string }>;
  /** 直傳完成後請後端設權限並回傳檔案資訊。 */
  finalize: (fileId: string) => Promise<DriveUploadResult>;
  /** 測試注入用；預設 new XMLHttpRequest()。 */
  xhrFactory?: () => XMLHttpRequest;
  /** 測試注入用；預設 setTimeout。 */
  sleep?: (ms: number) => Promise<void>;
  /** 測試注入用；預設 Date.now。 */
  now?: () => number;
  chunkSize?: number;
}

export interface DriveUploadHandle {
  promise: Promise<DriveUploadResult>;
  cancel: () => void;
}

interface ChunkResponse {
  status: number;
  range: string | null;
  responseText: string;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isNotConfiguredError(err: unknown): boolean {
  return err instanceof Error && err.message.includes("檔案上傳服務尚未設定");
}

export function startDriveUpload(
  file: File,
  deps: DriveUploadDeps,
  onProgress?: (progress: UploadProgress) => void,
): DriveUploadHandle {
  const total = file.size;
  const chunkSize = deps.chunkSize ?? UPLOAD_CHUNK_SIZE;
  const xhrFactory = deps.xhrFactory ?? (() => new XMLHttpRequest());
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? (() => Date.now());
  const tracker = new SpeedTracker();

  let cancelled = false;
  let sessionUrl: string | null = null;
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
      etaSeconds:
        phase === "done"
          ? 0
          : speed != null && speed > 0 && remaining > 0
            ? remaining / speed
            : remaining === 0
              ? 0
              : null,
    });
  }

  function throwIfCancelled() {
    if (cancelled) throw new DriveUploadError("cancelled", "已取消上傳");
  }

  async function cancellableSleep(ms: number) {
    // 分段睡，取消時能即時中斷退避等待。
    let waited = 0;
    while (waited < ms) {
      throwIfCancelled();
      const step = Math.min(200, ms - waited);
      await sleep(step);
      waited += step;
    }
    throwIfCancelled();
  }

  function putChunk(
    url: string,
    body: Blob | null,
    rangeHeader: string,
    onChunkProgress?: (loadedInChunk: number) => void,
  ): Promise<ChunkResponse> {
    return new Promise((resolve, reject) => {
      const xhr = xhrFactory();
      currentXhr = xhr;
      xhr.open("PUT", url, true);
      xhr.setRequestHeader("Content-Range", rangeHeader);
      if (body) xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      if (xhr.upload && onChunkProgress) {
        xhr.upload.onprogress = (e: ProgressEvent) => {
          if (e.lengthComputable) onChunkProgress(e.loaded);
        };
      }
      xhr.onload = () => {
        if (currentXhr === xhr) currentXhr = null;
        resolve({
          status: xhr.status,
          range: xhr.getResponseHeader("Range"),
          responseText: xhr.responseText ?? "",
        });
      };
      xhr.onerror = () => {
        if (currentXhr === xhr) currentXhr = null;
        reject(new DriveUploadError("network", "網路連線中斷"));
      };
      xhr.onabort = () => {
        if (currentXhr === xhr) currentXhr = null;
        reject(new DriveUploadError("cancelled", "已取消上傳"));
      };
      xhr.send(body ?? undefined);
    });
  }

  async function createSession(): Promise<string> {
    try {
      const data = await deps.createSession(file);
      if (!data?.sessionUrl) throw new Error("上傳準備失敗，請檢查網路後重新上傳。");
      return data.sessionUrl;
    } catch (err) {
      if (isNotConfiguredError(err)) {
        throw new DriveUploadError(
          "not-configured",
          "檔案上傳服務尚未設定，請聯絡管理員設定 Google Drive 憑證後再試。",
        );
      }
      throw err instanceof Error ? err : new Error("建立上傳工作階段失敗，請稍後再試。");
    }
  }

  async function run(): Promise<DriveUploadResult> {
    if (total <= 0) throw new DriveUploadError("empty-file", "檔案是空的，無法上傳。");
    if (total > UPLOAD_MAX_BYTES) {
      throw new DriveUploadError("too-large", "檔案太大，單一檔案上限為 20 GB。");
    }

    emit("preparing", 0);
    sessionUrl = await createSession();
    if (cancelled) {
      // 取消發生在建立 session 期間：通知 Google Drive 取消剛建好的 session。
      try {
        void fetchWithTimeout(sessionUrl, { method: "DELETE" }, BEST_EFFORT_TIMEOUT_MS).catch(() => undefined);
      } catch {
        // 忽略
      }
      throwIfCancelled();
    }

    let offset = 0;
    let consecutiveFailures = 0;
    let recreatedSession = false;
    let fileResource: { id?: string } | null = null;

    emit("uploading", 0);
    while (offset < total) {
      throwIfCancelled();
      const plan = planChunk(offset, total, chunkSize);
      if (!plan) break;
      const chunk = file.slice(plan.start, plan.endInclusive + 1);
      let res: ChunkResponse;
      try {
        res = await putChunk(sessionUrl, chunk, contentRangeHeader(plan, total), (loadedInChunk) => {
          emit("uploading", plan.start + Math.min(loadedInChunk, plan.length));
        });
      } catch (err) {
        if (err instanceof DriveUploadError && err.code === "cancelled") throw err;
        // 網路錯誤：退避後先查 session 狀態，從 Google Drive 已收到的 offset 續傳。
        consecutiveFailures++;
        if (consecutiveFailures > MAX_CONSECUTIVE_FAILURES) {
          throw new DriveUploadError(
            "network",
            "上傳多次失敗，請檢查網路後重新上傳（大檔案建議使用穩定網路）。",
          );
        }
        await cancellableSleep(Math.min(1000 * 2 ** (consecutiveFailures - 1), 15000));
        const recovered = await querySessionOffset();
        if (recovered === "done") break;
        if (recovered === "expired") {
          await recreateSessionOnce();
          offset = 0;
        } else if (typeof recovered === "number") {
          offset = recovered;
        }
        emit("uploading", offset);
        continue;
      }

      if (res.status === 200 || res.status === 201) {
        fileResource = parseFileResource(res.responseText);
        offset = total;
        break;
      }
      if (res.status === 308) {
        const next = parseRangeHeader(res.range);
        offset = next != null && next > offset ? next : plan.endInclusive + 1;
        consecutiveFailures = 0;
        emit("uploading", offset);
        continue;
      }
      if (res.status === 404) {
        // session 過期（Google Drive session 有效期約一週，或已被取消）：重建一次從頭傳。
        await recreateSessionOnce();
        offset = 0;
        emit("uploading", 0);
        continue;
      }
      if (res.status >= 500) {
        consecutiveFailures++;
        if (consecutiveFailures > MAX_CONSECUTIVE_FAILURES) {
          throw new DriveUploadError("server", `Google Drive 伺服器錯誤（HTTP ${res.status}），請稍後重新上傳。`);
        }
        await cancellableSleep(Math.min(1000 * 2 ** (consecutiveFailures - 1), 15000));
        const recovered = await querySessionOffset();
        if (recovered === "done") break;
        if (recovered === "expired") {
          await recreateSessionOnce();
          offset = 0;
        } else if (typeof recovered === "number") {
          offset = recovered;
        }
        emit("uploading", offset);
        continue;
      }
      throw new DriveUploadError("server", `上傳被 Google Drive 拒絕（HTTP ${res.status}），請確認檔案後重新上傳。`);
    }

    throwIfCancelled();
    emit("finalizing", total);

    let fileId = fileResource?.id;
    if (!fileId) {
      // 最後一段回應沒帶檔案資訊時，查一次 session 狀態取得完成回應。
      const status = await querySessionStatus();
      fileId = status?.id;
    }
    if (!fileId) {
      throw new DriveUploadError("server", "上傳完成但未取得 Google Drive 檔案 ID，請重新上傳。");
    }

    let result: DriveUploadResult;
    try {
      result = await deps.finalize(fileId);
    } catch (err) {
      if (isNotConfiguredError(err)) {
        throw new DriveUploadError(
          "not-configured",
          "檔案上傳服務尚未設定，請聯絡管理員設定 Google Drive 憑證後再試。",
        );
      }
      throw err instanceof Error
        ? err
        : new Error("檔案已上傳，但完成處理失敗，請稍後再試。");
    }
    if (!result?.id) throw new Error("上傳失敗：未取得 Google Drive 檔案 ID，請重新上傳。");
    emit("done", total);
    return result;

    // ---- 內部小工具（closure 用到上方狀態） ----

    function parseFileResource(text: string): { id?: string } | null {
      try {
        const data = JSON.parse(text) as { id?: string };
        return data && typeof data === "object" ? data : null;
      } catch {
        return null;
      }
    }

    async function recreateSessionOnce() {
      if (recreatedSession) {
        throw new DriveUploadError("server", "上傳工作階段已過期且重建後仍失敗，請重新上傳。");
      }
      recreatedSession = true;
      sessionUrl = await createSession();
      throwIfCancelled();
    }

    /** 查 session 狀態：回下一個 offset、"done"（已完成）或 "expired"（404）。 */
    async function querySessionOffset(): Promise<number | "done" | "expired"> {
      if (!sessionUrl) return "expired";
      let res: ChunkResponse;
      try {
        res = await putChunk(sessionUrl, null, `bytes */${total}`);
      } catch (err) {
        if (err instanceof DriveUploadError && err.code === "cancelled") throw err;
        return offset; // 查不到就沿用目前 offset，下一輪重試會再處理
      }
      if (res.status === 200 || res.status === 201) {
        fileResource = parseFileResource(res.responseText);
        offset = total;
        return "done";
      }
      if (res.status === 404) return "expired";
      if (res.status === 308) {
        const next = parseRangeHeader(res.range);
        return next != null ? next : 0;
      }
      return offset;
    }

    async function querySessionStatus(): Promise<{ id?: string } | null> {
      if (!sessionUrl) return null;
      try {
        const res = await putChunk(sessionUrl, null, `bytes */${total}`);
        if (res.status === 200 || res.status === 201) return parseFileResource(res.responseText);
      } catch {
        // 忽略，下面會丟出明確錯誤
      }
      return null;
    }
  }

  const promise = run();

  function cancel() {
    if (cancelled) return;
    cancelled = true;
    if (currentXhr) {
      try {
        currentXhr.abort();
      } catch {
        // 忽略
      }
    }
    if (sessionUrl) {
      // 通知 Google Drive 取消 session（best effort，不等結果）。
      try {
        void fetchWithTimeout(sessionUrl, { method: "DELETE" }, BEST_EFFORT_TIMEOUT_MS).catch(() => undefined);
      } catch {
        // 忽略
      }
    }
  }

  return { promise, cancel };
}
