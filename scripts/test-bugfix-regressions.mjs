// 2026-12-14 全站 bug 走查回歸測試：
// - 主線假 lessonId 灌分 / 簽核課 passed 直寫繞過 / 非簽核課提交簽核
// - 簽到/簽退重複與併發（原子寫入、Discord 不重發）
// - 停用最後一位管理者防鎖死
// - 作業/繳交 createdAt 不可由客戶端偽造
// - 前端日期格式台北時間（format.ts）
// 用法：node scripts/test-bugfix-regressions.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession, authHeaders } from "./auth-test-helper.mjs";
import { formatDate, formatDuration } from "../src/lib/format.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`); }
}

const db = new DatabaseSync(":memory:");
for (const f of ["0001_init.sql", "0002_team.sql", "0003_oj.sql", "0004_robot_code.sql",
                 "0007_indexes.sql", "0008_features.sql", "0009_tracks.sql"]) {
  db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}
applyAuthMigration(db, root);

const discordPosts = [];
globalThis.fetch = async (url, init = {}) => {
  if (String(url).includes("discord.com/api")) {
    discordPosts.push(JSON.parse(init.body).content);
    return new Response(JSON.stringify({ id: "1" }), { status: 200 });
  }
  throw new Error("unexpected fetch " + url);
};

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
  DISCORD_TOKEN: "test-token",
  ATTENDANCE_CHANNEL_ID: "222",
  ANNOUNCEMENT_CHANNEL_ID: "111",
};

const now = new Date().toISOString();
function seedProfile(id, role) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, id, `${id}@test.local`, role, now);
  seedSession(db, id);
}
seedProfile("admin1", "admin");
seedProfile("u1", "student");
seedProfile("o1", "student");
db.prepare("INSERT INTO team_members (profile_id, team_role, updated_at) VALUES ('o1', 'officer', ?)").run(now);

