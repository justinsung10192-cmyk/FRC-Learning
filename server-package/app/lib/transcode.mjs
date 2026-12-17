// 影片轉檔佇列：上傳 complete 後背景產生 720p 串流版 stream.mp4 + 縮圖 thumb.jpg（原檔保留）
// 併發 1、低優先權（below-normal + 限制 threads + 判題忙碌時先等），不拖垮判題。
// 資安：ffmpeg protocol whitelist（僅 file,pipe，擋 HLS/playlist 引用網路或本機其他協定）、
//       單次轉檔逾時+停滯逾時殺除、佇列上限（滿了延後/明確拒絕，不無限累積）。
// 網站播放預設帶 ?variant=stream、poster ?variant=thumb；串流版尚無時 files 回原檔，轉好自動生效。
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import os from 'node:os';
import { sleep, cleanEnv, killTree } from './util.mjs';

// 輸入只能是本機檔案（或 pipe）：惡意影片容器/playlist 不能讓 ffmpeg 去連 http/rtmp 等
export const FFMPEG_PROTOCOL_WHITELIST = 'file,pipe';
const FFMPEG_INPUT_GUARD = ['-nostdin', '-protocol_whitelist', FFMPEG_PROTOCOL_WHITELIST];

const VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.wmv', '.mpg', '.mpeg']);

export function isVideoFile(name, type) {
  if (VIDEO_EXT.has(extname(String(name || '')).toLowerCase())) return true;
  return String(type || '').toLowerCase().startsWith('video/');
}

