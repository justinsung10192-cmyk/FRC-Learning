require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
  ActivityType,
} = require("discord.js");
const {
  joinVoiceChannel,
  VoiceConnectionStatus,
  EndBehaviorType,
  entersState,
} = require("@discordjs/voice");
const prism = require("prism-media");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  makeMeetingId,
  isValidMeetingId,
  clampInt,
  sanitizeTitle,
  meetingFileName,
  segmentFileName,
  formatDuration,
  consentText,
  planSegments,
  mixArgs,
  segmentArgs,
  validateMeetingAction,
  buildReportPayload,
  DEFAULT_SEGMENT_MINUTES,
  DEFAULT_RETENTION_DAYS,
} = require("./meeting");

const execFileAsync = promisify(execFile);

const API_BASE_URL = (
  process.env.API_BASE_URL ||
  "https://frc-learning-api.frcteam7526.workers.dev"
).replace(/\/+$/, "");
const BOT_SECRET = process.env.BOT_SECRET;
const ANNOUNCEMENT_CHANNEL_ID = process.env.ANNOUNCEMENT_CHANNEL_ID;
const DISCORD_GUILD_ID = process.env.DISCORD_GUILD_ID;
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
// 會議錄音設定（選填，.env 見 .env.example）
const RETENTION_DAYS = clampInt(process.env.MEETING_RETENTION_DAYS, DEFAULT_RETENTION_DAYS, 1, 3650);
const SEGMENT_MINUTES = clampInt(process.env.MEETING_SEGMENT_MINUTES, DEFAULT_SEGMENT_MINUTES, 1, 60);
// 網站前端開始錄音時未指定語音頻道的預設頻道（選填；前端可逐場指定）。
const DEFAULT_VOICE_CHANNEL_ID = process.env.MEETING_VOICE_CHANNEL_ID || null;
// 領取網站錄音指令（meeting-record-start/stop job）的輪詢間隔。
const MEETING_POLL_MS = clampInt(process.env.MEETING_POLL_MS, 5000, 2000, 60000);
// 上傳失敗時錄音保留在本機此目錄（相對 bot 資料夾），幹部可用 /meeting retry 重傳，不會假裝成功。
const PENDING_DIR = path.resolve(__dirname, process.env.MEETING_PENDING_DIR || "pending-meetings");