async function call(method, path, body, profileId) {
  const init = { method, headers: { "Content-Type": "application/json",
    ...(profileId ? authHeaders(profileId) : {}) } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { /* noop */ }
  return { status: res.status, data };
}

console.log("\n== 主線 lessonId 白名單與簽核防繞過 ==");
{
  const fake = await call("PUT", "/api/tracks/progress",
    { track: "fusion", lessonId: "fusion-fake-99", passed: true }, "u1");
  check("假 lessonId 寫入進度 400", fake.status === 400, `status=${fake.status}`);
  const fake11 = await call("PUT", "/api/tracks/progress",
    { track: "machining", lessonId: "machining-11", passed: true }, "u1");
  check("machining-11（不存在的第 11 課）400", fake11.status === 400);
  const bypass = await call("PUT", "/api/tracks/progress",
    { track: "fusion", lessonId: "fusion-8", passed: true }, "u1");
  check("簽核課 passed 直寫繞過 403", bypass.status === 403, `status=${bypass.status}`);
  const attempt = await call("PUT", "/api/tracks/progress",
    { track: "fusion", lessonId: "fusion-8", passed: false, metrics: { simPassed: "x" } }, "u1");
  check("簽核課 attempted 記錄仍可寫", attempt.status === 200);
  const wrongSignoff = await call("POST", "/api/tracks/signoff",
    { track: "fusion", lessonId: "fusion-1", content: "x" }, "u1");
  check("非簽核課提交簽核 400", wrongSignoff.status === 400);
  const geoFallback = await call("POST", "/api/tracks/signoff",
    { track: "fusion", lessonId: "fusion-4", content: "幾何判定爭議，附 STL" }, "u1");
  check("geometry 課簽核備援可提交", geoFallback.status === 201, `status=${geoFallback.status}`);
  // 歷史假列不計入排行榜
  db.prepare(`INSERT INTO track_progress (profile_id, track, lesson_id, status, attempts, metrics, updated_at)
              VALUES ('u1', 'fusion', 'fusion-fake-1', 'passed', 1, NULL, ?)`).run(now);
  const lb = await call("GET", "/api/leaderboard", undefined, "u1");
  check("排行榜忽略假 lesson 列", lb.data.me.fusionPassed === 0,
    `fusionPassed=${lb.data.me.fusionPassed}`);
}

console.log("\n== 簽到/簽退重複與併發 ==");
{
  const [a, b] = await Promise.all([
    call("POST", "/api/attendance", { profileId: "u1" }, "u1"),
    call("POST", "/api/attendance", { profileId: "u1" }, "u1"),
  ]);
  const statuses = [a.status, b.status].sort();
  check("併發簽到只有一筆成功", statuses[0] === 201 && statuses[1] === 400,
    statuses.join(","));
  const open = db.prepare(
    "SELECT COUNT(*) AS n FROM attendance_logs WHERE profile_id='u1' AND check_out_at IS NULL").get();
  check("未簽退紀錄只有一筆", open.n === 1, `n=${open.n}`);
  check("Discord 簽到通知只發一次",
    discordPosts.filter((c) => c.includes("已簽到")).length === 1);
  const logId = (a.status === 201 ? a : b).data.id;
  const [c1, c2] = await Promise.all([
    call("POST", `/api/attendance/${logId}/checkout`, {}, "u1"),
    call("POST", `/api/attendance/${logId}/checkout`, {}, "u1"),
  ]);
  const cs = [c1.status, c2.status].sort();
  check("併發簽退只有一筆成功", cs[0] === 200 && cs[1] === 400, cs.join(","));
  check("Discord 簽退通知只發一次",
    discordPosts.filter((c) => c.includes("已簽退")).length === 1);
}

console.log("\n== 停用最後管理者防鎖死 ==");
{
  const r = await call("POST", "/api/profiles/admin1/disable", { disabled: true }, "admin1");
  check("停用最後一位管理者 400", r.status === 400, `status=${r.status}`);
  seedProfile("admin2", "admin");
  const ok = await call("POST", "/api/profiles/admin2/disable", { disabled: true }, "admin1");
  check("有另一位管理者時可停用", ok.status === 200);
  const again = await call("POST", "/api/profiles/admin1/disable", { disabled: true }, "admin1");
  check("另一位已被停用時仍不可停用最後啟用者", again.status === 400);
}

console.log("\n== createdAt 不可偽造 ==");
{
  const past = "2000-01-01T00:00:00.000Z";
  await call("POST", "/api/assignments",
    { id: "hw-regr", title: "回歸作業", lessonId: "java-1", createdAt: past }, "o1");
  const row = db.prepare("SELECT created_at FROM assignments WHERE id='hw-regr'").get();
  check("作業 created_at 為伺服器時間", row.created_at !== past && row.created_at > "2026-01-01",
    row.created_at);
  await call("POST", "/api/submissions",
    { id: "sub-regr", assignmentId: "hw-regr", profileId: "u1", content: "x", createdAt: past }, "u1");
  const sub = db.prepare("SELECT created_at FROM submissions WHERE id='sub-regr'").get();
  check("繳交 created_at 為伺服器時間", sub.created_at !== past && sub.created_at > "2026-01-01",
    sub.created_at);
}

console.log("\n== 前端日期格式（台北時間）==");
{
  check("純日期不位移", formatDate("2026-12-20") === "2026/12/20", formatDate("2026-12-20"));
  check("UTC 午夜 = 台北早上 8 點",
    formatDate("2026-12-20T00:00:00.000Z", true).includes("08:00"),
    formatDate("2026-12-20T00:00:00.000Z", true));
  check("跨日：UTC 16:00 = 台北隔日",
    formatDate("2026-12-20T16:30:00.000Z", true).includes("12/21"),
    formatDate("2026-12-20T16:30:00.000Z", true));
  check("無效日期回 —", formatDate("not-a-date") === "—");
  check("負時長回 —", formatDuration(-30) === "—");
  check("90 分鐘格式", formatDuration(90) === "1 小時 30 分");
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
