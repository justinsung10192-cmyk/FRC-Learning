// FRC 站本機壓力測試（不連正式環境、不寫正式資料）。
// 用法：
//   node scripts/stress-local.mjs                # 全部：規模 30/100/300、原始延遲
//   QUERY_DELAY_MS=3 node scripts/stress-local.mjs --scales=100
//   node scripts/stress-local.mjs --only=oj,sim  # 只跑判題/模擬佇列
//
// 方法：node:sqlite 模擬 D1（同 test-worker-local 模式），直接呼叫
// worker/src/index.js 的 fetch。QUERY_DELAY_MS 為每條 D1 語句的人工往返
// 延遲，用來把「查詢條數」換算成正式 D1 的網路往返成本（本機 sqlite
// 是同程序同步呼叫，原始延遲會嚴重低估 N+1 的正式環境成本）。
// Judge0 / 模擬伺服器以 fetch stub 模擬（延遲可調），不打外部服務；
// sim 佇列另以假 java 執行檔實跑 server/src/server.mjs。
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import worker from "../worker/src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? "1"];
}));
const QUERY_DELAY_MS = Number(process.env.QUERY_DELAY_MS || 0);
const SCALES = (args.scales || "30,100,300").split(",").map(Number);
const ONLY = args.only ? args.only.split(",") : null;
const want = (name) => !ONLY || ONLY.includes(name);

const pct = (sorted, p) => sorted.length
  ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : 0;
function stats(lat) {
  const s = [...lat].sort((a, b) => a - b);
  return {
    n: s.length,
    p50: +pct(s, 50).toFixed(2), p95: +pct(s, 95).toFixed(2),
    p99: +pct(s, 99).toFixed(2), max: +(s[s.length - 1] || 0).toFixed(2),
    mean: +(s.reduce((a, b) => a + b, 0) / (s.length || 1)).toFixed(2),
  };
}

// ---------- mock D1（計數：語句數、回傳列數、寫入列數） ----------
function makeEnv(db, extra = {}) {
  const counters = { queries: 0, rowsReturned: 0, rowsWritten: 0, bySql: new Map() };
  const delay = () => QUERY_DELAY_MS > 0
    ? new Promise((r) => setTimeout(r, QUERY_DELAY_MS)) : null;
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      const norm = sql.replace(/\s+/g, " ").trim().slice(0, 90);
      const bound = (...params) => ({
        async run() {
          counters.queries++; counters.bySql.set(norm, (counters.bySql.get(norm) || 0) + 1);
          const d = delay(); if (d) await d;
          const info = stmt.run(...params);
          counters.rowsWritten += Number(info.changes || 0);
          return { success: true, meta: { changes: Number(info.changes || 0) } };
        },
        async all() {
          counters.queries++; counters.bySql.set(norm, (counters.bySql.get(norm) || 0) + 1);
          const d = delay(); if (d) await d;
          const results = stmt.all(...params);
          counters.rowsReturned += results.length;
          return { results };
        },
        async first() {
          counters.queries++; counters.bySql.set(norm, (counters.bySql.get(norm) || 0) + 1);
          const d = delay(); if (d) await d;
          const row = stmt.get(...params);
          if (row !== undefined) counters.rowsReturned += 1;
          return row === undefined ? null : row;
        },
      });
      return {
        bind: (...p) => bound(...p),
        run: () => bound().run(), all: () => bound().all(), first: () => bound().first(),
      };
    },
  };
  return { env: { DB, ...extra }, counters };
}

// ---------- 種資料 ----------
const ROBOT_LESSONS = ["java-1","java-2","java-3","java-4","git-1","wpilib-2","wpilib-3",
  "sensors-1","sensors-3","sensors-2","ir-3","command-1","command-2","ir-1","command-3",
  "sensors-4","ir-2","wpilib-1","git-2","ir-4"];
const b64 = (buf) => Buffer.from(buf).toString("base64");

async function passwordHash(password) {
  const salt = randomBytes(16);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password),
    "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256);
  return { hash: `pbkdf2$100000$${b64(new Uint8Array(bits))}`, salt: b64(salt) };
}

