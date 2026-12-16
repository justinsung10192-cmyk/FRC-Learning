// 線上判題（OJ）測試：mock Judge0 fetch，直接呼叫 worker fetch handler，
// 驗證 AC/WA/CE/RE/TLE、限流 429、未登入 403、題目不存在 404、
// 列表與題目詳情不洩漏隱藏測資與參考解、判題服務錯誤回 502。
// 用法：node scripts/test-oj.mjs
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

const migration = ["0001_init.sql", "0002_team.sql", "0003_oj.sql"]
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
db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES ('u1','學員一','u1@test.local','student',?)")
  .run(new Date().toISOString());
db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES ('a1','管理者','a1@test.local','admin',?)")
  .run(new Date().toISOString());
seedSession(db, "u1");
seedSession(db, "a1");

// mock Judge0：依 judgeMode 回不同狀態；AC 模式回該題對應測資的預期輸出。
const problem = OJ_PROBLEMS[0];
let judgeMode = "ac";
let judgeCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).includes("ce.judge0.com")) return realFetch(url, init);
  judgeCalls++;
  if (judgeMode === "down") throw new Error("network down");
  const body = JSON.parse(init.body);
  const stdin = Buffer.from(body.stdin, "base64").toString();
  const test = [...OJ_PROBLEMS, ...ROBOT_PROBLEMS].flatMap((p) => p.tests).find((t) => t.input === stdin);
  const b64 = (s) => Buffer.from(s).toString("base64");
  const payloads = {
    ac: { status: { id: 3 }, stdout: b64(test ? test.output : ""), time: "0.05" },
    wa: { status: { id: 3 }, stdout: b64("999999\n"), time: "0.05" },
    ce: { status: { id: 6 }, compile_output: b64("Main.java:1: error: ';' expected") },
    re: { status: { id: 11 }, stderr: b64("Exception in thread main") },
    tle: { status: { id: 5 } },
    internal: { status: { id: 13 } },
  };
  const payload = judgeMode === "wa2"
    ? (stdin === problem.tests[1].input ? payloads.wa : payloads.ac)
    : payloads[judgeMode];
  return new Response(JSON.stringify(payload), {
    status: 201, headers: { "Content-Type": "application/json" },
  });
};

async function call(method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", ...headers } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { /* noop */ }
  return { status: res.status, data };
}
const asUser = { "Authorization": "Bearer test-token-u1" };
const code = "public class Main { public static void main(String[] a) {} }";
// 清掉送出紀錄，避免 10 秒間隔干擾各案例
const clearSubs = () => { db.exec("DELETE FROM oj_submissions"); db.exec("DELETE FROM auth_rate WHERE kind = 'oj_submit'"); };

console.log("\n== 題庫列表與詳情不洩漏測資 ==");
{
  const r = await call("GET", "/api/oj/problems", undefined, asUser);
  check("列表 200 且題數正確", r.status === 200 && r.data.problems.length === OJ_PROBLEMS.length);
  const raw = JSON.stringify(r.data);
  check("列表不含 tests/solution", !raw.includes('"tests"') && !raw.includes("public class Main"));
  const d = await call("GET", `/api/oj/problems/${problem.id}`, undefined, asUser);
  check("詳情 200 含範例", d.status === 200 && d.data.problem.samples.length === 2);
  const draw = JSON.stringify(d.data);
  check("詳情不含隱藏測資與參考解",
    !draw.includes('"tests"') && !draw.includes('"solution"') &&
    !problem.tests.some((t) => t.output.length > 3 && draw.includes(JSON.stringify(t.output).slice(1, -1)) && !problem.samples.some((s) => s.output === t.output)));
  const nf = await call("GET", "/api/oj/problems/nope-404", undefined, asUser);
  check("不存在題目 404", nf.status === 404);
}

