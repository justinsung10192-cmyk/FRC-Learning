// FRC 模擬伺服器：包裝 harness CLI 的 HTTP 服務（Node 內建模組，零外部依賴）
// 契約見 ../SPEC.md。學員程式在此容器內編譯執行，隔離靠容器 + 資源上限（見 README）。
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';

const SECRET = process.env.SIM_SERVER_SECRET || '';
if (!SECRET || SECRET.length < 16) {
  console.error('[sim-server] FATAL: SIM_SERVER_SECRET 未設定或太短（至少 16 字元），拒絕啟動。產生方式見 README。');
  process.exit(1);
}

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const HARNESS_JAR = process.env.HARNESS_JAR || '/app/harness.jar';
const JAVA_BIN = process.env.JAVA_BIN || 'java';
const TIMEOUT_MS = Math.min(Math.max(Number(process.env.SIM_TIMEOUT_MS || 20000) || 20000, 1000), 60000);
const MAX_CONCURRENT = Math.min(Math.max(Number(process.env.SIM_MAX_CONCURRENT || 4) || 4, 1), 16);
const MAX_CODE_CHARS = Number(process.env.SIM_MAX_CODE_CHARS || 30000);
const MAX_OUTPUT_BYTES = Number(process.env.SIM_MAX_OUTPUT_BYTES || 5 * 1024 * 1024);
const MAX_BODY_BYTES = 256 * 1024;
const JAVA_XMX = process.env.SIM_JAVA_XMX || '160m';

// 15 課白名單（SPEC.md：課 6-20）
const LESSONS = new Set([
  'wpilib-2', 'wpilib-3', 'sensors-1', 'sensors-3', 'sensors-2',
  'ir-3', 'command-1', 'command-2', 'ir-1', 'command-3',
  'sensors-4', 'ir-2', 'wpilib-1', 'git-2', 'ir-4',
]);

let running = 0;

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

function fail(res, status, message, extraHeaders) {
  sendJson(res, status, {
    ok: false, passed: false, message,
    metrics: {}, assertions: [], trajectory: [], dashboard: {}, log: [],
    mode: 'server',
  }, extraHeaders);
}

function secretOk(header) {
  if (typeof header !== 'string') return false;
  const a = Buffer.from(header);
  const b = Buffer.from(SECRET);
  return a.length === b.length && timingSafeEqual(a, b);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// 檔名配合 public class 名稱（javac 要求一致）；抓不到就用 Student.java
function fileNameFor(code) {
  const m = code.match(/public\s+(?:final\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)/);
  return m ? `${m[1]}.java` : 'Student.java';
}

function runHarness(lessonId, code) {
  return new Promise(async (resolve) => {
    let dir;
    try {
      dir = await mkdtemp(join(tmpdir(), 'sim-'));
      const file = join(dir, fileNameFor(code));
      await writeFile(file, code, 'utf8');

      // 子程序環境只給 PATH/LANG/TMPDIR：學員程式不可透過 System.getenv 讀到 SIM_SERVER_SECRET。
      const childEnv = {
        PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
        LANG: process.env.LANG || 'C.UTF-8',
        TMPDIR: dir,
      };
      const child = spawn(JAVA_BIN, [
        `-Xmx${JAVA_XMX}`,
        '-XX:+UseSerialGC',
        '-jar', HARNESS_JAR,
        'run', '--lesson', lessonId, '--code', file,
      ], { shell: false, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: childEnv, cwd: dir });

      let out = '';
      let outBytes = 0;
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        // 暫存檔在 harness 結束（或逾時/中止）後才刪，不可提早
        if (dir) rm(dir, { recursive: true, force: true }).catch(() => {});
        resolve(result);
      };
      const killTree = () => {
        try { process.kill(-child.pid, 'SIGKILL'); }
        catch { try { child.kill('SIGKILL'); } catch { /* 已結束 */ } }
      };
      const timer = setTimeout(() => {
        killTree();
        finish({ status: 504, message: `模擬逾時（${Math.round(TIMEOUT_MS / 1000)} 秒），程式可能有無窮迴圈。` });
      }, TIMEOUT_MS);

      child.stdout.on('data', (c) => {
        outBytes += c.length;
        if (outBytes > MAX_OUTPUT_BYTES) {
          killTree();
          finish({ status: 502, message: '模擬輸出過大，已中止。' });
          return;
        }
        out += c.toString('utf8');
      });
      child.stderr.on('data', () => { /* 不記錄：可能含學員程式內容 */ });
      child.on('error', () => finish({ status: 502, message: '無法啟動模擬引擎（harness）。' }));
      child.on('close', () => {
        // stdout 契約為單行 JSON；容忍前後空白，取最後一行可解析者
        const lines = out.trim().split('\n').map((s) => s.trim()).filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          try {
            const parsed = JSON.parse(lines[i]);
            if (parsed && typeof parsed === 'object' && 'ok' in parsed) {
              finish({ status: 200, result: { ...parsed, mode: 'server' } });
              return;
            }
          } catch { /* 繼續找上一行 */ }
        }
        finish({ status: 502, message: '模擬引擎回傳格式錯誤。' });
      });
    } catch {
      if (dir) rm(dir, { recursive: true, force: true }).catch(() => {});
      resolve({ status: 500, message: '伺服器內部錯誤。' });
    }
  });
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url || '/', 'http://localhost');
  res.on('finish', () => {
    // 只記方法/路徑/狀態/耗時，絕不記 secret 或 code
    console.log(`[sim-server] ${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - started}ms`);
  });

  if (url.pathname === '/health') {
    if (req.method !== 'GET') return fail(res, 405, 'Method not allowed');
    return sendJson(res, 200, { ok: true, mode: 'server' });
  }
  if (url.pathname !== '/api/sim/run') return fail(res, 404, 'Not found');
  if (req.method !== 'POST') return fail(res, 405, 'Method not allowed');
  if (!secretOk(req.headers['x-sim-secret'])) return fail(res, 401, 'Unauthorized');

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (e) {
    return fail(res, e.status || 400, e.status === 413 ? '請求過大。' : 'JSON 格式錯誤。');
  }
  const { lessonId, code } = body || {};
  if (typeof lessonId !== 'string' || !LESSONS.has(lessonId)) {
    return fail(res, 400, 'lessonId 不在支援清單內。');
  }
  if (typeof code !== 'string' || code.length === 0) {
    return fail(res, 400, 'code 不可為空。');
  }
  if (code.length > MAX_CODE_CHARS) {
    return fail(res, 413, `code 超過 ${MAX_CODE_CHARS} 字元上限。`);
  }
  if (running >= MAX_CONCURRENT) {
    return fail(res, 429, '伺服器忙碌中，請稍後再試。', { 'retry-after': '2' });
  }

  running++;
  try {
    const { status, result, message } = await runHarness(lessonId, code);
    if (result) return sendJson(res, status, result);
    return fail(res, status, message);
  } finally {
    running--;
  }
});

server.headersTimeout = 10000;
server.requestTimeout = TIMEOUT_MS + 15000;
server.listen(PORT, HOST, () => {
  console.log(`[sim-server] listening on ${HOST}:${PORT} (maxConcurrent=${MAX_CONCURRENT}, timeout=${TIMEOUT_MS}ms)`);
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
