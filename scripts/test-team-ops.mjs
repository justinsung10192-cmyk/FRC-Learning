// 隊務補齊測試（2026-12-14）：站內公告、通知中心、個人資料/自助改密碼、
// 操作審計、資料匯出。node:sqlite 模擬 D1（全部 migrations），mock fetch
// 攔截 Discord／Web Push，不連正式環境、不建正式帳號、不發真推播。
// 用法：node scripts/test-team-ops.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";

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
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const vapidKeys = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const env = {
  BOT_SECRET: "test-bot-secret",
  DISCORD_TOKEN: "test-discord-token",
  ANNOUNCEMENT_CHANNEL_ID: "111",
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
let discordMessages = [];
const discordPosts = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes("discord.com/api")) {
    if ((init.method || "GET") === "POST") {
      discordPosts.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "999" }), { status: 200 });
    }
    return new Response(JSON.stringify(discordMessages), { status: 200 });
  }
  if (u.includes("fcm.googleapis.com")) return new Response("", { status: 201 });
  return realFetch(url, init);
};

async function call(method, path, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const init = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  return { status: res.status, data };
}

// ---- 種帳號：首位註冊者 admin，其餘用加入金鑰 ----
const adminReg = await call("POST", "/api/auth/register",
  { email: "admin@test.local", name: "管理員甲", password: "admin-pass-123" });
check("首位註冊者為管理員", adminReg.status === 201 && adminReg.data.profile.role === "admin");
const adminToken = adminReg.data.token;
const adminId = adminReg.data.profile.id;
const keyRes = await call("GET", "/api/admin/team-key", undefined, adminToken);
const teamKey = keyRes.data.teamKey;
check("管理員可查看加入金鑰", keyRes.status === 200 && typeof teamKey === "string" && teamKey.length >= 10);

async function register(email, name) {
  const r = await call("POST", "/api/auth/register",
    { email, name, password: "student-pass-123", teamKey });
  if (r.status !== 201) throw new Error(`register ${email} failed: ${r.status}`);
  return { token: r.data.token, id: r.data.profile.id };
}
const officer = await register("officer@test.local", "幹部甲");
const stu = await register("stu@test.local", "學員甲");
const stu2 = await register("stu2@test.local", "學員乙");
await call("POST", `/api/team/members/${officer.id}/role`, { teamRole: "officer" }, adminToken);

console.log("\n== 未登入邊界（新端點一律 401）==");
for (const [method, path, body] of [
  ["GET", "/api/announcements", undefined],
  ["POST", "/api/announcements", { title: "x" }],
  ["GET", "/api/notifications", undefined],
  ["GET", "/api/notifications/unread-count", undefined],
  ["POST", "/api/notifications/read-all", {}],
  ["POST", "/api/auth/profile", { name: "x" }],
  ["POST", "/api/auth/change-password", { currentPassword: "a", newPassword: "b1234567" }],
  ["GET", "/api/admin/audit-logs", undefined],
  ["GET", "/api/admin/export?format=json", undefined],
]) {
  const r = await call(method, path, body);
  check(`未登入 ${method} ${path} 回 401`, r.status === 401, `got ${r.status}`);
}

console.log("\n== 站內公告 ==");
check("學員不可發佈公告",
  (await call("POST", "/api/announcements", { title: "學員公告" }, stu.token)).status === 403);
const ann1 = await call("POST", "/api/announcements",
  { title: "一般公告", body: "內文一" }, officer.token);
check("幹部可發佈公告", ann1.status === 201, `got ${ann1.status}`);
const ann2 = await call("POST", "/api/announcements",
  { title: "置頂公告", body: "內文二", pinned: true }, officer.token);
check("幹部可發佈置頂公告", ann2.status === 201 && ann2.data.announcement.pinned === true);
check("發佈不勾同步不發 Discord", discordPosts.length === 0);
const stuList = await call("GET", "/api/announcements", undefined, stu.token);
check("學員可讀公告且置頂在前",
  stuList.status === 200 && stuList.data.announcements[0].title === "置頂公告" &&
  stuList.data.announcements.length === 2);
check("學員 canManage=false", stuList.data.canManage === false);

console.log("\n== 通知中心（公告同步進訊息匣）==");
const stuInbox = await call("GET", "/api/notifications", undefined, stu.token);
check("學員訊息匣收到 2 則公告通知",
  stuInbox.data.notifications.filter((n) => n.kind === "announcement").length === 2);
