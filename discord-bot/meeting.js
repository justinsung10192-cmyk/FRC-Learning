// 會議錄音純邏輯（無 Discord / 網路依賴，可本機單元測試）。
// index.js 負責語音接收、上傳與指令互動；本檔負責 meeting id、知情同意公告、
// 分段規劃、ffmpeg 參數與回報 Worker 的 payload 組裝。
const crypto = require("node:crypto");

const DEFAULT_SEGMENT_MINUTES = 10;
const DEFAULT_RETENTION_DAYS = 30;
// mtg_20261219T213045_a1b2c3d4（UTC 時間 + 8 hex 隨機）
const MEETING_ID_RE = /^mtg_\d{8}T\d{6}_[0-9a-f]{8}$/;

function makeMeetingId(now = new Date(), randHex = crypto.randomBytes(4).toString("hex")) {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "");
  return `mtg_${stamp}_${String(randHex).toLowerCase().slice(0, 8)}`;
}

function isValidMeetingId(id) {
  return typeof id === "string" && MEETING_ID_RE.test(id);
}

function clampInt(v, def, min, max) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
}

function sanitizeTitle(raw, fallback = "Discord 會議錄音") {
  const t = String(raw || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
  return t || fallback;
}

function meetingFileName(meetingId) {
  return `${meetingId}.mp3`;
}

function segmentFileName(meetingId, index) {
  return `${meetingId}-seg${String(index + 1).padStart(3, "0")}.mp3`;
}

function expiresAt(startedAtIso, retentionDays) {
  const start = new Date(startedAtIso).getTime();
  if (!Number.isFinite(start)) return null;
  return new Date(start + retentionDays * 24 * 60 * 60 * 1000).toISOString();
}

function formatDuration(durationSec) {
  const s = Math.max(0, Math.round(Number(durationSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h} 小時 ${m} 分 ${sec} 秒` : `${m} 分 ${sec} 秒`;
}

// 開始錄音前必須先公告的知情同意內容（誰開始、用途、如何停止/退出、保存期限、刪除方式）。
function consentText({ starterName, channelName, meetingId, retentionDays, title }) {
  return [
    `🔴 **會議錄音即將開始**（${sanitizeTitle(title)}）`,
    `• 開始者：${starterName}；語音頻道：${channelName}；會議編號：\`${meetingId}\``,
    `• 用途：錄音將上傳到校內伺服器，供 AI 轉錄與會議紀錄整理，僅隊員登入網站後可見。`,
    `• 保存期限：${retentionDays} 天，屆期自動刪除；幹部也可提前以 \`/meeting delete\` 刪除。`,
    `• 不同意被錄音：請現在離開語音頻道，或全程靜音；繼續留在頻道發言視為知情同意。`,
    `• 停止方式：幹部輸入 \`/meeting stop\`（或 \`/record-stop\`）。`,
  ].join("\n");
}

// 長會議切段規劃：每段 segmentMinutes 分鐘，最後一段可較短；durationSec<=0 回空陣列。
function planSegments(durationSec, segmentMinutes = DEFAULT_SEGMENT_MINUTES) {
  const total = Math.max(0, Math.ceil(Number(durationSec) || 0));
  const segSec = clampInt(segmentMinutes, DEFAULT_SEGMENT_MINUTES, 1, 60) * 60;
  const segments = [];
  for (let start = 0, i = 0; start < total; start += segSec, i++) {
    segments.push({ index: i, startSec: start, durationSec: Math.min(segSec, total - start) });
  }
  return segments;
}

// 混音參數：每段發言 PCM 以 adelay 對齊到會議時間軸再 amix。
// （舊版未對齊，所有發言都從 0 秒開始疊，長會議會完全錯位。）
function mixArgs(files, outPath) {
  const args = ["-y"];
  for (const f of files) args.push("-f", "s16le", "-ar", "48000", "-ac", "2", "-i", f.path);
  const delays = files.map((f, i) => {
    const ms = Math.max(0, Math.round(Number(f.offsetMs) || 0));
    return `[${i}:a]adelay=${ms}|${ms}[a${i}]`;
  });
  const inputs = files.map((_, i) => `[a${i}]`).join("");
  const filter = files.length === 1
    ? `${delays[0]};[a0]anull[out]`
    : `${delays.join(";")};${inputs}amix=inputs=${files.length}:duration=longest:normalize=0[out]`;
  args.push("-filter_complex", filter, "-map", "[out]", "-c:a", "libmp3lame", "-b:a", "128k", outPath);
  return args;
}

// 切一段轉錄用 mp3（16kHz mono，語音辨識足夠且檔案小）；重新編碼避免關鍵幀切點漂移。
function segmentArgs(inputPath, outPath, startSec, durationSec) {
  return [
    "-y", "-ss", String(startSec), "-t", String(durationSec),
    "-i", inputPath, "-vn", "-ac", "1", "-ar", "16000",
    "-c:a", "libmp3lame", "-b:a", "64k", outPath,
  ];
}

// /meeting 子指令驗證（slash 已限制選項，這裡再擋一次並給中文錯誤）。
const MEETING_ACTIONS = ["start", "stop", "status", "delete", "retry"];
function validateMeetingAction(action, opts = {}) {
  if (!MEETING_ACTIONS.includes(action)) {
    return { ok: false, error: `未知指令。可用：${MEETING_ACTIONS.map((a) => `/meeting ${a}`).join("、")}` };
  }
  if (action === "delete" && !isValidMeetingId(opts.meetingId)) {
    return { ok: false, error: "請提供正確的會議編號（格式 mtg_日期時間_8碼，見錄音公告）。" };
  }
  if (action === "retry" && opts.meetingId && !isValidMeetingId(opts.meetingId)) {
    return { ok: false, error: "會議編號格式不正確。" };
  }
  return { ok: true, action };
}

// 回報 Worker 的 payload（POST /api/bot-meeting，X-Bot-Secret 鑑權）。
// event: started | stopped | completed | failed | delete-requested
function buildReportPayload(event, m) {
  const payload = {
    event,
    meetingId: m.meetingId,
    title: sanitizeTitle(m.title),
    guildId: m.guildId || null,
    voiceChannelId: m.voiceChannelId || null,
    voiceChannelName: m.voiceChannelName || null,
    textChannelId: m.textChannelId || null,
    startedBy: m.startedBy || null, // { id, name }
    startedAt: m.startedAt || null,
    retentionDays: m.retentionDays ?? DEFAULT_RETENTION_DAYS,
    expiresAt: m.startedAt ? expiresAt(m.startedAt, m.retentionDays ?? DEFAULT_RETENTION_DAYS) : null,
    participants: (m.participants || []).map((p) => ({ id: String(p.id), name: String(p.name || "") })),
  };
  if (event === "stopped" || event === "completed" || event === "failed") {
    payload.endedAt = m.endedAt || null;
    payload.durationSec = Math.max(0, Math.round(Number(m.durationSec) || 0));
  }
  if (event === "completed") {
    payload.fileRef = m.fileRef || null; // srv:<fileId>（校內伺服器檔案區）
    payload.fileName = meetingFileName(m.meetingId);
    payload.segments = (m.segments || []).map((s) => ({
      index: s.index,
      startSec: s.startSec,
      durationSec: s.durationSec,
      fileRef: s.fileRef || null,
      fileName: segmentFileName(m.meetingId, s.index),
    }));
  }
  if (event === "failed") payload.error = String(m.error || "unknown").slice(0, 500);
  if (event === "delete-requested") payload.requestedBy = m.requestedBy || null;
  return payload;
}

module.exports = {
  DEFAULT_SEGMENT_MINUTES,
  DEFAULT_RETENTION_DAYS,
  MEETING_ID_RE,
  MEETING_ACTIONS,
  makeMeetingId,
  isValidMeetingId,
  clampInt,
  sanitizeTitle,
  meetingFileName,
  segmentFileName,
  expiresAt,
  formatDuration,
  consentText,
  planSegments,
  mixArgs,
  segmentArgs,
  validateMeetingAction,
  buildReportPayload,
};
