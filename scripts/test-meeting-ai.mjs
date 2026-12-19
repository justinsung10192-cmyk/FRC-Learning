// 會議 AI 紀錄測試（migration 0028 + worker/src/meeting-ai.js）：
// mock D1（node:sqlite）、Discord REST、校內伺服器 tunnel、Groq/Grok AI，
// 直接呼叫 worker fetch/scheduled handler，驗證：
// 權限（隊員只看已發布、逐字稿僅幹部）、狀態流轉、校內伺服器離線明確錯誤、
// 同意公告必填、bot 機器端點鑑權（X-Bot-Secret 與 HMAC）與逐字稿分段冪等、
// Groq Whisper 轉錄 / 不支援供應商明確報錯、長逐字稿分段摘要合併、
// 草稿編輯、發布同步 Discord、刪除錄音/逐字稿、保存期限 cron 清理、
// 全站門鎖開啟時機器端點仍放行。
// 用法：node scripts/test-meeting-ai.mjs
import { DatabaseSync } from "node:sqlite";
import { createHmac } from "node:crypto";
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

const db = new DatabaseSync(":memory:");
for (const f of ["0001_init", "0002_team"]) {
  db.exec(readFileSync(join(root, `migrations/${f}.sql`), "utf8"));
}
applyAuthMigration(db, root); // 0005 + 0006
for (const f of ["0008_features", "0011_team_ops", "0018_officer_ai_settings",
  "0022_school_server", "0026_server_files_owner", "0027_site_lock",
  "0028_meeting_ai"]) {
  db.exec(readFileSync(join(root, `migrations/${f}.sql`), "utf8"));
}

const env = {
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...params) => ({
        async run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
        async all() { return { results: stmt.all(...params) }; },
        async first() { const row = stmt.get(...params); return row === undefined ? null : row; },
      });
      return {
        bind: (...params) => bound(...params),
        run: () => bound().run(),
        all: () => bound().all(),
        first: () => bound().first(),
      };
    },
  },
  BOT_SECRET: "test-bot-secret",
  SCHOOL_SERVER_SECRET: "test-school-secret-0123456789abcdef",
  DISCORD_TOKEN: "fake-token",
  ANNOUNCEMENT_CHANNEL_ID: "111111111111111111",
  MEETING_CHANNEL_ID: "222222222222222222",
};

const nowIso = new Date().toISOString();
for (const [id, name, role] of [
  ["admin1", "管理者", "admin"], ["officer1", "幹部甲", "student"],
  ["student1", "隊員乙", "student"],
]) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, name, `${id}@test.local`, role, nowIso);
  seedSession(db, id);
}
db.prepare("INSERT INTO team_members (profile_id, team_role, updated_at) VALUES ('officer1', 'officer', ?)")
  .run(nowIso);
// 幹部自備 Groq 金鑰（plain: 前綴為 decryptCode 的無加密後備格式，僅測試用）。
db.prepare(`INSERT INTO officer_ai_settings (profile_id, provider, model, base_url, api_key_enc, updated_at)
  VALUES ('officer1', 'groq', 'openai/gpt-oss-120b', NULL, 'plain:gsk_testkey', ?)`).run(nowIso);

function setServerOnline(online) {
  const seen = online ? new Date().toISOString()
    : new Date(Date.now() - 10 * 60_000).toISOString();
  db.prepare(`INSERT INTO server_state (id, tunnel_url, capabilities_json, storage_json, version, last_seen_at, updated_at)
    VALUES (1, 'https://tunnel.test', '{}', NULL, 'test', ?, ?)
    ON CONFLICT(id) DO UPDATE SET last_seen_at = excluded.last_seen_at, tunnel_url = excluded.tunnel_url`)
    .run(seen, nowIso);
}
setServerOnline(false);

// ---- mock fetch ----
let discordCalls = [];
let tunnelDeletes = [];
let aiCalls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith("https://discord.com/api/v10/channels/")) {
    if ((init.method || "GET") === "POST") discordCalls.push({ url: u, init });
    return new Response(JSON.stringify(init.method === "POST" ? { id: "999" } : []),
      { status: 201, headers: { "Content-Type": "application/json" } });
  }
  if (u.startsWith("https://tunnel.test/files/")) {
    if (init.method === "PUT" || init.method === "POST") {
      return new Response("{}", { status: 200 }); // bot-ingest chunk/complete
    }
    if (init.method === "DELETE") {
      tunnelDeletes.push(u);
      return new Response("{}", { status: 200 });
    }
    return new Response(new Blob(["fake-audio-bytes"], { type: "audio/webm" }),
      { status: 200, headers: { "Content-Type": "audio/webm" } });
  }
  if (u === "https://api.groq.com/openai/v1/audio/transcriptions") {
    aiCalls.push({ kind: "whisper", init });
    const fileName = init.body?.get?.("file")?.name || "";
    const segNo = aiCalls.filter((c) => c.kind === "whisper").length;
    const text = fileName === "segment.mp3"
      ? `分段逐字稿第${segNo}段內容。`
      : "大家好，今天討論底盤進度，決議下週完成組裝。";
    return new Response(JSON.stringify({ text }),
      { status: 200, headers: { "Content-Type": "application/json" } });
  }
  if (u.endsWith("/chat/completions")) {
    const body = JSON.parse(init.body);
    const prompt = body.messages[0].content;
    aiCalls.push({ kind: "chat", url: u, init, prompt });
    const isMerge = prompt.includes("分段摘要");
    const payload = isMerge
      ? { summary: "合併摘要：完成底盤討論。", decisions: ["下週完成組裝", "採購馬達"],
          action_items: [{ text: "組裝底盤", assignee: "幹部甲" }] }
      : { summary: prompt.includes("第 1/") ? "第一段摘要" : "會議摘要：討論底盤進度。",
          decisions: ["下週完成組裝"],
          action_items: [{ text: "組裝底盤", assignee: "幹部甲", due: "下週五" }] };
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(payload) } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  throw new Error(`未預期的 fetch：${u}`);
};

