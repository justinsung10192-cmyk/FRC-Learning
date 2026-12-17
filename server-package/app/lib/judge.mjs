// Java 判題：編譯一次、多測資、early-stop。statusId 比照 Judge0：3 正常、5 TLE、6 CE、7 RE
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runProcess, cleanEnv, javaBin } from './util.mjs';

// 靜態擋危險 API（課程 stage1 只需 Scanner/printf）。先去掉註解與字串再比對，減少誤擋。
const DANGEROUS = [
  { re: /\bjava\s*\.\s*net\b/, label: 'java.net（網路）' },
  { re: /\bProcessBuilder\b/, label: 'ProcessBuilder（執行外部程式）' },
  { re: /\bRuntime\s*\.\s*getRuntime\b/, label: 'Runtime（執行外部程式）' },
  { re: /\.exec\s*\(/, label: 'exec（執行外部程式）' },
  { re: /\bjava\s*\.\s*io\s*\.\s*File\b/, label: 'java.io.File（檔案存取）' },
  { re: /\bjava\s*\.\s*nio\s*\.\s*file\b/, label: 'java.nio.file（檔案存取）' },
  { re: /\bsetAccessible\b/, label: 'setAccessible（反射）' },
  { re: /\bjava\s*\.\s*lang\s*\.\s*reflect\b/, label: 'java.lang.reflect（反射）' },
  { re: /\bClass\s*\.\s*forName\b/, label: 'Class.forName（反射）' },
  { re: /\bSystem\s*\.\s*getenv\b/, label: 'System.getenv（環境變數）' },
  { re: /\bjava\s*\.\s*sql\b/, label: 'java.sql（資料庫）' },
  { re: /\bjavax\s*\.\s*script\b/, label: 'javax.script（腳本引擎）' },
  { re: /\bThread\b/, label: 'Thread（多執行緒）' },
];

export function stripCommentsAndStrings(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/"""[\s\S]*?"""/g, '""')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");
}

export function scanDangerous(code) {
  const stripped = stripCommentsAndStrings(code);
  const hits = [];
  for (const d of DANGEROUS) if (d.re.test(stripped)) hits.push(d.label);
  return hits;
}

// 輸出比對（決定是否繼續下一組）：逐行去尾空白、忽略結尾空行
export function outputsMatch(actual, expected) {
  const norm = (s) => String(s ?? '').replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, ''));
  const a = norm(actual); const b = norm(expected);
  while (a.length && a[a.length - 1] === '') a.pop();
  while (b.length && b[b.length - 1] === '') b.pop();
  if (a.length !== b.length) return false;
  return a.every((line, i) => line === b[i]);
}

export function mainClassName(code) {
  const m = code.match(/public\s+(?:final\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)/);
  return m ? m[1] : 'Main';
}

const MAX_CODE_CHARS = 100000;
const OUTPUT_CAP = 64 * 1024;

export async function judgeJava(cfg, payload, packageRoot) {
  const code = payload?.code;
  const tests = Array.isArray(payload?.tests) ? payload.tests : [];
  const timeLimitMs = Math.min(Math.max(Number(payload?.timeLimitMs) || 2000, 100), 15000);
  if (typeof code !== 'string' || !code.trim()) throw new Error('code 不可為空');
  if (code.length > MAX_CODE_CHARS) throw new Error('code 過長');
  if (tests.length === 0) throw new Error('tests 不可為空');
  if (tests.length > 50) throw new Error('tests 過多（上限 50）');

  const dangerous = scanDangerous(code);
  if (dangerous.length > 0) {
    return {
      runs: [{
        statusId: 6, stdout: '', stderr: '',
        compileOutput: `程式使用了課程不允許的 API：${dangerous.join('、')}。本階段只需要 Scanner 讀輸入與 System.out.printf/println 輸出，請移除上述用法後再交。`,
        timeMs: 0,
      }],
    };
  }

  const dir = await mkdtemp(join(tmpdir(), 'frc-judge-'));
  try {
    const className = mainClassName(code);
    const srcFile = join(dir, `${className}.java`);
    await writeFile(srcFile, code, 'utf8');
    const env = cleanEnv(dir);
    const javac = javaBin(cfg, 'javac', packageRoot);
    const java = javaBin(cfg, 'java', packageRoot);

    const compile = await runProcess(javac, ['-encoding', 'UTF-8', '-d', dir, srcFile], {
      cwd: dir, env, timeoutMs: 30000, maxOutputBytes: OUTPUT_CAP,
    });
    if (compile.spawnError) throw new Error('伺服器找不到 javac，請確認 JDK 已安裝');
    if (compile.timedOut || compile.code !== 0) {
      return {
        runs: [{
          statusId: 6, stdout: '', stderr: '',
          compileOutput: (compile.stderr || compile.stdout || '編譯失敗').slice(0, OUTPUT_CAP),
          timeMs: compile.timeMs,
        }],
      };
    }

    const runs = [];
    for (const t of tests) {
      const input = typeof t?.input === 'string' ? t.input : '';
      const expected = typeof t?.output === 'string' ? t.output : '';
      const r = await runProcess(java, ['-Xmx256m', '-XX:+UseSerialGC', '-cp', dir, className], {
        cwd: dir, env, input, timeoutMs: timeLimitMs, maxOutputBytes: OUTPUT_CAP,
      });
      let statusId;
      let stderr = r.stderr;
      if (r.spawnError) throw new Error('伺服器找不到 java，請確認 JDK 已安裝');
      if (r.timedOut) statusId = 5;
      else if (r.truncated) { statusId = 7; stderr += '\n[輸出超過 64KB 上限，已中止]'; }
      else if (r.code !== 0) statusId = 7;
      else statusId = 3;
      runs.push({ statusId, stdout: r.stdout, stderr, compileOutput: '', timeMs: r.timeMs });
      // early-stop：第一組非正常執行或輸出不符就停
      if (statusId !== 3 || !outputsMatch(r.stdout, expected)) break;
    }
    return { runs };
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
