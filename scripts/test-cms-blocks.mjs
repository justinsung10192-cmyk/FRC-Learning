// CMS 細區塊/刪除/可用資源區/取消稽核測試（2026-12-16）
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
const check = (name, ok) => { ok ? passed++ : failed++; console.log(`  ${ok ? "✓" : "✗"} ${name}`); };

// 原始碼層：目錄、標記、取消、資源區
const lib = readFileSync(join(root, "src/lib/site-content.ts"), "utf8");
const official = readFileSync(join(root, "src/pages/public/OfficialSite.tsx"), "utf8");
const admin = readFileSync(join(root, "src/pages/admin/SiteContentAdmin.tsx"), "utf8");
const courseAdmin = readFileSync(join(root, "src/pages/admin/CourseContentAdmin.tsx"), "utf8");
const catalogIds = [...lib.matchAll(/\{ id: "([a-z-]+\.[a-z-]+)", label:/g)].map((m) => m[1]);
check("細區塊目錄 >= 30 個", catalogIds.length >= 30);
check("每個細區塊在官網都有 data 標記",
  catalogIds.every((id) => official.includes(`data-cms-block="${id}"`) || official.includes(`block="${id}"`)));
check("刪除/加回純函式存在", ["deleteBlock", "deleteSection", "deleteCustomSection", "restoreResource"]
  .every((f) => lib.includes(`export function ${f}`)));
check("舊內容遷移補齊 blocks 且不復活資源區區塊",
  lib.includes("舊版內容沒有 blocks") && lib.includes("inBin"));
check("編輯器有取消編輯（確認後捨棄）",
  admin.includes("取消編輯（捨棄未儲存修改）") && admin.includes("cancelEdit"));
check("編輯器有可用資源區與加回原位置/最後",
  admin.includes("可用資源區（已刪除／未啟用）") && admin.includes("加回原位置") && admin.includes("加到最後"));
check("刪除需確認", admin.includes("內容會保留在「可用資源區」"));
check("課程編輯器有取消編輯", courseAdmin.includes("取消編輯（捨棄未儲存修改）"));

// Worker 層：blocks/resourceBin 可存草稿發布、editor-op 稽核、權限、驗證
const migration = ["0001_init.sql", "0002_team.sql", "0005_auth.sql", "0006_approval.sql",
  "0011_team_ops.sql", "0012_public_profiles.sql", "0013_site_content.sql",
  "0014_doc_uploads.sql", "0015_site_content_seed.sql", "0016_enrollment_year.sql",
  "0017_active_member.sql", "0018_officer_ai_settings.sql"]
  .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n");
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

const pub = (await call("GET", "/api/public/site-content")).data.content;
const draft = JSON.parse(JSON.stringify(pub));
// 模擬刪除 hero.stats 細區塊 + faq 大區塊，進資源區；內容欄位保留
draft.blocks = catalogIds.filter((id) => id !== "hero.stats").map((id) => ({ id, visible: true }));
draft.sections = draft.sections.filter((s) => s.id !== "faq");
draft.resourceBin = [
  { id: "r1", kind: "block", refId: "hero.stats", label: "Hero・統計數字", removedAt: now },
  { id: "r2", kind: "section", refId: "faq", label: "常見問題", removedAt: now },
];
let r = await call("POST", "/api/admin/site-content/draft", { content: draft }, H("off1"));
check("幹部可存含 blocks/resourceBin 的草稿", r.status === 200);
r = await call("POST", "/api/admin/site-content/publish", {}, H("off1"));
check("可發布刪除後內容", r.status === 200);
r = await call("GET", "/api/public/site-content");
check("已發布內容不含被刪細區塊/大區塊、資源區保留、原內容欄位不遺失",
  !r.data.content.blocks.some((b) => b.id === "hero.stats") &&
  !r.data.content.sections.some((s) => s.id === "faq") &&
  r.data.content.resourceBin.length === 2 &&
  r.data.content.stats.length === pub.stats.length &&
  r.data.content.faqs.length === pub.faqs.length);

// 加回：blocks/sections 恢復、資源區清空
const restored = JSON.parse(JSON.stringify(r.data.content));
restored.blocks.push({ id: "hero.stats", visible: true });
restored.sections.push({ id: "faq", visible: true });
restored.resourceBin = [];
r = await call("POST", "/api/admin/site-content/publish", { content: restored }, H("off1"));
check("加回後可發布", r.status === 200);
r = await call("GET", "/api/public/site-content");
check("加回後區塊恢復、資源區清空",
  r.data.content.blocks.some((b) => b.id === "hero.stats") &&
  r.data.content.sections.some((s) => s.id === "faq") &&
  r.data.content.resourceBin.length === 0);

// editor-op 稽核 + 權限
for (const op of ["cancel", "block_delete", "block_restore", "section_delete", "custom_restore"]) {
  r = await call("POST", "/api/admin/site-content/editor-op", { op, refId: "hero.stats" }, H("off1"));
  check(`editor-op ${op} 幹部可記錄`, r.status === 200);
}
r = await call("POST", "/api/admin/site-content/editor-op", { op: "cancel" }, H("stu1"));
check("一般隊員不能記錄 editor-op", r.status === 403);
r = await call("POST", "/api/admin/site-content/editor-op", { op: "hack" }, H("off1"));
check("不允許的操作類型被擋", r.status === 400);
const audits = db.prepare(
  "SELECT action FROM audit_logs WHERE action LIKE 'site_content.%'").all().map((x) => x.action);
check("稽核紀錄含取消/刪除/加回",
  ["site_content.cancel", "site_content.block_delete", "site_content.block_restore"]
    .every((a) => audits.includes(a)));

// 驗證擋壞資料
const bad = JSON.parse(JSON.stringify(pub));
bad.blocks = [{ id: "BAD ID!", visible: true }];
r = await call("POST", "/api/admin/site-content/draft", { content: bad }, H("off1"));
check("壞細區塊 id 被擋", r.status === 400);
bad.blocks = []; bad.resourceBin = [{ id: "x", kind: "evil", refId: "y" }];
r = await call("POST", "/api/admin/site-content/draft", { content: bad }, H("off1"));
check("壞資源區 kind 被擋", r.status === 400);

console.log(`\ntest-cms-blocks: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
