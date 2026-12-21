// 課程雙版本架構測試（2026-12-16 階段一）：
// 種子完整性、內容/引擎驗證、Worker 路由權限與版本流程、
// 引擎別名/參數消費、參考解通過/錯誤解失敗。
// 用法：node scripts/test-course-content.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import {
  validateCourseContent, validateEngineConfig,
} from "../worker/src/course-content.js";
import { pristineSeedCourseContent } from "../src/lib/course-content.ts";
import { buildSeedEngineConfig } from "../src/lib/engine-config.ts";
import { ROBOT_TASKS } from "../src/lib/robot-sim.ts";
import {
  runHarnessFallbackInProcess, transpileHarnessJava,
} from "../src/lib/harness-fallback.ts";
import { applyAuthMigration, seedSession } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

// ---- 種子完整性 ----
const seed = pristineSeedCourseContent("2026");
check("種子程式主線 41 課（原 24 綜合課＋17 觀念課，階段 1+2+3+4+5）", seed.programming.lessons.length === 41);
check("種子五主線課數", ["fusion", "machining", "electrical", "competition", "outreach"]
  .map((t) => seed.tracks[t].length).join("/") === "10/9/8/8/6",
  ["fusion", "machining", "electrical", "competition", "outreach"]
    .map((t) => seed.tracks[t].length).join("/"));
const quizTotal = seed.programming.lessons.reduce((n, l) => n + l.quiz.length, 0) +
  Object.values(seed.tracks).flat().reduce((n, l) => n + (l.quiz?.length || 0), 0);
check("種子題庫總數 >= 570", quizTotal >= 570, String(quizTotal));
check("模擬綜合課皆有 starter 與 task 驗收定義（觀念課豁免）",
  seed.programming.lessons
    .filter((l) => l.kind !== "concept" && (!l.judgeProblemIds || l.judgeProblemIds.length === 0))
    .every((l) => l.starter && l.task?.goal));
check("階段一判題 id 與提示齊全",
  seed.programming.lessons.filter((l) => l.judgeProblemIds?.length).every((l) =>
    l.judgeProblemIds.length > 0 &&
    l.judgeProblemIds.every((id) => l.judgeHints[id])));
const subsystemIds = seed.subsystems.map((s) => s.id);
check("部件註冊表含 router/climber/vision/shooter",
  ["router", "climber", "vision", "shooter"].every((id) => subsystemIds.includes(id)));
const shooter = seed.subsystems.find((s) => s.id === "shooter");
check("shooter 固定/旋轉砲塔 variants 已上線",
  shooter.variants.map((v) => v.id).join(",") === "fixed,turret" &&
  shooter.variants[1].status === "live" && shooter.variants[1].lessonIds.includes("turret-1"));
check("匯出組裝積木式已實作",
  seed.exportAssembly.mode === "block-selection" &&
  seed.exportAssembly.compileVerify === true);
check("router/climber 已上線且附公開來源",
  ["router", "climber"].every((id) => {
    const s = seed.subsystems.find((x) => x.id === id);
    return s.status === "live" && s.lessonIds.length > 0 && s.sources.length > 0 &&
      s.sources.every((src) => src.url.startsWith("https://"));
  }));
check("種子內容通過 Worker 驗證", validateCourseContent(seed, "2026") === null,
  validateCourseContent(seed, "2026") || "");
const seed2027 = pristineSeedCourseContent("2027");
check("2027 種子可由 2026 複製且通過驗證",
  validateCourseContent(seed2027, "2027") === null);
check("內容 edition 不符被擋",
  validateCourseContent(seed, "2027") !== null);
const broken = JSON.parse(JSON.stringify(seed));
broken.programming.lessons[0].quiz[0].answerIndex = 99;
check("題庫正解超出範圍被擋", validateCourseContent(broken, "2026") !== null);
const dup = JSON.parse(JSON.stringify(seed));
dup.programming.lessons[1].id = dup.programming.lessons[0].id;
check("課 id 重複被擋", validateCourseContent(dup, "2026") !== null);
// 空白選項/前後空白重複選項（2026-12-17）：學員不可看到空選項按鈕。
const blankOpt = JSON.parse(JSON.stringify(seed));
blankOpt.programming.lessons[0].quiz[0].options[1] = "  ";
check("題庫空白選項被擋",
  /選項不可空白/.test(validateCourseContent(blankOpt, "2026") || ""));
const trimDup = JSON.parse(JSON.stringify(seed));
trimDup.tracks.machining[0].quiz[0].options[1] =
  " " + trimDup.tracks.machining[0].quiz[0].options[0] + " ";
