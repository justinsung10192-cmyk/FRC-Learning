// 個人檔案區後端測試（2026-12-23，migration 0031）：
// 私人檔僅本人/admin 可下載/刪除/改名（幹部 404 不洩漏）、不可被
// 課程/繳交/簽核引用、上傳 scope/folder/副檔名/1GB 驗證、配額
// （預設 2GB、app_settings 覆寫、個別覆寫、超限 507、pending 占額）、
// 清單/改名/管理員總覽/配額端點、0031 未套用時私人上傳 fail-closed
// 503 且不降級成隊伍檔（隊伍上傳照常）。
// node:sqlite 模擬 D1（全部 migrations），mock fetch 攔截 tunnel 刪除，
// 不連正式環境。用法：node scripts/test-personal-files.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

const GB = 1024 * 1024 * 1024;
const now = new Date().toISOString();

// 建一個模擬環境：套用 migrations（可排除 0031 模擬未套用）、種帳號與
// 在線的校內伺服器。回傳 { db, env, call, H }。
function makeEnv({ excludePersonalMigration = false } = {}) {
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    if (excludePersonalMigration && f === "0031_personal_files.sql") continue;
    db.exec(readFileSync(join(root, "migrations", f), "utf8"));
  }
  const env = {
    SCHOOL_SERVER_SECRET: "test-school-secret-at-least-32-characters!",
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql);
        const bound = (...params) => ({
          async run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
          async all() { return { results: stmt.all(...params) }; },
          async first() { const row = stmt.get(...params); return row === undefined ? null : row; },
        });
        return { bind: (...p) => bound(...p), run: () => bound().run(), all: () => bound().all(), first: () => bound().first() };
      },
    },
  };
  async function call(method, path, body, headers = {}) {
    const init = { method, headers: { "Content-Type": "application/json", ...headers } };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await worker.fetch(new Request("https://test.local" + path, init), env);
    let data = null;
    try { data = await res.json(); } catch { /* ignore */ }
    return { status: res.status, data };
  }
  function seed(id, name, role, officer = false) {
    db.prepare("INSERT INTO profiles (id,name,email,role,created_at,approval_status) VALUES (?,?,?,?,?,'approved')")
      .run(id, name, `${id}@test.local`, role, now);
    seedSession(db, id);
    if (officer) {
      db.prepare("INSERT INTO team_members (profile_id,student_id,team_role,updated_at) VALUES (?,?,?,?)")
        .run(id, `S-${id}`, "officer", now);
    }
  }
  seed("admin1", "管理員甲", "admin");
  seed("officer1", "幹部甲", "student", true);
  seed("stu1", "學員甲", "student");
  seed("stu2", "學員乙", "student");
  db.prepare("INSERT INTO team_assignments (id,title,description,created_by,created_at) VALUES ('ta1','隊伍作業','','officer1',?)").run(now);
  db.prepare(`INSERT INTO server_state (id,tunnel_url,capabilities_json,storage_json,version,last_seen_at,updated_at)
    VALUES (1,'https://tunnel.test','{"files":true}','{"usedBytes":0,"quotaBytes":100000000000}','test',?,?)`).run(now, now);
  const H = {
    admin: authHeaders("admin1"), officer: authHeaders("officer1"),
    stu1: authHeaders("stu1"), stu2: authHeaders("stu2"),
  };
  return { db, env, call, H };
}

// mock tunnel：記錄 DELETE，其餘外部請求一律回 ok。
const tunnelDeletes = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith("https://tunnel.test/files/") && init.method === "DELETE") {
    tunnelDeletes.push(u);
  }
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
};

const { db, call, H } = makeEnv();
const fileRow = (id) => db.prepare("SELECT * FROM server_files WHERE id = ?").get(id);

async function uploadAndFinalize(headers, body) {
  const s = await call("POST", "/api/files/upload-session", body, headers);
  if (s.status !== 200) return { session: s, fileId: null, fin: null };
  const fin = await call("POST", "/api/files/finalize", { fileId: s.data.fileId }, headers);
  return { session: s, fileId: s.data.fileId, fin };
}