// 每生資料量（學期累積量級）：robot 20 課、track 24 課、OJ 200 次、
// 出席 80 次、隊務/課程繳交各 10。
function seed(db, students, pw) {
  const migDir = join(root, "migrations");
  for (const f of readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
    // 0010 起為效能索引等 additive migration，一併套用以測修復後狀態；
    // 測「修復前」時以 SKIP_MIGRATIONS=0010 排除。
    if (process.env.SKIP_MIGRATIONS &&
        process.env.SKIP_MIGRATIONS.split(",").some((s) => f.startsWith(s))) continue;
    db.exec(readFileSync(join(migDir, f), "utf8"));
  }
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const code2k = "x".repeat(2048), code1k = "y".repeat(1024);
  db.exec("BEGIN");
  const insProfile = db.prepare(
    `INSERT INTO profiles (id,name,email,role,created_at,email_verified,password_hash,password_salt,approval_status,approved_at)
     VALUES (?,?,?,?,?,1,?,?,'approved',?)`);
  const insSession = db.prepare(
    "INSERT INTO sessions (token_hash,profile_id,expires_at,created_at) VALUES (?,?,?,?)");
  const insRobot = db.prepare(
    "INSERT INTO robot_code (profile_id,lesson_id,code,passed_code,passed,attempts,metrics,updated_at) VALUES (?,?,?,?,?,?,?,?)");
  const insTrack = db.prepare(
    "INSERT INTO track_progress (profile_id,track,lesson_id,status,attempts,metrics,updated_at) VALUES (?,?,?,?,?,?,?)");
  const insOj = db.prepare(
    "INSERT INTO oj_submissions (id,profile_id,profile_name,problem_id,verdict,passed,total,code,created_at) VALUES (?,?,?,?,?,?,?,?,?)");
  const insAtt = db.prepare(
    "INSERT INTO attendance_logs (id,profile_id,check_in_at,check_out_at,duration_minutes,note,is_flagged,created_at) VALUES (?,?,?,?,?, '',0,?)");
  const insTeamSub = db.prepare(
    "INSERT INTO team_submissions (id,assignment_id,profile_id,text_content,submitted_at) VALUES (?,?,?,?,?)");
  const insSub = db.prepare(
    "INSERT INTO submissions (id,assignment_id,profile_id,content,created_at) VALUES (?,?,?,?,?)");
  const insIdea = db.prepare(
    "INSERT INTO ideas (id,title,author_id,created_at) VALUES (?,?,?,?)");
  db.prepare("INSERT INTO team_assignments (id,title,created_at) VALUES ('ta1','隊務作業',?)").run(iso(now));
  db.prepare("INSERT INTO assignments (id,title,lesson_id,created_at) VALUES ('a1','課程作業','java-1',?)").run(iso(now));
  for (let c = 0; c < 30; c++) {
    db.prepare("INSERT INTO courses (id,title,description,created_at) VALUES (?,?,?,?)")
      .run(`c${c}`, `課程${c}`, "d".repeat(200), iso(now - c * 86400000));
  }
  for (let i = 0; i < students; i++) {
    const id = `u${i}`;
    insProfile.run(id, `學員${i}`, `s${i}@example.com`, i === 0 ? "admin" : "student",
      iso(now - (students - i) * 3600000), pw.hash, pw.salt, iso(now));
    insSession.run(createHash("sha256").update(`test-token-${id}`).digest("hex"),
      id, iso(now + 86400000), iso(now));
    ROBOT_LESSONS.forEach((lesson, li) => {
      const passed = li < 12 ? 1 : 0;
      insRobot.run(id, lesson, code2k, passed ? code2k : null, passed, 3, null,
        iso(now - li * 86400000));
    });
    for (const track of ["fusion", "machining"]) {
      for (let li = 1; li <= 12; li++) {
        insTrack.run(id, track, `${track}-${li}`, li <= 6 ? "passed" : "attempted",
          2, null, iso(now - li * 86400000));
      }
    }
    for (let k = 0; k < 200; k++) {
      insOj.run(`oj-${i}-${k}`, id, `學員${i}`, `oj-java-${String((k % 30) + 1).padStart(2, "0")}`,
        k % 3 === 0 ? "AC" : "WA", k % 3 === 0 ? 8 : 3, 8, code1k,
        iso(now - k * 3600000 - i * 1000));
    }
    for (let k = 0; k < 80; k++) {
      const t = now - k * 2 * 86400000 - i * 60000;
      insAtt.run(`att-${i}-${k}`, id, iso(t), iso(t + 7200000), 120, iso(t));
    }
    for (let k = 0; k < 10; k++) {
      insTeamSub.run(`ts-${i}-${k}`, "ta1", id, "z".repeat(500), iso(now - k * 86400000));
      insSub.run(`sb-${i}-${k}`, "a1", id, "z".repeat(500), iso(now - k * 86400000));
    }
    insIdea.run(`idea-${i}`, `想法${i}`, id, iso(now - i * 3600000));
  }
  db.exec("COMMIT");
}

