// 階段二+三測試（2026-12-16）：2027 alpha 課程/引擎/匯出、
// 版本切換完整性、AI 改課程助理（逐項對照/勾選存草稿/邏輯類把關）、
// 徽章 24 課同步。用法：node scripts/test-course-2027.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import {
  validateCourseContent, validateEngineConfig, checkEditionCompleteness,
} from "../worker/src/course-content.js";
import {
  classifyCourseAiOps, applyCourseAiOps, validateSourceUrl,
} from "../worker/src/course-ai.js";
import { pristineSeedCourseContent } from "../src/lib/course-content.ts";
import { buildSeedEngineConfig } from "../src/lib/engine-config.ts";
import {
  transformJavaTo2027, WPILIB_2027_SOURCES,
} from "../src/lib/course-2027.ts";
import { ROBOT_TASKS } from "../src/lib/robot-sim.ts";
import {
  runHarnessFallbackInProcess, transpileHarnessJava,
} from "../src/lib/harness-fallback.ts";
import {
  buildWpilibProjectFiles, buildBlockProjectFiles, verifyBlockAssembly,
  EXPORT_BLOCKS,
} from "../src/lib/wpilib-export.ts";
import { applyAuthMigration, seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

const seed2026 = pristineSeedCourseContent("2026");
const seed2027 = pristineSeedCourseContent("2027");
const engine2027 = buildSeedEngineConfig("2027");

// ---- 2027 課程結構與 alpha 標示 ----
check("2027 程式主線 38 課、同 id 對應進度",
  seed2027.programming.lessons.length === 38 &&
  seed2027.programming.lessons.map((l) => l.id).join(",") ===
    seed2026.programming.lessons.map((l) => l.id).join(","));
check("2027 內容通過 Worker 驗證",
  validateCourseContent(seed2027, "2027") === null,
  validateCourseContent(seed2027, "2027") || "");
check("2027 label/alphaNotice 標示 alpha",
  /alpha/i.test(seed2027.label) && /alpha/i.test(seed2027.alphaNotice) &&
  seed2027.sources.length >= 4 &&
  seed2027.sources.every((s) => s.url.startsWith("https://")));
check("每課課文含 alpha 標示與官方來源對照表",
  seed2027.programming.lessons.every((l) =>
    l.content[0].includes("alpha") &&
    l.details[0].title.includes("2027 alpha") &&
    l.details[0].body.includes("docs.wpilib.org")));
const quiz2026 = seed2026.programming.lessons.reduce((n, l) => n + l.quiz.length, 0);
const quiz2027 = seed2027.programming.lessons.reduce((n, l) => n + l.quiz.length, 0);
check("2027 題庫綜合課每課新增 2 題（觀念課共用）", quiz2027 === quiz2026 + 48, `${quiz2026}→${quiz2027}`);
check("2027 新增題答案位置分散",
  new Set(seed2027.programming.lessons.flatMap((l) =>
    l.quiz.slice(-2).map((q) => q.answerIndex))).size >= 3);
const starters2027 = seed2027.programming.lessons.filter((l) => l.starter).map((l) => l.starter);
check("2027 starter 全 org.wpilib/Telemetry/setThrottle/CANPort",
  starters2027.every((s) =>
    s.includes("org.wpilib") && s.includes("CANPort.CAN_S0") &&
    !s.includes("edu.wpi.first") && !/SmartDashboard/.test(s.replace(/\/\/.*/g, ""))));
check("2027 starter 含 alpha 標示與官方來源",
  starters2027.every((s) => s.includes("2027 alpha") && s.includes("docs.wpilib.org")));
const gyroLesson = seed2027.programming.lessons.find((l) => l.id === "sensors-3");
check("陀螺儀課改 OnboardIMU（SPI IMU 移除）",
  gyroLesson.starter.includes("OnboardIMU") && !gyroLesson.starter.includes("ADIS16470_IMU"));
const visionLesson = seed2027.programming.lessons.find((l) => l.id === "vision-2");
check("視覺課標 LimelightLib 2",
  JSON.stringify(visionLesson).includes("LimelightLib 2"));
const motor2026 = seed2026.programming.lessons.find((l) => l.id === "wpilib-2");
check("2026 種子不受影響（仍 SmartDashboard/edu.wpi.first）",
  motor2026.starter.includes("SmartDashboard") &&
  motor2026.starter.includes("edu.wpi.first"));

// ---- 2027 引擎設定與行為驗證 ----
check("2027 引擎設定通過驗證", !validateEngineConfig(engine2027, "2027").error,
  validateEngineConfig(engine2027, "2027").error || "");
check("2027 引擎別名 Telemetry/setThrottle/OnboardIMU",
  engine2027.classAliases.Telemetry === "SmartDashboard" &&
  engine2027.methodAliases.setThrottle === "set" &&
  engine2027.classAliases.OnboardIMU === "ADIS16470_IMU" &&
  engine2027.vendorVersions.limelightLib.includes("2"));

// 參考解轉 2027 寫法後，19 課模擬全通過；錯誤解不通過。
const simIds = seed2027.programming.lessons.filter((l) => l.starter).map((l) => l.id);
let refPass = 0;
for (const id of simIds) {
  const refPath = join(root, `server/harness/tests/${id}/reference.java`);
  if (!existsSync(refPath)) continue;
  const code2027 = transformJavaTo2027(readFileSync(refPath, "utf8"));
  const r = await runHarnessFallbackInProcess(ROBOT_TASKS[id], code2027,
    { config: engine2027 });
  if (r.passed) refPass++;
  else console.log(`    ${id} 2027 參考解未通過：${r.compileError || r.message}`);
}
check("2027 參考解全通過（行為驗證）", refPass === simIds.length,
  `${refPass}/${simIds.length}`);
let wrongFail = 0, wrongTotal = 0;
for (const id of ["wpilib-2", "ir-1", "sensors-4", "router-1", "turret-1"]) {
  const wrongPath = join(root, `server/harness/tests/${id}/wrong.java`);
  if (!existsSync(wrongPath)) continue;
  wrongTotal++;
  const code2027 = transformJavaTo2027(readFileSync(wrongPath, "utf8"));
  const r = await runHarnessFallbackInProcess(ROBOT_TASKS[id], code2027,
    { config: engine2027 });
  if (!r.passed) wrongFail++;
}
check("2027 錯誤解正確失敗", wrongFail === wrongTotal, `${wrongFail}/${wrongTotal}`);
check("2027 starter 全可轉換編譯（備援）",
  starters2027.every((s) => {
    try { transpileHarnessJava(s, engine2027); return true; }
    catch (e) { console.log("    starter 轉換失敗：" + e.message); return false; }
  }));

// ---- 匯出 2027 alpha 結構 ----
const codes = {};
for (const id of simIds) {
  const refPath = join(root, `server/harness/tests/${id}/reference.java`);
  if (existsSync(refPath)) codes[id] = transformJavaTo2027(readFileSync(refPath, "utf8"));
}
const files2027 = buildWpilibProjectFiles(codes, "測試學員", "2027");
const gradle = files2027.find((f) => f.path === "build.gradle").content;
check("2027 匯出 Java 25 + alpha 標示",
  gradle.includes("VERSION_25") && gradle.includes("2027 alpha"));
check("2027 匯出 preferences projectYear 2027",
  files2027.find((f) => f.path === ".wpilib/wpilib_preferences.json")
    .content.includes('"projectYear": "2027"'));
check("2027 匯出 README alpha 說明＋官方來源",
  files2027.some((f) => f.path === "README-2027-alpha.md" &&
    f.content.includes("docs.wpilib.org")));
const robotJava = files2027.find((f) => f.path.endsWith("/Robot.java")).content;
check("2027 匯出 Robot 無 robotInit（改建構子）",
  !robotJava.includes("public void robotInit") && robotJava.includes("public Robot()"));
check("2027 匯出 Java 檔 org.wpilib 套件",
  files2027.filter((f) => f.path.endsWith(".java"))
    .every((f) => !f.content.includes("edu.wpi.first")));
const selection = Object.fromEntries(EXPORT_BLOCKS.map((b) => [b.id, b.defaultOn]));
const blockFiles = buildBlockProjectFiles(selection, codes, "測試學員", "2027");
check("2027 積木匯出組裝驗證通過（CANPort 形式）",
  verifyBlockAssembly(blockFiles).length === 0,
  verifyBlockAssembly(blockFiles).join("；"));
const files2026 = buildWpilibProjectFiles(codes, "測試學員");
check("2026 匯出不受影響（Java 17）",
  files2026.find((f) => f.path === "build.gradle").content.includes("VERSION_17"));

// ---- 版本切換完整性 ----
check("完整性：2027 無內容不可切",
  checkEditionCompleteness(null, null, "2027").ok === false);
check("完整性：2027 課程+引擎齊全可切",
  checkEditionCompleteness(seed2027, engine2027, "2027").ok === true,
  checkEditionCompleteness(seed2027, engine2027, "2027").checks
    .filter((c) => !c.ok).map((c) => c.name).join(","));
check("完整性：缺引擎不可切",
  checkEditionCompleteness(seed2027, null, "2027").ok === false);
check("完整性：2026 永遠可切回（種子備援）",
  checkEditionCompleteness(null, null, "2026").ok === true);

// ---- AI 改課程助理純邏輯 ----
const { ops, excluded } = classifyCourseAiOps([
  { target: "course", path: "programming.lessons[5].summary", value: "新摘要",
    summary: "改課 6 摘要", source: "https://docs.wpilib.org/x" },
  { target: "course", path: "programming.lessons[5].id", value: "hacked",
    summary: "改 id" },
  { target: "engine", path: "methodAliases.setThrottle", value: "set",
    summary: "別名" },
  { target: "course", path: "programming.lessons[5].starter", value: "class X{}",
    summary: "改 starter" },
  { target: "course", path: "label", value: "聯絡 0912345678", summary: "個資" },
], seed2027, engine2027);
check("AI ops 分類：內容/邏輯/擋下",
  ops.length === 3 && excluded.length === 2 &&
  ops[0].logic === false && ops[1].logic === true && ops[2].logic === true,
  JSON.stringify({ ops: ops.map((o) => [o.path, o.logic]), excluded }));
check("AI ops 含逐項對照 before/after",
  ops[0].before.length > 0 && ops[0].after === "新摘要");
const applied = applyCourseAiOps([ops[0]], seed2027, engine2027, "2027");
check("AI 套用內容 op 產生草稿文件",
  applied.content?.programming.lessons[5].summary === "新摘要" &&
  applied.engine === null && applied.logicCount === 0);
check("AI 套用被擋 op 整批拒絕",
  Boolean(applyCourseAiOps(
    [{ target: "course", path: "programming.lessons[0].id", value: "x" }],
    seed2027, engine2027, "2027").error));
check("來源白名單：官方可、任意站擋",
  validateSourceUrl("https://docs.wpilib.org/en/latest/") !== null &&
  validateSourceUrl("https://github.com/wpilibsuite/allwpilib") !== null &&
  validateSourceUrl("https://github.com/evil/repo") === null &&
  validateSourceUrl("https://example.com/") === null &&
  validateSourceUrl("http://docs.wpilib.org/") === null);

// ---- Worker 路由：切換完整性 + AI apply 把關 + 徽章 ----
const db = new DatabaseSync(":memory:");
for (const f of ["0001_init.sql", "0002_team.sql", "0003_oj.sql",
  "0004_robot_code.sql", "0008_features.sql", "0009_tracks.sql",
  "0011_team_ops.sql", "0013_site_content.sql", "0019_training_gap_tracks.sql",
  "0020_course_content.sql"]) {
  try { db.exec(readFileSync(join(root, "migrations", f), "utf8")); }
  catch (e) { console.log(`migration ${f}: ${e.message}`); }
}
applyAuthMigration(db, root);
const env = {
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...params) => ({
        run() { const i = stmt.run(...params); return { success: true, meta: { changes: i.changes } }; },
        all() { return { results: stmt.all(...params) }; },
        first() { const r = stmt.get(...params); return r === undefined ? null : r; },
      });
      return {
        bind: (...p) => bound(...p),
        run: () => bound().run(), all: () => bound().all(), first: () => bound().first(),
      };
    },
  },
};
function seedProfile(id, name, role, officer = false) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, name, `${id}@example.com`, role, new Date().toISOString());
  if (officer) {
    db.prepare(`INSERT INTO team_members (profile_id, team_role, updated_at)
      VALUES (?, 'officer', ?) ON CONFLICT(profile_id) DO UPDATE SET team_role='officer'`)
      .run(id, new Date().toISOString());
  }
  seedSession(db, id);
}
seedProfile("admin1", "管理員", "admin");
seedProfile("officer1", "幹部", "student", true);
seedProfile("student1", "學員", "student");