async function call(method, path, { callerId, body, headers = {} } = {}) {
  const res = await worker.fetch(new Request(`https://test.local${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(callerId ? { Authorization: `Bearer test-token-${callerId}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
  return { res, data: await res.json().catch(() => ({})) };
}
const bot = (path, body, secret = "test-bot-secret") =>
  call("POST", path, { body, headers: { "X-Bot-Secret": secret } });
const meetingRow = (id) => db.prepare("SELECT * FROM meetings WHERE id = ?").get(id);

console.log("\n== 開始錄音：權限 / 同意 / 離線 ==");
{
  const r = await call("POST", "/api/meetings/ai/start",
    { callerId: "student1", body: { title: "例會", consentAnnounced: true } });
  check("隊員開始錄音回 403", r.res.status === 403);
  const noConsent = await call("POST", "/api/meetings/ai/start",
    { callerId: "officer1", body: { title: "例會" } });
  check("未確認同意公告回 400 consent_required",
    noConsent.res.status === 400 && noConsent.data.error === "consent_required");
  const offline = await call("POST", "/api/meetings/ai/start",
    { callerId: "officer1", body: { title: "例會", consentAnnounced: true } });
  check("校內伺服器離線回 503 server_offline 且訊息明確",
    offline.res.status === 503 && offline.data.error === "server_offline"
    && /離線/.test(offline.data.message), offline.data.message);
}

console.log("\n== 開始錄音（在線）→ 停止 → bot 回報完成 ==");
setServerOnline(true);
let meetingId;
{
  const r = await call("POST", "/api/meetings/ai/start", {
    callerId: "officer1",
    body: {
      title: "每週例會", category: "例會", consentAnnounced: true,
      voiceChannelId: "333333333333333333", discordChannelId: "444444444444444444",
      retentionDays: 30,
    },
  });
  meetingId = r.data.id;
  check("幹部開始錄音 201、status=recording、source=discord_ai",
    r.res.status === 201 && r.data.meeting.status === "recording"
    && r.data.meeting.source === "discord_ai" && !!r.data.meeting.consent_announced_at
    && r.data.meeting.retention_days === 30 && !!r.data.meeting.expires_at, JSON.stringify(r.data).slice(0,300));
  const job = db.prepare("SELECT * FROM server_jobs WHERE type = 'meeting-record-start'").get();
  check("已排入 meeting-record-start 佇列工作給校內伺服器/bot",
    !!job && JSON.parse(job.payload_json).meetingId === meetingId);
  const dup = await call("POST", "/api/meetings/ai/start", {
    callerId: "officer1",
    body: { title: "重複", consentAnnounced: true, voiceChannelId: "333333333333333333" },
  });
  check("同一語音頻道重複錄音回 409", dup.res.status === 409);
  const stop = await call("POST", `/api/meetings/${meetingId}/ai/stop`,
    { callerId: "officer1", body: {} });
  check("停止錄音 ok 且已派送停止指令", stop.res.status === 200 && stop.data.dispatched === true);
  const badBot = await bot(`/api/meetings/${meetingId}/ai/bot/recording-complete`,
    { recordingFileRef: `srv:${"a".repeat(32)}` }, "wrong-secret");
  check("bot 錯誤 secret 回 401", badBot.res.status === 401);
  const badRef = await bot(`/api/meetings/${meetingId}/ai/bot/recording-complete`,
    { recordingFileRef: "drive:xyz" });
  check("錄音參照非 srv: 回 400", badRef.res.status === 400);
  const done = await bot(`/api/meetings/${meetingId}/ai/bot/recording-complete`, {
    recordingFileRef: `srv:${"a".repeat(32)}`, durationSeconds: 1800,
    attendees: ["幹部甲", "隊員乙"],
  });
  check("bot 回報錄音完成 → recorded、時長/參與者寫入",
    done.res.status === 200 && meetingRow(meetingId).status === "recorded"
    && meetingRow(meetingId).recording_duration_seconds === 1800
    && JSON.parse(meetingRow(meetingId).attendees).length === 2);
  const again = await bot(`/api/meetings/${meetingId}/ai/bot/recording-complete`,
    { recordingFileRef: `srv:${"a".repeat(32)}` });
  check("重複回報同一錄音冪等 ok", again.res.status === 200 && again.data.duplicate === true);
}

console.log("\n== 逐字稿分段上傳（序號冪等）與可見性 ==");
{
  const ooo = await bot(`/api/meetings/${meetingId}/ai/bot/transcript-chunk`,
    { seq: 2, text: "第二段" });
  check("分段跳號回 409 並告知 expectedSeq",
    ooo.res.status === 409 && ooo.data.expectedSeq === 1);
  const c1 = await bot(`/api/meetings/${meetingId}/ai/bot/transcript-chunk`,
    { seq: 1, speaker: "幹部甲", startSec: 65, text: "今天討論底盤進度。" });
  check("分段 1 上傳 → transcribing", c1.res.status === 200 && c1.data.status === "transcribing");
  const dupChunk = await bot(`/api/meetings/${meetingId}/ai/bot/transcript-chunk`,
    { seq: 1, text: "今天討論底盤進度。" });
  check("重複分段冪等不重複附加", dupChunk.data.duplicate === true
    && meetingRow(meetingId).transcript_text.split("\n").length === 1);
  const c2 = await bot(`/api/meetings/${meetingId}/ai/bot/transcript-chunk`,
    { seq: 2, speaker: "隊員乙", text: "決議下週完成組裝。", final: true });
  check("最後一段 final → transcribed", c2.data.status === "transcribed"
    && meetingRow(meetingId).transcript_text.includes("[01:05] 幹部甲："));

  const studentList = await call("GET", "/api/meetings", { callerId: "student1" });
  check("隊員列表看不到未發布 AI 會議",
    !studentList.data.meetings.some((m) => m.id === meetingId));
  const studentDetail = await call("GET", `/api/meetings/${meetingId}`, { callerId: "student1" });
  check("隊員看未發布詳情回 404", studentDetail.res.status === 404);
  const officerList = await call("GET", "/api/meetings", { callerId: "officer1" });
  const listed = officerList.data.meetings.find((m) => m.id === meetingId);
  check("幹部列表可見但不含逐字稿全文（has_transcript 標記）",
    !!listed && listed.transcript_text === null && listed.has_transcript === true);
  const officerDetail = await call("GET", `/api/meetings/${meetingId}`, { callerId: "officer1" });
  check("幹部詳情可看逐字稿", officerDetail.data.meeting.transcript_text.includes("底盤進度"));
}

console.log("\n== AI 摘要（幹部 Groq 金鑰）→ 草稿編輯 → 發布同步 Discord ==");
{
  const studentSum = await call("POST", `/api/meetings/${meetingId}/ai/summarize`,
    { callerId: "student1", body: {} });
  check("隊員產生摘要回 403", studentSum.res.status === 403);
  aiCalls = [];
  const sum = await call("POST", `/api/meetings/${meetingId}/ai/summarize`,
    { callerId: "officer1", body: {} });
  check("摘要完成 → draft，summary/decisions/action_items 寫入",
    sum.res.status === 200 && sum.data.status === "draft"
    && sum.data.meeting.ai_summary.includes("底盤")
    && sum.data.meeting.decisions[0] === "下週完成組裝"
    && sum.data.meeting.action_items[0].assignee === "幹部甲");
  check("摘要使用幹部自己的 Groq 金鑰",
    aiCalls.length === 1 && aiCalls[0].url.startsWith("https://api.groq.com/")
    && aiCalls[0].init.headers.Authorization === "Bearer gsk_testkey");

  const patch = await call("PATCH", `/api/meetings/${meetingId}`, {
    callerId: "officer1",
    body: { ai_summary: "人工修訂摘要", decisions: ["下週完成組裝", "採購馬達"], retention_days: 60 },
  });
  check("幹部 PATCH 編輯草稿與保存期限",
    patch.res.status === 200 && patch.data.meeting.ai_summary === "人工修訂摘要"
    && patch.data.meeting.decisions.length === 2
    && patch.data.meeting.retention_days === 60);
  const studentPatch = await call("PATCH", `/api/meetings/${meetingId}`,
    { callerId: "student1", body: { ai_summary: "亂改" } });
  check("隊員 PATCH 回 403", studentPatch.res.status === 403);

  discordCalls = [];
  const pub = await call("POST", `/api/meetings/${meetingId}/ai/publish`,
    { callerId: "officer1", body: {} });
  check("發布成功、published_at 寫入、content_markdown 自動組成",
    pub.res.status === 200 && pub.data.status === "published"
    && !!pub.data.meeting.published_at
    && pub.data.meeting.content_markdown.includes("人工修訂摘要"));
  const dc = discordCalls[0];
  const content = dc ? JSON.parse(dc.init.body).content : "";
  check("Discord 同步到會議指定頻道，含標題/摘要/連結且 ≤2000 字",
    pub.data.discord === true && dc.url.includes("/channels/444444444444444444/")
    && content.includes("每週例會") && content.includes("人工修訂摘要")
    && content.includes(`https://frc7526.com/meetings?meeting=${meetingId}`)
    && content.length <= 2000);
  const repub = await call("POST", `/api/meetings/${meetingId}/ai/publish`,
    { callerId: "officer1", body: {} });
  check("重複發布冪等、不重發 Discord",
    repub.data.alreadyPublished === true && discordCalls.length === 1);

  const studentDetail = await call("GET", `/api/meetings/${meetingId}`, { callerId: "student1" });
  const m = studentDetail.data.meeting;
  check("發布後隊員可看摘要/決議，但逐字稿與錄音參照遮罩",
    studentDetail.res.status === 200 && m.ai_summary === "人工修訂摘要"
    && m.transcript_text === undefined && m.recording_file_ref === undefined
    && m.has_transcript === true);
}

console.log("\n== Groq Whisper 轉錄 / 不支援供應商 / 無金鑰 ==");
let meeting2;
{
  const start = await call("POST", "/api/meetings/ai/start",
    { callerId: "officer1", body: { title: "設計檢討", consentAnnounced: true } });
  meeting2 = start.data.id;
  await bot(`/api/meetings/${meeting2}/ai/bot/recording-complete`,
    { recordingFileRef: `srv:${"b".repeat(32)}`, durationSeconds: 600 });
  aiCalls = [];
  const tr = await call("POST", `/api/meetings/${meeting2}/ai/transcribe`,
    { callerId: "officer1", body: {} });
  check("Groq Whisper 轉錄完成 → transcribed，逐字稿寫入",
    tr.res.status === 200 && tr.data.status === "transcribed"
    && tr.data.meeting.transcript_text.includes("底盤進度")
    && aiCalls.some((c) => c.kind === "whisper"
      && c.init.headers.Authorization === "Bearer gsk_testkey"));

  // 換成 Grok/xAI 金鑰：轉錄明確報錯，摘要可用。
  db.prepare("UPDATE officer_ai_settings SET provider = 'xai', model = 'grok-4', api_key_enc = 'plain:xai_testkey' WHERE profile_id = 'officer1'").run();
  const tr2 = await call("POST", `/api/meetings/${meeting2}/ai/transcribe`,
    { callerId: "officer1", body: {} });
  check("Grok 金鑰轉錄回 400 unsupported_provider 並提示替代方式",
    tr2.res.status === 400 && tr2.data.error === "unsupported_provider"
    && /Groq/.test(tr2.data.message));
  aiCalls = [];
  const sum2 = await call("POST", `/api/meetings/${meeting2}/ai/summarize`,
    { callerId: "officer1", body: {} });
  check("Grok 金鑰摘要可用（x.ai 端點）",
    sum2.res.status === 200 && aiCalls[0].url.startsWith("https://api.x.ai/"));
  db.prepare("UPDATE officer_ai_settings SET provider = 'groq', model = 'openai/gpt-oss-120b', api_key_enc = 'plain:gsk_testkey' WHERE profile_id = 'officer1'").run();

  const noKey = await call("POST", `/api/meetings/${meeting2}/ai/summarize`,
    { callerId: "admin1", body: {} });
  check("無自己金鑰（admin）摘要回 503 no_key，不用別人的金鑰",
    noKey.res.status === 503 && noKey.data.error === "no_key");
}

console.log("\n== 長逐字稿分段摘要再合併 ==");
{
  const start = await call("POST", "/api/meetings/ai/start",
    { callerId: "officer1", body: { title: "長會議", consentAnnounced: true } });
  const id = start.data.id;
  await bot(`/api/meetings/${id}/ai/bot/recording-complete`,
    { recordingFileRef: `srv:${"c".repeat(32)}` });
  const longLine = "討論內容。".repeat(20); // 100 字/行
  const chunk1 = Array.from({ length: 130 }, () => longLine).join("\n"); // ~13k 字
  await bot(`/api/meetings/${id}/ai/bot/transcript-chunk`, { seq: 1, text: chunk1 });
  await bot(`/api/meetings/${id}/ai/bot/transcript-chunk`,
    { seq: 2, text: "結尾決議。", final: true });
  aiCalls = [];
  const sum = await call("POST", `/api/meetings/${id}/ai/summarize`,
    { callerId: "officer1", body: {} });
  check("長逐字稿分段摘要（2 段）+ 合併（共 3 次 AI 呼叫）→ draft",
    sum.res.status === 200 && aiCalls.length === 3
    && sum.data.meeting.ai_summary.includes("合併摘要")
    && sum.data.meeting.decisions.length === 2,
    `aiCalls=${aiCalls.length}`);
}

console.log("\n== 刪除逐字稿 / 錄音（含離線保護）==");
{
  const delT = await call("DELETE", `/api/meetings/${meeting2}/transcript`,
    { callerId: "officer1" });
  check("刪除逐字稿後欄位清除並標記時間",
    delT.res.status === 200 && meetingRow(meeting2).transcript_text === null
    && !!meetingRow(meeting2).transcript_deleted_at);
  setServerOnline(false);
  const delOffline = await call("DELETE", `/api/meetings/${meeting2}/recording`,
    { callerId: "officer1" });
  check("伺服器離線刪錄音回 503 且保留參照",
    delOffline.res.status === 503 && !!meetingRow(meeting2).recording_file_ref);
  setServerOnline(true);
  tunnelDeletes = [];
  const delR = await call("DELETE", `/api/meetings/${meeting2}/ai/recording`,
    { callerId: "officer1" });
  check("刪除錄音經 tunnel 刪檔後清參照（/ai/ 別名路徑可用）",
    delR.res.status === 200 && delR.data.fileDeleted === true
    && tunnelDeletes.length === 1 && meetingRow(meeting2).recording_file_ref === null, JSON.stringify(delR.data)+` deletes=${tunnelDeletes.length}`);
  const studentDel = await call("DELETE", `/api/meetings/${meetingId}/transcript`,
    { callerId: "student1" });
  check("隊員刪除逐字稿回 403", studentDel.res.status === 403);
}

console.log("\n== 保存期限 cron 清理 ==");
{
  const past = new Date(Date.now() - 3600_000).toISOString();
  db.prepare("UPDATE meetings SET expires_at = ? WHERE id = ?").run(past, meetingId);
  tunnelDeletes = [];
  await worker.scheduled({ scheduledTime: Date.now() }, env);
  const row = meetingRow(meetingId);
  check("到期後 cron 清逐字稿並刪校內錄音檔，摘要保留",
    row.transcript_text === null && row.recording_file_ref === null
    && tunnelDeletes.length === 1 && row.ai_summary === "人工修訂摘要"
    && !!row.transcript_deleted_at && !!row.recording_deleted_at, JSON.stringify(row).slice(0,250)+` deletes=${tunnelDeletes.length}`);

  // 離線時到期：逐字稿照清，錄音參照保留待重試。
  const start = await call("POST", "/api/meetings/ai/start",
    { callerId: "officer1", body: { title: "待清理", consentAnnounced: true } });
  const id = start.data.id;
  await bot(`/api/meetings/${id}/ai/bot/recording-complete`,
    { recordingFileRef: `srv:${"d".repeat(32)}` });
  await bot(`/api/meetings/${id}/ai/bot/transcript-chunk`,
    { seq: 1, text: "逐字稿", final: true });
  db.prepare("UPDATE meetings SET expires_at = ? WHERE id = ?").run(past, id);
  setServerOnline(false);
  await worker.scheduled({ scheduledTime: Date.now() }, env);
  const row2 = meetingRow(id);
  check("離線到期清理：逐字稿清除、錄音參照保留重試",
    row2.transcript_text === null && !!row2.recording_file_ref);
  setServerOnline(true);
  await worker.scheduled({ scheduledTime: Date.now() }, env);
  check("伺服器恢復後下一輪 cron 刪掉錄音參照",
    meetingRow(id).recording_file_ref === null);
}

console.log("\n== 手動會議不受影響 / HMAC 機器鑑權 / 門鎖放行 ==");
{
  const manual = await call("POST", "/api/meetings", {
    callerId: "officer1",
    body: { title: "手動例會", meetingDate: "2026-12-19", contentMarkdown: "內容" },
  });
  check("手動新增會議仍可用", manual.res.status === 201);
  const list = await call("GET", "/api/meetings", { callerId: "student1" });
  const m = list.data.meetings.find((x) => x.id === manual.data.id);
  check("隊員可看手動會議，source=manual、status=null",
    !!m && m.source === "manual" && m.status === null);

  // 校內伺服器 HMAC 簽章呼叫 bot status。
  const body = JSON.stringify({ status: "failed", errorMessage: "錄音中斷" });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", "test-school-secret-0123456789abcdef")
    .update(`${ts}.${body}`).digest("hex");
  const res = await worker.fetch(new Request(
    `https://test.local/api/meetings/${manual.data.id}/ai/bot/status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Server-Timestamp": ts, "X-Server-Signature": sig,
      },
      body,
    }), env);
  check("HMAC 簽章機器端點鑑權通過", res.status === 200);

  // 全站門鎖開啟：一般 API 擋下，機器端點放行。
  db.prepare("UPDATE app_settings SET value = '1' WHERE key = 'site_lock_enabled'").run();
  const locked = await call("GET", "/api/meetings", { callerId: "officer1" });
  check("門鎖開啟時列表回 503 site_locked",
    locked.res.status === 503 && locked.data.error === "site_locked");
  const botOk = await bot(`/api/meetings/${manual.data.id}/ai/bot/status`,
    { status: "failed", errorMessage: "門鎖期間回報" });
  check("門鎖開啟時 bot 機器端點仍放行", botOk.res.status === 200);
  db.prepare("UPDATE app_settings SET value = '0' WHERE key = 'site_lock_enabled'").run();
}

console.log("\n== bot 契約 /api/bot-meeting 事件 + bot-ingest meeting kind ==");
{
  const botId = "mtg_20261219T213045_a1b2c3d4";
  const badSecret = await bot("/api/bot-meeting",
    { event: "started", meetingId: botId }, "wrong-secret");
  check("bot-meeting 錯誤 secret 回 401", badSecret.res.status === 401);
  const badEvent = await bot("/api/bot-meeting",
    { event: "exploded", meetingId: botId });
  check("bot-meeting 未知 event 回 400", badEvent.res.status === 400);
  const badId = await bot("/api/bot-meeting",
    { event: "started", meetingId: "not-a-meeting-id" });
  check("bot-meeting 新建非 mtg_ id 回 400", badId.res.status === 400);

  const started = await bot("/api/bot-meeting", {
    event: "started", meetingId: botId, title: "Discord 例會",
    guildId: "555555555555555555", voiceChannelId: "666666666666666666",
    voiceChannelName: "會議室", textChannelId: "777777777777777777",
    startedBy: { id: "888888888888888888", name: "幹部甲" },
    startedAt: "2026-12-19T13:30:45.000Z", retentionDays: 30,
    expiresAt: "2027-01-18T13:30:45.000Z",
    participants: [{ id: "888888888888888888", name: "幹部甲" },
      { id: "999999999999999999", name: "隊員乙" }],
  });
  const row0 = meetingRow(botId);
  check("bot started 建會議列 recording（頻道/同意/保存期限/參與者）",
    started.res.status === 201 && row0.status === "recording"
    && row0.source === "discord_ai" && row0.voice_channel_id === "666666666666666666"
    && row0.discord_channel_id === "777777777777777777"
    && !!row0.consent_announced_at && row0.retention_days === 30
    && JSON.parse(row0.attendees).length === 2, JSON.stringify(started.data));
  const startedAgain = await bot("/api/bot-meeting", {
    event: "started", meetingId: botId, title: "Discord 例會",
    startedAt: "2026-12-19T13:30:45.000Z", participants: [],
  });
  check("bot started 重送冪等不重建",
    startedAgain.res.status === 200 && startedAgain.data.created === false
    && meetingRow(botId).status === "recording");

  // bot-ingest meeting kind：不建 courses 列；舊格式（無 kind）維持建列。
  const coursesBefore = db.prepare("SELECT COUNT(*) AS n FROM courses").get().n;
  async function ingest(fields) {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    form.append("file", new Blob(["fake-mp3"], { type: "audio/mpeg" }),
      fields.fileName || "x.mp3");
    const res = await worker.fetch(new Request("https://test.local/api/bot-ingest", {
      method: "POST", headers: { "X-Bot-Secret": "test-bot-secret" }, body: form,
    }), env);
    return { res, data: await res.json().catch(() => ({})) };
  }
  const full = await ingest({
    title: "Discord 例會", fileName: `${botId}.mp3`, fileType: "audio/mpeg",
    meetingId: botId, kind: "meeting-full",
  });
  check("bot-ingest meeting-full 回 srv: fileId",
    full.res.status === 200 && /^srv:[0-9a-f]{32}$/.test(full.data.fileId)
    && full.data.courseId === undefined, JSON.stringify(full.data));
  const seg0 = await ingest({
    title: "Discord 例會（分段 1/2）", fileName: `${botId}-seg001.mp3`,
    fileType: "audio/mpeg", meetingId: botId, kind: "meeting-segment",
    segmentIndex: "0", segmentStartSec: "0", segmentDurationSec: "600",
  });
  const seg1 = await ingest({
    title: "Discord 例會（分段 2/2）", fileName: `${botId}-seg002.mp3`,
    fileType: "audio/mpeg", meetingId: botId, kind: "meeting-segment",
    segmentIndex: "1", segmentStartSec: "600", segmentDurationSec: "300",
  });
  check("bot-ingest meeting-segment 回 srv: fileId 與 segmentIndex",
    seg0.res.status === 200 && seg1.res.status === 200
    && seg1.data.segmentIndex === 1);
  check("meeting kind 上傳不建 courses 列",
    db.prepare("SELECT COUNT(*) AS n FROM courses").get().n === coursesBefore);
  const badKind = await ingest({
    title: "x", fileName: "x.mp3", fileType: "audio/mpeg",
    meetingId: botId, kind: "meeting-weird",
  });
  check("bot-ingest 未知 kind 回 400", badKind.res.status === 400);
  const legacy = await ingest({
    title: "舊版錄音", fileName: "old.webm", fileType: "audio/webm",
  });
  check("bot-ingest 無 kind 維持舊行為建 courses 列",
    legacy.res.status === 200 && !!legacy.data.courseId
    && db.prepare("SELECT COUNT(*) AS n FROM courses").get().n === coursesBefore + 1);

  const stopped = await bot("/api/bot-meeting", {
    event: "stopped", meetingId: botId, endedAt: "2026-12-19T13:45:45.000Z",
    durationSec: 900, participants: [{ id: "888888888888888888", name: "幹部甲" }],
  });
  check("bot stopped 記錄結束時間/時長，狀態維持 recording",
    stopped.res.status === 200 && meetingRow(botId).status === "recording"
    && meetingRow(botId).recording_duration_seconds === 900);

  const completed = await bot("/api/bot-meeting", {
    event: "completed", meetingId: botId, title: "Discord 例會",
    endedAt: "2026-12-19T13:45:45.000Z", durationSec: 900, retentionDays: 30,
    fileRef: full.data.fileId,
    segments: [
      { index: 0, startSec: 0, durationSec: 600, fileRef: seg0.data.fileId },
      { index: 1, startSec: 600, durationSec: 300, fileRef: seg1.data.fileId },
    ],
    participants: [{ id: "888888888888888888", name: "幹部甲" },
      { id: "999999999999999999", name: "隊員乙" }],
  });
  const row1 = meetingRow(botId);
  check("bot completed → recorded，fileRef/segments/參與者寫入",
    completed.res.status === 200 && row1.status === "recorded"
    && row1.recording_file_ref === full.data.fileId
    && JSON.parse(row1.segments_json).length === 2
    && completed.data.registered === true, JSON.stringify(completed.data));
  const regJob = db.prepare(
    "SELECT * FROM server_jobs WHERE type = 'meeting-register' ORDER BY created_at DESC").get();
  const regPayload = regJob ? JSON.parse(regJob.payload_json) : {};
  check("completed 派 meeting-register job（含 segments/expiresAt）給校內伺服器",
    regPayload.meetingId === botId && regPayload.segments.length === 2
    && regPayload.fileRef === full.data.fileId && !!regPayload.expiresAt);
  const completedAgain = await bot("/api/bot-meeting", {
    event: "completed", meetingId: botId, fileRef: full.data.fileId,
    segments: JSON.parse(row1.segments_json), participants: [],
  });
  check("bot completed 重送冪等（duplicate，補派 register）",
    completedAgain.data.duplicate === true && meetingRow(botId).status === "recorded");

  // 分段轉錄：逐段 Whisper 合併並加時間標記。
  aiCalls = [];
  const tr = await call("POST", `/api/meetings/${botId}/ai/transcribe`,
    { callerId: "officer1", body: {} });
  const whisperCalls = aiCalls.filter((c) => c.kind === "whisper").length;
  check("有分段時逐段轉錄合併（2 次 Whisper、[00:00]/[10:00] 標記）",
    tr.res.status === 200 && whisperCalls === 2
    && tr.data.meeting.transcript_text.includes("[00:00] 分段逐字稿第1段")
    && tr.data.meeting.transcript_text.includes("[10:00] 分段逐字稿第2段"),
    tr.data.meeting?.transcript_text || JSON.stringify(tr.data));
  check("詳情 segment_count/segments 僅幹部可見",
    tr.data.meeting.segment_count === 2 && tr.data.meeting.segments.length === 2);

  // failed 事件：未知會議補建 failed 列；已 transcribed 不可被 bot 改 failed。
  const failId = "mtg_20261219T220000_0123abcd";
  const failed = await bot("/api/bot-meeting", {
    event: "failed", meetingId: failId, title: "失敗的會議",
    error: "join failed", participants: [],
  });
  check("bot failed 未知會議補建 failed 列並存 error",
    failed.res.status === 201 && meetingRow(failId).status === "failed"
    && meetingRow(failId).error_message === "join failed");
  const lateFail = await bot("/api/bot-meeting", {
    event: "failed", meetingId: botId, error: "late", participants: [],
  });
  check("已 transcribed 會議 bot failed 回 409", lateFail.res.status === 409);

  // delete-requested：派 meeting-delete（含分段 refs）並清參照。
  const del = await bot("/api/bot-meeting", {
    event: "delete-requested", meetingId: botId, participants: [],
    requestedBy: { id: "888888888888888888", name: "幹部甲" },
  });
  const delJob = db.prepare(
    "SELECT * FROM server_jobs WHERE type = 'meeting-delete' ORDER BY created_at DESC").get();
  const delPayload = delJob ? JSON.parse(delJob.payload_json) : {};
  check("delete-requested 派 meeting-delete job（完整+2 分段 refs）並清參照",
    del.res.status === 200 && del.data.dispatched === true
    && delPayload.meetingId === botId && delPayload.fileRefs.length === 3
    && meetingRow(botId).recording_file_ref === null
    && meetingRow(botId).segments_json === null
    && !!meetingRow(botId).recording_deleted_at);
  const delUnknown = await bot("/api/bot-meeting", {
    event: "delete-requested", meetingId: "mtg_20261219T230000_ffffffff",
    participants: [],
  });
  check("delete-requested 未知會議仍派工（existed:false）",
    delUnknown.res.status === 200 && delUnknown.data.existed === false);
  setServerOnline(false);
  const delOffline = await bot("/api/bot-meeting", {
    event: "delete-requested", meetingId: failId, participants: [],
  });
  check("伺服器離線 delete-requested 回 503 不假裝已刪",
    delOffline.res.status === 503 && delOffline.data.error === "server_offline");
  setServerOnline(true);
}

console.log("\n== 前端 start（mtg_ id）→ bot poll/ack 領 job；校內 poll 排除 ==");
{
  // 先排空前面章節留下的 meeting-record-* job（bot 未領取的舊指令）。
  for (let i = 0; i < 20; i++) {
    const drain = await bot("/api/bot-meeting/poll", {});
    if (!drain.data.job) break;
    await bot("/api/bot-meeting/ack", { jobId: drain.data.job.id, ok: true });
  }
  const start = await call("POST", "/api/meetings/ai/start", {
    callerId: "officer1",
    body: { title: "網站開始的會議", consentAnnounced: true,
      voiceChannelId: "666666666666666666", retentionDays: 30 },
  });
  check("前端 start 產生 mtg_ 格式 meetingId",
    start.res.status === 201
    && /^mtg_\d{8}T\d{6}_[0-9a-f]{8}$/.test(start.data.id), start.data.id);
  const poll = await bot("/api/bot-meeting/poll", {});
  check("bot poll 領到 meeting-record-start（含 meetingId/語音頻道）",
    poll.data.job?.type === "meeting-record-start"
    && poll.data.job.payload.meetingId === start.data.id
    && poll.data.job.payload.voiceChannelId === "666666666666666666",
    JSON.stringify(poll.data).slice(0, 200));
  const poll2 = await bot("/api/bot-meeting/poll", {});
  check("已領取 job 不重複發放", poll2.data.job === null
    || poll2.data.job.payload?.meetingId !== start.data.id);
  const ack = await bot("/api/bot-meeting/ack",
    { jobId: poll.data.job.id, ok: true });
  const ackAgain = await bot("/api/bot-meeting/ack",
    { jobId: poll.data.job.id, ok: true });
  check("bot ack 完成且重複 ack 冪等",
    ack.res.status === 200 && ackAgain.data.duplicate === true
    && db.prepare("SELECT status FROM server_jobs WHERE id = ?")
      .get(poll.data.job.id).status === "done");
  const pollBadSecret = await bot("/api/bot-meeting/poll", {}, "wrong-secret");
  check("bot poll 錯誤 secret 回 401", pollBadSecret.res.status === 401);

  // bot 以同一 meetingId 回報 started/completed，對上前端建的列。
  const botStarted = await bot("/api/bot-meeting", {
    event: "started", meetingId: start.data.id, title: "網站開始的會議",
    voiceChannelId: "666666666666666666",
    startedAt: new Date().toISOString(), participants: [],
  });
  check("bot 回報 started 對上前端會議列（不重建）",
    botStarted.res.status === 200 && botStarted.data.created === false
    && meetingRow(start.data.id).status === "recording");

  // 校內伺服器 poll 不領 meeting-record-*（只剩此型別時回 job:null）。
  const stop = await call("POST", `/api/meetings/${start.data.id}/ai/stop`,
    { callerId: "officer1", body: {} });
  check("前端 stop 派 meeting-record-stop job", stop.data.dispatched === true);
  const pollBody = JSON.stringify({ waitMs: 0 });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", "test-school-secret-0123456789abcdef")
    .update(`${ts}.${pollBody}`).digest("hex");
  const serverPollRes = await worker.fetch(new Request(
    "https://test.local/api/server/poll", {
      method: "POST",
      headers: { "Content-Type": "application/json",
        "X-Server-Timestamp": ts, "X-Server-Signature": sig },
      body: pollBody,
    }), env);
  const serverPoll = await serverPollRes.json();
  check("校內伺服器 poll 不領 meeting-record-stop",
    serverPoll.job === null
    || !String(serverPoll.job.type).startsWith("meeting-record"),
    JSON.stringify(serverPoll).slice(0, 200));
  const botPollStop = await bot("/api/bot-meeting/poll", {});
  check("bot poll 領到 meeting-record-stop",
    botPollStop.data.job?.type === "meeting-record-stop"
    && botPollStop.data.job.payload.meetingId === start.data.id,
    JSON.stringify(botPollStop.data).slice(0, 200));
}

console.log("\n== 手動編輯 PUT/PATCH 並存、門鎖放行 bot-meeting ==");
{
  const manual = await call("POST", "/api/meetings", {
    callerId: "officer1",
    body: { title: "手動編輯測試", meetingDate: "2026-12-19" },
  });
  const put = await call("PUT", `/api/meetings/${manual.data.id}`, {
    callerId: "officer1",
    body: { title: "手動編輯測試（PUT）", contentMarkdown: "內容",
      actionItems: [{ id: "a1", text: "待辦一", done: false }] },
  });
  check("手動會議 PUT 編輯仍可用",
    put.res.status === 200 && meetingRow(manual.data.id).title.includes("PUT"));
  const patch = await call("PATCH", `/api/meetings/${manual.data.id}`, {
    callerId: "officer1",
    body: { title: "手動編輯測試（PATCH）", meeting_date: null,
      category: null, content_markdown: null, ai_summary: null,
      decisions: [], expires_at: null },
  });
  check("PATCH 編輯可用且容忍前端 null 欄位",
    patch.res.status === 200
    && meetingRow(manual.data.id).title.includes("PATCH"),
    JSON.stringify(patch.data).slice(0, 200));
  const botOnManual = await bot("/api/bot-meeting", {
    event: "started", meetingId: manual.data.id, participants: [],
  });
  check("bot 事件打到手動會議回 409", botOnManual.res.status === 409);

  db.prepare("UPDATE app_settings SET value = '1' WHERE key = 'site_lock_enabled'").run();
  const lockedBot = await bot("/api/bot-meeting", {
    event: "started", meetingId: "mtg_20261219T235959_aaaaaaaa",
    title: "門鎖期間會議", participants: [],
  });
  check("門鎖開啟時 /api/bot-meeting 仍放行", lockedBot.res.status === 201);
  const lockedPoll = await bot("/api/bot-meeting/poll", {});
  check("門鎖開啟時 /api/bot-meeting/poll 仍放行", lockedPoll.res.status === 200);
  const lockedIngestForm = new FormData();
  lockedIngestForm.append("title", "門鎖期間上傳");
  lockedIngestForm.append("fileName", "mtg_20261219T235959_aaaaaaaa.mp3");
  lockedIngestForm.append("fileType", "audio/mpeg");
  lockedIngestForm.append("meetingId", "mtg_20261219T235959_aaaaaaaa");
  lockedIngestForm.append("kind", "meeting-full");
  lockedIngestForm.append("file",
    new Blob(["fake"], { type: "audio/mpeg" }), "x.mp3");
  const lockedIngest = await worker.fetch(new Request(
    "https://test.local/api/bot-ingest", {
      method: "POST", headers: { "X-Bot-Secret": "test-bot-secret" },
      body: lockedIngestForm,
    }), env);
  check("門鎖開啟時 bot-ingest meeting kind 仍放行", lockedIngest.status === 200);
  db.prepare("UPDATE app_settings SET value = '0' WHERE key = 'site_lock_enabled'").run();
}


globalThis.fetch = realFetch;
console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
