// 健康異常 Discord webhook 通知（選填）：同類事件節流，避免洗版。
// webhook URL 是密鑰等級，絕不寫進 log 或狀態頁。

export function isDiscordWebhookUrl(url) {
  return /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(String(url || ''));
}

export function buildDiscordPayload(message) {
  return { content: `[FRC 7526 校內伺服器] ${String(message).slice(0, 1800)}` };
}

export class DiscordNotifier {
  constructor(webhookUrl, logger, { fetchImpl = fetch, throttleMs = 30 * 60 * 1000 } = {}) {
    this.webhookUrl = String(webhookUrl || '').trim();
    this.logger = logger;
    this.fetchImpl = fetchImpl;
    this.throttleMs = throttleMs;
    this.lastSentAt = new Map(); // eventKey -> epoch ms
  }

  get configured() { return Boolean(this.webhookUrl); }

  // 回傳是否真的送出；未設定/節流中/送失敗都回 false 且不拋錯（通知不能拖垮主程式）
  async notify(eventKey, message) {
    if (!this.configured) return false;
    if (!isDiscordWebhookUrl(this.webhookUrl)) {
      this.logger?.warn('discordWebhookUrl 格式不正確（需 https://discord.com/api/webhooks/...），略過通知');
      return false;
    }
    const now = Date.now();
    const last = this.lastSentAt.get(eventKey) || 0;
    if (now - last < this.throttleMs) return false;
    this.lastSentAt.set(eventKey, now);
    try {
      const res = await this.fetchImpl(this.webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildDiscordPayload(message)),
        signal: AbortSignal.timeout(10000),
      });
      if (res.status < 200 || res.status >= 300) {
        this.logger?.warn(`Discord 通知失敗 HTTP ${res.status}`);
        return false;
      }
      try { await res.text(); } catch { /* 忽略 */ }
      return true;
    } catch (e) {
      this.logger?.warn(`Discord 通知失敗：${e.message}`);
      return false;
    }
  }
}