check("未讀數正確", stuInbox.data.unreadCount >= 2);
const officerInbox = await call("GET", "/api/notifications", undefined, officer.token);
check("發佈者本人不收到自己的公告通知",
  officerInbox.data.notifications.filter((n) => n.kind === "announcement").length === 0);
const firstNote = stuInbox.data.notifications[0];
check("他人不可標記我的通知已讀",
  (await call("POST", `/api/notifications/${firstNote.id}/read`, {}, stu2.token)).status === 404);
const readRes = await call("POST", `/api/notifications/${firstNote.id}/read`, {}, stu.token);
check("本人可標記已讀且未讀數遞減",
  readRes.status === 200 && readRes.data.unreadCount === stuInbox.data.unreadCount - 1);
const readAll = await call("POST", "/api/notifications/read-all", {}, stu.token);
check("全部標記已讀", readAll.status === 200 && readAll.data.unreadCount === 0);
check("未讀數端點歸零",
  (await call("GET", "/api/notifications/unread-count", undefined, stu.token)).data.unreadCount === 0);

// 下架 / 重新上架 / 刪除權限
const ann1Id = ann1.data.announcement.id;
check("幹部可下架公告",
  (await call("PUT", `/api/announcements/${ann1Id}`, { status: "archived" }, officer.token)).status === 200);
const stuAfterArchive = await call("GET", "/api/announcements?includeArchived=1", undefined, stu.token);
check("下架後學員看不到（即使帶 includeArchived）",
  !stuAfterArchive.data.announcements.some((a) => a.id === ann1Id));
const officerArchived = await call("GET", "/api/announcements?includeArchived=1", undefined, officer.token);
check("幹部可看已下架公告",
  officerArchived.data.announcements.some((a) => a.id === ann1Id && a.status === "archived"));
check("學員不可下架公告",
  (await call("PUT", `/api/announcements/${ann2.data.announcement.id}`, { status: "archived" }, stu.token)).status === 403);
check("幹部不可永久刪除公告",
  (await call("DELETE", `/api/announcements/${ann1Id}`, undefined, officer.token)).status === 403);
check("管理員可永久刪除公告",
  (await call("DELETE", `/api/announcements/${ann1Id}`, undefined, adminToken)).status === 200);

// 同步 Discord 勾選
const beforeDiscord = discordPosts.length;
const annSync = await call("POST", "/api/announcements",
  { title: "同步公告", body: "同步內文", syncDiscord: true }, adminToken);
check("勾選同步時發 Discord", annSync.status === 201 && annSync.data.discord === true &&
  discordPosts.length === beforeDiscord + 1);

console.log("\n== 個人資料與自助改密碼 ==");
const nameRes = await call("POST", "/api/auth/profile", { name: "學員甲改名" }, stu.token);
check("學員可改自己姓名", nameRes.status === 200 && nameRes.data.profile.name === "學員甲改名");
check("空姓名被拒",
  (await call("POST", "/api/auth/profile", { name: "  " }, stu.token)).status === 400);
// 第二裝置 session
const secondLogin = await call("POST", "/api/auth/login",
  { email: "stu@test.local", password: "student-pass-123" });
check("第二裝置登入成功", secondLogin.status === 200);
check("舊密碼錯誤不可改密碼",
  (await call("POST", "/api/auth/change-password",
    { currentPassword: "wrong-pass", newPassword: "new-pass-456" }, stu.token)).status === 400);
check("新密碼與舊密碼相同被拒",
  (await call("POST", "/api/auth/change-password",
    { currentPassword: "student-pass-123", newPassword: "student-pass-123" }, stu.token)).status === 400);
check("新密碼太短被拒",
  (await call("POST", "/api/auth/change-password",
    { currentPassword: "student-pass-123", newPassword: "short" }, stu.token)).status === 400);
const changeRes = await call("POST", "/api/auth/change-password",
  { currentPassword: "student-pass-123", newPassword: "new-pass-456" }, stu.token);
check("自助改密碼成功", changeRes.status === 200 && changeRes.data.revokedSessions >= 1,
  JSON.stringify(changeRes.data));
check("改密碼後本裝置 session 仍有效",
  (await call("GET", "/api/auth/me", undefined, stu.token)).status === 200);
check("改密碼後其他裝置 session 失效",
  (await call("GET", "/api/auth/me", undefined, secondLogin.data.token)).status === 401);
