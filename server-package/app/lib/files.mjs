// 檔案服務：分段上傳（斷點續傳）、Range 下載、刪除、配額、CORS、rate limit
// 資安：可執行檔/腳本封鎖（副檔名全段檢查+內容 magic bytes 嗅探）、短效 token、
//       同時上傳上限、慢速/閒置上傳逾時、chunk 大小上限
// 儲存：storageDir/files/<fileId>/data + meta.json（原檔名不落磁碟路徑，僅存 meta）
import { createReadStream } from 'node:fs';
import { mkdir, stat, readdir, rm, writeFile, readFile, appendFile, open } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { verifyFileToken, FILE_ID_RE } from './util.mjs';

export const MAX_CHUNK_BYTES = 16 * 1024 * 1024;

// 可執行檔 / 腳本 / 安裝包 / 巨集文件 / 網頁主動內容：一律拒絕上傳與下載。
// 影片/圖片/文件（pdf/docx/xlsx/pptx）/CAD（step/stl/dwg/sldprt/f3d 等）/壓縮檔不在此列。
const DANGEROUS_EXT = new Set([
  // Windows 執行檔與系統元件
  '.exe', '.dll', '.com', '.scr', '.cpl', '.ocx', '.sys', '.drv', '.pif', '.gadget', '.application', '.appref-ms',
  // Windows 腳本與命令
  '.bat', '.cmd', '.ps1', '.psm1', '.psd1', '.vbs', '.vbe', '.js', '.jse', '.mjs', '.cjs', '.wsf', '.wsh',
  '.hta', '.inf', '.reg', '.msc', '.lnk', '.url', '.scf', '.chm', '.xaml', '.xbap',
  // 安裝包 / 套件
  '.msi', '.msp', '.msm', '.apk', '.ipa', '.deb', '.rpm', '.pkg', '.dmg', '.iso', '.img',
  // Java / 其他平台執行檔
  '.jar', '.war', '.ear', '.class', '.dex',
  // Unix 腳本（.py/.java 等教學程式碼以純文字保存，不在此列）
  '.sh', '.bash', '.zsh', '.ksh', '.csh', '.fish', '.pl', '.cgi',
  // 網頁主動內容 / 伺服器腳本
  '.html', '.htm', '.shtml', '.xhtml', '.svg', '.php', '.phtml', '.asp', '.aspx', '.jsp', '.jspx', '.cfm',
  // 巨集文件（無巨集的 docx/xlsx/pptx 允許）
  '.docm', '.dotm', '.xlsm', '.xltm', '.xlam', '.pptm', '.potm', '.ppam', '.sldm', '.vsdm',
]);
const DANGEROUS_MIME = new Set([
  'text/html', 'image/svg+xml', 'text/javascript', 'application/javascript', 'application/xhtml+xml',
  'application/x-msdownload', 'application/x-msdos-program', 'application/x-executable',
  'application/x-sh', 'application/x-shellscript', 'application/x-bat', 'application/x-msi',
  'application/java-archive', 'application/x-java-archive', 'text/x-php', 'application/x-php',
  'application/vnd.ms-word.document.macroenabled.12',
  'application/vnd.ms-excel.sheet.macroenabled.12',
  'application/vnd.ms-powerpoint.presentation.macroenabled.12',
]);
const MIME_BY_EXT = {
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json', '.zip': 'application/zip',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.java': 'text/plain; charset=utf-8', '.py': 'text/plain; charset=utf-8',
};

