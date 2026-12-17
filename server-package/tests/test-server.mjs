// 本機整合測試：node tests/test-server.mjs
// 涵蓋檔案分段/續傳/Range/token（短效）/配額/可執行檔封鎖/併發與慢速上傳/CORS、mock SMTP、HMAC、
// mock Worker poll/result（judge/email/migrate-drive）、校園降級（mailApi/tunnel/佇列模式）、
// Java 判題與 sim（有 JDK 才跑，否則 skip）
import http from 'node:http';
import net from 'node:net';
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync, chmodSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../app/server.mjs';
import { signBody, makeFileToken, verifyFileToken, normalizeConfig, mailConfigured, FILE_TOKEN_MAX_TTL_SEC } from '../app/lib/util.mjs';
import { isDangerousFile, sniffExecutableContent } from '../app/lib/files.mjs';
import { sendMail, sendMailViaApi, sendMailWithFallback } from '../app/lib/mail.mjs';
import { Tunnel, buildTunnelArgs, initialTunnelProtocol, nextTunnelProtocol, parseTunnelUrl } from '../app/lib/tunnel.mjs';
import { buildTranscodeArgs, buildThumbArgs, parseFfmpegProgress, isVideoFile, TranscodeQueue } from '../app/lib/transcode.mjs';
import { DiscordNotifier, isDiscordWebhookUrl } from '../app/lib/notify.mjs';
import { compareVersions, parseUpdateResponse, checkForUpdate } from '../app/lib/update.mjs';
import { judgeJava, scanDangerous } from '../app/lib/judge.mjs';
import { runSim } from '../app/lib/sim.mjs';

const SECRET = 'test-secret-at-least-32-characters-long!!';
let passed = 0, failed = 0, skipped = 0;
const results = [];
function check(name, cond, extra = '') {
  if (cond) { passed++; results.push(`PASS ${name}`); }
  else { failed++; results.push(`FAIL ${name} ${extra}`); }
}
function skip(name, why) { skipped++; results.push(`SKIP ${name}（${why}）`); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const v = fn();
    if (v) return v;
    await sleep(100);
  }
  return null;
}

// ---------- mock Worker（驗 HMAC、派 job、收 result/heartbeat） ----------
const workerState = { jobs: [], results: new Map(), heartbeats: [], badSignatures: 0 };
const mockWorker = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  const ts = req.headers['x-server-timestamp'];
  const sig = req.headers['x-server-signature'];
  const expect = createHmac('sha256', SECRET).update(`${ts}.${raw}`).digest('hex');
  if (sig !== expect) workerState.badSignatures++;
  const body = raw ? JSON.parse(raw) : {};
  const reply = (obj) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (req.url === '/api/server/heartbeat') { workerState.heartbeats.push(body); return reply({ ok: true }); }
  if (req.url === '/api/server/poll') {
    const job = workerState.jobs.shift() || null;
    return reply({ ok: true, job });
  }
  if (req.url === '/api/server/result') { workerState.results.set(body.jobId, body); return reply({ ok: true }); }
  res.writeHead(404); res.end('{}');
});
await new Promise((r) => mockWorker.listen(0, '127.0.0.1', r));
const workerUrl = `http://127.0.0.1:${mockWorker.address().port}`;

// ---------- mock SMTP（明文，收信驗證） ----------
const smtpState = { messages: [], authUser: null };
const mockSmtp = net.createServer((socket) => {
  socket.setEncoding('utf8');
  let buf = '';
  let mode = 'cmd'; // cmd | authUser | authPass | data
  let current = { mailFrom: '', rcpts: [], data: '' };
  socket.write('220 mock ESMTP\r\n');
  socket.on('data', (chunk) => {
    buf += chunk;
    for (;;) {
      if (mode === 'data') {
        const end = buf.indexOf('\r\n.\r\n');
        if (end < 0) return;
        current.data = buf.slice(0, end);
        buf = buf.slice(end + 5);
        smtpState.messages.push(current);
        current = { mailFrom: '', rcpts: [], data: '' };
        mode = 'cmd';
        socket.write('250 OK queued\r\n');
        continue;
      }
      const nl = buf.indexOf('\r\n');
      if (nl < 0) return;
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 2);
      if (mode === 'authUser') {
        smtpState.authUser = Buffer.from(line, 'base64').toString('utf8');
        mode = 'authPass'; socket.write('334 UGFzc3dvcmQ6\r\n'); continue;
      }
      if (mode === 'authPass') { mode = 'cmd'; socket.write('235 Authentication successful\r\n'); continue; }
      const cmd = line.split(' ')[0].toUpperCase();
      if (cmd === 'EHLO' || cmd === 'HELO') socket.write('250-mock\r\n250 AUTH LOGIN\r\n');
      else if (cmd === 'AUTH') { mode = 'authUser'; socket.write('334 VXNlcm5hbWU6\r\n'); }
      else if (cmd === 'MAIL') { current.mailFrom = line; socket.write('250 OK\r\n'); }
      else if (cmd === 'RCPT') { current.rcpts.push(line); socket.write('250 OK\r\n'); }
      else if (cmd === 'DATA') { mode = 'data'; socket.write('354 End data with <CR><LF>.<CR><LF>\r\n'); }
      else if (cmd === 'QUIT') { socket.write('221 Bye\r\n'); socket.end(); }
      else if (cmd === 'RSET') socket.write('250 OK\r\n');
      else socket.write('502 command not implemented\r\n');
    }
  });
});
await new Promise((r) => mockSmtp.listen(0, '127.0.0.1', r));
const smtpPort = mockSmtp.address().port;

// ---------- mock Drive 下載來源（redirect + 內容） ----------
const driveContent = Buffer.from('migrated-file-content-'.repeat(50)); // 1100 bytes
const mockDrive = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/uc' && url.searchParams.get('id') === 'driveFile123') {
    res.writeHead(302, { location: '/download/final' }); res.end(); return;
  }
  if (url.pathname === '/download/final') {
    res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': driveContent.length });
    res.end(driveContent); return;
  }
  res.writeHead(404); res.end('not found');
});
await new Promise((r) => mockDrive.listen(0, '127.0.0.1', r));
const driveBase = `http://127.0.0.1:${mockDrive.address().port}`;

// ---------- 啟動受測伺服器 ----------
const storageDir = mkdtempSync(join(tmpdir(), 'frc-test-storage-'));
const cfg = {
  secret: SECRET,
  workerUrl,
  domain: 'example.com',
  port: 0,
  storageDir,
  quotaBytes: 4096,
  smtp: {
    host: '127.0.0.1', port: smtpPort, user: 'team@example.com', pass: 'app-password',
    from: 'noreply@example.com', secureStartTls: false,
  },
  tunnel: { mode: 'off', token: '', publicUrl: '' },
  driveDownloadBaseUrl: driveBase,
};
const app = createApp(cfg, { toConsole: false });
const addr = await app.start({ worker: false, tunnel: false });
const base = `http://127.0.0.1:${addr.port}`;
const exp = () => Math.floor(Date.now() / 1000) + 600; // 短效 token（上限 15 分鐘）
const token = (payload) => makeFileToken(SECRET, { exp: exp(), ...payload });