console.log("\n== migration 0031 ==");
{
  const cols = db.prepare("PRAGMA table_info(server_files)").all().map((c) => c.name);
  check("scope/folder/updated_at 欄位存在",
    ["scope", "folder", "updated_at"].every((c) => cols.includes(c)), cols.join(","));
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='personal_file_quotas'").all();
  check("personal_file_quotas 表存在", tables.length === 1);
  const idx = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_server_files_owner_scope_status'").all();
  check("(owner_id,scope,status) 索引存在", idx.length === 1);
  db.prepare("INSERT INTO server_files (id,name,type,size,owner_id,created_at) VALUES (?,?,?,?,?,?)")
    .run("a".repeat(32), "legacy.png", "image/png", 10, "stu1", now);
  check("舊插入預設 scope=team、folder/updated_at=NULL",
    fileRow("a".repeat(32)).scope === "team" && fileRow("a".repeat(32)).folder === null
    && fileRow("a".repeat(32)).updated_at === null);
  db.prepare("DELETE FROM server_files WHERE id = ?").run("a".repeat(32));
}

console.log("\n== 私人上傳 + 清單 ==");
let personalId;
{
  const { session, fileId, fin } = await uploadAndFinalize(H.stu1, {
    fileName: "我的筆記.pdf", fileType: "application/pdf", fileSize: 1000,
    scope: "personal", folder: "作業",
  });
  check("私人 upload-session 回 200 且回 scope/folder",
    session.status === 200 && session.data.scope === "personal" && session.data.folder === "作業",
    JSON.stringify(session.data));
  personalId = fileId;
  check("預留列 scope=personal、folder 寫入", (() => {
    const r = fileRow(personalId);
    return r.scope === "personal" && r.folder === "作業" && r.owner_id === "stu1" && r.status === "ready";
  })());
  check("finalize 回 scope/folder", fin.status === 200 && fin.data.scope === "personal" && fin.data.folder === "作業");

  const list = await call("GET", "/api/personal-files", undefined, H.stu1);
  check("本人清單含私人檔與完整形狀", list.status === 200 && list.data.files.length === 1
    && list.data.files[0].id === personalId && list.data.files[0].name === "我的筆記.pdf"
    && list.data.files[0].type === "application/pdf" && list.data.files[0].size === 1000
    && list.data.files[0].folder === "作業" && !!list.data.files[0].createdAt && !!list.data.files[0].updatedAt,
    JSON.stringify(list.data));
  check("清單 folders/usage/quota/serverOnline/maxFileBytes",
    JSON.stringify(list.data.folders) === JSON.stringify(["作業"])
    && list.data.usageBytes === 1000 && list.data.quotaBytes === 2 * GB
    && list.data.defaultQuotaBytes === 2 * GB && list.data.serverOnline === true
    && list.data.maxFileBytes === GB);
  check("未登入清單回 401", (await call("GET", "/api/personal-files")).status === 401);

  const officerList = await call("GET", "/api/personal-files", undefined, H.officer);
  check("幹部清單看不到他人私人檔", officerList.status === 200 && officerList.data.files.length === 0);
  check("幹部帶 ownerId 看他人回 404",
    (await call("GET", "/api/personal-files?ownerId=stu1", undefined, H.officer)).status === 404);
  check("學員帶 ownerId 看他人回 404",
    (await call("GET", "/api/personal-files?ownerId=stu1", undefined, H.stu2)).status === 404);
  const adminView = await call("GET", "/api/personal-files?ownerId=stu1", undefined, H.admin);
  check("管理者帶 ownerId 可看他人且回 owner",
    adminView.status === 200 && adminView.data.files.length === 1
    && adminView.data.owner.id === "stu1" && adminView.data.owner.name === "學員甲");
  check("管理者看不存在 ownerId 回 404",
    (await call("GET", "/api/personal-files?ownerId=nobody", undefined, H.admin)).status === 404);
  const adminOwn = await call("GET", "/api/personal-files", undefined, H.admin);
  check("管理者自己清單不含他人檔", adminOwn.status === 200 && adminOwn.data.files.length === 0);
}

