// 實戰主線後端測試（batch C）：robot_code upsert／attempts／passed 不倒退、
// admin/officer 全班總覽與單一學員明細、學員讀他人 403、
// 階段一 rb- 判題題 AC/WA（mock Judge0）、/oj 列表仍只回 30 題不含 rb-/lesson-。
// 用法：node scripts/test-robot-api.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession } from "./auth-test-helper.mjs";
import { OJ_PROBLEMS } from "../worker/src/oj-problems.js";
import { ROBOT_PROBLEMS } from "../worker/src/robot-problems.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

const migration = ["0001_init.sql", "0002_team.sql", "0003_oj.sql", "0004_robot_code.sql"]
  .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n");
const db = new DatabaseSync(":memory:");
db.exec(migration);
applyAuthMigration(db, root);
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
const now = new Date().toISOString();
const insProfile = db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)");
insProfile.run("u1", "學員一", "u1@test.local", "student", now);
insProfile.run("u2", "學員二", "u2@test.local", "student", now);
insProfile.run("o1", "幹部", "o1@test.local", "student", now);
insProfile.run("a1", "管理者", "a1@test.local", "admin", now);
seedSession(db, "u1");
seedSession(db, "u2");
seedSession(db, "o1");
seedSession(db, "a1");
db.prepare("INSERT INTO team_members (profile_id, student_id, avatar_url, team_role, updated_at) VALUES ('o1', NULL, NULL, 'officer', ?)")
  .run(now);

// mock Judge0：送出程式碼內嵌題目 id 註解，依該題測資 stdin 回預期輸出（AC）或錯誤輸出（WA）。
let judgeMode = "ac";
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).includes("ce.judge0.com")) return realFetch(url, init);
  const body = JSON.parse(init.body);
  const code = Buffer.from(body.source_code, "base64").toString();
  const stdin = Buffer.from(body.stdin, "base64").toString();
  const problem = ROBOT_PROBLEMS.find((p) => code.includes(p.id));
  const test = problem?.tests.find((t) => t.input === stdin);
  const b64 = (s) => Buffer.from(s).toString("base64");
  const payload = judgeMode === "ac"
    ? { status: { id: 3 }, stdout: b64(test ? test.output : ""), time: "0.05" }
    : { status: { id: 3 }, stdout: b64("999999\n"), time: "0.05" };
  return new Response(JSON.stringify(payload), { status: 201, headers: { "Content-Type": "application/json" } });
};

async function call(method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", ...headers } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { /* noop */ }
  return { status: res.status, data };
}
const asU1 = { "Authorization": "Bearer test-token-u1" };
const asU2 = { "Authorization": "Bearer test-token-u2" };
const asOfficer = { "Authorization": "Bearer test-token-o1" };
const asAdmin = { "Authorization": "Bearer test-token-a1" };
const LESSON_IDS = [
  "java-1", "java-2", "java-3", "java-4", "git-1", "wpilib-2", "wpilib-3", "sensors-1",
  "sensors-3", "sensors-2", "ir-3", "command-1", "command-2", "ir-1", "command-3",
  "sensors-4", "ir-2", "wpilib-1", "git-2", "ir-4", "router-1", "climber-1", "vision-2", "turret-1",
];

console.log("\n== 階段一題庫形狀 ==");
{
  check("rb 題共 14 題", ROBOT_PROBLEMS.length === 14, `n=${ROBOT_PROBLEMS.length}`);
  const byLesson = {};
  for (const p of ROBOT_PROBLEMS) (byLesson[p.lessonId] ||= []).push(p.id);
  check("每課 2-3 題且 id 前綴正確",
    ["java-1", "java-2", "java-3", "java-4", "git-1"].every((l) =>
      byLesson[l]?.length >= 2 && byLesson[l].length <= 3 &&
      byLesson[l].every((id, i) => id === `rb-${l}-${i + 1}`)),
    JSON.stringify(byLesson));
  check("每題 2 範例、至少 5 隱藏測資、含參考解",
    ROBOT_PROBLEMS.every((p) => p.samples.length === 2 &&
      p.tests.length >= 5 &&
      typeof p.solution === "string" && p.solution.includes("public class Main") &&
      p.statement && p.inputSpec && p.outputSpec));
}

