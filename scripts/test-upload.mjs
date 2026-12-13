// Drive resumable upload 前端邏輯測試：分段規劃、Range 解析、格式化、
// 速度 EMA／ETA，以及用 mock XHR 驗證分段直傳協定（308 續傳、網路錯誤
// 查狀態續傳、5xx 重試、session 404 重建、取消、未設定 503 訊息）。
// 注意：沒有 Google Drive 憑證，無法實測真實 Drive 上傳；本測試以 mock 驗證
// 協定形狀與邏輯為準。用法：node scripts/test-upload.mjs
import {
  DriveUploadError,
  SpeedTracker,
  UPLOAD_CHUNK_SIZE,
  UPLOAD_MAX_BYTES,
  contentRangeHeader,
  formatBytes,
  formatEta,
  formatSpeed,
  parseRangeHeader,
  planChunk,
  startDriveUpload,
} from "../src/lib/drive-upload.ts";

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tick = () => new Promise((r) => setTimeout(r, 0));

console.log("\n== 上傳：分段規劃 ==");
{
  check("chunk 為 8MB 且是 256KB 倍數", UPLOAD_CHUNK_SIZE === 8 * 1024 * 1024 && UPLOAD_CHUNK_SIZE % (256 * 1024) === 0);
  check("上限 20 GB", UPLOAD_MAX_BYTES === 20 * 1024 * 1024 * 1024);
  check("第一段", eq(planChunk(0, 10, 4), { start: 0, endInclusive: 3, length: 4 }));
  check("中間段", eq(planChunk(4, 10, 4), { start: 4, endInclusive: 7, length: 4 }));
  check("最後一段不足 chunk", eq(planChunk(8, 10, 4), { start: 8, endInclusive: 9, length: 2 }));
  check("offset 達 total 回 null", planChunk(10, 10, 4) === null);
  check("3GB 影片第一段 8MB", planChunk(0, 3 * 1024 * 1024 * 1024).length === UPLOAD_CHUNK_SIZE);
  check("Content-Range 格式", contentRangeHeader({ start: 8, endInclusive: 9, length: 2 }, 10) === "bytes 8-9/10");
}

console.log("\n== 上傳：Range header 解析 ==");
{
  check("bytes=0-8388607 → 下一 offset 8388608", parseRangeHeader("bytes=0-8388607") === 8388608);
  check("bytes=0-0 → 1", parseRangeHeader("bytes=0-0") === 1);
  check("null 回 null", parseRangeHeader(null) === null);
  check("空字串回 null", parseRangeHeader("") === null);
  check("格式錯誤回 null", parseRangeHeader("bytes=100-200") === null && parseRangeHeader("garbage") === null);
}

console.log("\n== 上傳：格式化（大小／速度／ETA） ==");
{
  check("500 B", formatBytes(500) === "500 B");
  check("1.5 KB", formatBytes(1536) === "1.5 KB");
  check("2.0 MB", formatBytes(2 * 1024 * 1024) === "2.0 MB");
  check("150 MB 不帶小數", formatBytes(150 * 1024 * 1024) === "150 MB");
  check("3.0 GB", formatBytes(3 * 1024 * 1024 * 1024) === "3.0 GB");
  check("速度 null 顯示計算中", formatSpeed(null) === "計算中…");
  check("速度 12.0 MB/s", formatSpeed(12 * 1024 * 1024) === "12.0 MB/s");
  check("ETA null 顯示計算中", formatEta(null) === "計算中…");
  check("ETA 45 秒", formatEta(45) === "約 45 秒");
  check("ETA 2 分 5 秒", formatEta(125) === "約 2 分 5 秒");
  check("ETA 整分", formatEta(180) === "約 3 分");
  check("ETA 1 小時", formatEta(3600) === "約 1 小時");
  check("ETA 1 小時 5 分", formatEta(3900) === "約 1 小時 5 分");
}

console.log("\n== 上傳：速度 EMA ==");
{
  const t = new SpeedTracker();
  check("第一個樣本尚無速度", t.sample(0, 0) === null);
  const s1 = t.sample(1024 * 1024, 1000);
  check("1 秒傳 1MB → 約 1 MB/s", Math.abs(s1 - 1024 * 1024) < 1, String(s1));
  const s2 = t.sample(3 * 1024 * 1024, 2000);
  check("速度變快時 EMA 平滑上升（介於 1–2 MB/s）", s2 > 1024 * 1024 && s2 < 2 * 1024 * 1024, String(Math.round(s2)));
  const s3 = t.sample(3 * 1024 * 1024 + 100, 2050);
  check("太密集的事件不更新速度", s3 === s2);
  const s4 = t.sample(100, 3000);
  check("進度倒退（重試續傳）不產生負速度", s4 === s2);
}

