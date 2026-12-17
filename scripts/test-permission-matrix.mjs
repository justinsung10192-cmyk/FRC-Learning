// 權限矩陣逐格驗證（2026-12-14）：未登入 401／學員 403／幹部・管理員放行，
// 對照 src/lib/permission-matrix.ts 與 docs/權限矩陣.md（兩者逐列核對防漂移）。
// node:sqlite 模擬 D1（全部 migrations），mock fetch 攔截 Discord／推播／Judge0，
// 不連正式環境、不建正式帳號。用法：node scripts/test-permission-matrix.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { seedSession, authHeaders } from "./auth-test-helper.mjs";
import { PERMISSION_MATRIX, PERMISSION_NOTES } from "../src/lib/permission-matrix.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

// ---- 文件與定義一致（防漂移）----
console.log("\n== 權限矩陣文件一致性 ==");
{
  const doc = readFileSync(join(root, "docs/權限矩陣.md"), "utf8");
  const missing = PERMISSION_MATRIX.filter((r) =>
    !doc.includes(`| ${r.feature} | ${r.guest} | ${r.student} | ${r.officer} | ${r.admin} |`));
  check(`docs/權限矩陣.md 逐列一致（${PERMISSION_MATRIX.length} 列）`, missing.length === 0,
    missing.map((r) => r.feature).join(","));
  check("說明段落一致", PERMISSION_NOTES.every((n) => doc.includes(n)));
  const page = readFileSync(join(root, "src/pages/admin/TeachingAdmin.tsx"), "utf8");
  check("後台權限總覽共用同一份定義", page.includes("permission-matrix") && page.includes("PERMISSION_MATRIX"));
}

// ---- mock 環境 ----
const db = new DatabaseSync(":memory:");
for (const f of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
  db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const vapidKeys = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const env = {
  BOT_SECRET: "test-bot-secret",
  VAPID_PUBLIC_KEY: b64url(await crypto.subtle.exportKey("raw", vapidKeys.publicKey)),
  VAPID_PRIVATE_KEY: b64url(await crypto.subtle.exportKey("pkcs8", vapidKeys.privateKey)),
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...params) => ({
        run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
        all() { return { results: stmt.all(...params) }; },
        first() { const row = stmt.get(...params); return row === undefined ? null : row; },
      });
      return { bind: (...p) => bound(...p), run: () => bound().run(), all: () => bound().all(), first: () => bound().first() };
    },
  },
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes("discord.com/api")) return new Response(JSON.stringify({ id: "1" }), { status: 200 });
  if (u.includes("fcm.googleapis.com")) return new Response("", { status: 201 });
  if (u.includes("judge0") || u.includes("ce.judge0.com")) {
    return new Response(JSON.stringify({ status: { id: 3 }, stdout: Buffer.from("hi\n").toString("base64") }),
      { status: 200, headers: { "Content-Type": "application/json" } });
  }
  return realFetch(url);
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
seed("admin2", "管理員乙", "admin");
seed("officer1", "幹部甲", "student", true);
seed("stu1", "學員甲", "student");
seed("stu2", "學員乙", "student");
db.prepare("INSERT INTO team_members (profile_id,student_id,updated_at) VALUES ('stu1','S-stu1',?)").run(now);
db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('admin_code','test-admin-code-123',?)").run(now);
db.prepare("INSERT INTO assignments (id,title,lesson_id,description,created_by,created_at) VALUES ('a1','課程作業','java-1','','officer1',?)").run(now);
db.prepare("INSERT INTO team_assignments (id,title,description,created_by,created_at) VALUES ('ta1','隊伍作業','','officer1',?)").run(now);
db.prepare("INSERT INTO submissions (id,assignment_id,profile_id,content,comment,created_at) VALUES ('sub-stu','a1','stu1','code','',?),('sub-off','a1','officer1','code','',?)").run(now, now);
db.prepare("INSERT INTO team_submissions (id,assignment_id,profile_id,text_content,submitted_at) VALUES ('tsub-stu','ta1','stu1','x',?),('tsub-off','ta1','officer1','x',?)").run(now, now);
db.prepare("INSERT INTO signoff_submissions (id,profile_id,track,lesson_id,content,status,created_at) VALUES ('so-stu','stu1','fusion','fusion-8','x','pending',?),('so-off','officer1','fusion','fusion-8','x','pending',?)").run(now, now);
db.prepare("INSERT INTO meetings (id,title,meeting_date,attendees,action_items,created_by,created_at) VALUES ('m1','週會','2026-12-12','[]','[]','officer1',?)").run(now);
db.prepare("INSERT INTO whiteboards (id,title,board_type,owner_id,scene_data,is_public_view,created_at,updated_at) VALUES ('wb-stu','私人','personal','stu1','{\"notes\":[]}',0,?,?),('wb-shared','共享','shared','officer1','{\"notes\":[]}',1,?,?)").run(now, now, now, now);
db.prepare("INSERT INTO ideas (id,title,status,tags,blocks,author_id,upvotes_count,created_at) VALUES ('i1','點子','open','[]','{}','stu1',0,?)").run(now);
db.prepare("INSERT INTO discussion_threads (id,title,content,author_id,author_name,created_at) VALUES ('d1','討論','x','admin1','管理員甲',?)").run(now);
db.prepare("INSERT INTO courses (id,title,description,category,created_by,created_at) VALUES ('c1','教材','','','officer1',?)").run(now);
db.prepare("INSERT INTO attendance_logs (id,profile_id,check_in_at,note,is_flagged,created_at) VALUES ('att-stu','stu1',?,'',0,?)").run(now, now);

