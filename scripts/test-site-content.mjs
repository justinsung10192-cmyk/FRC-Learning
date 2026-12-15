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
  "0014_doc_uploads.sql", "0015_site_content_seed.sql", "0016_enrollment_year.sql",
  "0017_active_member.sql"]
  .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n");
let passed = 0, failed = 0;
const check = (name, ok) => { ok ? passed++ : failed++; console.log(`  ${ok ? "✓" : "✗"} ${name}`); };
const db = new DatabaseSync(":memory:");
db.exec(migration);
// 全站舊金鑰遷移刪除（0018）
db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('ai_gemini_key','plain:old-shared-key',?)").run(new Date().toISOString());
db.exec(readFileSync(join(root, "migrations", "0018_officer_ai_settings.sql"), "utf8"));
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
for (const [id, role] of [["admin1", "admin"], ["off1", "student"], ["off2", "student"], ["stu1", "student"]]) {
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES (?,?,?,?,?)")
    .run(id, id, `${id}@test.local`, role, now);
  seedSession(db, id);
}
db.prepare("INSERT INTO team_members (profile_id,student_id,team_role,updated_at) VALUES ('off1','S1','officer',?)").run(now);
db.prepare("INSERT INTO team_members (profile_id,student_id,team_role,updated_at) VALUES ('off2','S2','officer',?)").run(now);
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
check("幹部可回復版本（出事不用等管理員）", r.status === 200);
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
// ---- 個人 AI 設定（各幹部自備金鑰）+ 自動翻譯 ----
check("全站舊金鑰已刪除", !db.prepare("SELECT value FROM app_settings WHERE key='ai_gemini_key'").get());
r = await call("GET", "/api/admin/site-content/ai-settings", undefined, H("stu1"));
check("一般隊員不能進 AI 設定", r.status === 403);
r = await call("GET", "/api/admin/site-content/ai-settings", undefined, H("off1"));
check("幹部初始未設定自己的金鑰", r.status === 200 && r.data.aiSettings.configured === false &&
  r.data.aiSettings.providers.some((x) => x.key === "deepseek"));
r = await call("POST", "/api/admin/site-content/translate",
  { items: [{ id: "a", zh: "加入我們" }] }, H("off1"));
check("翻譯無金鑰降級 503 中文說明", r.status === 503 && /自己的 AI 金鑰/.test(r.data.error));
// SSRF
for (const bad of ["http://api.example.com/v1", "https://localhost/v1", "https://127.0.0.1/v1",
  "https://192.168.1.1/v1", "https://10.0.0.5/v1", "https://172.16.0.1/v1",
  "https://[::1]/v1", "https://user:pass@api.example.com/v1"]) {
  r = await call("POST", "/api/admin/site-content/ai-settings",
    { provider: "custom", model: "m1", baseUrl: bad, apiKey: "test-key-123456" }, H("off1"));
  check(`自訂端點擋 ${bad}`, r.status === 400);
}
// 幹部 A 設定 DeepSeek 金鑰（不回傳）
r = await call("POST", "/api/admin/site-content/ai-settings",
  { provider: "deepseek", model: "deepseek-chat", apiKey: "deepseek-key-AAAA1111" }, H("off1"));
check("幹部設定自己的 DeepSeek 金鑰且不回傳",
  r.status === 200 && r.data.aiSettings.configured === true &&
  !JSON.stringify(r.data).includes("deepseek-key"));
// 幹部 B / 管理員用不到 A 的金鑰、看不到
r = await call("GET", "/api/admin/site-content/ai-settings", undefined, H("off2"));
check("幹部 B 看不到 A 的金鑰且自己未設定",
  r.data.aiSettings.configured === false && !JSON.stringify(r.data).includes("deepseek-key"));
r = await call("GET", "/api/admin/site-content", undefined, H("admin1"));
check("管理員 aiConfigured 只看自己（未設定）", r.data.aiConfigured === false);
r = await call("POST", "/api/admin/site-content/translate",
  { items: [{ id: "a", zh: "加入我們" }] }, H("off2"));
check("幹部 B 用不到 A 的金鑰（翻譯降級）", r.status === 503);
// DeepSeek 不支援圖片/PDF 明確提示
r = await call("POST", "/api/admin/site-content/doc-recognize",
  { fileName: "a.pdf", mime: "application/pdf", size: 100, dataBase64: "AAAA" }, H("off1"));