export function isDangerousFile(name, type) {
  const raw = String(name || '');
  // 路徑分隔、Windows ADS（:）、控制字元、雙向文字覆寫（RLO 偽裝副檔名）一律拒絕
  if (/[\\\/:\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(raw)) return true;
  // Windows 會忽略檔名尾隨的點與空白（evil.exe. / evil.exe␣ 實際仍是 exe），先剝除再判斷
  const trimmed = raw.replace(/[. ]+$/, '');
  // 檢查「所有」副檔名段：雙副檔名 evil.pdf.exe、evil.exe.pdf、.exe（無主檔名）都擋
  const segments = trimmed.toLowerCase().split('.').slice(1);
  if (segments.some((s) => DANGEROUS_EXT.has(`.${s}`))) return true;
  const mime = String(type || '').split(';')[0].trim().toLowerCase();
  if (DANGEROUS_MIME.has(mime)) return true;
  return false;
}

// 內容嗅探：無副檔名或改副檔名偽裝的可執行檔（第一段 chunk 與 complete 時各查一次，
// 後者可抓 magic bytes 被切在兩個 chunk 的情況）。回傳命中的類型字串或 null。
const OLE_ALLOWED_EXT = new Set(['.doc', '.xls', '.ppt', '.msg']); // 舊版 Office 本來就是 OLE 容器
const SHEBANG_ALLOWED_EXT = new Set(['.py', '.java', '.txt', '.md', '.csv', '.json', '.c', '.h', '.cpp', '.hpp', '.ino']);
export function sniffExecutableContent(buf, name) {
  if (!buf || buf.length < 2) return null;
  const ext = extname(String(name || '').replace(/[. ]+$/, '')).toLowerCase();
  const b = buf;
  if (b[0] === 0x4d && b[1] === 0x5a) return 'PE/EXE (MZ)'; // Windows exe/dll/scr…
  if (b.length >= 4 && b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46) return 'ELF';
  if (b.length >= 4) {
    const magic = b.readUInt32BE(0);
    // Mach-O（32/64、兩種位元組序、universal）與 Java class（CAFEBABE）
    if ([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe, 0xcafebabf].includes(magic)) {
      return 'Mach-O/Java class';
    }
    // OLE Compound File：MSI 安裝包（舊版 Office 文件除外）
    if (magic === 0xd0cf11e0 && !OLE_ALLOWED_EXT.has(ext)) return 'MSI/OLE';
  }
  if (b[0] === 0x23 && b[1] === 0x21 && !SHEBANG_ALLOWED_EXT.has(ext)) return 'shebang script';
  return null;
}

export function mimeFor(name, declaredType) {
  const ext = extname(String(name || '').replace(/[. ]+$/, '')).toLowerCase();
  if (DANGEROUS_EXT.has(ext)) return 'application/octet-stream'; // 危險類型永不以主動內容型別送出
  if (MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
  const mime = String(declaredType || '').split(';')[0].trim().toLowerCase();
  if (mime && !DANGEROUS_MIME.has(mime) && /^[\w.+-]+\/[\w.+-]+$/.test(mime)) return mime;
  return 'application/octet-stream';
}

export async function storageUsedBytes(storageDir) {
  const base = join(storageDir, 'files');
  let total = 0;
  let entries;
  try { entries = await readdir(base, { withFileTypes: true }); } catch { return 0; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    // 原檔 + 轉檔產物（stream.mp4/thumb.jpg）都計入配額，避免磁碟被衍生檔塞爆
    for (const f of ['data', 'stream.mp4', 'thumb.jpg']) {
      try { total += (await stat(join(base, e.name, f))).size; } catch { /* 無此檔 */ }
    }
  }
  return total;
}

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

// 讀 chunk body：大小上限 + 閒置逾時 + 總時限 + 最低平均速率（慢速佔用防護）。
// 失敗時 throw {status, error}；呼叫端回應後關閉連線（body 未讀完不可 keep-alive 重用）。
export async function readChunkBody(req, {
  maxBytes = MAX_CHUNK_BYTES,
  idleTimeoutMs = 30000,
  totalTimeoutMs = 5 * 60 * 1000,
  minBytesPerSec = 8192,
  rateGraceMs = 30000,
} = {}) {
  const declared = Number(req.headers?.['content-length']);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw Object.assign(new Error('chunk too large'), { status: 413 });
  }
  const chunks = [];
  let total = 0;
  const startedAt = Date.now();
  const it = req[Symbol.asyncIterator]();
  for (;;) {
    const elapsed = Date.now() - startedAt;
    const waitMs = Math.min(idleTimeoutMs, totalTimeoutMs - elapsed);
    if (waitMs <= 0) throw Object.assign(new Error('upload timeout（chunk 總時限）'), { status: 408 });
    let timer;
    const step = await Promise.race([
      it.next(),
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), waitMs); }),
    ]).finally(() => clearTimeout(timer));
    if (step === null) {
      const why = Date.now() - startedAt >= totalTimeoutMs ? 'chunk 總時限' : '連線閒置';
      throw Object.assign(new Error(`upload timeout（${why}）`), { status: 408 });
    }
    if (step.done) break;
    total += step.value.length;
    if (total > maxBytes) throw Object.assign(new Error('chunk too large'), { status: 413 });
    chunks.push(step.value);
    const nowElapsed = Date.now() - startedAt;
    if (minBytesPerSec > 0 && nowElapsed > rateGraceMs
      && total / (nowElapsed / 1000) < minBytesPerSec) {
      throw Object.assign(new Error('upload too slow（低於最低速率）'), { status: 408 });
    }
  }
  return Buffer.concat(chunks);
}