// ffmpeg：打包進校內伺服器安裝包時共用 runtime/ffmpeg.exe（FFMPEG_PATH 由啟動腳本設定）；
// 單獨跑 bot 時依序找上層 runtime、系統 PATH 的 ffmpeg。
function resolveFfmpeg() {
  const candidates = [
    process.env.FFMPEG_PATH,
    path.join(__dirname, "..", "runtime", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
    path.join(__dirname, "runtime", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
  ].filter(Boolean);
  for (const c of candidates) { try { if (fs.existsSync(c)) return c; } catch {} }
  return process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
}
const ffmpegPath = resolveFfmpeg();

// 狀態檔：校內伺服器狀態頁讀 bot-status.json 顯示在線狀態（不含任何密鑰）。
const STATUS_PATH = path.join(__dirname, "bot-status.json");
function writeBotStatus(extra = {}) {
  try {
    fs.writeFileSync(STATUS_PATH, JSON.stringify({
      online: Boolean(client?.isReady?.()),
      userTag: client?.user?.tag || null,
      guildCount: client?.guilds?.cache?.size ?? null,
      recording: recordings.size > 0,
      pid: process.pid,
      updatedAt: new Date().toISOString(),
      ...extra,
    }, null, 2));
  } catch {}
}

// 啟動前檢查必要設定，缺了就用中文說明並結束，不要噴 stack trace。
const requiredEnv = [
  ["DISCORD_TOKEN", "Discord 機器人的 Token（在 Discord Developer Portal 的 Bot 頁面取得）"],
  ["BOT_SECRET", "與網站後端共用的密鑰（須與 Cloudflare Worker 的 BOT_SECRET 相同）"],
  ["ANNOUNCEMENT_CHANNEL_ID", "公告頻道的 ID"],
  ["DISCORD_GUILD_ID", "Discord 伺服器的 ID"],
];
const missingEnv = requiredEnv.filter(([name]) => !process.env[name]?.trim());
if (missingEnv.length > 0) {
  console.error("❌ 缺少必要設定，機器人無法啟動。請在 .env 檔案裡補上：");
  for (const [name, desc] of missingEnv) {
    console.error(`   - ${name}：${desc}`);
  }
  console.error("可以複製 .env.example 為 .env，再把每一項填好。");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

// guildId -> meeting state（同時只錄一場）
const recordings = new Map();
let announcementPushTimes = [];

function cleanup(dir) {
  fs.rm(dir, { recursive: true, force: true }, () => {});
}

function setPresence(text) {
  client.user?.setActivity(text ? { name: text, type: ActivityType.Watching } : null).catch(() => {});
}

// ---- 與 Worker 溝通（鑑權比照既有 bot-ingest：X-Bot-Secret header）----
// 會議事件回報：POST /api/bot-meeting（JSON）。失敗回 { ok:false, error }，呼叫端必須明示，不得假裝成功。
async function reportToWorker(event, meeting) {
  try {
    const res = await fetch(`${API_BASE_URL}/api/bot-meeting`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-bot-secret": BOT_SECRET },
      body: JSON.stringify(buildReportPayload(event, meeting)),
      signal: AbortSignal.timeout(15000),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: result.error || `Worker 回 HTTP ${res.status}` };
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: `連不上 Worker：${err.message}` };
  }
}

// 音檔上傳：POST /api/bot-ingest（multipart，X-Bot-Secret）；Worker 再轉存校內伺服器檔案區，
// 回 { ok, fileId: "srv:<id>", courseId }。校內伺服器離線時 Worker 回 503，這裡如實拋錯。
async function uploadAudio({ filePath, fileName, title, meetingId, kind, segment }) {
  const buffer = await fs.promises.readFile(filePath);
  const formData = new FormData();
  formData.append("title", title);
  formData.append("fileName", fileName);
  formData.append("fileType", "audio/mpeg");
  formData.append("meetingId", meetingId);
  formData.append("kind", kind); // meeting-full | meeting-segment（Worker 據此區分，勿建課程條目給分段）
  if (segment) {
    formData.append("segmentIndex", String(segment.index));
    formData.append("segmentStartSec", String(segment.startSec));
    formData.append("segmentDurationSec", String(segment.durationSec));
  }
  formData.append("file", new Blob([buffer], { type: "audio/mpeg" }), fileName);
  const res = await fetch(`${API_BASE_URL}/api/bot-ingest`, {
    method: "POST",
    headers: { "x-bot-secret": BOT_SECRET },
    body: formData,
    signal: AbortSignal.timeout(180000),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(result.error || `上傳失敗（HTTP ${res.status}）`);
  return result; // { ok, fileId, courseId }
}

function memberName(guild, userId) {
  const m = guild.members.cache.get(userId);
  return m?.displayName || m?.user?.username || userId;
}

// 開始錄音核心（/meeting start 與網站 job 共用）：先公告知情同意
// （postNotice 回傳公告訊息），公告後才加入語音；加入失敗回 {ok:false,error}，
// 不留假狀態。成功後以同一 meetingId 回報 Worker started 事件。
async function beginRecording({
  guild, channel, meetingId, title, starter, textChannelId, retentionDays, postNotice,
}) {
  const startedAt = new Date();
  const meetingTitle = sanitizeTitle(title, `Discord 會議錄音 ${startedAt.toLocaleString("zh-TW")}`);
  const notice = consentText({
    starterName: starter.name,
    channelName: channel.name,
    meetingId,
    retentionDays,
    title: meetingTitle,
  });
  const noticeMessage = await postNotice(notice).catch(() => null);
  if (channel.id !== textChannelId && typeof channel.send === "function") {
    channel.send(notice).catch(() => {});
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "discord-meeting-"));
  let connection;
  try {
    connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: guild.id,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: false,
    });
    await entersState(connection, VoiceConnectionStatus.Ready, 15000);
  } catch (err) {
    connection?.destroy();
    cleanup(dir);
    return { ok: false, error: err };
  }

  const state = {
    meetingId,
    title: meetingTitle,
    guildId: guild.id,
    voiceChannelId: channel.id,
    voiceChannelName: channel.name,
    textChannelId,
    startedBy: starter,
    startedAt: startedAt.toISOString(),
    startedAtMs: startedAt.getTime(),
    retentionDays,
    connection,
    dir,
    files: [], // { path, offsetMs, userId, finishPromise }
    active: new Set(),
    participants: new Map(), // userId -> name
    noticeMessage,
  };
  for (const m of channel.members.values()) {
    if (!m.user.bot) state.participants.set(m.id, m.displayName);
  }
  recordings.set(guild.id, state);
  setPresence(`🔴 錄音中 ${meetingId}`);
  channel.setStatus?.(`🔴 錄音中（${meetingId}）`).catch(() => {});

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        connection.reconnect(),
        new Promise((r) => setTimeout(r, 5000)),
      ]);
    } catch {
      connection.destroy();
    }
  });

  const receiver = connection.receiver;
  receiver.speaking.on("start", (userId) => {
    if (state.active.has(userId)) return;
    state.active.add(userId);
    state.participants.set(userId, memberName(guild, userId));
    const offsetMs = Date.now() - state.startedAtMs;
    const pcmPath = path.join(dir, `${userId}-${Date.now()}.pcm`);
    const writeStream = fs.createWriteStream(pcmPath);
    const finishPromise = new Promise((resolve) => {
      writeStream.once("finish", resolve);
      writeStream.once("close", resolve);
      writeStream.once("error", resolve);
    });
    const release = () => state.active.delete(userId);
    writeStream.once("finish", release);
    writeStream.once("close", release);
    writeStream.once("error", release);
    try {
      const opusStream = receiver.subscribe(userId, {
        end: { behavior: EndBehaviorType.AfterSilence, duration: 1000 },
      });
      const decoder = new prism.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 });
      opusStream.on("error", () => {});
      decoder.on("error", () => {});
      opusStream.pipe(decoder).pipe(writeStream);
      state.files.push({ path: pcmPath, offsetMs, userId, finishPromise });
    } catch {
      state.active.delete(userId);
    }
  });

  // 回報 Worker 開始事件；失敗不中斷錄音，但要讓呼叫端明示（網站端可能沒有這場紀錄）。
  const report = await reportToWorker("started", {
    ...state,
    participants: [...state.participants].map(([id, name]) => ({ id, name })),
  });
  return { ok: true, state, report };
}