const H = { guest: {}, student: authHeaders("stu1"), officer: authHeaders("officer1"), admin: authHeaders("admin1") };
const ID = { student: "stu1", officer: "officer1", admin: "admin1" };
// 逐格：fn(role) 回 {status}；expected 為四角色預期狀態（陣列表示任一可接受）
async function matrix(name, fn, expected) {
  const got = {};
  for (const role of ["guest", "student", "officer", "admin"]) {
    got[role] = (await fn(role)).status;
  }
  const ok = Object.entries(expected).every(([role, exp]) =>
    (Array.isArray(exp) ? exp : [exp]).includes(got[role]));
  check(name, ok, JSON.stringify(got));
}
const MOD = { guest: 401, student: 403, officer: [200, 201], admin: [200, 201] };
const ADMIN = { guest: 401, student: 403, officer: 403, admin: [200, 201] };
const LOGIN = { guest: 401, student: [200, 201], officer: [200, 201], admin: [200, 201] };

console.log("\n== 公開邊界 ==");
await matrix("賽季日期讀取公開", (r) => call("GET", "/api/season-calendar", undefined, H[r]),
  { guest: 200, student: 200, officer: 200, admin: 200 });
await matrix("推播公鑰公開", (r) => call("GET", "/api/push/public-key", undefined, H[r]),
  { guest: 200, student: 200, officer: 200, admin: 200 });
check("bot-ingest 無 secret 回 401", (await call("POST", "/api/bot-ingest", {})).status === 401);

console.log("\n== 三主線 / OJ / 排行榜 / 證書 ==");
await matrix("自己三主線進度讀", (r) => call("GET", "/api/tracks/progress", undefined, H[r]), LOGIN);
await matrix("自己進度寫（fusion-1）", (r) => call("PUT", "/api/tracks/progress", { track: "fusion", lessonId: "fusion-1", passed: true }, H[r]), LOGIN);
await matrix("自己程式碼讀", (r) => call("GET", "/api/robot-code", undefined, H[r]), LOGIN);
await matrix("OJ 題目列表", (r) => call("GET", "/api/oj/problems", undefined, H[r]), LOGIN);
await matrix("全班三主線總覽", (r) => call("GET", "/api/admin/tracks-overview", undefined, H[r]), MOD);
await matrix("全班程式總覽", (r) => call("GET", "/api/admin/robot-overview", undefined, H[r]), MOD);
await matrix("單一學員程式明細", (r) => call("GET", "/api/admin/robot-student/stu1", undefined, H[r]), MOD);
await matrix("OJ 全班統計（幹部可看）", (r) => call("GET", "/api/oj/admin-summary", undefined, H[r]), MOD);
await matrix("排行榜", (r) => call("GET", "/api/leaderboard", undefined, H[r]), LOGIN);
await matrix("自己證書資格", (r) => call("GET", "/api/certificate", undefined, H[r]), LOGIN);
await matrix("待簽核清單", (r) => call("GET", "/api/admin/signoffs", undefined, H[r]), MOD);
// 簽核課用 electrical-3（壓接線束簽核，acceptance="signoff"）。原用 machining-3，
 // 但加工主線 2026-12-15 改原理版後無操作簽核課，Worker 正確回 400，非權限問題。