console.log("\n== 私人檔下載/刪除權限隔離（幹部不可）==");
{
  const officerSign = await call("POST", "/api/files/sign", { fileRef: `srv:${personalId}` }, H.officer);
  const ghostSign = await call("POST", "/api/files/sign", { fileRef: `srv:${"f".repeat(32)}` }, H.officer);
  check("幹部 sign 他人私人檔回 404 且與不存在同訊息",
    officerSign.status === 404 && ghostSign.status === 404 && officerSign.data.error === ghostSign.data.error);
  check("學員 sign 他人私人檔回 404",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${personalId}` }, H.stu2)).status === 404);
  check("本人 sign 私人檔回 200",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${personalId}` }, H.stu1)).status === 200);
  check("管理者 sign 他人私人檔回 200",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${personalId}` }, H.admin)).status === 200);

  const deletesBefore = tunnelDeletes.length;
  check("幹部 delete 他人私人檔回 404",
    (await call("DELETE", `/api/files/${personalId}`, undefined, H.officer)).status === 404);
  check("學員 delete 他人私人檔回 404",
    (await call("DELETE", `/api/files/${personalId}`, undefined, H.stu2)).status === 404);
  check("未授權刪除未打 tunnel 且列保留",
    tunnelDeletes.length === deletesBefore && !!fileRow(personalId));
}

console.log("\n== 私人檔不可引用（canAttach 一律 false）==");
{
  const ownSub = await call("POST", "/api/team/submissions",
    { assignmentId: "ta1", profileId: "stu1", driveImages: { a: `srv:${personalId}` } }, H.stu1);
  check("本人隊伍繳交引用自己私人檔回 404", ownSub.status === 404, JSON.stringify(ownSub.data));
  const ownSignoff = await call("POST", "/api/tracks/signoff",
    { track: "electrical", lessonId: "electrical-3", content: "x", fileUrl: `srv:${personalId}` }, H.stu1);
  check("本人簽核引用自己私人檔回 404", ownSignoff.status === 404);
  const officerCourse = await call("POST", "/api/courses",
    { title: "偷掛私人檔", driveFileId: `srv:${personalId}` }, H.officer);
  check("幹部課程引用他人私人檔回 404", officerCourse.status === 404);
  const adminCourse = await call("POST", "/api/courses",
    { title: "管理者掛私人檔", driveFileId: `srv:${personalId}` }, H.admin);
  check("管理者課程引用私人檔亦回 404", adminCourse.status === 404);
}

console.log("\n== 隊伍檔行為不變 ==");
let teamId;
{
  const { session, fileId, fin } = await uploadAndFinalize(H.stu1, {
    fileName: "team-photo.png", fileType: "image/png", fileSize: 2000,
  });
  teamId = fileId;
  check("隊伍上傳（省略 scope）回 200、scope=team",
    session.status === 200 && session.data.scope === "team" && fin.status === 200
    && fileRow(teamId).scope === "team");
  check("幹部 sign 隊伍檔回 200",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${teamId}` }, H.officer)).status === 200);
  const sub = await call("POST", "/api/team/submissions",
    { assignmentId: "ta1", profileId: "stu1", driveImages: { a: `srv:${teamId}` } }, H.stu1);
  check("本人繳交引用自己隊伍檔成功", [200, 201].includes(sub.status), JSON.stringify(sub.data));
  const exeTeam = await call("POST", "/api/files/upload-session",
    { fileName: "tool.exe", fileType: "application/octet-stream", fileSize: 10 }, H.stu2);
  check("隊伍檔 .exe 維持既有規則（可上傳）", exeTeam.status === 200);
  if (exeTeam.status === 200) {
    check("本人可刪 pending 隊伍預留",
      (await call("DELETE", `/api/files/${exeTeam.data.fileId}`, undefined, H.stu2)).status === 200);
  }
  const list = await call("GET", "/api/personal-files", undefined, H.stu1);
  check("隊伍檔不進私人清單、用量不計隊伍檔",
    list.data.files.length === 1 && list.data.usageBytes === 1000);
}

