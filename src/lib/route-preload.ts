// 導覽連結預載 lazy chunk（2026-12-16 全站體驗批次）：
// 登入區頁面都是 React.lazy，點進去才下載 chunk（課程/主線頁 chunk
// 數十至上百 KB），慢網路會先看到「頁面載入中…」。使用者把游標移到
// 側欄連結上、鍵盤聚焦、或手指觸碰時就先預載該頁 chunk，正式點擊時
// 直接命中模組快取；登入後閒置時再預載最常去的幾個主要路由。
// 省流量守門：saveData（省流量模式）或 2g/slow-2g 一律不預載；
// idle 預載更嚴，只在 4g 或未知網速時做（3g 只接受明確意圖的
// hover/focus/touch 預載）。離線不預載。
// 預載失敗（例如舊分頁遇到新部署、chunk 已換版）一律靜默吞掉、
// 不觸發自動重載——使用者還沒真的導航，不該被預載打斷；失敗會
// 清除去重紀錄，之後真的點進去時 lazy 工廠會再試一次，屆時由
// lib/chunk-recovery.ts 的恢復機制接手。
// 此檔同時是「可預載路由 → import 工廠」的唯一登記表：App.tsx 的
// lazy 路由直接引用同一批工廠，避免預載與實際載入各寫一份而漂移。
// /ai（AI 除錯）不登記預載（/oj 已於 2026-12-16 移除、轉 /learn）：chunk 較重且
// 使用頻率較低，之後要加只需在此登記並讓 App 改引用。
import type { ComponentType } from "react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RouteLoader = () => Promise<{ default: ComponentType<any> }>;

const trackIndexLoader: RouteLoader = () => import("@/pages/learn/TrackIndex");

// 可預載路由登記表（鍵為正規化後路徑，不含 hash/query）。
// /（官網）在首包內，不需要預載；/account 2026-12-17 起改 lazy 並
// 登記於此，側欄帳號連結 hover/focus/touch 時可先預載。課程詳情是
// 動態路徑，不在此登記（由主線入口頁預載其共用 chunk 即可）。
export const routeLoaders: Record<string, RouteLoader> = {
  "/account": () => import("@/pages/Account"),
  "/dashboard": () => import("@/pages/Index"),
  "/announcements": () => import("@/pages/Announcements"),
  "/notifications": () => import("@/pages/Notifications"),
  "/learn": () => import("@/pages/learn/LearnIndex"),
  "/learn/fusion": trackIndexLoader,
  "/learn/machining": trackIndexLoader,
  "/learn/electrical": trackIndexLoader,
  "/learn/competition": trackIndexLoader,
  "/learn/outreach": trackIndexLoader,
  "/learn/assignments": () => import("@/pages/learn/LearnAssignments"),
  "/attendance": () => import("@/pages/Attendance"),
  "/leaderboard": () => import("@/pages/Leaderboard"),
  "/courses": () => import("@/pages/Courses"),
  "/meetings": () => import("@/pages/Meetings"),
  "/my-files": () => import("@/pages/PersonalFiles"),
  "/whiteboards": () => import("@/pages/Whiteboards"),
  "/brainstorming": () => import("@/pages/Brainstorming"),
  "/assignments": () => import("@/pages/Assignments"),
  "/season-tools": () => import("@/pages/SeasonTools"),
  "/learning-hub": () => import("@/pages/LearningHub"),
  "/admin/tracks": () => import("@/pages/admin/TracksAdmin"),
  "/admin/teaching": () => import("@/pages/admin/TeachingAdmin"),
  "/admin/public-profiles": () => import("@/pages/admin/PublicProfilesAdmin"),
  "/admin/site-content": () => import("@/pages/admin/SiteContentAdmin"),
  "/admin/course-content": () => import("@/pages/admin/CourseContentAdmin"),
  "/admin/legacy": () => import("@/pages/admin/LegacyAdmin"),
  "/attendance-report": () => import("@/pages/AttendanceReport"),
  "/admin": () => import("@/pages/AdminAccounts"),
};

// 登入後閒置時預載的主要路由（最常去的學習/隊務入口，依序逐個載，
// 不與目前頁面搶頻寬）。只放高頻頁，避免閒置預載變成浪費流量。
export const IDLE_PRELOAD_PATHS = [
  "/learn",
  "/courses",
  "/attendance",
  "/announcements",
] as const;

