// 課程 Markdown 化測試（2026-12-17）：
// 舊格式轉換無損、種子全課 bodyMarkdown、Worker 驗證、
// 渲染安全守衛（無 innerHTML 注入點、危險 URL 擋下）。
// 用法：node scripts/test-markdown-course.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { legacyLessonToMarkdown, lessonMarkdown } from "../src/lib/lesson-markdown.ts";
import { pristineSeedCourseContent } from "../src/lib/course-content.ts";
import { validateCourseContent } from "../worker/src/course-content.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

// ---- 轉換無損 ----
const legacy = {
  content: ["第一段。", "第二段提到 | 管線字元。"],
  details: [
    { kind: "steps", title: "操作", items: ["開機", "校正"] },
    {
      kind: "table", title: "對照", headers: ["項目", "數值"],
      rows: [["電壓|電流", "12V"], ["轉速", "5000"]],
    },
    { kind: "tip", title: "提醒", body: "注意安全。" },
  ],
};
const md = legacyLessonToMarkdown(legacy);
check("段落保留", md.includes("第一段。") && md.includes("第二段"));
check("步驟轉編號清單", md.includes("1. 開機") && md.includes("2. 校正"));
check("表格轉 GFM", md.includes("| 項目 | 數值 |") && md.includes("| --- | --- |"));
check("表格管線跳脫", md.includes("電壓\\|電流"));
check("區塊標題", md.includes("## 步驟拆解：操作") && md.includes("## 小提醒：提醒"));
check("已有 bodyMarkdown 優先", lessonMarkdown({ ...legacy, bodyMarkdown: "# 新" }) === "# 新");

// ---- 種子全課 Markdown ----
for (const edition of ["2026", "2027"]) {
  const seed = pristineSeedCourseContent(edition);
  const prog = seed.programming.lessons;
  check(`${edition} 程式主線全課有 bodyMarkdown`,
    prog.every((l) => typeof l.bodyMarkdown === "string" && l.bodyMarkdown.trim().length > 0),
    `${prog.length} 課`);
  let trackTotal = 0, trackMd = 0;
  for (const lessons of Object.values(seed.tracks)) {
    trackTotal += lessons.length;
    trackMd += lessons.filter((l) => l.bodyMarkdown?.trim()).length;
  }
  check(`${edition} 其他五主線全課有 bodyMarkdown`, trackMd === trackTotal,
    `${trackMd}/${trackTotal}`);
  check(`${edition} 種子通過 Worker 驗證`, validateCourseContent(seed, edition) === null,
    validateCourseContent(seed, edition) || "");
  // 課程 ID 不變（遷移不影響進度對應）
  check(`${edition} 課程 ID 唯一`, new Set(prog.map((l) => l.id)).size === prog.length);
}

// ---- Worker 驗證邊界 ----
const seed = pristineSeedCourseContent("2026");
const tooLong = JSON.parse(JSON.stringify(seed));
tooLong.programming.lessons[0].bodyMarkdown = "x".repeat(200001);
check("bodyMarkdown 過長被拒", validateCourseContent(tooLong, "2026") !== null);
const noMd = JSON.parse(JSON.stringify(seed));
for (const l of noMd.programming.lessons) delete l.bodyMarkdown;
for (const lessons of Object.values(noMd.tracks)) for (const l of lessons) delete l.bodyMarkdown;
check("舊格式（無 bodyMarkdown）仍通過驗證，可回復",
  validateCourseContent(noMd, "2026") === null);

// ---- 渲染安全守衛 ----
const view = readFileSync(join(root, "src/components/markdown-view.tsx"), "utf8");
const innerHtmlCount = (view.match(/dangerouslySetInnerHTML/g) || []).length;
check("innerHTML 僅 KaTeX 公式兩處", innerHtmlCount === 2, `${innerHtmlCount} 處`);
check("KaTeX trust:false", view.includes("trust: false"));
check("危險 URL 檢查存在", view.includes("isSafeUrl") &&
  view.includes('parsed.protocol === "https:"'));
check("YouTube nocookie 嵌入", view.includes("youtube-nocookie.com/embed"));
check("srv 參照簽名換取", view.includes("/api/files/sign"));
check("表格橫向捲動", view.includes("overflow-x-auto") && view.includes('role="region"'));

const workerIndex = readFileSync(join(root, "worker/src/index.js"), "utf8");
check("已發布課程引用檔案授權學員下載",
  workerIndex.includes("course_content_versions WHERE status = 'published'"));

const admin = readFileSync(join(root, "src/pages/admin/CourseContentAdmin.tsx"), "utf8");
check("後台使用 Markdown 編輯器", admin.includes("MarkdownEditor"));
const editor = readFileSync(join(root, "src/components/markdown-editor.tsx"), "utf8");
check("編輯器上傳插入 srv 參照", editor.includes("/api/files/upload-session"));
check("伺服器離線明確提示", editor.includes("校內伺服器目前離線"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
