// cloudflared tunnel：quick / named / off，斷線自動重啟（backoff），網址變更通知
// 校園降級：protocol auto = 先 QUIC（UDP 7844），連續失敗自動改 http2（TCP）重試；
// tunnel 連不上時 url=null 通知上層，伺服器照常 heartbeat 走佇列模式（判題/寄信正常）。
// 選配備援 mode='funnel'：spawn `tailscale funnel <port>`，解析 ts.net 網址登記 heartbeat；
// 定位是備援/管理通道，頻寬不適合多人同時看大影片，預設仍是 Cloudflare Tunnel。
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// auto 模式下，QUIC 連續失敗幾次後改 http2
export const QUIC_FAILURES_BEFORE_HTTP2 = 2;

export function normalizeTunnelProtocol(value) {
  const p = String(value || 'auto').trim().toLowerCase();
  return ['auto', 'quic', 'http2'].includes(p) ? p : 'auto';
}

// 啟動時實際用的協定：auto/quic 先 QUIC，http2 直接 http2
export function initialTunnelProtocol(mode) {
  return normalizeTunnelProtocol(mode) === 'http2' ? 'http2' : 'quic';
}

// 連續失敗後下一次該用的協定（純函式，供測試）：
// 只有 auto 且目前 QUIC 且失敗達門檻才切 http2；切到 http2 後留在 http2（TCP 最可能通過校園防火牆）。
export function nextTunnelProtocol(mode, current, consecutiveFailures) {
  if (normalizeTunnelProtocol(mode) === 'auto' && current === 'quic' &&
      consecutiveFailures >= QUIC_FAILURES_BEFORE_HTTP2) {
    return 'http2';
  }
  return current;
}

// cloudflared 參數組裝（純函式，供測試）：--protocol 是 tunnel 層級旗標，放在子命令之前
export function buildTunnelArgs(cfg, protocol) {
  const mode = cfg.tunnel.mode || 'quick';
  if (mode === 'funnel') {
    return ['funnel', String(cfg.port)];
  }
  const proto = protocol === 'http2' ? 'http2' : 'quic';
  if (mode === 'named') {
    return ['tunnel', '--protocol', proto, 'run', '--token', cfg.tunnel.token];
  }
  return ['tunnel', '--protocol', proto, '--url', `http://127.0.0.1:${cfg.port}`];
}

// 從 cloudflared / tailscale funnel 輸出解析公開網址（純函式，供測試）；找不到回 null
export function parseTunnelUrl(text, mode) {
  const t = String(text || '');
  if (mode === 'funnel') {
    const m = t.match(/https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net(?::\d+)?/i);
    return m ? m[0] : null;
  }
  const m = t.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
  return m ? m[0] : null;
}

export class Tunnel {
  constructor(cfg, logger, packageRoot, onUrlChange) {
    this.cfg = cfg;
    this.logger = logger;
    this.packageRoot = packageRoot;
    this.onUrlChange = onUrlChange || (() => {});
    this.url = cfg.tunnel.mode === 'named' ? (cfg.tunnel.publicUrl || cfg.tunnel.url || null) : null;
    this.child = null;
    this.stopped = false;
    this.backoffMs = 2000;
    this.restartTimer = null;
    this.protocolMode = normalizeTunnelProtocol(cfg.tunnel.protocol);
    this.currentProtocol = initialTunnelProtocol(this.protocolMode);
    this.consecutiveFailures = 0;
  }

  setUrl(url) {
    if (url === this.url) return;
    this.url = url;
    try { this.onUrlChange(url); } catch { /* 忽略 */ }
  }