check("題庫前後空白重複選項被擋",
  /選項不可重複/.test(validateCourseContent(trimDup, "2026") || ""));
// 發布前完整性清單（後台即時提示）：種子應零問題，破壞後逐項列出。
const { courseCompletenessIssues } = await import("../src/lib/course-checklist.ts");
check("種子完整性清單零問題", courseCompletenessIssues(seed).length === 0,
  courseCompletenessIssues(seed).slice(0, 3)
    .map((i) => i.label + i.message).join("；"));
check("2027 種子完整性清單零問題",
  courseCompletenessIssues(seed2027).length === 0,
  courseCompletenessIssues(seed2027).slice(0, 3)
    .map((i) => i.label + i.message).join("；"));
const incomplete = JSON.parse(JSON.stringify(seed));
const simIdx = incomplete.programming.lessons.findIndex(
  (l) => l.kind !== "concept" && (!l.judgeProblemIds || l.judgeProblemIds.length === 0));
incomplete.programming.lessons[simIdx].starter = "";
incomplete.programming.lessons[simIdx].quiz = [];
incomplete.tracks.fusion[0].summary = "";
const incompleteIssues = courseCompletenessIssues(incomplete);
check("完整性清單列出缺 starter/題庫/摘要且可定位課程",
  incompleteIssues.some((i) => /starter/.test(i.message) &&
    i.lessonId === incomplete.programming.lessons[simIdx].id) &&
  incompleteIssues.some((i) => /尚無題庫/.test(i.message)) &&
  incompleteIssues.some((i) => i.track === "fusion" && /摘要空白/.test(i.message)),
  incompleteIssues.map((i) => i.label + i.message).join("；"));
const dupId = JSON.parse(JSON.stringify(seed));
dupId.programming.lessons[1].id = dupId.programming.lessons[0].id;
dupId.tracks.machining[0].id = "";
const dupIssues = courseCompletenessIssues(dupId);
check("完整性清單列出重複/空白課程 id 且可定位",
  dupIssues.some((i) => /課程 id 重複/.test(i.message) &&
    i.lessonId === seed.programming.lessons[0].id) &&
  dupIssues.some((i) => i.track === "machining" &&
    /課程 id 空白/.test(i.message)),
  dupIssues.map((i) => i.label + i.message).join("；"));
const badQuiz = JSON.parse(JSON.stringify(seed));
badQuiz.programming.lessons[0].quiz[0].answerIndex = 99;
badQuiz.tracks.fusion[0].quiz[0].answer = -1;
badQuiz.programming.lessons[1].number = badQuiz.programming.lessons[0].number;
badQuiz.tracks.machining[0].id = "加工 課!";
badQuiz.programming.lessons[2].stageId = "no-such-stage";
const badQuizIssues = courseCompletenessIssues(badQuiz);
check("完整性清單列出正解索引/課號重複/id 格式/stageId 問題",
  badQuizIssues.filter((i) => /正解索引超出選項範圍/.test(i.message)).length === 2 &&
  badQuizIssues.some((i) => /課號重複/.test(i.message)) &&
  badQuizIssues.some((i) => i.track === "machining" && /id 格式不正確/.test(i.message)) &&
  badQuizIssues.some((i) => /所屬階段不存在/.test(i.message)),
  badQuizIssues.map((i) => i.label + i.message).join("；"));
// 草稿與已發布差異摘要：相同零差異、改欄位逐課列出、移除課程有警告。
const { courseDiffSummary } = await import("../src/lib/course-checklist.ts");
check("差異摘要相同內容零差異",
  courseDiffSummary(seed, JSON.parse(JSON.stringify(seed))).length === 0);
const diffed = JSON.parse(JSON.stringify(seed));
diffed.programming.lessons[0].title = "修訂標題";
diffed.tracks.machining[0].quiz = [];
diffed.label = "修訂版";
const diffEntries = courseDiffSummary(diffed, seed);
check("差異摘要逐課列出變更欄位且可定位",
  diffEntries.some((d) => d.track === "programming" &&
    d.lessonId === seed.programming.lessons[0].id && /標題/.test(d.message)) &&
  diffEntries.some((d) => d.track === "machining" && /題庫/.test(d.message)) &&
  diffEntries.some((d) => d.label === "整體" && /版本標籤/.test(d.message)),
  diffEntries.map((d) => d.label + d.message).join("；"));
const removed = JSON.parse(JSON.stringify(seed));
removed.tracks.outreach.pop();
check("差異摘要列出移除課程並註明進度保留",
  courseDiffSummary(removed, seed).some((d) =>
    /已移除/.test(d.message) && /進度紀錄保留/.test(d.message)));
