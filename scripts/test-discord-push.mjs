// Discord 公告推播（免主機版）測試：mock Discord REST 與推播服務 fetch，
// 直接呼叫 worker 的 scheduled handler，驗證：
// 未設定 env no-op、首次只記錄不推播、新訊息推播並更新 last seen、
// bot 訊息不推播、舊訊息不重推、附件訊息 body、Discord 錯誤不 throw。
// 用法：node scripts/test-discord-push.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

const b64uEncode = (bytes) => Buffer.from(bytes).toString("base64url");

const migration = readFileSync(join(root, "migrations/0001_init.sql"), "utf8")
  + "\n" + readFileSync(join(root, "migrations/0002_team.sql"), "utf8");
const db = new DatabaseSync(":memory:");
db.exec(migration);

const vapid = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]
);
const vapidPublic = b64uEncode(new Uint8Array(await crypto.subtle.exportKey("raw", vapid.publicKey)));
const vapidPrivate = b64uEncode(new Uint8Array(await crypto.subtle.exportKey("pkcs8", vapid.privateKey)));

const env = {
  VAPID_PUBLIC_KEY: vapidPublic,
  VAPID_PRIVATE_KEY: vapidPrivate,
  VAPID_SUBJECT: "mailto:test@example.com",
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

// 一筆有效訂閱，讓 sendPushToAll 真的送出（fetch 被 mock 攔截計數）。
db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, 'admin', ?)")
  .run("admin1", "測試管理者", "admin@test.local", new Date().toISOString());
const uaKeys = await crypto.subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]
);
const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", uaKeys.publicKey));
const authSecret = crypto.getRandomValues(new Uint8Array(16));
db.prepare("INSERT INTO push_subscriptions (profile_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)")
  .run("admin1", "https://push.example.net/push/abc123", b64uEncode(uaPublic), b64uEncode(authSecret), new Date().toISOString());

// mock fetch：Discord 訊息清單由 discordResponse 控制，推播 POST 計數。
let discordResponse = { status: 200, body: [] };
let discordCalls = [];
let pushCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith("https://discord.com/api/v10/channels/")) {
    discordCalls.push({ url: u, init });
    return new Response(JSON.stringify(discordResponse.body), {
      status: discordResponse.status,
      headers: { "Content-Type": "application/json" }
    });
  }
  pushCalls++;
  return new Response(null, { status: 201 });
};

const lastSeen = () => {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'discord_last_message_id'").get();
  return row ? row.value : null;
};
const msg = (id, content, bot = false) => ({
  id: String(id),
  content,
  author: { id: "111", username: bot ? "somebot" : "隊長", bot }
});

console.log("\n== 未設定 env：no-op ==");
{
  discordCalls = []; pushCalls = 0;
  await worker.scheduled({}, env); // 無 DISCORD_TOKEN / ANNOUNCEMENT_CHANNEL_ID
  check("未設定 token/channel 時不呼叫 Discord", discordCalls.length === 0);
  check("未設定時不推播、不寫 last seen", pushCalls === 0 && lastSeen() === null);
  await worker.scheduled({}, { ...env, DISCORD_TOKEN: "fake-token" }); // 缺 channel
  check("只設定 token 時仍 no-op", discordCalls.length === 0 && lastSeen() === null);
}

env.DISCORD_TOKEN = "fake-token";
env.ANNOUNCEMENT_CHANNEL_ID = "123456789012345678";

console.log("\n== 首次執行：只記錄不推播 ==");
{
  // Discord 回傳由新到舊。
  discordResponse = { status: 200, body: [msg(1003, "第三則"), msg(1002, "第二則"), msg(1001, "第一則")] };
  pushCalls = 0;
  await worker.scheduled({}, env);
  check("首次執行不推播舊公告", pushCalls === 0);
  check("首次執行記錄最新 id", lastSeen() === "1003", `lastSeen=${lastSeen()}`);
  check("Discord 請求帶 Bot Authorization 與 limit=10",
    discordCalls.length > 0
    && discordCalls[discordCalls.length - 1].init.headers.Authorization === "Bot fake-token"
    && discordCalls[discordCalls.length - 1].url.includes("/channels/123456789012345678/messages?limit=10"));
}

console.log("\n== 新訊息推播並更新 last seen ==");
{
  discordResponse = { status: 200, body: [msg(1005, "明天集會改線上"), msg(1004, "記得帶筆電"), msg(1003, "第三則")] };
  pushCalls = 0;
  await worker.scheduled({}, env);
  check("兩則新公告各推播一次（1 訂閱者）", pushCalls === 2, `pushCalls=${pushCalls}`);
  check("last seen 更新為最新 id", lastSeen() === "1005", `lastSeen=${lastSeen()}`);

  pushCalls = 0;
  await worker.scheduled({}, env); // 同一批訊息再跑一次
  check("舊訊息不重推", pushCalls === 0);
  check("last seen 不變", lastSeen() === "1005");
}

console.log("\n== bot 訊息不推播，但更新 last seen ==");
{
  discordResponse = { status: 200, body: [msg(1007, "bot 自動訊息", true), msg(1006, "真人公告"), msg(1005, "明天集會改線上")] };
  pushCalls = 0;
  await worker.scheduled({}, env);
  check("只有真人公告推播", pushCalls === 1, `pushCalls=${pushCalls}`);
  check("last seen 更新到 bot 訊息 id", lastSeen() === "1007", `lastSeen=${lastSeen()}`);
}

console.log("\n== 附件訊息（content 空）仍推播 ==");
{
  const attachmentMsg = { ...msg(1008, ""), attachments: [{ id: "1", filename: "poster.png" }] };
  discordResponse = { status: 200, body: [attachmentMsg, msg(1007, "bot 自動訊息", true)] };
  pushCalls = 0;
  await worker.scheduled({}, env);
  check("附件公告有推播", pushCalls === 1, `pushCalls=${pushCalls}`);
  check("last seen 更新", lastSeen() === "1008");
}

console.log("\n== Discord 錯誤不 throw、不推播、不動 last seen ==");
for (const status of [401, 403, 404, 429, 500]) {
  discordResponse = { status, body: { message: "error" } };
  pushCalls = 0;
  let threw = false;
  try { await worker.scheduled({}, env); } catch { threw = true; }
  check(`HTTP ${status} 不 throw 且不推播`, !threw && pushCalls === 0 && lastSeen() === "1008");
}

console.log("\n== 空頻道 ==");
{
  discordResponse = { status: 200, body: [] };
  pushCalls = 0;
  let threw = false;
  try { await worker.scheduled({}, env); } catch { threw = true; }
  check("空訊息清單不 throw、不推播", !threw && pushCalls === 0 && lastSeen() === "1008");
}

console.log("\n== app-settings API 不外露 discord 內部狀態 ==");
{
  const res = await worker.fetch(new Request("https://test.local/api/app-settings"), env);
  const data = await res.json();
  check("GET /api/app-settings 不含 discord_last_message_id",
    res.status === 200 && !("discord_last_message_id" in data.settings));
}

globalThis.fetch = realFetch;
console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
