// 校內伺服器檔案授權測試（2026-12-17 資安強化）：
// owner 綁定（upload-session 預留 → finalize 僅預留者）、sign/delete
// 未授權與不存在同回 404、token 綁 fileId+uid 且下載/刪除 15 分鐘、
// 課程共享與舊檔（owner NULL）本人引用例外、刪除審計、寫入參照防冒用。
// node:sqlite 模擬 D1（全部 migrations），mock fetch 攔截 tunnel 刪除，
// 不連正式環境。用法：node scripts/test-file-authorization.mjs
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

const db = new DatabaseSync(":memory:");
for (const f of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
  db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}
const env = {
  SCHOOL_SERVER_SECRET: "test-school-secret-at-least-32-characters!",
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      // D1 的 run/all/first 回傳 Promise，mock 亦然（Worker 有 .catch() 鏈）。
      const bound = (...params) => ({
        async run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
        async all() { return { results: stmt.all(...params) }; },
        async first() { const row = stmt.get(...params); return row === undefined ? null : row; },
      });
      return { bind: (...p) => bound(...p), run: () => bound().run(), all: () => bound().all(), first: () => bound().first() };
    },
  },
};
// mock tunnel：記錄 DELETE 的 token，其餘外部請求一律擋下。
const tunnelDeletes = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith("https://tunnel.test/files/") && init.method === "DELETE") {
    tunnelDeletes.push({ url: u, token: init.headers["X-File-Token"] });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
};

async function call(method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", ...headers } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  return { status: res.status, data };
}
const now = new Date().toISOString();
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
const H = { admin: authHeaders("admin1"), officer: authHeaders("officer1"), stu1: authHeaders("stu1"), stu2: authHeaders("stu2") };
db.prepare("INSERT INTO team_assignments (id,title,description,created_by,created_at) VALUES ('ta1','隊伍作業','','officer1',?)").run(now);
// 校內伺服器在線（tunnel.test）
db.prepare(`INSERT INTO server_state (id,tunnel_url,capabilities_json,storage_json,version,last_seen_at,updated_at)
  VALUES (1,'https://tunnel.test','{"files":true}','{"usedBytes":0,"quotaBytes":1000000000}','test',?,?)`).run(now, now);

const decodeToken = (token) => JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString("utf8"));
const tokenFromUrl = (url) => decodeToken(new URL(url).searchParams.get("token"));
const fileRow = (id) => db.prepare("SELECT * FROM server_files WHERE id = ?").get(id);
const ttl = (payload) => payload.exp - Math.floor(Date.now() / 1000);

console.log("\n== migration 0026 ==");
{
  const cols = db.prepare("PRAGMA table_info(server_files)").all().map((c) => c.name);
  check("owner_id/status/expires_at/finalized_at 欄位存在",
    ["owner_id", "status", "expires_at", "finalized_at"].every((c) => cols.includes(c)), cols.join(","));
  db.prepare("INSERT INTO server_files (id,name,type,size,owner_id,created_at) VALUES (?,?,?,?,NULL,?)")
    .run("e".repeat(32), "legacy.mp4", "video/mp4", 10, now);
  check("既有列/舊插入預設 status=ready", fileRow("e".repeat(32)).status === "ready");
  db.prepare("DELETE FROM server_files WHERE id = ?").run("e".repeat(32));
}

console.log("\n== upload-session 預留 owner + finalize 僅預留者 ==");
let fileId;
{
  const s = await call("POST", "/api/files/upload-session",
    { fileName: "photo.png", fileType: "image/png", fileSize: 1234 }, H.stu1);
  check("upload-session 回 200", s.status === 200, JSON.stringify(s.data));
  fileId = s.data.fileId;
  const row = fileRow(fileId);
  check("預留列 owner=stu1 且 status=pending", row && row.owner_id === "stu1" && row.status === "pending");
  const payload = decodeToken(s.data.token);
  check("上傳 token 綁 fileId+uid+op", payload.fileId === fileId && payload.uid === "stu1" && payload.op === "upload");
  check("上傳 token 效期 6 小時（大檔例外）", ttl(payload) > 5 * 3600 && ttl(payload) <= 6 * 3600, `ttl=${ttl(payload)}`);

  check("他人 finalize 回 404", (await call("POST", "/api/files/finalize", { fileId }, H.stu2)).status === 404);
  check("幹部 finalize 他人預留亦回 404", (await call("POST", "/api/files/finalize", { fileId }, H.officer)).status === 404);
  check("pending 檔本人 sign 回 404", (await call("POST", "/api/files/sign", { fileRef: `srv:${fileId}` }, H.stu1)).status === 404);
  check("pending 檔他人 delete 回 404", (await call("DELETE", `/api/files/${fileId}`, undefined, H.stu2)).status === 404);
  check("finalize 不存在 fileId 回 404",
    (await call("POST", "/api/files/finalize", { fileId: "f".repeat(32) }, H.stu1)).status === 404);

  const fin = await call("POST", "/api/files/finalize",
    { fileId, fileName: "evil.html", fileType: "text/html", fileSize: 999 }, H.stu1);
  check("本人 finalize 回 200", fin.status === 200, JSON.stringify(fin.data));
  check("finalize 後 status=ready 且 expires_at 清空",
    fileRow(fileId).status === "ready" && fileRow(fileId).expires_at === null && !!fileRow(fileId).finalized_at);
  check("metadata 以預留列為準（不接受 body 改名/改型別）",
    fin.data.name === "photo.png" && fin.data.mimeType === "image/png" && fin.data.size === 1234);
  const dl = tokenFromUrl(fin.data.downloadUrl);
  check("finalize 下載 token 綁 uid 且 15 分鐘內",
    dl.uid === "stu1" && dl.fileId === fileId && dl.op === "download" && ttl(dl) > 0 && ttl(dl) <= 900, `ttl=${ttl(dl)}`);
  check("重複 finalize 冪等回 200", (await call("POST", "/api/files/finalize", { fileId }, H.stu1)).status === 200);
}

