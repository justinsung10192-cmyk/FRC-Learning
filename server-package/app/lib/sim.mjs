// 行為模擬：跑 app/harness.jar，stdout JSON 原樣回傳
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProcess, cleanEnv, javaBin } from './util.mjs';

export const SIM_LESSONS = new Set([
  'wpilib-2', 'wpilib-3', 'sensors-1', 'sensors-3', 'sensors-2',
  'ir-3', 'command-1', 'command-2', 'ir-1', 'command-3',
  'sensors-4', 'ir-2', 'wpilib-1', 'git-2', 'ir-4',
  'router-1', 'climber-1', 'vision-2', 'turret-1',
]);

const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

export function harnessJarPath(cfg, packageRoot) {
  const candidates = [
    cfg.harnessJar,
    join(APP_DIR, 'harness.jar'),
    packageRoot ? join(packageRoot, 'app', 'harness.jar') : null,
  ].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;
  return candidates[0] || join(APP_DIR, 'harness.jar');
}

function fileNameFor(code) {
  const m = code.match(/public\s+(?:final\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)/);
  return m ? `${m[1]}.java` : 'Student.java';
}

export async function runSim(cfg, payload, packageRoot) {
  const lessonId = payload?.lessonId;
  const code = payload?.code;
  if (typeof lessonId !== 'string' || !SIM_LESSONS.has(lessonId)) {
    throw new Error('lessonId 不在支援清單內');
  }
  if (typeof code !== 'string' || !code.trim()) throw new Error('code 不可為空');
  if (code.length > 100000) throw new Error('code 過長');

  const jar = harnessJarPath(cfg, packageRoot);
  if (!existsSync(jar)) throw new Error('伺服器缺少 harness.jar');

  const dir = await mkdtemp(join(tmpdir(), 'frc-sim-'));
  try {
    const file = join(dir, fileNameFor(code));
    await writeFile(file, code, 'utf8');
    const java = javaBin(cfg, 'java', packageRoot);
    const r = await runProcess(java, [
      '-Xmx160m', '-XX:MaxMetaspaceSize=96m', '-XX:MaxDirectMemorySize=32m',
      '-Xss512k', '-XX:+UseSerialGC',
      // 允許 harness 安裝自訂 SecurityManager 隔離學員程式（見 harness Main）
      '-Djava.security.manager=allow',
      '-jar', jar, 'run', '--lesson', lessonId, '--code', file,
    ], {
      cwd: dir, env: cleanEnv(dir), timeoutMs: 20000, maxOutputBytes: 5 * 1024 * 1024,
    });
    if (r.spawnError) throw new Error('伺服器找不到 java，請確認 JDK 已安裝');
    if (r.timedOut) throw new Error('模擬逾時（20 秒），程式可能有無窮迴圈');
    // stdout 契約為單行 JSON；容忍前後雜訊，取最後一行可解析者
    const lines = r.stdout.trim().split('\n').map((s) => s.trim()).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const parsed = JSON.parse(lines[i]);
        if (parsed && typeof parsed === 'object' && 'ok' in parsed) return parsed;
      } catch { /* 繼續找上一行 */ }
    }
    throw new Error('模擬引擎回傳格式錯誤');
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
