// 隊伍共用檔案區後端測試（2026-12-23 改版，migration 0032）：
// 共用檔全體登入隊員可瀏覽/下載/上傳，刪除/改名限上傳者本人或
// 幹部/admin；不可被課程/繳交/簽核引用；上傳 scope/folder/副檔名/
// 1GB 驗證；配額為隊伍總量（預設 50GB、超限 507、pending 占額）；
// 舊 personal 列轉 shared、舊 scope=personal 上傳視為共用；
// migration 未套用時共用上傳 fail-closed 503（附件上傳照常）。
// node:sqlite 模擬 D1（全部 migrations），mock fetch 攔截 tunnel 刪除，
// 不連正式環境。用法：node scripts/test-team-files.mjs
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
function makeEnv({ excludeSharedMigrations = false } = {}) {
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    if (excludeSharedMigrations && (f === "0031_personal_files.sql" || f === "0032_team_shared_files.sql")) continue;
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

console.log("\n== migration 0031+0032 ==");
{
  const cols = db.prepare("PRAGMA table_info(server_files)").all().map((c) => c.name);
  check("scope/folder/updated_at 欄位存在",
    ["scope", "folder", "updated_at"].every((c) => cols.includes(c)), cols.join(","));
  const idx = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_server_files_scope_status_created'").all();
  check("(scope,status,created_at) 索引存在", idx.length === 1);
  db.prepare("INSERT INTO server_files (id,name,type,size,owner_id,created_at) VALUES (?,?,?,?,?,?)")
    .run("a".repeat(32), "legacy.png", "image/png", 10, "stu1", now);
  check("舊插入預設 scope=team、folder/updated_at=NULL",
    fileRow("a".repeat(32)).scope === "team" && fileRow("a".repeat(32)).folder === null
    && fileRow("a".repeat(32)).updated_at === null);
  db.prepare("DELETE FROM server_files WHERE id = ?").run("a".repeat(32));
  // 舊 personal 列（0032 轉換前遺留）視為共用：清單看得到、全隊可下載。
  db.prepare("INSERT INTO server_files (id,name,type,size,owner_id,created_at,status,scope,folder) VALUES (?,?,?,?,?,?,'ready','personal','舊分類')")
    .run("b".repeat(32), "舊私人檔.pdf", "application/pdf", 50, "stu1", now);
}

console.log("\n== 共用上傳 + 清單（全隊可見）==");
let sharedId;
{
  const { session, fileId, fin } = await uploadAndFinalize(H.stu1, {
    fileName: "比賽照片.zip", fileType: "application/zip", fileSize: 1000,
    scope: "shared", folder: "比賽",
  });
  check("共用 upload-session 回 200 且回 scope/folder",
    session.status === 200 && session.data.scope === "shared" && session.data.folder === "比賽",
    JSON.stringify(session.data));
  sharedId = fileId;
  check("預留列 scope=shared、folder 寫入", (() => {
    const r = fileRow(sharedId);
    return r.scope === "shared" && r.folder === "比賽" && r.owner_id === "stu1" && r.status === "ready";
  })());
  check("finalize 回 scope/folder", fin.status === 200 && fin.data.scope === "shared" && fin.data.folder === "比賽");

  const list = await call("GET", "/api/team-files", undefined, H.stu2);
  const mine = list.data.files.find((f) => f.id === sharedId);
  check("其他學員清單看得到共用檔＋上傳者＋canManage=false",
    list.status === 200 && !!mine && mine.ownerName === "學員甲" && mine.canManage === false
    && mine.folder === "比賽" && !!mine.createdAt, JSON.stringify(list.data));
  check("舊 personal 列也進共用清單", list.data.files.some((f) => f.id === "b".repeat(32)));
  check("清單 folders/usage/quota(50GB)/serverOnline/maxFileBytes",
    list.data.folders.includes("比賽") && list.data.folders.includes("舊分類")
    && list.data.usageBytes === 1050 && list.data.quotaBytes === 50 * GB
    && list.data.serverOnline === true && list.data.maxFileBytes === GB);
  check("上傳者本人 canManage=true",
    (await call("GET", "/api/team-files", undefined, H.stu1)).data.files
      .find((f) => f.id === sharedId).canManage === true);
  check("幹部 canManage=true",
    (await call("GET", "/api/team-files", undefined, H.officer)).data.files
      .find((f) => f.id === sharedId).canManage === true);
  check("未登入清單回 401", (await call("GET", "/api/team-files")).status === 401);
  check("舊 /api/personal-files 別名同清單",
    (await call("GET", "/api/personal-files", undefined, H.stu2)).data.files.length === list.data.files.length);
}

console.log("\n== 共用檔下載全隊可、刪除限本人/幹部 ==");
{
  check("其他學員 sign 共用檔回 200",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${sharedId}` }, H.stu2)).status === 200);
  check("幹部 sign 共用檔回 200",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${sharedId}` }, H.officer)).status === 200);
  const deletesBefore = tunnelDeletes.length;
  check("其他學員 delete 共用檔回 404",
    (await call("DELETE", `/api/files/${sharedId}`, undefined, H.stu2)).status === 404);
  check("未授權刪除未打 tunnel 且列保留",
    tunnelDeletes.length === deletesBefore && !!fileRow(sharedId));
}

