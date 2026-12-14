// 驗證課程判題題庫：參考解送 Judge0 真編譯執行，對範例＋隱藏測資逐組比對。
import { readFileSync, writeFileSync } from "node:fs";

const problems = JSON.parse(readFileSync(new URL("../oj-lesson-batches/all.json", import.meta.url), "utf8"));
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const unb64 = (s) => (s ? Buffer.from(s, "base64").toString("utf8") : "");

function matches(actual, expected, tol) {
  const norm = (s) => String(s ?? "").replace(/\r\n/g, "\n").split("\n").map((l) => l.replace(/[ \t]+$/, ""));
  const a = norm(actual), e = norm(expected);
  while (a.length && a[a.length - 1] === "") a.pop();
  while (e.length && e[e.length - 1] === "") e.pop();
  if (tol != null) {
    const at = a.join("\n").split(/\s+/).filter(Boolean);
    const et = e.join("\n").split(/\s+/).filter(Boolean);
    if (at.length !== et.length) return false;
    return at.every((tok, i) => {
      const an = Number(tok), en = Number(et[i]);
      if (Number.isFinite(an) && Number.isFinite(en)) return Math.abs(an - en) <= tol;
      return tok === et[i];
    });
  }
  return a.length === e.length && a.every((line, i) => line === e[i]);
}

async function runOne(code, stdin) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch("https://ce.judge0.com/submissions?base64_encoded=true&wait=true", {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (compatible; frc-learning-oj/1.0)" },
        body: JSON.stringify({
          language_id: 91,
          source_code: b64(code),
          stdin: b64(stdin),
          cpu_time_limit: 2,
          wall_time_limit: 5,
          memory_limit: 262144,
        }),
      });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        continue;
      }
      if (!res.ok) throw new Error("judge http " + res.status);
      const data = await res.json();
      return { statusId: data.status?.id ?? 13, stdout: unb64(data.stdout), stderr: unb64(data.stderr), compileOutput: unb64(data.compile_output) };
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
}

const jobs = [];
for (const p of problems) {
  p.samples.forEach((t, i) => jobs.push({ p, kind: "sample", i, t }));
  p.tests.forEach((t, i) => jobs.push({ p, kind: "test", i, t }));
}
console.log("problems", problems.length, "runs", jobs.length);

let idx = 0, done = 0;
const failures = [];
async function worker() {
  while (idx < jobs.length) {
    const job = jobs[idx++];
    try {
      const r = await runOne(job.p.solution, job.t.input);
      const ok = r.statusId === 3 && matches(r.stdout, job.t.output, job.p.floatTolerance);
      if (!ok) failures.push({ id: job.p.id, kind: job.kind, i: job.i, statusId: r.statusId, input: job.t.input, expected: job.t.output, actual: r.stdout, stderr: r.stderr.slice(0, 300), compile: r.compileOutput.slice(0, 500) });
    } catch (err) {
      failures.push({ id: job.p.id, kind: job.kind, i: job.i, error: String(err) });
    }
    done++;
    if (done % 50 === 0) console.log(done, "/", jobs.length, "failures", failures.length);
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log("DONE runs", jobs.length, "failures", failures.length);
writeFileSync(new URL("../oj-lesson-batches/verify-failures.json", import.meta.url), JSON.stringify(failures, null, 1));
for (const f of failures.slice(0, 20)) console.log(JSON.stringify(f));
process.exit(failures.length ? 1 : 0);
