// WCAG 2.4.2 頁面標題複查（2026-12-16 夜間批次）：
// 每條路由都要有描述性標題、靜態頁標題互不重複、動態頁（課程）
// 標題帶課程/題目名、主線標籤與 TRACK_META 不漂移。
// 用法：node scripts/test-page-titles.mjs
import { readFileSync } from "node:fs";
import {
  detailTitle,
  getDetailTitle,
  setDetailTitle,
  titleForPath,
} from "../src/lib/route-meta.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

// 動態掃描 App.tsx 全部路由，逐條驗證標題不是 404 泛稱（* 除外）。
const app = read("src/App.tsx");
const paths = [...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]);
check("掃到路由", paths.length >= 30, `${paths.length} 條`);
const sample = (p) =>
  p.replace(":track", "fusion").replace(/:[^/]+/g, "sample-id");
const uncovered = paths.filter(
  (p) => p !== "*" && titleForPath(sample(p)).startsWith("找不到這個頁面"),
);
check("每條路由都有專屬標題（非 404 泛稱）", uncovered.length === 0, uncovered.join(","));
check("未知路徑仍是 404 標題", titleForPath("/nope").startsWith("找不到這個頁面"));
check("/login 轉址前不是 404 標題", titleForPath("/login").startsWith("登入／註冊"));
check("/register 轉址前不是 404 標題", titleForPath("/register").startsWith("登入／註冊"));

// 靜態頁標題互不重複（/login、/register、/account 同為登入頁，刻意相同）。
const staticPaths = paths.filter((p) => !p.includes(":") && p !== "*");
const byTitle = new Map();
for (const p of staticPaths) {
  const t = titleForPath(p);
  byTitle.set(t, [...(byTitle.get(t) ?? []), p]);
}
const dupes = [...byTitle.entries()].filter(
  ([, ps]) => ps.length > 1
    && !ps.every((p) => ["/account", "/login", "/register"].includes(p))
    && !ps.every((p) => ["/learn", "/oj"].includes(p)),
);
check("靜態頁標題互不重複（登入三路徑、/oj 轉址除外）", dupes.length === 0,
  dupes.map(([t, ps]) => `${t}:${ps.join("/")}`).join(" "));

// 主線課程標題帶主線名，且與 TRACK_META.label 一致防漂移。
const trackModel = read("src/lib/track-model.ts");
for (const track of ["fusion", "machining", "electrical", "competition", "outreach"]) {
  const m = trackModel.match(new RegExp(`${track}: \\{[^}]*?label: "([^"]+)"`, "s"));
  check(`${track} 課程標題 = TRACK_META.label + 課程`,
    !!m && titleForPath(`/learn/${track}/x`).startsWith(`${m[1]}課程`),
    titleForPath(`/learn/${track}/x`));
}

// detailTitle 格式與空值退回。
check("detailTitle 帶詳細名與站名",
  detailTitle("底盤驅動", "程式主線") === "底盤驅動｜程式主線｜FRC 7526 隊務與教學平台");
check("detailTitle 空名退回區段名",
  detailTitle("  ", "程式主線") === "程式主線｜FRC 7526 隊務與教學平台");

// 登記表：設定/清除/路徑隔離（node 無 window，事件派發應安全略過）。
setDetailTitle("/learn/lesson-6", "A");
check("登記後可取回", getDetailTitle("/learn/lesson-6") === "A");
check("其他路徑不受影響", getDetailTitle("/learn/lesson-7") === null);
setDetailTitle("/learn/lesson-6", null);
check("清除後退回泛稱", getDetailTitle("/learn/lesson-6") === null);

// 接線：三個動態頁登記標題、RouteEffects 優先取登記值並監聽更新。
for (const [file, section] of [
  ["src/pages/learn/LessonPage.tsx", '"程式主線"'],
  ["src/pages/learn/TrackLessonPage.tsx", "TRACK_META[track].label"],
]) {
  const src = read(file);
  check(`${file} 登記詳細標題`, src.includes("setDetailTitle(") && src.includes(section));
  check(`${file} 離頁清除登記`, src.includes("setDetailTitle(path, null)"));
}
const routeEffects = read("src/components/RouteEffects.tsx");
check("RouteEffects 優先取登記標題", routeEffects.includes("getDetailTitle(location.pathname) ??"));
check("RouteEffects 監聽登記事件", routeEffects.includes("DETAIL_TITLE_EVENT"));
check("RouteEffects 只套用目前路徑登記", routeEffects.includes("path !== pathnameRef.current"));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