// ---- mock XHR ----
class MockXHR {
  constructor(handler) {
    this.handler = handler;
    this.headers = {};
    this.upload = {};
    this.status = 0;
    this.responseText = "";
    this.responseHeaders = {};
    this.aborted = false;
  }
  open(method, url) { this.method = method; this.url = url; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  getResponseHeader(name) { return this.responseHeaders[name.toLowerCase()] ?? null; }
  send(body) { this.body = body; this.handler(this); }
  abort() { this.aborted = true; queueMicrotask(() => this.onabort?.()); }
  respond(status, { range = null, text = "" } = {}) {
    this.status = status;
    this.responseText = text;
    this.responseHeaders = range ? { range } : {};
    queueMicrotask(() => this.onload?.());
  }
  failNetwork() { queueMicrotask(() => this.onerror?.()); }
  progress(loaded) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total: this.body?.size ?? loaded });
  }
}

function makeDeps(handler, overrides = {}) {
  const calls = { createSession: 0, finalize: [], ranges: [], sleeps: [] };
  const deps = {
    createSession: async () => {
      calls.createSession++;
      return { sessionUrl: `https://upload.example/session-${calls.createSession}` };
    },
    finalize: async (fileId) => {
      calls.finalize.push(fileId);
      return { id: fileId, name: "v.mp4", mimeType: "video/mp4", size: "10" };
    },
    xhrFactory: () => new MockXHR((xhr) => {
      calls.ranges.push(xhr.headers["Content-Range"]);
      handler(xhr, calls);
    }),
    sleep: async (ms) => { calls.sleeps.push(ms); },
    chunkSize: 4,
    ...overrides,
  };
  return { deps, calls };
}

const testFile = (size = 10) =>
  new File([new Uint8Array(size)], "v.mp4", { type: "video/mp4" });

console.log("\n== 上傳引擎：分段直傳成功（308 續傳 → 201 完成） ==");
{
  const progress = [];
  const { deps, calls } = makeDeps((xhr) => {
    const range = xhr.headers["Content-Range"];
    if (range === "bytes 0-3/10") { xhr.progress(2); xhr.respond(308, { range: "bytes=0-3" }); }
    else if (range === "bytes 4-7/10") xhr.respond(308, { range: "bytes=0-7" });
    else if (range === "bytes 8-9/10") xhr.respond(201, { text: JSON.stringify({ id: "drivefile123456" }) });
    else xhr.respond(500);
  });
  const result = await startDriveUpload(testFile(10), deps, (p) => progress.push(p)).promise;
  check("回傳 finalize 結果", result.id === "drivefile123456" && eq(calls.finalize, ["drivefile123456"]));
  check("分段 Content-Range 依序正確", eq(calls.ranges, ["bytes 0-3/10", "bytes 4-7/10", "bytes 8-9/10"]), calls.ranges.join(","));
  check("session 只建一次", calls.createSession === 1);
  const percents = progress.map((p) => p.percent);
  check("進度單調上升且最後 100%", percents.every((v, i) => i === 0 || v >= percents[i - 1]) && percents[percents.length - 1] === 100, percents.map((v) => Math.round(v)).join(","));
  check("段落內 progress 有反映（loaded=2）", progress.some((p) => p.loaded === 2));
  check("最後 phase 為 done", progress[progress.length - 1].phase === "done");
  check("進度含速度與 ETA 欄位", progress.every((p) => "speedBps" in p && "etaSeconds" in p));
}

console.log("\n== 上傳引擎：網路錯誤後查狀態續傳 ==");
{
  let chunk2Attempts = 0;
  const { deps, calls } = makeDeps((xhr) => {
    const range = xhr.headers["Content-Range"];
    if (range === "bytes 0-3/10") xhr.respond(308, { range: "bytes=0-3" });
    else if (range === "bytes 4-7/10" && ++chunk2Attempts === 1) xhr.failNetwork();
    else if (range === "bytes */10") xhr.respond(308, { range: "bytes=0-5" }); // Google Drive 已收到 6 bytes
    else if (range === "bytes 6-9/10") xhr.respond(200, { text: JSON.stringify({ id: "resumedfile1234" }) });
    else xhr.respond(500);
  });
  const result = await startDriveUpload(testFile(10), deps).promise;
  check("續傳成功", result.id === "resumedfile1234");
  check("錯誤後先查狀態（bytes */10）再從 offset 6 續傳",
    eq(calls.ranges, ["bytes 0-3/10", "bytes 4-7/10", "bytes */10", "bytes 6-9/10"]), calls.ranges.join(","));
  check("重試前有退避等待（總計 ≥1 秒）", calls.sleeps.reduce((a, b) => a + b, 0) >= 1000, JSON.stringify(calls.sleeps));
}

