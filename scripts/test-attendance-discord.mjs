// 簽到／簽退 Discord 通知測試：mock Discord REST fetch 與 D1（node:sqlite），
// 直接呼叫 worker 的 fetch handler，驗證：
// 簽到發一則含姓名與台北時間、簽退發一則含在場時長、
// 未設定 ATTENDANCE_CHANNEL_ID／DISCORD_TOKEN 時靜默略過且 API 成功（discord:false）、
// Discord 403／500／網路錯誤時 API 仍成功（discord:false）、失敗請求不發通知。
// 用法：node scripts/test-attendance-discord.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

const migration = readFileSync(join(root, "migrations/0001_init.sql"), "utf8")
  + "\n" + readFileSync(join(root, "migrations/0002_team.sql"), "utf8");
const db = new DatabaseSync(":memory:");
db.exec(migration);
applyAuthMigration(db, root);

const ATTENDANCE_CHANNEL_ID = "987654321098765432";
const ANNOUNCEMENT_CHANNEL_ID = "123456789012345678";
const env = {
  DISCORD_TOKEN: "fake-token",
  ATTENDANCE_CHANNEL_ID,
  ANNOUNCEMENT_CHANNEL_ID, // 同時設定，驗證簽到通知不會誤發到公告頻道
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...params) => ({
        run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
        all() { return { results: stmt.all(...params) }; },
        first() { const row = stmt.get(...params); return row === undefined ? null : row; }
      });
      return {
        bind: (...params) => bound(...params),
        run: () => bound().run(),
        all: () => bound().all(),
        first: () => bound().first()
      };
    }
  }
};

const nowIso = new Date().toISOString();
db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
  .run("student1", "王小明", "student@test.local", "student", nowIso);
db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
  .run("admin1", "測試管理者", "admin@test.local", "admin", nowIso);
seedSession(db, "student1");
seedSession(db, "admin1");

// mock fetch：記錄所有 Discord POST，狀態碼／是否 throw 由變數控制。
let discordStatus = 201;
let discordShouldThrow = false;
let discordCalls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith("https://discord.com/api/v10/channels/")) {
    discordCalls.push({ url: u, init });
    if (discordShouldThrow) throw new Error("mock network error");
    return new Response(JSON.stringify({ id: "999" }), {
      status: discordStatus,
      headers: { "Content-Type": "application/json" }
    });
  }
  throw new Error(`未預期的 fetch：${u}`);
};
const resetDiscord = (status = 201, shouldThrow = false) => {
  discordCalls = [];
  discordStatus = status;
  discordShouldThrow = shouldThrow;
};
const lastContent = () => JSON.parse(discordCalls[discordCalls.length - 1].init.body).content;

// 訊息中的「YYYY-MM-DD HH:mm」視為 Asia/Taipei（UTC+8），與現在相差應在 2 分鐘內。
const taipeiTimeIsRecent = (text) => {
  const m = text.match(/(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  if (!m) return false;
  const epoch = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - 8 * 3600 * 1000;
  return Math.abs(Date.now() - epoch) < 2 * 60 * 1000;
};

const callApi = async (path, { callerId = "student1", body = {}, callEnv = env } = {}) => {
  const res = await worker.fetch(new Request(`https://test.local${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer test-token-${callerId}` },
    body: JSON.stringify(body)
  }), callEnv);
  return { res, data: await res.json() };
};
const checkIn = (opts) => callApi("/api/attendance", { body: { profileId: "student1" }, ...opts });
const checkOut = (id, opts) => callApi(`/api/attendance/${id}/checkout`, opts);
const openLog = () => db.prepare(
  "SELECT * FROM attendance_logs WHERE profile_id = 'student1' AND check_out_at IS NULL ORDER BY check_in_at DESC LIMIT 1"
).get();

console.log("\n== 簽到：發一則含姓名與台北時間到簽到頻道 ==");
let firstLogId;
{
  resetDiscord();
  const { res, data } = await checkIn();
  firstLogId = data.id;
  const call = discordCalls[0];
  check("簽到成功且 discord:true", res.status === 201 && data.ok === true && data.discord === true);
  check("只發一則、到簽到頻道（非公告頻道）、Bot Authorization",
    discordCalls.length === 1
    && call.url === `https://discord.com/api/v10/channels/${ATTENDANCE_CHANNEL_ID}/messages`
    && call.init.method === "POST"
    && call.init.headers.Authorization === "Bot fake-token"
    && call.init.headers["Content-Type"] === "application/json");
  check("content 格式 ✅ 姓名 已簽到（YYYY-MM-DD HH:mm）且為台北時間",
    /^✅ 王小明 已簽到（\d{4}-\d{2}-\d{2} \d{2}:\d{2}）$/.test(lastContent())
    && taipeiTimeIsRecent(lastContent()),
    lastContent());
  check("allowed_mentions 關閉解析",
    JSON.stringify(JSON.parse(call.init.body).allowed_mentions) === JSON.stringify({ parse: [] }));
}

