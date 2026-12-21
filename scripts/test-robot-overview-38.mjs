// 幹部程式組完成狀況（2026-12-20）：統一 41 課（24 綜合＋17 觀念）總覽/明細、
// 小關卡部分進度（migration 0029）、匯出覆蓋、權限、D1 啟用版清單優先。
// 用法：node scripts/test-robot-overview-38.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

// 前端 mergeConceptLessons 的 41 課順序（觀念課排在對應綜合課之前）。
const EXPECTED_38 = [
  "java-1a", "java-1", "java-2a", "java-2", "java-3a", "java-3", "java-4a", "java-4",
  "git-1a", "git-1b", "git-1", "resources-1", "wpilib-2a", "wpilib-2", "wpilib-3", "sensors-1",
  "sensors-3", "sensors-2a", "sensors-2", "resources-2", "ir-3", "command-1a", "command-1",
  "command-2a", "command-2", "ir-1a", "ir-1", "command-3", "sensors-4a", "sensors-4",
  "ir-2", "wpilib-1a", "wpilib-1", "resources-3", "git-2", "ir-4a", "ir-4", "router-1", "climber-1",
  "vision-2", "turret-1",
];
const CONCEPT_IDS = EXPECTED_38.filter((id) =>
  ["java-1a", "java-2a", "java-3a", "java-4a", "git-1a", "git-1b", "wpilib-2a",
   "sensors-2a", "command-1a", "command-2a", "ir-1a", "sensors-4a", "wpilib-1a",
   "ir-4a", "resources-1", "resources-2", "resources-3"].includes(id));

const db = new DatabaseSync(":memory:");
db.exec(["0001_init.sql", "0002_team.sql", "0003_oj.sql", "0004_robot_code.sql"]
  .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n"));
applyAuthMigration(db, root);

const now = new Date().toISOString();
const insProfile = db.prepare(
  "INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)");
for (const [id, name, role] of [
  ["u1", "學員一", "student"], ["u2", "學員二", "student"],
  ["u3", "學員三", "student"], ["u4", "學員四", "student"],
  ["o1", "幹部", "student"], ["a1", "管理者", "admin"],
]) {
  insProfile.run(id, name, `${id}@test.local`, role, now);
  seedSession(db, id);
}
db.prepare(
  "INSERT INTO team_members (profile_id, student_id, avatar_url, team_role, updated_at) VALUES ('o1', NULL, NULL, 'officer', ?)"
).run(now);
// 0029 套用前先放一筆舊進度：套用後 mini 欄位應為 NULL（不編造）。
db.prepare(
  "INSERT INTO lesson_progress (profile_id, lesson_id, completed, quiz_score, updated_at) VALUES ('u2', 'java-1a', 1, 100, ?)"
).run(now);
db.exec(readFileSync(join(root, "migrations", "0029_lesson_mini_progress.sql"), "utf8"));

const env = {
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...params) => ({
        run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
        all() { return { results: stmt.all(...params) }; },
        first() { const row = stmt.get(...params); return row === undefined ? null : row; },
      });
      return {
        bind: (...params) => bound(...params),
        run: () => bound().run(), all: () => bound().all(), first: () => bound().first(),
      };
    },
  },
};
async function call(method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", ...headers } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { /* noop */ }
  return { status: res.status, data };
}
const asU1 = authHeaders("u1"), asOfficer = authHeaders("o1"), asAdmin = authHeaders("a1");

console.log("\n== migration 0029 ==");
{
  const cols = db.prepare("PRAGMA table_info(lesson_progress)").all().map((c) => c.name);
  check("mini_done/mini_total 欄位存在", cols.includes("mini_done") && cols.includes("mini_total"));
  const old = db.prepare(
    "SELECT mini_done, mini_total FROM lesson_progress WHERE profile_id='u2' AND lesson_id='java-1a'").get();
  check("舊資料 mini 為 NULL（未記錄）", old.mini_done === null && old.mini_total === null);
}

