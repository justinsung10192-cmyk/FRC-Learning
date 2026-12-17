// aria-live 重複播報與進度條值測試（2026-12-16 持續優化）。
// 用法：node scripts/test-aria-live-progress.mjs
// 問題一：上傳進度容器整段 aria-live="polite"，內含百分比/已上傳大小/速度/ETA，
// 上傳中每次進度更新螢幕閱讀器都會反覆播報整段。
// 修法：只用 sr-only status 播報階段變化（準備→上傳中→處理中→完成），
// 頻繁變動的數字改純視覺（aria-hidden），百分比由進度條 aria-valuenow 提供。
// 問題二：ui/progress.tsx 解構 value 後沒傳給 Radix Root，進度條沒有
// aria-valuenow，對螢幕閱讀器永遠是「進度未知」。修法：Root 補 value={value}。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

// --- 上傳進度：只播報階段，不播報頻繁變動數字 ---
const up = read("src/components/upload-progress.tsx");
check("上傳進度容器不再整段 aria-live",
  !/bg-muted\/40 p-3" aria-live/.test(up));
const statusBlock = up.match(/<span role="status" aria-live="polite" className="sr-only">([\s\S]*?)<\/span>/);
check("有 sr-only status 只播報階段", !!statusBlock);
check("status 內容含階段標籤、不含百分比/速度/ETA",
  !!statusBlock && statusBlock[1].includes("PHASE_LABEL[progress.phase]")
    && !/percent|formatSpeed|formatEta|formatBytes/.test(statusBlock[1]));
check("視覺百分比為純視覺（aria-hidden）",
  /<span aria-hidden="true" className="shrink-0 tabular-nums font-semibold">\{percent\}%<\/span>/.test(up));
check("速度/ETA 列為純視覺（aria-hidden）",
  /<div aria-hidden="true" className="flex flex-wrap gap-x-4/.test(up));
check("取消按鈕仍可操作（不在 aria-hidden 內）",
  up.includes("取消上傳") && !/aria-hidden[^>]*>\s*<Button/.test(up));
check("錯誤仍以 role=alert 播報", up.includes('role="alert"'));

// --- 進度條：value 必須傳給 Radix Root 才有 aria-valuenow ---
const prog = read("src/components/ui/progress.tsx");
check("Progress Root 有收到 value（aria-valuenow 來源）",
  /<ProgressPrimitive\.Root[\s\S]*?value=\{value\}/.test(prog));

// --- 全站 aria-live 清單守衛：新增播報處須人工確認不是頻繁變動值 ---
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);
}
const known = new Set([
  "src/App.tsx", // 載入中狀態
  "src/components/RouteEffects.tsx", // 路由切換播報頁面標題
  "src/components/page-header.tsx", // 搜尋結果筆數
  "src/components/robot-game.tsx", // 遊戲 HUD 比賽訊息（施工中，待完成後確認播報頻率）
  "src/components/track-sims/shared.tsx", // 模擬任務達成/回饋（事件型）
  "src/components/upload-progress.tsx", // 上傳階段（本測試守內容）
  "src/pages/AiDebug.tsx", // AI 回答完成（事件型）
  "src/pages/Whiteboards.tsx", // 白板操作提示（事件型）
  "src/pages/admin/SiteContentAdmin.tsx", // CMS 草稿狀態（事件型）
  "src/pages/learn/LessonPage.tsx", // 驗收結果（事件型）
  "src/components/code-editor.tsx", // Tab 移焦點模式切換提示（事件型）
  "src/pages/admin/CourseContentAdmin.tsx", // 課程搜尋筆數/無結果（只播訊息不播清單）
]);
const found = walk(join(root, "src"))
  .filter((p) => /\.tsx$/.test(p))
  .filter((p) => readFileSync(p, "utf8").includes("aria-live"))
  .map((p) => p.replace(root, ""));
const unknown = found.filter((p) => !known.has(p));
check("全站 aria-live 檔案皆在已知清單（新增請確認非頻繁變動值後補清單）",
  unknown.length === 0, unknown.length ? `unknown=${unknown.join(",")}` : `files=${found.length}`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