async function startRecording(interaction, title) {
  const channel =
    interaction.options.getChannel("channel") ??
    interaction.member.voice.channel;

  if (!channel || channel.type !== ChannelType.GuildVoice) {
    return interaction.reply({
      content: "請指定一個語音頻道，或先加入語音頻道。",
      ephemeral: true,
    });
  }
  const guild = interaction.guild;
  if (recordings.has(guild.id)) {
    const cur = recordings.get(guild.id);
    return interaction.reply({
      content: `已經有錄音進行中（會議編號 \`${cur.meetingId}\`，${formatDuration((Date.now() - cur.startedAtMs) / 1000)}）。先 \`/meeting stop\` 再開始新的。`,
      ephemeral: true,
    });
  }

  const meetingId = makeMeetingId();
  const starter = { id: interaction.user.id, name: interaction.member.displayName || interaction.user.username };
  const result = await beginRecording({
    guild,
    channel,
    meetingId,
    title,
    starter,
    textChannelId: interaction.channelId,
    retentionDays: RETENTION_DAYS,
    postNotice: async (notice) => {
      await interaction.reply({ content: notice });
      return interaction.fetchReply().catch(() => null);
    },
  });
  if (!result.ok) {
    return interaction.followUp({
      content: `❌ 加入語音頻道失敗，**沒有開始錄音**（會議編號 \`${meetingId}\` 作廢）：${result.error.message}\n請確認機器人有 Connect / Speak / Use Voice Activity 權限。`,
    }).catch(() => {});
  }
  if (!result.report.ok) {
    await interaction.followUp({
      content: `⚠️ 錄音已開始，但回報網站失敗（${result.report.error}）。錄音結束上傳時會再回報一次；若仍失敗，檔案會保留在機器人本機待重傳。`,
    }).catch(() => {});
  }
}