export function corsHeaders(req, cfg = {}) {
  const origin = req.headers.origin;
  const domainOrigins = cfg.domain
    ? [`https://${cfg.domain}`, `https://www.${cfg.domain}`]
    : [];
  const allowed =
    origin === 'https://frc-learning.pages.dev' ||
    domainOrigins.includes(origin) ||
    (Array.isArray(cfg.allowedOrigins) && cfg.allowedOrigins.includes(origin)) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || '');
  if (!allowed) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'X-File-Token, Content-Type, Range',
    'access-control-expose-headers': 'Content-Range, Content-Length, Accept-Ranges, Content-Disposition',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}

export class RateLimiter {
  constructor(perMinute = 1200) {
    this.perMinute = perMinute;
    this.hits = new Map();
  }
  allow(ip) {
    const now = Date.now();
    const windowStart = now - 60000;
    let arr = this.hits.get(ip) || [];
    arr = arr.filter((t) => t > windowStart);
    if (arr.length >= this.perMinute) { this.hits.set(ip, arr); return false; }
    arr.push(now);
    this.hits.set(ip, arr);
    if (this.hits.size > 10000) this.hits.clear();
    return true;
  }
}

export function createFilesHandler(cfg, logger, hooks = {}) {
  // hooks.onComplete(fileId, meta)：上傳完成通知（伺服器用來排轉檔佇列）
  // hooks.transcodeStatus(fileId)：回傳轉檔狀態或 null（status 端點附帶）
  const locks = new Map(); // fileId -> promise chain（同檔上傳序列化）
  const withLock = (fileId, fn) => {
    const prev = locks.get(fileId) || Promise.resolve();
    const next = prev.then(fn, fn);
    locks.set(fileId, next.catch(() => {}));
    return next;
  };
  let activeUploads = 0; // 進行中的 chunk 上傳數（併發上限，超過回 429）
  const maxConcurrentUploads = Math.max(1, Number(cfg.maxConcurrentUploads) || 4);

  const fileDir = (fileId) => join(cfg.storageDir, 'files', fileId);
  const dataPath = (fileId) => join(fileDir(fileId), 'data');
  const metaPath = (fileId) => join(fileDir(fileId), 'meta.json');

  async function currentSize(fileId) {
    try { return (await stat(dataPath(fileId))).size; } catch { return 0; }
  }
  async function readMeta(fileId) {
    try { return JSON.parse(await readFile(metaPath(fileId), 'utf8')); } catch { return null; }
  }
  async function readHead(fileId, n = 16) {
    let fh;
    try {
      fh = await open(dataPath(fileId), 'r');
      const buf = Buffer.alloc(n);
      const { bytesRead } = await fh.read(buf, 0, n, 0);
      return buf.subarray(0, bytesRead);
    } catch { return Buffer.alloc(0); } finally { await fh?.close().catch(() => {}); }
  }
  // 非 chunk 端點不應帶大 body（complete/status/delete）：宣告過大直接 413
  function bodyTooLarge(req) {
    const declared = Number(req.headers['content-length']);
    return Number.isFinite(declared) && declared > 64 * 1024;
  }

  function auth(req, url, fileId, ops) {
    const token = req.headers['x-file-token'] || url.searchParams.get('token');
    const v = verifyFileToken(cfg.secret, token, { maxTtlSec: cfg.fileTokenMaxTtlSec });
    if (!v.ok) return { error: v.error, status: 401 };
    if (v.payload.fileId !== fileId) return { error: 'token fileId mismatch', status: 403 };
    if (!ops.includes(v.payload.op)) return { error: 'token op not allowed', status: 403 };
    return { payload: v.payload };
  }

  // 回傳 true 表示已處理
  const handleFiles = async function handleFiles(req, res, url) {
    const m = url.pathname.match(/^\/files\/([^/]+)(\/status|\/chunk|\/complete)?$/);
    if (!m) return false;
    const fileId = decodeURIComponent(m[1]);
    const sub = m[2] || '';
    for (const [k, v] of Object.entries(corsHeaders(req, cfg))) res.setHeader(k, v);

    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    if (!FILE_ID_RE.test(fileId)) { sendJson(res, 400, { ok: false, error: 'bad fileId' }); return true; }

    // GET /files/:id/status
    if (sub === '/status' && req.method === 'GET') {
      const a = auth(req, url, fileId, ['upload', 'download']);
      if (a.error) { sendJson(res, a.status, { ok: false, error: a.error }); return true; }
      const meta = await readMeta(fileId);
      const offset = await currentSize(fileId);
      const variantReady = {
        stream: await stat(join(fileDir(fileId), 'stream.mp4')).then(() => true, () => false),
        thumb: await stat(join(fileDir(fileId), 'thumb.jpg')).then(() => true, () => false),
      };
      sendJson(res, 200, {
        ok: true, offset,
        complete: Boolean(meta?.complete),
        size: meta?.size ?? a.payload.size ?? offset,
        variantReady,
        transcode: hooks.transcodeStatus ? hooks.transcodeStatus(fileId) : null,
      });
      return true;
    }

    // PUT /files/:id/chunk?offset=N
    if (sub === '/chunk' && req.method === 'PUT') {
      const a = auth(req, url, fileId, ['upload']);
      if (a.error) { sendJson(res, a.status, { ok: false, error: a.error }); return true; }
      if (isDangerousFile(a.payload.name, a.payload.type)) {
        sendJson(res, 415, { ok: false, error: '此檔案類型不允許上傳' });
        return true;
      }
      const offset = Number(url.searchParams.get('offset'));
      if (!Number.isInteger(offset) || offset < 0) { sendJson(res, 400, { ok: false, error: 'bad offset' }); return true; }
      if (a.payload.size !== undefined
        && (typeof a.payload.size !== 'number' || !Number.isFinite(a.payload.size) || a.payload.size < 0)) {
        sendJson(res, 400, { ok: false, error: 'bad declared size' });
        return true;
      }
      if (typeof a.payload.size === 'number' && a.payload.size > cfg.quotaBytes) {
        sendJson(res, 413, { ok: false, error: '檔案大小超過儲存配額' });
        return true;
      }
      if (activeUploads >= maxConcurrentUploads) {
        sendJson(res, 429, { ok: false, error: '同時上傳數已達上限，請稍後重試', retryAfterSec: 5 },
          { 'retry-after': '5', connection: 'close' });
        res.on('finish', () => req.destroy());
        return true;
      }
      activeUploads++;
      let body;
      try {
        body = await readChunkBody(req, {
          maxBytes: MAX_CHUNK_BYTES,
          idleTimeoutMs: cfg.uploadIdleTimeoutMs,
          totalTimeoutMs: cfg.uploadChunkTimeoutMs,
          minBytesPerSec: cfg.uploadMinBytesPerSec,
          rateGraceMs: cfg.uploadRateGraceMs,
        });
      } catch (e) {
        activeUploads--;
        sendJson(res, e.status || 400, { ok: false, error: e.message }, { connection: 'close' });
        res.on('finish', () => req.destroy());
        return true;
      }
      // 第一段就嗅探內容：改副檔名/無副檔名的可執行檔在此擋下，不落磁碟
      if (offset === 0) {
        const sniffed = sniffExecutableContent(body.subarray(0, 16), a.payload.name);
        if (sniffed) {
          activeUploads--;
          logger.warn(`file upload rejected id=${fileId} name=${a.payload.name} sniffed=${sniffed}`);
          sendJson(res, 415, { ok: false, error: '此檔案類型不允許上傳（內容為可執行檔）' });
          return true;
        }
      }
      try {
      await withLock(fileId, async () => {
        const cur = await currentSize(fileId);
        if (offset !== cur) { sendJson(res, 409, { ok: false, error: 'offset mismatch', offset: cur }); return; }
        if (typeof a.payload.size === 'number' && cur + body.length > a.payload.size) {
          sendJson(res, 413, { ok: false, error: 'exceeds declared size', offset: cur });
          return;
        }
        const used = await storageUsedBytes(cfg.storageDir);
        if (used + body.length > cfg.quotaBytes) {
          sendJson(res, 507, { ok: false, error: '儲存空間配額已滿' });
          return;
        }
        await mkdir(fileDir(fileId), { recursive: true });
        await appendFile(dataPath(fileId), body);
        sendJson(res, 200, { ok: true, offset: cur + body.length });
      });
      } finally { activeUploads--; }
      return true;
    }

    // POST /files/:id/complete
    if (sub === '/complete' && req.method === 'POST') {
      const a = auth(req, url, fileId, ['upload']);
      if (a.error) { sendJson(res, a.status, { ok: false, error: a.error }); return true; }
      if (bodyTooLarge(req)) { sendJson(res, 413, { ok: false, error: 'body too large' }, { connection: 'close' }); res.on('finish', () => req.destroy()); return true; }
      if (isDangerousFile(a.payload.name, a.payload.type)) {
        sendJson(res, 415, { ok: false, error: '此檔案類型不允許上傳' });
        return true;
      }
      await withLock(fileId, async () => {
        const size = await currentSize(fileId);
        if (typeof a.payload.size === 'number' && size !== a.payload.size) {
          sendJson(res, 409, { ok: false, error: 'size mismatch', offset: size, size: a.payload.size });
          return;
        }
        // 再嗅探一次完整檔頭（magic bytes 可能被切在兩個 chunk）：命中即刪檔拒絕
        const sniffed = sniffExecutableContent(await readHead(fileId), a.payload.name);
        if (sniffed) {
          await rm(fileDir(fileId), { recursive: true, force: true });
          logger.warn(`file complete rejected id=${fileId} name=${a.payload.name} sniffed=${sniffed}（已刪檔）`);
          sendJson(res, 415, { ok: false, error: '此檔案類型不允許上傳（內容為可執行檔）' });
          return;
        }
        await mkdir(fileDir(fileId), { recursive: true });
        // 0 byte 檔案也要有 data
        try { await stat(dataPath(fileId)); } catch { await writeFile(dataPath(fileId), Buffer.alloc(0)); }
        const meta = {
          fileId,
          name: String(a.payload.name || fileId),
          size,
          type: String(a.payload.type || 'application/octet-stream'),
          complete: true,
          completedAt: new Date().toISOString(),
        };
        await writeFile(metaPath(fileId), JSON.stringify(meta, null, 2), 'utf8');
        logger.info(`file complete id=${fileId} size=${size}`);
        let transcode = null;
        try { transcode = hooks.onComplete?.(fileId, meta) ?? null; } catch { /* 轉檔排程失敗不影響上傳 */ }
        // 明確回報轉檔狀態（queued/deferred_queue_full/rejected_queue_full…），佇列滿不默默丟棄
        sendJson(res, 200, { ok: true, size, transcode });
      });
      return true;
    }

    // GET /files/:id?token=&variant=stream|thumb （Range 下載；同一簽名 token）
    // 網站播放預設帶 ?variant=stream、poster ?variant=thumb：
    // stream 尚無串流版時回原檔（不要 404，轉檔完成後自動生效）；thumb 無縮圖回 404。
    if (sub === '' && req.method === 'GET') {
      const a = auth(req, url, fileId, ['download']);
      if (a.error) { sendJson(res, a.status, { ok: false, error: a.error }); return true; }
      const meta = await readMeta(fileId);
      if (!meta?.complete) { sendJson(res, 404, { ok: false, error: 'file not found or incomplete' }); return true; }
      // 舊資料防線：強化前已存入的可執行檔/主動內容也不再供下載
      if (isDangerousFile(meta.name || a.payload.name, meta.type)) {
        sendJson(res, 415, { ok: false, error: '此檔案類型不允許下載' });
        return true;
      }
      const variant = url.searchParams.get('variant') || '';
      if (variant && variant !== 'stream' && variant !== 'thumb') {
        sendJson(res, 400, { ok: false, error: 'bad variant（可用 stream / thumb）' });
        return true;
      }
      const origName = meta.name || a.payload.name || fileId;
      let servePath = dataPath(fileId);
      let serveName = origName;
      let serveType = mimeFor(origName, meta.type);
      let disposition = 'attachment';
      if (variant === 'thumb') {
        servePath = join(fileDir(fileId), 'thumb.jpg');
        try { await stat(servePath); } catch {
          sendJson(res, 404, { ok: false, error: 'thumbnail not ready' });
          return true;
        }
        serveName = `${origName.replace(/\.[^.]+$/, '')}-thumb.jpg`;
        serveType = 'image/jpeg';
        disposition = 'inline';
      } else if (variant === 'stream') {
        const streamPath = join(fileDir(fileId), 'stream.mp4');
        const hasStream = await stat(streamPath).then(() => true, () => false);
        if (hasStream) {
          servePath = streamPath;
          serveName = `${origName.replace(/\.[^.]+$/, '')}-stream.mp4`;
          serveType = 'video/mp4';
        }
        // 無串流版：servePath 維持原檔（轉檔中/未轉/轉失敗都先播原檔）
        disposition = 'inline';
      }
      const size = await stat(servePath).then((st) => st.size, () => 0);
      const headers = {
        'content-type': serveType,
        'accept-ranges': 'bytes',
        'x-content-type-options': 'nosniff',
        'content-disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(serveName)}`,
        'cache-control': 'private, no-store',
      };
      const range = req.headers.range;
      const rm2 = typeof range === 'string' && range.match(/^bytes=(\d*)-(\d*)$/);
      if (rm2 && (rm2[1] !== '' || rm2[2] !== '')) {
        let start; let end;
        if (rm2[1] === '') { // suffix
          const suffix = Number(rm2[2]);
          start = Math.max(0, size - suffix);
          end = size - 1;
        } else {
          start = Number(rm2[1]);
          end = rm2[2] === '' ? size - 1 : Math.min(Number(rm2[2]), size - 1);
        }
        if (start > end || start >= size) {
          res.writeHead(416, { 'content-range': `bytes */${size}`, ...headers });
          res.end();
          return true;
        }
        res.writeHead(206, {
          ...headers,
          'content-range': `bytes ${start}-${end}/${size}`,
          'content-length': end - start + 1,
        });
        createReadStream(servePath, { start, end }).pipe(res);
        return true;
      }
      res.writeHead(200, { ...headers, 'content-length': size });
      createReadStream(servePath).pipe(res);
      return true;
    }

    // DELETE /files/:id
    if (sub === '' && req.method === 'DELETE') {
      const a = auth(req, url, fileId, ['delete']);
      if (a.error) { sendJson(res, a.status, { ok: false, error: a.error }); return true; }
      if (bodyTooLarge(req)) { sendJson(res, 413, { ok: false, error: 'body too large' }, { connection: 'close' }); res.on('finish', () => req.destroy()); return true; }
      await withLock(fileId, async () => {
        await rm(fileDir(fileId), { recursive: true, force: true });
        logger.info(`file deleted id=${fileId}`);
        sendJson(res, 200, { ok: true });
      });
      return true;
    }

    sendJson(res, 405, { ok: false, error: 'method not allowed' });
    return true;
  };
  handleFiles.activeUploads = () => activeUploads;
  handleFiles.maxConcurrentUploads = maxConcurrentUploads;
  return handleFiles;
}