console.log("\n== 上傳引擎：5xx 重試 ==");
{
  let attempts = 0;
  const { deps, calls } = makeDeps((xhr) => {
    const range = xhr.headers["Content-Range"];
    if (range === "bytes 0-3/10" && ++attempts === 1) xhr.respond(503);
    else if (range === "bytes */10") xhr.respond(308, {}); // 還沒收到任何 bytes
    else if (range === "bytes 0-3/10") xhr.respond(308, { range: "bytes=0-3" });
    else if (range === "bytes 4-7/10") xhr.respond(308, { range: "bytes=0-7" });
    else if (range === "bytes 8-9/10") xhr.respond(201, { text: JSON.stringify({ id: "retryfile123456" }) });
    else xhr.respond(500);
  });
  const result = await startDriveUpload(testFile(10), deps).promise;
  check("5xx 後重試成功", result.id === "retryfile123456");
  check("5xx 後查狀態再重傳該段", calls.ranges[1] === "bytes */10" && calls.ranges[2] === "bytes 0-3/10", calls.ranges.join(","));
}

console.log("\n== 上傳引擎：session 404 過期重建一次 ==");
{
  const { deps, calls } = makeDeps((xhr) => {
    if (xhr.url.endsWith("session-1")) xhr.respond(404);
    else if (xhr.headers["Content-Range"] === "bytes 0-3/10") xhr.respond(308, { range: "bytes=0-3" });
    else if (xhr.headers["Content-Range"] === "bytes 4-7/10") xhr.respond(308, { range: "bytes=0-7" });
    else if (xhr.headers["Content-Range"] === "bytes 8-9/10") xhr.respond(201, { text: JSON.stringify({ id: "newsession12345" }) });
    else xhr.respond(500);
  });
  const result = await startDriveUpload(testFile(10), deps).promise;
  check("404 後重建 session 並成功", result.id === "newsession12345" && calls.createSession === 2);
}
{
  const { deps } = makeDeps((xhr) => xhr.respond(404));
  let err = null;
  try { await startDriveUpload(testFile(10), deps).promise; } catch (e) { err = e; }
  check("重建後仍 404 則失敗並給中文錯誤", err instanceof DriveUploadError && err.code === "server" && /重新上傳/.test(err.message), err?.message);
}

console.log("\n== 上傳引擎：取消 ==");
{
  const realFetch = globalThis.fetch;
  const fetchCalls = [];
  globalThis.fetch = async (url, init) => { fetchCalls.push({ url: String(url), method: init?.method }); return new Response(null, { status: 204 }); };
  try {
    let pendingXhr = null;
    const { deps } = makeDeps((xhr) => { pendingXhr = xhr; /* 不回應，模擬傳輸中 */ });
    const handle = startDriveUpload(testFile(10), deps);
    await tick(); await tick();
    handle.cancel();
    let err = null;
    try { await handle.promise; } catch (e) { err = e; }
    check("取消後 promise 以 cancelled 拒絕", err instanceof DriveUploadError && err.code === "cancelled", err?.message);
    check("取消時 abort 目前 XHR", pendingXhr?.aborted === true);
    check("取消時 DELETE session 通知 Google Drive", fetchCalls.some((c) => c.method === "DELETE" && c.url.includes("session-1")), JSON.stringify(fetchCalls));
  } finally {
    globalThis.fetch = realFetch;
  }
}

console.log("\n== 上傳引擎：未設定憑證／檔案檢查／finalize 失敗 ==");
{
  const { deps } = makeDeps(() => {}, {
    createSession: async () => { throw new Error("檔案上傳服務尚未設定，請稍後再試。"); },
  });
  let err = null;
  try { await startDriveUpload(testFile(10), deps).promise; } catch (e) { err = e; }
  check("503 未設定轉成明確訊息", err instanceof DriveUploadError && err.code === "not-configured" && err.message.includes("檔案上傳服務尚未設定"), err?.message);
}
{
  let sessionCalled = false;
  const { deps } = makeDeps(() => {}, {
    createSession: async () => { sessionCalled = true; return { sessionUrl: "https://upload.example/s" }; },
  });
  const bigFile = { name: "big.mp4", type: "video/mp4", size: UPLOAD_MAX_BYTES + 1, slice: () => new Blob([]) };
  let err = null;
  try { await startDriveUpload(bigFile, deps).promise; } catch (e) { err = e; }
  check("超過 20 GB 前端先擋下且不建 session", err?.code === "too-large" && !sessionCalled, err?.message);
  err = null;
  try { await startDriveUpload(testFile(0), deps).promise; } catch (e) { err = e; }
  check("空檔案擋下", err?.code === "empty-file", err?.message);
}
{
  const { deps } = makeDeps(
    (xhr) => xhr.respond(201, { text: JSON.stringify({ id: "finalizefail123" }) }),
    { finalize: async () => { throw new Error("完成上傳失敗，請稍後再試。"); }, chunkSize: 1024 },
  );
  let err = null;
  try { await startDriveUpload(testFile(10), deps).promise; } catch (e) { err = e; }
  check("finalize 失敗把中文錯誤往外丟", err?.message === "完成上傳失敗，請稍後再試。", err?.message);
}

console.log("\n================ 結果 ================");
console.log(`通過 ${passed} 項，失敗 ${failed} 項`);
if (failed) { console.log("失敗項目：" + failures.join("、")); process.exit(1); }
console.log("ALL UPLOAD TESTS PASSED");