console.log("\n== 私人上傳驗證 ==");
{
  const base = { fileName: "a.pdf", fileType: "application/pdf", fileSize: 10, scope: "personal" };
  check("scope 非法值回 400",
    (await call("POST", "/api/files/upload-session", { ...base, scope: "private" }, H.stu1)).status === 400);
  check("scope 非字串回 400",
    (await call("POST", "/api/files/upload-session", { ...base, scope: 123 }, H.stu1)).status === 400);
  check("folder 含 / 回 400",
    (await call("POST", "/api/files/upload-session", { ...base, folder: "a/b" }, H.stu1)).status === 400);
  check("folder 含 \\ 回 400",
    (await call("POST", "/api/files/upload-session", { ...base, folder: "a\\b" }, H.stu1)).status === 400);
  check("folder 含控制字元回 400",
    (await call("POST", "/api/files/upload-session", { ...base, folder: "a\u0001b" }, H.stu1)).status === 400);
  check("folder 61 字回 400",
    (await call("POST", "/api/files/upload-session", { ...base, folder: "x".repeat(61) }, H.stu1)).status === 400);
  for (const ext of [".exe", ".bat", ".cmd", ".ps1", ".sh", ".msi", ".com", ".scr", ".vbs", ".EXE"]) {
    const r = await call("POST", "/api/files/upload-session",
      { ...base, fileName: `evil${ext}` }, H.stu1);
    check(`私人檔 ${ext} 回 400`, r.status === 400);
  }
  check("私人檔危險副檔名 .html 回 400",
    (await call("POST", "/api/files/upload-session", { ...base, fileName: "evil.html" }, H.stu1)).status === 400);
  check("私人單檔超過 1GB 回 400",
    (await call("POST", "/api/files/upload-session", { ...base, fileSize: GB + 1 }, H.stu1)).status === 400);
}