async function call(method, path, user, body) {
  const headers = { "Content-Type": "application/json" };
  if (user) Object.assign(headers, authHeaders(user));
  const res = await worker.fetch(new Request(`https://api.example.com${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

let r = await call("GET", "/api/admin/course/edition-check?edition=2027", "officer1");
check("切換前檢查：2027 未齊全", r.status === 200 && r.data.ok === false &&
  r.data.checks.some((c) => !c.ok));
r = await call("POST", "/api/admin/course/edition", "admin1", { edition: "2027" });
check("完整性未過切換被擋並說明", r.status === 400 && /完整性/.test(r.data.error || ""));
// 只匯入課程不匯入引擎 → 仍擋
await call("POST", "/api/admin/course/import", "admin1",
  { edition: "2027", publish: true, content: seed2027 });
r = await call("POST", "/api/admin/course/edition", "admin1", { edition: "2027" });
check("缺引擎設定切換被擋", r.status === 400);
await call("POST", "/api/admin/course/import", "admin1",
  { edition: "2027", publish: true, content: seed2027, engineConfig: engine2027 });
r = await call("GET", "/api/admin/course/edition-check?edition=2027", "officer1");
check("切換前檢查：齊全通過", r.data.ok === true,
  JSON.stringify(r.data.checks?.filter((c) => !c.ok)));
r = await call("POST", "/api/admin/course/edition", "admin1", { edition: "2027" });
check("管理員切換 2027", r.status === 200);
r = await call("GET", "/api/course/content", "student1");
check("學員只看 2027 alpha 課程",
  r.data.edition === "2027" && /alpha/i.test(r.data.content.label) &&
  r.data.engineConfig.classAliases.Telemetry === "SmartDashboard");
await call("POST", "/api/admin/course/edition", "admin1", { edition: "2026" });
r = await call("GET", "/api/course/content", "student1");
check("切回 2026（預設現行課程不受影響）", r.data.edition === "2026");

// AI apply：內容類幹部可存草稿（不發布）
r = await call("POST", "/api/admin/course/ai/apply", "officer1", {
  edition: "2027",
  ops: [{ target: "course", path: "programming.lessons[5].summary",
    value: "AI 修訂摘要", summary: "改摘要", source: "幹部指令" }],
});
check("AI 內容類勾選存草稿", r.status === 200 && r.data.contentId,
  JSON.stringify(r.data).slice(0, 160));
r = await call("GET", "/api/admin/course?edition=2027", "officer1");
check("AI 草稿未發布（已發布版不變）",
  r.data.draft.programming.lessons[5].summary === "AI 修訂摘要" &&
  r.data.published.programming.lessons[5].summary !== "AI 修訂摘要");
// 邏輯類：幹部 403、管理員未驗證 400、管理員+驗證通過存引擎草稿
const logicOp = { target: "engine", path: "parameters.flywheelRpmPerVolt",
  value: 470, summary: "飛輪參數", source: "幹部指令" };
r = await call("POST", "/api/admin/course/ai/apply", "officer1",
  { edition: "2027", ops: [logicOp], validationPassed: true });
check("AI 邏輯類幹部不可核准", r.status === 403);
r = await call("POST", "/api/admin/course/ai/apply", "admin1",
  { edition: "2027", ops: [logicOp] });
check("AI 邏輯類未通過行為驗證被擋", r.status === 400);
r = await call("POST", "/api/admin/course/ai/apply", "admin1",
  { edition: "2027", ops: [logicOp], validationPassed: true });
check("AI 邏輯類管理員+驗證存引擎草稿", r.status === 200 && r.data.engineId);
r = await call("GET", "/api/admin/course?edition=2027", "admin1");
check("AI 引擎草稿未發布",
  r.data.engineDraft.parameters.flywheelRpmPerVolt === 470 &&
  r.data.enginePublished.parameters.flywheelRpmPerVolt === 473);
// AI propose 無金鑰 → 503 明確提示（不假裝）
r = await call("POST", "/api/admin/course/ai/propose", "officer1",
  { edition: "2027", instruction: "更新課文", sourceUrls: [] });
check("AI propose 無個人金鑰明確停用", r.status === 503,
  JSON.stringify(r.data).slice(0, 120));
r = await call("POST", "/api/admin/course/ai/propose", "officer1",
  { edition: "2027", instruction: "更新", sourceUrls: ["https://example.com/x"] });
check("AI propose 來源白名單外被擋", r.status === 400);
r = await call("POST", "/api/admin/course/ai/apply", "student1",
  { edition: "2027", ops: [] });
check("學員不可用 AI 改課程", r.status === 403);
// 稽核紀錄
const audit = db.prepare(
  "SELECT action FROM audit_logs WHERE action LIKE 'course_ai.%'").all();
check("AI 操作留稽核紀錄", audit.length >= 2,
  audit.map((a) => a.action).join(","));

// 徽章 24 課
r = await call("GET", "/api/leaderboard", "student1");
check("徽章含 24 課與部件階段",
  r.data.badgeDefs.some((b) => b.id === "lessons-24") &&
  r.data.badgeDefs.some((b) => b.id === "stage-components"));
r = await call("GET", "/api/certificate", "student1");
check("證書總課數 24", r.data.totalLessons === 24, JSON.stringify(r.data));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
