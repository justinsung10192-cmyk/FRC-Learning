// Lazy chunk 載入失敗自動恢復測試（2026-12-16）：
// 舊分頁遇到新部署、chunk 檔名換版時 import 失敗，應自動重新載入
// 一次取得新版（60 秒 sessionStorage 守門防無限重載迴圈）；
// 守門擋下時 ErrorBoundary 顯示可理解說明＋手動重新載入按鈕，
// 一般渲染錯誤維持原訊息。
// 用法：node scripts/test-chunk-recovery.mjs
import { readFileSync } from "node:fs";
import {
  CHUNK_RELOAD_GUARD_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  installPreloadErrorRecovery,
  isChunkLoadError,
  reloadOnceForNewVersion,
  shouldAutoReload,
  withChunkRecovery,
} from "../src/lib/chunk-recovery.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

console.log("\n== chunk 錯誤辨識 ==");
check("Chrome 動態 import 失敗", isChunkLoadError(new TypeError(
  "Failed to fetch dynamically imported module: https://example.com/assets/Courses-abc123.js")));
check("Firefox 動態 import 失敗", isChunkLoadError(new TypeError(
  "error loading dynamically imported module")));
check("Safari 模組腳本失敗", isChunkLoadError(new TypeError(
  "Importing a module script failed.")));
const webpackErr = new Error("Loading chunk 42 failed.");
webpackErr.name = "ChunkLoadError";
check("ChunkLoadError 名稱", isChunkLoadError(webpackErr));
check("一般渲染錯誤不誤判", !isChunkLoadError(new TypeError("Cannot read properties of undefined")));
check("一般網路錯誤不誤判", !isChunkLoadError(new TypeError("Failed to fetch")));
check("null/字串不誤判", !isChunkLoadError(null) && !isChunkLoadError("Failed to fetch dynamically imported module"));

console.log("\n== 守門判斷 ==");
check("守門間隔 60 秒", CHUNK_RELOAD_GUARD_MS === 60_000);
check("從未自動重載過可重載", shouldAutoReload(null, 1_000_000));
check("60 秒內第二次擋下", !shouldAutoReload(1_000_000, 1_000_000 + CHUNK_RELOAD_GUARD_MS - 1));
check("滿 60 秒可再重載", shouldAutoReload(1_000_000, 1_000_000 + CHUNK_RELOAD_GUARD_MS));
check("時間戳損壞視同未重載", shouldAutoReload(Number.NaN, 1_000_000));

console.log("\n== 自動重載一次 ==");
function fakeDeps(startNow) {
  const store = new Map();
  const deps = {
    reloads: 0,
    nowValue: startNow,
    storage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
    },
    now: () => deps.nowValue,
    reload: () => { deps.reloads += 1; },
    store,
  };
  return deps;
}
const deps = fakeDeps(1_000_000);
check("第一次失敗自動重載", reloadOnceForNewVersion(deps) === true && deps.reloads === 1);
check("寫入時間戳守門", deps.store.get(CHUNK_RELOAD_STORAGE_KEY) === "1000000");
deps.nowValue += 5_000;
check("5 秒後再失敗被守門擋下", reloadOnceForNewVersion(deps) === false && deps.reloads === 1);
deps.nowValue += CHUNK_RELOAD_GUARD_MS;
check("守門期滿後可再自動重載", reloadOnceForNewVersion(deps) === true && deps.reloads === 2);
const throwingDeps = {
  storage: {
    getItem: () => { throw new Error("denied"); },
    setItem: () => { throw new Error("denied"); },
  },
  now: () => 1_000_000,
  reload: () => { throwingDeps.reloads += 1; },
  reloads: 0,
};
const blockedDeps = fakeDeps(2_000_000); blockedDeps.isBlocked = () => true;
check("遊戲進行中禁止自動重載", reloadOnceForNewVersion(blockedDeps) === false && blockedDeps.reloads === 0);
check("sessionStorage 不可用不冒險重載",
  reloadOnceForNewVersion(throwingDeps) === false && throwingDeps.reloads === 0);

