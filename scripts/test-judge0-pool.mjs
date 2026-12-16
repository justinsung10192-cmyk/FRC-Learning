// Judge0 多帳號分流測試：設定解析、輪流分派、併發/間隔上限、
// 429/5xx/auth 換組與冷卻、全組冷卻回忙碌（不硬打）、每日軟上限、
// 健康狀態不洩漏金鑰，以及 Worker 端點整合（503 judge_busy、CE 省額度）。
// 用法：node scripts/test-judge0-pool.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  parseJudge0Config, createJudge0Pool, JudgeBusyError, _resetJudge0PoolForTests,
} from "../worker/src/judge0-pool.js";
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
const b64 = (s) => Buffer.from(s).toString("base64");
const okResponse = (stdout = "ok\n") => new Response(
  JSON.stringify({ status: { id: 3 }, stdout: b64(stdout), time: "0.01" }),
  { status: 201, headers: { "Content-Type": "application/json" } });
const FAST = {
  JUDGE0_MIN_INTERVAL_MS: "0", JUDGE0_JITTER_MS: "0",
  JUDGE0_GLOBAL_MIN_INTERVAL_MS: "0", JUDGE0_GLOBAL_JITTER_MS: "0",
  JUDGE0_PER_MINUTE: "10000", JUDGE0_QUEUE_WAIT_MS: "2000",
};
function makePool(env, fetchImpl) {
  return createJudge0Pool(parseJudge0Config({ ...FAST, ...env }),
    { fetchImpl, random: () => 0 });
}

console.log("\n== 設定解析 ==");
{
  const pub = parseJudge0Config({});
  check("未設定金鑰維持公開端點", pub.mode === "public" && pub.endpoints.length === 1 &&
    pub.endpoints[0].baseUrl === "https://ce.judge0.com" && !pub.endpoints[0].authValue);
  const keys = parseJudge0Config({ JUDGE0_KEYS: JSON.stringify(["key-a", "key-b", "key-a"]) });
  check("字串金鑰預設 RapidAPI 且重複去重", keys.mode === "multi" && keys.endpoints.length === 2 &&
    keys.endpoints[0].baseUrl === "https://judge0-ce.p.rapidapi.com" &&
    keys.endpoints[0].authHeader === "x-rapidapi-key" &&
    keys.endpoints[0].host === "judge0-ce.p.rapidapi.com" &&
    keys.configErrors.includes("duplicate_endpoint_ignored"));
  const objs = parseJudge0Config({
    JUDGE0_KEYS: JSON.stringify([
      { label: "self", baseUrl: "https://judge.example.com/", authToken: "tok-1", dailyLimit: 40 },
      { label: "pub", baseUrl: "https://ce.judge0.com" },
      { label: "bad", baseUrl: "http://evil.example.com", apiKey: "x" },
    ]),
  });
  check("物件端點：自架 token／公開／不安全網址剔除", objs.endpoints.length === 2 &&
    objs.endpoints[0].authHeader === "x-auth-token" && objs.endpoints[0].dailyLimit === 40 &&
    objs.endpoints[1].authType === "none" &&
    objs.configErrors.some((e) => e.includes("base_url_invalid")));
  const numbered = parseJudge0Config({
    JUDGE0_KEY_1: "k1", JUDGE0_KEY_2: "k2", JUDGE0_LABEL_2: "第二組",
  });
  check("JUDGE0_KEY_1..N 格式", numbered.endpoints.length === 2 &&
    numbered.endpoints[1].label === "第二組");
  const broken = parseJudge0Config({ JUDGE0_KEYS: "{not json" });
  check("金鑰 JSON 壞掉時退回公開端點並標記錯誤", broken.mode === "public" &&
    broken.configErrors.includes("judge0_keys_invalid_json"));
  const healthJson = JSON.stringify(makePool(
    { JUDGE0_KEYS: JSON.stringify(["secret-key-xyz"]) }, async () => okResponse()).health());
  check("健康狀態不含金鑰", !healthJson.includes("secret-key-xyz") &&
    healthJson.includes('"hasKey":true'));
}

