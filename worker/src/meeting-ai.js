// 會議 AI 紀錄（2026-12-19，migration 0028）：
// Discord 語音錄音（bot/校內伺服器）→ 逐字稿 → 幹部自備 AI 金鑰摘要
// → 草稿人工編輯 → 發布（站內 + Discord 頻道同步）。
// 對齊後契約（bot / Worker / 校內伺服器 / 前端四方，詳見
// discord-bot/docs/meeting-ai-contract.md）：
// - meetingId 一律 mtg_YYYYMMDDTHHMMSS_8hex（UTC）為主鍵，兩條入口共用：
//   (A) Discord /meeting start：bot 自產 meetingId，先公告同意再錄音，
//       以 POST /api/bot-meeting {event:started|stopped|completed|failed|
//       delete-requested,...} 回報（X-Bot-Secret），Worker 建/更新會議列。
//   (B) 網站前端開始：POST /api/meetings/ai/start（須 consentAnnounced:true）
//       Worker 以同格式產生 meetingId 建列，並排 server_jobs
//       meeting-record-start（含 meetingId/title/voiceChannelId/retentionDays）；
//       bot 以 POST /api/bot-meeting/poll 領 job（校內伺服器 poll 排除此型別）、
//       公告同意後加入語音錄音，之後同樣走 /api/bot-meeting 回報同一 meetingId；
//       前端停止排 meeting-record-stop，bot 領到後停止該 meetingId 錄音。
// - 音檔上傳：POST /api/bot-ingest multipart（title/fileName/fileType/file +
//   meetingId/kind=meeting-full|meeting-segment/segmentIndex/segmentStartSec/
//   segmentDurationSec），回 {ok,fileId:"srv:<id>"}，不建 courses 列；
//   無 kind 的舊上傳維持建 courses 列（相容舊 bot）。
// - completed 存 fileRef+segments+participants → recorded，並派
//   meeting-register job 給校內伺服器登記 meta（保存期限掃除依據）；
//   delete-requested 派 meeting-delete job 並清參照；保存期限到期 cron
//   清逐字稿/錄音/分段並派 meeting-sweep job。
// 權限：開始/停止/轉錄/摘要/編輯/發布/刪除限幹部或管理員（requireModerator）；
// 一般隊員只看已發布（手動會議 status NULL 視為已發布），逐字稿與錄音參照
// 僅幹部/admin 可見，列表一律不回逐字稿全文。
// 機器端點（/ai/bot/*）：X-Bot-Secret 或校內伺服器 HMAC 簽章
// （X-Server-Timestamp + X-Server-Signature，見 school-server.js），
// 已加入 site-lock 放行（index.js siteLockGate 的路徑樣式）。
// AI 金鑰複用幹部個人設定（officer_ai_settings）：摘要走 aiGenerate
// （Groq/Grok/Gemini 等皆可）；轉錄走 OpenAI 相容 Whisper 端點，
// 僅 Groq/OpenAI 金鑰支援，其餘供應商明確報錯並提示改由 bot 上傳逐字稿。
// 錄音檔本體在校內伺服器（srv:<fileId>），Worker 只存參照；
// 刪除與保存期限清理經 tunnel 刪檔（deleteServerFile），離線時保留參照重試。

const DEFAULT_RETENTION_DAYS = 90;
const TRANSCRIPT_MAX_CHARS = 500_000;
const TRANSCRIPT_CHUNK_MAX_CHARS = 20_000;
const SUMMARY_CHUNK_CHARS = 12_000;
const SUMMARY_MAX_CHUNKS = 10;
const WHISPER_MAX_BYTES = 24 * 1024 * 1024; // Groq/OpenAI 轉錄上限 25MB，留餘裕
const WHISPER_PROVIDERS = {
  groq: { label: "Groq", base: "https://api.groq.com/openai/v1", model: "whisper-large-v3-turbo" },
  openai: { label: "OpenAI", base: "https://api.openai.com/v1", model: "whisper-1" },
};
const BOT_STATUSES = ["recording", "recorded", "transcribing", "transcribed", "failed"];
const BOT_EVENTS = ["started", "stopped", "completed", "failed", "delete-requested"];
const SRV_REF_RE = /^srv:[0-9a-f]{32}$/;
const DISCORD_ID_RE = /^\d{5,25}$/;
// 與 discord-bot/meeting.js makeMeetingId、server-package meetings.mjs 同格式。
const MEETING_ID_RE = /^mtg_\d{8}T\d{6}_[0-9a-f]{8}$/;
const SEGMENTS_MAX = 200;

function makeMeetingId(now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "");
  const rand = [...crypto.getRandomValues(new Uint8Array(4))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  return `mtg_${stamp}_${rand}`;
}

// 分段參照驗證/正規化：[{index,startSec,durationSec,fileRef}]，依 index 排序。
// 回 null 表示格式錯誤；fileRef 可為 null（該段上傳失敗，轉錄時跳過並註明）。
function normalizeSegments(v) {
  if (!Array.isArray(v) || v.length > SEGMENTS_MAX) return null;
  const out = [];
  const seen = new Set();
  for (const s of v) {
    if (!isObj(s) || !Number.isInteger(s.index) || s.index < 0 || s.index >= SEGMENTS_MAX
      || seen.has(s.index)
      || !Number.isFinite(s.startSec) || s.startSec < 0 || s.startSec > 86400
      || !Number.isFinite(s.durationSec) || s.durationSec < 0 || s.durationSec > 86400
      || (s.fileRef != null && (typeof s.fileRef !== "string" || !SRV_REF_RE.test(s.fileRef)))) {
      return null;
    }
    seen.add(s.index);
    out.push({
      index: s.index, startSec: Math.round(s.startSec),
      durationSec: Math.round(s.durationSec), fileRef: s.fileRef || null,
    });
  }
  return out.sort((a, b) => a.index - b.index);
}

function parseSegments(deps, raw) {
  const v = deps.parseJsonText(raw, []);
  return Array.isArray(v) ? v.filter((s) => isObj(s)
    && typeof s.fileRef === "string" && SRV_REF_RE.test(s.fileRef)) : [];
}

// participants 可為 [{id,name}]（bot 契約）或字串陣列；回 {names, list}。
function normalizeParticipants(v) {
  if (v == null) return { names: [], list: [] };
  if (!Array.isArray(v) || v.length > 200) return null;
  const list = [];
  for (const p of v) {
    if (typeof p === "string") {
      if (p.length > 100) return null;
      list.push({ id: null, name: p });
    } else if (isObj(p) && typeof p.name === "string" && p.name.length <= 100
      && (p.id == null || (typeof p.id === "string" && p.id.length <= 25))) {
      list.push({ id: p.id || null, name: p.name });
    } else return null;
  }
  return { names: list.map((p) => p.name).filter(Boolean), list };
}

function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
function isNonEmptyString(v, max) {
  return typeof v === "string" && v.length > 0 && v.length <= max;
}
function isStringArray(v, maxItem = 200, maxCount = 200) {
  return Array.isArray(v) && v.length <= maxCount
    && v.every((x) => typeof x === "string" && x.length <= maxItem);
}
function isIsoDateTime(v) {
  return typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v));
}
async function safeRun(stmt) {
  try { await stmt.run(); } catch { /* 輔助寫入失敗不擋主流程 */ }
}
function codedError(deps, request, code, message, status) {
  return deps.jsonResponse({ ok: false, error: code, message }, status, request);
}
function serverOffline(deps, request, what) {
  return codedError(deps, request, "server_offline",
    `校內伺服器目前離線，${what}暫時無法進行，請等校內伺服器恢復連線後再試。`, 503);
}

async function getMeeting(env, id) {
  return await env.DB.prepare("SELECT * FROM meetings WHERE id = ?").bind(id).first();
}