console.log("\n== 判題 verdict ==");
for (const [mode, expect] of [["ac", "AC"], ["wa", "WA"], ["ce", "CE"], ["re", "RE"], ["tle", "TLE"]]) {
  clearSubs();
  judgeMode = mode;
  judgeCalls = 0;
  const r = await call("POST", "/api/oj/submit", { problemId: problem.id, code }, asUser);
  if (mode === "ac") {
    check("AC 跑完全部測資（相同 stdin 去重）",
      judgeCalls === new Set(problem.tests.map((t) => t.input)).size && r.data.earlyStopped === false,
      `calls=${judgeCalls}`);
  } else {
    check(`${expect} 答錯早停只送第一組`,
      judgeCalls === 1 && r.data.earlyStopped === true && r.data.failedIndex === 1 &&
      r.data.passed === 0 && r.data.total === problem.tests.length && r.data.results.length === 1,
      `calls=${judgeCalls} passed=${r.data?.passed}/${r.data?.total} results=${r.data?.results?.length}`);
  }
  check(`${mode.toUpperCase()} verdict`, r.status === 200 && r.data.verdict === expect,
    `status=${r.status} verdict=${r.data?.verdict} passed=${r.data?.passed}/${r.data?.total}`);
  if (mode === "ac") check("AC 全組通過", r.data.passed === r.data.total && r.data.total === problem.tests.length);
  if (mode === "ce") check("CE 附編譯錯誤訊息", typeof r.data.compileError === "string" && r.data.compileError.includes("error"));
  if (mode === "wa") check("WA 附第一組失敗測資 input/expected/actual",
    r.data.failure && r.data.failure.index === 1 &&
    r.data.failure.input === problem.tests[0].input.slice(0, 500) &&
    r.data.failure.expected === problem.tests[0].output.slice(0, 500) &&
    r.data.failure.actual === "999999\n", JSON.stringify(r.data.failure));
  if (mode === "re") check("RE 附 stderr 摘要",
    typeof r.data.runtimeError === "string" && r.data.runtimeError.includes("Exception in thread main"),
    JSON.stringify(r.data.runtimeError));
}
{
  // 中段失敗早停：第一組 AC、第二組 WA 後即停，不送第三組以後
  clearSubs(); judgeMode = "wa2"; judgeCalls = 0;
  const r = await call("POST", "/api/oj/submit", { problemId: problem.id, code }, asUser);
  check("第二組 WA 早停（只送 2 組、passed=1）",
    r.status === 200 && r.data.verdict === "WA" && judgeCalls === 2 &&
    r.data.passed === 1 && r.data.total === problem.tests.length &&
    r.data.earlyStopped === true && r.data.failedIndex === 2 &&
    r.data.failure?.index === 2 && r.data.results.length === 2,
    `calls=${judgeCalls} passed=${r.data?.passed}/${r.data?.total}`);
  const row = db.prepare("SELECT passed, total FROM oj_submissions").get();
  check("早停紀錄 passed/total 正確", row.passed === 1 && row.total === problem.tests.length);
}

console.log("\n== 保護與錯誤處理 ==");
{
  clearSubs(); judgeMode = "ac";
  const noAuth = await call("POST", "/api/oj/submit", { problemId: problem.id, code });
  check("未登入 401", noAuth.status === 401);
  const nf = await call("POST", "/api/oj/submit", { problemId: "nope", code }, asUser);
  check("題目不存在 404", nf.status === 404);
  const tooLong = await call("POST", "/api/oj/submit", { problemId: problem.id, code: "x".repeat(20001) }, asUser);
  check("程式碼過長 400", tooLong.status === 400);

  const first = await call("POST", "/api/oj/submit", { problemId: problem.id, code }, asUser);
  check("第一次送出成功", first.status === 200);
  const second = await call("POST", "/api/oj/submit", { problemId: problem.id, code }, asUser);
  check("10 秒內重送 429", second.status === 429, JSON.stringify(second.data));

  clearSubs();
  const nowIso = new Date(Date.now() - 20000).toISOString();
  const ins = db.prepare("INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at) VALUES (?, 'u1', '學員一', ?, 'WA', 0, 1, 'x', ?)");
  for (let i = 0; i < 100; i++) ins.run(`seed-${i}`, problem.id, nowIso);
  const daily = await call("POST", "/api/oj/submit", { problemId: problem.id, code }, asUser);
  check("每日上限 429", daily.status === 429, JSON.stringify(daily.data));

  clearSubs(); judgeMode = "down";
  const down = await call("POST", "/api/oj/submit", { problemId: problem.id, code }, asUser);
  check("判題服務掛掉回 502", down.status === 502);
  clearSubs();
  judgeMode = "internal";
  const internal = await call("POST", "/api/oj/submit", { problemId: problem.id, code }, asUser);
  check("判題內部錯誤回 502", internal.status === 502);
  const cnt = db.prepare("SELECT COUNT(*) AS n FROM oj_submissions").get();
  check("502 不寫入送出紀錄", cnt.n === 0);
}