export function ffmpegBin(cfg, packageRoot) {
  if (cfg.transcode?.ffmpegPath) return cfg.transcode.ffmpegPath;
  const local = join(packageRoot, 'runtime', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (existsSync(local)) return local;
  return 'ffmpeg';
}

// 720p 串流版：高度上限 maxHeight（不放大）、H.264+AAC、約 2.5 Mbps 上限、faststart 利於串流
export function buildTranscodeArgs({ input, output, maxHeight = 720 }) {
  const h = Math.round(Number(maxHeight) || 720);
  return [
    '-y', ...FFMPEG_INPUT_GUARD, '-i', input,
    '-vf', `scale=-2:min(ih\\,${h})`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
    '-maxrate', '2500k', '-bufsize', '5000k',
    '-c:a', 'aac', '-b:a', '128k',
    '-threads', '2',
    '-movflags', '+faststart',
    '-f', 'mp4', // 輸出先寫 .tmp 暫存檔，ffmpeg 無法由副檔名推格式，必須明示
    output,
  ];
}

export function buildThumbArgs({ input, output, seekSec = 1 }) {
  return ['-y', ...FFMPEG_INPUT_GUARD, '-ss', String(seekSec), '-i', input, '-frames:v', '1', '-vf', 'scale=480:-2', '-f', 'image2', output];
}

function hmsToSec(h, m, s) { return Number(h) * 3600 + Number(m) * 60 + Number(s); }

// 解析 ffmpeg stderr：Duration: 00:01:23.45 / time=00:00:10.12（取最後一個 time）
export function parseFfmpegProgress(text) {
  const t = String(text || '');
  let durationSec = null;
  const dm = t.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  if (dm) durationSec = hmsToSec(dm[1], dm[2], dm[3]);
  let timeSec = null;
  for (const m of t.matchAll(/time=(\d+):(\d+):([\d.]+)/g)) timeSec = hmsToSec(m[1], m[2], m[3]);
  const percent = durationSec && timeSec != null
    ? Math.min(99, Math.max(0, Math.floor((timeSec / durationSec) * 100)))
    : null;
  return { durationSec, timeSec, percent };
}

export class TranscodeQueue {
  constructor(cfg, logger, packageRoot, { isBusy = () => false, onFailure = null, onDone = null } = {}) {
    this.cfg = cfg;
    this.logger = logger;
    this.packageRoot = packageRoot;
    this.isBusy = isBusy;
    this.onFailure = onFailure;
    this.onDone = onDone;
    this.pending = [];
    this.deferred = []; // 佇列滿時延後（有空位自動遞補），額度與 maxQueue 相同
    this.rejectedIds = new Set(); // 延後也滿而被拒的 fileId（有界，statusFor 回明確狀態）
    this.current = null; // {fileId,name,startedAt,durationSec,timeSec,percent}
    this.done = 0;
    this.failed = 0;
    this.rejected = 0;
    this.lastError = null;
    this.child = null;
    this.stopped = false;
  }

  get enabled() { return this.cfg.transcode?.enabled !== false; }
  get maxQueue() { return Math.max(1, Number(this.cfg.transcode?.maxQueue) || 20); }

  status() {
    return {
      enabled: this.enabled,
      pending: this.pending.length,
      pendingIds: this.pending.map((j) => j.fileId),
      deferred: this.deferred.length,
      maxQueue: this.maxQueue,
      queueFull: (this.current ? 1 : 0) + this.pending.length >= this.maxQueue,
      current: this.current ? { ...this.current } : null,
      done: this.done,
      failed: this.failed,
      rejected: this.rejected,
      lastError: this.lastError,
    };
  }

  statusFor(fileId) {
    if (this.current?.fileId === fileId) {
      return { state: 'running', percent: this.current.percent };
    }
    if (this.pending.some((j) => j.fileId === fileId)) return { state: 'pending', percent: null };
    if (this.deferred.some((j) => j.fileId === fileId)) return { state: 'deferred_queue_full', percent: null };
    if (this.rejectedIds.has(fileId)) return { state: 'rejected_queue_full', percent: null };
    return null;
  }

  // 回傳 {accepted, state}：queued / deferred_queue_full（已延後、自動遞補）/
  // rejected_queue_full（佇列與延後皆滿，明確拒絕）/ duplicate / disabled / not_video
  enqueue(fileId, meta = {}) {
    if (!this.enabled) return { accepted: false, state: 'disabled' };
    if (!isVideoFile(meta.name, meta.type)) return { accepted: false, state: 'not_video' };
    if (this.current?.fileId === fileId || this.pending.some((j) => j.fileId === fileId)
      || this.deferred.some((j) => j.fileId === fileId)) {
      return { accepted: false, state: 'duplicate' };
    }
    const job = { fileId, name: meta.name || fileId, type: meta.type || '' };
    if ((this.current ? 1 : 0) + this.pending.length < this.maxQueue) {
      this.rejectedIds.delete(fileId);
      this.pending.push(job);
      this.pump();
      return { accepted: true, state: 'queued' };
    }
    if (this.deferred.length < this.maxQueue) {
      this.rejectedIds.delete(fileId);
      this.deferred.push(job);
      this.logger.warn(`轉檔佇列已滿（上限 ${this.maxQueue}），延後排程 id=${fileId} name=${job.name}`);
      return { accepted: true, state: 'deferred_queue_full' };
    }
    this.rejected++;
    this.rejectedIds.add(fileId);
    if (this.rejectedIds.size > 200) this.rejectedIds.delete(this.rejectedIds.values().next().value);
    this.logger.warn(`轉檔佇列與延後皆滿（上限 ${this.maxQueue}），拒絕排程 id=${fileId} name=${job.name}（原檔保留，播放用原檔）`);
    return { accepted: false, state: 'rejected_queue_full' };
  }

  // 啟動時掃既有完整影片，缺串流版/縮圖的補排（舊上傳、遷移檔案也自動補）
  async scanExisting() {
    if (!this.enabled) return 0;
    const base = join(this.cfg.storageDir, 'files');
    let entries;
    try { entries = await readdir(base, { withFileTypes: true }); } catch { return 0; }
    let queued = 0;
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      try {
        const meta = JSON.parse(await readFile(join(base, e.name, 'meta.json'), 'utf8'));
        if (!meta.complete || !isVideoFile(meta.name, meta.type)) continue;
        const hasStream = existsSync(join(base, e.name, 'stream.mp4'));
        const hasThumb = existsSync(join(base, e.name, 'thumb.jpg'));
        if (!hasStream || !hasThumb) {
          if (this.enqueue(e.name, meta).accepted) queued++;
        }
      } catch { /* 略過壞 meta */ }
    }
    if (queued) this.logger.info(`轉檔佇列：啟動掃描補排 ${queued} 支影片（延後 ${this.deferred.length}、拒絕 ${this.rejected}）`);
    return queued;
  }

  async pump() {
    if (this.current || this.stopped) return;
    const job = this.pending.shift();
    if (!job) return;
    this.current = {
      fileId: job.fileId, name: job.name, startedAt: new Date().toISOString(),
      durationSec: null, timeSec: null, percent: null,
    };
    try {
      // 判題忙碌時先等（最多等 10 分鐘，避免轉檔永遠排不到）
      const waitStart = Date.now();
      while (!this.stopped && this.isBusy() && Date.now() - waitStart < 10 * 60 * 1000) {
        await sleep(2000);
      }
      if (!this.stopped) await this.runJob(job);
    } catch (e) {
      this.failed++;
      this.lastError = `${job.name}：${e.message}`;
      this.logger.warn(`轉檔失敗 id=${job.fileId} name=${job.name} error=${e.message}（原檔保留，variant=stream 回原檔）`);
      try { this.onFailure?.(job, e); } catch { /* 忽略 */ }
    } finally {
      this.current = null;
      // 延後的工作在有空位時自動遞補（佇列上限不變）
      while (!this.stopped && this.deferred.length > 0 && this.pending.length < this.maxQueue) {
        this.pending.push(this.deferred.shift());
      }
      this.pump();
    }
  }

  runFfmpeg(args, { trackProgress = false, cwd = undefined } = {}) {
    const timeoutMs = Math.max(1000, Number(this.cfg.transcode?.timeoutMs) || 30 * 60 * 1000);
    const stallTimeoutMs = Math.max(1000, Number(this.cfg.transcode?.stallTimeoutMs) || 5 * 60 * 1000);
    return new Promise((resolve, reject) => {
      const bin = ffmpegBin(this.cfg, this.packageRoot);
      let child;
      try {
        child = spawn(bin, args, {
          shell: false, stdio: ['ignore', 'ignore', 'pipe'],
          cwd, env: cleanEnv(os.tmpdir()), // 不把伺服器環境變數傳給 ffmpeg
        });
      } catch (e) { reject(e); return; }
      this.child = child;
      // 低優先權，不跟判題搶 CPU（失敗不致命）
      try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* 忽略 */ }
      let stderrTail = '';
      let settled = false;
      let stallTimer = null;
      const finish = (fn, arg) => {
        if (settled) return;
        settled = true;
        clearTimeout(totalTimer);
        if (stallTimer) clearTimeout(stallTimer);
        if (this.child === child) this.child = null;
        fn(arg);
      };
      const killForTimeout = (why) => {
        killTree(child);
        const err = new Error(`ffmpeg 逾時（${why}），已終止轉檔（原檔保留）`);
        err.code = 'FFMPEG_TIMEOUT';
        finish(reject, err);
      };
      const totalTimer = setTimeout(() => killForTimeout(`超過 ${Math.round(timeoutMs / 1000)} 秒上限`), timeoutMs);
      totalTimer.unref?.();
      const armStallTimer = () => {
        if (stallTimer) clearTimeout(stallTimer);
        stallTimer = setTimeout(
          () => killForTimeout(`無輸出超過 ${Math.round(stallTimeoutMs / 1000)} 秒`), stallTimeoutMs);
        stallTimer.unref?.();
      };
      armStallTimer();
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk) => {
        armStallTimer();
        stderrTail = (stderrTail + chunk).slice(-4000);
        if (trackProgress && this.current) {
          const p = parseFfmpegProgress(chunk);
          if (p.durationSec) this.current.durationSec = p.durationSec;
          if (p.timeSec != null) this.current.timeSec = p.timeSec;
          if (this.current.durationSec && this.current.timeSec != null) {
            this.current.percent = Math.min(99,
              Math.floor((this.current.timeSec / this.current.durationSec) * 100));
          }
        }
      });
      child.on('error', (e) => finish(reject, new Error(`ffmpeg 無法啟動（${bin}）：${e.message}`)));
      child.on('close', (code) => {
        if (code === 0) finish(resolve);
        else finish(reject, new Error(`ffmpeg 結束 code=${code}：${stderrTail.trim().split('\n').pop() || ''}`));
      });
    });
  }

  async runJob(job) {
    const dir = join(this.cfg.storageDir, 'files', job.fileId);
    const input = join(dir, 'data');
    await stat(input); // 原檔不存在直接失敗（已被刪除）
    await mkdir(dir, { recursive: true });
    const streamPath = join(dir, 'stream.mp4');
    const thumbPath = join(dir, 'thumb.jpg');
    const maxHeight = this.cfg.transcode?.maxHeight || 720;

    if (!existsSync(streamPath)) {
      const tmp = join(dir, 'stream.mp4.tmp');
      await rm(tmp, { force: true });
      this.logger.info(`轉檔開始 id=${job.fileId} name=${job.name}（${maxHeight}p 串流版）`);
      try {
        await this.runFfmpeg(buildTranscodeArgs({ input, output: tmp, maxHeight }), { trackProgress: true, cwd: dir });
        await rename(tmp, streamPath);
      } catch (e) {
        await rm(tmp, { force: true }).catch(() => {});
        throw e;
      }
    }
    if (!existsSync(thumbPath)) {
      const tmp = join(dir, 'thumb.jpg.tmp');
      await rm(tmp, { force: true });
      try {
        await this.runFfmpeg(buildThumbArgs({ input, output: tmp, seekSec: 1 }), { cwd: dir });
      } catch (e) {
        if (e.code === 'FFMPEG_TIMEOUT') { await rm(tmp, { force: true }).catch(() => {}); throw e; }
        // 影片短於 1 秒等情況：改抓第 0 秒
        await rm(tmp, { force: true }).catch(() => {});
        await this.runFfmpeg(buildThumbArgs({ input, output: tmp, seekSec: 0 }), { cwd: dir });
      }
      await rename(tmp, thumbPath);
    }
    if (this.current) this.current.percent = 100;
    this.done++;
    this.logger.info(`轉檔完成 id=${job.fileId} name=${job.name}（stream.mp4 + thumb.jpg）`);
    try { this.onDone?.(job); } catch { /* 忽略 */ }
  }

  stop() {
    this.stopped = true;
    this.pending = [];
    this.deferred = [];
    if (this.child) {
      killTree(this.child);
      this.child = null;
    }
  }
}
