// 小關卡作答紀錄（2026-12-20）：migration 0030、本人回報、幹部明細彙總、權限。
// 用法：node scripts/test-mini-attempts.mjs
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

const db = new DatabaseSync(":memory:");
db.exec(["0001_init.sql", "0002_team.sql", "0003_oj.sql", "0004_robot_code.sql"]
  .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n"));
applyAuthMigration(db, root);
db.exec(readFileSync(join(root, "migrations", "0029_lesson_mini_progress.sql"), "utf8"));

const now = new Date().toISOString();
const insProfile = db.prepare(
  "INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)");
for (const [id, name, role] of [
  ["u1", "學員一", "student"], ["u2", "學員二", "student"],
  ["o1", "幹部", "student"], ["a1", "管理者", "admin"],
]) {
  insProfile.run(id, name, `${id}@test.local`, role, now);
  seedSession(db, id);
}
db.prepare(
  "INSERT INTO team_members (profile_id, student_id, avatar_url, team_role, updated_at) VALUES ('o1', NULL, NULL, 'officer', ?)"
).run(now);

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
const asU1 = authHeaders("u1"), asU2 = authHeaders("u2"),
  asOfficer = authHeaders("o1"), asAdmin = authHeaders("a1");

console.log("\n== 缺表 fallback（migration 未套用）==");
{
  const r = await call("POST", "/api/mini-attempts",
    { lessonId: "java-1a", miniIndex: 0, miniTitle: "前置小測", kind: "choice", answer: "A", correct: false }, asU1);
  check("缺表回 ok:false 不擋上課", r.status === 200 && r.data.ok === false);
}

db.exec(readFileSync(join(root, "migrations", "0030_mini_attempts.sql"), "utf8"));

console.log("\n== 本人回報與嘗試序號 ==");
{
  const r1 = await call("POST", "/api/mini-attempts",
    { lessonId: "java-1a", miniIndex: 0, miniTitle: "前置小測", kind: "choice", answer: "選項甲", correct: false }, asU1);
  check("第一次答錯 attemptNo=1", r1.data.ok === true && r1.data.attemptNo === 1);
  const r2 = await call("POST", "/api/mini-attempts",
    { lessonId: "java-1a", miniIndex: 0, miniTitle: "前置小測", kind: "choice", answer: "選項乙", correct: false }, asU1);
  check("第二次答錯 attemptNo=2", r2.data.attemptNo === 2);
  const r3 = await call("POST", "/api/mini-attempts",
    { lessonId: "java-1a", miniIndex: 0, miniTitle: "前置小測", kind: "choice", answer: "選項丙", correct: true }, asU1);
  check("第三次答對 attemptNo=3", r3.data.attemptNo === 3);
  const r4 = await call("POST", "/api/mini-attempts",
    { lessonId: "java-1a", miniIndex: 1, miniTitle: "填空", kind: "fill", answer: "空格 1：intt", correct: false }, asU1);
  check("不同關卡序號獨立", r4.data.attemptNo === 1);
  const bad = await call("POST", "/api/mini-attempts",
    { lessonId: "java-1a", miniIndex: 100, correct: true }, asU1);
  check("序號超範圍 400", bad.status === 400);
  const bad2 = await call("POST", "/api/mini-attempts",
    { lessonId: "java-1a", miniIndex: 0, correct: "yes" }, asU1);
  check("correct 非 boolean 400", bad2.status === 400);
  const anon = await call("POST", "/api/mini-attempts",
    { lessonId: "java-1a", miniIndex: 0, correct: true });
  check("未登入不可回報", anon.status === 401 || anon.status === 403, `status=${anon.status}`);
}

console.log("\n== 幹部明細彙總 ==");
{
  const r = await call("GET", "/api/admin/robot-student/u1", undefined, asOfficer);
  check("幹部可讀明細", r.status === 200);
  const lesson = r.data.lessons.find((l) => l.lessonId === "java-1a");
  check("逐課含 miniChallenges", Array.isArray(lesson.miniChallenges) && lesson.miniChallenges.length === 2);
  const ch0 = lesson.miniChallenges[0];
  check("第1關已通過、嘗試3次", ch0.passed === true && ch0.attempts === 3);
  check("答錯內容與序號保留",
    ch0.wrongAttempts.length === 2 &&
    ch0.wrongAttempts[0].answer === "選項甲" && ch0.wrongAttempts[0].attemptNo === 1 &&
    ch0.wrongAttempts[1].answer === "選項乙" && Boolean(ch0.wrongAttempts[1].at));
  check("最後答對內容", ch0.lastCorrect.answer === "選項丙" && ch0.lastCorrect.attemptNo === 3);
  const ch1 = lesson.miniChallenges[1];
  check("第2關未通過、答錯內容", ch1.passed === false && ch1.wrongAttempts[0].answer === "空格 1：intt" && ch1.lastCorrect === null);
  const other = r.data.lessons.find((l) => l.lessonId === "java-1");
  check("無紀錄課回空陣列（未記錄）", Array.isArray(other.miniChallenges) && other.miniChallenges.length === 0);

  const rAdmin = await call("GET", "/api/admin/robot-student/u1", undefined, asAdmin);
  check("管理員可讀", rAdmin.status === 200);
  const rStudent = await call("GET", "/api/admin/robot-student/u1", undefined, asU2);
  check("一般學員不可看他人作答", rStudent.status === 403, `status=${rStudent.status}`);
  const rSelf = await call("GET", "/api/admin/robot-student/u1", undefined, asU1);
  check("學員本人也不可走幹部明細", rSelf.status === 403, `status=${rSelf.status}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