// 混音 + 切段 + 上傳 + 完成回報。manifest 供失敗保留與 /meeting retry 共用。
async function processAndUpload(manifest, workDir) {
  const fullPath = path.join(workDir, meetingFileName(manifest.meetingId));
  if (!fs.existsSync(fullPath)) {
    // pcmFiles 路徑可能是 pending 目錄內的檔名（retry 時），相對 workDir 解析
    const files = (manifest.pcmFiles || [])
      .map((f) => ({ ...f, path: fs.existsSync(f.path) ? f.path : path.join(workDir, path.basename(f.path)) }))
      .filter((f) => fs.existsSync(f.path) && fs.statSync(f.path).size > 0);
    if (files.length === 0) throw new Error("沒有錄到任何音訊");
    await execFileAsync(ffmpegPath, mixArgs(files, fullPath), { maxBuffer: 16 * 1024 * 1024 });
  }
  const segments = planSegments(manifest.durationSec, SEGMENT_MINUTES);
  const segmentUploads = [];
  for (const seg of segments) {
    const segPath = path.join(workDir, segmentFileName(manifest.meetingId, seg.index));
    if (!fs.existsSync(segPath)) {
      await execFileAsync(ffmpegPath, segmentArgs(fullPath, segPath, seg.startSec, seg.durationSec),
        { maxBuffer: 16 * 1024 * 1024 });
    }
    segmentUploads.push({ ...seg, path: segPath });
  }

  const full = await uploadAudio({
    filePath: fullPath,
    fileName: meetingFileName(manifest.meetingId),
    title: manifest.title,
    meetingId: manifest.meetingId,
    kind: "meeting-full",
  });
  const uploadedSegments = [];
  for (const seg of segmentUploads) {
    const r = await uploadAudio({
      filePath: seg.path,
      fileName: segmentFileName(manifest.meetingId, seg.index),
      title: `${manifest.title}（分段 ${seg.index + 1}/${segmentUploads.length}）`,
      meetingId: manifest.meetingId,
      kind: "meeting-segment",
      segment: seg,
    });
    uploadedSegments.push({ index: seg.index, startSec: seg.startSec, durationSec: seg.durationSec, fileRef: r.fileId });
  }

  const report = await reportToWorker("completed", {
    ...manifest,
    fileRef: full.fileId,
    segments: uploadedSegments,
  });
  if (!report.ok) throw new Error(`音檔已上傳校內伺服器，但完成回報失敗：${report.error}`);
  return { fileRef: full.fileId, courseId: full.courseId, segments: uploadedSegments };
}

// 上傳/處理失敗：把混音檔與 manifest 移到 PENDING_DIR 保留，明示路徑與重傳指令。
async function savePending(manifest, workDir) {
  const dest = path.join(PENDING_DIR, manifest.meetingId);
  await fs.promises.mkdir(dest, { recursive: true });
  for (const name of await fs.promises.readdir(workDir)) {
    if (name.endsWith(".mp3") || name.endsWith(".pcm")) {
      await fs.promises.copyFile(path.join(workDir, name), path.join(dest, name)).catch(() => {});
    }
  }
  const rest = {
    ...manifest,
    pcmFiles: (manifest.pcmFiles || []).map((f) => ({ ...f, path: path.basename(f.path) })),
  };
  await fs.promises.writeFile(path.join(dest, "manifest.json"), JSON.stringify(rest, null, 2), "utf8");
  return dest;
}