console.log("\n== robot-code 讀寫與驗證 ==");
{
  const noAuth = await call("GET", "/api/robot-code");
  check("未登入讀 robot-code 401", noAuth.status === 401);
  const empty = await call("GET", "/api/robot-code", undefined, asU1);
  check("初始紀錄為空、目前課程 java-1",
    empty.status === 200 && empty.data.records.length === 0 &&
    empty.data.completedLessons === 0 && empty.data.currentLessonId === "java-1" &&
    empty.data.totalLessons === 24);

  const badLesson = await call("PUT", "/api/robot-code", { lessonId: "nope-1", code: "x", passed: false }, asU1);
  check("lessonId 不在白名單 400", badLesson.status === 400);
  const tooLong = await call("PUT", "/api/robot-code", { lessonId: "java-1", code: "x".repeat(20001), passed: false }, asU1);
  check("code 過長 400", tooLong.status === 400);
  const badPassed = await call("PUT", "/api/robot-code", { lessonId: "java-1", code: "x", passed: "yes" }, asU1);
  check("passed 非布林 400", badPassed.status === 400);
  const badMetrics = await call("PUT", "/api/robot-code", { lessonId: "java-1", code: "x", passed: false, metrics: [1, 2] }, asU1);
  check("metrics 非物件 400", badMetrics.status === 400);

  const first = await call("PUT", "/api/robot-code",
    { lessonId: "java-1", code: "// attempt1", passed: false, metrics: { score: 40 } }, asU1);
  check("第一次嘗試 attempts=1、未通過、passedCode=null",
    first.status === 200 && first.data.record.attempts === 1 &&
    first.data.record.passed === false && first.data.record.passedCode === null &&
    first.data.record.metrics.score === 40);
  // 階段一 passed 需該課全部 rb 題 AC 佐證：先種 AC，再驗通過；無佐證自報會被降級。
  const forge = await call("PUT", "/api/robot-code",
    { lessonId: "git-1", code: "// forge", passed: true }, asU1);
  check("無 AC 佐證自報 passed 被降級", forge.data.record.passed === false);
  const seedAc = db.prepare(
    "INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at) VALUES (?, ?, 'x', ?, 'AC', 1, 1, 'x', ?)");
  for (const pr of ROBOT_PROBLEMS) {
    seedAc.run(`seed-ac-u1-${pr.id}`, "u1", pr.id, new Date().toISOString());
    seedAc.run(`seed-ac-u2-${pr.id}`, "u2", pr.id, new Date().toISOString());
  }
  const second = await call("PUT", "/api/robot-code",
    { lessonId: "java-1", code: "// passing", passed: true, metrics: { score: 100, timeSec: 12.5 } }, asU1);
  check("通過後 attempts=2、passed=true、passedCode 更新",
    second.data.record.attempts === 2 && second.data.record.passed === true &&
    second.data.record.passedCode === "// passing" && second.data.record.code === "// passing");
  const third = await call("PUT", "/api/robot-code",
    { lessonId: "java-1", code: "// retry worse", passed: false, metrics: { score: 10 } }, asU1);
  check("之後失敗 attempts=3、passed 不倒退、passedCode 保留、code 為最新、通過 metrics 不被低分覆寫",
    third.data.record.attempts === 3 && third.data.record.passed === true &&
    third.data.record.passedCode === "// passing" && third.data.record.code === "// retry worse" &&
    third.data.record.metrics.score === 100);
  const fourth = await call("PUT", "/api/robot-code",
    { lessonId: "java-1", code: "// passing v2", passed: true }, asU1);
  check("重做答對 attempts=4、passedCode 覆蓋為新正確版",
    fourth.data.record.attempts === 4 && fourth.data.record.passed === true &&
    fourth.data.record.passedCode === "// passing v2" && fourth.data.record.code === "// passing v2");
  const fifth = await call("PUT", "/api/robot-code",
    { lessonId: "java-1", code: "// retry worse v2", passed: false, metrics: null }, asU1);
  check("重做答錯 attempts=5、passedCode 保留 v2、metrics null 不清空通過紀錄",
    fifth.data.record.attempts === 5 && fifth.data.record.passed === true &&
    fifth.data.record.passedCode === "// passing v2" && fifth.data.record.code === "// retry worse v2" &&
    fifth.data.record.metrics.score === 100);

  const mine = await call("GET", "/api/robot-code", undefined, asU1);
  check("GET 自己紀錄含 code/passedCode、完成 1 課、目前課程 java-2",
    mine.data.records.find((r) => r.lessonId === "java-1")?.passedCode === "// passing v2" &&
    mine.data.completedLessons === 1 && mine.data.currentLessonId === "java-2");
  const other = await call("GET", "/api/robot-code", undefined, asU2);
  check("學員二讀不到學員一紀錄（只回自己）", other.data.records.length === 0);
}