console.log("\n== 統計與管理員摘要 ==");
{
  clearSubs(); judgeMode = "ac";
  await call("POST", "/api/oj/submit", { problemId: problem.id, code }, asUser);
  const list = await call("GET", "/api/oj/problems", undefined, asUser);
  const p0 = list.data.problems.find((p) => p.id === problem.id);
  check("列表我的狀態 AC、通過率 100", p0.myStatus === "ac" && p0.acRate === 100);
  const summary = await call("GET", "/api/oj/admin-summary", undefined, { "Authorization": "Bearer test-token-a1" });
  check("管理員摘要含 AC 題數", summary.status === 200 &&
    summary.data.summary.some((r) => r.profile_id === "u1" && r.ac_problems === 1));
  const forbidden = await call("GET", "/api/oj/admin-summary", undefined, asUser);
  check("非管理員摘要 403", forbidden.status === 403);
}


console.log("\n== 舊 lesson-* 題已移除 ==");
{
  const list = await call("GET", "/api/oj/problems", undefined, asUser);
  check("OJ 列表仍只有 30 題、不含 lesson-",
    list.data.problems.length === OJ_PROBLEMS.length &&
    !list.data.problems.some((p) => p.id.startsWith("lesson-")));
  check("lesson 題詳情 404",
    (await call("GET", "/api/oj/problems/lesson-java-1-ex1", undefined, asUser)).status === 404);
  clearSubs(); judgeMode = "ac";
  check("lesson 題送出 404",
    (await call("POST", "/api/oj/submit", { problemId: "lesson-java-1-ex1", code }, asUser)).status === 404);
  check("lesson 題 solution 404",
    (await call("GET", "/api/oj/problems/lesson-java-1-ex1/solution", undefined, asUser)).status === 404);
  const summary = await call("GET", "/api/oj/admin-summary", undefined, { "Authorization": "Bearer test-token-a1" });
  check("admin-summary 不再回 totalLessonProblems",
    summary.status === 200 && !("totalLessonProblems" in summary.data) &&
    summary.data.totalProblems === OJ_PROBLEMS.length);
}

console.log("\n== 參考解解鎖（失敗 >=5 或已 AC） ==");
{
  clearSubs();
  const locked0 = await call("GET", `/api/oj/problems/${problem.id}/solution`, undefined, asUser);
  check("0 次失敗 solution 403 附 failedAttempts=0",
    locked0.status === 403 && locked0.data.failedAttempts === 0 &&
    locked0.data.requiredFailedAttempts === 5 && !JSON.stringify(locked0.data).includes("public class Main"),
    JSON.stringify(locked0.data));
  const ins = db.prepare("INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at) VALUES (?, 'u1', '學員一', ?, ?, 0, 1, 'x', ?)");
  const nowIso = new Date().toISOString();
  for (let i = 0; i < 4; i++) ins.run(`fail-${i}`, problem.id, "WA", nowIso);
  const locked4 = await call("GET", `/api/oj/problems/${problem.id}/solution`, undefined, asUser);
  check("4 次失敗仍 403、failedAttempts=4",
    locked4.status === 403 && locked4.data.failedAttempts === 4);
  ins.run("fail-4", problem.id, "CE", nowIso);
  const unlocked = await call("GET", `/api/oj/problems/${problem.id}/solution`, undefined, asUser);
  check("5 次失敗解鎖 solution",
    unlocked.status === 200 && unlocked.data.solution === problem.solution &&
    unlocked.data.failedAttempts === 5 && unlocked.data.unlocked === true);
  const p2 = OJ_PROBLEMS[1];
  ins.run("ac-1", p2.id, "AC", nowIso);
  const acUnlocked = await call("GET", `/api/oj/problems/${p2.id}/solution`, undefined, asUser);
  check("已 AC 解鎖 solution", acUnlocked.status === 200 && acUnlocked.data.solution === p2.solution);
  const rb = ROBOT_PROBLEMS[0];
  const rbLocked = await call("GET", `/api/oj/problems/${rb.id}/solution`, undefined, asUser);
  check("rb 題未解鎖 403", rbLocked.status === 403 && rbLocked.data.failedAttempts === 0);
  for (let i = 0; i < 5; i++) ins.run(`rb-fail-${i}`, rb.id, "RE", nowIso);
  const rbUnlocked = await call("GET", `/api/oj/problems/${rb.id}/solution`, undefined, asUser);
  check("rb 題 5 次失敗解鎖 solution",
    rbUnlocked.status === 200 && rbUnlocked.data.solution === rb.solution);
  check("不存在題目 solution 404",
    (await call("GET", "/api/oj/problems/nope-404/solution", undefined, asUser)).status === 404);
  check("未登入 solution 401",
    (await call("GET", `/api/oj/problems/${problem.id}/solution`)).status === 401);
}

globalThis.fetch = realFetch;
console.log(`\nOJ 測試：${passed} 通過，${failed} 失敗`);
process.exit(failed ? 1 : 0);
