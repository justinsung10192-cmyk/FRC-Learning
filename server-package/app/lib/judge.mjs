// Java 判題：編譯一次、多測資、early-stop。statusId 比照 Judge0：3 正常、5 TLE、6 CE、7 RE
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runProcess, cleanEnv, javaBin } from './util.mjs';

// 靜態擋危險 API（課程 stage1 只需 Scanner/printf）。先還原 Java unicode escape
// （編譯器會先翻譯，否則 \u006aava.net 可繞過），再去掉註解與字串比對。
// 這只是第一道防線；真正隔離靠下方 JVM SecurityManager policy（預設拒絕
// 檔案/網路/子程序權限），掃描漏掉的寫法在執行期仍會被 policy 擋下。
const DANGEROUS = [
  { re: /\bjava\s*\.\s*net\b|\bSocket\b|\bServerSocket\b|\bDatagramSocket\b|\bURL\b|\bURI\b|\bHttpClient\b/, label: '網路 API' },
  { re: /\bProcessBuilder\b|\bRuntime\b|\.exec\s*\(/, label: '執行外部程式' },
  { re: /\bjava\s*\.\s*io\b|\bjava\s*\.\s*nio\b|\bFiles\b|\bPaths\b|\bFileInputStream\b|\bFileOutputStream\b|\bRandomAccessFile\b/, label: '檔案存取' },
  { re: /\bsetAccessible\b|\breflect\b|\bClass\s*\.\s*forName\b|\bgetClassLoader\b|\bMethodHandles\b|\bUnsafe\b|\bServiceLoader\b/, label: '反射/類別載入' },
  { re: /\bSystem\s*\.\s*(getenv|getProperty|setProperty|exit|load|loadLibrary|setSecurityManager)\b/, label: 'System 敏感 API' },
  { re: /\bjava\s*\.\s*sql\b|\bjavax\s*\.\s*script\b|\bScriptEngine\b|\bManagementFactory\b|\bsun\s*\.\s*misc\b|\bjdk\s*\.\s*internal\b/, label: '資料庫/腳本/內部 API' },
  { re: /\bThread\b|\bExecutor\b|\bCompletableFuture\b|\bForkJoinPool\b/, label: '多執行緒' },
];
// import 白名單：stage1 只需 java.util / java.math / java.time / java.lang。
const ALLOWED_IMPORT = /^java\.(util|math|time|lang)(\.|$)/;

export function decodeUnicodeEscapes(s) {
  return String(s).replace(/\\u+([0-9a-fA-F]{4})/g, (m, hex) => {
    try { return String.fromCharCode(parseInt(hex, 16)); } catch { return m; }
  });
}

export function stripCommentsAndStrings(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/"""[\s\S]*?"""/g, '""')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");
}

export function scanDangerous(code) {
  const stripped = stripCommentsAndStrings(decodeUnicodeEscapes(code));
  const hits = [];
  for (const m of stripped.matchAll(/^\s*import\s+(static\s+)?([\w.]+(?:\.\*)?)\s*;/gm)) {
    if (m[1] || !ALLOWED_IMPORT.test(m[2])) hits.push(`import ${m[2]}（不在允許清單）`);
  }
  for (const d of DANGEROUS) if (d.re.test(stripped)) hits.push(d.label);
  return [...new Set(hits)];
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
  for (const t of tests) {
    if (typeof t?.input === 'string' && t.input.length > 256 * 1024) throw new Error('測資 input 過長');
    if (typeof t?.output === 'string' && t.output.length > 256 * 1024) throw new Error('測資 output 過長');
  }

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

    const compile = await runProcess(javac, ['-proc:none', '-encoding', 'UTF-8', '-d', dir, srcFile], {
      cwd: dir, env, timeoutMs: 20000, maxOutputBytes: OUTPUT_CAP,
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

    // JVM policy 沙箱：預設拒絕一切，只允許讀取自己編譯產物目錄與少數唯讀系統屬性。
    // 檔案讀寫校內資料、連校內網路、執行外部程式、讀環境變數都會被拒絕。
    const policyPath = join(dir, 'judge.policy');
    const dirUrl = dir.replace(/\\/g, '/');
    await writeFile(policyPath, [
      'grant {',
      `  permission java.io.FilePermission "${dirUrl}/-", "read";`,
      '  permission java.util.PropertyPermission "java.version", "read";',
      '  permission java.util.PropertyPermission "file.encoding", "read";',
      '  permission java.util.PropertyPermission "line.separator", "read";',
      '  permission java.util.PropertyPermission "os.name", "read";',
      '  permission java.util.PropertyPermission "user.language", "read";',
      '};',
      '',
    ].join('\n'), 'utf8');

    const runs = [];
    for (const t of tests) {
      const input = typeof t?.input === 'string' ? t.input : '';
      const expected = typeof t?.output === 'string' ? t.output : '';
      const r = await runProcess(java, [
        '-Xmx256m', '-XX:MaxMetaspaceSize=64m', '-XX:MaxDirectMemorySize=32m',
        '-Xss512k', '-XX:+UseSerialGC',
        '-Djava.security.manager=default',
        `-Djava.security.policy==${policyPath}`,
        '-cp', dir, className,
      ], {
        cwd: dir, env, input, timeoutMs: timeLimitMs, maxOutputBytes: OUTPUT_CAP,
      });
      let statusId;
      // 濾掉 JVM SecurityManager 棄用警告，不混入學員看到的 stderr
      let stderr = r.stderr.split('\n')
        .filter((l) => !/^WARNING: (A command line option has enabled the Security Manager|The Security Manager is deprecated)/.test(l))
        .join('\n');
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