  cloudflaredPath() {
    if (this.cfg.tunnel.cloudflaredPath) return this.cfg.tunnel.cloudflaredPath;
    const local = join(this.packageRoot, 'runtime', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
    if (existsSync(local)) return local;
    return 'cloudflared';
  }

  tailscalePath() {
    if (this.cfg.tunnel.tailscalePath) return this.cfg.tunnel.tailscalePath;
    if (process.platform === 'win32' && process.env.ProgramFiles) {
      const installed = join(process.env.ProgramFiles, 'Tailscale', 'tailscale.exe');
      if (existsSync(installed)) return installed;
    }
    return 'tailscale';
  }

  binaryPath() {
    return (this.cfg.tunnel.mode || 'quick') === 'funnel' ? this.tailscalePath() : this.cloudflaredPath();
  }

  start() {
    const mode = this.cfg.tunnel.mode || 'quick';
    if (mode === 'off') {
      this.logger.info('tunnel 模式 off：僅本機/區網可用，heartbeat tunnelUrl=null');
      return;
    }
    this.spawnOnce();
  }

  spawnOnce() {
    if (this.stopped) return;
    const mode = this.cfg.tunnel.mode || 'quick';
    const bin = this.binaryPath();
    if (mode === 'named' && !this.cfg.tunnel.token) {
      this.logger.error('tunnel named 模式缺 token，請在 config.json tunnel.token 填入（heartbeat tunnelUrl=null，佇列模式）');
      this.setUrl(null);
      return;
    }
    const args = buildTunnelArgs(this.cfg, this.currentProtocol);
    this.logger.info(mode === 'funnel'
      ? `啟動 tailscale funnel（備援 tunnel，port=${this.cfg.port}）`
      : `啟動 cloudflared（mode=${mode}，protocol=${this.currentProtocol}）`);
    let child;
    try {
      child = spawn(bin, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      this.logger.error(`tunnel 程式啟動失敗（mode=${mode}）：${e.message}`);
      this.noteFailure();
      this.scheduleRestart();
      return;
    }
    this.child = child;
    let succeededThisRun = false;
    let failureCounted = false;
    const markSuccess = () => {
      succeededThisRun = true;
      this.consecutiveFailures = 0;
      this.backoffMs = 2000;
    };
    const onData = (chunk) => {
      const text = chunk.toString('utf8');
      const foundUrl = parseTunnelUrl(text, mode);
      if (foundUrl) {
        markSuccess();
        if (foundUrl !== this.url) {
          this.logger.info(`tunnel 網址：${foundUrl}`);
          this.setUrl(foundUrl);
        }
      }
      // named tunnel 連上 edge 的 log；同時把固定網址恢復登記（斷線時曾設 null）
      if (/Registered tunnel connection/i.test(text)) {
        markSuccess();
        if (mode === 'named') this.setUrl(this.cfg.tunnel.publicUrl || this.cfg.tunnel.url || null);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (e) => {
      this.logger.error(`tunnel 程式錯誤（mode=${mode}）：${e.message}（cloudflared 請確認 runtime/cloudflared.exe 存在；funnel 請確認 Tailscale 已安裝並登入）`);
    });
    child.on('close', (code) => {
      if (this.child === child) this.child = null;
      if (this.stopped) return;
      this.logger.warn(`tunnel 程式結束（mode=${mode}，code=${code}${mode === 'funnel' ? '' : `，protocol=${this.currentProtocol}`}），將自動重啟；期間走佇列模式（判題/寄信正常，影片上傳停用）`);
      // tunnel 斷了就誠實登記 null，網站才知道檔案服務暫時不可用
      this.setUrl(null);
      if (!succeededThisRun && !failureCounted) {
        failureCounted = true;
        this.noteFailure();
      }
      this.scheduleRestart();
    });
  }

  // 記錄一次「沒連上就結束」；auto 模式 QUIC 連續失敗達門檻 -> 改 http2 重試
  noteFailure() {
    this.consecutiveFailures++;
    if ((this.cfg.tunnel.mode || 'quick') === 'funnel') return; // Funnel 無 QUIC/http2 切換
    const next = nextTunnelProtocol(this.protocolMode, this.currentProtocol, this.consecutiveFailures);
    if (next !== this.currentProtocol) {
      this.logger.warn(`cloudflared QUIC 連續失敗 ${this.consecutiveFailures} 次（可能 UDP 7844 被擋），改用 --protocol http2 重試`);
      this.currentProtocol = next;
      this.consecutiveFailures = 0;
      this.backoffMs = 2000;
    }
  }

  scheduleRestart() {
    if (this.stopped || this.restartTimer) return;
    const wait = this.backoffMs;
    this.backoffMs = Math.min(this.backoffMs * 2, 60000);
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      this.spawnOnce();
    }, wait);
    this.restartTimer.unref?.();
  }

  stop() {
    this.stopped = true;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    if (this.child) {
      try { this.child.kill(); } catch { /* 忽略 */ }
      this.child = null;
    }
  }
}