function makeCaller(env) {
  return async function call(method, path, { user = 1, body, headers = {} } = {}) {
    const h = { "Content-Type": "application/json", ...headers };
    if (user !== null) h.Authorization = `Bearer test-token-u${user}`;
    const init = { method, headers: h };
    if (body !== undefined) init.body = JSON.stringify(body);
    const t0 = performance.now();
    const res = await worker.fetch(new Request("https://test.local" + path, init), env);
    const text = await res.text();
    return { status: res.status, ms: performance.now() - t0, bytes: text.length, text };
  };
}

// 固定總量、固定併發的負載產生器
async function load(label, total, concurrency, fn, counters) {
  const before = { ...counters };
  let next = 0, errors = 0;
  const lat = [], statuses = {};
  let bytes = 0;
  const t0 = performance.now();
  const cpu0 = process.cpuUsage();
  async function workerLoop() {
    while (true) {
      const i = next++; if (i >= total) return;
      try {
        const r = await fn(i);
        lat.push(r.ms); bytes += r.bytes || 0;
        statuses[r.status] = (statuses[r.status] || 0) + 1;
        if (r.status >= 500) errors++;
      } catch { errors++; lat.push(performance.now() - t0); }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, workerLoop));
  const wall = (performance.now() - t0) / 1000;
  const cpu = process.cpuUsage(cpu0);
  const cpuMsPerReq = +(((cpu.user + cpu.system) / 1000) / total).toFixed(2);
  const q = counters.queries - before.queries;
  const rows = counters.rowsReturned - before.rowsReturned;
  const wr = counters.rowsWritten - before.rowsWritten;
  const out = {
    label, total, concurrency, wallSec: +wall.toFixed(2),
    rps: +(total / wall).toFixed(1), cpuMsPerReq, errors, statuses,
    ...stats(lat),
    queriesPerReq: +(q / total).toFixed(1),
    rowsReturnedPerReq: Math.round(rows / total),
    rowsWrittenPerReq: +(wr / total).toFixed(2),
    avgBytes: Math.round(bytes / total),
  };
  console.log(JSON.stringify(out));
  return out;
}

const results = { queryDelayMs: QUERY_DELAY_MS, scales: {}, oj: {}, sim: {}, explain: [] };
const pw = await passwordHash("stress-pass-123");

