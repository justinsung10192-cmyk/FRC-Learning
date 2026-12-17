// 自寫 SMTP client（net/tls 內建）：STARTTLS 587、AUTH LOGIN、UTF-8 base64 主旨/內文
// 校園降級：SMTP（587）被擋或失敗且 config 有 mailApi 時，改走 HTTPS 443 寄信 API
// （Brevo / Resend）。log 不記收件人全址與內文（呼叫端只記成功/失敗與走哪條路）。
import net from 'node:net';
import tls from 'node:tls';
import { smtpConfigured, mailApiConfigured } from './util.mjs';

function encodeHeaderWord(text) {
  // 非 ASCII 用 RFC 2047 encoded-word；純 ASCII 原樣
  if (/^[\x20-\x7e]*$/.test(text)) return text;
  return `=?UTF-8?B?${Buffer.from(text, 'utf8').toString('base64')}?=`;
}

function b64Wrap(text) {
  const b64 = Buffer.from(text, 'utf8').toString('base64');
  return b64.replace(/(.{76})/g, '$1\r\n');
}

class SmtpSession {
  constructor(socket) {
    this.socket = socket;
    this.buffer = '';
    this.waiters = [];
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      this.buffer += chunk;
      this.pump();
    });
    socket.on('error', (e) => {
      const w = this.waiters.shift();
      if (w) w.reject(e);
    });
  }
  pump() {
    // SMTP 回應：多行以 "250-" 開頭、最後一行 "250 "（或只有 "250"）
    while (this.waiters.length > 0) {
      const lines = this.buffer.split('\r\n');
      let consumed = -1;
      let code = null;
      for (let i = 0; i < lines.length - 1; i++) {
        const m = lines[i].match(/^(\d{3})([ -]|$)/);
        if (!m) continue;
        if (m[2] === '-') continue;
        consumed = i;
        code = Number(m[1]);
        break;
      }
      if (consumed < 0) return;
      const text = lines.slice(0, consumed + 1).join('\n');
      this.buffer = lines.slice(consumed + 1).join('\r\n');
      const w = this.waiters.shift();
      w.resolve({ code, text });
    }
  }
  readResponse() {
    return new Promise((resolve, reject) => {
      this.waiters.push({ resolve, reject });
      this.pump();
    });
  }
  async command(line, expectCodes) {
    if (line != null) this.socket.write(line + '\r\n');
    const res = await this.readResponse();
    if (expectCodes && !expectCodes.includes(res.code)) {
      throw new Error(`SMTP 錯誤（代碼 ${res.code}）`);
    }
    return res;
  }
}

function normalizeRecipients(to, subject, text) {
  const recipients = (Array.isArray(to) ? to : [to]).filter((x) => typeof x === 'string' && x.includes('@'));
  if (recipients.length === 0) throw new Error('收件人格式錯誤');
  if (typeof subject !== 'string' || typeof text !== 'string') throw new Error('主旨/內文格式錯誤');
  return recipients;
}

// '名稱 <a@b.c>' -> { name: '名稱', email: 'a@b.c' }；純地址 -> { name: '', email }
export function parseFrom(from) {
  const m = String(from || '').match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  if (m) return { name: m[1].replace(/^"|"$/g, ''), email: m[2].trim() };
  return { name: '', email: String(from || '').trim() };
}