await matrix("提交簽核（自己）", (r) => call("POST", "/api/tracks/signoff",
  { track: "electrical", lessonId: "electrical-3", content: "完成" }, H[r]), LOGIN);
check("加工原理課不可提交簽核（無操作簽核）", (await call("POST", "/api/tracks/signoff",
  { track: "machining", lessonId: "machining-3", content: "完成" }, H.student)).status === 400);
check("學員提交簽核後仍為 pending（不可自核）", (await call("POST", "/api/tracks/signoff",
  { track: "electrical", lessonId: "electrical-3", content: "完成" }, H.student)).data?.submission?.status === "pending");
check("幹部不可簽核自己", (await call("POST", "/api/admin/signoffs/so-off/review",
  { decision: "approved" }, H.officer)).status === 403);
check("學員不可簽核", (await call("POST", "/api/admin/signoffs/so-stu/review",
  { decision: "approved" }, H.student)).status === 403);
check("幹部可簽核學員", (await call("POST", "/api/admin/signoffs/so-stu/review",
  { decision: "approved" }, H.officer)).status === 200);

console.log("\n== 作業（兩套）==");
await matrix("課程作業列表", (r) => call("GET", "/api/assignments", undefined, H[r]), LOGIN);
await matrix("課程作業出作業", (r) => call("POST", "/api/assignments",
  { id: `a-${r}`, title: "作業", lessonId: "java-1" }, H[r]), MOD);
await matrix("課程繳交列表（學員只看自己）", async (r) => {
  const res = await call("GET", "/api/submissions", undefined, H[r]);
  if (r === "student" && res.data?.submissions?.some((s) => s.profile_id !== "stu1")) return { status: 599 };
  return res;
}, LOGIN);
await matrix("課程作業繳交（自己）", (r) => call("POST", "/api/submissions",
  { id: `sub-${r}`, assignmentId: "a1", profileId: ID[r] || "stu1", content: "code" }, H[r]), LOGIN);
check("幹部不可代繳課程作業", (await call("POST", "/api/submissions",
  { id: "sub-forge", assignmentId: "a1", profileId: "stu1", content: "x" }, H.officer)).status === 403);
check("管理員不可代寫進度", (await call("POST", "/api/progress",
  { lessonId: "java-1", profileId: "stu1", completed: true }, H.admin)).status === 403);
check("幹部不可批改自己", (await call("POST", "/api/submissions/sub-off/grade",
  { score: 90 }, H.officer)).status === 403);
check("幹部可批改學員", (await call("POST", "/api/submissions/sub-stu/grade",
  { score: 90 }, H.officer)).status === 200);
await matrix("隊伍作業發布", (r) => call("POST", "/api/team/assignments", { title: `作業-${r}` }, H[r]), MOD);
await matrix("隊伍作業繳交（自己）", (r) => call("POST", "/api/team/submissions",
  { assignmentId: "ta1", profileId: ID[r] || "stu1", textContent: "x" }, H[r]), LOGIN);
check("幹部不可覆寫學員隊伍繳交", (await call("POST", "/api/team/submissions",
  { assignmentId: "ta1", profileId: "stu1", textContent: "竄改" }, H.officer)).status === 403);
check("幹部不可回饋自己", (await call("POST", "/api/team/submissions/tsub-off/feedback",
  { feedback: "好" }, H.officer)).status === 403);
check("幹部可回饋學員", (await call("POST", "/api/team/submissions/tsub-stu/feedback",
  { feedback: "好" }, H.officer)).status === 200);

