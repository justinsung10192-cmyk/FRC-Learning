// 內容管理 + AI 助理 + 文件辨識權限/資安測試（2026-12-15）。
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration = ["0001_init.sql", "0002_team.sql", "0005_auth.sql", "0006_approval.sql",
  "0011_team_ops.sql", "0012_public_profiles.sql", "0013_site_content.sql",
  "0014_doc_uploads.sql", "0015_site_content_seed.sql", "0016_enrollment_year.sql"]
  .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n");
let passed = 0, failed = 0;
const check = (name, ok) => { ok ? passed++ : failed++; console.log(`  ${ok ? "✓" : "✗"} ${name}`); };
const db = new DatabaseSync(":memory:");
db.exec(migration);
const env = { DB: { prepare(sql) {
  const stmt = db.prepare(sql);
  const bound = (...p) => ({
    run() { const i = stmt.run(...p); return { success: true, meta: { changes: i.changes } }; },
    all() { return { results: stmt.all(...p) }; },
    first() { const r = stmt.get(...p); return r === undefined ? null : r; },
  });
  return { bind: (...p) => bound(...p), run: () => bound().run(), all: () => bound().all(), first: () => bound().first() };
} } };
async function call(method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", ...headers } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null; try { data = await res.json(); } catch { /* ignore */ }
  return { status: res.status, data };
}
const now = new Date().toISOString();
for (const [id, role] of [["admin1", "admin"], ["off1", "student"], ["stu1", "student"]]) {
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES (?,?,?,?,?)")
    .run(id, id, `${id}@test.local`, role, now);
  seedSession(db, id);
}
db.prepare("INSERT INTO team_members (profile_id,student_id,team_role,updated_at) VALUES ('off1','S1','officer',?)").run(now);
const H = (id) => authHeaders(id);

// 種子與公開 API
let r = await call("GET", "/api/public/site-content");
check("公開 API 回種子第一版", r.status === 200 && r.data.content.hero.title2 === "FRC Team 7526");
check("種子三組/Java/贊助牆", r.data.content.groups.length === 3 &&
  JSON.stringify(r.data.content).includes("Java") && r.data.content.sponsors.length === 4);
check("公開 API 無個資", !JSON.stringify(r.data).includes("@test.local"));

// 權限
r = await call("GET", "/api/admin/site-content");
check("未登入不能進內容管理", r.status === 401);
r = await call("POST", "/api/admin/site-content/draft", { content: { hero: {} } }, H("stu1"));
check("一般隊員不能改官網內容", r.status === 403);
r = await call("POST", "/api/admin/site-content/ai", { instruction: "改標題" }, H("stu1"));
check("一般隊員不能用 AI 助理", r.status === 403);
r = await call("POST", "/api/admin/site-content/doc-recognize",
  { fileName: "a.pdf", mime: "application/pdf", size: 100, dataBase64: "AAAA" }, H("stu1"));
check("一般隊員不能上傳文件辨識", r.status === 403);
r = await call("POST", "/api/admin/site-content/doc-recognize",
  { fileName: "a.pdf", mime: "application/pdf", size: 100, dataBase64: "AAAA" });
check("未登入不能文件辨識", r.status === 401);

// 草稿不影響線上、發布、回復
const pub = (await call("GET", "/api/public/site-content")).data.content;
const draft = JSON.parse(JSON.stringify(pub));
draft.texts.joinDesc = { zh: "草稿招募說明", en: "" };
draft.style = { ...draft.style, accent: "deep-blue", cardStyle: "glow", titleScale: 1.2 };
draft.animation = { effect: "glow", speed: 0.6, intensity: 0.8, trigger: "scroll" };
r = await call("POST", "/api/admin/site-content/draft", { content: draft }, H("off1"));
check("幹部可存草稿", r.status === 200);
r = await call("GET", "/api/public/site-content");
check("草稿不影響線上", !JSON.stringify(r.data).includes("草稿招募說明"));
r = await call("POST", "/api/admin/site-content/publish", {}, H("off1"));
check("幹部可發布草稿", r.status === 200);
r = await call("GET", "/api/public/site-content");
check("發布後造型/動畫/內容生效", r.data.content.style.accent === "deep-blue" &&
  r.data.content.animation.speed === 0.6 && JSON.stringify(r.data).includes("草稿招募說明"));