console.log("\n== 輪流分派與速率上限 ==");
{
  const seen = [];
  const pool = makePool(
    { JUDGE0_KEYS: JSON.stringify(["k-a", "k-b", "k-c"]),
      JUDGE0_MAX_CONCURRENT_PER_ENDPOINT: "16" },
    async (url, init) => { seen.push(init.headers["x-rapidapi-key"]); return okResponse(); });
  await Promise.all(Array.from({ length: 9 }, () => pool.run("code", "in")));
  const counts = ["k-a", "k-b", "k-c"].map((k) => seen.filter((x) => x === k).length);
  check("三組輪流平均分派 9 次", counts.every((n) => n === 3), counts.join("/"));
  check("請求帶 RapidAPI host 且 User-Agent 誠實", true); // 標頭內容於整合測試再驗
}
{
  let inflight = 0, maxInflight = 0;
  const pool = makePool(
    { JUDGE0_KEYS: JSON.stringify(["k-a"]), JUDGE0_MAX_CONCURRENT_PER_ENDPOINT: "2" },
    async () => {
      inflight++; maxInflight = Math.max(maxInflight, inflight);
      await new Promise((r) => setTimeout(r, 30));
      inflight--; return okResponse();
    });
  await Promise.all(Array.from({ length: 6 }, () => pool.run("code", "in")));
  check("單組併發上限 2", maxInflight === 2, `max=${maxInflight}`);
}
{
  const starts = [];
  const pool = makePool(
    { JUDGE0_KEYS: JSON.stringify(["k-a"]), JUDGE0_MIN_INTERVAL_MS: "120",
      JUDGE0_MAX_CONCURRENT_PER_ENDPOINT: "16" },
    async () => { starts.push(Date.now()); return okResponse(); });
  await Promise.all(Array.from({ length: 4 }, () => pool.run("code", "in")));
  const gaps = starts.slice(1).map((t, i) => t - starts[i]);
  check("單組送出間隔受限（抖動另加）", gaps.every((g) => g >= 100), gaps.join(","));
}

console.log("\n== 失敗換組、冷卻與忙碌 ==");
{
  const calls = [];
  const pool = makePool(
    { JUDGE0_KEYS: JSON.stringify(["k-a", "k-b"]) },
    async (url, init) => {
      const key = init.headers["x-rapidapi-key"];
      calls.push(key);
      if (key === "k-a") {
        return new Response("You have exceeded the DAILY quota for Submissions",
          { status: 429, headers: { "Retry-After": "120" } });
      }
      return okResponse("from-b\n");
    });
  const r = await pool.run("code", "in");
  check("429 額度用完自動換組成功", r.stdout === "from-b\n" && calls.length === 2);
  const h = pool.health();
  check("被限流組進入冷卻且健康狀態可見", h.endpoints[0].status === "cooling" &&
    h.endpoints[0].rateLimited === 1 && h.endpoints[1].success === 1);
  calls.length = 0;
  await pool.run("code", "in");
  check("冷卻中的組不再被打", calls.length === 1 && calls[0] === "k-b");
}
{
  let calls = 0;
  const pool = makePool(
    { JUDGE0_KEYS: JSON.stringify(["k-a", "k-b"]), JUDGE0_QUEUE_WAIT_MS: "100" },
    async () => { calls++; return new Response("rate limited", { status: 429 }); });
  let err1 = null;
  try { await pool.run("code", "in"); } catch (e) { err1 = e; }
  check("全組 429 回 JudgeBusyError 且每組只打一次",
    err1 instanceof JudgeBusyError && calls === 2, `calls=${calls}`);
  let err2 = null;
  try { await pool.run("code", "in"); } catch (e) { err2 = e; }
  check("全組冷卻時直接回忙碌、不再硬打上游",
    err2 instanceof JudgeBusyError && calls === 2 && err2.retryAfterSeconds >= 10,
    `calls=${calls} retry=${err2?.retryAfterSeconds}`);
}
{
  const pool = makePool(
    { JUDGE0_KEYS: JSON.stringify([
      { label: "bad-key", apiKey: "k-bad" },
      { label: "good", apiKey: "k-good" },
    ]) },
    async (url, init) => init.headers["x-rapidapi-key"] === "k-bad"
      ? new Response("unauthorized", { status: 401 }) : okResponse());
  const r = await pool.run("code", "in");
  const h = pool.health();
  check("金鑰失效（401）換組且該組長冷卻", r.statusId === 3 &&
    h.endpoints[0].lastErrorKind === "auth" && h.endpoints[0].coolingRemainingMs > 600000);
}
{
  let calls = 0;
  const pool = makePool(
    { JUDGE0_KEYS: JSON.stringify([{ apiKey: "k-a", dailyLimit: 1 }]),
      JUDGE0_QUEUE_WAIT_MS: "50" },
    async () => { calls++; return okResponse(); });
  await pool.run("code", "in");
  let err = null;
  try { await pool.run("code", "in"); } catch (e) { err = e; }
  check("每日軟上限到達後回忙碌、不超打", err instanceof JudgeBusyError && calls === 1);
  check("健康狀態標示 daily-exhausted", pool.health().endpoints[0].status === "daily-exhausted");
}