console.log("\n== 簽到 / 集會 / 教材 / 校內檔案 ==");
await matrix("簽到列表（學員只看自己）", async (r) => {
  const res = await call("GET", "/api/attendance", undefined, H[r]);
  if (r === "student" && res.data?.attendance?.some((a) => a.profile_id !== "stu1")) return { status: 599 };
  return res;
}, LOGIN);
check("學員不可代簽", (await call("POST", "/api/attendance", { profileId: "stu2" }, H.student)).status === 403);
check("幹部可代簽", (await call("POST", "/api/attendance", { profileId: "stu2" }, H.officer)).status === 201);
await matrix("簽到異常標記", (r) => call("POST", "/api/attendance/att-stu/flag", { flagged: true }, H[r]), MOD);
await matrix("出席率報表", (r) => call("GET", "/api/admin/attendance-report", undefined, H[r]), MOD);
await matrix("集會列表", (r) => call("GET", "/api/meetings", undefined, H[r]), LOGIN);
await matrix("集會建立", (r) => call("POST", "/api/meetings", { title: `會-${r}`, meetingDate: "2026-12-12" }, H[r]), MOD);
await matrix("集會編輯", (r) => call("PUT", "/api/meetings/m1", { title: "週會" }, H[r]), MOD);
await matrix("教材列表", (r) => call("GET", "/api/courses", undefined, H[r]), LOGIN);
await matrix("教材新增", (r) => call("POST", "/api/courses", { title: `教材-${r}` }, H[r]), MOD);
await matrix("校內上傳 session（伺服器離線 503=已通過鑑權）", (r) => call("POST", "/api/files/upload-session",
  { fileName: "a.png", fileType: "image/png", fileSize: 100 }, H[r]),
  { guest: 401, student: 503, officer: 503, admin: 503 });
// 不存在/未授權檔案刪除一律 404 不洩漏存在性（2026-12-17 檔案授權強化；
// 擁有者/幹部刪既有檔的完整矩陣見 test-file-authorization.mjs）。
await matrix("校內檔案刪除（不存在一律 404）", (r) => call("DELETE", "/api/files/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", undefined, H[r]),
  { guest: 401, student: 404, officer: 404, admin: 404 });

console.log("\n== 白板 / 腦力激盪 / 討論 ==");
await matrix("白板列表（學員/幹部看不到他人私人；管理員見中繼資料且內容遮罩）", async (r) => {
  const res = await call("GET", "/api/whiteboards", undefined, H[r]);
  const stuBoard = res.data?.whiteboards?.find((w) => w.id === "wb-stu");
  if ((r === "officer") && stuBoard) return { status: 599 };
  if (r === "admin" && (!stuBoard || stuBoard.scene_redacted !== 1
    || (stuBoard.scene_data?.notes ?? []).length !== 0)) return { status: 598 };
  return res;
}, LOGIN);
await matrix("個人白板建立", (r) => call("POST", "/api/whiteboards", { title: `板-${r}`, boardType: "personal" }, H[r]), LOGIN);
await matrix("共享白板建立", (r) => call("POST", "/api/whiteboards", { title: `共享-${r}`, boardType: "shared" }, H[r]), MOD);
check("幹部不可改他人私人白板", (await call("PUT", "/api/whiteboards/wb-stu",
  { sceneData: { notes: [] } }, H.officer)).status === 403);
check("管理員不可改他人私人白板", (await call("PUT", "/api/whiteboards/wb-stu",
  { sceneData: { notes: [] } }, H.admin)).status === 403);
check("學員可編輯共享白板", (await call("PUT", "/api/whiteboards/wb-shared",
  { sceneData: { notes: [{ id: "n1", x: 0, y: 0, w: 100, h: 80, text: "學員編輯", color: "#fff" }] } }, H.student)).status === 200);
check("學員不可把共享白板改成個人/關公開", (await call("PUT", "/api/whiteboards/wb-shared",
  { boardType: "personal", isPublicView: false }, H.student)).status === 403);
check("幹部可改共享白板", (await call("PUT", "/api/whiteboards/wb-shared",
  { sceneData: { notes: [] } }, H.officer)).status === 200);