// ---------- 規模 × 端點 ----------
if (want("api")) {
  for (const students of SCALES) {
    const db = new DatabaseSync(":memory:");
    seed(db, students, pw);
    const { env, counters } = makeEnv(db);
    const call = makeCaller(env);
    const counts = {};
    for (const t of ["profiles","robot_code","track_progress","oj_submissions",
                     "attendance_logs","team_submissions","submissions"]) {
      counts[t] = db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
    }
    console.log(`\n== scale students=${students} rows=${JSON.stringify(counts)} delay=${QUERY_DELAY_MS}ms/query ==`);
    const S = { counts, endpoints: [] };
    const rot = (i) => 1 + (i % Math.max(1, students - 1));
    const eps = [
      ["GET /api/auth/me", 200, 30, (i) => call("GET", "/api/auth/me", { user: rot(i) })],
      ["GET /api/courses", 200, 30, (i) => call("GET", "/api/courses", { user: rot(i) })],
      ["GET /api/robot-code", 200, 30, (i) => call("GET", "/api/robot-code", { user: rot(i) })],
      ["GET /api/tracks/progress", 200, 30, (i) => call("GET", "/api/tracks/progress", { user: rot(i) })],
      ["GET /api/oj/problems", 100, 30, (i) => call("GET", "/api/oj/problems", { user: rot(i) })],
      ["GET /api/leaderboard", 100, 30, (i) => call("GET", "/api/leaderboard", { user: rot(i) })],
      ["GET /api/team/members", 60, 10, () => call("GET", "/api/team/members", { user: 0 })],
      ["GET /api/admin/robot-overview", 60, 10, () => call("GET", "/api/admin/robot-overview", { user: 0 })],
      ["GET /api/admin/tracks-overview", 60, 10, () => call("GET", "/api/admin/tracks-overview", { user: 0 })],
      ["GET /api/admin/attendance-report(90d)", 40, 10, () => call("GET", "/api/admin/attendance-report", { user: 0 })],
      ["GET /api/submissions(admin全表)", 40, 10, () => call("GET", "/api/submissions", { user: 0 })],
      ["GET /api/team/submissions(全表)", 40, 10, () => call("GET", "/api/team/submissions", { user: 0 })],
      ["PUT /api/robot-code(寫)", 200, 30, (i) => call("PUT", "/api/robot-code",
        { user: rot(i), body: { lessonId: "java-1", code: "x".repeat(2000), passed: false } })],
      ["POST /api/auth/login(PBKDF2)", 60, 30, (i) => call("POST", "/api/auth/login",
        { user: null, body: { email: `s${rot(i)}@example.com`, password: "stress-pass-123" } })],
    ];
    for (const [label, total, conc, fn] of eps) {
      const seq = await load(`${label} [seq]`, Math.min(30, total), 1, fn, counters);
      const concR = await load(label, total, conc, fn, counters);
      S.endpoints.push({ ...concR, seqP50: seq.p50, seqCpuMsPerReq: seq.cpuMsPerReq });
    }
    // 混合課堂負載：30 人同時上課的典型組合
    const mix = [
      (i) => call("GET", "/api/auth/me", { user: rot(i) }),
      (i) => call("GET", "/api/robot-code", { user: rot(i) }),
      (i) => call("GET", "/api/tracks/progress", { user: rot(i) }),
      (i) => call("GET", "/api/leaderboard", { user: rot(i) }),
      (i) => call("GET", "/api/oj/problems", { user: rot(i) }),
      (i) => call("PUT", "/api/robot-code", { user: rot(i),
        body: { lessonId: "java-2", code: "x".repeat(2000), passed: true } }),
    ];
    S.mixed = await load("MIXED 課堂組合 c=30", 600, 30, (i) => mix[i % mix.length](i), counters);
    S.mixed100 = await load("MIXED 課堂組合 c=100", 600, 100, (i) => mix[i % mix.length](i), counters);

    // 前端大列表 proxy：排行榜 payload 解析 + 列 HTML 字串組裝（非瀏覽器實測）
    const lb = await call("GET", "/api/leaderboard", { user: 1 });
    const entries = JSON.parse(lb.text).entries;
    const t0 = performance.now();
    for (let r = 0; r < 20; r++) {
      JSON.parse(lb.text);
      entries.map((e) => `<tr><td>${e.rank}</td><td>${e.name}</td><td>${e.score}</td>` +
        `<td>${e.badges.map((b) => `<span>${b}</span>`).join("")}</td></tr>`).join("");
    }
    S.frontendProxy = {
      leaderboardRows: entries.length, payloadBytes: lb.bytes,
      parsePlusRowStringMsPerRender: +(((performance.now() - t0) / 20)).toFixed(2),
    };
    console.log(JSON.stringify({ label: "frontend-proxy", ...S.frontendProxy }));

    // EXPLAIN QUERY PLAN：熱點 SQL 是否全表掃描
    if (students === SCALES[SCALES.length - 1]) {
      const hot = {
        "leaderboard.attendance": "SELECT profile_id, COUNT(DISTINCT date(check_in_at,'+8 hours')) AS days, COUNT(*) AS c FROM attendance_logs GROUP BY profile_id",
        "leaderboard.oj": "SELECT profile_id, COUNT(DISTINCT problem_id) FROM oj_submissions WHERE verdict='AC' AND problem_id NOT LIKE 'lesson-%' AND problem_id NOT LIKE 'rb-%' GROUP BY profile_id",
        "leaderboard.robot": "SELECT profile_id, lesson_id FROM robot_code WHERE passed=1",
        "attendance-report.logs": "SELECT profile_id, check_in_at, duration_minutes FROM attendance_logs WHERE check_in_at >= '2026-09-01' AND check_in_at <= '2026-12-14' ORDER BY check_in_at ASC",
        "oj.problems.stats": "SELECT problem_id, COUNT(*) AS total, SUM(CASE WHEN verdict='AC' THEN 1 ELSE 0 END) AS ac FROM oj_submissions GROUP BY problem_id",
        "oj.admin-summary": "SELECT profile_id, COUNT(*) FROM oj_submissions GROUP BY profile_id, profile_name",
        "robot-overview.code": "SELECT profile_id, lesson_id, passed, updated_at FROM robot_code",
        "robot-overview.oj": "SELECT profile_id, COUNT(DISTINCT CASE WHEN verdict='AC' THEN problem_id END), MAX(created_at) FROM oj_submissions GROUP BY profile_id",
        "team.members.att-count": "SELECT COUNT(*) AS n FROM attendance_logs WHERE profile_id='u1'",
        "login.by-email": "SELECT * FROM profiles WHERE lower(email)='s1@example.com'",
        "session.resolve": "SELECT p.id FROM sessions s JOIN profiles p ON p.id=s.profile_id WHERE s.token_hash='x'",
        "submissions.all": "SELECT * FROM submissions ORDER BY created_at DESC",
        "team-submissions.all": "SELECT * FROM team_submissions ORDER BY submitted_at DESC",
      };
      for (const [name, sql] of Object.entries(hot)) {
        const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all()
          .map((r) => r.detail).join(" | ");
        results.explain.push({ name, plan });
        console.log(JSON.stringify({ explain: name, plan }));
      }
    }
    results.scales[students] = S;
    db.close();
  }
}