console.log("\n== sign 授權（擁有者/幹部/管理員；他人 404 不洩漏）==");
{
  const own = await call("POST", "/api/files/sign", { fileRef: `srv:${fileId}`, fileName: "x.html", fileType: "text/html" }, H.stu1);
  check("擁有者 sign 回 200", own.status === 200);
  const p = tokenFromUrl(own.data.url);
  check("sign token 綁 fileId+uid、15 分鐘、name/type 取目錄列",
    p.fileId === fileId && p.uid === "stu1" && ttl(p) > 0 && ttl(p) <= 900 && p.name === "photo.png" && p.type === "image/png");
  const other = await call("POST", "/api/files/sign", { fileRef: `srv:${fileId}` }, H.stu2);
  const ghost = await call("POST", "/api/files/sign", { fileRef: `srv:${"f".repeat(32)}` }, H.stu2);
  check("他人 sign 回 404 且與不存在同訊息",
    other.status === 404 && ghost.status === 404 && other.data.error === ghost.data.error);
  const off = await call("POST", "/api/files/sign", { fileRef: `srv:${fileId}` }, H.officer);
  check("幹部 sign 回 200 且 uid=幹部", off.status === 200 && tokenFromUrl(off.data.url).uid === "officer1");
  check("管理員 sign 回 200", (await call("POST", "/api/files/sign", { fileRef: `srv:${fileId}` }, H.admin)).status === 200);
  check("未登入 sign 回 401", (await call("POST", "/api/files/sign", { fileRef: `srv:${fileId}` })).status === 401);
}

console.log("\n== 課程共享與舊檔（owner NULL）例外 ==");
const courseFileId = "c".repeat(32);
const legacyFileId = "d".repeat(32);
{
  db.prepare("INSERT INTO server_files (id,name,type,size,owner_id,created_at) VALUES (?,?,?,?,?,?)")
    .run(courseFileId, "lesson.mp4", "video/mp4", 100, "officer1", now);
  db.prepare("INSERT INTO courses (id,title,description,category,drive_file_id,file_name,file_type,created_by,created_at) VALUES ('course1','教材','','',?,'lesson.mp4','video/mp4','officer1',?)")
    .run(`srv:${courseFileId}`, now);
  check("課程引用檔一般學員可 sign", (await call("POST", "/api/files/sign", { fileRef: `srv:${courseFileId}` }, H.stu2)).status === 200);
  check("課程引用不含刪除權（學員 delete 404）",
    (await call("DELETE", `/api/files/${courseFileId}`, undefined, H.stu2)).status === 404);
  const list = await call("GET", "/api/courses", undefined, H.stu2);
  const course = list.data.courses.find((c) => c.id === "course1");
  check("課程列表簽名網址綁瀏覽者 uid 且 15 分鐘內",
    !!course && tokenFromUrl(course.downloadUrl).uid === "stu2" && ttl(tokenFromUrl(course.downloadUrl)) <= 900);

  db.prepare("INSERT INTO server_files (id,name,type,size,owner_id,created_at) VALUES (?,?,?,?,NULL,?)")
    .run(legacyFileId, "old.jpg", "image/jpeg", 50, now);
  db.prepare(`INSERT INTO signoff_submissions (id,profile_id,track,lesson_id,content,file_url,file_name,status,created_at)
    VALUES ('so-legacy','stu1','electrical','electrical-3','x',?,'old.jpg','pending',?)`).run(`srv:${legacyFileId}`, now);
  check("舊檔本人簽核引用可 sign", (await call("POST", "/api/files/sign", { fileRef: `srv:${legacyFileId}` }, H.stu1)).status === 200);
  check("舊檔他人 sign 回 404", (await call("POST", "/api/files/sign", { fileRef: `srv:${legacyFileId}` }, H.stu2)).status === 404);
  check("舊檔本人引用不含刪除權（404）", (await call("DELETE", `/api/files/${legacyFileId}`, undefined, H.stu1)).status === 404);
}

