// 模擬伺服器 API 行為測試（假 harness，不需 Docker / 真 harness.jar）
// 用法：node server/test-server.mjs
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, chmod, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SECRET = 'test-secret-at-least-16-chars';
const PORT = 18080 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failures++;
};

// 假 java：依 code 內容標記決定行為，模擬 harness CLI 契約（stdout 單行 JSON）
const FAKE_JAVA = `#!/usr/bin/env node
const fs = require('fs'); const path = require('path');
const args = process.argv.slice(2);
const lesson = args[args.indexOf('--lesson') + 1];
const file = args[args.indexOf('--code') + 1];
const code = fs.readFileSync(file, 'utf8');
const emit = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const base = { ok: true, passed: true, message: 'ok',
  metrics: { lesson, file: path.basename(file) },
  assertions: [{ name: 'a', passed: true, detail: '' }],
  trajectory: [], dashboard: {}, log: [] };
if (code.includes('SLOW_FOREVER')) setTimeout(() => emit(base), 30000);
else if (code.includes('SLOW_1500')) setTimeout(() => emit(base), 1500);
else if (code.includes('BIG_OUTPUT')) process.stdout.write('x'.repeat(300000));
else if (code.includes('COMPILE_ERROR')) emit({ ...base, ok: false, passed: false, compileError: 'DriveSubsystem.java:3: error' });
else emit(base);
`;

async function post(body, secret = SECRET) {
  const res = await fetch(`${BASE}/api/sim/run`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(secret ? { 'x-sim-secret': secret } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const CODE = 'package frc.robot.subsystems;\npublic class DriveSubsystem {}';

const work = await mkdtemp(join(tmpdir(), 'sim-test-'));
const fakeJava = join(work, 'fake-java');
await writeFile(fakeJava, FAKE_JAVA);
await chmod(fakeJava, 0o755);

const env = {
  ...process.env,
  SIM_SERVER_SECRET: SECRET,
  PORT: String(PORT),
  JAVA_BIN: fakeJava,
  HARNESS_JAR: '/nonexistent/harness.jar',
  SIM_TIMEOUT_MS: '3000',
  SIM_MAX_CONCURRENT: '2',
  SIM_MAX_OUTPUT_BYTES: '100000',
  TMPDIR: work,
};
const server = spawn('node', [join(here, 'src/server.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
server.stdout.on('data', (c) => { serverLog += c; });
server.stderr.on('data', (c) => { serverLog += c; });

try {
  // 等 health
  let up = false;
  for (let i = 0; i < 50 && !up; i++) {
    try { up = (await fetch(`${BASE}/health`)).ok; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  check('GET /health 200 {ok:true}', up);

  check('無 secret -> 401', (await post({ lessonId: 'wpilib-1', code: CODE }, null)).status === 401);
  check('錯誤 secret -> 401', (await post({ lessonId: 'wpilib-1', code: CODE }, 'wrong-secret-wrong-secret')).status === 401);
  check('lessonId 不在白名單 -> 400', (await post({ lessonId: 'etc-passwd', code: CODE })).status === 400);
  check('code 為空 -> 400', (await post({ lessonId: 'wpilib-1', code: '' })).status === 400);
  check('code 超過 30000 字元 -> 413', (await post({ lessonId: 'wpilib-1', code: 'x'.repeat(30001) })).status === 413);
  check('未知路徑 -> 404', (await fetch(`${BASE}/nope`)).status === 404);
  check('GET /api/sim/run -> 405', (await fetch(`${BASE}/api/sim/run`)).status === 405);

  const ok = await post({ lessonId: 'wpilib-1', code: CODE });
  check('正常執行 200 + mode:server + passed', ok.status === 200 && ok.json.mode === 'server' && ok.json.passed === true);
  check('暫存檔名配合 public class', ok.json.metrics.file === 'DriveSubsystem.java', ok.json.metrics.file);
  check('lessonId 正確傳給 harness', ok.json.metrics.lesson === 'wpilib-1');

  const ce = await post({ lessonId: 'ir-1', code: CODE + ' // COMPILE_ERROR' });
  check('編譯錯誤透傳 200 ok:false + compileError', ce.status === 200 && ce.json.ok === false && !!ce.json.compileError);

  const t0 = Date.now();
  const to = await post({ lessonId: 'ir-1', code: CODE + ' // SLOW_FOREVER' });
  check('逾時 -> 504 且不等待 harness 跑完', to.status === 504 && Date.now() - t0 < 8000, `${Date.now() - t0}ms`);

  const big = await post({ lessonId: 'ir-1', code: CODE + ' // BIG_OUTPUT' });
  check('輸出過大 -> 502', big.status === 502);

  const results = await Promise.all([1, 2, 3, 4].map(() =>
    post({ lessonId: 'ir-2', code: CODE + ' // SLOW_1500' })));
  const codes = results.map((r) => r.status).sort();
  check('並發上限 2：4 個同時 -> 2x200 + 2x429', JSON.stringify(codes) === '[200,200,429,429]', codes.join(','));

  await new Promise((r) => setTimeout(r, 300));
  const leftovers = (await readdir(work)).filter((f) => f.startsWith('sim-'));
  check('暫存目錄用完刪除', leftovers.length === 0, leftovers.join(','));
  check('log 不含 secret / code', !serverLog.includes(SECRET) && !serverLog.includes('DriveSubsystem'));
} finally {
  server.kill('SIGTERM');
}

// 未設定 secret 應拒絕啟動
const noSecret = spawn('node', [join(here, 'src/server.mjs')], {
  env: { ...process.env, SIM_SERVER_SECRET: '', PORT: String(PORT + 1) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const exitCode = await new Promise((r) => noSecret.on('close', r));
check('未設定 SIM_SERVER_SECRET -> 拒絕啟動 (exit 1)', exitCode === 1, `exit=${exitCode}`);

await rm(work, { recursive: true, force: true });
console.log(failures === 0 ? '\n全部通過' : `\n${failures} 項失敗`);
process.exit(failures === 0 ? 0 : 1);