check("舊密碼不可再登入",
  (await call("POST", "/api/auth/login",
    { email: "stu@test.local", password: "student-pass-123" })).status === 401);
check("新密碼可登入",
  (await call("POST", "/api/auth/login",
    { email: "stu@test.local", password: "new-pass-456" })).status === 200);
const stuInbox2 = await call("GET", "/api/notifications", undefined, stu.token);
check("改密碼收到安全通知",
  stuInbox2.data.notifications.some((n) => n.kind === "security"));

console.log("\n== 簽核/回饋/推播同步進訊息匣 ==");
const signoff = await call("POST", "/api/tracks/signoff",
  { track: "machining", lessonId: "machining-3", content: "完成加工" }, stu.token);
check("學員提交簽核", signoff.status === 201 || signoff.status === 200);
const officerInbox2 = await call("GET", "/api/notifications", undefined, officer.token);
check("幹部訊息匣收到簽核提交通知",
  officerInbox2.data.notifications.some((n) => n.kind === "signoff_submitted"));
const review = await call("POST",
  `/api/admin/signoffs/${signoff.data.submission.id}/review`,
  { decision: "approved", comment: "很好" }, officer.token);
check("幹部審核簽核", review.status === 200);
const stuInbox3 = await call("GET", "/api/notifications", undefined, stu.token);
check("學員訊息匣收到簽核結果",
  stuInbox3.data.notifications.some((n) => n.kind === "signoff_review"));

const teamAssign = await call("POST", "/api/team/assignments",
  { title: "隊伍作業一" }, officer.token);
const teamSubmit = await call("POST", "/api/team/submissions",
  { assignmentId: teamAssign.data.id || teamAssign.data.assignment?.id, profileId: stu.id, textContent: "我的繳交" },
  stu.token);
check("隊伍作業繳交", teamSubmit.status === 201 || teamSubmit.status === 200,
  JSON.stringify(teamSubmit.data));
if (teamSubmit.data.id) {
  await call("POST", `/api/team/submissions/${teamSubmit.data.id}/feedback`,
    { feedback: "做得不錯" }, officer.token);
  const stuInbox4 = await call("GET", "/api/notifications", undefined, stu.token);
  check("學員訊息匣收到作業回饋",
    stuInbox4.data.notifications.some((n) => n.kind === "assignment_feedback"));
}

check("學員不可全員推播",
  (await call("POST", "/api/push/send", { title: "x" }, stu.token)).status === 403);
const pushRes = await call("POST", "/api/push/send",
  { title: "全員通知", body: "推播內文", url: "/announcements" }, adminToken);
check("管理員推播成功並同步訊息匣",
  pushRes.status === 200 && pushRes.data.inboxCount >= 4, JSON.stringify(pushRes.data));
const stuInbox5 = await call("GET", "/api/notifications", undefined, stu.token);
check("學員訊息匣收到推播通知",
  stuInbox5.data.notifications.some((n) => n.kind === "push" && n.title === "全員通知"));

console.log("\n== 作業截止提醒與 Discord 公告進訊息匣（cron）==");
const due = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
db.prepare(
  "INSERT INTO assignments (id,title,lesson_id,description,due_date,created_by,created_at) VALUES ('due1','即將截止作業','java-1','',?,?,?)",
).run(due, officer.id, new Date().toISOString());
await worker.scheduled({ scheduledTime: Date.now() }, env);
await worker.scheduled({ scheduledTime: Date.now() }, env);
const stuInbox6 = await call("GET", "/api/notifications", undefined, stu.token);
check("截止提醒進訊息匣且重跑不重複",
  stuInbox6.data.notifications.filter((n) => n.kind === "assignment_due").length === 1);

db.prepare(
  "INSERT INTO app_settings (key,value,updated_at) VALUES ('discord_last_message_id','100',?) ON CONFLICT(key) DO UPDATE SET value='100'",
).run(new Date().toISOString());
discordMessages = [{ id: "101", content: "Discord 新公告內容", author: { bot: false } }];
await worker.scheduled({ scheduledTime: Date.now() }, env);
await worker.scheduled({ scheduledTime: Date.now() }, env);
const stuInbox7 = await call("GET", "/api/notifications", undefined, stu.token);
check("Discord 公告進訊息匣且不重複",
  stuInbox7.data.notifications.filter((n) => n.kind === "discord").length === 1);
