require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
} = require("discord.js");
const {
  joinVoiceChannel,
  VoiceConnectionStatus,
  EndBehaviorType,
} = require("@discordjs/voice");
const prism = require("prism-media");
const ffmpegPath = require("ffmpeg-static");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const execFileAsync = promisify(execFile);

const API_BASE_URL = (
  process.env.API_BASE_URL ||
  "https://frc-learning-api.justinsung1019-2.workers.dev"
).replace(/\/+$/, "");
const BOT_SECRET = process.env.BOT_SECRET;
const ANNOUNCEMENT_CHANNEL_ID = process.env.ANNOUNCEMENT_CHANNEL_ID;
const DISCORD_GUILD_ID = process.env.DISCORD_GUILD_ID;
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;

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

// guildId -> { connection, dir, files: Array<{ pcmPath, finishPromise }>, active: Set<userId> }
const recordings = new Map();
let announcementPushTimes = [];

function cleanup(dir) {
  fs.rm(dir, { recursive: true, force: true }, () => {});
}

async function startRecording(interaction) {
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
    return interaction.reply({
      content: "已經有錄音進行中。",
      ephemeral: true,
    });
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "discord-rec-"));
  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: false,
  });

  const state = { connection, dir, files: [], active: new Set() };
  recordings.set(guild.id, state);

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
      const decoder = new prism.opus.Decoder({
        rate: 48000,
        channels: 2,
        frameSize: 960,
      });
      opusStream.on("error", () => {});
      decoder.on("error", () => {});
      opusStream.pipe(decoder).pipe(writeStream);
      state.files.push({ pcmPath, finishPromise });
    } catch {
      state.active.delete(userId);
    }
  });

  await interaction.reply({ content: `已開始錄製 ${channel.name}` });
}

async function mixAudio(files, outPath) {
  const args = [];
  for (const f of files) {
    args.push("-f", "s16le", "-ar", "48000", "-ac", "2", "-i", f);
  }
  args.push(
    "-filter_complex",
    `amix=inputs=${files.length}:duration=longest:normalize=0`,
    "-c:a",
    "libmp3lame",
    "-b:a",
    "128k",
    outPath,
  );
  await execFileAsync(ffmpegPath, args);
}

async function stopRecording(interaction) {
  const guild = interaction.guild;
  const state = recordings.get(guild.id);
  if (!state) {
    return interaction.reply({
      content: "目前沒有錄音進行中。",
      ephemeral: true,
    });
  }

  recordings.delete(guild.id);
  await interaction.deferReply();

  try {
    state.connection.destroy();
    await Promise.all(state.files.map((f) => f.finishPromise));

    const files = state.files
      .map((f) => f.pcmPath)
      .filter((p) => fs.existsSync(p) && fs.statSync(p).size > 0);

    if (files.length === 0) {
      cleanup(state.dir);
      return interaction.editReply("沒有錄到任何音訊。");
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const outName = `discord-錄音-${stamp}.mp3`;
    const outPath = path.join(state.dir, outName);
    await mixAudio(files, outPath);

    const buffer = await fs.promises.readFile(outPath);
    const formData = new FormData();
    formData.append(
      "title",
      `Discord 會議錄音 ${new Date().toLocaleString("zh-TW")}`,
    );
    formData.append("fileName", outName);
    formData.append("fileType", "audio/mpeg");
    formData.append("file", new Blob([buffer]), outName);

    const res = await fetch(`${API_BASE_URL}/api/bot-ingest`, {
      method: "POST",
      headers: { "x-bot-secret": BOT_SECRET },
      body: formData,
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "上傳失敗");

    cleanup(state.dir);
    await interaction.editReply(
      `錄音完成，已上傳到課程區！\n${result.webViewLink || ""}`,
    );
  } catch (err) {
    console.error("stopRecording error", err);
    cleanup(state.dir);
    await interaction.editReply(`錄音處理失敗：${err.message}`).catch(() => {});
  }
}

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);
  const guild = client.guilds.cache.get(DISCORD_GUILD_ID);
  if (guild) {
    await guild.commands.set([
      new SlashCommandBuilder()
        .setName("record-start")
        .setDescription("開始錄製語音頻道")
        .addChannelOption((o) =>
          o
            .setName("channel")
            .setDescription("要錄製的語音頻道")
            .addChannelTypes(ChannelType.GuildVoice)
            .setRequired(false),
        ),
      new SlashCommandBuilder()
        .setName("record-stop")
        .setDescription("停止錄製並上傳到課程區"),
    ]);
    console.log("Slash commands registered");
  }
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  // 錄音會上傳到隊上 Drive 並公開在課程區，限具管理權限的幹部操作，
  // 一般成員不可任意開始/停止錄音。
  const perms = interaction.memberPermissions;
  if (!perms || !(perms.has(PermissionFlagsBits.ManageGuild) || perms.has(PermissionFlagsBits.ModerateMembers))) {
    return interaction.reply({ content: "只有幹部可以操作錄音。", ephemeral: true });
  }
  try {
    if (interaction.commandName === "record-start") {
      await startRecording(interaction);
    } else if (interaction.commandName === "record-stop") {
      await stopRecording(interaction);
    }
  } catch (err) {
    console.error("interaction error", err);
    const reply =
      interaction.replied || interaction.deferred
        ? interaction.editReply(`發生錯誤：${err.message}`)
        : interaction.reply({
            content: `發生錯誤：${err.message}`,
            ephemeral: true,
          });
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

client.login(DISCORD_TOKEN).catch((err) => {
  console.error("❌ Discord 登入失敗，機器人無法啟動。");
  console.error(
    "常見原因：DISCORD_TOKEN 填錯或已重置、Bot 頁面的 Message Content Intent 沒有開啟。",
  );
  console.error(`原始錯誤：${err.message}`);
  process.exit(1);
});
