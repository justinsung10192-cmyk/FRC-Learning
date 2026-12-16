// 從 server/harness/starters/<lessonId>.java 產生 src/data/harness-starters.ts。
// starters 單一來源是 server/harness/starters/（見 server/SPEC.md「網站整合」），
// 前端副本由本腳本產生，勿手改產生檔；改 starter 後重跑：
//   node scripts/gen-harness-starters.mjs
// validate.mjs 會檢查產生檔與來源逐字同步，漂移即失敗。
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const startersDir = join(root, "server/harness/starters");

// 課 6-20 順序（同 server/SPEC.md 與 src/lib/wpilib-export.ts WPILIB_LESSON_ORDER）。
export const HARNESS_STARTER_ORDER = [
  "wpilib-2",
  "wpilib-3",
  "sensors-1",
  "sensors-3",
  "sensors-2",
  "ir-3",
  "command-1",
  "command-2",
  "ir-1",
  "command-3",
  "sensors-4",
  "ir-2",
  "wpilib-1",
  "git-2",
  "ir-4",
  "router-1",
  "climber-1",
  "vision-2",
  "turret-1",
];

const files = readdirSync(startersDir).filter((f) => f.endsWith(".java"));
const expected = HARNESS_STARTER_ORDER.map((id) => id + ".java");
const missing = expected.filter((f) => !files.includes(f));
const extra = files.filter((f) => !expected.includes(f));
if (missing.length || extra.length) {
  console.error(
    "starters 目錄與課程清單不一致：缺少 " + (missing.join(", ") || "無") +
      "；多出 " + (extra.join(", ") || "無"),
  );
  process.exit(1);
}

const entries = HARNESS_STARTER_ORDER.map((lessonId) => {
  const code = readFileSync(join(startersDir, lessonId + ".java"), "utf8");
  return "  " + JSON.stringify(lessonId) + ": " + JSON.stringify(code) + ",";
});

const out = [
  "// 本檔由 scripts/gen-harness-starters.mjs 產生，勿手改。",
  "// 單一來源：server/harness/starters/<lessonId>.java（改 starter 後重跑產生器）。",
  "// 課 6-20 子系統 starter：學員在 periodic() 寫 WPILib 風格 Java，",
  "// 伺服器模式真編譯執行、瀏覽器備援執行同一情境（見 src/lib/harness-fallback.ts）。",
  "",
  "export const HARNESS_STARTER_ORDER: string[] = " +
    JSON.stringify(HARNESS_STARTER_ORDER) + ";",
  "",
  "export const HARNESS_STARTERS: Record<string, string> = {",
  ...entries,
  "};",
  "",
].join("\n");

const target = join(root, "src/data/harness-starters.ts");
writeFileSync(target, out);
console.log("已產生 src/data/harness-starters.ts（" + HARNESS_STARTER_ORDER.length + " 課 starter）");
