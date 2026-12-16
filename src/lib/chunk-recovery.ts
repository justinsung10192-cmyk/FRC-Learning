// Lazy chunk 載入失敗自動恢復（2026-12-16 全站體驗批次）：
// 網站部署頻繁，舊分頁停留期間 chunk 檔名已換版，點進 lazy 路由時
// 動態 import 會 404 失敗。與其丟通用錯誤畫面要使用者自己重載，
// 先自動重新載入一次取得新版（reload 保留目前路徑）；用
// sessionStorage 時間戳守門，60 秒內只自動重載一次，避免新版本身
// 有問題或網路持續異常時陷入無限重載迴圈——守門擋下時交給
// ErrorBoundary 顯示可理解的說明與手動「重新載入」按鈕。
// 此檔放純邏輯與可注入相依的膠水供測試，實際接線在 App.tsx
// （lazy 包裝）、main.tsx（vite:preloadError）與 ErrorBoundary。

// 自動重載守門間隔：距上次自動重載未滿此毫秒數就不再自動重載。
export const CHUNK_RELOAD_GUARD_MS = 60_000;
// sessionStorage 鍵名：只記上次自動重載的時間戳，不含任何個資。
export const CHUNK_RELOAD_STORAGE_KEY = "frc7526:chunk-reload-at";

// 各瀏覽器/打包工具對「動態 import 的 chunk 載入失敗」的錯誤訊息。
// 只認這些已知樣式，一般渲染錯誤不誤判成 chunk 問題。
const CHUNK_ERROR_PATTERNS: RegExp[] = [
  // Chrome / Edge：Failed to fetch dynamically imported module: <url>
  /failed to fetch dynamically imported module/i,
  // Firefox：error loading dynamically imported module
  /error loading dynamically imported module/i,
  // Safari：Importing a module script failed.
  /importing a module script failed/i,
  // webpack 時代的 ChunkLoadError 訊息（保險，名稱也一併比對）
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
];

// 判斷錯誤是否為 lazy chunk 載入失敗（舊分頁遇到新部署最常見）。
export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  if (name === "ChunkLoadError") return true;
  if (typeof message !== "string") return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

// 純守門判斷：從未自動重載過、或距上次已超過守門間隔，才允許再自動重載。
export function shouldAutoReload(
  lastReloadAt: number | null,
  now: number,
): boolean {
  if (lastReloadAt === null || !Number.isFinite(lastReloadAt)) return true;
  return now - lastReloadAt >= CHUNK_RELOAD_GUARD_MS;
}

// 遊戲進行中旗標：官網 3D 遊戲進行時絕不自動 reload（會中斷比賽），
// chunk 失敗改交給遊戲區的錯誤邊界顯示重試按鈕。RobotGame 掛載/互動時設定。
let gameActive = false;
export function setGameActive(active: boolean): void { gameActive = active; }
export function isGameActive(): boolean { return gameActive; }

export interface ChunkReloadDeps {
  // 讀寫上次自動重載時間戳的儲存區（預設 sessionStorage）。
  storage: Pick<Storage, "getItem" | "setItem">;
  now: () => number;
  reload: () => void;
  // 回傳 true 時禁止自動重載（預設：遊戲進行中）。
  isBlocked?: () => boolean;
}

function defaultDeps(): ChunkReloadDeps {
  return {
    storage: window.sessionStorage,
    now: () => Date.now(),
    reload: () => window.location.reload(),
    isBlocked: () => gameActive,
  };
}

// 嘗試自動重新載入一次取得新版：守門通過才寫時間戳並 reload，回傳 true；
// 守門擋下（60 秒內已自動重載過）回傳 false，交給 ErrorBoundary 顯示說明。
// sessionStorage 不可用（隱私模式等）時無法守門，為避免無限重載迴圈
// 直接回傳 false，不冒險自動重載。
export function reloadOnceForNewVersion(
  deps: ChunkReloadDeps = defaultDeps(),
): boolean {
  if (deps.isBlocked?.()) return false; // 遊戲進行中：不自動重載
  const now = deps.now();
  let lastReloadAt: number | null;
  try {
    const raw = deps.storage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    lastReloadAt = raw === null ? null : Number(raw);
  } catch {
    return false;
  }
  if (!shouldAutoReload(lastReloadAt, now)) return false;
  try {
    deps.storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
  } catch {
    return false;
  }
  deps.reload();
  return true;
}

// 包裝 lazy 路由的 import 工廠：chunk 載入失敗且自動重載已觸發時，
// 回傳永不 resolve 的 Promise，讓 Suspense 維持載入畫面等 reload 完成，
// 不閃錯誤畫面；守門擋下或非 chunk 錯誤則原樣拋出給 ErrorBoundary。
export function withChunkRecovery<T>(
  factory: () => Promise<T>,
  recover: () => boolean = () => reloadOnceForNewVersion(),
): () => Promise<T> {
  return () =>
    factory().catch((error: unknown) => {
      if (isChunkLoadError(error) && recover()) {
        return new Promise<T>(() => {});
      }
      throw error;
    });
}

// Vite 的 preload 輔助在 chunk 預載失敗時發出 vite:preloadError 事件；
// 自動重載成功觸發就 preventDefault，避免錯誤再往上拋成白屏；
// 守門擋下時不攔截，讓錯誤照常進 ErrorBoundary 顯示說明。
export function installPreloadErrorRecovery(
  target: Pick<Window, "addEventListener"> = window,
  recover: () => boolean = () => reloadOnceForNewVersion(),
): void {
  target.addEventListener("vite:preloadError", ((event: Event) => {
    if (recover()) event.preventDefault();
  }) as EventListener);
}