// 停止錄音核心（/meeting stop 與網站 job 共用）：混音/切段/上傳/回報。
// 回 {kind:"none"|"no-audio"|"done", manifest, done, durationSec, participants}；
// 處理失敗時保留本機 pending、回報 failed 後 throw（err.manifest/pendingNote）。
async function finishRecording(guild) {
  const state = recordings.get(guild.id);
  if (!state) return { kind: "none" };
  recordings.delete(guild.id);

  const endedAt = new Date();
  const durationSec = Math.round((endedAt.getTime() - state.startedAtMs) / 1000);
  const participants = [...state.participants].map(([id, name]) => ({ id, name }));
  const manifest = {
    meetingId: state.meetingId,
    title: state.title,
    guildId: state.guildId,
    voiceChannelId: state.voiceChannelId,
    voiceChannelName: state.voiceChannelName,
    textChannelId: state.textChannelId,
    startedBy: state.startedBy,
    startedAt: state.startedAt,
    endedAt: endedAt.toISOString(),
    durationSec,
    retentionDays: state.retentionDays,
    participants,
    pcmFiles: [],
  };

  try {
    state.connection.destroy();
    setPresence(null);
    guild.channels.cache.get(state.voiceChannelId)?.setStatus?.(null).catch(() => {});
    await Promise.all(state.files.map((f) => f.finishPromise));
    manifest.pcmFiles = state.files
      .filter((f) => fs.existsSync(f.path) && fs.statSync(f.path).size > 0)
      .map((f) => ({ path: f.path, offsetMs: f.offsetMs, userId: f.userId }));

    await reportToWorker("stopped", manifest); // 失敗由 completed/failed 再補，不在此假裝

    if (manifest.pcmFiles.length === 0) {
      await reportToWorker("failed", { ...manifest, error: "no-audio" });
      cleanup(state.dir);
      return { kind: "no-audio", manifest, durationSec, participants };
    }

    const done = await processAndUpload(manifest, state.dir);
    cleanup(state.dir);
    await state.noticeMessage?.edit(
      `${state.noticeMessage.content}\n⏹️ 已結束：${formatDuration(durationSec)}，參與者 ${participants.length} 人，已上傳校內伺服器並切 ${done.segments.length} 段供轉錄。`,
    ).catch(() => {});
    return { kind: "done", manifest, done, durationSec, participants };
  } catch (err) {
    console.error("finishRecording error", err);
    setPresence(null);
    let pendingNote = "";
    try {
      const dest = await savePending(manifest, state.dir);
      pendingNote = `\n錄音檔已保留在機器人本機：\`${dest}\`，校內伺服器恢復後用 \`/meeting retry meeting_id:${state.meetingId}\` 重傳。`;
    } catch (e) {
      pendingNote = `\n⚠️ 本機保留也失敗（${e.message}），錄音可能遺失。`;
    }
    await reportToWorker("failed", { ...manifest, error: err.message });
    cleanup(state.dir);
    err.manifest = manifest;
    err.pendingNote = pendingNote;
    throw err;
  }
}

async function stopRecording(interaction) {
  const guild = interaction.guild;
  if (!recordings.has(guild.id)) {
    return interaction.reply({ content: "目前沒有錄音進行中。", ephemeral: true });
  }
  await interaction.deferReply();
  try {
    const r = await finishRecording(guild);
    if (r.kind === "no-audio") {
      return interaction.editReply(
        `⏹️ 錄音結束（\`${r.manifest.meetingId}\`，${formatDuration(r.durationSec)}），但**沒有錄到任何音訊**，未上傳。請確認發言者麥克風與機器人權限。`,
      );
    }
    return interaction.editReply(
      `✅ 錄音完成（\`${r.manifest.meetingId}\`）\n時長 ${formatDuration(r.durationSec)}，參與者：${r.participants.map((p) => p.name).join("、") || "（無）"}\n已上傳校內伺服器（${r.done.fileRef}），轉錄分段 ${r.done.segments.length} 段（每段 ${SEGMENT_MINUTES} 分鐘）。保存 ${r.manifest.retentionDays} 天。`,
    );
  } catch (err) {
    return interaction.editReply(
      `❌ 錄音處理/上傳失敗（\`${err.manifest?.meetingId}\`）：${err.message}\n**尚未上傳成功**（校內伺服器可能離線）。${err.pendingNote || ""}`,
    ).catch(() => {});
  }
}