// 跨主線課程搜尋：空白零結果、標題/id 可定位、多關鍵字 AND、無符合零結果。
const { searchCourseLessons } = await import("../src/lib/course-checklist.ts");
check("課程搜尋空白關鍵字零結果", searchCourseLessons(seed, "  ").length === 0);
const firstLesson = seed.programming.lessons[0];
check("課程搜尋以 id 定位且標示符合欄位",
  searchCourseLessons(seed, firstLesson.id).some((h) =>
    h.track === "programming" && h.lessonId === firstLesson.id &&
    /課程 id/.test(h.matchedIn)));
check("課程搜尋多關鍵字需同時符合",
  searchCourseLessons(seed, `${firstLesson.id} 不存在的關鍵字xyz`).length === 0 &&
  searchCourseLessons(seed, firstLesson.title.split(/\s+/)[0]).length >= 1);
check("課程搜尋無符合零結果且上限生效",
  searchCourseLessons(seed, "不存在的關鍵字xyz").length === 0 &&
  searchCourseLessons(seed, "課", 5).length <= 5);

// ---- 引擎設定驗證 ----
const engine = buildSeedEngineConfig("2026");
check("種子引擎設定通過驗證", !validateEngineConfig(engine, "2026").error,
  validateEngineConfig(engine, "2026").error || "");
check("引擎預留 router/climber/turret CAN",
  engine.motorCanIds.router && engine.motorCanIds.climber && engine.motorCanIds.turret);
const badAlias = { ...engine, classAliases: { Foo: "NoSuchClass" } };
check("別名指向未知類別被擋", Boolean(validateEngineConfig(badAlias, "2026").error));
const badCan = JSON.parse(JSON.stringify(engine));
badCan.motorCanIds.intake = badCan.motorCanIds.leftDrive;
check("CAN id 重複被擋", Boolean(validateEngineConfig(badCan, "2026").error));
const badParam = JSON.parse(JSON.stringify(engine));
badParam.parameters.tickSec = 1;
check("tickSec 超範圍被擋", Boolean(validateEngineConfig(badParam, "2026").error));

// ---- 引擎消費：別名與 import 前綴 ----
const aliasCfg = {
  ...engine, edition: "2027",
  allowedImportPrefixes: [...engine.allowedImportPrefixes, "org.example."],
  classAliases: { SparkFlex: "SparkMax" },
  methodAliases: { setDutyCycle: "set" },
};
const aliasCode = `package frc.robot.subsystems;
import org.example.SparkFlex;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
public class DriveSubsystem extends SubsystemBase {
  private final SparkFlex leftMotor = new SparkFlex(1, MotorType.kBrushless);
  public void periodic() { leftMotor.setDutyCycle(0.5); }
}`;
let aliasOk = false;
try {
  const { js } = transpileHarnessJava(aliasCode, aliasCfg);
  aliasOk = js.includes("SparkMax") && js.includes(".set(");
} catch { aliasOk = false; }
check("classAliases/methodAliases/import 前綴被引擎消費", aliasOk);

// ---- 行為驗證：參考解通過、錯誤解失敗（種子設定） ----
const refCode = readFileSync(join(root, "server/harness/tests/wpilib-2/reference.java"), "utf8");
const wrongCode = readFileSync(join(root, "server/harness/tests/wpilib-2/wrong.java"), "utf8");
const refResult = await runHarnessFallbackInProcess(
  ROBOT_TASKS["wpilib-2"], refCode, { config: engine });
check("參考解通過（種子引擎設定）", refResult.passed, refResult.message);
const wrongResult = await runHarnessFallbackInProcess(
  ROBOT_TASKS["wpilib-2"], wrongCode, { config: engine });
check("錯誤解失敗（種子引擎設定）", !wrongResult.passed, wrongResult.message);