console.log("\n== pending 私人檔隔離與清理 ==");
{
  const s = await call("POST", "/api/files/upload-session",
    { fileName: "pending.pdf", fileType: "application/pdf", fileSize: 300, scope: "personal" }, H.stu1);
  check("pending 私人預留建立", s.status === 200 && fileRow(s.data.fileId).status === "pending");
  check("幹部 sign pending 私人檔回 404",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${s.data.fileId}` }, H.officer)).status === 404);
  check("幹部 delete pending 私人檔回 404",
    (await call("DELETE", `/api/files/${s.data.fileId}`, undefined, H.officer)).status === 404);
  const list = await call("GET", "/api/personal-files", undefined, H.stu1);
  check("pending 不進清單但占用量", list.data.files.length === 1 && list.data.usageBytes === 1300);
  check("本人 delete pending 私人檔回 200",
    (await call("DELETE", `/api/files/${s.data.fileId}`, undefined, H.stu1)).status === 200);
}

console.log("\n== 改名/改分類 ==");
{
  db.prepare("UPDATE server_files SET updated_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(personalId);
  check("幹部 PATCH 他人私人檔回 404",
    (await call("PATCH", `/api/personal-files/${personalId}`, { name: "hacked.pdf" }, H.officer)).status === 404);
  check("學員 PATCH 他人私人檔回 404",
    (await call("PATCH", `/api/personal-files/${personalId}`, { name: "hacked.pdf" }, H.stu2)).status === 404);
  check("PATCH 隊伍檔回 404（本人亦然）",
    (await call("PATCH", `/api/personal-files/${teamId}`, { name: "x.png" }, H.stu1)).status === 404);
  check("PATCH 不存在回 404",
    (await call("PATCH", `/api/personal-files/${"f".repeat(32)}`, { name: "x.pdf" }, H.stu1)).status === 404);
  check("改名為 .exe 回 400",
    (await call("PATCH", `/api/personal-files/${personalId}`, { name: "evil.exe" }, H.stu1)).status === 400);
  check("改名為 .html 回 400",
    (await call("PATCH", `/api/personal-files/${personalId}`, { name: "evil.html" }, H.stu1)).status === 400);
  check("改名空白回 400",
    (await call("PATCH", `/api/personal-files/${personalId}`, { name: "   " }, H.stu1)).status === 400);
  check("改名含 / 回 400",
    (await call("PATCH", `/api/personal-files/${personalId}`, { name: "a/b.pdf" }, H.stu1)).status === 400);
  check("改名 501 字回 400",
    (await call("PATCH", `/api/personal-files/${personalId}`, { name: "x".repeat(501) }, H.stu1)).status === 400);
  check("folder 含 / 回 400",
    (await call("PATCH", `/api/personal-files/${personalId}`, { folder: "a/b" }, H.stu1)).status === 400);
  check("folder 61 字回 400",
    (await call("PATCH", `/api/personal-files/${personalId}`, { folder: "x".repeat(61) }, H.stu1)).status === 400);
  check("空 body 回 400",
    (await call("PATCH", `/api/personal-files/${personalId}`, {}, H.stu1)).status === 400);
  check("驗證失敗未改名", fileRow(personalId).name === "我的筆記.pdf");

  const renamed = await call("PATCH", `/api/personal-files/${personalId}`,
    { name: "新筆記.pdf", folder: "期末" }, H.stu1);
  check("本人改名+改分類回 200 且回更新後 file",
    renamed.status === 200 && renamed.data.file.name === "新筆記.pdf"
    && renamed.data.file.folder === "期末", JSON.stringify(renamed.data));
  check("updated_at 已更新", fileRow(personalId).updated_at > "2020-01-01T00:00:00.000Z");
  const audit = db.prepare(
    "SELECT * FROM audit_logs WHERE action = 'personal_file.update' AND target_id = ? ORDER BY created_at DESC"
  ).get(personalId);
  check("改名留審計", !!audit && audit.actor_id === "stu1"
    && JSON.parse(audit.detail).name === "新筆記.pdf" && JSON.parse(audit.detail).folder === "期末");

  const adminPatch = await call("PATCH", `/api/personal-files/${personalId}`, { folder: "" }, H.admin);
  check("管理者 PATCH 他人私人檔回 200、空 folder=未分類",
    adminPatch.status === 200 && adminPatch.data.file.folder === null
    && fileRow(personalId).folder === null);
  const list = await call("GET", "/api/personal-files", undefined, H.stu1);
  check("清單反映新名稱、folders 空", list.data.files[0].name === "新筆記.pdf"
    && list.data.folders.length === 0);
}

console.log("\n== 配額（個別覆寫/超限/pending 占額）==");
{
  check("幹部改配額回 403",
    (await call("PATCH", "/api/admin/personal-files/quota", { profileId: "stu2", quotaBytes: 1500 }, H.officer)).status === 403);
  check("學員改配額回 403",
    (await call("PATCH", "/api/admin/personal-files/quota", { profileId: "stu2", quotaBytes: 1500 }, H.stu2)).status === 403);
  check("配額負數回 400",
    (await call("PATCH", "/api/admin/personal-files/quota", { profileId: "stu2", quotaBytes: -1 }, H.admin)).status === 400);
  check("配額超過 100GB 回 400",
    (await call("PATCH", "/api/admin/personal-files/quota", { profileId: "stu2", quotaBytes: 100 * GB + 1 }, H.admin)).status === 400);
  check("配額非整數回 400",
    (await call("PATCH", "/api/admin/personal-files/quota", { profileId: "stu2", quotaBytes: 1.5 }, H.admin)).status === 400);
  check("缺 profileId 回 400",
    (await call("PATCH", "/api/admin/personal-files/quota", { quotaBytes: 1500 }, H.admin)).status === 400);
  check("改不存在成員配額回 404",
    (await call("PATCH", "/api/admin/personal-files/quota", { profileId: "nobody", quotaBytes: 1500 }, H.admin)).status === 404);

  const set = await call("PATCH", "/api/admin/personal-files/quota",
    { profileId: "stu2", quotaBytes: 1500 }, H.admin);
  check("管理者設個別配額回 200", set.status === 200 && set.data.quotaBytes === 1500
    && set.data.hasCustomQuota === true, JSON.stringify(set.data));
  const quotaAudit = db.prepare(
    "SELECT * FROM audit_logs WHERE action = 'personal_file.quota_update' AND target_id = 'stu2'"
  ).get();
  check("配額變更留審計", !!quotaAudit && quotaAudit.actor_id === "admin1"
    && JSON.parse(quotaAudit.detail).quotaBytes === 1500);

  const first = await uploadAndFinalize(H.stu2, {
    fileName: "b.pdf", fileType: "application/pdf", fileSize: 1000, scope: "personal",
  });
  check("配額內私人上傳成功", first.session.status === 200 && first.fin.status === 200);
  const over = await call("POST", "/api/files/upload-session",
    { fileName: "c.pdf", fileType: "application/pdf", fileSize: 600, scope: "personal" }, H.stu2);
  check("超配額回 507 中文訊息", over.status === 507 && /空間不足/.test(over.data.error || ""),
    JSON.stringify(over.data));
  const exact = await call("POST", "/api/files/upload-session",
    { fileName: "c.pdf", fileType: "application/pdf", fileSize: 500, scope: "personal" }, H.stu2);
  check("剛好用滿配額可預留（pending）", exact.status === 200);
  const overByPending = await call("POST", "/api/files/upload-session",
    { fileName: "d.pdf", fileType: "application/pdf", fileSize: 1, scope: "personal" }, H.stu2);
  check("pending 占額後再上傳回 507", overByPending.status === 507);
  const stu2List = await call("GET", "/api/personal-files", undefined, H.stu2);
  check("清單 quota 為個別覆寫、usage 含 pending",
    stu2List.data.quotaBytes === 1500 && stu2List.data.defaultQuotaBytes === 2 * GB
    && stu2List.data.usageBytes === 1500 && stu2List.data.files.length === 1);
  // 清掉 pending，後續總覽數字穩定。
  await call("DELETE", `/api/files/${exact.data.fileId}`, undefined, H.stu2);
}

console.log("\n== 管理員總覽與預設配額 ==");
{
  check("幹部看總覽回 403", (await call("GET", "/api/admin/personal-files", undefined, H.officer)).status === 403);
  check("學員看總覽回 403", (await call("GET", "/api/admin/personal-files", undefined, H.stu1)).status === 403);
  const overview = await call("GET", "/api/admin/personal-files", undefined, H.admin);
  check("管理者總覽回 200 與預設配額",
    overview.status === 200 && overview.data.defaultQuotaBytes === 2 * GB, JSON.stringify(overview.data));
  const byId = Object.fromEntries(overview.data.users.map((u) => [u.id, u]));
  check("總覽 stu2 用量/檔數/個別配額",
    byId.stu2.usageBytes === 1000 && byId.stu2.fileCount === 1
    && byId.stu2.quotaBytes === 1500 && byId.stu2.hasCustomQuota === true && byId.stu2.role === "student");
  check("總覽 stu1 用預設配額（隊伍檔不計）",
    byId.stu1.usageBytes === 1000 && byId.stu1.fileCount === 1
    && byId.stu1.quotaBytes === 2 * GB && byId.stu1.hasCustomQuota === false);
  check("總覽 role 合併幹部身分", byId.officer1.role === "officer" && byId.admin1.role === "admin");

  const setDefault = await call("PATCH", "/api/admin/personal-files/quota",
    { profileId: null, quotaBytes: 12345 }, H.admin);
  check("改預設配額回 200", setDefault.status === 200 && setDefault.data.defaultQuotaBytes === 12345);
  const stu1List = await call("GET", "/api/personal-files", undefined, H.stu1);
  check("無個別配額者跟隨新預設", stu1List.data.quotaBytes === 12345
    && stu1List.data.defaultQuotaBytes === 12345);
  const stu2List = await call("GET", "/api/personal-files", undefined, H.stu2);
  check("個別配額不受預設變更影響", stu2List.data.quotaBytes === 1500
    && stu2List.data.defaultQuotaBytes === 12345);
  const restore = await call("PATCH", "/api/admin/personal-files/quota",
    { profileId: null, quotaBytes: 2 * GB }, H.admin);
  check("還原預設配額", restore.status === 200);
}

console.log("\n== 私人檔刪除（本人/admin）==");
{
  const extra = await uploadAndFinalize(H.stu1, {
    fileName: "extra.pdf", fileType: "application/pdf", fileSize: 10, scope: "personal",
  });
  const adminDel = await call("DELETE", `/api/files/${extra.fileId}`, undefined, H.admin);
  check("管理者刪他人私人檔回 200 且列消失", adminDel.status === 200 && !fileRow(extra.fileId));
  const audit = db.prepare(
    "SELECT * FROM audit_logs WHERE action = 'file.delete' AND target_id = ?"
  ).get(extra.fileId);
  check("管理者刪私人檔審計 via=admin", !!audit && audit.actor_id === "admin1"
    && JSON.parse(audit.detail).via === "admin" && JSON.parse(audit.detail).ownerId === "stu1");
  const ownDel = await call("DELETE", `/api/files/${personalId}`, undefined, H.stu1);
  check("本人刪自己私人檔回 200 且列消失", ownDel.status === 200 && !fileRow(personalId));
}

console.log("\n== 0031 未套用：私人 fail-closed、隊伍照常 ==");
{
  const legacy = makeEnv({ excludePersonalMigration: true });
  const personal = await legacy.call("POST", "/api/files/upload-session",
    { fileName: "a.pdf", fileType: "application/pdf", fileSize: 10, scope: "personal" }, legacy.H.stu1);
  check("未套用時私人上傳回 503", personal.status === 503
    && personal.data.error === "personal_files_unavailable", JSON.stringify(personal.data));
  const rows = legacy.db.prepare("SELECT COUNT(*) AS n FROM server_files").get();
  check("未套用時私人上傳未寫入任何預留列（不降級隊伍檔）", rows.n === 0);
  check("未套用時私人清單回 503",
    (await legacy.call("GET", "/api/personal-files", undefined, legacy.H.stu1)).status === 503);
  check("未套用時管理員總覽回 503",
    (await legacy.call("GET", "/api/admin/personal-files", undefined, legacy.H.admin)).status === 503);
  check("未套用時設個別配額回 503",
    (await legacy.call("PATCH", "/api/admin/personal-files/quota",
      { profileId: "stu1", quotaBytes: 100 }, legacy.H.admin)).status === 503);
  const team = await legacy.call("POST", "/api/files/upload-session",
    { fileName: "team.png", fileType: "image/png", fileSize: 10 }, legacy.H.stu1);
  check("未套用時隊伍上傳照常回 200", team.status === 200, JSON.stringify(team.data));
  const teamRow = legacy.db.prepare("SELECT * FROM server_files WHERE id = ?").get(team.data.fileId);
  check("未套用時隊伍預留列正常寫入", !!teamRow && teamRow.owner_id === "stu1" && teamRow.status === "pending");
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed) { console.log("失敗項目：" + failures.join("、")); process.exit(1); }
console.log("ALL PERSONAL FILES TESTS PASSED");