export interface ConnectionInfo {
  saveData?: boolean;
  effectiveType?: string;
}

// 是否值得預載：離線、省流量模式、2g/slow-2g 一律不預載；
// idle（非使用者明確意圖）時 3g 也不預載，只接受 4g 或未知網速
// （瀏覽器未提供 Network Information API 時視為未知、照常預載）。
export function shouldPreload(
  connection: ConnectionInfo | null | undefined,
  online: boolean,
  idle = false,
): boolean {
  if (!online) return false;
  if (connection?.saveData) return false;
  const type = connection?.effectiveType;
  if (type === "slow-2g" || type === "2g") return false;
  if (idle && type === "3g") return false;
  return true;
}

// 路由正規化：去掉 hash/query 與結尾斜線，讓 /learn#programming-track、
// /courses/ 都能對到登記表；根路徑維持 "/"。
export function normalizeRoutePath(to: string): string {
  const path = to.split("#")[0].split("?")[0];
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

export interface PreloaderDeps {
  // 目前網路狀態（預設讀 navigator）；測試可注入。
  connection: () => ConnectionInfo | null | undefined;
  online: () => boolean;
}

function defaultDeps(): PreloaderDeps {
  return {
    connection: () =>
      (navigator as Navigator & { connection?: ConnectionInfo }).connection,
    online: () => navigator.onLine,
  };
}

export interface RoutePreloader {
  // 預載單一路由：有實際啟動（或已在載/已載完）回傳 Promise<true>；
  // 未登記、守門擋下回傳 Promise<false>；載入失敗靜默回傳 false
  // 並清除去重紀錄，讓之後的導航/預載可以再試。
  preload: (to: string, idle?: boolean) => Promise<boolean>;
}

// 建立預載器（去重集合封裝在內；同一路由只載一次，
// 五條主線共用同一 TrackIndex 工廠也只會載一次模組）。
export function createRoutePreloader(
  loaders: Record<string, RouteLoader>,
  deps: PreloaderDeps = defaultDeps(),
): RoutePreloader {
  const started = new Set<string>();
  const preload = (to: string, idle = false): Promise<boolean> => {
    const path = normalizeRoutePath(to);
    const loader = loaders[path];
    if (!loader) return Promise.resolve(false);
    if (started.has(path)) return Promise.resolve(true);
    if (!shouldPreload(deps.connection(), deps.online(), idle)) {
      return Promise.resolve(false);
    }
    started.add(path);
    return loader().then(
      () => true,
      () => {
        // 預載失敗不打斷使用者、也不觸發 chunk 自動重載；
        // 清除紀錄，真的導航時 lazy 工廠會再試並走恢復機制。
        started.delete(path);
        return false;
      },
    );
  };
  return { preload };
}

const defaultPreloader = createRoutePreloader(routeLoaders);

// 導覽意圖預載（hover/focus/touch）：fire-and-forget，呼叫端不用等。
export function preloadRoute(to: string): void {
  void defaultPreloader.preload(to);
}

export interface IdleScheduler {
  // 排程閒置工作，回傳取消函式。
  schedule: (task: () => void) => () => void;
}

function defaultIdleScheduler(): IdleScheduler {
  return {
    schedule: (task) => {
      if (typeof window.requestIdleCallback === "function") {
        const id = window.requestIdleCallback(task, { timeout: 5_000 });
        return () => window.cancelIdleCallback(id);
      }
      const id = window.setTimeout(task, 2_000);
      return () => window.clearTimeout(id);
    },
  };
}

// 閒置時逐個預載主要路由（依序等前一個完成才載下一個，不搶頻寬；
// 每個都再過一次 idle 守門，中途切到省流量/慢網就停）。
// 回傳取消函式（元件卸載時呼叫，未開始的排程會被取消）。
export function scheduleIdlePreload(
  paths: readonly string[] = IDLE_PRELOAD_PATHS,
  preloader: RoutePreloader = defaultPreloader,
  scheduler: IdleScheduler = defaultIdleScheduler(),
): () => void {
  let cancelled = false;
  const cancelSchedule = scheduler.schedule(() => {
    void (async () => {
      for (const path of paths) {
        if (cancelled) return;
        await preloader.preload(path, true);
      }
    })();
  });
  return () => {
    cancelled = true;
    cancelSchedule();
  };
}