// ---------- OJ 判題佇列行為（Judge0 stub） ----------
if (want("oj")) {
  console.log("\n== OJ submit concurrency (Judge0 stub) ==");
  const db = new DatabaseSync(":memory:");
  seed(db, 30, pw);
  // 清掉種的 oj 紀錄，避免 10 秒間隔/每日上限干擾併發量測
  db.exec("DELETE FROM oj_submissions");
  const { env, counters } = makeEnv(db);
  const call = makeCaller(env);
  const realFetch = globalThis.fetch;
  let judge = { delayMs: 800, mode: "ok", inflight: 0, maxInflight: 0, calls: 0 };
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("ce.judge0.com")) {
      judge.calls++; judge.inflight++;
      judge.maxInflight = Math.max(judge.maxInflight, judge.inflight);
      try {
        await new Promise((resolve, reject) => {
          const t = setTimeout(resolve, judge.mode === "hang" ? 60000 : judge.delayMs);
          init?.signal?.addEventListener("abort", () => {
            clearTimeout(t); reject(new Error("aborted"));
          });
        });
        if (judge.mode === "500") return new Response("err", { status: 500 });
        const body = JSON.parse(init.body);
        void body;
        return Response.json({ status: { id: 3 }, stdout: b64(""), stderr: null,
          compile_output: null, time: "0.1" });
      } finally { judge.inflight--; }
    }
    return realFetch(url, init);
  };
  const submit = (user) => call("POST", "/api/oj/submit",
    { user, body: { problemId: "oj-java-01", code: "public class Main{}" } });

  // 1) 20 位不同學員同時送出（每題 8 測資 → 160 個 Judge0 同步請求）
  judge = { delayMs: 800, mode: "ok", inflight: 0, maxInflight: 0, calls: 0 };
  let r = await load("OJ 20人同時送出 stub800ms", 20, 20, (i) => submit(1 + i), counters);
  results.oj.burst20 = { ...r, judgeCalls: judge.calls, judgeMaxInflight: judge.maxInflight };
  console.log(JSON.stringify({ judgeCalls: judge.calls, judgeMaxInflight: judge.maxInflight }));

  // 2) 同一人 5 個併發送出：10 秒間隔檢查是否被繞過
  db.exec("DELETE FROM oj_submissions"); db.exec("DELETE FROM auth_rate");
  judge = { delayMs: 500, mode: "ok", inflight: 0, maxInflight: 0, calls: 0 };
  r = await load("OJ 同人5併發(間隔檢查)", 5, 5, () => submit(1), counters);
  results.oj.sameUserRace = { ...r, judgeCalls: judge.calls };
  console.log(JSON.stringify({ judgeCalls: judge.calls,
    note: "statuses 全 200 = 間隔限制被併發繞過" }));

  // 3) Judge0 500：錯誤率與是否寫入紀錄
  db.exec("DELETE FROM oj_submissions"); db.exec("DELETE FROM auth_rate");
  judge = { delayMs: 100, mode: "500", inflight: 0, maxInflight: 0, calls: 0 };
  r = await load("OJ Judge0回500 x10", 10, 10, (i) => submit(1 + i), counters);
  results.oj.judge500 = { ...r, judgeCalls: judge.calls,
    rowsWritten: db.prepare("SELECT COUNT(*) AS n FROM oj_submissions").get().n };
  console.log(JSON.stringify(results.oj.judge500));

  // 4) Judge0 掛住：Worker 30 秒 abort（實測一筆，約 30 秒）
  if (!args.skipHang) {
    db.exec("DELETE FROM oj_submissions"); db.exec("DELETE FROM auth_rate");
    judge = { delayMs: 0, mode: "hang", inflight: 0, maxInflight: 0, calls: 0 };
    const t0 = performance.now();
    const one = await submit(1);
    results.oj.hang = { status: one.status, ms: Math.round(performance.now() - t0),
      judgeCalls: judge.calls };
    console.log(JSON.stringify({ label: "OJ Judge0掛住單筆", ...results.oj.hang }));
  }
  globalThis.fetch = realFetch;
  db.close();
}