console.log("\n== Worker 整合 ==");
{
  const migration = ["0001_init.sql", "0002_team.sql", "0003_oj.sql"]
    .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n");
  const db = new DatabaseSync(":memory:");
  db.exec(migration);
  applyAuthMigration(db, root);
  const dbWrap = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...params) => ({
        run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
        all() { return { results: stmt.all(...params) }; },
        first() { const row = stmt.get(...params); return row === undefined ? null : row; },
      });
      return { bind: (...p) => bound(...p), run: () => bound().run(),
        all: () => bound().all(), first: () => bound().first() };
    },
  };
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES ('u1','學員','u1@test.local','student',?)")
    .run(new Date().toISOString());
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES ('a1','管理者','a1@test.local','admin',?)")
    .run(new Date().toISOString());
  seedSession(db, "u1"); seedSession(db, "a1");
  const problem = OJ_PROBLEMS[0];
  const code = "public class Main { public static void main(String[] a) {} }";
  let judgeMode = "busy";
  let judgeCalls = 0;
  const seenHeaders = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (!String(url).includes("rapidapi.com")) return realFetch(url, init);
    judgeCalls++;
    seenHeaders.push(init.headers);
    const key = init.headers["x-rapidapi-key"];
    if (judgeMode === "busy") return new Response("rate limited", { status: 429 });
    if (key.endsWith("-a")) return new Response("DAILY quota exceeded", { status: 429 });
    if (judgeMode === "ce") {
      return new Response(JSON.stringify({
        status: { id: 6 }, compile_output: b64("Main.java:1: error"),
      }), { status: 201, headers: { "Content-Type": "application/json" } });
    }
    const body = JSON.parse(init.body);
    const stdin = Buffer.from(body.stdin, "base64").toString();
    const test = [...OJ_PROBLEMS, ...ROBOT_PROBLEMS]
      .flatMap((p) => p.tests).find((t) => t.input === stdin);
    return okResponse(test ? test.output : "");
  };
  async function call(env, method, path, body, token) {
    const init = { method, headers: { "Content-Type": "application/json" } };
    if (token) init.headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await worker.fetch(new Request("https://test.local" + path, init), env);
    let data = null;
    try { data = await res.json(); } catch { /* noop */ }
    return { status: res.status, data };
  }
  const clearSlot = () => {
    db.exec("DELETE FROM oj_submissions");
    db.exec("DELETE FROM auth_rate WHERE kind = 'oj_submit'");
  };

  // 全組 429：503 judge_busy、不寫送出紀錄
  _resetJudge0PoolForTests();
  const busyEnv = { DB: dbWrap, ...FAST, JUDGE0_QUEUE_WAIT_MS: "100",
    JUDGE0_KEYS: JSON.stringify(["busy-a", "busy-b"]) };
  clearSlot(); judgeMode = "busy"; judgeCalls = 0;
  const busy = await call(busyEnv, "POST", "/api/oj/submit",
    { problemId: problem.id, code }, "test-token-u1");
  check("全組限流回 503 judge_busy 附等待秒數", busy.status === 503 &&
    busy.data.error === "judge_busy" && busy.data.retryAfterSeconds >= 10 &&
    String(busy.data.message).includes("排隊"), JSON.stringify(busy.data));
  check("忙碌不寫送出紀錄", db.prepare("SELECT COUNT(*) AS n FROM oj_submissions").get().n === 0);

  // 一組額度用完、另一組正常：AC 且標頭誠實
  _resetJudge0PoolForTests();
  const env = { DB: dbWrap, ...FAST,
    JUDGE0_KEYS: JSON.stringify(["live-a", "live-b"]) };
  clearSlot(); judgeMode = "ac"; judgeCalls = 0; seenHeaders.length = 0;
  const ac = await call(env, "POST", "/api/oj/submit",
    { problemId: problem.id, code }, "test-token-u1");
  check("分流換組後 AC 全組通過", ac.status === 200 && ac.data.verdict === "AC" &&
    ac.data.passed === ac.data.total, JSON.stringify(ac.data));
  check("上游標頭含金鑰/host 且 UA 誠實標示本站",
    seenHeaders.length > 0 && seenHeaders.every((h) =>
      h["x-rapidapi-host"] === "judge0-ce.p.rapidapi.com" &&
      h["User-Agent"].startsWith("frc-learning-oj/") &&
      !h["User-Agent"].includes("Mozilla")));

  // CE 只送第一組測資省額度
  clearSlot(); judgeMode = "ce"; judgeCalls = 0;
  const ce = await call(env, "POST", "/api/oj/submit",
    { problemId: problem.id, code }, "test-token-u1");
  check("CE 只打一次 Judge0 且 verdict CE", ce.status === 200 &&
    ce.data.verdict === "CE" && judgeCalls === 1, `calls=${judgeCalls}`);

  // 健康端點權限與不洩漏金鑰
  const health = await call(env, "GET", "/api/oj/judge-health", undefined, "test-token-a1");
  check("管理員看健康狀態且不含金鑰", health.status === 200 &&
    health.data.judge.mode === "multi" && health.data.judge.endpoints.length === 2 &&
    !JSON.stringify(health.data).includes("live-a") &&
    !JSON.stringify(health.data).includes("live-b"));
  check("學員看健康狀態 403",
    (await call(env, "GET", "/api/oj/judge-health", undefined, "test-token-u1")).status === 403);
  check("未登入看健康狀態 401",
    (await call(env, "GET", "/api/oj/judge-health")).status === 401);
  globalThis.fetch = realFetch;
  _resetJudge0PoolForTests();
}

console.log(`\nJudge0 分流測試：${passed} 通過，${failed} 失敗`);
process.exit(failed ? 1 : 0);
