// FRC 7526 校內 Windows 伺服器主程式（Node 內建模組，零依賴）
// 職責：向網站 Worker heartbeat / poll 領工作（judge/sim/email）、本機檔案服務、cloudflared tunnel、
// 影片背景轉檔（720p 串流版+縮圖）、健康異常 Discord 通知、更新檢查、狀態頁
// 協定見 README-安裝說明.md 與 config.example.json
import http from 'node:http';
import { mkdirSync, existsSync, readFileSync, } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  VERSION, PACKAGE_ROOT, loadConfig, normalizeConfig, signBody,
  mailConfigured, smtpConfigured, mailApiConfigured, Logger, JobQueue, sleep,
} from './lib/util.mjs';
import { judgeJava } from './lib/judge.mjs';
import { runSim } from './lib/sim.mjs';
import { sendMailWithFallback } from './lib/mail.mjs';
import { createFilesHandler, storageUsedBytes, RateLimiter, corsHeaders } from './lib/files.mjs';
import { Tunnel } from './lib/tunnel.mjs';
import { migrateDrive } from './lib/migrate.mjs';
import { TranscodeQueue } from './lib/transcode.mjs';
import { DiscordNotifier } from './lib/notify.mjs';
import { checkForUpdate } from './lib/update.mjs';
import { MeetingStore } from './lib/meetings.mjs';

export { VERSION };

// Discord bot 在線狀態：bot 每 30 秒寫 discord-bot/bot-status.json；
// 只讀狀態與 .env 是否存在，絕不讀 .env 內容（內含 token）。
export function botStatus(packageRoot = PACKAGE_ROOT) {
  const botDir = join(packageRoot, 'discord-bot');
  const envExists = existsSync(join(botDir, '.env'));
  let status = null;
  try { status = JSON.parse(readFileSync(join(botDir, 'bot-status.json'), 'utf8')); } catch {}
  const updatedMs = status?.updatedAt ? Date.parse(status.updatedAt) : NaN;
  const fresh = Number.isFinite(updatedMs) && Date.now() - updatedMs < 120000;
  return {
    installed: existsSync(join(botDir, 'index.js')),
    configured: envExists,
    online: Boolean(status?.online && fresh),
    userTag: status?.userTag || null,
    recording: Boolean(status?.recording && fresh),
    updatedAt: status?.updatedAt || null,
  };
}