const annAfterDiscord = await call("GET", "/api/announcements", undefined, stu.token);
check("Discord 訊息不自動變成站內公告",
  !annAfterDiscord.data.announcements.some((a) => a.body.includes("Discord 新公告內容")));

console.log("\n== 操作審計 ==");
check("學員不可查審計",
  (await call("GET", "/api/admin/audit-logs", undefined, stu.token)).status === 403);
check("幹部不可查審計",
  (await call("GET", "/api/admin/audit-logs", undefined, officer.token)).status === 403);
const audit = await call("GET", "/api/admin/audit-logs?limit=200", undefined, adminToken);
check("管理員可查審計", audit.status === 200 && audit.data.auditLogs.length > 0);
const actions = new Set(audit.data.auditLogs.map((l) => l.action));
for (const expected of [
  "team_key.view", "announcement.create", "announcement.archive",
  "announcement.delete", "account.change_password", "account.profile_update",
  "signoff.review", "push.send",
]) {
  check(`審計含 ${expected}`, actions.has(expected));
}
const auditText = JSON.stringify(audit.data);
check("審計不含加入金鑰明文", !auditText.includes(teamKey));
check("審計不含密碼", !auditText.includes("student-pass-123") && !auditText.includes("new-pass-456"));
const auditFiltered = await call("GET", "/api/admin/audit-logs?action=push.send", undefined, adminToken);
check("審計可依 action 篩選",
  auditFiltered.data.auditLogs.every((l) => l.action === "push.send") &&
  auditFiltered.data.auditLogs.length >= 1);

// 改角色 + 刪帳號審計
await call("POST", `/api/profiles/${stu2.id}/role`, { role: "admin" }, adminToken);
await call("POST", `/api/profiles/${stu2.id}/role`, { role: "student" }, adminToken);
const temp = await register("temp@test.local", "待刪帳號");
await call("DELETE", `/api/profiles/${temp.id}`, undefined, adminToken);
const audit2 = await call("GET", "/api/admin/audit-logs?limit=200", undefined, adminToken);
check("審計含改角色", audit2.data.auditLogs.some((l) => l.action === "account.role_change"));
check("審計含刪帳號且保留目標姓名",
  audit2.data.auditLogs.some((l) => l.action === "account.delete" && l.detail.targetName === "待刪帳號"));
check("刪帳號後其通知一併清除",
  db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE profile_id = ?").get(temp.id).n === 0);

console.log("\n== 資料匯出 ==");
check("學員不可匯出",
  (await call("GET", "/api/admin/export?format=json", undefined, stu.token)).status === 403);
check("幹部不可匯出",
  (await call("GET", "/api/admin/export?format=json", undefined, officer.token)).status === 403);
const exp = await call("GET", "/api/admin/export?format=json", undefined, adminToken);
check("管理員 JSON 匯出成功", exp.status === 200 && exp.data.tables.profiles.length >= 4);
const expText = JSON.stringify(exp.data);
check("匯出不含密碼 hash/salt 欄位",
  exp.data.tables.profiles.every((r) => !("password_hash" in r) && !("password_salt" in r)) &&
  !expText.includes("pbkdf2$"));
check("匯出不含加入金鑰明文", !expText.includes(teamKey));
check("匯出不含 session token", !expText.includes(adminToken));
check("匯出含公告與審計表",
  Array.isArray(exp.data.tables.announcements) && Array.isArray(exp.data.tables.audit_logs));
check("匯出行為寫入審計",
  exp.data.tables.audit_logs.some((l) => l.action === "data.export"));
const csv = await call("GET", "/api/admin/export?format=csv&dataset=profiles", undefined, adminToken);
check("CSV 匯出成功", csv.status === 200 && csv.data.content.includes("email") &&
  csv.data.filename.endsWith(".csv"));
check("CSV 不含密碼欄位", !csv.data.content.includes("password"));
check("未知 dataset 被拒",
  (await call("GET", "/api/admin/export?format=csv&dataset=sessions", undefined, adminToken)).status === 400);
// CSV injection 防護：姓名以 = 開頭
await call("POST", "/api/auth/profile", { name: "=2+2" }, stu.token);
const csv2 = await call("GET", "/api/admin/export?format=csv&dataset=profiles", undefined, adminToken);
check("CSV 公式注入防護", csv2.data.content.includes("'=2+2"));

console.log(`\n隊務補齊測試：${passed} 通過，${failed} 失敗`);
if (failures.length) console.log("失敗：", failures.join("、"));
process.exit(failed ? 1 : 0);