// ---- Worker 路由（本機 D1 模擬） ----
const db = new DatabaseSync(":memory:");
for (const f of ["0001_init.sql", "0002_team.sql", "0009_tracks.sql",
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
  if (user) {
    const { authHeaders } = await import("./auth-test-helper.mjs");
    Object.assign(headers, authHeaders(user));
  }
  const res = await worker.fetch(new Request(`https://api.example.com${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

let r = await call("GET", "/api/course/content", "student1");
check("學員讀啟用版（無發布版回種子模式）",
  r.status === 200 && r.data.edition === "2026" && r.data.source === "seed");
r = await call("GET", "/api/course/content", null);
check("未登入不可讀課程內容", r.status === 401);
r = await call("GET", "/api/admin/course?edition=2026", "student1");
check("學員不可進課程管理", r.status === 403);
r = await call("POST", "/api/admin/course/import", "officer1",
  { edition: "2026", publish: true, content: seed, engineConfig: engine });
check("幹部不可匯入（限管理員）", r.status === 403);
r = await call("POST", "/api/admin/course/import", "admin1",
  { edition: "2026", publish: true, content: seed, engineConfig: engine, note: "測試匯入種子" });
check("管理員匯入種子並發布", r.status === 200 && r.data.id, JSON.stringify(r.data).slice(0, 120));
r = await call("GET", "/api/course/content", "student1");
check("學員讀到 D1 已發布內容",
  r.data.source === "d1" && r.data.content.programming.lessons.length === 41 &&
  r.data.engineConfig.wpilibVersion === "2026");

// 幹部改課文草稿→發布
const edited = JSON.parse(JSON.stringify(seed));
edited.programming.lessons[0].title = "變數與型別（幹部修訂）";
r = await call("POST", "/api/admin/course/draft", "officer1", { edition: "2026", content: edited });
check("幹部存草稿", r.status === 200);
r = await call("GET", "/api/course/content", "student1");
check("草稿不影響學員", r.data.content.programming.lessons[0].title !== "變數與型別（幹部修訂）");
r = await call("POST", "/api/admin/course/publish", "officer1", { edition: "2026" });
check("幹部發布草稿", r.status === 200);
r = await call("GET", "/api/course/content", "student1");
check("學員看到新發布內容",
  r.data.content.programming.lessons[0].title === "變數與型別（幹部修訂）");

// 版本回復
r = await call("GET", "/api/admin/course?edition=2026", "officer1");
const archived = r.data.versions.find((v) => v.status === "archived" && v.note === "測試匯入種子");
check("版本清單含歷史版", Boolean(archived));
r = await call("POST", "/api/admin/course/restore", "officer1", { versionId: archived.id });
check("幹部回復歷史版本", r.status === 200);
r = await call("GET", "/api/course/content", "student1");
check("回復後學員看到舊版",
  r.data.content.programming.lessons[0].title !== "變數與型別（幹部修訂）");

// 引擎：幹部草稿、管理員發布
r = await call("POST", "/api/admin/course/engine/draft", "officer1",
  { edition: "2026", config: engine });
check("幹部存引擎草稿", r.status === 200);
r = await call("POST", "/api/admin/course/engine/publish", "officer1",
  { edition: "2026", config: engine });
check("幹部不可發布引擎（限管理員）", r.status === 403);
r = await call("POST", "/api/admin/course/engine/publish", "admin1",
  { edition: "2026", config: badAlias });
check("壞引擎設定發布被擋", r.status === 400);
r = await call("POST", "/api/admin/course/engine/validate", "officer1",
  { edition: "2026", config: engine });
check("引擎驗證端點", r.status === 200 && r.data.ok === true);

// 版本切換：2027 無內容擋下，匯入後可切，學員只看 2027
r = await call("POST", "/api/admin/course/edition", "admin1", { edition: "2027" });
check("2027 無已發布內容時切換被擋", r.status === 400);
r = await call("POST", "/api/admin/course/edition", "officer1", { edition: "2027" });
check("幹部不可切換版本", r.status === 403);
await call("POST", "/api/admin/course/import", "admin1",
  { edition: "2027", publish: true, content: seed2027, engineConfig: buildSeedEngineConfig("2027") });
r = await call("POST", "/api/admin/course/edition", "admin1", { edition: "2027" });
check("管理員切換到 2027", r.status === 200 && r.data.activeEdition === "2027");
r = await call("GET", "/api/course/content", "student1");
check("學員只看到 2027 版", r.data.edition === "2027" && r.data.content.edition === "2027");
r = await call("POST", "/api/admin/course/edition", "admin1", { edition: "2026" });
check("切回 2026", r.status === 200);

// 回復種子：封存 D1 發布版
r = await call("POST", "/api/admin/course/reset-seed", "admin1", { edition: "2026" });
check("回復程式碼種子", r.status === 200);
r = await call("GET", "/api/course/content", "student1");
check("回復後學員走種子模式", r.data.source === "seed" && r.data.content === null);

// 稽核紀錄
const audits = db.prepare(
  "SELECT action FROM audit_logs WHERE action LIKE 'course%' OR action LIKE 'engine%'").all();
check("操作留稽核紀錄", audits.length >= 6, audits.map((a) => a.action).join(","));

console.log(`\n共 ${passed + failed} 項，通過 ${passed}、失敗 ${failed}。`);
process.exit(failed ? 1 : 0);
