// 共用工具：HMAC、檔案 token、設定、log、子程序（Node 內建模組，零依賴）
import { createHmac, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION = '1.0.0';
export const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function hmacHex(secret, data) {
  return createHmac('sha256', secret).update(data).digest('hex');
}

// Worker 協定簽章：hex HMAC-SHA256(secret, ts + "." + rawBody)
export function signBody(secret, ts, rawBody) {
  return hmacHex(secret, `${ts}.${rawBody}`);
}

export function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  try { return timingSafeEqual(Buffer.from(a), Buffer.from(b)); } catch { return false; }
}

// 檔案 token：base64url(JSON{fileId,op,exp,name,size,type}) + "." + hex HMAC-SHA256(secret, 前段)
export function makeFileToken(secret, payload) {
  const part = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${part}.${hmacHex(secret, part)}`;
}

export function verifyFileToken(secret, token) {
  if (typeof token !== 'string') return { ok: false, error: 'missing token' };
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return { ok: false, error: 'bad token format' };
  const part = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!safeEqualHex(sig, hmacHex(secret, part))) return { ok: false, error: 'bad signature' };
  let payload;
  try { payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); }
  catch { return { ok: false, error: 'bad payload' }; }
  if (!payload || typeof payload !== 'object') return { ok: false, error: 'bad payload' };
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < nowSec) return { ok: false, error: 'token expired' };
  return { ok: true, payload };
}

export const FILE_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export const DEFAULT_CONFIG = {
  secret: '',
  workerUrl: 'https://frc-learning-api.justinsung1019-2.workers.dev',
  port: 8787,
  storageDir: '',
  quotaBytes: 10 * 1024 * 1024 * 1024,
  smtp: { host: 'smtp.gmail.com', port: 587, user: '', pass: '', from: '', secureStartTls: true },
  // HTTPS 寄信 API 備援（學校擋 SMTP 587 時用；預設空 = 關閉）。provider: 'brevo' | 'resend'
  // baseUrl 平常留空（用官方 API 網址）；僅供測試或經核准的代理覆寫 API origin。
  mailApi: { provider: '', apiKey: '', from: '', baseUrl: '' },
  // tunnel.protocol: 'auto'（先 QUIC、連續失敗自動改 http2）| 'quic' | 'http2'
  tunnel: { mode: 'quick', token: '', publicUrl: '', url: '', cloudflaredPath: '', tailscalePath: '', protocol: 'auto' },
  // 影片轉檔：上傳完成後背景產生 720p 串流版 stream.mp4 + 縮圖 thumb.jpg（原檔保留）
  transcode: { enabled: true, maxHeight: 720, ffmpegPath: '' },
  // 健康異常 Discord webhook 通知（選填，空 = 關閉；勿外流此 URL）
  discordWebhookUrl: '',
  // 自動更新檢查來源（選填，空 = 關閉）：回 JSON {version,url,notes} 或純文字版本號
  updateCheckUrl: '',
  domain: '',
  allowedOrigins: [],
  driveDownloadBaseUrl: 'https://drive.google.com',
  javaHome: '',
  rateLimitPerMinute: 1200,
};

export function normalizeConfig(raw = {}, packageRoot = PACKAGE_ROOT) {
  const cfg = {
    ...structuredClone(DEFAULT_CONFIG),
    ...raw,
    smtp: { ...DEFAULT_CONFIG.smtp, ...(raw.smtp || {}) },
    mailApi: { ...DEFAULT_CONFIG.mailApi, ...(raw.mailApi || {}) },
    tunnel: { ...DEFAULT_CONFIG.tunnel, ...(raw.tunnel || {}) },
    transcode: { ...DEFAULT_CONFIG.transcode, ...(raw.transcode || {}) },
  };
  cfg.transcode.enabled = cfg.transcode.enabled !== false;
  const _mh = Number(cfg.transcode.maxHeight);
  cfg.transcode.maxHeight = Number.isFinite(_mh) && _mh >= 144 && _mh <= 2160 ? Math.round(_mh) : 720;
  cfg.discordWebhookUrl = String(cfg.discordWebhookUrl || '').trim();
  cfg.updateCheckUrl = String(cfg.updateCheckUrl || '').trim();
  cfg.mailApi.provider = String(cfg.mailApi.provider || '').trim().toLowerCase();
  cfg.mailApi.baseUrl = String(cfg.mailApi.baseUrl || '').replace(/\/+$/, '');
  const proto = String(cfg.tunnel.protocol || 'auto').trim().toLowerCase();
  cfg.tunnel.protocol = ['auto', 'quic', 'http2'].includes(proto) ? proto : 'auto';
  const _p = Number(cfg.port); cfg.port = Number.isFinite(_p) && _p >= 0 && cfg.port !== '' ? _p : 8787;
  cfg.quotaBytes = Number(cfg.quotaBytes) || DEFAULT_CONFIG.quotaBytes;
  if (!cfg.storageDir) cfg.storageDir = join(packageRoot, 'data');
  cfg.workerUrl = String(cfg.workerUrl || '').replace(/\/+$/, '');
  return cfg;
}

export function loadConfig(packageRoot = PACKAGE_ROOT) {
  const candidates = [
    process.env.FRC_CONFIG,
    join(packageRoot, 'config.json'),
    join(process.cwd(), 'config.json'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) {
      const raw = JSON.parse(readFileSync(p, 'utf8'));
      return { config: normalizeConfig(raw, packageRoot), configPath: p };
    }
  }
  return { config: normalizeConfig({}, packageRoot), configPath: null };
}

export function smtpConfigured(cfg) {
  const s = cfg.smtp || {};
  if (!s.host || !s.from) return false;
  if (s.user && !s.pass) return false;
  // Gmail 預設 host 但沒填帳號 = 未設定（install 可跳過）
  if (!s.user && /gmail\.com$/i.test(s.host)) return false;
  return true;
}

export function mailApiConfigured(cfg) {
  const m = cfg.mailApi || {};
  return ['brevo', 'resend'].includes(String(m.provider || '').toLowerCase()) &&
    Boolean(m.apiKey) && Boolean(m.from);
}

// 寄信可用 = SMTP 或 HTTPS 寄信 API 任一已設定
export function mailConfigured(cfg) {
  return smtpConfigured(cfg) || mailApiConfigured(cfg);
}

// Java 執行檔：config.javaHome > 套件內 runtime/jdk > JAVA_HOME > PATH
export function javaBin(cfg, name, packageRoot = PACKAGE_ROOT) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const homes = [cfg.javaHome, join(packageRoot, 'runtime', 'jdk'), process.env.JAVA_HOME].filter(Boolean);
  for (const h of homes) {
    const p = join(h, 'bin', exe);
    if (existsSync(p)) return p;
  }
  return name;
}

// ---------- log：寫 logs/ 每日檔 + 記憶體 ring buffer；呼叫端不得傳入密鑰/驗證碼/信件內文 ----------
export class Logger {
  constructor(packageRoot = PACKAGE_ROOT, { toConsole = true } = {}) {
    this.dir = join(packageRoot, 'logs');
    this.toConsole = toConsole;
    this.recent = [];
    try { mkdirSync(this.dir, { recursive: true }); } catch { /* log 失敗不擋主程式 */ }
  }
  log(level, msg) {
    const now = new Date();
    const line = `${now.toISOString()} [${level}] ${msg}`;
    this.recent.push(line);
    if (this.recent.length > 200) this.recent.shift();
    if (this.toConsole) console.log(line);
    try {
      const day = now.toISOString().slice(0, 10);
      appendFileSync(join(this.dir, `${day}.log`), line + '\n', 'utf8');
    } catch { /* 忽略 */ }
  }
  info(m) { this.log('info', m); }
  warn(m) { this.log('warn', m); }
  error(m) { this.log('error', m); }
}

// 殺 process tree：Windows taskkill /T、Unix killpg（spawn 時需 detached）
export function killTree(child) {
  if (!child || child.pid == null) return;
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { shell: false, stdio: 'ignore' });
      return;
    } catch { /* fallthrough */ }
  } else {
    try { process.kill(-child.pid, 'SIGKILL'); return; } catch { /* fallthrough */ }
  }
  try { child.kill('SIGKILL'); } catch { /* 已結束 */ }
}

// 清空環境變數，只留 PATH/SystemRoot/TEMP（+TMP 同 TEMP）
export function cleanEnv(tempDir) {
  const env = {};
  if (process.env.PATH) env.PATH = process.env.PATH;
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  if (process.env.SYSTEMROOT && !env.SystemRoot) env.SystemRoot = process.env.SYSTEMROOT;
  env.TEMP = tempDir;
  env.TMP = tempDir;
  return env;
}

// 跑子程序：stdin 輸入、逾時殺 tree、stdout/stderr 各自上限（超過即殺並標記 truncated）
export function runProcess(cmd, args, { cwd, env, input = '', timeoutMs = 10000, maxOutputBytes = 64 * 1024 } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let child;
    try {
      child = spawn(cmd, args, {
        shell: false,
        detached: process.platform !== 'win32',
        stdio: ['pipe', 'pipe', 'pipe'],
        cwd, env,
      });
    } catch (e) {
      resolve({ spawnError: e, code: null, stdout: '', stderr: '', timedOut: false, truncated: false, timeMs: 0 });
      return;
    }
    let stdout = Buffer.alloc(0);
    let stderr = Buffer.alloc(0);
    let truncated = false;
    let timedOut = false;
    let settled = false;
    const timer = setTimeout(() => { timedOut = true; killTree(child); }, timeoutMs);
    const onData = (which) => (chunk) => {
      if (which === 'out') stdout = Buffer.concat([stdout, chunk]);
      else stderr = Buffer.concat([stderr, chunk]);
      if (stdout.length > maxOutputBytes || stderr.length > maxOutputBytes) {
        if (!truncated) { truncated = true; killTree(child); }
      }
    };
    child.stdout.on('data', onData('out'));
    child.stderr.on('data', onData('err'));
    child.on('error', (e) => {
      if (settled) return; settled = true; clearTimeout(timer);
      resolve({ spawnError: e, code: null, stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8'), timedOut, truncated, timeMs: Date.now() - started });
    });
    child.on('close', (code) => {
      if (settled) return; settled = true; clearTimeout(timer);
      resolve({
        spawnError: null, code,
        stdout: stdout.subarray(0, maxOutputBytes).toString('utf8'),
        stderr: stderr.subarray(0, maxOutputBytes).toString('utf8'),
        timedOut, truncated, timeMs: Date.now() - started,
      });
    });
    child.stdin.on('error', () => { /* 子程序已結束 */ });
    if (input) child.stdin.write(input);
    child.stdin.end();
  });
}

// 簡單併發佇列
export class JobQueue {
  constructor(maxConcurrent = 2) {
    this.max = maxConcurrent;
    this.running = 0;
    this.pending = [];
  }
  get size() { return this.running + this.pending.length; }
  push(fn) {
    return new Promise((resolve, reject) => {
      this.pending.push({ fn, resolve, reject });
      this.pump();
    });
  }
  pump() {
    while (this.running < this.max && this.pending.length > 0) {
      const item = this.pending.shift();
      this.running++;
      Promise.resolve()
        .then(item.fn)
        .then(item.resolve, item.reject)
        .finally(() => { this.running--; this.pump(); });
    }
  }
}

export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