// ---- 網站前端錄音指令：輪詢 Worker 領 meeting-record-start/stop job ----
// 前端 start 已由 Worker 建 mtg_ 會議列並排 job；bot 領到後公告同意、
// 加入指定語音頻道（未指定用 MEETING_VOICE_CHANNEL_ID），回報同一 meetingId。
async function botMeetingApi(subPath, body) {
  const res = await fetch(`${API_BASE_URL}/api/bot-meeting/${subPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-bot-secret": BOT_SECRET },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(15000),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(result.error || `Worker 回 HTTP ${res.status}`);
  return result;
}

async function handleMeetingJob(job) {
  const payload = job.payload || {};
  const guild = client.guilds.cache.get(DISCORD_GUILD_ID);
  const ack = (ok, error) =>
    botMeetingApi("ack", { jobId: job.id, ok, error }).catch((e) =>
      console.error("meeting job ack 失敗", e.message));
  const announceChannel = async () => {
    const id = payload.textChannelId || ANNOUNCEMENT_CHANNEL_ID;
    return guild?.channels.cache.get(id)
      || (id ? await guild?.channels.fetch(id).catch(() => null) : null);
  };
  if (!guild) return ack(false, "找不到 Discord 伺服器（DISCORD_GUILD_ID）");

  if (job.type === "meeting-record-start") {
    const meetingId = payload.meetingId;
    if (!isValidMeetingId(meetingId)) return ack(false, "meetingId 格式不正確");
    const cur = recordings.get(guild.id);
    if (cur?.meetingId === meetingId) return ack(true); // 重複領取冪等
    const failStart = async (message) => {
      await reportToWorker("failed", {
        meetingId, title: payload.title || "", error: message,
        participants: [], retentionDays: payload.retentionDays,
      });
      const ch = await announceChannel();
      await ch?.send?.(`❌ 網站開始錄音失敗（\`${meetingId}\`）：${message}`).catch(() => {});
      return ack(false, message);
    };
    if (cur) return failStart(`已有錄音進行中（\`${cur.meetingId}\`），請先停止該場。`);
    const voiceChannelId = payload.voiceChannelId || DEFAULT_VOICE_CHANNEL_ID;
    if (!voiceChannelId) {
      return failStart("未指定語音頻道（網站開始時填語音頻道 ID，或設定 bot 的 MEETING_VOICE_CHANNEL_ID），或直接在 Discord 用 /meeting start。");
    }
    const channel = guild.channels.cache.get(voiceChannelId)
      || await guild.channels.fetch(voiceChannelId).catch(() => null);
    if (!channel || channel.type !== ChannelType.GuildVoice) {
      return failStart(`找不到語音頻道 ${voiceChannelId}，請確認頻道 ID。`);
    }
    const textChannel = await announceChannel();
    const result = await beginRecording({
      guild,
      channel,
      meetingId,
      title: payload.title,
      starter: { id: payload.requestedBy || "website", name: "網站幹部" },
      textChannelId: textChannel?.id || ANNOUNCEMENT_CHANNEL_ID,
      retentionDays: clampInt(payload.retentionDays, RETENTION_DAYS, 1, 3650),
      postNotice: async (notice) =>
        (textChannel?.send ? textChannel.send(notice) : null),
    });
    if (!result.ok) {
      return failStart(`加入語音頻道失敗，**沒有開始錄音**：${result.error.message}（請確認機器人權限）`);
    }
    if (!result.report.ok) {
      await textChannel?.send?.(
        `⚠️ 錄音已開始（\`${meetingId}\`），但回報網站失敗（${result.report.error}），結束上傳時會再回報。`,
      ).catch(() => {});
    }
    return ack(true);
  }

  if (job.type === "meeting-record-stop") {
    const cur = recordings.get(guild.id);
    if (!cur) return ack(false, "目前沒有錄音進行中");
    if (payload.meetingId && cur.meetingId !== payload.meetingId) {
      return ack(false, `進行中的是另一場錄音（\`${cur.meetingId}\`），未停止。`);
    }
    const textChannel = await announceChannel();
    try {
      const r = await finishRecording(guild);
      const msg = r.kind === "no-audio"
        ? `⏹️ 錄音結束（\`${r.manifest.meetingId}\`），但**沒有錄到任何音訊**，未上傳。`
        : `✅ 錄音完成（\`${r.manifest.meetingId}\`），時長 ${formatDuration(r.durationSec)}，已上傳校內伺服器並切 ${r.done.segments.length} 段供轉錄。到網站會議頁產生逐字稿與 AI 紀錄。`;
      await textChannel?.send?.(msg).catch(() => {});
      return ack(true);
    } catch (err) {
      await textChannel?.send?.(
        `❌ 錄音處理/上傳失敗（\`${err.manifest?.meetingId}\`）：${err.message}。${err.pendingNote || ""}`,
      ).catch(() => {});
      return ack(false, err.message);
    }
  }
  return ack(false, `未知 job type：${job.type}`);
}

let meetingPollBusy = false;
let meetingPollWarned = false;
async function pollMeetingJobs() {
  if (meetingPollBusy) return;
  meetingPollBusy = true;
  try {
    const { job } = await botMeetingApi("poll", {});
    meetingPollWarned = false;
    if (job) await handleMeetingJob(job);
  } catch (err) {
    // Worker 尚未部署 /api/bot-meeting/poll 時不要洗版 log。
    if (!meetingPollWarned) {
      console.warn(`領取網站錄音指令失敗（Worker 可能尚未部署新版）：${err.message}`);
      meetingPollWarned = true;
    }
  } finally {
    meetingPollBusy = false;
  }
}