console.log("\n== 種子清單與前端一致 ==");
{
  // 前端觀念課 id 集合（concept-lessons.ts）與綜合課 id 集合（robot/component）。
  const conceptSrc = readFileSync(join(root, "src/data/concept-lessons.ts"), "utf8");
  const frontConcept = [...conceptSrc.matchAll(/\n    id: "([^"]+)",\n    kind: "concept"/g)]
    .map((m) => m[1]);
  check("前端觀念課 17 課", frontConcept.length === 17, frontConcept.join(","));
  check("觀念課集合一致",
    [...frontConcept].sort().join(",") === [...CONCEPT_IDS].sort().join(","));
  const frontComp = ["src/data/robot-course.ts", "src/data/component-course.ts"]
    .flatMap((f) => [...readFileSync(join(root, f), "utf8")
      .matchAll(/\{\s*\n\s*id: "([^"]+)",\s*\n\s*stageId:/g)].map((m) => m[1]));
  check("前端綜合課 24 課", frontComp.length === 24, `n=${frontComp.length}`);
  check("41 課 = 24 綜合＋17 觀念且無重複",
    EXPECTED_38.length === 41 && new Set(EXPECTED_38).size === 41 &&
    EXPECTED_38.filter((id) => !CONCEPT_IDS.includes(id)).sort().join(",") ===
      [...frontComp].sort().join(","));
}

console.log("\n== 小關卡部分進度寫入與驗證 ==");
{
  const ok = await call("POST", "/api/progress",
    { lessonId: "java-2a", profileId: "u1", miniDone: 2, miniTotal: 5 }, asU1);
  check("mini 2/5 寫入 200", ok.status === 200);
  const row = db.prepare(
    "SELECT completed, mini_done, mini_total FROM lesson_progress WHERE profile_id='u1' AND lesson_id='java-2a'").get();
  check("mini 寫入且不標完成", row.mini_done === 2 && row.mini_total === 5 && row.completed === 0);
  await call("POST", "/api/progress",
    { lessonId: "java-2a", profileId: "u1", miniDone: 1, miniTotal: 5 }, asU1);
  const row2 = db.prepare(
    "SELECT mini_done FROM lesson_progress WHERE profile_id='u1' AND lesson_id='java-2a'").get();
  check("mini 保留最遠進度（不倒退）", row2.mini_done === 2);
  for (const [label, body] of [
    ["done>total", { miniDone: 6, miniTotal: 5 }],
    ["只給 done", { miniDone: 1 }],
    ["非整數", { miniDone: 1.5, miniTotal: 5 }],
    ["total=0", { miniDone: 0, miniTotal: 0 }],
    ["負數", { miniDone: -1, miniTotal: 5 }],
  ]) {
    const bad = await call("POST", "/api/progress",
      { lessonId: "java-2a", profileId: "u1", ...body }, asU1);
    check(`mini 驗證拒絕：${label}`, bad.status === 400, `status=${bad.status}`);
  }
  const other = await call("POST", "/api/progress",
    { lessonId: "java-2a", profileId: "u2", miniDone: 1, miniTotal: 5 }, asU1);
  check("不可代寫他人 mini 403", other.status === 403);
}

console.log("\n== 總覽 41 課彙總 ==");
{
  // u1：觀念 java-1a 完成、綜合 java-1 通過、java-2a 小關卡 2/5 進行中。
  await call("POST", "/api/progress",
    { lessonId: "java-1a", profileId: "u1", completed: true, quizScore: 100 }, asU1);
  // java-1 為判題課（passed 須 rb AC 佐證），此處直接種通過紀錄測彙總。
  db.prepare(
    `INSERT INTO robot_code (profile_id, lesson_id, code, passed_code, passed, attempts, metrics, updated_at)
     VALUES ('u1', 'java-1', '// java1', '// java1', 1, 3, NULL, ?)`).run(now);
  // u2：wpilib-2 通過（匯出課）＋舊觀念完成（mini 未記錄）。
  await call("PUT", "/api/robot-code",
    { lessonId: "wpilib-2", code: "// drive", passed: true }, authHeaders("u2"));
  // u4：41 課全完成。
  for (const id of CONCEPT_IDS) {
    db.prepare(
      "INSERT OR REPLACE INTO lesson_progress (profile_id, lesson_id, completed, quiz_score, updated_at) VALUES ('u4', ?, 1, 100, ?)"
    ).run(id, now);
  }
  for (const id of EXPECTED_38.filter((x) => !CONCEPT_IDS.includes(x))) {
    db.prepare(
      `INSERT OR REPLACE INTO robot_code (profile_id, lesson_id, code, passed_code, passed, attempts, metrics, updated_at)
       VALUES ('u4', ?, '// c', '// passed', 1, 1, NULL, ?)`
    ).run(id, now);
  }

  const denied = await call("GET", "/api/admin/robot-overview", undefined, asU1);
  check("學員讀總覽 403", denied.status === 403);
  const ov = await call("GET", "/api/admin/robot-overview", undefined, asOfficer);
  check("幹部總覽 200、totalLessons=41、觀念17/綜合24",
    ov.status === 200 && ov.data.totalLessons === 41 &&
    ov.data.conceptTotal === 17 && ov.data.comprehensiveTotal === 24 &&
    ov.data.exportTotal === 19);
  check("lessons 清單順序/kind 與前端一致",
    ov.data.lessons.map((l) => l.id).join(",") === EXPECTED_38.join(",") &&
    ov.data.lessons.every((l, i) => l.number === i + 1 &&
      l.kind === (CONCEPT_IDS.includes(l.id) ? "concept" : "comprehensive")));
  const u1 = ov.data.students.find((s) => s.profileId === "u1");
  check("u1 完成 2/41（觀念1＋綜合1）、百分比 5、進行中",
    u1.completedLessons === 2 && u1.percent === 5 &&
    u1.conceptCompleted === 1 && u1.comprehensivePassed === 1 &&
    u1.status === "in-progress", JSON.stringify(u1));
  check("u1 卡在 java-2a（觀念課）、attempted 含 java-2a",
    u1.currentLessonId === "java-2a" && u1.currentLesson.kind === "concept" &&
    u1.attemptedLessonIds.includes("java-2a"));
  check("u1 匯出 0/19 none（java-1 非匯出課）、最近活動有值",
    u1.exportReadyCount === 0 && u1.exportStatus === "none" &&
    typeof u1.lastActivity === "string");
  const u2 = ov.data.students.find((s) => s.profileId === "u2");
  check("u2 匯出 1/19 partial、卡在 java-1（java-1a 已完成）",
    u2.exportReadyCount === 1 && u2.exportStatus === "partial" &&
    u2.currentLessonId === "java-1", JSON.stringify(u2));
  const u3 = ov.data.students.find((s) => s.profileId === "u3");
  check("u3 未開始、卡在第 1 課 java-1a、最近活動 null",
    u3.status === "not-started" && u3.completedLessons === 0 &&
    u3.currentLessonId === "java-1a" && u3.lastActivity === null);
  const u4 = ov.data.students.find((s) => s.profileId === "u4");
  check("u4 全完成 41/41、100%、current=null、匯出完整 19/19",
    u4.completedLessons === 41 && u4.percent === 100 && u4.status === "completed" &&
    u4.currentLessonId === null && u4.exportComplete === true &&
    u4.exportReadyCount === 19 && u4.conceptCompleted === 17 &&
    u4.comprehensivePassed === 24);
}

console.log("\n== 單一學員 41 課明細 ==");
{
  const denied = await call("GET", "/api/admin/robot-student/u1", undefined, asU1);
  check("學員讀明細 403", denied.status === 403);
  const detail = await call("GET", "/api/admin/robot-student/u1", undefined, asAdmin);
  check("明細固定 41 課順序一致",
    detail.status === 200 && detail.data.lessons.length === 41 &&
    detail.data.lessons.map((l) => l.lessonId).join(",") === EXPECTED_38.join(",") &&
    detail.data.totalLessons === 41 && detail.data.completedLessons === 2);
  const byId = new Map(detail.data.lessons.map((l) => [l.lessonId, l]));
  const concept = byId.get("java-1a");
  check("觀念課已完成、attempts=null、mini 未記錄 null、無程式碼",
    concept.kind === "concept" && concept.status === "passed" &&
    concept.attempts === null && concept.miniDone === null &&
    concept.code === null && concept.passedCode === null);
  const mini = byId.get("java-2a");
  check("小關卡 2/5 進行中",
    mini.status === "attempted" && mini.miniDone === 2 && mini.miniTotal === 5);
  const comp = byId.get("java-1");
  check("綜合課通過、attempts 有值、hasPassedCode、程式碼保留",
    comp.kind === "comprehensive" && comp.status === "passed" &&
    comp.attempts >= 1 && comp.hasPassedCode === true &&
    comp.passedCode === "// java1");
  const untouched = byId.get("turret-1");
  check("未開始課 status/attempts/mini",
    untouched.status === "not-started" && untouched.attempts === 0 &&
    untouched.miniDone === null && untouched.updatedAt === null);
  const notFound = await call("GET", "/api/admin/robot-student/nope", undefined, asAdmin);
  check("明細帳號不存在 404", notFound.status === 404);
}

console.log("\n== D1 啟用版清單優先 ==");
{
  db.exec(readFileSync(join(root, "migrations", "0020_course_content.sql"), "utf8"));
  const insertContent = (id, lessons) => {
    db.prepare("UPDATE course_content_versions SET status='archived' WHERE status='published'").run();
    db.prepare(
      `INSERT INTO course_content_versions (id, edition, content_json, status, note, created_by, created_at, published_at)
       VALUES (?, '2026', ?, 'published', '', NULL, ?, ?)`
    ).run(id, JSON.stringify({
      schemaVersion: 1, edition: "2026", label: "test",
      programming: { stages: [{ id: "s", title: "S" }], lessons },
      tracks: {},
    }), new Date(Date.now() + 1000).toISOString(), now);
  };
  // D1 已含 41 課（自訂課名）→ 照 D1 順序/kind/課名。
  insertContent("c38", EXPECTED_38.map((id, i) => ({
    id, stageId: "s", number: i + 1, title: `D1-${id}`,
    kind: CONCEPT_IDS.includes(id) ? "concept" : undefined,
  })));
  let ov = await call("GET", "/api/admin/robot-overview", undefined, asAdmin);
  check("D1 41 課優先（課名取 D1、總數 41）",
    ov.data.totalLessons === 41 && ov.data.lessons[0].title === "D1-java-1a" &&
    ov.data.lessons.map((l) => l.id).join(",") === EXPECTED_38.join(","));
  // D1 只有 24 綜合課 → 比照前端注入觀念課，仍為 41。
  insertContent("c24", EXPECTED_38.filter((id) => !CONCEPT_IDS.includes(id))
    .map((id, i) => ({ id, stageId: "s", number: i + 1, title: `舊-${id}` })));
  ov = await call("GET", "/api/admin/robot-overview", undefined, asAdmin);
  check("D1 24 課自動補觀念課為 41、順序不錯位",
    ov.data.totalLessons === 41 &&
    ov.data.lessons.map((l) => l.id).join(",") === EXPECTED_38.join(",") &&
    ov.data.conceptTotal === 17);
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
