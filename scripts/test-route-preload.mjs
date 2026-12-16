// 導覽連結預載 lazy chunk 測試（2026-12-16）：
// 側欄 hover/focus/touch 先載該頁 chunk、登入後 idle 預載主要路由；
// saveData/2g/離線不預載、idle 時 3g 也不預載；預載失敗靜默且可重試、
// 不觸發 chunk 自動重載；App lazy 與預載共用同一登記表工廠。
// 用法：node scripts/test-route-preload.mjs
import { readFileSync } from "node:fs";
import {
  IDLE_PRELOAD_PATHS,
  createRoutePreloader,
  normalizeRoutePath,
  routeLoaders,
  scheduleIdlePreload,
  shouldPreload,
} from "../src/lib/route-preload.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

console.log("\n== 省流量/網速守門 ==");
check("4g 可預載", shouldPreload({ effectiveType: "4g" }, true));
check("未知網速可預載", shouldPreload(undefined, true) && shouldPreload(null, true));
check("saveData 不預載", !shouldPreload({ saveData: true, effectiveType: "4g" }, true));
check("2g/slow-2g 不預載",
  !shouldPreload({ effectiveType: "2g" }, true) &&
  !shouldPreload({ effectiveType: "slow-2g" }, true));
check("離線不預載", !shouldPreload({ effectiveType: "4g" }, false));
check("3g 意圖預載可、idle 不可",
  shouldPreload({ effectiveType: "3g" }, true, false) &&
  !shouldPreload({ effectiveType: "3g" }, true, true));
check("idle 未知網速可預載", shouldPreload(undefined, true, true));

console.log("\n== 路徑正規化 ==");
check("去掉 hash", normalizeRoutePath("/learn#programming-track") === "/learn");
check("去掉 query", normalizeRoutePath("/courses?tab=1") === "/courses");
check("去掉結尾斜線", normalizeRoutePath("/courses/") === "/courses");
check("根路徑維持", normalizeRoutePath("/") === "/");

console.log("\n== 登記表 ==");
const expected = [
  "/dashboard", "/announcements", "/notifications", "/learn",
  "/learn/fusion", "/learn/machining", "/learn/electrical",
  "/learn/competition", "/learn/outreach", "/learn/assignments",
  "/attendance", "/leaderboard", "/courses", "/meetings",
  "/whiteboards", "/brainstorming", "/assignments",
  "/admin/tracks", "/admin/teaching", "/admin/public-profiles",
  "/admin/site-content", "/attendance-report", "/admin",
];
check("主要路由全登記", expected.every((p) => typeof routeLoaders[p] === "function"),
  `${Object.keys(routeLoaders).length} 條`);
check("五主線共用同一 TrackIndex 工廠",
  routeLoaders["/learn/fusion"] === routeLoaders["/learn/machining"] &&
  routeLoaders["/learn/fusion"] === routeLoaders["/learn/outreach"]);
check("首包頁與 /ai、/oj 不登記預載",
  !routeLoaders["/"] && !routeLoaders["/account"] &&
  !routeLoaders["/ai"] && !routeLoaders["/oj"]);
check("idle 清單皆已登記且不超過 4 條",
  IDLE_PRELOAD_PATHS.length <= 4 &&
  IDLE_PRELOAD_PATHS.every((p) => routeLoaders[p]));

console.log("\n== 預載器行為 ==");
function fakeDeps(conn = { effectiveType: "4g" }, online = true) {
  return { connection: () => conn, online: () => online };
}
{
  let calls = 0;
  const preloader = createRoutePreloader(
    { "/courses": async () => { calls += 1; return { default: () => null }; } },
    fakeDeps(),
  );
  check("首次預載啟動", (await preloader.preload("/courses")) === true && calls === 1);
  check("重複預載去重", (await preloader.preload("/courses/")) === true && calls === 1);
  check("未登記路由略過", (await preloader.preload("/ai")) === false && calls === 1);
}
{
  let calls = 0;
  const preloader = createRoutePreloader(
    { "/courses": async () => { calls += 1; return { default: () => null }; } },
    fakeDeps({ saveData: true }),
  );
  check("saveData 時不啟動", (await preloader.preload("/courses")) === false && calls === 0);
}
{
  let calls = 0;
  const preloader = createRoutePreloader(
    {
      "/courses": async () => {
        calls += 1;
        if (calls === 1) throw new Error("Failed to fetch dynamically imported module");
        return { default: () => null };
      },
    },
    fakeDeps(),
  );
  check("預載失敗靜默回 false（不拋錯、不重載）",
    (await preloader.preload("/courses")) === false && calls === 1);
  check("失敗後可重試", (await preloader.preload("/courses")) === true && calls === 2);
}

console.log("\n== idle 排程 ==");
{
  const order = [];
  const preloader = {
    preload: async (path, idle) => { order.push([path, idle]); return true; },
  };
  let task = null;
  let cancelled = false;
  const scheduler = {
    schedule: (t) => { task = t; return () => { cancelled = true; }; },
  };
  const cancel = scheduleIdlePreload(["/learn", "/courses"], preloader, scheduler);
  check("排程前不預載", order.length === 0 && typeof task === "function");
  task();
  await new Promise((r) => setTimeout(r, 0));
  check("idle 依序以 idle 守門預載",
    JSON.stringify(order) === JSON.stringify([["/learn", true], ["/courses", true]]));
  cancel();
  check("取消函式有接上排程器", cancelled);
}

console.log("\n== 靜態接線 ==");
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const sidebar = readFileSync(
  new URL("../src/components/layout/AppSidebar.tsx", import.meta.url), "utf8");
check("App 引用共用登記表", app.includes('from "@/lib/route-preload"'));
check("App 可預載路由皆走 routeLoaders 工廠",
  (app.match(/lazyRoute\(routeLoaders\[/g) ?? []).length === 19,
  `${(app.match(/lazyRoute\(routeLoaders\[/g) ?? []).length} 條`);
check("App 無重複登記的預載頁 import",
  !/lazyRoute\(\(\) => import\("\.\/pages\/(Courses|Attendance|Leaderboard|Announcements)"/.test(app));
check("側欄 hover/focus/touch 皆觸發預載",
  sidebar.includes("onMouseEnter: () => preloadRoute(to)") &&
  sidebar.includes("onFocus: () => preloadRoute(to)") &&
  sidebar.includes("onTouchStart: () => preloadRoute(to)"));
check("側欄全部連結站點皆掛預載",
  (sidebar.match(/\{\.\.\.preloadProps\(/g) ?? []).length === 10,
  `${(sidebar.match(/\{\.\.\.preloadProps\(/g) ?? []).length} 處`);
check("側欄掛 idle 預載且卸載取消",
  sidebar.includes("useEffect(() => scheduleIdlePreload(), [])"));

console.log(`\ntest-route-preload: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