async function meetingStatus(interaction) {
  const state = recordings.get(interaction.guild.id);
  const pending = fs.existsSync(PENDING_DIR)
    ? fs.readdirSync(PENDING_DIR).filter((n) => isValidMeetingId(n))
    : [];
  const lines = [
    state
      ? `🔴 錄音中：\`${state.meetingId}\`「${state.title}」，已錄 ${formatDuration((Date.now() - state.startedAtMs) / 1000)}，參與者 ${state.participants.size} 人，由 ${state.startedBy.name} 開始。停止：\`/meeting stop\``
      : "目前沒有錄音進行中。",
    pending.length
      ? `待重傳（上傳失敗保留在本機）：${pending.map((id) => `\`${id}\``).join("、")}，用 \`/meeting retry\` 重傳。`
      : "沒有待重傳的錄音。",
  ];
  return interaction.reply({ content: lines.join("\n"), ephemeral: true });
}

async function meetingRetry(interaction) {
  const wanted = interaction.options.getString("meeting_id");
  const ids = fs.existsSync(PENDING_DIR)
    ? fs.readdirSync(PENDING_DIR).filter((n) => isValidMeetingId(n))
    : [];
  const meetingId = wanted || (ids.length === 1 ? ids[0] : null);
  if (!meetingId || !ids.includes(meetingId)) {
    return interaction.reply({
      content: ids.length
        ? `待重傳清單：${ids.map((id) => `\`${id}\``).join("、")}，請指定 meeting_id。`
        : "沒有待重傳的錄音。",
      ephemeral: true,
    });
  }
  await interaction.deferReply();
  const dir = path.join(PENDING_DIR, meetingId);
  try {
    const manifest = JSON.parse(await fs.promises.readFile(path.join(dir, "manifest.json"), "utf8"));
    const done = await processAndUpload(manifest, dir);
    cleanup(dir);
    return interaction.editReply(
      `✅ 重傳成功（\`${meetingId}\`）：已上傳校內伺服器（${done.fileRef}），轉錄分段 ${done.segments.length} 段。本機保留檔已清除。`,
    );
  } catch (err) {
    return interaction.editReply(
      `❌ 重傳仍失敗（\`${meetingId}\`）：${err.message}\n檔案仍保留在 \`${dir}\`，未遺失；校內伺服器恢復後再試。`,
    ).catch(() => {});
  }
}

async function meetingDelete(interaction) {
  const meetingId = interaction.options.getString("meeting_id");
  await interaction.deferReply({ ephemeral: true });
  // 刪除由 Worker 受理並派工校內伺服器（meeting-delete job）；Worker 未受理就不宣稱已刪除。
  const report = await reportToWorker("delete-requested", {
    meetingId,
    title: "",
    requestedBy: { id: interaction.user.id, name: interaction.member.displayName || interaction.user.username },
    participants: [],
  });
  if (!report.ok) {
    return interaction.editReply(
      `❌ 刪除請求未被網站受理（${report.error}），**錄音尚未刪除**。請稍後再試或請管理員在網站後台刪除。`,
    );
  }
  // 本機待重傳副本一併清掉，避免刪了又被 retry 上傳回來。
  cleanup(path.join(PENDING_DIR, meetingId));
  return interaction.editReply(
    `🗑️ 已送出刪除請求（\`${meetingId}\`），校內伺服器將刪除錄音與轉錄分段；網站會議紀錄狀態以網站顯示為準。`,
  );
}

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);
  writeBotStatus();
  setInterval(writeBotStatus, 30000).unref?.();
  const guild = client.guilds.cache.get(DISCORD_GUILD_ID);
  if (guild) {
    const voiceChannelOption = (o) =>
      o.setName("channel").setDescription("要錄製的語音頻道")
        .addChannelTypes(ChannelType.GuildVoice).setRequired(false);
    await guild.commands.set([
      new SlashCommandBuilder()
        .setName("meeting")
        .setDescription("會議錄音（AI 紀錄）")
        .addSubcommand((s) => s.setName("start").setDescription("公告知情同意後開始錄音")
          .addChannelOption(voiceChannelOption)
          .addStringOption((o) => o.setName("title").setDescription("會議標題").setRequired(false).setMaxLength(120)))
        .addSubcommand((s) => s.setName("stop").setDescription("停止錄音、上傳校內伺服器並切段供轉錄"))
        .addSubcommand((s) => s.setName("status").setDescription("查看錄音狀態與待重傳清單"))
        .addSubcommand((s) => s.setName("retry").setDescription("重傳上傳失敗保留在本機的錄音")
          .addStringOption((o) => o.setName("meeting_id").setDescription("會議編號").setRequired(false)))
        .addSubcommand((s) => s.setName("delete").setDescription("刪除一場會議錄音與分段")
          .addStringOption((o) => o.setName("meeting_id").setDescription("會議編號").setRequired(true))),
      // 舊指令保留為別名（同流程，含知情同意公告）
      new SlashCommandBuilder()
        .setName("record-start")
        .setDescription("開始錄製語音頻道（同 /meeting start）")
        .addChannelOption(voiceChannelOption),
      new SlashCommandBuilder()
        .setName("record-stop")
        .setDescription("停止錄製並上傳（同 /meeting stop）"),
    ]);
    console.log("Slash commands registered");
  }
  // 網站前端開始/停止錄音指令輪詢（meeting-record-start/stop job）。
  setInterval(pollMeetingJobs, MEETING_POLL_MS).unref?.();
  pollMeetingJobs();
});