console.log("\n== lazy 工廠包裝 ==");
const okFactory = withChunkRecovery(async () => ({ default: "page" }), () => {
  throw new Error("成功時不應觸發恢復");
});
check("載入成功原樣通過", (await okFactory()).default === "page");

const chunkError = new TypeError("Failed to fetch dynamically imported module: x.js");
let recoverCalls = 0;
const recoveringFactory = withChunkRecovery(
  async () => { throw chunkError; },
  () => { recoverCalls += 1; return true; },
);
const pending = await Promise.race([
  recoveringFactory().then(() => "resolved", () => "rejected"),
  new Promise((resolve) => setTimeout(() => resolve("pending"), 50)),
]);
check("chunk 失敗且已自動重載時維持載入中（不閃錯誤畫面）",
  pending === "pending" && recoverCalls === 1);

const blockedFactory = withChunkRecovery(
  async () => { throw chunkError; },
  () => false,
);
let blockedError = null;
try { await blockedFactory(); } catch (error) { blockedError = error; }
check("守門擋下時原錯誤拋給 ErrorBoundary", blockedError === chunkError);

const renderError = new TypeError("Cannot read properties of undefined");
let renderRecoverCalls = 0;
const renderFactory = withChunkRecovery(
  async () => { throw renderError; },
  () => { renderRecoverCalls += 1; return true; },
);
let renderCaught = null;
try { await renderFactory(); } catch (error) { renderCaught = error; }
check("非 chunk 錯誤不觸發自動重載", renderCaught === renderError && renderRecoverCalls === 0);

console.log("\n== vite:preloadError 接線 ==");
function fakeTarget() {
  const handlers = {};
  return {
    handlers,
    addEventListener: (type, handler) => { handlers[type] = handler; },
  };
}
const targetOk = fakeTarget();
installPreloadErrorRecovery(targetOk, () => true);
let prevented = false;
targetOk.handlers["vite:preloadError"]({ preventDefault: () => { prevented = true; } });
check("preload 失敗且已自動重載時 preventDefault", prevented === true);
const targetBlocked = fakeTarget();
installPreloadErrorRecovery(targetBlocked, () => false);
let preventedBlocked = false;
targetBlocked.handlers["vite:preloadError"]({ preventDefault: () => { preventedBlocked = true; } });
check("守門擋下時不攔截 preload 錯誤", preventedBlocked === false);

console.log("\n== 實際接線（靜態） ==");
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("src/App.tsx");
const lazyRouteCount = (app.match(/= lazyRoute\(/g) || []).length;
check("App 所有 lazy 路由都走 chunk 恢復包裝", lazyRouteCount >= 25,
  `${lazyRouteCount} 個 lazyRoute`);
check("App 無未包裝的 lazy import", !/= lazy\(\(\) => import/.test(app));
check("main 安裝 vite:preloadError 恢復",
  read("src/main.tsx").includes("installPreloadErrorRecovery()"));
const boundary = read("src/components/ErrorBoundary.tsx");
check("ErrorBoundary 以 isChunkLoadError 分流",
  boundary.includes("isChunkLoadError(error)"));
check("chunk 失敗顯示可理解說明", boundary.includes("網站可能剛更新"));
check("chunk 失敗有「重新載入」按鈕", boundary.includes('"重新載入"'));
check("一般錯誤維持原訊息與按鈕",
  boundary.includes("頁面發生錯誤") && boundary.includes("重新載入頁面"));
check("錯誤細節只寫 console 不顯示堆疊",
  boundary.includes("console.error") && !boundary.includes("error.message") && !boundary.includes("error.stack"));
check("重載按鈕 type=button 且觸控目標 min-h-11",
  boundary.includes('type="button"') && boundary.includes("min-h-11"));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
