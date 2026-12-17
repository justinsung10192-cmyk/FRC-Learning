// 校內伺服器分段上傳前端邏輯測試（2026-12-17 取代 Drive 版）。
// 用法：node scripts/test-upload.mjs
import {
  FileUploadError, SpeedTracker, UPLOAD_CHUNK_SIZE, UPLOAD_MAX_BYTES,
  formatBytes, formatEta, formatSpeed, startFileUpload,
} from "../src/lib/file-upload.ts";

let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}`); }
}
check("chunk 為 8MB", UPLOAD_CHUNK_SIZE === 8 * 1024 * 1024);
check("上限 20 GB", UPLOAD_MAX_BYTES === 20 * 1024 * 1024 * 1024);
check("1.5 KB", formatBytes(1536) === "1.5 KB");
check("速度 null 計算中", formatSpeed(null) === "計算中…");
check("ETA 90 秒", formatEta(90) === "約 1 分 30 秒");
{
  const t = new SpeedTracker();
  t.sample(0, 0);
  const speed = t.sample(1024 * 1024, 1000);
  check("EMA 速度", speed > 0 && speed <= 1024 * 1024);
}
const mockFile = (size) => ({
  name: "video.mp4", type: "video/mp4", size,
  slice: (start, end) => ({ size: end - start }),
});
const session = {
  fileId: "a".repeat(32), token: "tok",
  uploadBaseUrl: "https://tunnel.example/files/" + "a".repeat(32), chunkSize: 4,
};
const deps = (overrides = {}) => ({
  createSession: async () => session,
  finalize: async (fileId) => ({ id: `srv:${fileId}`, name: "video.mp4" }),
  fetchFn: async (url) => ({
    ok: true,
    json: async () => (String(url).endsWith("/status") ? { offset: 4 } : { ok: true }),
  }),
  sleep: async () => {}, chunkSize: 4, ...overrides,
});
class MockXhr {
  constructor(handler) { this.handler = handler; this.upload = {}; this.headers = {}; }
  open(method, url) { this.method = method; this.url = url; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  send(body) { this.handler(this, body); }
  abort() { this.onabort && this.onabort(); }
  respond(status, obj) {
    this.status = status;
    this.responseText = JSON.stringify(obj || {});
    this.onload && this.onload();
  }
}
{
  const offsets = [];
  const handle = startFileUpload(mockFile(10), deps({
    xhrFactory: () => new MockXhr((xhr) => {
      const offset = Number(new URL(xhr.url).searchParams.get("offset"));
      offsets.push(offset);
      check(`token header (offset ${offset})`, xhr.headers["X-File-Token"] === "tok");
      xhr.respond(200, { offset: Math.min(offset + 4, 10) });
    }),
  }));
  const result = await handle.promise;
  check("三段 offset 0/4/8", JSON.stringify(offsets) === "[0,4,8]");
  check("回傳 srv: 參照", result.id === `srv:${"a".repeat(32)}`);
}
{
  let calls = 0;
  const handle = startFileUpload(mockFile(10), deps({
    xhrFactory: () => new MockXhr((xhr) => {
      calls++;
      const offset = Number(new URL(xhr.url).searchParams.get("offset"));
      if (calls === 1) xhr.respond(409, { offset: 4 });
      else xhr.respond(200, { offset: Math.min(offset + 4, 10) });
    }),
  }));
  const result = await handle.promise;
  check("409 offset 對齊續傳", !!result.id && calls === 3);
}
{
  let calls = 0;
  const handle = startFileUpload(mockFile(10), deps({
    xhrFactory: () => new MockXhr((xhr) => {
      calls++;
      const offset = Number(new URL(xhr.url).searchParams.get("offset"));
      if (calls === 1) xhr.onerror();
      else xhr.respond(200, { offset: Math.min(offset + 4, 10) });
    }),
  }));
  const result = await handle.promise;
  check("網路錯誤查 status 續傳", !!result.id);
}
{
  const handle = startFileUpload(mockFile(10), deps({
    createSession: async () => { throw new Error("校內伺服器目前離線，上傳暫時不可用，請稍後再試。"); },
  }));
  let err = null;
  try { await handle.promise; } catch (e) { err = e; }
  check("離線明確訊息", err instanceof FileUploadError && err.code === "not-configured");
}
{
  const handle = startFileUpload(mockFile(10), deps({
    xhrFactory: () => new MockXhr(() => {}),
  }));
  await new Promise((r) => setTimeout(r, 10));
  handle.cancel();
  let err = null;
  try { await handle.promise; } catch (e) { err = e; }
  check("取消 cancelled", err instanceof FileUploadError && err.code === "cancelled");
}
console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