check("幹部不可刪他人白板", (await call("DELETE", "/api/whiteboards/wb-stu", undefined, H.officer)).status === 403);
await matrix("提案建立", (r) => call("POST", "/api/ideas", { title: `點子-${r}` }, H[r]), LOGIN);
await matrix("提案狀態管理", (r) => call("POST", "/api/ideas/i1/status", { status: "discussing" }, H[r]), MOD);
await matrix("討論串建立（僅管理員）", (r) => call("POST", "/api/discussions", { title: `串-${r}` }, H[r]), ADMIN);
await matrix("討論串留言", (r) => call("POST", "/api/discussions/d1/comments",
  { content: "留言", authorName: "冒名管理員" }, H[r]), LOGIN);
{
  const comments = await call("GET", "/api/discussions/d1/comments", undefined, H.student);
  check("留言作者名以後端帳號為準（不可冒名）",
    comments.data.comments.every((c) => c.author_name !== "冒名管理員"));
}

console.log("\n== 內容刪除（管理員 moderation）==");
db.prepare("INSERT INTO discussion_threads (id,title,content,author_id,author_name,created_at) VALUES ('d-del','待刪串','x','admin1','管理員甲',?)").run(now);
db.prepare("INSERT INTO discussion_comments (id,thread_id,profile_id,author_name,content,created_at) VALUES ('dc-stu','d1','stu1','學員甲','留言',?),('dc-off','d1','officer1','幹部甲','留言',?),('dc-del','d-del','stu1','學員甲','留言',?)").run(now, now, now);
db.prepare("INSERT INTO ideas (id,title,status,tags,blocks,author_id,upvotes_count,created_at) VALUES ('i-del','待刪提案','open','[]','{}','stu1',0,?),('i-own','自己提案','open','[]','{}','stu1',0,?)").run(now, now);
db.prepare("INSERT INTO idea_comments (id,idea_id,profile_id,content,created_at) VALUES ('ic-stu','i1','stu1','留言',?),('ic-off','i1','officer1','留言',?)").run(now, now);
db.prepare("INSERT INTO whiteboards (id,title,board_type,owner_id,scene_data,is_public_view,created_at,updated_at) VALUES ('wb-del','待刪私人','personal','stu1','{\"notes\":[]}',0,?,?)").run(now, now);
db.prepare("INSERT INTO assignments (id,title,lesson_id,description,created_by,created_at) VALUES ('a-del','待刪作業','java-1','','officer1',?)").run(now);
db.prepare("INSERT INTO submissions (id,assignment_id,profile_id,content,comment,created_at) VALUES ('sub-del','a-del','stu1','x','',?),('sub-del2','a1','stu1','x','',?)").run(now, now);
db.prepare("INSERT INTO team_assignments (id,title,description,created_by,created_at) VALUES ('ta-del','待刪隊伍作業','','officer1',?)").run(now);
db.prepare("INSERT INTO team_submissions (id,assignment_id,profile_id,text_content,submitted_at) VALUES ('tsub-del','ta-del','stu1','x',?),('tsub-del2','ta1','stu1','x',?)").run(now, now);
await matrix("刪除討論串（僅管理員）", (r) => call("DELETE", "/api/discussions/d-del", undefined, H[r]),
  { guest: 401, student: 403, officer: 403, admin: 200 });
check("刪討論串連同留言", !db.prepare("SELECT id FROM discussion_comments WHERE id='dc-del'").get());
check("幹部不可刪他人討論留言", (await call("DELETE", "/api/discussions/d1/comments/dc-stu", undefined, H.officer)).status === 403);
check("作者可刪自己討論留言", (await call("DELETE", "/api/discussions/d1/comments/dc-stu", undefined, H.student)).status === 200);
check("管理員可刪他人討論留言", (await call("DELETE", "/api/discussions/d1/comments/dc-off", undefined, H.admin)).status === 200);
check("幹部不可刪他人提案", (await call("DELETE", "/api/ideas/i-del", undefined, H.officer)).status === 403);
check("管理員可刪他人提案", (await call("DELETE", "/api/ideas/i-del", undefined, H.admin)).status === 200);
check("作者可刪自己提案", (await call("DELETE", "/api/ideas/i-own", undefined, H.student)).status === 200);
check("幹部不可刪他人提案留言", (await call("DELETE", "/api/ideas/i1/comments/ic-stu", undefined, H.officer)).status === 403);
check("作者可刪自己提案留言", (await call("DELETE", "/api/ideas/i1/comments/ic-stu", undefined, H.student)).status === 200);
check("管理員可刪他人提案留言", (await call("DELETE", "/api/ideas/i1/comments/ic-off", undefined, H.admin)).status === 200);
check("管理員可刪他人個人白板", (await call("DELETE", "/api/whiteboards/wb-del", undefined, H.admin)).status === 200);
await matrix("刪除課程作業（僅管理員）", (r) => call("DELETE", "/api/assignments/a-del", undefined, H[r]),
  { guest: 401, student: 403, officer: 403, admin: 200 });