export async function sendMail(smtp, { to, subject, text }) {
  const recipients = normalizeRecipients(to, subject, text);
  const host = smtp.host;
  const port = Number(smtp.port) || 587;
  const from = smtp.from || smtp.user;
  const useStartTls = smtp.secureStartTls !== false && !smtp.secure;
  const timeoutMs = Number(smtp.timeoutMs) || 30000;

  let socket;
  if (smtp.secure) {
    socket = tls.connect({ host, port, servername: host });
  } else {
    socket = net.connect({ host, port });
  }
  socket.setTimeout(timeoutMs, () => socket.destroy(new Error('SMTP 連線逾時')));
  await new Promise((resolve, reject) => {
    socket.once(smtp.secure ? 'secureConnect' : 'connect', resolve);
    socket.once('error', reject);
  });

  let session = new SmtpSession(socket);
  try {
    await session.command(null, [220]);
    const ehloName = 'frc7526-server.local';
    await session.command(`EHLO ${ehloName}`, [250]);

    if (useStartTls) {
      await session.command('STARTTLS', [220]);
      const plain = socket;
      plain.removeAllListeners('data');
      socket = tls.connect({ socket: plain, servername: host });
      socket.setTimeout(timeoutMs, () => socket.destroy(new Error('SMTP 連線逾時')));
      await new Promise((resolve, reject) => {
        socket.once('secureConnect', resolve);
        socket.once('error', reject);
      });
      session = new SmtpSession(socket);
      await session.command(`EHLO ${ehloName}`, [250]);
    }

    if (smtp.user) {
      await session.command('AUTH LOGIN', [334]);
      await session.command(Buffer.from(smtp.user, 'utf8').toString('base64'), [334]);
      await session.command(Buffer.from(smtp.pass || '', 'utf8').toString('base64'), [235]);
    }

    await session.command(`MAIL FROM:<${from}>`, [250]);
    for (const rcpt of recipients) {
      await session.command(`RCPT TO:<${rcpt}>`, [250, 251]);
    }
    await session.command('DATA', [354]);

    const headers = [
      `From: ${from}`,
      `To: ${recipients.join(', ')}`,
      `Subject: ${encodeHeaderWord(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
    ].join('\r\n');
    const body = b64Wrap(text);
    socket.write(`${headers}\r\n\r\n${body}\r\n.\r\n`);
    const res = await session.readResponse();
    if (res.code !== 250) throw new Error(`SMTP 寄送失敗（代碼 ${res.code}）`);
    try { await session.command('QUIT', [221]); } catch { /* 忽略 */ }
    return { ok: true, recipients: recipients.length };
  } finally {
    try { socket.destroy(); } catch { /* 忽略 */ }
  }
}

// ---------- HTTPS 寄信 API（SMTP 587 被校園網路擋下時的降級路線，走 443） ----------
// provider 'brevo' : POST https://api.brevo.com/v3/smtp/email，header api-key
// provider 'resend': POST https://api.resend.com/emails，header Authorization: Bearer
// mailApi.baseUrl 非空時覆寫 API origin（路徑不變）；平常留空，僅供測試/核准代理。
export function mailApiEndpoint(mailApi) {
  const provider = String(mailApi?.provider || '').toLowerCase();
  const base = String(mailApi?.baseUrl || '').replace(/\/+$/, '');
  if (provider === 'brevo') return `${base || 'https://api.brevo.com'}/v3/smtp/email`;
  if (provider === 'resend') return `${base || 'https://api.resend.com'}/emails`;
  throw new Error(`mailApi.provider 不支援：${provider || '（空）'}（可用 brevo / resend）`);
}

export async function sendMailViaApi(mailApi, { to, subject, text }, { fetchImpl = fetch } = {}) {
  const recipients = normalizeRecipients(to, subject, text);
  if (!mailApi?.apiKey || !mailApi?.from) throw new Error('mailApi 未設定完整（需 provider/apiKey/from）');
  const provider = String(mailApi.provider || '').toLowerCase();
  const url = mailApiEndpoint(mailApi);
  const timeoutMs = Number(mailApi.timeoutMs) || 30000;
  let headers;
  let body;
  if (provider === 'brevo') {
    const sender = parseFrom(mailApi.from);
    headers = { 'content-type': 'application/json', accept: 'application/json', 'api-key': mailApi.apiKey };
    body = {
      sender: sender.name ? { name: sender.name, email: sender.email } : { email: sender.email },
      to: recipients.map((email) => ({ email })),
      subject,
      textContent: text,
    };
  } else if (provider === 'resend') {
    headers = { 'content-type': 'application/json', authorization: `Bearer ${mailApi.apiKey}` };
    body = { from: mailApi.from, to: recipients, subject, text };
  } else {
    throw new Error(`mailApi.provider 不支援：${provider || '（空）'}（可用 brevo / resend）`);
  }
  const res = await fetchImpl(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  // 只回報狀態碼，不把 API 回應內容（可能含帳號資訊）寫進錯誤/log
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`寄信 API 失敗（${provider} HTTP ${res.status}）`);
  }
  try { await res.text(); } catch { /* 忽略 */ }
  return { ok: true, recipients: recipients.length, via: 'mailApi', provider };
}

// 寄信入口（校園降級）：
// - SMTP 與 mailApi 都設定：先 SMTP，失敗改走 HTTPS API；兩者都失敗才拋錯（訊息含兩邊原因）。
// - 只設定其一：只走該條。都沒設定：拋錯。
export async function sendMailWithFallback(cfg, payload, { logger, fetchImpl } = {}) {
  const useSmtp = smtpConfigured(cfg);
  const useApi = mailApiConfigured(cfg);
  if (!useSmtp && !useApi) throw new Error('寄信未設定（SMTP 與 mailApi 皆未設定）');
  if (useSmtp) {
    try {
      const r = await sendMail(cfg.smtp, payload);
      return { ...r, via: 'smtp' };
    } catch (e) {
      if (!useApi) throw e;
      logger?.warn(`SMTP 寄信失敗（${e.message}），改走 HTTPS 寄信 API（${cfg.mailApi.provider}）`);
      try {
        return await sendMailViaApi(cfg.mailApi, payload, { fetchImpl });
      } catch (e2) {
        throw new Error(`SMTP 與寄信 API 皆失敗：SMTP ${e.message}；API ${e2.message}`);
      }
    }
  }
  return sendMailViaApi(cfg.mailApi, payload, { fetchImpl });
}
