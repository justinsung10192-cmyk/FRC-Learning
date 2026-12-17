// 檔案服務：分段上傳（斷點續傳）、Range 下載、刪除、配額、CORS、rate limit
// 儲存：storageDir/files/<fileId>/data + meta.json
import { createReadStream } from 'node:fs';
import { mkdir, stat, readdir, rm, writeFile, readFile, appendFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { verifyFileToken, FILE_ID_RE } from './util.mjs';

const DANGEROUS_EXT = new Set(['.html', '.htm', '.svg', '.js', '.mjs', '.xhtml', '.shtml', '.hta']);
const DANGEROUS_MIME = new Set(['text/html', 'image/svg+xml', 'text/javascript', 'application/javascript', 'application/xhtml+xml']);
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
  const ext = extname(String(name || '')).toLowerCase();
  if (DANGEROUS_EXT.has(ext)) return true;
  const mime = String(type || '').split(';')[0].trim().toLowerCase();
  if (DANGEROUS_MIME.has(mime)) return true;
  return false;
}

export function mimeFor(name, declaredType) {
  const ext = extname(String(name || '')).toLowerCase();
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

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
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

  const fileDir = (fileId) => join(cfg.storageDir, 'files', fileId);
  const dataPath = (fileId) => join(fileDir(fileId), 'data');
  const metaPath = (fileId) => join(fileDir(fileId), 'meta.json');

  async function currentSize(fileId) {
    try { return (await stat(dataPath(fileId))).size; } catch { return 0; }
  }
  async function readMeta(fileId) {
    try { return JSON.parse(await readFile(metaPath(fileId), 'utf8')); } catch { return null; }
  }

  function auth(req, url, fileId, ops) {
    const token = req.headers['x-file-token'] || url.searchParams.get('token');
    const v = verifyFileToken(cfg.secret, token);
    if (!v.ok) return { error: v.error, status: 401 };
    if (v.payload.fileId !== fileId) return { error: 'token fileId mismatch', status: 403 };
    if (!ops.includes(v.payload.op)) return { error: 'token op not allowed', status: 403 };
    return { payload: v.payload };
  }

  // 回傳 true 表示已處理
  return async function handleFiles(req, res, url) {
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

      const chunks = [];
      let total = 0;
      const MAX_CHUNK = 16 * 1024 * 1024;
      for await (const c of req) {
        total += c.length;
        if (total > MAX_CHUNK) { sendJson(res, 413, { ok: false, error: 'chunk too large' }); return true; }
        chunks.push(c);
      }
      const body = Buffer.concat(chunks);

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
      return true;
    }

    // POST /files/:id/complete
    if (sub === '/complete' && req.method === 'POST') {
      const a = auth(req, url, fileId, ['upload']);
      if (a.error) { sendJson(res, a.status, { ok: false, error: a.error }); return true; }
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
        try { hooks.onComplete?.(fileId, meta); } catch { /* 轉檔排程失敗不影響上傳 */ }
        sendJson(res, 200, { ok: true, size });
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
}