check("刪課程作業連同繳交", !db.prepare("SELECT id FROM submissions WHERE id='sub-del'").get());
check("幹部不可刪課程繳交", (await call("DELETE", "/api/submissions/sub-del2", undefined, H.officer)).status === 403);
check("管理員可刪課程繳交", (await call("DELETE", "/api/submissions/sub-del2", undefined, H.admin)).status === 200);
await matrix("刪除隊伍作業（僅管理員）", (r) => call("DELETE", "/api/team/assignments/ta-del", undefined, H[r]),
  { guest: 401, student: 403, officer: 403, admin: 200 });
check("刪隊伍作業連同繳交", !db.prepare("SELECT id FROM team_submissions WHERE id='tsub-del'").get());
check("管理員可刪隊伍繳交", (await call("DELETE", "/api/team/submissions/tsub-del2", undefined, H.admin)).status === 200);
{
  const actions = db.prepare("SELECT action FROM audit_logs WHERE action LIKE '%.delete'").all().map((r) => r.action);
  check("管理員刪除留審計", ["discussion.delete", "discussion_comment.delete", "idea.delete",
    "idea_comment.delete", "whiteboard.delete", "assignment.delete", "submission.delete",
    "team_assignment.delete", "team_submission.delete"].every((a) => actions.includes(a)),
    actions.join(","));
}

console.log("\n== 帳號 / 金鑰 / 推播 / 設定 ==");
await matrix("成員名單", async (r) => {
  const res = await call("GET", "/api/team/members", undefined, H[r]);
  if (r === "officer" && res.data?.members?.some((m) => m.email || m.student_id)) return { status: 599 };
  if (r === "admin" && !res.data?.members?.some((m) => m.email)) return { status: 598 };
  return res;
}, MOD);
await matrix("profiles 列表（幹部看不到 email）", async (r) => {
  const res = await call("GET", "/api/profiles", undefined, H[r]);
  if (r === "officer" && res.data?.profiles?.some((m) => m.email)) return { status: 599 };
  return res;
}, MOD);
await matrix("改管理員角色", (r) => call("POST", "/api/profiles/stu2/role", { role: "student" }, H[r]), ADMIN);
await matrix("指派幹部", (r) => call("POST", "/api/team/members/stu2/role", { teamRole: null }, H[r]), ADMIN);
await matrix("停用帳號", (r) => call("POST", "/api/profiles/stu2/disable", { disabled: false }, H[r]), ADMIN);
await matrix("重設他人密碼", (r) => call("POST", "/api/admin/profiles/stu2/reset-password",
  { password: "new-pass-1234" }, H[r]), ADMIN);
await matrix("加入金鑰查看", (r) => call("GET", "/api/admin/team-key", undefined, H[r]), ADMIN);
await matrix("加入金鑰重產", (r) => call("POST", "/api/admin/team-key", { action: "regenerate" }, H[r]), ADMIN);
await matrix("推播全員發送", (r) => call("POST", "/api/push/send", { title: "公告" }, H[r]), ADMIN);
const p256dh = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64url");
const authKey = Buffer.alloc(16, 2).toString("base64url");
await matrix("推播訂閱（自己）", (r) => call("POST", "/api/push/subscriptions",
  { profileId: ID[r] || "stu1", endpoint: `https://fcm.googleapis.com/fcm/send/${r}`, p256dh, auth: authKey }, H[r]), LOGIN);
check("管理員不可代建他人推播訂閱", (await call("POST", "/api/push/subscriptions",
  { profileId: "stu1", endpoint: "https://fcm.googleapis.com/fcm/send/forge", p256dh, auth: authKey }, H.admin)).status === 403);