function parseDecisions(deps, raw) {
  const v = deps.parseJsonText(raw, []);
  if (Array.isArray(v)) return v.filter((d) => typeof d === "string");
  if (typeof raw === "string" && raw.trim()) {
    return raw.split("\n").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

// 對外會議物件：moderator 才看得到逐字稿（僅詳情）、錄音參照、頻道 id、
// 同意/保存期限/錯誤訊息；一般隊員一律遮罩這些欄位。
function meetingPayload(deps, m, { moderator, detail }) {
  const out = {
    id: m.id,
    title: m.title,
    meeting_date: m.meeting_date,
    category: m.category,
    attendees: deps.parseJsonText(m.attendees, []),
    content_markdown: m.content_markdown,
    action_items: deps.parseJsonText(m.action_items, []),
    created_by: m.created_by,
    created_at: m.created_at,
    source: m.source || "manual",
    status: m.status || null,
    ai_summary: m.ai_summary || null,
    decisions: parseDecisions(deps, m.decisions),
    published_at: m.published_at || null,
    recording_duration_seconds: m.recording_duration_seconds ?? null,
    has_transcript: !!(m.transcript_text && m.transcript_text.trim()),
    has_recording: !!m.recording_file_ref,
    segment_count: parseSegments(deps, m.segments_json).length,
  };
  if (moderator) {
    out.transcript_text = detail ? (m.transcript_text || null) : null;
    out.recording_file_ref = m.recording_file_ref || null;
    out.segments = detail ? parseSegments(deps, m.segments_json) : null;
    out.recording_started_at = m.recording_started_at || null;
    out.recording_ended_at = m.recording_ended_at || null;
    out.discord_channel_id = m.discord_channel_id || null;
    out.voice_channel_id = m.voice_channel_id || null;
    out.consent_announced_at = m.consent_announced_at || null;
    out.retention_days = m.retention_days ?? null;
    out.expires_at = m.expires_at || null;
    out.error_message = m.error_message || null;
    out.recording_deleted_at = m.recording_deleted_at || null;
    out.transcript_deleted_at = m.transcript_deleted_at || null;
    out.updated_at = m.updated_at || null;
  }
  return out;
}

function isPublished(m) {
  return m.status == null || m.status === "published";
}

function expiresFrom(baseIso, retentionDays) {
  const base = Date.parse(baseIso || "");
  if (!Number.isFinite(base) || !retentionDays) return null;
  return new Date(base + retentionDays * 24 * 3600_000).toISOString();
}

function mergeAttendees(deps, existingRaw, incoming) {
  const cur = deps.parseJsonText(existingRaw, []);
  const merged = [...new Set([...(Array.isArray(cur) ? cur : []), ...(incoming || [])]
    .map((s) => String(s).trim()).filter(Boolean))].slice(0, 200);
  return merged;
}

function validateActionItems(v) {
  return Array.isArray(v) && v.length <= 100
    && JSON.stringify(v).length <= 50_000
    && v.every((a) => isObj(a) && typeof a.text === "string" && a.text.length <= 500
      && (a.assignee == null || (typeof a.assignee === "string" && a.assignee.length <= 100))
      && (a.due == null || (typeof a.due === "string" && a.due.length <= 40))
      && (a.done == null || typeof a.done === "boolean"));
}
function normalizeActionItems(v) {
  return v.map((a) => ({
    text: a.text,
    ...(a.assignee ? { assignee: a.assignee } : {}),
    ...(a.due ? { due: a.due } : {}),
    done: a.done === true,
  }));
}
function validateDecisions(v) {
  if (typeof v === "string") return v.length <= 20_000;
  return isStringArray(v, 1000, 100);
}
function normalizeDecisions(v) {
  if (typeof v === "string") return v.split("\n").map((s) => s.trim()).filter(Boolean);
  return v.map((s) => s.trim()).filter(Boolean);
}

// AI 每日上限與官網 AI 助理共用額度（audit_logs 計數，台北日界）。
async function checkAiDailyLimit(env, deps, caller, request) {
  if (!deps.aiDailyLimit || !deps.taipeiDayRangeUtc) return null;
  try {
    const range = deps.taipeiDayRangeUtc(Date.now());
    const used = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM audit_logs
       WHERE action IN ('site_ai.request', 'meeting_ai.request')
         AND actor_id = ? AND created_at >= ? AND created_at < ?`)
      .bind(caller.id, range.start, range.end).first();
    if (used && used.n >= deps.aiDailyLimit) {
      return codedError(deps, request, "ai_daily_limit",
        "今天 AI 使用次數已達上限，明天再試；逐字稿與草稿仍可手動編輯。", 429);
    }
  } catch { /* audit_logs 未套用舊環境不擋 */ }
  return null;
}

// ---- 機器端點鑑權：X-Bot-Secret 或校內伺服器 HMAC（raw body 簽章）----
async function readMachineBody(request, env, deps) {
  const raw = await request.text().catch(() => "");
  let authorized = deps.isBot(request, env);
  if (!authorized && deps.verifyServerSignature) {
    const sig = await deps.verifyServerSignature(env, request, raw);
    authorized = !!(sig && sig.ok);
  }
  if (!authorized) return { error: "unauthorized" };
  let body = null;
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = null; }
  if (!isObj(body)) return { error: "bad_json" };
  return { body };
}

function chunkTranscript(text) {
  const chunks = [];
  let cur = "";
  for (const line of String(text).split("\n")) {
    if (cur && cur.length + line.length + 1 > SUMMARY_CHUNK_CHARS) {
      chunks.push(cur);
      cur = "";
    }
    // 單行超長（無換行的逐字稿）硬切，避免單一 chunk 爆上限。
    let rest = line;
    while (rest.length > SUMMARY_CHUNK_CHARS) {
      if (cur) { chunks.push(cur); cur = ""; }
      chunks.push(rest.slice(0, SUMMARY_CHUNK_CHARS));
      rest = rest.slice(SUMMARY_CHUNK_CHARS);
    }
    cur = cur ? `${cur}\n${rest}` : rest;
  }
  if (cur.trim()) chunks.push(cur);
  return chunks;
}

function summaryPrompt(meeting, chunkText, partLabel) {
  return [
    "你是 FRC 7526 的會議紀錄助理。以下是一場會議逐字稿"
      + (partLabel ? `（${partLabel}）` : "") + "，請整理成繁體中文會議紀錄，只輸出 JSON：",
    '{"summary":"摘要（條列或段落，涵蓋討論重點與結論）","decisions":["決議事項"],"action_items":[{"text":"待辦事項","assignee":"負責人（逐字稿有提到才填，否則省略）","due":"期限（有提到才填，否則省略）"}]}',
    `會議標題：${meeting.title}`,
    "規則：只根據逐字稿內容，不要編造未提及的人名、日期或決議；聽不清楚或不確定的地方在 summary 註明「（待確認）」；決議與待辦沒有就給空陣列。",
    "逐字稿：",
    chunkText,
  ].join("\n");
}

function parseSummaryJson(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return null; }
  if (!isObj(parsed) || typeof parsed.summary !== "string" || !parsed.summary.trim()) return null;
  const decisions = Array.isArray(parsed.decisions)
    ? parsed.decisions.filter((d) => typeof d === "string" && d.trim())
      .map((d) => d.trim().slice(0, 1000)).slice(0, 100)
    : [];
  const actionItems = Array.isArray(parsed.action_items)
    ? parsed.action_items.filter((a) => isObj(a) && typeof a.text === "string" && a.text.trim())
      .map((a) => ({
        text: a.text.trim().slice(0, 500),
        ...(typeof a.assignee === "string" && a.assignee.trim()
          ? { assignee: a.assignee.trim().slice(0, 100) } : {}),
        ...(typeof a.due === "string" && a.due.trim()
          ? { due: a.due.trim().slice(0, 40) } : {}),
        done: false,
      })).slice(0, 100)
    : [];
  return { summary: parsed.summary.trim().slice(0, 20_000), decisions, actionItems };
}

function dedupeStrings(list) {
  return [...new Set(list.map((s) => s.trim()).filter(Boolean))];
}

// completed 後派 meeting-register 給校內伺服器登記 meta（保存期限掃除依據）。
// 伺服器離線 enqueue 回 null：錄音參照已存 D1，不擋 completed，
// 回 registered:false，bot 重送 completed（冪等）時會再派一次補登記。
async function dispatchMeetingRegister(env, deps, meeting, participantsList) {
  const segments = parseSegments(deps, meeting.segments_json);
  const jobId = await deps.enqueueServerJob(env, "meeting-register", {
    meetingId: meeting.id,
    title: meeting.title,
    startedAt: meeting.recording_started_at || meeting.created_at,
    endedAt: meeting.recording_ended_at || null,
    durationSec: meeting.recording_duration_seconds || 0,
    participants: participantsList || [],
    fileRef: meeting.recording_file_ref || null,
    segments,
    retentionDays: meeting.retention_days || DEFAULT_RETENTION_DAYS,
    expiresAt: meeting.expires_at || null,
  }).catch(() => null);
  return !!jobId;
}

/**
 * POST /api/bot-meeting（X-Bot-Secret 或校內伺服器 HMAC）：
 * bot 事件 started|stopped|completed|failed|delete-requested。
 * meetingId 為主鍵：bot 自產 mtg_...（/meeting start）或前端 start 由
 * Worker 產生同格式 id 並排 job 給 bot，bot 回報時用同一 id 更新同一列。
 */
async function handleBotMeetingEvent(request, env, deps) {
  const { body, error: authError } = await readMachineBody(request, env, deps);
  if (authError === "unauthorized") {
    return codedError(deps, request, "unauthorized", "未授權。", 401);
  }
  if (authError) return deps.errorResponse("請求內容格式不正確。", 400, request);
  const event = body.event;
  if (!BOT_EVENTS.includes(event)) {
    return deps.errorResponse(`event 格式不正確（限 ${BOT_EVENTS.join("/")}）。`, 400, request);
  }
  const meetingId = body.meetingId;
  if (!isNonEmptyString(meetingId, 128)) {
    return deps.errorResponse("meetingId 格式不正確。", 400, request);
  }
  const existing = await getMeeting(env, meetingId);
  // 新建列只接受 mtg_ 格式（校內伺服器目錄名驗證同格式，防路徑穿越）；
  // 已存在的列（前端舊 UUID 等）照常更新，相容既有資料。
  if (!existing && !MEETING_ID_RE.test(meetingId)) {
    return deps.errorResponse("meetingId 格式不正確（需 mtg_YYYYMMDDTHHMMSS_8碼）。", 400, request);
  }
  if (existing && existing.status == null && event !== "delete-requested") {
    return codedError(deps, request, "invalid_status",
      "這是手動會議，不能由 bot 回報錄音事件。", 409);
  }
  const title = body.title != null ? String(body.title).trim().slice(0, 200) : null;
  if (body.title != null && typeof body.title !== "string") {
    return deps.errorResponse("會議標題格式不正確。", 400, request);
  }
  for (const [key, label] of [["voiceChannelId", "語音頻道"], ["textChannelId", "文字頻道"], ["guildId", "伺服器"]]) {
    if (body[key] != null && (typeof body[key] !== "string" || !DISCORD_ID_RE.test(body[key]))) {
      return deps.errorResponse(`${label} id 格式不正確。`, 400, request);
    }
  }
  const participants = normalizeParticipants(body.participants);
  if (!participants) return deps.errorResponse("參與者格式不正確（最多 200 人）。", 400, request);
  const startedByName = isObj(body.startedBy) && typeof body.startedBy.name === "string"
    ? body.startedBy.name.slice(0, 100) : null;
  const retentionDays = body.retentionDays ?? null;
  if (retentionDays != null
    && (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650)) {
    return deps.errorResponse("保存期限格式不正確（1–3650 天）。", 400, request);
  }
  const now = new Date().toISOString();
  const startedAt = isIsoDateTime(body.startedAt) ? body.startedAt : null;
  const endedAt = isIsoDateTime(body.endedAt) ? body.endedAt : null;
  const durationSec = body.durationSec != null ? Number(body.durationSec) : null;
  if (durationSec != null
    && (!Number.isFinite(durationSec) || durationSec < 0 || durationSec > 86400)) {
    return deps.errorResponse("錄音時長格式不正確。", 400, request);
  }
  const audit = (action, detail) => deps.auditLog(
    env, { id: null, name: "Discord bot" }, action, "meeting", meetingId, detail);

  // 建立會議列（started，或 started 回報遺失時 stopped/completed/failed 補建）。
  const createRow = async (status, errorMessage = null) => {
    const start = startedAt || now;
    const retention = retentionDays ?? DEFAULT_RETENTION_DAYS;
    const attendees = mergeAttendees(deps, "[]",
      [...(startedByName ? [startedByName] : []), ...participants.names]);
    await env.DB.prepare(
      `INSERT INTO meetings
         (id, title, meeting_date, category, attendees, content_markdown, action_items,
          created_by, created_at, source, status, decisions, recording_started_at,
          recording_ended_at, recording_duration_seconds, discord_channel_id,
          voice_channel_id, consent_announced_at, retention_days, expires_at,
          error_message, updated_at)
       VALUES (?, ?, ?, '', ?, '', '[]', NULL, ?, 'discord_ai', ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(meetingId, title || "Discord 會議錄音",
        deps.formatTaipeiDateTime(new Date(start)).slice(0, 10),
        JSON.stringify(attendees), now, status, start, endedAt,
        durationSec != null ? Math.round(durationSec) : null,
        body.textChannelId || null, body.voiceChannelId || null,
        // bot 契約：加入語音前已公告知情同意，startedAt 即公告時間。
        start, retention,
        isIsoDateTime(body.expiresAt) ? body.expiresAt : expiresFrom(start, retention),
        errorMessage, now).run();
    return getMeeting(env, meetingId);
  };
  // 既有列的共通欄位更新（不覆寫已填值為空、參與者合併）。
  const mergeInto = async (meeting, extraSets = [], extraBinds = []) => {
    const attendees = mergeAttendees(deps, meeting.attendees,
      [...(startedByName ? [startedByName] : []), ...participants.names]);
    await env.DB.prepare(
      `UPDATE meetings SET
         title = COALESCE(?, title),
         attendees = ?,
         discord_channel_id = COALESCE(?, discord_channel_id),
         voice_channel_id = COALESCE(?, voice_channel_id),
         recording_started_at = COALESCE(recording_started_at, ?),
         consent_announced_at = COALESCE(consent_announced_at, ?),
         retention_days = COALESCE(?, retention_days),
         expires_at = COALESCE(?, expires_at),
         ${extraSets.length ? `${extraSets.join(", ")},` : ""}
         updated_at = ?
       WHERE id = ?`)
      .bind(title || null, JSON.stringify(attendees),
        body.textChannelId || null, body.voiceChannelId || null,
        startedAt, startedAt, retentionDays,
        isIsoDateTime(body.expiresAt) ? body.expiresAt : null,
        ...extraBinds, now, meetingId).run();
    return getMeeting(env, meetingId);
  };

  if (event === "started") {
    if (!existing) {
      const meeting = await createRow("recording");
      await audit("meeting_ai.bot_started", { title: meeting.title, created: true });
      return deps.jsonResponse(
        { ok: true, meetingId, status: "recording", created: true }, 201, request);
    }
    if (["draft", "published", "summarizing"].includes(existing.status)) {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${existing.status}）不能回報錄音開始。`, 409);
    }
    // 前端 start 已建列（recording）或重送：更新欄位，狀態不倒退。
    const meeting = await mergeInto(existing,
      existing.status === "failed"
        ? ["status = 'recording'", "error_message = NULL"] : []);
    await audit("meeting_ai.bot_started", { title: meeting.title, created: false });
    return deps.jsonResponse(
      { ok: true, meetingId, status: meeting.status, created: false }, 200, request);
  }

  if (event === "stopped") {
    const meeting = existing || await createRow("recording");
    if (["draft", "published", "summarizing"].includes(meeting.status)) {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${meeting.status}）不能回報錄音停止。`, 409);
    }
    const updated = await mergeInto(meeting,
      ["recording_ended_at = COALESCE(?, recording_ended_at)",
        "recording_duration_seconds = COALESCE(?, recording_duration_seconds)"],
      [endedAt || now, durationSec != null ? Math.round(durationSec) : null]);
    await audit("meeting_ai.bot_stopped", { durationSec });
    // 狀態維持 recording，等 completed（上傳完成）才轉 recorded。
    return deps.jsonResponse(
      { ok: true, meetingId, status: updated.status }, 200, request);
  }

  if (event === "completed") {
    const fileRef = body.fileRef;
    if (typeof fileRef !== "string" || !SRV_REF_RE.test(fileRef)) {
      return deps.errorResponse("錄音檔參照格式不正確（需 srv:<fileId>）。", 400, request);
    }
    const segments = body.segments == null ? [] : normalizeSegments(body.segments);
    if (!segments) return deps.errorResponse("轉錄分段格式不正確。", 400, request);
    const meeting = existing || await createRow("recording");
    if (meeting.recording_file_ref === fileRef
      && ["recorded", "transcribing", "transcribed", "draft", "published"].includes(meeting.status)) {
      // 冪等重送：補派 register（上次可能因伺服器離線未登記），狀態不倒退。
      const registered = await dispatchMeetingRegister(env, deps, meeting, participants.list);
      return deps.jsonResponse(
        { ok: true, meetingId, status: meeting.status, duplicate: true, registered },
        200, request);
    }
    if (!["recording", "failed"].includes(meeting.status)) {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${meeting.status || "手動會議"}）不能回報錄音完成。`, 409);
    }
    const end = endedAt || now;
    const updated = await mergeInto(meeting,
      ["status = 'recorded'", "recording_file_ref = ?", "segments_json = ?",
        "recording_ended_at = ?",
        "recording_duration_seconds = COALESCE(?, recording_duration_seconds)",
        "error_message = NULL", "recording_deleted_at = NULL",
        "expires_at = COALESCE(?, expires_at)"],
      [fileRef, segments.length ? JSON.stringify(segments) : null, end,
        durationSec != null ? Math.round(durationSec) : null,
        expiresFrom(end, retentionDays ?? meeting.retention_days)]);
    const registered = await dispatchMeetingRegister(env, deps, updated, participants.list);
    await audit("meeting_ai.recording_complete",
      { durationSec, segments: segments.length, registered, via: "bot-meeting" });
    return deps.jsonResponse(
      { ok: true, meetingId, status: "recorded", segments: segments.length, registered },
      200, request);
  }

  if (event === "failed") {
    const errorMessage = String(body.error || "錄音/上傳處理失敗，請查看 bot 紀錄。")
      .slice(0, 500);
    if (!existing) {
      await createRow("failed", errorMessage);
      await audit("meeting_ai.bot_failed", { error: errorMessage, created: true });
      return deps.jsonResponse(
        { ok: true, meetingId, status: "failed", created: true }, 201, request);
    }
    if (["draft", "published", "summarizing", "transcribed"].includes(existing.status)) {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${existing.status}）不能由 bot 回報失敗。`, 409);
    }
    await mergeInto(existing,
      ["status = 'failed'", "error_message = ?",
        "recording_ended_at = COALESCE(?, recording_ended_at)"],
      [errorMessage, endedAt]);
    await audit("meeting_ai.bot_failed", { error: errorMessage });
    return deps.jsonResponse({ ok: true, meetingId, status: "failed" }, 200, request);
  }

  // event === "delete-requested"：派 meeting-delete 給校內伺服器刪錄音+分段，
  // 派工成功才清 D1 參照（離線回 503 保留參照，bot 明示未刪除、可重試）。
  const fileRefs = existing
    ? [existing.recording_file_ref,
        ...parseSegments(deps, existing.segments_json).map((s) => s.fileRef)]
        .filter((r) => typeof r === "string" && SRV_REF_RE.test(r))
    : [];
  const jobId = await deps.enqueueServerJob(env, "meeting-delete",
    { meetingId, fileRefs }).catch(() => null);
  if (!jobId) return serverOffline(deps, request, "刪除錄音檔");
  if (existing) {
    await env.DB.prepare(
      `UPDATE meetings SET recording_file_ref = NULL, segments_json = NULL,
         recording_deleted_at = ?, updated_at = ? WHERE id = ?`)
      .bind(now, now, meetingId).run();
  }
  await audit("meeting_ai.bot_delete_requested",
    { fileRefs: fileRefs.length, existed: !!existing });
  return deps.jsonResponse(
    { ok: true, meetingId, dispatched: true, existed: !!existing }, 200, request);
}

/**
 * POST /api/bot-meeting/poll|ack（X-Bot-Secret）：
 * bot 領取前端 start/stop 排的 meeting-record-start/stop job（server_jobs）。
 * 校內伺服器 poll 已排除此二型別，不會互相搶 job。ack 回報執行結果。
 */
async function handleBotMeetingJob(request, env, deps, isAck) {
  const { body, error: authError } = await readMachineBody(request, env, deps);
  if (authError === "unauthorized") {
    return codedError(deps, request, "unauthorized", "未授權。", 401);
  }
  if (authError) return deps.errorResponse("請求內容格式不正確。", 400, request);
  const now = new Date().toISOString();
  if (isAck) {
    const jobId = body.jobId;
    if (!isNonEmptyString(jobId, 64)) {
      return deps.errorResponse("jobId 格式不正確。", 400, request);
    }
    const row = await env.DB.prepare(
      `SELECT id, type, status FROM server_jobs
       WHERE id = ? AND type IN ('meeting-record-start', 'meeting-record-stop')`)
      .bind(jobId).first();
    if (!row) return deps.errorResponse("找不到這筆錄音指令。", 404, request);
    if (row.status === "done" || row.status === "failed") {
      return deps.jsonResponse({ ok: true, duplicate: true }, 200, request);
    }
    await env.DB.prepare(
      `UPDATE server_jobs SET status = ?, error = ?, completed_at = ?,
         payload_json = '{}' WHERE id = ?`)
      .bind(body.ok === true ? "done" : "failed",
        body.ok === true ? null : String(body.error || "bot 執行失敗").slice(0, 500),
        now, jobId).run();
    return deps.jsonResponse({ ok: true }, 200, request);
  }
  const row = await env.DB.prepare(
    `SELECT id, type, payload_json FROM server_jobs
     WHERE status = 'pending' AND expires_at > ?
       AND type IN ('meeting-record-start', 'meeting-record-stop')
     ORDER BY created_at ASC LIMIT 1`).bind(now).first();
  if (!row) return deps.jsonResponse({ ok: true, job: null }, 200, request);
  const claim = await env.DB.prepare(
    "UPDATE server_jobs SET status = 'claimed', claimed_at = ? WHERE id = ? AND status = 'pending'")
    .bind(now, row.id).run();
  if (!claim.meta || claim.meta.changes === 0) {
    return deps.jsonResponse({ ok: true, job: null }, 200, request);
  }
  let payload = null;
  try { payload = JSON.parse(row.payload_json); } catch { /* 忽略 */ }
  return deps.jsonResponse(
    { ok: true, job: { id: row.id, type: row.type, payload } }, 200, request);
}

/**
 * 會議 AI 路由分派（在 index.js 全域鑑權閘門前呼叫，各路由自行把關）。
 * 回傳 Response 或 null（非本模組路徑）。
 */
export async function handleMeetingAiRoutes(request, env, path, url, deps) {
  const method = request.method;
  // ---- bot 契約端點：事件回報 + 領取前端排的錄音指令 job ----
  if (path === "/api/bot-meeting" && method === "POST") {
    return handleBotMeetingEvent(request, env, deps);
  }
  if ((path === "/api/bot-meeting/poll" || path === "/api/bot-meeting/ack")
    && method === "POST") {
    return handleBotMeetingJob(request, env, deps, path.endsWith("/ack"));
  }
  const idMatch = path.match(/^\/api\/meetings\/([^/]+)(\/.*)?$/);
  const isList = path === "/api/meetings" && method === "GET";
  const isStart = path === "/api/meetings/ai/start" && method === "POST";
  if (!isList && !isStart && !idMatch) return null;
  const meetingId = idMatch ? decodeURIComponent(idMatch[1]) : null;
  const sub = idMatch ? (idMatch[2] || "") : "";
  const isDetail = !!idMatch && sub === "" && method === "GET";
  const isPatch = !!idMatch && (sub === "" || sub === "/ai/draft") && method === "PATCH";
  const aiAction = sub.match(/^\/ai\/(stop|transcribe|summarize|publish)$/);
  const botAction = sub.match(/^\/ai\/bot\/(recording-complete|transcript-chunk|status)$/);
  const deleteKind = sub.match(/^\/(?:ai\/)?(recording|transcript)$/);
  if (!isList && !isStart && !isDetail && !isPatch
    && !(aiAction && method === "POST")
    && !(botAction && method === "POST")
    && !(deleteKind && method === "DELETE")) {
    return null; // 其餘 /api/meetings*（手動新增/PUT/DELETE 整場）走 index.js 既有路由
  }

  // ---- 列表：隊員只看已發布，幹部看全部；逐字稿全文永不進列表 ----
  if (isList) {
    const { error, caller } = await deps.requireCaller(request, env);
    if (error) return error;
    const moderator = caller.role === "admin" || (await deps.isOfficer(env, caller.id));
    const rows = moderator
      ? await env.DB.prepare(
        "SELECT * FROM meetings ORDER BY meeting_date DESC, created_at DESC LIMIT 200").all()
      : await env.DB.prepare(
        `SELECT * FROM meetings WHERE status IS NULL OR status = 'published'
         ORDER BY meeting_date DESC, created_at DESC LIMIT 200`).all();
    return deps.jsonResponse({
      ok: true,
      meetings: rows.results.map((m) => meetingPayload(deps, m, { moderator, detail: false })),
    }, 200, request);
  }

  // ---- 詳情：未發布僅幹部；逐字稿僅幹部/admin ----
  if (isDetail) {
    const { error, caller } = await deps.requireCaller(request, env);
    if (error) return error;
    const moderator = caller.role === "admin" || (await deps.isOfficer(env, caller.id));
    const meeting = await getMeeting(env, meetingId);
    if (!meeting || (!moderator && !isPublished(meeting))) {
      return deps.errorResponse("找不到這場集會。", 404, request);
    }
    return deps.jsonResponse({
      ok: true,
      meeting: meetingPayload(deps, meeting, { moderator, detail: true }),
    }, 200, request);
  }

  // ---- 開始 AI 會議錄音（幹部/admin）----
  if (isStart) {
    const { error, caller } = await deps.requireModerator(request, env);
    if (error) return error;
    const body = await deps.readJson(request);
    if (!isObj(body)) return deps.errorResponse("缺少會議內容。", 400, request);
    const title = typeof body.title === "string" && body.title.trim()
      ? body.title.trim() : "Discord 會議錄音";
    if (title.length > 200) return deps.errorResponse("會議標題過長（最多 200 字）。", 400, request);
    if (body.category != null && (typeof body.category !== "string" || body.category.length > 64)) {
      return deps.errorResponse("集會分類格式不正確。", 400, request);
    }
    if (body.attendees != null && !isStringArray(body.attendees)) {
      return deps.errorResponse("出席者格式不正確（最多 200 人）。", 400, request);
    }
    for (const [key, label] of [["voiceChannelId", "語音頻道"], ["discordChannelId", "Discord 頻道"], ["textChannelId", "文字頻道"]]) {
      if (body[key] != null && body[key] !== ""
        && (typeof body[key] !== "string" || !DISCORD_ID_RE.test(body[key]))) {
        return deps.errorResponse(`${label} id 格式不正確。`, 400, request);
      }
    }
    const retentionDays = body.retentionDays ?? body.retention_days ?? DEFAULT_RETENTION_DAYS;
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
      return deps.errorResponse("保存期限格式不正確（1–3650 天）。", 400, request);
    }
    // 錄音前必須已在頻道公告並取得與會者同意（隱私底線，不可跳過）。
    if (body.consentAnnounced !== true && !isIsoDateTime(body.consentAnnouncedAt)) {
      return codedError(deps, request, "consent_required",
        "開始錄音前請先在語音頻道公告錄音並取得與會者同意，再勾選確認。", 400);
    }
    const state = await deps.readServerState(env);
    if (!state.online) return serverOffline(deps, request, "會議錄音");
    const voiceChannelId = body.voiceChannelId || null;
    if (voiceChannelId) {
      const active = await env.DB.prepare(
        "SELECT id FROM meetings WHERE status = 'recording' AND voice_channel_id = ? LIMIT 1")
        .bind(voiceChannelId).first();
      if (active) {
        return codedError(deps, request, "already_recording",
          "這個語音頻道已有進行中的會議錄音，請先停止該場錄音。", 409);
      }
    }
    const now = new Date().toISOString();
    // 與 bot 自產 id 同格式（mtg_...）：校內伺服器 meeting-register/delete
    // 以此驗證目錄名，bot 回報 /api/bot-meeting 也用同一 id 對上本列。
    const id = makeMeetingId();
    const consentAt = isIsoDateTime(body.consentAnnouncedAt) ? body.consentAnnouncedAt : now;
    await env.DB.prepare(
      `INSERT INTO meetings
         (id, title, meeting_date, category, attendees, content_markdown, action_items,
          created_by, created_at, source, status, decisions, recording_started_at,
          discord_channel_id, voice_channel_id, consent_announced_at,
          retention_days, expires_at, updated_at)
       VALUES (?, ?, ?, ?, ?, '', '[]', ?, ?, 'discord_ai', 'recording', '[]', ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, title, deps.formatTaipeiDateTime(new Date()).slice(0, 10),
        body.category || "", JSON.stringify(body.attendees || []), caller.id, now, now,
        body.discordChannelId || null, voiceChannelId, consentAt,
        retentionDays, expiresFrom(now, retentionDays), now).run();
    // 排錄音指令給 bot（bot 以 /api/bot-meeting/poll 領取，校內伺服器
    // poll 排除此型別）；bot 公告同意、加入語音後以同一 meetingId 回報
    // /api/bot-meeting started/completed。voiceChannelId 未填時 bot 用
    // 其 MEETING_VOICE_CHANNEL_ID 設定，皆無則回報 failed 明確失敗。
    const jobId = await deps.enqueueServerJob(env, "meeting-record-start", {
      meetingId: id, title, voiceChannelId,
      textChannelId: body.discordChannelId || body.textChannelId || null,
      discordChannelId: body.discordChannelId || body.textChannelId || null,
      retentionDays, consentAnnouncedAt: consentAt, requestedBy: caller.id,
    }).catch(() => null);
    await deps.auditLog(env, caller, "meeting_ai.start", "meeting", id,
      { title, voiceChannelId, retentionDays, dispatched: !!jobId });
    const meeting = await getMeeting(env, id);
    return deps.jsonResponse({
      ok: true, id, meetingId: id, dispatched: !!jobId,
      meeting: meetingPayload(deps, meeting, { moderator: true, detail: true }),
    }, 201, request);
  }

  // ---- 機器端點（bot / 校內伺服器）----
  if (botAction) {
    const { body, error: authError } = await readMachineBody(request, env, deps);
    if (authError === "unauthorized") {
      return codedError(deps, request, "unauthorized", "未授權。", 401);
    }
    if (authError) return deps.errorResponse("請求內容格式不正確。", 400, request);
    const meeting = await getMeeting(env, meetingId);
    if (!meeting) return deps.errorResponse("找不到這場集會。", 404, request);
    const now = new Date().toISOString();
    const action = botAction[1];

    if (action === "recording-complete") {
      const ref = body.recordingFileRef || body.fileRef;
      if (typeof ref !== "string" || !SRV_REF_RE.test(ref)) {
        return deps.errorResponse("錄音檔參照格式不正確（需 srv:<fileId>）。", 400, request);
      }
      if (body.durationSeconds != null
        && (!Number.isFinite(body.durationSeconds)
          || body.durationSeconds < 0 || body.durationSeconds > 86400)) {
        return deps.errorResponse("錄音時長格式不正確。", 400, request);
      }
      if (body.attendees != null && !isStringArray(body.attendees)) {
        return deps.errorResponse("參與者格式不正確（最多 200 人）。", 400, request);
      }
      const segments = body.segments == null ? null : normalizeSegments(body.segments);
      if (body.segments != null && !segments) {
        return deps.errorResponse("轉錄分段格式不正確。", 400, request);
      }
      if (meeting.status === "recorded" && meeting.recording_file_ref === ref) {
        const registered = await dispatchMeetingRegister(env, deps, meeting, []);
        return deps.jsonResponse(
          { ok: true, duplicate: true, status: meeting.status, registered }, 200, request);
      }
      if (!["recording", "failed"].includes(meeting.status)) {
        return codedError(deps, request, "invalid_status",
          `目前狀態（${meeting.status || "手動會議"}）不能回報錄音完成。`, 409);
      }
      const endedAt = isIsoDateTime(body.recordingEndedAt) ? body.recordingEndedAt : now;
      const attendees = mergeAttendees(deps, meeting.attendees, body.attendees);
      await env.DB.prepare(
        `UPDATE meetings SET status = 'recorded', recording_file_ref = ?,
           segments_json = COALESCE(?, segments_json),
           recording_duration_seconds = COALESCE(?, recording_duration_seconds),
           recording_ended_at = ?, attendees = ?, error_message = NULL,
           recording_deleted_at = NULL,
           expires_at = COALESCE(?, expires_at), updated_at = ?
         WHERE id = ?`)
        .bind(ref,
          segments && segments.length ? JSON.stringify(segments) : null,
          body.durationSeconds != null ? Math.round(body.durationSeconds) : null,
          endedAt, JSON.stringify(attendees),
          expiresFrom(endedAt, meeting.retention_days), now, meetingId).run();
      const updated = await getMeeting(env, meetingId);
      const registered = await dispatchMeetingRegister(env, deps, updated, []);
      await deps.auditLog(env, { id: null, name: "Discord bot" },
        "meeting_ai.recording_complete", "meeting", meetingId,
        { durationSeconds: body.durationSeconds ?? null, attendees: attendees.length, registered });
      return deps.jsonResponse({ ok: true, status: "recorded", registered }, 200, request);
    }

    if (action === "transcript-chunk") {
      const seq = body.seq;
      if (!Number.isInteger(seq) || seq < 1) {
        return deps.errorResponse("逐字稿分段序號格式不正確（seq 從 1 開始）。", 400, request);
      }
      if (!isNonEmptyString(body.text, TRANSCRIPT_CHUNK_MAX_CHARS)) {
        return deps.errorResponse(`逐字稿分段內容格式不正確（每段最多 ${TRANSCRIPT_CHUNK_MAX_CHARS} 字）。`, 400, request);
      }
      if (body.speaker != null && (typeof body.speaker !== "string" || body.speaker.length > 100)) {
        return deps.errorResponse("發言者格式不正確。", 400, request);
      }
      if (!["recording", "recorded", "transcribing", "transcribed", "failed"].includes(meeting.status)) {
        return codedError(deps, request, "invalid_status",
          `目前狀態（${meeting.status || "手動會議"}）不能上傳逐字稿分段。`, 409);
      }
      const lastSeq = meeting.transcript_last_seq || 0;
      if (seq <= lastSeq) {
        return deps.jsonResponse({ ok: true, duplicate: true, lastSeq }, 200, request);
      }
      if (seq !== lastSeq + 1) {
        return deps.jsonResponse({
          ok: false, error: "chunk_out_of_order",
          message: `逐字稿分段序號不連續，預期 seq=${lastSeq + 1}。`,
          expectedSeq: lastSeq + 1,
        }, 409, request);
      }
      const stamp = Number.isFinite(body.startSec)
        ? `[${String(Math.floor(body.startSec / 60)).padStart(2, "0")}:${String(Math.floor(body.startSec % 60)).padStart(2, "0")}] `
        : "";
      const line = `${stamp}${body.speaker ? `${body.speaker}：` : ""}${body.text.trim()}`;
      const nextText = meeting.transcript_text ? `${meeting.transcript_text}\n${line}` : line;
      if (nextText.length > TRANSCRIPT_MAX_CHARS) {
        return codedError(deps, request, "transcript_too_large",
          `逐字稿超過上限（${TRANSCRIPT_MAX_CHARS} 字），請分場次處理。`, 413);
      }
      const final = body.final === true;
      const nextStatus = final ? "transcribed" : "transcribing";
      await env.DB.prepare(
        `UPDATE meetings SET transcript_text = ?, transcript_last_seq = ?,
           transcript_deleted_at = NULL, status = ?, error_message = NULL, updated_at = ?
         WHERE id = ?`)
        .bind(nextText, seq, nextStatus, now, meetingId).run();
      if (final) {
        await deps.auditLog(env, { id: null, name: "Discord bot" },
          "meeting_ai.transcript_complete", "meeting", meetingId,
          { chunks: seq, chars: nextText.length });
      }
      return deps.jsonResponse({ ok: true, lastSeq: seq, status: nextStatus }, 200, request);
    }

    // action === "status"
    if (!BOT_STATUSES.includes(body.status)) {
      return deps.errorResponse(`狀態格式不正確（限 ${BOT_STATUSES.join("/")}）。`, 400, request);
    }
    if (["draft", "published", "summarizing"].includes(meeting.status)) {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${meeting.status}）不能由 bot 更新。`, 409);
    }
    if (body.attendees != null && !isStringArray(body.attendees)) {
      return deps.errorResponse("參與者格式不正確（最多 200 人）。", 400, request);
    }
    for (const [key, label] of [["voiceChannelId", "語音頻道"], ["discordChannelId", "Discord 頻道"]]) {
      if (body[key] != null && (typeof body[key] !== "string" || !DISCORD_ID_RE.test(body[key]))) {
        return deps.errorResponse(`${label} id 格式不正確。`, 400, request);
      }
    }
    const attendees = body.attendees
      ? mergeAttendees(deps, meeting.attendees, body.attendees) : null;
    await env.DB.prepare(
      `UPDATE meetings SET status = ?,
         error_message = ?,
         consent_announced_at = COALESCE(?, consent_announced_at),
         recording_started_at = COALESCE(?, recording_started_at),
         recording_ended_at = COALESCE(?, recording_ended_at),
         voice_channel_id = COALESCE(?, voice_channel_id),
         discord_channel_id = COALESCE(?, discord_channel_id),
         attendees = COALESCE(?, attendees), updated_at = ?
       WHERE id = ?`)
      .bind(body.status,
        body.status === "failed"
          ? String(body.errorMessage || "錄音/轉錄處理失敗，請查看 bot 紀錄。").slice(0, 500)
          : null,
        isIsoDateTime(body.consentAnnouncedAt) ? body.consentAnnouncedAt : null,
        isIsoDateTime(body.recordingStartedAt) ? body.recordingStartedAt : null,
        isIsoDateTime(body.recordingEndedAt) ? body.recordingEndedAt : null,
        body.voiceChannelId || null, body.discordChannelId || null,
        attendees ? JSON.stringify(attendees) : null, now, meetingId).run();
    await deps.auditLog(env, { id: null, name: "Discord bot" },
      "meeting_ai.bot_status", "meeting", meetingId, { status: body.status });
    return deps.jsonResponse({ ok: true, status: body.status }, 200, request);
  }

  // 以下皆幹部/admin 操作。
  const { error, caller } = await deps.requireModerator(request, env);
  if (error) return error;
  const meeting = await getMeeting(env, meetingId);
  if (!meeting) return deps.errorResponse("找不到這場集會。", 404, request);
  const now = new Date().toISOString();

  // ---- 編輯草稿 / 保存期限（PATCH）----
  if (isPatch) {
    const body = await deps.readJson(request);
    if (!isObj(body)) return deps.errorResponse("缺少要編輯的內容。", 400, request);
    const sets = [];
    const binds = [];
    const put = (col, val) => { sets.push(`${col} = ?`); binds.push(val); };
    const title = body.title;
    if (title !== undefined) {
      if (!isNonEmptyString(title, 200)) return deps.errorResponse("會議標題格式不正確。", 400, request);
      put("title", title.trim());
    }
    const meetingDate = body.meetingDate ?? body.meeting_date;
    if (meetingDate != null) {
      if (!isNonEmptyString(meetingDate, 128)) return deps.errorResponse("會議日期格式不正確。", 400, request);
      put("meeting_date", meetingDate);
    }
    if (body.category !== undefined) {
      if (body.category !== null
        && (typeof body.category !== "string" || body.category.length > 64)) {
        return deps.errorResponse("集會分類格式不正確。", 400, request);
      }
      put("category", body.category || "");
    }
    if (body.attendees !== undefined) {
      if (!isStringArray(body.attendees)) return deps.errorResponse("出席者格式不正確（最多 200 人）。", 400, request);
      put("attendees", JSON.stringify(body.attendees));
    }
    const contentMarkdown = body.contentMarkdown ?? body.content_markdown;
    if (contentMarkdown !== undefined) {
      if (contentMarkdown !== null
        && (typeof contentMarkdown !== "string" || contentMarkdown.length > 50_000)) {
        return deps.errorResponse("會議紀錄過長（最多 50000 字）。", 400, request);
      }
      put("content_markdown", contentMarkdown || "");
    }
    const aiSummary = body.aiSummary ?? body.ai_summary;
    if (aiSummary !== undefined) {
      if (aiSummary !== null && (typeof aiSummary !== "string" || aiSummary.length > 20_000)) {
        return deps.errorResponse("摘要格式不正確（最多 20000 字）。", 400, request);
      }
      put("ai_summary", aiSummary);
    }
    if (body.decisions !== undefined) {
      if (!validateDecisions(body.decisions)) return deps.errorResponse("決議格式不正確。", 400, request);
      put("decisions", JSON.stringify(normalizeDecisions(body.decisions)));
    }
    const actionItems = body.actionItems ?? body.action_items;
    if (actionItems !== undefined) {
      if (!validateActionItems(actionItems)) return deps.errorResponse("待辦事項格式不正確（最多 100 項）。", 400, request);
      put("action_items", JSON.stringify(normalizeActionItems(actionItems)));
    }
    const retentionDays = body.retentionDays ?? body.retention_days;
    if (retentionDays !== undefined) {
      if (retentionDays !== null
        && (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650)) {
        return deps.errorResponse("保存期限格式不正確（1–3650 天，或 null 取消期限）。", 400, request);
      }
      put("retention_days", retentionDays);
      // 依錄音結束（或建立）時間重算到期；取消期限同時清 expires_at。
      put("expires_at", retentionDays === null ? null
        : expiresFrom(meeting.recording_ended_at || meeting.created_at, retentionDays));
    }
    const expiresAt = body.expiresAt ?? body.expires_at;
    if (expiresAt !== undefined) {
      if (expiresAt !== null && !isIsoDateTime(expiresAt)) {
        return deps.errorResponse("保存到期時間格式不正確。", 400, request);
      }
      put("expires_at", expiresAt);
    }
    if (sets.length === 0) return deps.errorResponse("沒有可編輯的欄位。", 400, request);
    sets.push("updated_at = ?");
    binds.push(now, meetingId);
    await env.DB.prepare(`UPDATE meetings SET ${sets.join(", ")} WHERE id = ?`)
      .bind(...binds).run();
    await deps.auditLog(env, caller, "meeting_ai.draft_edit", "meeting", meetingId,
      { fields: sets.map((s) => s.split(" ")[0]).join(",") });
    const updated = await getMeeting(env, meetingId);
    return deps.jsonResponse({
      ok: true,
      meeting: meetingPayload(deps, updated, { moderator: true, detail: true }),
    }, 200, request);
  }

  // ---- 刪除錄音 / 逐字稿 ----
  if (deleteKind) {
    const kind = deleteKind[1];
    if (kind === "transcript") {
      if (!meeting.transcript_text) {
        return deps.jsonResponse({ ok: true, alreadyDeleted: true }, 200, request);
      }
      await env.DB.prepare(
        `UPDATE meetings SET transcript_text = NULL, transcript_last_seq = 0,
           transcript_deleted_at = ?, updated_at = ? WHERE id = ?`)
        .bind(now, now, meetingId).run();
      await deps.auditLog(env, caller, "meeting_ai.transcript_delete", "meeting", meetingId, {});
      return deps.jsonResponse({ ok: true }, 200, request);
    }
    // recording：完整錄音 + 轉錄分段一併刪；先刪校內檔案成功才清參照，
    // 避免孤兒檔案無人能刪；?force=1 只清參照（人工處置）。
    const segmentRefs = parseSegments(deps, meeting.segments_json)
      .map((s) => s.fileRef);
    if (!meeting.recording_file_ref && segmentRefs.length === 0) {
      return deps.jsonResponse({ ok: true, alreadyDeleted: true }, 200, request);
    }
    const force = url.searchParams.get("force") === "1";
    let fileDeleted = false;
    let segmentsDeleted = 0;
    if (!force) {
      const state = await deps.readServerState(env);
      if (!state.online) return serverOffline(deps, request, "刪除錄音檔");
      if (meeting.recording_file_ref) {
        fileDeleted = await deps.deleteServerFile(
          env, meeting.recording_file_ref.replace(/^srv:/, ""), caller.id);
        if (!fileDeleted) {
          return codedError(deps, request, "file_delete_failed",
            "校內伺服器刪除錄音檔失敗，參照已保留，請稍後再試（或加 ?force=1 只清參照）。", 502);
        }
      }
      for (const ref of segmentRefs) {
        if (await deps.deleteServerFile(env, ref.slice(4), caller.id)) {
          segmentsDeleted += 1;
        }
      }
      if (segmentsDeleted < segmentRefs.length) {
        return codedError(deps, request, "file_delete_failed",
          "校內伺服器刪除部分轉錄分段失敗，參照已保留，請稍後再試（或加 ?force=1 只清參照）。", 502);
      }
    }
    await env.DB.prepare(
      `UPDATE meetings SET recording_file_ref = NULL, segments_json = NULL,
         recording_deleted_at = ?, updated_at = ? WHERE id = ?`)
      .bind(now, now, meetingId).run();
    await deps.auditLog(env, caller, "meeting_ai.recording_delete", "meeting", meetingId,
      { fileDeleted, segmentsDeleted, force });
    return deps.jsonResponse(
      { ok: true, fileDeleted, segmentsDeleted, force }, 200, request);
  }

  const action = aiAction[1];

  // ---- 停止錄音（幹部）----
  if (action === "stop") {
    if (meeting.status !== "recording") {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${meeting.status || "手動會議"}）不是錄音中，無法停止。`, 409);
    }
    await env.DB.prepare(
      "UPDATE meetings SET recording_ended_at = COALESCE(recording_ended_at, ?), updated_at = ? WHERE id = ?")
      .bind(now, now, meetingId).run();
    const state = await deps.readServerState(env);
    let jobId = null;
    if (state.online) {
      jobId = await deps.enqueueServerJob(env, "meeting-record-stop",
        { meetingId, requestedBy: caller.id }).catch(() => null);
    }
    await deps.auditLog(env, caller, "meeting_ai.stop", "meeting", meetingId,
      { dispatched: !!jobId, serverOnline: state.online });
    // 狀態維持 recording，等 bot 回報 recording-complete 才轉 recorded；
    // 伺服器離線時明確警告（錄音可能仍在進行，需到 Discord 手動停止）。
    return deps.jsonResponse({
      ok: true, status: "recording", dispatched: !!jobId,
      ...(state.online ? {} : {
        warning: "server_offline",
        message: "校內伺服器目前離線，停止指令未送出，錄音可能仍在進行，請到 Discord 語音頻道手動停止；伺服器恢復後 bot 會回報錄音完成。",
      }),
    }, 200, request);
  }

  // ---- 轉錄（幹部自己的 Groq/OpenAI Whisper 金鑰）----
  if (action === "transcribe") {
    if (!meeting.recording_file_ref || !SRV_REF_RE.test(meeting.recording_file_ref)) {
      return codedError(deps, request, "no_recording",
        "這場會議沒有錄音檔參照，無法轉錄（錄音可能尚未完成或已被刪除）。", 409);
    }
    if (!["recorded", "transcribed", "failed", "draft"].includes(meeting.status)) {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${meeting.status || "手動會議"}）不能開始轉錄。`, 409);
    }
    const settings = await deps.getOfficerAiSettings(env, caller.id);
    if (!settings) {
      return codedError(deps, request, "no_key",
        "你尚未設定自己的 AI 金鑰。轉錄需要 Groq 或 OpenAI 金鑰，請到「我的 AI 設定」填入你自己的金鑰；或請 bot 直接上傳逐字稿分段。", 503);
    }
    const whisper = WHISPER_PROVIDERS[settings.provider];
    if (!whisper) {
      return codedError(deps, request, "unsupported_provider",
        `你目前的 AI 供應商（${settings.provider}）不提供 Whisper 相容轉錄端點，無法用這組金鑰轉錄。請改用 Groq（免費額度）或 OpenAI 金鑰轉錄，或請 bot 在校內伺服器轉錄後上傳逐字稿分段；摘要仍可用目前的金鑰。`, 400);
    }
    const limitError = await checkAiDailyLimit(env, deps, caller, request);
    if (limitError) return limitError;
    const state = await deps.readServerState(env);
    if (!state.online) return serverOffline(deps, request, "讀取錄音檔轉錄");
    const body = await deps.readJson(request).catch(() => null);
    const model = body && isNonEmptyString(body.model, 64) ? body.model.trim() : whisper.model;
    const apiKey = await deps.decryptCode(env, settings.api_key_enc);
    if (!apiKey) {
      return codedError(deps, request, "no_key",
        "你的 AI 金鑰無法讀取，請在「我的 AI 設定」重新填入金鑰。", 503);
    }
    const prevStatus = meeting.status;
    await env.DB.prepare(
      "UPDATE meetings SET status = 'transcribing', error_message = NULL, updated_at = ? WHERE id = ?")
      .bind(now, meetingId).run();
    await deps.auditLog(env, caller, "meeting_ai.request", "meeting", meetingId,
      { kind: "transcribe", provider: settings.provider, model });
    const fail = async (code, message, status) => {
      await safeRun(env.DB.prepare(
        "UPDATE meetings SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?")
        .bind(message.slice(0, 500), new Date().toISOString(), meetingId));
      return codedError(deps, request, code, message, status);
    };
    // 有轉錄分段（bot 切段）時逐段 Whisper 再合併（每段加 [mm:ss] 時間標記），
    // 完整錄音再長也不受 Whisper 25MB 上限；無分段才讀完整檔（>24MB 回 413）。
    const segments = parseSegments(deps, meeting.segments_json)
      .sort((a, b) => a.index - b.index);
    const sources = segments.length
      ? segments.map((seg) => ({
          fileRef: seg.fileRef, startSec: seg.startSec || 0,
          label: `第 ${seg.index + 1} 段`,
          fileName: `${meeting.title}-seg${seg.index + 1}.mp3`, fileType: "audio/mpeg",
        }))
      : [{
          fileRef: meeting.recording_file_ref, startSec: 0, label: "完整錄音",
          fileName: `${meeting.title}.webm`, fileType: "audio/webm",
        }];
    const restorePrev = async () => safeRun(env.DB.prepare(
      "UPDATE meetings SET status = ?, updated_at = ? WHERE id = ?")
      .bind(prevStatus, new Date().toISOString(), meetingId));
    const parts = [];
    for (const src of sources) {
      let audioRes;
      try {
        const downloadUrl = await deps.signedServerFileUrl(
          env, src.fileRef.slice(4), src.fileName, src.fileType, caller.id);
        if (!downloadUrl) { await restorePrev(); return serverOffline(deps, request, "讀取錄音檔轉錄"); }
        audioRes = await fetch(downloadUrl, { signal: AbortSignal.timeout(55_000) });
      } catch {
        // 讀檔失敗不算轉錄失敗：還原狀態讓幹部可重試。
        await restorePrev();
        return codedError(deps, request, "recording_fetch_failed",
          `從校內伺服器讀取錄音檔（${src.label}）失敗，請確認伺服器連線後再試。`, 502);
      }
      if (!audioRes.ok) {
        await restorePrev();
        return codedError(deps, request, "recording_fetch_failed",
          `從校內伺服器讀取錄音檔（${src.label}）失敗（HTTP ${audioRes.status}），請稍後再試。`, 502);
      }
      const audioBlob = await audioRes.blob();
      if (audioBlob.size === 0) {
        if (segments.length) { parts.push(""); continue; }
        return fail("empty_recording", "錄音檔是空的，無法轉錄。", 400);
      }
      if (audioBlob.size > WHISPER_MAX_BYTES) {
        return fail("recording_too_large",
          segments.length
            ? `錄音${src.label} ${(audioBlob.size / 1024 / 1024).toFixed(1)}MB 超過 Whisper 轉錄上限（25MB），請縮短 bot 分段長度後重新上傳。`
            : `錄音檔 ${(audioBlob.size / 1024 / 1024).toFixed(1)}MB 超過 Whisper 轉錄上限（25MB），且這場會議沒有轉錄分段。請改由 bot 分段上傳後再轉錄，或由 bot 上傳逐字稿分段。`,
          413);
      }
      let whisperRes;
      try {
        const form = new FormData();
        form.append("file", audioBlob, segments.length ? "segment.mp3" : "meeting.webm");
        form.append("model", model);
        form.append("language", "zh");
        form.append("response_format", "json");
        form.append("temperature", "0");
        whisperRes = await fetch(`${whisper.base}/audio/transcriptions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
          body: form,
          signal: AbortSignal.timeout(55_000),
        });
      } catch {
        return fail("transcribe_failed",
          `${whisper.label} 轉錄（${src.label}）連線失敗或逾時，請稍後再試。`, 502);
      }
      if (!whisperRes.ok) {
        const detail = await whisperRes.text().catch(() => "");
        const hint = whisperRes.status === 401 || whisperRes.status === 403
          ? "金鑰錯誤或無權限，請檢查你自己的金鑰"
          : whisperRes.status === 429
            ? "額度不足或請求太頻繁，請檢查你的帳號額度或稍後再試"
            : `服務回應異常（HTTP ${whisperRes.status}）`;
        console.error(`會議轉錄失敗 ${whisper.label} HTTP ${whisperRes.status}: ${detail.slice(0, 200)}`);
        return fail("transcribe_failed", `${whisper.label} 轉錄（${src.label}）失敗：${hint}。`, 502);
      }
      const data = await whisperRes.json().catch(() => null);
      parts.push(data && typeof data.text === "string" ? data.text.trim() : "");
    }
    const stamp = (sec) => `[${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(Math.floor(sec % 60)).padStart(2, "0")}] `;
    const text = segments.length
      ? parts.map((t, i) => (t ? `${stamp(sources[i].startSec)}${t}` : "")).filter(Boolean).join("\n")
      : (parts[0] || "");
    if (!text) return fail("transcribe_failed", `${whisper.label} 未回傳逐字稿內容（錄音可能無人聲）。`, 502);
    await env.DB.prepare(
      `UPDATE meetings SET transcript_text = ?, transcript_last_seq = 0,
         transcript_deleted_at = NULL, status = 'transcribed',
         error_message = NULL, updated_at = ? WHERE id = ?`)
      .bind(text.slice(0, TRANSCRIPT_MAX_CHARS), new Date().toISOString(), meetingId).run();
    await deps.auditLog(env, caller, "meeting_ai.transcribe", "meeting", meetingId,
      { provider: settings.provider, model, chars: text.length, segments: segments.length });
    const updated = await getMeeting(env, meetingId);
    return deps.jsonResponse({
      ok: true, status: "transcribed",
      meeting: meetingPayload(deps, updated, { moderator: true, detail: true }),
    }, 200, request);
  }

  // ---- AI 摘要（幹部自己的金鑰，長逐字稿分段摘要再合併）----
  if (action === "summarize") {
    if (!meeting.transcript_text || !meeting.transcript_text.trim()) {
      return codedError(deps, request, "no_transcript",
        "這場會議還沒有逐字稿，請先完成轉錄（或由 bot 上傳逐字稿分段）再產生摘要。", 409);
    }
    if (!["transcribed", "draft", "failed", "recorded"].includes(meeting.status)) {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${meeting.status || "手動會議"}）不能產生摘要。`, 409);
    }
    const limitError = await checkAiDailyLimit(env, deps, caller, request);
    if (limitError) return limitError;
    const chunks = chunkTranscript(meeting.transcript_text);
    if (chunks.length > SUMMARY_MAX_CHUNKS) {
      return codedError(deps, request, "transcript_too_large",
        `逐字稿太長（${meeting.transcript_text.length} 字），一次摘要上限約 ${SUMMARY_CHUNK_CHARS * SUMMARY_MAX_CHUNKS} 字，請分場次處理。`, 413);
    }
    await env.DB.prepare(
      "UPDATE meetings SET status = 'summarizing', error_message = NULL, updated_at = ? WHERE id = ?")
      .bind(now, meetingId).run();
    await deps.auditLog(env, caller, "meeting_ai.request", "meeting", meetingId,
      { kind: "summarize", chunks: chunks.length, chars: meeting.transcript_text.length });
    const revert = async (message) => {
      await safeRun(env.DB.prepare(
        "UPDATE meetings SET status = 'transcribed', error_message = ?, updated_at = ? WHERE id = ?")
        .bind(String(message).slice(0, 500), new Date().toISOString(), meetingId));
    };
    const partials = [];
    for (let i = 0; i < chunks.length; i++) {
      const ai = await deps.aiGenerate(env, caller, {
        prompt: summaryPrompt(meeting, chunks[i],
          chunks.length > 1 ? `第 ${i + 1}/${chunks.length} 段` : null),
        temperature: 0.2, timeoutMs: 55_000, json: true,
      });
      if (ai.error) {
        await revert(ai.error);
        return deps.jsonResponse(
          { ok: false, error: ai.code || "ai_error", message: ai.error },
          ai.code === "no_key" ? 503 : 502, request);
      }
      const parsed = parseSummaryJson(ai.text);
      if (!parsed) {
        const message = "AI 回傳格式錯誤，未產生草稿，逐字稿不受影響，請再試一次。";
        await revert(message);
        return codedError(deps, request, "ai_bad_format", message, 502);
      }
      partials.push(parsed);
    }
    let merged = partials[0];
    if (partials.length > 1) {
      const mergePrompt = [
        "你是 FRC 7526 的會議紀錄助理。以下是一場會議分段摘要的 JSON 陣列，",
        "請合併成一份完整會議紀錄（去除重複、保留所有決議與待辦），只輸出 JSON：",
        '{"summary":"摘要","decisions":["決議事項"],"action_items":[{"text":"待辦事項","assignee":"負責人（有才填）","due":"期限（有才填）"}]}',
        `會議標題：${meeting.title}`,
        JSON.stringify(partials).slice(0, 60_000),
      ].join("\n");
      const ai = await deps.aiGenerate(env, caller, {
        prompt: mergePrompt, temperature: 0.2, timeoutMs: 55_000, json: true,
      });
      const parsed = ai.error ? null : parseSummaryJson(ai.text);
      if (parsed) {
        merged = parsed;
      } else {
        // 合併失敗不丟棄分段結果：串接摘要、決議/待辦去重合併。
        merged = {
          summary: partials.map((p) => p.summary).join("\n\n"),
          decisions: dedupeStrings(partials.flatMap((p) => p.decisions)),
          actionItems: partials.flatMap((p) => p.actionItems),
        };
      }
    }
    merged.decisions = dedupeStrings(merged.decisions).slice(0, 100);
    const seenActions = new Set();
    merged.actionItems = merged.actionItems.filter((a) => {
      const key = `${a.text}|${a.assignee || ""}`;
      if (seenActions.has(key)) return false;
      seenActions.add(key);
      return true;
    }).slice(0, 100);
    await env.DB.prepare(
      `UPDATE meetings SET ai_summary = ?, decisions = ?, action_items = ?,
         status = 'draft', error_message = NULL, updated_at = ? WHERE id = ?`)
      .bind(merged.summary, JSON.stringify(merged.decisions),
        JSON.stringify(merged.actionItems), new Date().toISOString(), meetingId).run();
    await deps.auditLog(env, caller, "meeting_ai.summarize", "meeting", meetingId,
      { chunks: chunks.length, decisions: merged.decisions.length,
        actionItems: merged.actionItems.length });
    const updated = await getMeeting(env, meetingId);
    return deps.jsonResponse({
      ok: true, status: "draft",
      meeting: meetingPayload(deps, updated, { moderator: true, detail: true }),
    }, 200, request);
  }

  // ---- 發布（幹部）：站內發布 + Discord 頻道同步摘要與連結 ----
  if (action === "publish") {
    if (meeting.status === "published") {
      return deps.jsonResponse({
        ok: true, alreadyPublished: true, discord: false,
        meeting: meetingPayload(deps, meeting, { moderator: true, detail: true }),
      }, 200, request);
    }
    if (meeting.status !== "draft") {
      return codedError(deps, request, "invalid_status",
        `目前狀態（${meeting.status || "手動會議"}）不是草稿，不能發布。請先產生 AI 摘要草稿並確認內容。`, 409);
    }
    if (!meeting.ai_summary && !meeting.content_markdown) {
      return codedError(deps, request, "empty_draft",
        "草稿沒有摘要或內容，請先編輯草稿再發布。", 400);
    }
    const decisions = parseDecisions(deps, meeting.decisions);
    const actionItems = deps.parseJsonText(meeting.action_items, []);
    let contentMarkdown = meeting.content_markdown;
    if (!contentMarkdown || !contentMarkdown.trim()) {
      const lines = [];
      if (meeting.ai_summary) lines.push("## 摘要", "", meeting.ai_summary, "");
      if (decisions.length) {
        lines.push("## 決議", "", ...decisions.map((d) => `- ${d}`), "");
      }
      if (Array.isArray(actionItems) && actionItems.length) {
        lines.push("## 待辦事項", "",
          ...actionItems.map((a) => `- [ ] ${a.text}${a.assignee ? `（負責人：${a.assignee}）` : ""}${a.due ? `（期限：${a.due}）` : ""}`), "");
      }
      contentMarkdown = lines.join("\n").trim();
    }
    await env.DB.prepare(
      `UPDATE meetings SET status = 'published', published_at = ?,
         content_markdown = ?, error_message = NULL, updated_at = ? WHERE id = ?`)
      .bind(now, contentMarkdown, now, meetingId).run();
    // Discord 同步：會議指定頻道 → MEETING_CHANNEL_ID → 公告頻道；
    // 摘要截斷確保含連結在 2000 字內（postDiscordMessage 亦有硬截斷）。
    const channelId = meeting.discord_channel_id
      || env.MEETING_CHANNEL_ID || env.ANNOUNCEMENT_CHANNEL_ID;
    const link = `https://frc7526.com/meetings?meeting=${encodeURIComponent(meetingId)}`;
    const head = `📝 會議紀錄已發布：${meeting.title}（${meeting.meeting_date}）`;
    const decisionLines = decisions.slice(0, 5).map((d) => `- ${d}`);
    const tail = [
      ...(decisionLines.length ? ["決議：", ...decisionLines] : []),
      `完整紀錄：${link}`,
    ].join("\n");
    const summaryBudget = Math.max(0, 1950 - head.length - tail.length - 2);
    const summaryText = (meeting.ai_summary || "").slice(0, summaryBudget);
    const discord = await deps.postDiscordMessage(env, channelId,
      [head, summaryText, tail].filter(Boolean).join("\n"), "會議紀錄發布");
    await deps.auditLog(env, caller, "meeting_ai.publish", "meeting", meetingId,
      { title: meeting.title, discord, channelId: channelId || null });
    const updated = await getMeeting(env, meetingId);
    return deps.jsonResponse({
      ok: true, status: "published", discord,
      meeting: meetingPayload(deps, updated, { moderator: true, detail: true }),
    }, 200, request);
  }

  return null;
}