check("DeepSeek PDF 辨識明確提示不支援", r.status === 502 && /不支援 PDF/.test(r.data.error));
r = await call("POST", "/api/admin/site-content/doc-recognize",
  { fileName: "a.png", mime: "image/png", size: 100, dataBase64: "AAAA" }, H("off1"));
check("DeepSeek 圖片辨識明確提示不支援", r.status === 502 && /不支援圖片/.test(r.data.error));

// 假供應商回應：翻譯補空白、測試連線、供應商切換
const realFetch = globalThis.fetch;
let lastAuth = "";
globalThis.fetch = async (url, init) => {
  lastAuth = (init.headers && (init.headers.Authorization || init.headers["x-goog-api-key"] || init.headers["x-api-key"])) || "";
  const body = JSON.parse(init.body);
  const prompt = JSON.stringify(body);
  let text = "OK";
  if (prompt.includes("待翻譯項目")) {
    text = JSON.stringify({ translations: [
      { id: "a", en: "Join Us" }, { id: "b", en: "FRC Team 7526 — Active members" }] });
  }
  if (String(url).includes("generativelanguage")) {
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
      { status: 200, headers: { "Content-Type": "application/json" } });
  }
  if (String(url).includes("anthropic")) {
    return new Response(JSON.stringify({ content: [{ type: "text", text }] }),
      { status: 200, headers: { "Content-Type": "application/json" } });
  }
  return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }),
    { status: 200, headers: { "Content-Type": "application/json" } });
};
r = await call("POST", "/api/admin/site-content/translate",
  { items: [{ id: "a", zh: "加入我們" }, { id: "b", zh: "FRC Team 7526 目前在隊成員" }] }, H("off1"));
check("自動翻譯回譯文（專有名詞保留）", r.status === 200 &&
  r.data.translations.length === 2 && r.data.translations[1].en.includes("FRC Team 7526"));
check("翻譯用本人金鑰呼叫供應商", String(lastAuth).includes("deepseek-key-AAAA1111"));
r = await call("POST", "/api/admin/site-content/ai-settings",
  { action: "test", provider: "deepseek", model: "deepseek-chat", apiKey: "" }, H("off1"));
check("測試連線成功（用已保存本人金鑰）", r.status === 200 && /連線成功/.test(r.data.message));
// 切換供應商需重新填金鑰
r = await call("POST", "/api/admin/site-content/ai-settings",
  { provider: "gemini", model: "gemini-2.5-flash", apiKey: "" }, H("off1"));
check("切換供應商未填金鑰被擋", r.status === 400);
r = await call("POST", "/api/admin/site-content/ai-settings",
  { provider: "gemini", model: "gemini-2.5-flash", apiKey: "gemini-key-BBBB2222" }, H("off1"));
check("切換 Gemini 供應商成功", r.status === 200 && r.data.aiSettings.provider === "gemini");
r = await call("POST", "/api/admin/site-content/ai-settings",
  { action: "test", provider: "gemini", model: "gemini-2.5-flash", apiKey: "" }, H("off1"));
check("Gemini 測試連線成功", r.status === 200);
// 刪除金鑰後 AI 停用
r = await call("POST", "/api/admin/site-content/ai-settings", { action: "delete" }, H("off1"));
check("刪除自己的金鑰", r.status === 200 && r.data.aiSettings.configured === false);
r = await call("POST", "/api/admin/site-content/translate",
  { items: [{ id: "a", zh: "加入我們" }] }, H("off1"));
check("刪除金鑰後翻譯停用降級", r.status === 503);
// 降權刪金鑰：off2 設定後被管理員移除幹部身分
await call("POST", "/api/admin/site-content/ai-settings",
  { provider: "openai", model: "gpt-4o-mini", apiKey: "openai-key-CCCC3333" }, H("off2"));
r = await call("POST", "/api/team/members/off2/role", { teamRole: "member" }, H("admin1"));
check("管理員移除幹部身分", r.status === 200);
check("降權後個人金鑰已刪除",
  !db.prepare("SELECT profile_id FROM officer_ai_settings WHERE profile_id='off2'").get());
globalThis.fetch = realFetch;