// 錄音期間中途加入語音頻道的人也列入參與者名單。
client.on("voiceStateUpdate", (oldState, newState) => {
  const state = recordings.get(newState.guild.id);
  if (!state || newState.channelId !== state.voiceChannelId) return;
  if (newState.member && !newState.member.user.bot) {
    state.participants.set(newState.id, newState.member.displayName);
  }
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  // 錄音含全體發言，限具管理權限的幹部操作，一般成員不可任意開始/停止/刪除。
  const perms = interaction.memberPermissions;
  if (!perms || !(perms.has(PermissionFlagsBits.ManageGuild) || perms.has(PermissionFlagsBits.ModerateMembers))) {
    return interaction.reply({ content: "只有幹部可以操作錄音。", ephemeral: true });
  }
  try {
    if (interaction.commandName === "record-start") {
      await startRecording(interaction);
    } else if (interaction.commandName === "record-stop") {
      await stopRecording(interaction);
    } else if (interaction.commandName === "meeting") {
      const action = interaction.options.getSubcommand();
      const check = validateMeetingAction(action, {
        meetingId: interaction.options.getString("meeting_id") || undefined,
      });
      if (!check.ok) return interaction.reply({ content: check.error, ephemeral: true });
      if (action === "start") await startRecording(interaction, interaction.options.getString("title"));
      else if (action === "stop") await stopRecording(interaction);
      else if (action === "status") await meetingStatus(interaction);
      else if (action === "retry") await meetingRetry(interaction);
      else if (action === "delete") await meetingDelete(interaction);
    }
  } catch (err) {
    console.error("interaction error", err);
    const reply =
      interaction.replied || interaction.deferred
        ? interaction.editReply(`發生錯誤：${err.message}`)
        : interaction.reply({ content: `發生錯誤：${err.message}`, ephemeral: true });
    await reply.catch(() => {});
  }
});

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;
  if (!ANNOUNCEMENT_CHANNEL_ID || message.channel.id !== ANNOUNCEMENT_CHANNEL_ID) {
    return;
  }

  // 公告推播限流：每分鐘最多 5 則，避免頻道洗版連帶推播轟炸全員。
  const nowMs = Date.now();
  announcementPushTimes = announcementPushTimes.filter((t) => nowMs - t < 60000);
  if (announcementPushTimes.length >= 5) return;
  announcementPushTimes.push(nowMs);
  try {
    const content =
      message.cleanContent?.trim() || message.content?.trim() || "";
    const res = await fetch(`${API_BASE_URL}/api/push/send`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-bot-secret": BOT_SECRET,
      },
      body: JSON.stringify({
        title: "📢 社團公告",
        body: content.slice(0, 200),
        url: "/",
      }),
    });
    const result = await res.json();
    if (!res.ok) {
      console.error("announcement push failed", result);
    } else {
      console.log("announcement push sent", result);
    }
  } catch (err) {
    console.error("announcement push error", err);
  }
});

for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => { writeBotStatus({ online: false }); process.exit(0); });
}
client.login(DISCORD_TOKEN).catch((err) => {
  console.error("❌ Discord 登入失敗，機器人無法啟動。");
  console.error(
    "常見原因：DISCORD_TOKEN 填錯或已重置、Bot 頁面的 Message Content Intent 沒有開啟。",
  );
  console.error(`原始錯誤：${err.message}`);
  process.exit(1);
});