function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function isLoopback(req) {
  // 經 cloudflared 進來的請求來源也是 127.0.0.1，必須同時確認沒有代理標頭
  if (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['cf-ray']) return false;
  const ip = req.socket.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

export function createApp(rawConfig = {}, opts = {}) {
  const packageRoot = opts.packageRoot || PACKAGE_ROOT;
  const cfg = normalizeConfig(rawConfig, packageRoot);
  const logger = opts.logger || new Logger(packageRoot, { toConsole: opts.toConsole !== false });
  const queue = new JobQueue(2); // judge/sim/email 併發上限 2，內部排隊
  const rateLimiter = new RateLimiter(cfg.rateLimitPerMinute || 1200);
  const notifier = new DiscordNotifier(cfg.discordWebhookUrl, logger);
  const recordError = (message) => {
    state.lastErrors.push({ at: new Date().toISOString(), message: String(message) });
    if (state.lastErrors.length > 20) state.lastErrors.shift();
  };
  const transcode = new TranscodeQueue(cfg, logger, packageRoot, {
    isBusy: () => queue.running > 0, // 判題忙碌時轉檔先等，不拖垮判題
    onFailure: (job, e) => {
      recordError(`轉檔失敗 ${job.name}：${e.message}`);
      notifier.notify('transcode-failed', `影片轉檔失敗（${job.name}）：${e.message}。原檔保留，播放先用原檔。`);
    },
  });
  const meetings = new MeetingStore(cfg, logger);
  const handleFiles = createFilesHandler(cfg, logger, {
    // 回傳排程狀態（queued/deferred_queue_full/rejected_queue_full…）給 complete 回應明確呈現
    onComplete: (fileId, meta) => transcode.enqueue(fileId, meta),
    transcodeStatus: (fileId) => transcode.statusFor(fileId),
  });
  const state = {
    startedAt: new Date().toISOString(),
    tunnelUrl: null,
    lastHeartbeatAt: null,
    lastHeartbeatOk: null,
    jobsDone: 0,
    jobsFailed: 0,
    stopping: false,
    lastErrors: [],
    updateInfo: null,
  };

  try { mkdirSync(join(cfg.storageDir, 'files'), { recursive: true }); mkdirSync(join(cfg.storageDir, 'meetings'), { recursive: true }); } catch { /* 啟動時再報 */ }

  const capabilities = () => ({ judge: true, sim: true, files: true, mail: mailConfigured(cfg), meetings: true });

  async function workerPost(path, bodyObj, timeoutMs = 30000) {
    const rawBody = JSON.stringify(bodyObj);
    const ts = String(Math.floor(Date.now() / 1000));
    const res = await fetch(`${cfg.workerUrl}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-server-timestamp': ts,
        'x-server-signature': signBody(cfg.secret, ts, rawBody),
      },
      body: rawBody,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* 非 JSON */ }
    return { status: res.status, json, text };
  }

  // tunnel 連不上時 tunnelUrl=null 照常送出（佇列模式）：網站據此停用影片上傳，判題/寄信照常派工
  async function heartbeatOnce() {
    const usedBytes = await storageUsedBytes(cfg.storageDir);
    const body = {
      tunnelUrl: state.tunnelUrl,
      version: VERSION,
      capabilities: capabilities(),
      storage: { usedBytes, quotaBytes: cfg.quotaBytes },
    };
    const prevOk = state.lastHeartbeatOk;
    let r;
    try {
      r = await workerPost('/api/server/heartbeat', body, 15000);
    } catch (e) {
      state.lastHeartbeatAt = new Date().toISOString();
      state.lastHeartbeatOk = false;
      if (prevOk !== false) {
        recordError(`heartbeat 連線失敗：${e.message}`);
        notifier.notify('heartbeat-down', `heartbeat 連線失敗（${e.message}），網站可能判定伺服器離線。請檢查校園網路/Worker。`);
      }
      throw e;
    }
    state.lastHeartbeatAt = new Date().toISOString();
    state.lastHeartbeatOk = r.status >= 200 && r.status < 300;
    if (!state.lastHeartbeatOk) {
      logger.warn(`heartbeat 失敗 HTTP ${r.status}`);
      if (prevOk !== false) {
        recordError(`heartbeat 失敗 HTTP ${r.status}`);
        notifier.notify('heartbeat-down', `heartbeat 失敗 HTTP ${r.status}（401 多半是密鑰不一致）。`);
      }
    } else if (prevOk === false) {
      notifier.notify('heartbeat-recovered', 'heartbeat 已恢復，伺服器重新上線。');
    }
    return r;
  }

  async function postResult(jobId, ok, result, error) {
    const body = { jobId, ok, result: result ?? null, error: error ?? null };
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await workerPost('/api/server/result', body, 20000);
        if (r.status >= 200 && r.status < 300) return r;
        lastErr = new Error(`result HTTP ${r.status}`);
      } catch (e) { lastErr = e; }
      await sleep(1000 * (attempt + 1));
    }
    logger.error(`回傳 job ${jobId} 結果失敗：${lastErr?.message || 'unknown'}`);
    throw lastErr;
  }

  async function executeJob(job) {
    const { id, type, payload } = job;
    logger.info(`job 開始 id=${id} type=${type}`);
    try {
      let result;
      if (type === 'judge') {
        result = await judgeJava(cfg, payload, packageRoot);
      } else if (type === 'sim') {
        result = await runSim(cfg, payload, packageRoot);
      } else if (type === 'migrate-drive') {
        result = await migrateDrive(cfg, payload, logger);
        // 遷移來的影片也排轉檔（串流版+縮圖）
        transcode.enqueue(payload.newFileId, { name: payload.name, type: payload.type });
      } else if (type === 'email') {
        if (!mailConfigured(cfg)) throw new Error('寄信未設定（SMTP 與 mailApi 皆未設定），無法寄信');
        // SMTP 失敗且有 mailApi 時自動改走 HTTPS 443 寄信 API（校園擋 587 的降級）
        result = await sendMailWithFallback(cfg, payload || {}, { logger });
        logger.info(`email job 完成 id=${id} recipients=${result.recipients} via=${result.via}`);
      } else if (type === 'meeting-register') {
        result = await meetings.register(payload || {});
      } else if (type === 'meeting-delete') {
        result = await meetings.deleteMeeting(payload?.meetingId, { fileRefs: payload?.fileRefs || [] });
      } else if (type === 'meeting-sweep') {
        result = await meetings.sweep();
      } else if (type === 'meeting-record-start' || type === 'meeting-record-stop') {
        // 錄音指令由 Discord bot 以 /api/bot-meeting/poll 領取；
        // Worker poll 已排除此型別，領到代表 Worker 版本不一致，明確失敗不假裝。
        throw new Error('meeting-record-start/stop 由 Discord bot 領取，校內伺服器不處理（請確認 Worker 已部署新版）');
      } else {
        throw new Error(`未知 job type：${type}`);
      }
      state.jobsDone++;
      await postResult(id, true, result, null);
      logger.info(`job 完成 id=${id} type=${type}`);
    } catch (e) {
      state.jobsFailed++;
      recordError(`job 失敗 type=${type}：${e.message}`);
      logger.warn(`job 失敗 id=${id} type=${type} error=${e.message}`);
      try { await postResult(id, false, null, e.message); } catch { /* 已記錄 */ }
    }
  }

  async function pollOnce(waitMs = 20000) {
    const r = await workerPost('/api/server/poll', { waitMs }, waitMs + 15000);
    if (r.status < 200 || r.status >= 300) throw new Error(`poll HTTP ${r.status}`);
    const job = r.json?.job || null;
    if (job && job.id && job.type) {
      queue.push(() => executeJob(job)).catch(() => {});
      return job;
    }
    return null;
  }

  let heartbeatTimer = null;
  let updateTimer = null;
  let meetingSweepTimer = null;
  let pollRunning = false;

  async function pollLoop() {
    pollRunning = true;
    let backoff = 2000;
    while (!state.stopping) {
      try {
        if (queue.size >= 20) { await sleep(1000); continue; }
        await pollOnce(20000);
        backoff = 2000;
      } catch (e) {
        if (state.stopping) break;
        logger.warn(`poll 失敗：${e.message}，${Math.round(backoff / 1000)} 秒後重試`);
        await sleep(backoff);
        backoff = Math.min(backoff * 2, 60000);
      }
    }
    pollRunning = false;
  }

  const tunnel = new Tunnel(cfg, logger, packageRoot, (url) => {
    const prevUrl = state.tunnelUrl;
    state.tunnelUrl = url;
    if (prevUrl && !url) {
      recordError('tunnel 中斷，進入佇列模式（影片上傳停用）');
      notifier.notify('tunnel-down', 'tunnel 中斷，進入佇列模式：判題/寄信正常，影片上傳停用。程式會自動重連。');
    } else if (!prevUrl && url && state.tunnelEverUp) {
      notifier.notify('tunnel-up', 'tunnel 已重新連通，恢復完整模式（影片上傳可用）。');
    }
    if (url) state.tunnelEverUp = true;
    if (cfg.workerUrl && cfg.secret) heartbeatOnce().catch((e) => logger.warn(`heartbeat 失敗：${e.message}`));
  });
  state.tunnelUrl = tunnel.url;

  async function runUpdateCheck() {
    const info = await checkForUpdate(cfg, VERSION, { logger });
    if (info) {
      state.updateInfo = info;
      if (info.updateAvailable) {
        logger.info(`有新版可用：v${info.latest.version}（目前 v${VERSION}），下載新版 zip 後跑 update.ps1 更新`);
        notifier.notify(`update-${info.latest.version}`,
          `校內伺服器有新版 v${info.latest.version}（目前 v${VERSION}）。下載新版 zip 後執行 update.ps1 一鍵更新。`);
      }
    }
    return info;
  }

  async function statusPage(req, res) {
    const usedBytes = await storageUsedBytes(cfg.storageDir);
    const gb = (n) => `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
    const logs = logger.recent.slice(-50).map(escapeHtml).join('\n');
    const tc = transcode.status();
    const storagePct = cfg.quotaBytes ? Math.min(100, Math.round((usedBytes / cfg.quotaBytes) * 100)) : 0;
    const onlineText = state.lastHeartbeatOk === null ? '尚未 heartbeat'
      : state.lastHeartbeatOk ? '在線（heartbeat 成功）' : '異常（heartbeat 失敗）';
    const tcText = !tc.enabled ? '已關閉（config transcode.enabled=false）'
      : tc.current
        ? `轉檔中：${escapeHtml(tc.current.name)}${tc.current.percent != null ? `（${tc.current.percent}%）` : '（進度未知）'}，等待 ${tc.pending} 支、延後 ${tc.deferred} 支（佇列上限 ${tc.maxQueue}）`
        : `閒置（等待 ${tc.pending} 支、延後 ${tc.deferred} 支，佇列上限 ${tc.maxQueue}）`;
    const recentErrors = state.lastErrors.slice(-5).reverse()
      .map((e) => `<li>${escapeHtml(e.at)} ${escapeHtml(e.message)}</li>`).join('');
    const updateBanner = state.updateInfo?.updateAvailable
      ? `<p class="bad"><strong>有新版 v${escapeHtml(state.updateInfo.latest.version)} 可用</strong>（目前 v${VERSION}）`
        + `${state.updateInfo.latest.url ? `，下載：${escapeHtml(state.updateInfo.latest.url)}` : ''}`
        + `。下載新版 zip 解壓到別的資料夾，執行 update.ps1 一鍵更新（保留 config/資料）。</p>`
      : '';
    const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FRC 7526 校內伺服器狀態</title>
<style>body{font-family:"Microsoft JhengHei",sans-serif;margin:24px;line-height:1.7;color:#222}
table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 14px;text-align:left}
pre{background:#111;color:#ddd;padding:12px;overflow:auto;max-height:420px;font-size:12px}
.ok{color:#0a7d2c}.bad{color:#c0392b}</style></head><body>
<h1>FRC 7526 校內伺服器狀態</h1>
${updateBanner}
<table>
<tr><th>在線狀態</th><td>${onlineText}；${state.tunnelUrl ? '完整模式' : '佇列模式（影片上傳停用）'}</td></tr>
<tr><th>工作佇列</th><td>判題/寄信執行中 ${queue.running}、等待 ${queue.pending.length}；轉檔等待 ${tc.pending} 支、延後 ${tc.deferred} 支</td></tr>
<tr><th>檔案服務上限</th><td>同時上傳 ${handleFiles.activeUploads()} / ${cfg.maxConcurrentUploads}；檔案 token 最長 ${Math.round(cfg.fileTokenMaxTtlSec / 60)} 分鐘；chunk 上限 16MB</td></tr>
<tr><th>儲存</th><td>${gb(usedBytes)} / ${gb(cfg.quotaBytes)}（${storagePct}%）</td></tr>
<tr><th>轉檔</th><td>${tcText}；完成 ${tc.done}、失敗 ${tc.failed}${tc.lastError ? `；最近失敗：${escapeHtml(tc.lastError)}` : ''}</td></tr>
<tr><th>最近錯誤</th><td>${recentErrors ? `<ul style="margin:0;padding-left:18px">${recentErrors}</ul>` : '無'}</td></tr>
</table>
${state.tunnelUrl
  ? '<p class="ok"><strong>完整模式</strong>：tunnel 已連通，判題/寄信/影片上傳皆可用。</p>'
  : '<p class="bad"><strong>佇列模式：判題/寄信正常，影片上傳停用</strong>（tunnel 尚未連通或被校園網路擋下；伺服器仍會 heartbeat 領工作，tunnel 恢復後自動回到完整模式）</p>'}
<table>
<tr><th>運作模式</th><td>${state.tunnelUrl ? '完整模式' : '佇列模式：判題/寄信正常，影片上傳停用'}</td></tr>
<tr><th>版本</th><td>${VERSION}</td></tr>
<tr><th>啟動時間</th><td>${escapeHtml(state.startedAt)}</td></tr>
<tr><th>Tunnel 網址</th><td>${state.tunnelUrl ? escapeHtml(state.tunnelUrl) : '（尚未取得或已關閉）'}</td></tr>
<tr><th>自有網域</th><td>${cfg.domain ? escapeHtml(cfg.domain) : '（未設定，使用 pages.dev + quick tunnel）'}</td></tr>
<tr><th>Worker</th><td>${escapeHtml(cfg.workerUrl)}</td></tr>
<tr><th>最近 heartbeat</th><td>${escapeHtml(state.lastHeartbeatAt || '尚無')} ${state.lastHeartbeatOk === null ? '' : state.lastHeartbeatOk ? '<span class="ok">成功</span>' : '<span class="bad">失敗</span>'}</td></tr>
<tr><th>佇列</th><td>執行中 ${queue.running}、等待 ${queue.pending.length}（上限併發 2）</td></tr>
<tr><th>工作統計</th><td>完成 ${state.jobsDone}、失敗 ${state.jobsFailed}</td></tr>
<tr><th>儲存用量</th><td>${gb(usedBytes)} / ${gb(cfg.quotaBytes)}</td></tr>
<tr><th>Tunnel 模式</th><td>${cfg.tunnel.mode === 'funnel'
  ? 'Tailscale Funnel（備援/管理，頻寬不適合多人看大影片）'
  : `${escapeHtml(cfg.tunnel.mode)} / ${escapeHtml(tunnel.currentProtocol)}（設定：${escapeHtml(tunnel.protocolMode)}${tunnel.protocolMode === 'auto' ? '，QUIC 連續失敗自動改 http2' : ''}）`}</td></tr>
<tr><th>會議錄音</th><td>保存 ${cfg.meeting.retentionDays} 天（屆期自動刪除錄音與轉錄分段），分段 ${cfg.meeting.segmentMinutes} 分鐘，存放於 storageDir\meetings</td></tr>
<tr><th>Discord 機器人</th><td>${(() => { const b = botStatus(packageRoot); return !b.installed ? '未安裝（更新安裝包後自動加入）'
  : !b.configured ? '已安裝、尚未設定：執行 scripts\\discord-bot.ps1 -Action Setup 填 token 等設定'
  : b.online ? `<span class="ok">在線</span>${b.userTag ? `（${escapeHtml(b.userTag)}）` : ''}${b.recording ? '，🔴 錄音中' : ''}，最近回報 ${escapeHtml(b.updatedAt || '')}`
  : `離線或未啟動（最近回報 ${escapeHtml(b.updatedAt || '尚無')}）；watchdog 會自動重啟，持續離線請看 logs\\discord-bot.log`; })()}</td></tr>
<tr><th>Discord 通知</th><td>${notifier.configured ? '已設定（健康異常推播）' : '未設定（config discordWebhookUrl 選填）'}</td></tr>
<tr><th>更新檢查</th><td>${cfg.updateCheckUrl
  ? (state.updateInfo ? `最近檢查 ${escapeHtml(state.updateInfo.checkedAt)}，最新版 v${escapeHtml(state.updateInfo.latest.version)}` : '已設定，尚未完成首次檢查')
  : '未設定（config updateCheckUrl 選填，預設關）'}</td></tr>
<tr><th>寄信功能</th><td>${mailConfigured(cfg)
  ? `已設定（${[smtpConfigured(cfg) ? 'SMTP' : null, mailApiConfigured(cfg) ? `HTTPS API：${escapeHtml(cfg.mailApi.provider)}` : null].filter(Boolean).join(' + ')}${smtpConfigured(cfg) && mailApiConfigured(cfg) ? '，SMTP 失敗自動改走 API' : ''}）`
  : '未設定（capabilities.mail=false）'}</td></tr>
</table>
<h2>最近 log</h2><pre>${logs || '（尚無）'}</pre>
<p>此頁僅限本機（127.0.0.1）查看，每 30 秒自動重新整理。</p>
<script>setTimeout(()=>location.reload(),30000)</script>
</body></html>`;
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(html);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    try {
      if (!rateLimiter.allow(req.socket.remoteAddress || 'unknown')) {
        res.writeHead(429, { 'content-type': 'application/json', ...corsHeaders(req, cfg) });
        res.end(JSON.stringify({ ok: false, error: 'rate limited' }));
        return;
      }
      if (url.pathname === '/health' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', ...corsHeaders(req, cfg) });
        res.end(JSON.stringify({ ok: true, version: VERSION, mode: state.tunnelUrl ? 'full' : 'queue', bot: botStatus(packageRoot) }));
        return;
      }
      if (url.pathname === '/' && req.method === 'GET') {
        if (!isLoopback(req)) {
          res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
          res.end('狀態頁僅限本機查看。');
          return;
        }
        await statusPage(req, res);
        return;
      }
      if (await handleFiles(req, res, url)) return;
      res.writeHead(404, { 'content-type': 'application/json', ...corsHeaders(req, cfg) });
      res.end(JSON.stringify({ ok: false, error: 'not found' }));
    } catch (e) {
      logger.error(`HTTP 處理錯誤 ${req.method} ${url.pathname}：${e.message}`);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'internal error' }));
    }
  });
  server.headersTimeout = 30000;
  // 單一請求（含 chunk body）總時限後備：略大於 chunk 上傳時限，慢速連線由 files 層先回 408
  server.requestTimeout = (cfg.uploadChunkTimeoutMs || 5 * 60 * 1000) + 60000;
  server.maxConnections = 512; // 連線數後備上限（tunnel 後方多人串流仍有餘裕）

  return {
    cfg, logger, queue, state, server, tunnel, transcode, notifier, handleFiles, meetings,
    capabilities, heartbeatOnce, pollOnce, executeJob, runUpdateCheck,
    start({ worker = true, tunnel: startTunnel = true } = {}) {
      return new Promise((resolve) => {
        server.listen(cfg.port, '127.0.0.1', () => {
          logger.info(`FRC 7526 校內伺服器 v${VERSION} 啟動：http://127.0.0.1:${cfg.port}（狀態頁）`);
          logger.info(`storageDir=${cfg.storageDir} quotaBytes=${cfg.quotaBytes} mail=${mailConfigured(cfg)}`);
          if (startTunnel) tunnel.start();
          transcode.scanExisting().catch((e) => logger.warn(`轉檔啟動掃描失敗：${e.message}`));
          meetings.sweep().catch((e) => logger.warn(`會議保存期限掃除失敗：${e.message}`));
          meetingSweepTimer = setInterval(() => {
            meetings.sweep().catch((e) => logger.warn(`會議保存期限掃除失敗：${e.message}`));
          }, (cfg.meeting?.sweepIntervalHours || 24) * 60 * 60 * 1000);
          meetingSweepTimer.unref?.();
          notifier.notify('startup', `校內伺服器已啟動 v${VERSION}（${state.tunnelUrl ? '完整模式' : '佇列模式/等待 tunnel'}）。`);
          if (cfg.updateCheckUrl) {
            runUpdateCheck().catch(() => {});
            updateTimer = setInterval(() => runUpdateCheck().catch(() => {}), 6 * 60 * 60 * 1000);
            updateTimer.unref?.();
          }
          if (worker && cfg.workerUrl && cfg.secret) {
            heartbeatOnce().catch((e) => logger.warn(`首次 heartbeat 失敗：${e.message}`));
            heartbeatTimer = setInterval(() => {
              heartbeatOnce().catch((e) => logger.warn(`heartbeat 失敗：${e.message}`));
            }, 30000);
            heartbeatTimer.unref?.();
            pollLoop();
          } else if (worker) {
            logger.warn('未設定 secret 或 workerUrl：不連 Worker（僅本機檔案服務）');
          }
          resolve(server.address());
        });
      });
    },
    async stop() {
      state.stopping = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (updateTimer) clearInterval(updateTimer);
      if (meetingSweepTimer) clearInterval(meetingSweepTimer);
      transcode.stop();
      tunnel.stop();
      await new Promise((resolve) => server.close(() => resolve()));
    },
    get pollRunning() { return pollRunning; },
  };
}

async function main() {
  const { config, configPath } = loadConfig(PACKAGE_ROOT);
  if (!configPath) {
    console.error('[frc-server] 找不到 config.json，請先執行 install.ps1 或複製 config.example.json 修改。');
    process.exit(1);
  }
  if (!config.secret || config.secret.length < 16) {
    console.error('[frc-server] config.json 的 secret 未設定或太短（至少 16 字元），拒絕啟動。');
    process.exit(1);
  }
  const app = createApp(config);
  app.logger.info(`讀取設定：${configPath}`);
  await app.start();
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, async () => { await app.stop(); process.exit(0); });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error('[frc-server] 啟動失敗：', e.message); process.exit(1); });
}