console.log("\n== 寫入參照防冒用（繳交/簽核只能引用自己檔案）==");
{
  const steal = await call("POST", "/api/team/submissions",
    { assignmentId: "ta1", profileId: "stu2", driveImages: { a: `srv:${fileId}` } }, H.stu2);
  check("隊伍繳交引用他人檔案回 404", steal.status === 404, JSON.stringify(steal.data));
  const ownSub = await call("POST", "/api/team/submissions",
    { assignmentId: "ta1", profileId: "stu1", driveImages: { a: `srv:${fileId}` } }, H.stu1);
  check("隊伍繳交引用自己檔案成功", [200, 201].includes(ownSub.status), JSON.stringify(ownSub.data));
  const stealSignoff = await call("POST", "/api/tracks/signoff",
    { track: "electrical", lessonId: "electrical-3", content: "x", fileUrl: `srv:${fileId}` }, H.stu2);
  check("簽核引用他人檔案回 404", stealSignoff.status === 404, JSON.stringify(stealSignoff.data));
  const pendingCourse = await call("POST", "/api/courses",
    { title: "未完成教材", driveFileId: `srv:${"f".repeat(32)}` }, H.officer);
  check("課程引用不存在/pending 檔案回 404", pendingCourse.status === 404);
}

console.log("\n== 刪除授權與審計 ==");
{
  check("他人 delete 回 404", (await call("DELETE", `/api/files/${fileId}`, undefined, H.stu2)).status === 404);
  check("delete 不存在回 404", (await call("DELETE", `/api/files/${"f".repeat(32)}`, undefined, H.admin)).status === 404);
  check("未授權刪除未打 tunnel", tunnelDeletes.length === 0);
  const del = await call("DELETE", `/api/files/${fileId}`, undefined, H.stu1);
  check("擁有者 delete 回 200", del.status === 200, JSON.stringify(del.data));
  check("刪除後目錄列消失", !fileRow(fileId));
  const p = decodeToken(tunnelDeletes.at(-1).token);
  check("delete token 綁 fileId+uid、15 分鐘內",
    p.fileId === fileId && p.uid === "stu1" && p.op === "delete" && ttl(p) > 0 && ttl(p) <= 900);
  const audit = db.prepare("SELECT * FROM audit_logs WHERE action = 'file.delete' AND target_id = ?").get(fileId);
  check("刪除留審計（actor/owner/via）",
    !!audit && audit.actor_id === "stu1" && JSON.parse(audit.detail).ownerId === "stu1"
    && JSON.parse(audit.detail).via === "owner", audit && audit.detail);
  const delLegacy = await call("DELETE", `/api/files/${legacyFileId}`, undefined, H.officer);
  check("幹部可刪 owner 未知舊檔", delLegacy.status === 200 && !fileRow(legacyFileId));
  const audit2 = db.prepare("SELECT * FROM audit_logs WHERE action = 'file.delete' AND target_id = ?").get(legacyFileId);
  check("幹部刪舊檔審計 via=moderator", !!audit2 && JSON.parse(audit2.detail).via === "moderator");
}

console.log("\n== 伺服器離線不洩漏存在性 ==");
{
  db.prepare("UPDATE server_state SET last_seen_at = ? WHERE id = 1")
    .run(new Date(Date.now() - 10 * 60_000).toISOString());
  check("授權者 sign 離線回 503", (await call("POST", "/api/files/sign", { fileRef: `srv:${courseFileId}` }, H.stu2)).status === 503);
  const privateId = "b".repeat(32);
  db.prepare("INSERT INTO server_files (id,name,type,size,owner_id,created_at) VALUES (?,?,?,?,?,?)")
    .run(privateId, "private.png", "image/png", 10, "stu1", now);
  check("未授權 sign 離線仍回 404（非 503）",
    (await call("POST", "/api/files/sign", { fileRef: `srv:${privateId}` }, H.stu2)).status === 404);
  const ghostOffline = await call("POST", "/api/files/sign", { fileRef: `srv:${"f".repeat(32)}` }, H.stu2);
  check("不存在檔 sign 離線回 404（非 503）", ghostOffline.status === 404);
  const delOffline = await call("DELETE", `/api/files/${courseFileId}`, undefined, H.officer);
  check("授權者 delete 離線回 503 且列保留", delOffline.status === 503 && !!fileRow(courseFileId));
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed) { console.log("失敗項目：" + failures.join("、")); process.exit(1); }
console.log("ALL FILE AUTHORIZATION TESTS PASSED");