// ---------- sim/run：Worker 代理 + 真 server 佇列 ----------
if (want("sim")) {
  console.log("\n== sim/run proxy + server queue ==");
  const db = new DatabaseSync(":memory:");
  seed(db, 30, pw);
  const { env, counters } = makeEnv(db, {
    SIM_SERVER_URL: "http://sim.local", SIM_SERVER_SECRET: "stress-secret-123456",
  });
  const call = makeCaller(env);
  const realFetch = globalThis.fetch;
  let sim = { delayMs: 1000, mode: "ok", inflight: 0, maxInflight: 0, calls: 0 };
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("http://sim.local")) {
      sim.calls++; sim.inflight++;
      sim.maxInflight = Math.max(sim.maxInflight, sim.inflight);
      try {
        await new Promise((resolve, reject) => {
          const t = setTimeout(resolve, sim.delayMs);
          init?.signal?.addEventListener("abort", () => {
            clearTimeout(t); reject(new Error("aborted"));
          });
        });
        if (sim.mode === "429") return Response.json({ ok: false }, { status: 429 });
        return Response.json({ ok: true, passed: true, assertions: [] });
      } finally { sim.inflight--; }
    }
    return realFetch(url, init);
  };
  const run = (user) => call("POST", "/api/sim/run",
    { user, body: { lessonId: "wpilib-2", code: "public class Robot{}" } });
  // 未設定伺服器 → fallback（正式環境現況）
  {
    const { env: env2 } = makeEnv(db);
    const c2 = makeCaller(env2);
    const one = await c2("POST", "/api/sim/run",
      { user: 1, body: { lessonId: "wpilib-2", code: "x" } });
    results.sim.notConfigured = { status: one.status, body: one.text.slice(0, 120) };
    console.log(JSON.stringify({ label: "sim未設定", ...results.sim.notConfigured }));
  }
  // 20 人同時（每人 5 秒限一次，不同人不限）：Worker 端無全域併發上限
  sim = { delayMs: 1000, mode: "ok", inflight: 0, maxInflight: 0, calls: 0 };
  let r = await load("sim 20人同時 stub1s", 20, 20, (i) => run(1 + i), counters);
  results.sim.burst20 = { ...r, simCalls: sim.calls, simMaxInflight: sim.maxInflight };
  console.log(JSON.stringify({ simCalls: sim.calls, simMaxInflight: sim.maxInflight }));
  // 同人 5 併發：5 秒間隔 race
  sim = { delayMs: 500, mode: "ok", inflight: 0, maxInflight: 0, calls: 0 };
  const bodies = [];
  r = await load("sim 同人5併發(間隔檢查)", 5, 5, async () => {
    const one = await run(25); bodies.push(one.text.slice(0, 80)); return one;
  }, counters);
  results.sim.sameUserRace = { ...r, simCalls: sim.calls, bodies };
  console.log(JSON.stringify({ simCalls: sim.calls, bodies }));
  // 伺服器 429 → Worker 轉 fallback
  sim = { delayMs: 50, mode: "429", inflight: 0, maxInflight: 0, calls: 0 };
  const fb = await run(26);
  results.sim.server429 = { status: fb.status, body: fb.text.slice(0, 120) };
  console.log(JSON.stringify({ label: "sim伺服器429", ...results.sim.server429 }));
  globalThis.fetch = realFetch;
  db.close();

  // 真 server/src/server.mjs + 假 java：佇列行為（MAX_CONCURRENT=4、無排隊）
  const dir = mkdtempSync(join(tmpdir(), "frc-stress-"));
  const fakeJava = join(dir, "fake-java.sh");
  const writeFakeJava = (sleepSec) => writeFileSync(fakeJava,
    `#!/bin/sh\nsleep ${sleepSec}\necho '{"ok":true,"passed":true,"message":"ok","metrics":{},"assertions":[],"trajectory":[],"dashboard":{},"log":[]}'\n`,
    { mode: 0o755 });
  async function runServer(envVars, fn) {
    const port = 18080 + Math.floor(Math.random() * 500);
    const child = spawn("node", [join(root, "server/src/server.mjs")], {
      env: { ...process.env, PORT: String(port), HOST: "127.0.0.1",
        SIM_SERVER_SECRET: "stress-secret-123456", JAVA_BIN: fakeJava, ...envVars },
      stdio: ["ignore", "pipe", "pipe"],
    });
    try {
      for (let i = 0; i < 50; i++) {
        try {
          const h = await fetch(`http://127.0.0.1:${port}/health`);
          if (h.ok) break;
        } catch { await new Promise((r2) => setTimeout(r2, 100)); }
      }
      return await fn(port);
    } finally { child.kill("SIGKILL"); }
  }
  const post = async (port) => {
    const t0 = performance.now();
    const res = await fetch(`http://127.0.0.1:${port}/api/sim/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Sim-Secret": "stress-secret-123456" },
      body: JSON.stringify({ lessonId: "wpilib-2", code: "public class Robot{}" }),
    });
    await res.text();
    return { status: res.status, ms: performance.now() - t0 };
  };
  writeFakeJava(0.8);
  results.sim.serverBurst = await runServer({}, async (port) => {
    const all = await Promise.all(Array.from({ length: 20 }, () => post(port)));
    const by = {};
    for (const a of all) by[a.status] = (by[a.status] || 0) + 1;
    const out = { burst: 20, statuses: by, ...stats(all.map((a) => a.ms)) };
    console.log(JSON.stringify({ label: "sim-server真跑 burst20 sleep0.8s", ...out }));
    return out;
  });
  writeFakeJava(5);
  results.sim.serverTimeout = await runServer(
    { SIM_TIMEOUT_MS: "1000" }, async (port) => {
      const one = await post(port);
      const t0 = performance.now();
      const after = await post(port); // 逾時後名額應釋放（第二筆也逾時但非 429）
      const out = { first: one, secondStatus: after.status,
        secondMs: Math.round(performance.now() - t0) };
      console.log(JSON.stringify({ label: "sim-server逾時1s", ...out }));
      return out;
    });
}

if (args.out) writeFileSync(args.out, JSON.stringify(results, null, 2));
console.log("\nDONE");