const versions = (await call("GET", "/api/admin/site-content", undefined, H("admin1"))).data.versions;
const seed = versions.find((v) => v.note.includes("種子"));
r = await call("POST", "/api/admin/site-content/restore", { versionId: seed.id }, H("off1"));
check("幹部不能回復版本（限管理員）", r.status === 403);
r = await call("POST", "/api/admin/site-content/restore", { versionId: seed.id }, H("admin1"));
check("管理員一鍵回復", r.status === 200);
r = await call("GET", "/api/public/site-content");
check("回復後回到種子內容", !JSON.stringify(r.data).includes("草稿招募說明"));

// 驗證擋壞資料
for (const [name, bad] of [
  ["擋任意 HTML", { texts: { aboutTitle: { zh: "<script>alert(1)</script>", en: "" } } }],
  ["擋 javascript 連結", { mediaLinks: [{ title: "x", url: "javascript:alert(1)", desc: { zh: "", en: "" } }] }],
  ["擋系統欄位", { role: "admin" }],
  ["擋造型超限", { style: { titleScale: 9 } }],
  ["擋 SVG 圖片", { logoData: "data:image/svg+xml;base64,PHN2Zz4=" }],
]) {
  r = await call("POST", "/api/admin/site-content/draft", { content: bad }, H("off1"));
  check(name, r.status === 400);
}

// AI 無金鑰降級 + 越權 patch（doc-apply 共用 applyAiPatch）
r = await call("POST", "/api/admin/site-content/ai", { instruction: "深藍科技風" }, H("off1"));
check("AI 無金鑰降級 503 中文說明", r.status === 503 && /金鑰/.test(r.data.error));
r = await call("POST", "/api/admin/site-content/doc-recognize",
  { fileName: "企劃.pdf", mime: "application/pdf", size: 100, dataBase64: "AAAA" }, H("off1"));
check("文件辨識無金鑰降級", r.status === 503);
r = await call("POST", "/api/admin/site-content/doc-recognize",
  { fileName: "evil.exe", mime: "application/octet-stream", size: 100, dataBase64: "AAAA" }, H("off1"));
check("擋可執行檔", r.status === 400);
for (const [name, ops] of [
  ["AI patch 擋帳號欄位", [{ path: "profiles[0].role", value: "admin" }]],
  ["AI patch 擋加入金鑰", [{ path: "texts.joinKey", value: "x" }]],
  ["AI patch 擋造型超限", [{ path: "style.titleScale", value: 99 }]],
  ["AI patch 擋 HTML", [{ path: "texts.aboutTitle", value: { zh: "<img src=x onerror=alert(1)>", en: "" } }]],
]) {
  r = await call("POST", "/api/admin/site-content/doc-apply", { ops }, H("off1"));
  check(name, r.status === 400);
}
r = await call("POST", "/api/admin/site-content/doc-apply",
  { ops: [{ path: "news[0]", value: { id: "n1", title: { zh: "南科模擬賽消息", en: "STSP" },
    body: { zh: "內容", en: "" }, photoData: null, pinned: true, date: "2026-12-15" }, summary: "新增消息" }] }, H("off1"));
check("勾選項目產生草稿", r.status === 200);
r = await call("GET", "/api/public/site-content");
check("文件草稿未發布不影響線上", !JSON.stringify(r.data).includes("南科模擬賽消息"));

// 匯出/匯入限管理員
r = await call("GET", "/api/admin/site-content/export", undefined, H("off1"));
check("幹部不能匯出備份", r.status === 403);
r = await call("GET", "/api/admin/site-content/export", undefined, H("admin1"));
check("管理員匯出備份", r.status === 200 && !!r.data.content);
r = await call("POST", "/api/admin/site-content/import", { content: { role: "admin" } }, H("admin1"));
check("匯入驗證擋壞資料", r.status === 400);
// AI 金鑰不回傳
r = await call("POST", "/api/admin/site-content/ai-key", { apiKey: "test-key-1234567890" }, H("off1"));
check("幹部不能設 AI 金鑰", r.status === 403);
r = await call("POST", "/api/admin/site-content/ai-key", { apiKey: "test-key-1234567890" }, H("admin1"));
check("管理員設金鑰且不回傳", r.status === 200 && !JSON.stringify(r.data).includes("test-key"));
r = await call("GET", "/api/admin/site-content", undefined, H("admin1"));
check("金鑰狀態只回布林", r.data.aiConfigured === true && !JSON.stringify(r.data).includes("test-key"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