try {
  // HMAC 單元
  const manual = createHmac('sha256', SECRET).update('1234567890.{"a":1}').digest('hex');
  check('HMAC 簽章產生正確', signBody(SECRET, '1234567890', '{"a":1}') === manual);

  // health + 狀態頁
  const health = await (await fetch(`${base}/health`)).json();
  check('GET /health', health.ok === true && typeof health.version === 'string');
  const statusRes = await fetch(`${base}/`);
  check('狀態頁 loopback 可看', statusRes.status === 200 && (await statusRes.text()).includes('FRC 7526'));
  const statusViaTunnel = await fetch(`${base}/`, { headers: { 'cf-connecting-ip': '1.2.3.4' } });
  check('狀態頁經 tunnel 標頭拒絕', statusViaTunnel.status === 403);

  // 檔案分段上傳 + 續傳
  const fileId = 'testfile01';
  const content = Buffer.alloc(1000, 0x61);
  const upToken = token({ fileId, op: 'upload', name: '報告.pdf', size: 1000, type: 'application/pdf' });
  let r = await fetch(`${base}/files/${fileId}/chunk?offset=0`, {
    method: 'PUT', headers: { 'x-file-token': upToken }, body: content.subarray(0, 400),
  });
  check('分段上傳第一段', r.status === 200 && (await r.json()).offset === 400);
  // 模擬中斷：查 status 拿 offset
  r = await fetch(`${base}/files/${fileId}/status`, { headers: { 'x-file-token': upToken } });
  const st = await r.json();
  check('中斷後 status 查 offset', st.offset === 400 && st.complete === false && st.size === 1000);
  // 錯誤 offset -> 409 帶目前 offset
  r = await fetch(`${base}/files/${fileId}/chunk?offset=0`, {
    method: 'PUT', headers: { 'x-file-token': upToken }, body: content.subarray(0, 10),
  });
  check('offset 不符回 409+offset', r.status === 409 && (await r.json()).offset === 400);
  // 續傳剩餘
  r = await fetch(`${base}/files/${fileId}/chunk?offset=400`, {
    method: 'PUT', headers: { 'x-file-token': upToken }, body: content.subarray(400),
  });
  check('續傳第二段', r.status === 200 && (await r.json()).offset === 1000);
  r = await fetch(`${base}/files/${fileId}/complete`, { method: 'POST', headers: { 'x-file-token': upToken } });
  check('complete 驗大小寫 meta', r.status === 200 && (await r.json()).size === 1000);

  // Range 下載
  const dlToken = token({ fileId, op: 'download', name: '報告.pdf', size: 1000, type: 'application/pdf' });
  r = await fetch(`${base}/files/${fileId}?token=${encodeURIComponent(dlToken)}`, {
    headers: { range: 'bytes=100-199', origin: 'https://frc-learning.pages.dev' },
  });
  const rangeBody = Buffer.from(await r.arrayBuffer());
  check('Range 下載 206', r.status === 206 && rangeBody.length === 100 &&
    r.headers.get('content-range') === 'bytes 100-199/1000');
  check('CORS 允許 pages.dev', r.headers.get('access-control-allow-origin') === 'https://frc-learning.pages.dev');
  check('下載 Content-Disposition 檔名', (r.headers.get('content-disposition') || '').includes(encodeURIComponent('報告.pdf')));
  check('下載 MIME 正確', (r.headers.get('content-type') || '').includes('application/pdf'));
  r = await fetch(`${base}/files/${fileId}?token=${encodeURIComponent(dlToken)}`, {
    headers: { origin: 'https://example.com' },
  });
  check('CORS 允許自有網域', r.headers.get('access-control-allow-origin') === 'https://example.com');
  await r.arrayBuffer();
  r = await fetch(`${base}/files/${fileId}?token=${encodeURIComponent(dlToken)}`, {
    headers: { origin: 'https://evil.example.net' },
  });
  check('CORS 拒絕陌生來源', r.headers.get('access-control-allow-origin') === null);
  await r.arrayBuffer();

  // token 過期 / 竄改
  const expired = makeFileToken(SECRET, { fileId, op: 'download', exp: Math.floor(Date.now() / 1000) - 10 });
  r = await fetch(`${base}/files/${fileId}?token=${encodeURIComponent(expired)}`);
  check('過期 token 拒絕', r.status === 401);
  const tampered = dlToken.slice(0, -2) + (dlToken.endsWith('aa') ? 'bb' : 'aa');
  r = await fetch(`${base}/files/${fileId}?token=${encodeURIComponent(tampered)}`);
  check('竄改 token 拒絕', r.status === 401);
  const wrongOp = token({ fileId, op: 'upload', name: 'x.pdf', size: 1, type: 'application/pdf' });
  r = await fetch(`${base}/files/${fileId}?token=${encodeURIComponent(wrongOp)}`);
  check('op 不符 token 拒絕', r.status === 403);

  // 危險類型
  const evilId = 'evilfile01';
  const evilToken = token({ fileId: evilId, op: 'upload', name: 'evil.html', size: 10, type: 'text/html' });
  r = await fetch(`${base}/files/${evilId}/chunk?offset=0`, {
    method: 'PUT', headers: { 'x-file-token': evilToken }, body: Buffer.from('<script>1</script>'),
  });
  check('危險類型 html 拒絕 415', r.status === 415);
  const svgToken = token({ fileId: evilId, op: 'upload', name: 'x.svg', size: 10, type: 'image/svg+xml' });
  r = await fetch(`${base}/files/${evilId}/chunk?offset=0`, {
    method: 'PUT', headers: { 'x-file-token': svgToken }, body: Buffer.from('<svg/>'),
  });
  check('危險類型 svg 拒絕 415', r.status === 415);

  // ---------- 可執行檔封鎖：副檔名全段 / 偽裝 / 內容嗅探；合法格式保留 ----------
  const blockedNames = ['a.exe', 'a.dll', 'a.bat', 'a.cmd', 'a.ps1', 'a.vbs', 'a.js', 'a.jar', 'a.msi',
    'a.com', 'a.scr', 'a.sh', 'a.apk', 'a.docm', 'a.xlsm', 'a.php', '報告.pdf.exe', '報告.exe.pdf',
    'a.exe.', 'a.exe ', '.exe', 'a.EXE', 'evil.exe::$DATA'];
  check('可執行檔副檔名（含雙副檔名/尾隨點/ADS）全擋',
    blockedNames.every((n) => isDangerousFile(n, 'application/octet-stream')),
    blockedNames.filter((n) => !isDangerousFile(n, '')).join(','));
  const allowedNames = ['比賽.mp4', 'a.mov', 'a.mkv', '照片.jpg', 'a.png', 'a.webp', '報告.pdf',
    'a.docx', 'a.xlsx', 'a.pptx', '底盤.step', 'a.stp', 'a.stl', 'a.dwg', 'a.sldprt', 'a.f3d',
    'a.zip', '程式.java', 'a.py', '筆記.md', '數據.csv', '音樂.mp3'];
  check('影片/圖片/文件/CAD/壓縮檔保留允許',
    allowedNames.every((n) => !isDangerousFile(n, 'application/octet-stream')),
    allowedNames.filter((n) => isDangerousFile(n, '')).join(','));
  check('可執行檔 MIME 擋下', isDangerousFile('a.bin', 'application/x-msdownload')
    && isDangerousFile('a.bin', 'application/java-archive'));
  check('內容嗅探 MZ/ELF/Mach-O/MSI/shebang',
    sniffExecutableContent(Buffer.from([0x4d, 0x5a, 0x90, 0]), '照片.jpg') !== null
    && sniffExecutableContent(Buffer.from([0x7f, 0x45, 0x4c, 0x46]), 'noext') !== null
    && sniffExecutableContent(Buffer.from([0xfe, 0xed, 0xfa, 0xcf]), 'noext') !== null
    && sniffExecutableContent(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), 'setup.bin') !== null
    && sniffExecutableContent(Buffer.from('#!/bin/sh\necho hi'), 'readme.txt') === null
    && sniffExecutableContent(Buffer.from('#!/bin/sh\necho hi'), 'noext') !== null
    && sniffExecutableContent(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), '舊文件.doc') === null
    && sniffExecutableContent(Buffer.from('%PDF-1.7'), 'a.pdf') === null);
  // 整合：exe 副檔名、改名偽裝（jpg 內容 MZ）、無副檔名 MZ 都回 415 且不落磁碟
  for (const [label, name, type, body] of [
    ['exe', 'setup.exe', 'application/octet-stream', Buffer.from('MZxxxx')],
    ['改名 jpg', 'photo.jpg', 'image/jpeg', Buffer.from([0x4d, 0x5a, 0x90, 0, 1, 2])],
    ['無副檔名', 'setup', 'application/octet-stream', Buffer.from([0x4d, 0x5a, 0x90, 0])],
    ['雙副檔名', '報告.exe.pdf', 'application/pdf', Buffer.from('%PDF-fake')],
  ]) {
    const id = `evil${label.length}${name.length}pad`.replace(/[^A-Za-z0-9_-]/g, 'x').padEnd(10, '0').slice(0, 12);
    const t = token({ fileId: id, op: 'upload', name, size: body.length, type });
    r = await fetch(`${base}/files/${id}/chunk?offset=0`, {
      method: 'PUT', headers: { 'x-file-token': t }, body,
    });
    check(`上傳封鎖 ${label} 回 415`, r.status === 415, `status=${r.status}`);
  }
  // magic bytes 切在兩個 chunk：complete 時再嗅探並刪檔
  const splitId = 'splitevil1';
  const splitToken = token({ fileId: splitId, op: 'upload', name: 'photo.png', size: 6, type: 'image/png' });
  await fetch(`${base}/files/${splitId}/chunk?offset=0`, {
    method: 'PUT', headers: { 'x-file-token': splitToken }, body: Buffer.from([0x4d]),
  });
  await fetch(`${base}/files/${splitId}/chunk?offset=1`, {
    method: 'PUT', headers: { 'x-file-token': splitToken }, body: Buffer.from([0x5a, 0x90, 0, 1, 2]),
  });
  r = await fetch(`${base}/files/${splitId}/complete`, { method: 'POST', headers: { 'x-file-token': splitToken } });
  check('magic bytes 切分 complete 嗅探拒絕 415', r.status === 415);
  check('complete 嗅探命中已刪檔', !existsSync(join(storageDir, 'files', splitId)));
  // 舊資料：手動放入 exe meta+data，下載也被擋
  const legacyId = 'legacyexe1';
  mkdirSync(join(storageDir, 'files', legacyId), { recursive: true });
  writeFileSync(join(storageDir, 'files', legacyId, 'data'), Buffer.from([0x4d, 0x5a, 1, 2]));
  writeFileSync(join(storageDir, 'files', legacyId, 'meta.json'), JSON.stringify({
    fileId: legacyId, name: 'old.exe', size: 4, type: 'application/octet-stream', complete: true,
  }));
  const legacyDl = token({ fileId: legacyId, op: 'download', name: 'old.exe', size: 4, type: 'application/octet-stream' });
  r = await fetch(`${base}/files/${legacyId}?token=${encodeURIComponent(legacyDl)}`);
  check('舊存可執行檔下載拒絕 415', r.status === 415);
  rmSync(join(storageDir, 'files', legacyId), { recursive: true, force: true });

  // ---------- 短效 token：長效簽發被拒（Worker 需同步 exp<=iat+900） ----------
  check('token TTL 上限 15 分鐘', FILE_TOKEN_MAX_TTL_SEC === 900);
  const nowSec = Math.floor(Date.now() / 1000);
  const longToken = makeFileToken(SECRET, { fileId, op: 'download', iat: nowSec, exp: nowSec + 3600 });
  check('長效 token（1 小時）驗證拒絕', verifyFileToken(SECRET, longToken).ok === false);
  const noIatLong = makeFileToken(SECRET, { fileId, op: 'download', exp: nowSec + 86400 });
  check('無 iat 長效 token 驗證拒絕', verifyFileToken(SECRET, noIatLong).ok === false);
  const shortToken = makeFileToken(SECRET, { fileId, op: 'download', iat: nowSec, exp: nowSec + 900 });
  check('短效 token（15 分鐘）驗證通過', verifyFileToken(SECRET, shortToken).ok === true);
  r = await fetch(`${base}/files/${fileId}?token=${encodeURIComponent(longToken)}`);
  check('長效 token 下載回 401', r.status === 401);

  // 配額（已用 1000，配額 4096；再傳 3500 應被拒）
  const bigId = 'bigfile001';
  const bigToken = token({ fileId: bigId, op: 'upload', name: 'big.bin', size: 3500, type: 'application/octet-stream' });
  r = await fetch(`${base}/files/${bigId}/chunk?offset=0`, {
    method: 'PUT', headers: { 'x-file-token': bigToken }, body: Buffer.alloc(3500, 0x62),
  });
  check('配額超過拒絕 507', r.status === 507);

  // 路徑穿越 fileId
  r = await fetch(`${base}/files/..%2F..%2Fetc/status`, { headers: { 'x-file-token': upToken } });
  check('fileId 路徑穿越拒絕', r.status === 400 || r.status === 403 || r.status === 404);

  // ---------- 併發與慢速上傳限制（獨立 app：併發 1、閒置 1 秒、最低速率寬限 200ms） ----------
  {
    const slowStorage = mkdtempSync(join(tmpdir(), 'frc-test-slow-'));
    const appS = createApp({
      secret: SECRET, workerUrl, port: 0, storageDir: slowStorage, quotaBytes: 100 * 1024 * 1024,
      smtp: { host: 'smtp.gmail.com', port: 587, user: '', pass: '', from: '', secureStartTls: true },
      tunnel: { mode: 'off' }, transcode: { enabled: false },
      maxConcurrentUploads: 1, uploadIdleTimeoutMs: 1000, uploadChunkTimeoutMs: 10000,
      uploadMinBytesPerSec: 100000, uploadRateGraceMs: 200,
    }, { toConsole: false });
    const addrS = await appS.start({ worker: false, tunnel: false });
    const baseS = `http://127.0.0.1:${addrS.port}`;
    const rawChunk = (id, t, bodyLen) => {
      const req = http.request(`${baseS}/files/${id}/chunk?offset=0`, {
        method: 'PUT',
        headers: { 'x-file-token': t, 'content-length': bodyLen },
      });
      const response = new Promise((resolve) => {
        req.on('response', (res) => {
          const parts = [];
          res.on('data', (c) => parts.push(c));
          res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts).toString() }));
        });
        req.on('error', (e) => resolve({ status: 0, body: e.message }));
      });
      return { req, response };
    };
    // 佔住唯一併發名額（送一半不結束），第二個上傳應回 429
    const holdId = 'holdfile01';
    const holdToken = token({ fileId: holdId, op: 'upload', name: 'a.mp4', size: 100, type: 'video/mp4' });
    const hold = rawChunk(holdId, holdToken, 100);
    hold.req.write(Buffer.alloc(10, 0x61));
    await sleep(150);
    const secondId = 'secondfile1';
    const secondToken = token({ fileId: secondId, op: 'upload', name: 'b.mp4', size: 10, type: 'video/mp4' });
    r = await fetch(`${baseS}/files/${secondId}/chunk?offset=0`, {
      method: 'PUT', headers: { 'x-file-token': secondToken }, body: Buffer.alloc(10, 0x62),
    });
    check('同時上傳達上限回 429+Retry-After', r.status === 429 && r.headers.get('retry-after') === '5');
    await r.text();
    // 閒置逾時：hold 連線 1 秒無資料 -> 408，名額釋放
    const holdRes = await hold.response;
    check('慢速/閒置上傳回 408', holdRes.status === 408, JSON.stringify(holdRes));
    hold.req.destroy();
    await sleep(100);
    r = await fetch(`${baseS}/files/${secondId}/chunk?offset=0`, {
      method: 'PUT', headers: { 'x-file-token': secondToken }, body: Buffer.alloc(10, 0x62),
    });
    check('逾時後併發名額釋放可再上傳', r.status === 200);
    await r.text();
    // 最低速率：寬限 200ms 後仍遠低於 100KB/s -> 408
    const dripId = 'dripfile01';
    const dripToken = token({ fileId: dripId, op: 'upload', name: 'c.mp4', size: 100000, type: 'video/mp4' });
    const drip = rawChunk(dripId, dripToken, 100000);
    drip.req.write(Buffer.alloc(10, 0x63));
    await sleep(500);
    drip.req.write(Buffer.alloc(10, 0x63));
    const dripRes = await drip.response;
    check('低於最低速率上傳回 408', dripRes.status === 408, JSON.stringify(dripRes));
    drip.req.destroy();
    // chunk 大小上限：宣告超過 16MB 直接 413（不需送完整 body）
    const bigChunkId = 'bigchunk01';
    const bigChunkToken = token({ fileId: bigChunkId, op: 'upload', name: 'd.mp4', size: 64 * 1024 * 1024, type: 'video/mp4' });
    const bigChunk = rawChunk(bigChunkId, bigChunkToken, 16 * 1024 * 1024 + 1);
    bigChunk.req.write(Buffer.alloc(1024, 0x64));
    const bigChunkRes = await bigChunk.response;
    check('chunk 超過 16MB 回 413', bigChunkRes.status === 413, JSON.stringify(bigChunkRes));
    bigChunk.req.destroy();
    await appS.stop().catch(() => {});
    rmSync(slowStorage, { recursive: true, force: true });
  }

  // SMTP 直接寄信（mock，明文）
  await sendMail(cfg.smtp, { to: 'student@example.com', subject: '驗證碼通知', text: '你的驗證碼是 123456' });
  const msg = smtpState.messages[smtpState.messages.length - 1];
  const subjectLine = msg.data.split('\r\n').find((l) => l.startsWith('Subject:'));
  const decodedSubject = Buffer.from(subjectLine.match(/B\?([^?]+)\?=/)[1], 'base64').toString('utf8');
  const bodyB64 = msg.data.split('\r\n\r\n')[1].replace(/\r\n/g, '');
  const decodedBody = Buffer.from(bodyB64, 'base64').toString('utf8');
  check('mock SMTP 收到信（AUTH LOGIN）', smtpState.authUser === 'team@example.com');
  check('SMTP 主旨 UTF-8 正確', decodedSubject === '驗證碼通知');
  check('SMTP 內文 UTF-8 正確', decodedBody === '你的驗證碼是 123456');
  check('SMTP 寄件者為自有網域', msg.mailFrom.includes('noreply@example.com'));

  // heartbeat + poll/result（email job）
  await app.heartbeatOnce();
  const hb = workerState.heartbeats[workerState.heartbeats.length - 1];
  check('heartbeat 格式', hb.version && hb.capabilities.judge === true && hb.capabilities.mail === true &&
    hb.storage.quotaBytes === 4096 && 'tunnelUrl' in hb);
  workerState.jobs.push({
    id: 'job-email-1', type: 'email',
    payload: { to: 'a@example.com', subject: '測試信', text: '內文測試' },
  });
  await app.pollOnce(1000);
  const emailResult = await waitFor(() => workerState.results.get('job-email-1'));
  check('poll/result email job', emailResult?.ok === true);
  check('Worker 收到簽章皆正確', workerState.badSignatures === 0);

  // migrate-drive job（mock 下載來源，含 redirect）
  workerState.jobs.push({
    id: 'job-migrate-1', type: 'migrate-drive',
    payload: { driveFileId: 'driveFile123', newFileId: 'migrated01', name: '講義.pdf', type: 'application/pdf' },
  });
  await app.pollOnce(1000);
  const migResult = await waitFor(() => workerState.results.get('job-migrate-1'));
  check('migrate-drive job 成功', migResult?.ok === true && migResult.result.fileId === 'migrated01' &&
    migResult.result.size === driveContent.length, JSON.stringify(migResult));
  const migDl = token({ fileId: 'migrated01', op: 'download', name: '講義.pdf', size: driveContent.length, type: 'application/pdf' });
  r = await fetch(`${base}/files/migrated01?token=${encodeURIComponent(migDl)}`);
  check('migrate 後可下載且內容一致', r.status === 200 &&
    Buffer.from(await r.arrayBuffer()).equals(driveContent));
  // migrate 危險類型失敗
  workerState.jobs.push({
    id: 'job-migrate-2', type: 'migrate-drive',
    payload: { driveFileId: 'driveFile123', newFileId: 'migrated02', name: 'evil.js', type: 'text/javascript' },
  });
  await app.pollOnce(1000);
  const mig2 = await waitFor(() => workerState.results.get('job-migrate-2'));
  check('migrate-drive 危險類型回 ok:false', mig2?.ok === false && typeof mig2.error === 'string');

  // email 未設定時 job 回 ok:false（另開 app 實例、共用 mock worker）
  const app2 = createApp({ ...cfg, port: 0, smtp: { host: 'smtp.gmail.com', port: 587, user: '', pass: '', from: '', secureStartTls: true } },
    { toConsole: false });
  check('SMTP 未設定 capabilities.mail=false', app2.capabilities().mail === false);
  await app2.executeJob({ id: 'job-email-noconfig', type: 'email', payload: { to: 'a@example.com', subject: 's', text: 't' } });
  const noCfg = workerState.results.get('job-email-noconfig');
  check('SMTP 未設定 email job ok:false', noCfg?.ok === false);

  // ---------- 校園受限網路降級：mailApi / tunnel 協定 / 佇列模式 ----------
  // 設定預設值：mailApi 關閉、tunnel.protocol=auto、亂填 protocol 回 auto
  const defCfg = normalizeConfig({}, storageDir);
  check('預設 mailApi 關閉且 protocol=auto', defCfg.mailApi.provider === '' && defCfg.tunnel.protocol === 'auto' &&
    mailConfigured(defCfg) === false);
  check('tunnel.protocol 亂填回 auto', normalizeConfig({ tunnel: { protocol: 'bogus' } }, storageDir).tunnel.protocol === 'auto');

  // mock 寄信 API（本機 http server，baseUrl 覆寫 origin；正式走 HTTPS 443）
  const mailApiState = { requests: [] };
  const mockMailApi = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let body = null;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* 非 JSON */ }
    mailApiState.requests.push({ method: req.method, url: req.url, headers: req.headers, body });
    if (body?.subject === 'FAILAPI') { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{"error":"unauthorized"}'); return; }
    res.writeHead(req.url === '/v3/smtp/email' ? 201 : 200, { 'content-type': 'application/json' });
    res.end('{"id":"mock-id"}');
  });
  await new Promise((r) => mockMailApi.listen(0, '127.0.0.1', r));
  const mailApiBase = `http://127.0.0.1:${mockMailApi.address().port}`;
  const noSmtp = { host: 'smtp.gmail.com', port: 587, user: '', pass: '', from: '', secureStartTls: true };

  // Brevo：只有 mailApi 設定時直接走 API
  const brevoCfg = normalizeConfig({
    secret: SECRET, workerUrl, port: 0, storageDir, smtp: noSmtp,
    mailApi: { provider: 'brevo', apiKey: 'test-brevo-key', from: 'FRC 7526 <noreply@example.com>', baseUrl: mailApiBase },
    tunnel: { mode: 'off' },
  }, storageDir);
  check('只有 mailApi 時 mailConfigured=true', mailConfigured(brevoCfg) === true);
  let mailRes = await sendMailWithFallback(brevoCfg, { to: 'student@example.com', subject: '驗證碼', text: '代碼 654321' });
  let apiReq = mailApiState.requests[mailApiState.requests.length - 1];
  check('mailApi Brevo 寄送成功 via=mailApi', mailRes.ok === true && mailRes.via === 'mailApi' && mailRes.provider === 'brevo');
  check('Brevo 請求格式（路徑/api-key/sender/to/textContent）',
    apiReq.method === 'POST' && apiReq.url === '/v3/smtp/email' &&
    apiReq.headers['api-key'] === 'test-brevo-key' &&
    apiReq.body.sender.email === 'noreply@example.com' && apiReq.body.sender.name === 'FRC 7526' &&
    apiReq.body.to[0].email === 'student@example.com' && apiReq.body.textContent === '代碼 654321');

  // Resend 格式
  mailRes = await sendMailViaApi(
    { provider: 'resend', apiKey: 'test-resend-key', from: 'noreply@example.com', baseUrl: mailApiBase },
    { to: ['a@example.com', 'b@example.com'], subject: '通知', text: '內文' });
  apiReq = mailApiState.requests[mailApiState.requests.length - 1];
  check('mailApi Resend 請求格式（路徑/Bearer/from/to/text）',
    mailRes.via === 'mailApi' && apiReq.url === '/emails' &&
    apiReq.headers.authorization === 'Bearer test-resend-key' &&
    apiReq.body.from === 'noreply@example.com' && apiReq.body.to.length === 2 && apiReq.body.text === '內文');

  // SMTP 連不上（模擬 587 被擋）-> 自動改走 mailApi
  const closedPort = await new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => { const port = srv.address().port; srv.close(() => resolve(port)); });
  });
  const fallbackCfg = normalizeConfig({
    secret: SECRET, workerUrl, port: 0, storageDir,
    smtp: { host: '127.0.0.1', port: closedPort, user: 'team@example.com', pass: 'app-password', from: 'noreply@example.com', secureStartTls: false },
    mailApi: { provider: 'brevo', apiKey: 'test-brevo-key', from: 'noreply@example.com', baseUrl: mailApiBase },
    tunnel: { mode: 'off' },
  }, storageDir);
  mailRes = await sendMailWithFallback(fallbackCfg, { to: 'student@example.com', subject: '降級寄信', text: 'SMTP 被擋時改走 API' });
  check('SMTP 失敗自動降級 mailApi', mailRes.ok === true && mailRes.via === 'mailApi');

  // SMTP 正常時不碰 API
  const apiCountBefore = mailApiState.requests.length;
  mailRes = await sendMailWithFallback(normalizeConfig({ ...cfg, mailApi: brevoCfg.mailApi }, storageDir),
    { to: 'student@example.com', subject: 'SMTP 優先', text: '走 SMTP' });
  check('SMTP 正常時 via=smtp 且不呼叫 API', mailRes.via === 'smtp' && mailApiState.requests.length === apiCountBefore);

  // API 失敗：錯誤含 HTTP 狀態、不外洩 apiKey
  let apiErr = null;
  try {
    await sendMailViaApi(
      { provider: 'brevo', apiKey: 'test-brevo-key', from: 'noreply@example.com', baseUrl: mailApiBase },
      { to: 'a@example.com', subject: 'FAILAPI', text: 'x' });
  } catch (e) { apiErr = e; }
  check('mailApi 失敗拋錯且不外洩金鑰', apiErr !== null && apiErr.message.includes('401') && !apiErr.message.includes('test-brevo-key'));

  // email job 只靠 mailApi 也能完成（capabilities.mail=true）
  const app3 = createApp(brevoCfg, { toConsole: false });
  check('只有 mailApi 時 capabilities.mail=true', app3.capabilities().mail === true);
  await app3.executeJob({ id: 'job-email-api', type: 'email', payload: { to: 'a@example.com', subject: 'API 信', text: '內文' } });
  check('email job 經 mailApi 完成', workerState.results.get('job-email-api')?.ok === true);
  mockMailApi.close();

  // tunnel 參數組裝（quic/http2、quick/named）
  const quickArgs = buildTunnelArgs({ port: 8787, tunnel: { mode: 'quick' } }, 'quic');
  check('tunnel quick+quic 參數', JSON.stringify(quickArgs) ===
    JSON.stringify(['tunnel', '--protocol', 'quic', '--url', 'http://127.0.0.1:8787']));
  const namedArgs = buildTunnelArgs({ port: 8787, tunnel: { mode: 'named', token: 'tok123' } }, 'http2');
  check('tunnel named+http2 參數', JSON.stringify(namedArgs) ===
    JSON.stringify(['tunnel', '--protocol', 'http2', 'run', '--token', 'tok123']));

  // Tailscale Funnel 備援模式：參數組裝與 ts.net 網址解析
  check('tunnel funnel 參數', JSON.stringify(buildTunnelArgs({ port: 8787, tunnel: { mode: 'funnel' } }, 'quic')) ===
    JSON.stringify(['funnel', '8787']));
  check('funnel 解析 ts.net 網址',
    parseTunnelUrl('Available on the internet:\nhttps://frc-server.tail1234.ts.net/\n', 'funnel') ===
      'https://frc-server.tail1234.ts.net');
  check('quick 解析 trycloudflare 網址',
    parseTunnelUrl('INF | https://abc-def.trycloudflare.com |', 'quick') === 'https://abc-def.trycloudflare.com');
  check('無網址時 parseTunnelUrl=null', parseTunnelUrl('starting...', 'funnel') === null &&
    parseTunnelUrl('starting...', 'quick') === null);
  const funnelTunnel = new Tunnel(
    normalizeConfig({ port: 8787, tunnel: { mode: 'funnel' } }, storageDir),
    { info: () => {}, warn: () => {}, error: () => {} }, storageDir, () => {});
  funnelTunnel.noteFailure(); funnelTunnel.noteFailure();
  check('funnel 失敗不切換 cloudflared 協定且 url 初始 null',
    funnelTunnel.url === null && funnelTunnel.currentProtocol === 'quic');

  // 協定狀態機：auto 先 QUIC、連續失敗達門檻改 http2；固定模式不切換
  check('protocol 初始值 auto->quic / http2->http2',
    initialTunnelProtocol('auto') === 'quic' && initialTunnelProtocol('http2') === 'http2' &&
    initialTunnelProtocol('quic') === 'quic');
  check('auto QUIC 連續失敗改 http2',
    nextTunnelProtocol('auto', 'quic', 1) === 'quic' && nextTunnelProtocol('auto', 'quic', 2) === 'http2' &&
    nextTunnelProtocol('auto', 'http2', 5) === 'http2');
  check('固定 quic/http2 不自動切換',
    nextTunnelProtocol('quic', 'quic', 9) === 'quic' && nextTunnelProtocol('http2', 'http2', 9) === 'http2');
  const tunnelLogs = [];
  const fakeLogger = { info: (m) => tunnelLogs.push(m), warn: (m) => tunnelLogs.push(m), error: (m) => tunnelLogs.push(m) };
  const autoTunnel = new Tunnel(
    normalizeConfig({ port: 8787, tunnel: { mode: 'quick', protocol: 'auto' } }, storageDir),
    fakeLogger, storageDir, () => {});
  autoTunnel.noteFailure();
  const afterOne = autoTunnel.currentProtocol;
  autoTunnel.noteFailure();
  check('Tunnel auto 連續失敗兩次切 http2', afterOne === 'quic' && autoTunnel.currentProtocol === 'http2');

  // heartbeat tunnelUrl=null 仍送出（佇列模式）+ 狀態頁明示
  check('tunnel 未連通時 state.tunnelUrl=null', app.state.tunnelUrl === null);
  await app.heartbeatOnce();
  const hbNull = workerState.heartbeats[workerState.heartbeats.length - 1];
  check('heartbeat tunnelUrl=null 仍送出且判題/寄信能力照常',
    hbNull.tunnelUrl === null && hbNull.capabilities.judge === true && hbNull.capabilities.mail === true);
  const queuePage = await (await fetch(`${base}/`)).text();
  check('狀態頁明示佇列模式', queuePage.includes('佇列模式：判題/寄信正常，影片上傳停用'));

  // ---------- ffmpeg 轉檔：mock ffmpeg 佇列 + variant 下載 ----------
  check('isVideoFile 判斷', isVideoFile('a.mp4', '') && isVideoFile('a.bin', 'video/mp4') && !isVideoFile('a.pdf', 'application/pdf'));
  const tcArgs = buildTranscodeArgs({ input: 'in', output: 'out', maxHeight: 720 });
  check('轉檔參數 720p 上限/2.5Mbps/faststart',
    tcArgs.join(' ').includes('scale=-2:min(ih\\,720)') && tcArgs.includes('2500k') && tcArgs.includes('+faststart'));
  check('縮圖參數', buildThumbArgs({ input: 'in', output: 't.jpg' }).join(' ').includes('scale=480:-2'));
  const thumbArgs = buildThumbArgs({ input: 'in', output: 't.jpg' });
  const whitelistOk = (args) => {
    const i = args.indexOf('-protocol_whitelist');
    return i >= 0 && args[i + 1] === 'file,pipe' && i < args.indexOf('-i') && args.includes('-nostdin');
  };
  check('ffmpeg protocol whitelist file,pipe（轉檔+縮圖）', whitelistOk(tcArgs) && whitelistOk(thumbArgs));

  // 轉檔佇列上限：maxQueue=2（執行中1+等待1），其後延後 2 支、再其後明確拒絕
  {
    const qLogger = { info: () => {}, warn: () => {}, error: () => {} };
    const q = new TranscodeQueue(
      { storageDir, transcode: { enabled: true, maxQueue: 2, timeoutMs: 60000, stallTimeoutMs: 60000 } },
      qLogger, storageDir, { isBusy: () => true }); // 判題忙碌中，current 停在等待，不真的跑 ffmpeg
    const states = ['qvideo0001', 'qvideo0002', 'qvideo0003', 'qvideo0004', 'qvideo0005']
      .map((id) => q.enqueue(id, { name: `${id}.mp4`, type: 'video/mp4' }).state);
    check('轉檔佇列滿：queued->deferred->rejected 明確狀態',
      JSON.stringify(states) === JSON.stringify(
        ['queued', 'queued', 'deferred_queue_full', 'deferred_queue_full', 'rejected_queue_full']),
      states.join(','));
    check('statusFor 回延後/拒絕狀態且 status 顯示上限',
      q.statusFor('qvideo0003')?.state === 'deferred_queue_full'
      && q.statusFor('qvideo0005')?.state === 'rejected_queue_full'
      && q.status().maxQueue === 2 && q.status().queueFull === true && q.status().rejected === 1);
    check('重複 enqueue 回 duplicate', q.enqueue('qvideo0001', { name: 'x.mp4', type: 'video/mp4' }).state === 'duplicate');
    q.stop();
  }
  const prog = parseFfmpegProgress('Duration: 00:01:40.00, start: 0\nframe= 100 time=00:00:25.00 bitrate=1');
  check('ffmpeg 進度解析 time=/Duration', prog.durationSec === 100 && prog.timeSec === 25 && prog.percent === 25);

  if (process.platform === 'win32') {
    skip('mock ffmpeg 轉檔佇列與 variant 下載', 'Windows 無 shebang mock，改以真 ffmpeg 驗證');
  } else {
    const tcStorage = mkdtempSync(join(tmpdir(), 'frc-test-transcode-'));
    const mockFfmpeg = join(tcStorage, 'mock-ffmpeg');
    writeFileSync(mockFfmpeg, [
      '#!/usr/bin/env node',
      "const fs = require('fs');",
      'const out = process.argv[process.argv.length - 1];',
      "console.error('Duration: 00:00:10.00, start: 0.000000');",
      "console.error('frame= 50 time=00:00:05.00 bitrate=2000kbits/s');",
      'setTimeout(() => {',
      "  fs.writeFileSync(out, out.includes('thumb') ? 'FAKE-JPEG' : 'FAKE-STREAM-MP4');",
      '}, 600);',
      '',
    ].join('\n'));
    chmodSync(mockFfmpeg, 0o755);
    const appT = createApp({
      secret: SECRET, workerUrl, port: 0, storageDir: tcStorage, quotaBytes: 100 * 1024 * 1024,
      smtp: noSmtp, tunnel: { mode: 'off' },
      transcode: { enabled: true, maxHeight: 720, ffmpegPath: mockFfmpeg },
    }, { toConsole: false });
    const addrT = await appT.start({ worker: false, tunnel: false });
    const baseT = `http://127.0.0.1:${addrT.port}`;
    const videoContent = Buffer.from('ORIGINAL-VIDEO-BYTES-'.repeat(20));
    const vId = 'video00001';
    const vUp = token({ fileId: vId, op: 'upload', name: 'lesson.mp4', size: videoContent.length, type: 'video/mp4' });
    const vDl = token({ fileId: vId, op: 'download', name: 'lesson.mp4', size: videoContent.length, type: 'video/mp4' });
    await fetch(`${baseT}/files/${vId}/chunk?offset=0`, { method: 'PUT', headers: { 'x-file-token': vUp }, body: videoContent });
    r = await fetch(`${baseT}/files/${vId}/complete`, { method: 'POST', headers: { 'x-file-token': vUp } });
    check('影片上傳 complete 觸發轉檔佇列', r.status === 200 &&
      (appT.transcode.status().current?.fileId === vId || appT.transcode.status().pending > 0));
    // 轉檔完成前：variant=stream 回原檔（不 404）、variant=thumb 回 404
    r = await fetch(`${baseT}/files/${vId}?variant=stream&token=${encodeURIComponent(vDl)}`);
    check('串流版未就緒 variant=stream 回原檔', r.status === 200 &&
      Buffer.from(await r.arrayBuffer()).equals(videoContent));
    r = await fetch(`${baseT}/files/${vId}?variant=thumb&token=${encodeURIComponent(vDl)}`);
    check('縮圖未就緒 variant=thumb 回 404', r.status === 404);
    const tcDone = await waitFor(() =>
      existsSync(join(tcStorage, 'files', vId, 'stream.mp4')) &&
      existsSync(join(tcStorage, 'files', vId, 'thumb.jpg')), 15000);
    check('mock ffmpeg 產生 stream.mp4 + thumb.jpg', Boolean(tcDone));
    r = await fetch(`${baseT}/files/${vId}?variant=stream&token=${encodeURIComponent(vDl)}`);
    check('轉檔後 variant=stream 回串流版', r.status === 200 &&
      (r.headers.get('content-type') || '').includes('video/mp4') &&
      (await r.text()) === 'FAKE-STREAM-MP4');
    r = await fetch(`${baseT}/files/${vId}?variant=stream&token=${encodeURIComponent(vDl)}`,
      { headers: { range: 'bytes=0-3' } });
    check('variant=stream 支援 Range 206', r.status === 206 && (await r.text()) === 'FAKE');
    r = await fetch(`${baseT}/files/${vId}?variant=thumb&token=${encodeURIComponent(vDl)}`);
    check('variant=thumb 回縮圖', r.status === 200 &&
      (r.headers.get('content-type') || '').includes('image/jpeg') && (await r.text()) === 'FAKE-JPEG');
    r = await fetch(`${baseT}/files/${vId}?token=${encodeURIComponent(vDl)}`);
    check('原檔保留可下載', Buffer.from(await r.arrayBuffer()).equals(videoContent));
    r = await fetch(`${baseT}/files/${vId}/status`, { headers: { 'x-file-token': vDl } });
    const vStatus = await r.json();
    check('status 回 variantReady', vStatus.variantReady?.stream === true && vStatus.variantReady?.thumb === true);
    r = await fetch(`${baseT}/files/${vId}?variant=bogus&token=${encodeURIComponent(vDl)}`);
    check('variant 亂填回 400', r.status === 400);
    await appT.stop().catch(() => {});

    // ffmpeg 逾時：mock 睡 10 秒、timeoutMs=800 -> 約 0.8 秒被殺並標記失敗（不卡佇列）
    const sleepyFfmpeg = join(tcStorage, 'sleepy-ffmpeg');
    writeFileSync(sleepyFfmpeg, [
      '#!/usr/bin/env node',
      "console.error('Duration: 00:10:00.00, start: 0');",
      'setTimeout(() => {}, 10000);',
      '',
    ].join('\n'));
    chmodSync(sleepyFfmpeg, 0o755);
    const timeoutId = 'timeoutvid1';
    mkdirSync(join(tcStorage, 'files', timeoutId), { recursive: true });
    writeFileSync(join(tcStorage, 'files', timeoutId, 'data'), Buffer.from('fake-video'));
    const qTimeout = new TranscodeQueue(
      { storageDir: tcStorage, transcode: { enabled: true, maxHeight: 720, ffmpegPath: sleepyFfmpeg, timeoutMs: 800, stallTimeoutMs: 60000, maxQueue: 5 } },
      { info: () => {}, warn: () => {}, error: () => {} }, tcStorage, {});
    const tcStart = Date.now();
    qTimeout.enqueue(timeoutId, { name: 'slow.mp4', type: 'video/mp4' });
    const timedOut = await waitFor(() => qTimeout.status().failed === 1, 6000);
    check('ffmpeg 轉檔逾時殺除並標記失敗', Boolean(timedOut)
      && Date.now() - tcStart < 6000
      && (qTimeout.status().lastError || '').includes('逾時'),
      JSON.stringify(qTimeout.status()));
    qTimeout.stop();
    rmSync(tcStorage, { recursive: true, force: true });
  }

  // 真 ffmpeg 小影片（本機有 ffmpeg 才跑）
  let hasFfmpeg = false;
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'pipe' }); hasFfmpeg = true; } catch { hasFfmpeg = false; }
  if (!hasFfmpeg) {
    skip('真 ffmpeg 轉檔小影片', '本機無 ffmpeg');
  } else {
    const realStorage = mkdtempSync(join(tmpdir(), 'frc-test-ffmpeg-'));
    const tinyMp4 = join(realStorage, 'tiny.mp4');
    execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=duration=2:size=640x480:rate=10',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-shortest',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', tinyMp4], { stdio: 'pipe' });
    const tinyContent = readFileSync(tinyMp4);
    const appR = createApp({
      secret: SECRET, workerUrl, port: 0, storageDir: realStorage, quotaBytes: 100 * 1024 * 1024,
      smtp: noSmtp, tunnel: { mode: 'off' },
      transcode: { enabled: true, maxHeight: 720, ffmpegPath: 'ffmpeg' },
    }, { toConsole: false });
    const addrR = await appR.start({ worker: false, tunnel: false });
    const baseR = `http://127.0.0.1:${addrR.port}`;
    const rId = 'realvideo1';
    const rUp = token({ fileId: rId, op: 'upload', name: 'tiny.mp4', size: tinyContent.length, type: 'video/mp4' });
    const rDl = token({ fileId: rId, op: 'download', name: 'tiny.mp4', size: tinyContent.length, type: 'video/mp4' });
    await fetch(`${baseR}/files/${rId}/chunk?offset=0`, { method: 'PUT', headers: { 'x-file-token': rUp }, body: tinyContent });
    await fetch(`${baseR}/files/${rId}/complete`, { method: 'POST', headers: { 'x-file-token': rUp } });
    const realDone = await waitFor(() =>
      existsSync(join(realStorage, 'files', rId, 'stream.mp4')) &&
      existsSync(join(realStorage, 'files', rId, 'thumb.jpg')), 30000);
    check('真 ffmpeg 產生 stream.mp4 + thumb.jpg', Boolean(realDone),
      JSON.stringify(appR.transcode.status()));
    if (realDone) {
      const thumbBytes = readFileSync(join(realStorage, 'files', rId, 'thumb.jpg'));
      check('真縮圖為 JPEG', thumbBytes[0] === 0xff && thumbBytes[1] === 0xd8);
      r = await fetch(`${baseR}/files/${rId}?variant=stream&token=${encodeURIComponent(rDl)}`);
      const streamBytes = Buffer.from(await r.arrayBuffer());
      check('真串流版為 MP4（ftyp）', r.status === 200 && streamBytes.subarray(4, 8).toString() === 'ftyp');
    }
    await appR.stop().catch(() => {});
    rmSync(realStorage, { recursive: true, force: true });
  }

  // ---------- Discord 通知 / 更新檢查 / 狀態頁摘要 ----------
  check('Discord webhook URL 格式判斷',
    isDiscordWebhookUrl('https://discord.com/api/webhooks/123/abc') &&
    !isDiscordWebhookUrl('https://example.com/api/webhooks/123/abc'));
  const discordSent = [];
  const notifier = new DiscordNotifier('https://discord.com/api/webhooks/123/test-token', null, {
    throttleMs: 60000,
    fetchImpl: async (url, opts) => {
      discordSent.push({ url, body: JSON.parse(opts.body) });
      return { status: 204, text: async () => '' };
    },
  });
  const sent1 = await notifier.notify('heartbeat-down', '測試異常');
  const sent2 = await notifier.notify('heartbeat-down', '測試異常（節流內不重送）');
  check('Discord 通知送出且同類節流', sent1 === true && sent2 === false && discordSent.length === 1 &&
    discordSent[0].body.content.includes('測試異常'));
  check('版本比較', compareVersions('1.1.0', '1.0.0') > 0 && compareVersions('1.0.0', '1.0.0') === 0 &&
    compareVersions('v0.9.9', '1.0.0') < 0);
  check('更新回應解析 JSON/純文字',
    parseUpdateResponse('{"version":"1.2.0","url":"https://example.com/x.zip"}').version === '1.2.0' &&
    parseUpdateResponse('1.2.0').version === '1.2.0' && parseUpdateResponse('garbage') === null);
  const upd = await checkForUpdate({ updateCheckUrl: 'https://example.com/version.json' }, '1.0.0', {
    fetchImpl: async () => ({ status: 200, text: async () => '{"version":"99.0.0","notes":"test"}' }),
  });
  check('更新檢查偵測新版', upd?.updateAvailable === true && upd.latest.version === '99.0.0');
  check('updateCheckUrl 空 = 關閉', (await checkForUpdate({ updateCheckUrl: '' }, '1.0.0')) === null);
  const summaryPage = await (await fetch(`${base}/`)).text();
  check('狀態頁一目了然摘要（在線/佇列/儲存/轉檔/最近錯誤）',
    summaryPage.includes('在線狀態') && summaryPage.includes('工作佇列') &&
    summaryPage.includes('轉檔') && summaryPage.includes('最近錯誤'));

  // 刪除檔案
  const delToken = token({ fileId, op: 'delete' });
  r = await fetch(`${base}/files/${fileId}`, { method: 'DELETE', headers: { 'x-file-token': delToken } });
  check('DELETE 檔案', r.status === 200);
  r = await fetch(`${base}/files/${fileId}?token=${encodeURIComponent(dlToken)}`);
  check('刪除後下載 404', r.status === 404);

  // 危險 API 靜態掃描（不需 JDK）
  check('危險 API 掃描 ProcessBuilder', scanDangerous('class Main{void f(){new ProcessBuilder("x");}}').length > 0);
  check('危險 API 掃描不誤擋 Scanner', scanDangerous('import java.util.Scanner; class Main{public static void main(String[] a){Scanner s=new Scanner(System.in); System.out.printf("%d", s.nextInt());}}').length === 0);
  const blocked = await judgeJava(cfg, {
    code: 'import java.net.*; public class Main{public static void main(String[] a)throws Exception{new URL("http://x");}}',
    tests: [{ input: '', output: '' }], timeLimitMs: 1000,
  });
  check('危險 API 擋下回 CE 類訊息', blocked.runs[0].statusId === 6 && blocked.runs[0].compileOutput.includes('java.net'));

  // ---------- Java 判題 / sim（有 JDK 才跑） ----------
  let hasJavac = false;
  try {
    const javacBin = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'javac') : 'javac';
    execFileSync(javacBin, ['-version'], { stdio: 'pipe' });
    hasJavac = true;
  } catch { hasJavac = false; }

  if (!hasJavac) {
    skip('judge AC/WA/CE/TLE/RE/early-stop', '本機無 JDK（JAVA_HOME/PATH 無 javac）');
    skip('sim 一課 reference 通過', '本機無 JDK');
  } else {
    const addCode = 'import java.util.Scanner; public class Main{public static void main(String[] a){Scanner s=new Scanner(System.in); System.out.println(s.nextInt()+s.nextInt());}}';
    let res = await judgeJava(cfg, { code: addCode, tests: [{ input: '1 2\n', output: '3\n' }, { input: '10 20\n', output: '30\n' }], timeLimitMs: 3000 });
    check('judge AC（兩組全過）', res.runs.length === 2 && res.runs.every((x) => x.statusId === 3));
    res = await judgeJava(cfg, { code: addCode, tests: [{ input: '1 2\n', output: '999\n' }, { input: '1 1\n', output: '2\n' }], timeLimitMs: 3000 });
    check('judge WA early-stop', res.runs.length === 1 && res.runs[0].statusId === 3 && res.runs[0].stdout.trim() === '3');
    res = await judgeJava(cfg, { code: 'public class Main{public static void main(String[] a){ syntax error }}', tests: [{ input: '', output: '' }], timeLimitMs: 3000 });
    check('judge CE statusId=6', res.runs[0].statusId === 6 && res.runs[0].compileOutput.length > 0);
    res = await judgeJava(cfg, { code: 'public class Main{public static void main(String[] a){while(true){}}}', tests: [{ input: '', output: '' }], timeLimitMs: 1000 });
    check('judge TLE statusId=5', res.runs[0].statusId === 5);
    res = await judgeJava(cfg, { code: 'public class Main{public static void main(String[] a){throw new RuntimeException("boom");}}', tests: [{ input: '', output: '' }], timeLimitMs: 3000 });
    check('judge RE statusId=7', res.runs[0].statusId === 7);

    const here = dirname(fileURLToPath(import.meta.url));
    const refCandidates = [
      join(here, '..', '..', 'frc-7526-merged', 'server', 'harness', 'tests', 'wpilib-2', 'reference.java'),
      join(here, '..', 'app', 'starters', 'wpilib-2.java'),
    ];
    const refPath = refCandidates.find((p) => existsSync(p));
    if (!refPath) skip('sim 一課 reference 通過', '找不到 reference.java');
    else {
      const simRes = await runSim(cfg, { lessonId: 'wpilib-2', code: readFileSync(refPath, 'utf8') });
      check('sim wpilib-2 reference 通過', simRes.ok === true && simRes.passed === true, JSON.stringify(simRes).slice(0, 300));
    }
    // sim 白名單外拒絕
    let threw = false;
    try { await runSim(cfg, { lessonId: 'not-a-lesson', code: 'class X{}' }); } catch { threw = true; }
    check('sim lessonId 白名單外拒絕', threw);
  }
} finally {
  await app.stop().catch(() => {});
  mockWorker.close(); mockSmtp.close(); mockDrive.close();
  rmSync(storageDir, { recursive: true, force: true });
}

console.log(results.join('\n'));
console.log(`\n總計：PASS ${passed} / FAIL ${failed} / SKIP ${skipped}`);
process.exit(failed > 0 ? 1 : 0);