// ---- 倒數設定（2026-12-15）：幹部設定日期時間、AI 白名單、驗證 ----
{
  const cur = (await call("GET", "/api/public/site-content")).data.content;
  const withCd = JSON.parse(JSON.stringify(cur));
  withCd.countdown = { enabled: true, targetAt: "2027-01-09T09:00:00+08:00",
    title: { zh: "南科模擬賽倒數", en: "STSP Simulation Countdown" },
    desc: { zh: "說明", en: "Desc" },
    expiredTitle: { zh: "比賽開始！", en: "It begins!" },
    expiredDesc: { zh: "到期說明", en: "Expired desc" } };
  r = await call("POST", "/api/admin/site-content/draft", { content: withCd }, H("off1"));
  check("幹部可存倒數設定草稿", r.status === 200);
  r = await call("GET", "/api/public/site-content");
  check("倒數草稿不影響線上", !JSON.stringify(r.data).includes("南科模擬賽倒數"));
  r = await call("POST", "/api/admin/site-content/publish", {}, H("off1"));
  check("幹部可發布倒數設定", r.status === 200);
  r = await call("GET", "/api/public/site-content");
  check("發布後公開 API 帶倒數設定（Asia/Taipei 秒）",
    r.data.content.countdown.targetAt === "2027-01-09T09:00:00+08:00" &&
    r.data.content.countdown.expiredTitle.en === "It begins!");
  for (const [name, cd] of [
    ["擋倒數無時區日期", { enabled: true, targetAt: "2027-01-09T09:00:00" }],
    ["擋倒數壞日期", { enabled: true, targetAt: "not-a-date+08:00" }],
    ["擋倒數超範圍年份", { enabled: true, targetAt: "2200-01-09T09:00:00+08:00" }],
    ["擋倒數系統欄位", { enabled: true, targetAt: null, role: "admin" }],
    ["擋倒數開關非布林", { enabled: "yes", targetAt: null }],
  ]) {
    const bad = JSON.parse(JSON.stringify(withCd)); bad.countdown = cd;
    r = await call("POST", "/api/admin/site-content/draft", { content: bad }, H("off1"));
    check(name, r.status === 400);
  }
  // AI patch 白名單允許倒數（doc-apply 共用 applyAiPatch），只成草稿
  r = await call("POST", "/api/admin/site-content/doc-apply",
    { ops: [{ path: "countdown.targetAt", value: "2027-02-01T08:30:15+08:00", summary: "設定倒數日期" },
            { path: "countdown.enabled", value: false, summary: "關閉倒數顯示" }] }, H("off1"));
  check("AI patch 可改倒數設定成草稿", r.status === 200);
  r = await call("GET", "/api/public/site-content");
  check("AI 倒數草稿未發布不影響線上", r.data.content.countdown.targetAt === "2027-01-09T09:00:00+08:00");
  r = await call("POST", "/api/admin/site-content/doc-apply",
    { ops: [{ path: "countdown.targetAt", value: "2027-02-01", summary: "壞日期" }] }, H("off1"));
  check("AI patch 倒數壞日期被擋", r.status === 400);
}

// ---- 造型模板色票（2026-12-15）----
{
  const cur = (await call("GET", "/api/public/site-content")).data.content;
  for (const accent of ["violet-esports","orange-campus","mono","red-black","ocean","sakura"]) {
    const c = JSON.parse(JSON.stringify(cur));
    c.style = { ...c.style, accent }; c.theme = { accent };
    r = await call("POST", "/api/admin/site-content/draft", { content: c }, H("off1"));
    check(`模板色票 ${accent} 可存草稿`, r.status === 200);
  }
  const bad = JSON.parse(JSON.stringify(cur));
  bad.style = { ...bad.style, accent: "neon-unknown" };
  r = await call("POST", "/api/admin/site-content/draft", { content: bad }, H("off1"));
  check("擋未知色票", r.status === 400);
  r = await call("POST", "/api/admin/site-content/doc-apply",
    { ops: [{ path: "style.accent", value: "violet-esports", summary: "換成電競風" },
            { path: "style.cardStyle", value: "glow", summary: "發光卡片" },
            { path: "animation.effect", value: "glow", summary: "發光動畫" }] }, H("off1"));
  check("AI patch 可套用電競模板成草稿", r.status === 200);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