await matrix("賽季日期編輯", (r) => call("POST", "/api/admin/season-calendar", { events: [] }, H[r]), ADMIN);
await matrix("環境設定修改", (r) => call("POST", "/api/settings", { maxRpm: 5000 }, H[r]), ADMIN);
await matrix("環境設定讀取", (r) => call("GET", "/api/settings", undefined, H[r]), LOGIN);
await matrix("app-settings 修改（admin code）", (r) => call("POST", "/api/app-settings",
  { admin_code: "test-admin-code-123" }, H[r]), ADMIN);
{
  const res = await call("GET", "/api/app-settings", undefined, H.student);
  check("admin code 讀取遮罩", res.status === 200 && res.data.settings.admin_code === "");
}
check("學員授權碼錯誤不可升管理員", (await call("POST", "/api/admin/redeem",
  { code: "wrong-code" }, H.student)).status === 400);
await matrix("改自己學號", (r) => call("POST", `/api/team/members/${ID[r] || "stu1"}/student-id`,
  { studentId: `S-${r}` }, H[r]), LOGIN);
check("幹部不可改他人學號", (await call("POST", "/api/team/members/stu1/student-id",
  { studentId: "X" }, H.officer)).status === 403);

console.log("\n== 自我保護 / 最後管理者 / 即時生效 ==");
check("管理員不可降級自己", (await call("POST", "/api/profiles/admin1/role",
  { role: "student" }, H.admin)).status === 400);
check("管理員不可停用自己", (await call("POST", "/api/profiles/admin1/disable",
  { disabled: true }, H.admin)).status === 400);
check("管理員不可刪自己", (await call("DELETE", "/api/profiles/admin1", undefined, H.admin)).status === 400);
// 停用 admin2 後只剩一位可用管理員：不可再刪/降級 admin1（由 admin2 操作前先恢復）
check("停用 admin2", (await call("POST", "/api/profiles/admin2/disable",
  { disabled: true }, H.admin)).status === 200);
check("停用後既有 session 立即失效", (await call("GET", "/api/auth/me", undefined,
  authHeaders("admin2"))).status === 403);
check("停用後內部 API 立即失效", (await call("GET", "/api/courses", undefined,
  authHeaders("admin2"))).status === 403);
db.prepare("UPDATE account_status SET disabled=0 WHERE profile_id='admin2'").run();
check("恢復後 session 恢復可用", (await call("GET", "/api/auth/me", undefined,
  authHeaders("admin2"))).status === 200);
// 只剩一位可用管理員時的保護：停用 admin2 後以 DB 方式驗證計數邏輯經 API 不可達
// （唯一可用管理員不可降級/停用/刪自己已在上方驗證；此處驗證降級他人 admin2 會成功，
//  之後恢復，避免影響後續）
check("降級另一位管理員可（仍有可用管理員）", (await call("POST", "/api/profiles/admin2/role",
  { role: "student" }, H.admin)).status === 200);
check("角色變更即時生效（admin2 立刻非管理員）", (await call("GET", "/api/admin/team-key",
  undefined, authHeaders("admin2"))).status === 403);
await call("POST", "/api/profiles/admin2/role", { role: "admin" }, H.admin);
// 幹部指派/取消即時生效（stu2 session 已被重設密碼測試撤銷，先補發）
seedSession(db, "stu2");
await call("POST", "/api/team/members/stu2/role", { teamRole: "officer" }, H.admin);
check("指派幹部即時生效", (await call("GET", "/api/admin/tracks-overview", undefined,
  authHeaders("stu2"))).status === 200);
await call("POST", "/api/team/members/stu2/role", { teamRole: null }, H.admin);
check("取消幹部即時生效", (await call("GET", "/api/admin/tracks-overview", undefined,
  authHeaders("stu2"))).status === 403);
// 刪帳號僅管理員
check("幹部不可刪帳號", (await call("DELETE", "/api/profiles/stu2", undefined, H.officer)).status === 403);
check("管理員可刪帳號", (await call("DELETE", "/api/profiles/stu2", undefined, H.admin)).status === 200);
check("刪除後 session 失效", (await call("GET", "/api/auth/me", undefined,
  authHeaders("stu2"))).status === 401);

console.log(`\n權限矩陣測試：${passed} 通過，${failed} 失敗`);
if (failures.length) console.log("失敗：", failures.join("、"));
process.exit(failed ? 1 : 0);