console.log("\n== 共用檔不可引用（canAttach 一律 false）==");
{
  check("本人繳交引用共用檔回 404",
    (await call("POST", "/api/team/submissions",
      { assignmentId: "ta1", profileId: "stu1", driveImages: { a: `srv:${sharedId}` } }, H.stu1)).status === 404);
  check("幹部課程引用共用檔回 404",
    (await call("POST", "/api/courses",
      { title: "掛共用檔", driveFileId: `srv:${sharedId}` }, H.officer)).status === 404);
}

console.log("\n== 附件檔（scope=team）行為不變、不進共用清單 ==");
let teamId;
{
  const { session, fileId, fin } = await uploadAndFinalize(H.stu1, {
    fileName: "team-photo.png", fileType: "image/png", fileSize: 2000,
  });
  teamId = fileId;
  check("附件上傳（省略 scope）scope=team",
    session.status === 200 && session.data.scope === "team" && fin.status === 200
    && fileRow(teamId).scope === "team");
  check("其他學員 sign 附件檔回 404",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${teamId}` }, H.stu2)).status === 404);
  const list = await call("GET", "/api/team-files", undefined, H.stu1);
  check("附件檔不進共用清單、用量不計",
    !list.data.files.some((f) => f.id === teamId) && list.data.usageBytes === 1050);
}

console.log("\n== 共用上傳驗證 ==");
{
  const base = { fileName: "a.pdf", fileType: "application/pdf", fileSize: 10, scope: "shared" };
  check("scope 非法值回 400",
    (await call("POST", "/api/files/upload-session", { ...base, scope: "private" }, H.stu1)).status === 400);
  check("folder 含 / 回 400",
    (await call("POST", "/api/files/upload-session", { ...base, folder: "a/b" }, H.stu1)).status === 400);
  check("folder 61 字回 400",
    (await call("POST", "/api/files/upload-session", { ...base, folder: "x".repeat(61) }, H.stu1)).status === 400);
  for (const ext of [".exe", ".bat", ".ps1", ".sh", ".EXE"]) {
    const r = await call("POST", "/api/files/upload-session", { ...base, fileName: `evil${ext}` }, H.stu1);
    check(`共用檔 ${ext} 回 400`, r.status === 400);
  }
  check("共用檔 .html 回 400",
    (await call("POST", "/api/files/upload-session", { ...base, fileName: "evil.html" }, H.stu1)).status === 400);
  check("共用單檔超過 1GB 回 400",
    (await call("POST", "/api/files/upload-session", { ...base, fileSize: GB + 1 }, H.stu1)).status === 400);
  const legacyScope = await call("POST", "/api/files/upload-session",
    { ...base, fileName: "舊前端.pdf", scope: "personal" }, H.stu2);
  check("舊 scope=personal 上傳視為共用", legacyScope.status === 200
    && legacyScope.data.scope === "shared" && fileRow(legacyScope.data.fileId).scope === "shared");
  await call("DELETE", `/api/files/${legacyScope.data.fileId}`, undefined, H.stu2);
}

console.log("\n== pending 共用檔 ==");
{
  const s = await call("POST", "/api/files/upload-session",
    { fileName: "pending.pdf", fileType: "application/pdf", fileSize: 300, scope: "shared" }, H.stu1);
  check("pending 共用預留建立", s.status === 200 && fileRow(s.data.fileId).status === "pending");
  check("他人 sign pending 回 404",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${s.data.fileId}` }, H.stu2)).status === 404);
  const list = await call("GET", "/api/team-files", undefined, H.stu1);
  check("pending 不進清單但占總用量", !list.data.files.some((f) => f.id === s.data.fileId)
    && list.data.usageBytes === 1350);
  check("本人 delete pending 回 200",
    (await call("DELETE", `/api/files/${s.data.fileId}`, undefined, H.stu1)).status === 200);
}

console.log("\n== 改名/改分類（本人或幹部）==");
{
  check("其他學員 PATCH 共用檔回 404",
    (await call("PATCH", `/api/team-files/${sharedId}`, { name: "hacked.zip" }, H.stu2)).status === 404);
  check("PATCH 附件檔回 404",
    (await call("PATCH", `/api/team-files/${teamId}`, { name: "x.png" }, H.stu1)).status === 404);
  check("改名為 .exe 回 400",
    (await call("PATCH", `/api/team-files/${sharedId}`, { name: "evil.exe" }, H.stu1)).status === 400);
  check("空 body 回 400",
    (await call("PATCH", `/api/team-files/${sharedId}`, {}, H.stu1)).status === 400);
  const renamed = await call("PATCH", `/api/team-files/${sharedId}`,
    { name: "2026比賽照片.zip", folder: "照片" }, H.stu1);
  check("本人改名+改分類回 200", renamed.status === 200
    && renamed.data.file.name === "2026比賽照片.zip" && renamed.data.file.folder === "照片"
    && renamed.data.file.ownerName === "學員甲", JSON.stringify(renamed.data));
  const officerPatch = await call("PATCH", `/api/team-files/${sharedId}`, { folder: "比賽" }, H.officer);
  check("幹部 PATCH 他人共用檔回 200", officerPatch.status === 200
    && fileRow(sharedId).folder === "比賽");
  const audit = db.prepare(
    "SELECT * FROM audit_logs WHERE action = 'team_file.update' AND target_id = ? ORDER BY created_at DESC"
  ).get(sharedId);
  check("改名留審計", !!audit);
}

