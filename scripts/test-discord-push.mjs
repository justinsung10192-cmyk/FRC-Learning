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
import { applyAuthMigration, seedSession } from "./auth-test-helper.mjs";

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
applyAuthMigration(db, root);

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
seedSession(db, "admin1");
const uaKeys = await crypto.subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]
);
const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", uaKeys.publicKey));
const authSecret = crypto.getRandomValues(new Uint8Array(16));
db.prepare("INSERT INTO push_subscriptions (profile_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)")
  .run("admin1", "https://push.example.net/push/abc123", b64uEncode(uaPublic), b64uEncode(authSecret), new Date().toISOString());

// mock fetch：Discord 訊息清單由 discordResponse 控制，推播 POST 計數。
let discordResponse = { status: 200, body: [] };
let discordPostResponse = { status: 201, body: { id: "999" } };
let discordPostShouldThrow = false;
let discordCalls = [];
let discordPostCalls = [];
let pushCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith("https://discord.com/api/v10/channels/")) {
    if (init && init.method === "POST") {
      discordPostCalls.push({ url: u, init });
      if (discordPostShouldThrow) throw new Error("mock network error");
      return new Response(JSON.stringify(discordPostResponse.body), {
        status: discordPostResponse.status,
        headers: { "Content-Type": "application/json" }
      });
    }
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
  const res = await worker.fetch(new Request("https://test.local/api/app-settings", { headers: { Authorization: "Bearer test-token-admin1" } }), env);
  const data = await res.json();
  check("GET /api/app-settings 不含 discord_last_message_id",
    res.status === 200 && !("discord_last_message_id" in data.settings));
}

console.log("\n== 網站管理者發通知：同步到 Discord ==");
env.BOT_SECRET = "fake-bot-secret";
const callPushSend = async (headers, payload, callEnv = env) => {
  const res = await worker.fetch(new Request("https://test.local/api/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(payload)
  }), callEnv);
  return { res, data: await res.json() };
};
const resetSendMocks = () => {
  discordPostCalls = [];
  discordPostResponse = { status: 201, body: { id: "999" } };
  discordPostShouldThrow = false;
  pushCalls = 0;
};

{
  resetSendMocks();
  const { res, data } = await callPushSend(
    { "Authorization": "Bearer test-token-admin1" },
    { title: "集會通知", body: "明天晚上七點集會", url: "/courses" }
  );
  const call = discordPostCalls[0];
  const sentBody = call ? JSON.parse(call.init.body) : {};
  check("admin 呼叫推播成功且 discord:true",
    res.status === 200 && data.ok === true && data.sent === 1 && data.discord === true);
  check("admin 呼叫同步 POST 到公告頻道",
    discordPostCalls.length === 1
    && call.url === "https://discord.com/api/v10/channels/123456789012345678/messages"
    && call.init.method === "POST"
    && call.init.headers.Authorization === "Bot fake-token"
    && call.init.headers["Content-Type"] === "application/json"
    && call.init.headers["User-Agent"] === "FRC7526-AnnouncementPush (https://frc-learning.pages.dev, 1.0)");
  check("Discord content 格式與相對連結正確",
    sentBody.content === "📢 集會通知\n明天晚上七點集會\nhttps://frc-learning.pages.dev/courses",
    sentBody.content);
  check("Discord 公告 allowed_mentions 關閉解析",
    JSON.stringify(sentBody.allowed_mentions) === JSON.stringify({ parse: [] }));
}

{
  resetSendMocks();
  const { data } = await callPushSend(
    { "Authorization": "Bearer test-token-admin1" },
    { title: "只有標題", body: "", url: "/" }
  );
  const sentBody = JSON.parse(discordPostCalls[0].init.body);
  check("body 空且 url=/ 時只送標題行",
    data.discord === true && sentBody.content === "📢 只有標題", sentBody.content);
}

{
  resetSendMocks();
  await callPushSend(
    { "Authorization": "Bearer test-token-admin1" },
    { title: "外部連結", body: "請看說明", url: "https://example.com/info" }
  );
  const sentBody = JSON.parse(discordPostCalls[0].init.body);
  check("絕對 url 直接使用",
    sentBody.content === "📢 外部連結\n請看說明\nhttps://example.com/info",
    sentBody.content);
}

{
  resetSendMocks();
  const { data } = await callPushSend(
    { "Authorization": "Bearer test-token-admin1" },
    { title: "長公告", body: "字".repeat(2000), url: "/courses" }
  );
  const sentBody = JSON.parse(discordPostCalls[0].init.body);
  check("Discord content 截斷至 2000 字",
    data.discord === true && sentBody.content.length === 2000,
    `length=${sentBody.content.length}`);
}

console.log("\n== bot 呼叫、未設定、Discord 失敗：不同步或不影響推播 ==");
{
  resetSendMocks();
  const { res, data } = await callPushSend(
    { "X-Bot-Secret": "fake-bot-secret" },
    { title: "Discord 公告", body: "來源就是 Discord", url: "/" }
  );
  check("bot-secret 呼叫不同步且 discord:false",
    res.status === 200 && data.sent === 1 && data.discord === false && discordPostCalls.length === 0);
}

{
  resetSendMocks();
  const unsetEnv = { ...env };
  delete unsetEnv.DISCORD_TOKEN;
  delete unsetEnv.ANNOUNCEMENT_CHANNEL_ID;
  const { res, data } = await callPushSend(
    { "Authorization": "Bearer test-token-admin1" },
    { title: "未設定 Discord", body: "只推播", url: "/" },
    unsetEnv
  );
  check("未設定 Discord env 不同步且 discord:false",
    res.status === 200 && data.sent === 1 && data.discord === false && discordPostCalls.length === 0);
}

{
  resetSendMocks();
  discordPostResponse = { status: 403, body: { message: "Missing Access" } };
  const { res, data } = await callPushSend(
    { "Authorization": "Bearer test-token-admin1" },
    { title: "Discord 失敗", body: "推播仍要成功", url: "/" }
  );
  check("Discord 回 403 時 push 仍成功且 discord:false",
    res.status === 200 && data.ok === true && data.sent === 1 && data.discord === false
    && discordPostCalls.length === 1);
}

{
  resetSendMocks();
  discordPostShouldThrow = true;
  const { res, data } = await callPushSend(
    { "Authorization": "Bearer test-token-admin1" },
    { title: "Discord 網路錯誤", body: "推播仍要成功", url: "/" }
  );
  check("Discord 網路錯誤時 push 仍成功且 discord:false",
    res.status === 200 && data.ok === true && data.sent === 1 && data.discord === false
    && discordPostCalls.length === 1);
}

globalThis.fetch = realFetch;
console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
