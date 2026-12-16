// 使用者自備 Judge0 金鑰測試（2026-12-16）：
// - 金鑰格式檢查、使用者 pool 只用自己的金鑰（站方金鑰不混入）
// - 判題請求帶 x-rapidapi-key / x-rapidapi-host，成功回結果
// - 金鑰失效（401）與額度用完（429 quota）錯誤種類正確，錯誤不含金鑰
// - 前端/後端靜態檢查：localStorage、header 名、CORS、教學連結、不存伺服器
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createUserJudge0Pool,
  isValidUserJudgeKey,
} from "../worker/src/judge0-pool.js";

let passed = 0;
function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => { passed++; console.log(`ok - ${name}`); });
}

const KEY = "testkey1234567890abcdEFGH";

await check("金鑰格式檢查", () => {
  assert.equal(isValidUserJudgeKey(KEY), true);
  assert.equal(isValidUserJudgeKey("short"), false);
  assert.equal(isValidUserJudgeKey("has space in the key value"), false);
  assert.equal(isValidUserJudgeKey(""), false);
  assert.equal(isValidUserJudgeKey(null), false);
  assert.equal(isValidUserJudgeKey("x".repeat(300)), false);
});

await check("使用者 pool 不混入站方金鑰", () => {
  const pool = createUserJudge0Pool(KEY, {
    JUDGE0_KEYS: JSON.stringify(["sitekey1234567890abcd"]),
    JUDGE0_KEY_1: "sitekey1234567890abcd",
  });
  const health = pool.health();
  assert.equal(health.endpoints.length, 1);
  assert.equal(health.endpoints[0].label, "own-key");
  assert.equal(health.endpoints[0].hostname, "judge0-ce.p.rapidapi.com");
  assert.ok(!JSON.stringify(health).includes(KEY), "健康狀態不可含金鑰");
});

function mockFetch(status, body, capture) {
  return async (url, init) => {
    capture.url = url;
    capture.headers = init.headers;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => null },
      text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    };
  };
}
const b64 = (s) => Buffer.from(s).toString("base64");

await check("用使用者金鑰判題成功且 header 正確", async () => {
  const capture = {};
  const pool = createUserJudge0Pool(KEY, {});
  pool.setFetchImpl(mockFetch(200, {
    status: { id: 3 }, stdout: b64("42\n"), stderr: null, compile_output: null, time: "0.01",
  }, capture));
  const result = await pool.run("class Main {}", "");
  assert.equal(result.statusId, 3);
  assert.equal(result.stdout, "42\n");
  assert.equal(capture.headers["x-rapidapi-key"], KEY);
  assert.equal(capture.headers["x-rapidapi-host"], "judge0-ce.p.rapidapi.com");
  assert.ok(capture.url.startsWith("https://judge0-ce.p.rapidapi.com/submissions"));
});

await check("金鑰失效 401 -> auth 錯誤且不含金鑰", async () => {
  const pool = createUserJudge0Pool(KEY, {});
  pool.setFetchImpl(mockFetch(401, "unauthorized", {}));
  await assert.rejects(pool.run("class Main {}", ""), (err) => {
    assert.equal(err.kind, "auth");
    assert.ok(!String(err.message).includes(KEY));
    return true;
  });
});

await check("額度用完 429 quota -> quota 錯誤", async () => {
  const pool = createUserJudge0Pool(KEY, {});
  pool.setFetchImpl(mockFetch(429, "You have exceeded the daily quota", {}));
  await assert.rejects(pool.run("class Main {}", ""), (err) => {
    assert.equal(err.kind, "quota");
    return true;
  });
});

await check("前端/後端接線與安全靜態檢查", () => {
  const index = readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
  assert.ok(index.includes('request.headers.get("X-Judge0-Key")'));
  assert.ok(index.includes("X-Judge0-Key"), "CORS 允許 header");
  assert.ok(index.includes("judge_key_invalid") && index.includes("judge_key_quota"));
  assert.ok(index.includes("fallbackAvailable: true"));
  assert.ok(!/INSERT INTO[^;]*judge/i.test(index), "金鑰不進資料庫");

  const lib = readFileSync(new URL("../src/lib/judge-key.ts", import.meta.url), "utf8");
  assert.ok(lib.includes("localStorage") && lib.includes("frc.judgeKey"));
  assert.ok(lib.includes('"X-Judge0-Key"'));

  const settings = readFileSync(
    new URL("../src/components/judge-key-settings.tsx", import.meta.url), "utf8");
  assert.ok(settings.includes("rapidapi.com/judge0-official/api/judge0-ce"), "教學官方連結");
  assert.ok(settings.includes("Basic") && settings.includes("Subscribe"), "免費方案步驟");
  assert.ok(settings.includes("清除金鑰"));
  assert.ok(settings.includes("改用站方判題重送"), "退回選項");

  for (const page of ["../src/pages/oj/OjProblem.tsx", "../src/pages/oj/OjIndex.tsx",
    "../src/pages/learn/LessonPage.tsx"]) {
    const src = readFileSync(new URL(page, import.meta.url), "utf8");
    assert.ok(src.includes("JudgeKeySettings"), `${page} 有金鑰設定`);
  }
  const oj = readFileSync(new URL("../src/pages/oj/OjProblem.tsx", import.meta.url), "utf8");
  assert.ok(oj.includes("submit(false)"), "題目頁可退回站方判題");
  const lesson = readFileSync(new URL("../src/pages/learn/LessonPage.tsx", import.meta.url), "utf8");
  assert.ok(lesson.includes("submit(false)"), "課程判題可退回站方判題");

  const ai = readFileSync(new URL("../src/pages/AiDebug.tsx", import.meta.url), "utf8");
  for (const needle of ["console.groq.com/keys", "aistudio.google.com/apikey",
    "openrouter.ai/keys", "api.groq.com/openai/v1/chat/completions",
    "openrouter/free", "套用"]) {
    assert.ok(ai.includes(needle), `AI 教學含 ${needle}`);
  }
});

console.log(`\ntest-judge-user-key: ${passed} passed`);