console.log("\n== admin 總覽與單一學員明細權限 ==");
{
  // 種判題紀錄：u1 OJ AC 1 題、rb AC 1 題、lesson AC 1 題 → ojAc 應只計 OJ 的 1。
  const insSub = db.prepare(
    "INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at) VALUES (?, 'u1', '學員一', ?, 'AC', 1, 1, 'x', ?)");
  insSub.run("seed-oj", OJ_PROBLEMS[0].id, now);
  insSub.run("seed-rb", ROBOT_PROBLEMS[0].id, now);
  insSub.run("seed-lesson", "lesson-java-1-ex1", now);

  const studentOverview = await call("GET", "/api/admin/robot-overview", undefined, asU1);
  check("學員讀全班總覽 403", studentOverview.status === 403);
  const studentOther = await call("GET", "/api/admin/robot-student/u2", undefined, asU1);
  check("學員讀他人明細 403", studentOther.status === 403);
  const studentSelf = await call("GET", "/api/admin/robot-student/u1", undefined, asU1);
  check("學員讀自己 admin 明細亦 403（admin/officer 限定）", studentSelf.status === 403);

  for (const [label, headers] of [["officer", asOfficer], ["admin", asAdmin]]) {
    const overview = await call("GET", "/api/admin/robot-overview", undefined, headers);
    const u1 = overview.data?.students?.find((s) => s.profileId === "u1");
    check(`${label} 總覽 200、u1 完成 1/38 課/卡在 java-1a/ojAc=1/lastActivity 有值`,
      overview.status === 200 && overview.data.totalLessons === 38 &&
      u1?.completedLessons === 1 && u1?.currentLessonId === "java-1a" &&
      u1?.comprehensivePassed === 1 && u1?.conceptCompleted === 0 &&
      u1?.ojAc === 1 && typeof u1?.lastActivity === "string",
      JSON.stringify(u1));
  }

  const detail = await call("GET", "/api/admin/robot-student/u1", undefined, asOfficer);
  check("officer 單一明細固定 38 課（24 綜合＋14 觀念）",
    detail.status === 200 && detail.data.lessons.length === 38 &&
    detail.data.lessons.filter((l) => l.kind === "comprehensive")
      .map((l) => l.lessonId).join(",") === LESSON_IDS.join(",") &&
    detail.data.lessons.filter((l) => l.kind === "concept").length === 14);
  const java1 = detail.data.lessons.find((l) => l.lessonId === "java-1");
  check("java-1 明細 status/attempts/metrics/code/passedCode",
    java1.status === "passed" && java1.passed === true && java1.attempts === 5 &&
    java1.metrics.score === 100 && java1.code === "// retry worse v2" &&
    java1.passedCode === "// passing v2" && typeof java1.updatedAt === "string");
  const java2 = detail.data.lessons.find((l) => l.lessonId === "java-2");
  check("未開始課 status=not-started、attempts=0、code=null",
    java2.status === "not-started" && java2.attempts === 0 &&
    java2.code === null && java2.passedCode === null && java2.updatedAt === null);
  const notFound = await call("GET", "/api/admin/robot-student/nope", undefined, asAdmin);
  check("明細帳號不存在 404", notFound.status === 404);

  // u2 全 24 綜合課通過 → completedLessons=24/38、卡在第一課觀念課 java-1a。
  for (const lessonId of LESSON_IDS) {
    await call("PUT", "/api/robot-code", { lessonId, code: `// ${lessonId}`, passed: true }, asU2);
  }
  const overview2 = await call("GET", "/api/admin/robot-overview", undefined, asAdmin);
  const u2 = overview2.data.students.find((s) => s.profileId === "u2");
  check("全綜合課通過學員 completedLessons=24/38、currentLessonId=java-1a",
    u2.completedLessons === 24 && u2.currentLessonId === "java-1a" &&
    u2.completedLessonIds.length === 24 && u2.comprehensivePassed === 24);
}