console.log("\n== 隊伍總配額 ==");
{
  check("幹部改配額回 403",
    (await call("PATCH", "/api/admin/team-files/quota", { quotaBytes: 2000 }, H.officer)).status === 403);
  check("配額負數回 400",
    (await call("PATCH", "/api/admin/team-files/quota", { quotaBytes: -1 }, H.admin)).status === 400);
  check("配額超過 500GB 回 400",
    (await call("PATCH", "/api/admin/team-files/quota", { quotaBytes: 500 * GB + 1 }, H.admin)).status === 400);
  const set = await call("PATCH", "/api/admin/team-files/quota", { quotaBytes: 2000 }, H.admin);
  check("管理員設總配額回 200", set.status === 200 && set.data.quotaBytes === 2000);
  // 目前用量 1050，再上傳 1000 超過 2000 → 507（不分上傳者）。
  const over = await call("POST", "/api/files/upload-session",
    { fileName: "big.pdf", fileType: "application/pdf", fileSize: 1000, scope: "shared" }, H.stu2);
  check("超隊伍總配額回 507", over.status === 507 && /空間不足/.test(over.data.error || ""));
  const exact = await call("POST", "/api/files/upload-session",
    { fileName: "fit.pdf", fileType: "application/pdf", fileSize: 950, scope: "shared" }, H.stu2);
  check("剛好用滿總配額可預留", exact.status === 200);
  check("pending 占額後再上傳回 507",
    (await call("POST", "/api/files/upload-session",
      { fileName: "d.pdf", fileType: "application/pdf", fileSize: 1, scope: "shared" }, H.stu1)).status === 507);
  await call("DELETE", `/api/files/${exact.data.fileId}`, undefined, H.stu2);
  const restore = await call("PATCH", "/api/admin/team-files/quota", { quotaBytes: 50 * GB }, H.admin);
  check("還原總配額 50GB", restore.status === 200);
}

console.log("\n== 管理員總覽 ==");
{
  check("幹部看總覽回 403", (await call("GET", "/api/admin/team-files", undefined, H.officer)).status === 403);
  const overview = await call("GET", "/api/admin/team-files", undefined, H.admin);
  check("管理員總覽回總配額/總用量",
    overview.status === 200 && overview.data.quotaBytes === 50 * GB
    && overview.data.usageBytes === 1050, JSON.stringify(overview.data));
  const stu1 = overview.data.users.find((u) => u.id === "stu1");
  check("總覽上傳者用量/檔數", !!stu1 && stu1.usageBytes === 1050 && stu1.fileCount === 2);
}

console.log("\n== 共用檔刪除（幹部/admin/本人）==");
{
  const extra = await uploadAndFinalize(H.stu1, {
    fileName: "extra.pdf", fileType: "application/pdf", fileSize: 10, scope: "shared",
  });
  check("幹部刪他人共用檔回 200",
    (await call("DELETE", `/api/files/${extra.fileId}`, undefined, H.officer)).status === 200
    && !fileRow(extra.fileId));
  check("本人刪自己共用檔回 200",
    (await call("DELETE", `/api/files/${sharedId}`, undefined, H.stu1)).status === 200
    && !fileRow(sharedId));
}

console.log("\n== migration 未套用：共用 fail-closed、附件照常 ==");
{
  const legacy = makeEnv({ excludeSharedMigrations: true });
  const shared = await legacy.call("POST", "/api/files/upload-session",
    { fileName: "a.pdf", fileType: "application/pdf", fileSize: 10, scope: "shared" }, legacy.H.stu1);
  check("未套用時共用上傳回 503", shared.status === 503
    && shared.data.error === "team_files_unavailable", JSON.stringify(shared.data));
  const rows = legacy.db.prepare("SELECT COUNT(*) AS n FROM server_files").get();
  check("未套用時未寫入預留列", rows.n === 0);
  check("未套用時共用清單回 503",
    (await legacy.call("GET", "/api/team-files", undefined, legacy.H.stu1)).status === 503);
  const team = await legacy.call("POST", "/api/files/upload-session",
    { fileName: "team.png", fileType: "image/png", fileSize: 10 }, legacy.H.stu1);
  check("未套用時附件上傳照常回 200", team.status === 200, JSON.stringify(team.data));
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed) { console.log("失敗項目：" + failures.join("、")); process.exit(1); }
console.log("ALL TEAM FILES TESTS PASSED");