/**
 * 保存期限清理（cron 每分鐘呼叫，批次上限 20）：
 * expires_at 已到且仍有錄音參照/逐字稿者，逐字稿直接清除；
 * 錄音經 tunnel 刪校內檔案，成功才清參照（離線/失敗保留參照下次重試，
 * 不產生無參照的孤兒檔案）。摘要/決議/待辦不刪。
 */
export async function cleanupExpiredMeetingAi(env, deps, nowMs = Date.now()) {
  if (!env.DB) return { scanned: 0, transcriptsCleared: 0, recordingsDeleted: 0 };
  let rows;
  try {
    rows = await env.DB.prepare(
      `SELECT id, title, recording_file_ref, segments_json, transcript_text FROM meetings
       WHERE expires_at IS NOT NULL AND expires_at <= ?
         AND (recording_file_ref IS NOT NULL OR segments_json IS NOT NULL
              OR transcript_text IS NOT NULL)
       ORDER BY expires_at ASC LIMIT 20`)
      .bind(new Date(nowMs).toISOString()).all();
  } catch {
    return { scanned: 0, transcriptsCleared: 0, recordingsDeleted: 0 }; // 0028 未套用
  }
  let transcriptsCleared = 0;
  let recordingsDeleted = 0;
  for (const row of rows.results || []) {
    const nowIso = new Date(nowMs).toISOString();
    try {
      if (row.transcript_text) {
        await env.DB.prepare(
          `UPDATE meetings SET transcript_text = NULL, transcript_last_seq = 0,
             transcript_deleted_at = ?, updated_at = ? WHERE id = ?`)
          .bind(nowIso, nowIso, row.id).run();
        transcriptsCleared += 1;
      }
      const segmentRefs = parseSegments(deps, row.segments_json).map((x) => x.fileRef);
      const refs = [row.recording_file_ref, ...segmentRefs]
        .filter((r) => typeof r === "string" && SRV_REF_RE.test(r));
      if (refs.length) {
        let allDeleted = true;
        for (const ref of refs) {
          if (!(await deps.deleteServerFile(env, ref.slice(4), "system"))) {
            allDeleted = false;
          }
        }
        if (allDeleted) {
          await env.DB.prepare(
            `UPDATE meetings SET recording_file_ref = NULL, segments_json = NULL,
               recording_deleted_at = ?, updated_at = ? WHERE id = ?`)
            .bind(nowIso, nowIso, row.id).run();
          recordingsDeleted += 1;
        }
        // 刪除失敗（伺服器離線等）：保留參照，下一輪 cron 重試。
      } else if (row.recording_file_ref || row.segments_json) {
        // 非 srv: 參照無法經校內伺服器刪除，直接清參照避免永久卡住清理。
        await env.DB.prepare(
          `UPDATE meetings SET recording_file_ref = NULL, segments_json = NULL,
             recording_deleted_at = ?, updated_at = ? WHERE id = ?`)
          .bind(nowIso, nowIso, row.id).run();
        recordingsDeleted += 1;
      }
      if (row.transcript_text || row.recording_file_ref) {
        await deps.auditLog(env, { id: null, name: "system" },
          "meeting_ai.retention_cleanup", "meeting", row.id,
          { title: row.title, transcriptCleared: !!row.transcript_text });
      }
    } catch (err) {
      console.error(`會議保存期限清理失敗（${row.id}）：${err && err.message ? err.message : err}`);
    }
  }
  // 派 meeting-sweep 給校內伺服器清 meetings/<id>/ meta 目錄（其自身亦有
  // 定期 sweep；離線時 enqueue 回 null，伺服器恢復後定期掃除會補上）。
  let sweepDispatched = false;
  if ((rows.results || []).length > 0 && deps.enqueueServerJob) {
    sweepDispatched = !!(await deps.enqueueServerJob(
      env, "meeting-sweep", {}).catch(() => null));
  }
  return {
    scanned: (rows.results || []).length, transcriptsCleared, recordingsDeleted,
    sweepDispatched,
  };
}