console.log("\n== 簽到失敗（已有未簽退紀錄）：不發通知 ==");
{
  resetDiscord();
  const { res, data } = await checkIn();
  check("重複簽到回 400 且不發 Discord", res.status === 400 && data.ok === false && discordCalls.length === 0);
}

console.log("\n== 簽退：發一則含在場時長 ==");
{
  // 把簽到時間往前移 2 小時 35 分（少 20 秒抵銷執行耗時，duration 仍四捨五入為 155）。
  const checkInAt = new Date(Date.now() - (155 * 60 - 20) * 1000).toISOString();
  db.prepare("UPDATE attendance_logs SET check_in_at = ? WHERE id = ?").run(checkInAt, firstLogId);
  resetDiscord();
  const { res, data } = await checkOut(firstLogId);
  check("簽退成功且 discord:true、duration_minutes=155",
    res.status === 200 && data.ok === true && data.discord === true && data.duration_minutes === 155);
  check("只發一則到簽到頻道", discordCalls.length === 1
    && discordCalls[0].url === `https://discord.com/api/v10/channels/${ATTENDANCE_CHANNEL_ID}/messages`);
  check("content 格式 👋 姓名 已簽退（時間，在場 2 小時 35 分）且為台北時間",
    /^👋 王小明 已簽退（\d{4}-\d{2}-\d{2} \d{2}:\d{2}，在場 2 小時 35 分）$/.test(lastContent())
    && taipeiTimeIsRecent(lastContent()),
    lastContent());
}

console.log("\n== 簽退失敗（已簽退）：不發通知 ==");
{
  resetDiscord();
  const { res } = await checkOut(firstLogId);
  check("重複簽退回 400 且不發 Discord", res.status === 400 && discordCalls.length === 0);
}

console.log("\n== 管理者代簽：顯示被簽到者姓名 ==");
{
  resetDiscord();
  const { res, data } = await checkIn({ callerId: "admin1" });
  check("代簽成功、訊息為王小明而非管理者",
    res.status === 201 && data.discord === true && lastContent().startsWith("✅ 王小明 已簽到"), lastContent());
  resetDiscord();
  const out = await checkOut(data.id, { callerId: "admin1" });
  check("代簽退成功、訊息為王小明且含在場 0 小時 1 分（最少 1 分鐘）",
    out.res.status === 200 && out.data.discord === true
    && /^👋 王小明 已簽退（\d{4}-\d{2}-\d{2} \d{2}:\d{2}，在場 0 小時 1 分）$/.test(lastContent()),
    lastContent());
}

console.log("\n== 未設定 ATTENDANCE_CHANNEL_ID：靜默略過、API 成功、discord:false ==");
{
  const unsetEnv = { ...env };
  delete unsetEnv.ATTENDANCE_CHANNEL_ID;
  resetDiscord();
  const { res, data } = await checkIn({ callEnv: unsetEnv });
  check("簽到照常成功且 discord:false、不呼叫 Discord",
    res.status === 201 && data.ok === true && data.discord === false && discordCalls.length === 0);
  const out = await checkOut(data.id, { callEnv: unsetEnv });
  check("簽退照常成功且 discord:false、不呼叫 Discord",
    out.res.status === 200 && out.data.ok === true && out.data.discord === false && discordCalls.length === 0);
}

console.log("\n== 未設定 DISCORD_TOKEN：靜默略過、API 成功、discord:false ==");
{
  const unsetEnv = { ...env };
  delete unsetEnv.DISCORD_TOKEN;
  resetDiscord();
  const { res, data } = await checkIn({ callEnv: unsetEnv });
  check("簽到照常成功且 discord:false、不呼叫 Discord",
    res.status === 201 && data.discord === false && discordCalls.length === 0);
  const out = await checkOut(data.id, { callEnv: unsetEnv });
  check("簽退照常成功且 discord:false、不呼叫 Discord",
    out.res.status === 200 && out.data.discord === false && discordCalls.length === 0);
}

console.log("\n== Discord 403／500／網路錯誤：API 仍成功、discord:false ==");
for (const [label, status, shouldThrow] of [["403", 403, false], ["500", 500, false], ["網路錯誤", 201, true]]) {
  resetDiscord(status, shouldThrow);
  const { res, data } = await checkIn();
  check(`簽到時 Discord ${label}：簽到仍成功、discord:false、紀錄已寫入`,
    res.status === 201 && data.ok === true && data.discord === false
    && discordCalls.length === 1 && !!openLog());
  resetDiscord(status, shouldThrow);
  const out = await checkOut(data.id);
  const row = db.prepare("SELECT * FROM attendance_logs WHERE id = ?").get(data.id);
  check(`簽退時 Discord ${label}：簽退仍成功、discord:false、check_out_at 已寫入`,
    out.res.status === 200 && out.data.ok === true && out.data.discord === false
    && discordCalls.length === 1 && !!row.check_out_at);
}

globalThis.fetch = realFetch;
console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