console.log("\n== rb- 判題（mock Judge0）與列表隔離 ==");
{
  const list = await call("GET", "/api/oj/problems", undefined, asU1);
  check("/oj 列表仍 30 題、不含 rb-/lesson-",
    list.status === 200 && list.data.problems.length === 30 &&
    !list.data.problems.some((p) => p.id.startsWith("rb-") || p.id.startsWith("lesson-")));

  const rb = ROBOT_PROBLEMS[0];
  const detail = await call("GET", `/api/oj/problems/${rb.id}`, undefined, asU1);
  check("rb 題詳情 200、含 lessonId 與 2 範例",
    detail.status === 200 && detail.data.problem.lessonId === "java-1" &&
    detail.data.problem.samples.length === 2);
  const draw = JSON.stringify(detail.data);
  check("rb 題詳情不含隱藏測資與參考解",
    !draw.includes('"tests"') && !draw.includes('"solution"') && !draw.includes("public class Main"));

  db.exec("DELETE FROM oj_submissions");
  judgeMode = "ac";
  const ac = await call("POST", "/api/oj/submit",
    { problemId: rb.id, code: `// ${rb.id}\npublic class Main {}` }, asU1);
  check("rb 題 AC 全組通過",
    ac.status === 200 && ac.data.verdict === "AC" && ac.data.passed === rb.tests.length,
    `status=${ac.status} verdict=${ac.data?.verdict} passed=${ac.data?.passed}/${ac.data?.total}`);
  db.exec("DELETE FROM oj_submissions");
  db.exec("DELETE FROM auth_rate WHERE kind = 'oj_submit'");
  judgeMode = "wa";
  const wa = await call("POST", "/api/oj/submit",
    { problemId: rb.id, code: `// ${rb.id}\npublic class Main {}` }, asU1);
  check("rb 題 WA", wa.status === 200 && wa.data.verdict === "WA");

  const insSub = db.prepare(
    "INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at) VALUES (?, 'u1', '學員一', ?, 'AC', 1, 1, 'x', ?)");
  insSub.run("seed2-oj", OJ_PROBLEMS[0].id, now);
  insSub.run("seed2-rb", rb.id, now);
  const summary = await call("GET", "/api/oj/admin-summary", undefined, asAdmin);
  check("admin-summary rb AC 分開計、不灌 OJ 題數",
    summary.status === 200 && summary.data.totalRobotProblems === 14 &&
    summary.data.summary.some((r) => r.profile_id === "u1" &&
      r.ac_problems === 1 && r.robot_ac_problems === 1));
}

globalThis.fetch = realFetch;
console.log(`\nrobot API 測試：${passed} 通過，${failed} 失敗`);
process.exit(failed ? 1 : 0);
