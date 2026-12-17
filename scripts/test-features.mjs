// 五項功能測試（2026-12-14）：排行榜/徽章、賽季日曆、截止提醒（mock 時間）、
// 證書資格、出席率報表。用 node:sqlite 模擬 D1（全部 migrations），
// mock fetch 攔截 Discord 與 Web Push，不連正式環境。
// 用法：node scripts/test-features.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

const db = new DatabaseSync(":memory:");
for (const f of ["0001_init.sql", "0002_team.sql", "0003_oj.sql", "0004_robot_code.sql", "0007_indexes.sql", "0008_features.sql"]) {
  db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}
applyAuthMigration(db, root);

// VAPID 金鑰（測試用即時產生）
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const vapidKeys = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const vapidPrivate = b64url(await crypto.subtle.exportKey("pkcs8", vapidKeys.privateKey));
const vapidPublic = b64url(await crypto.subtle.exportKey("raw", vapidKeys.publicKey));

// mock fetch：Discord 公告 + 推播 endpoint
const discordPosts = [];
const pushPosts = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes("discord.com/api")) {
    if ((init.method || "GET") === "POST") {
      discordPosts.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "999" }), { status: 200 });
    }
    return new Response(JSON.stringify([]), { status: 200 }); // 公告輪詢：無新訊息
  }
  if (u.includes("fcm.googleapis.com")) {
    pushPosts.push(u);
    return new Response("", { status: 201 });
  }
  return realFetch(url, init);
};

const env = {
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...params) => ({
        run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
        all() { return { results: stmt.all(...params) }; },
        first() { const row = stmt.get(...params); return row === undefined ? null : row; },
      });
      return {
        bind: (...params) => bound(...params),
        run: () => bound().run(), all: () => bound().all(), first: () => bound().first(),
      };
    },
  },
  VAPID_PUBLIC_KEY: vapidPublic,
  VAPID_PRIVATE_KEY: vapidPrivate,
  DISCORD_TOKEN: "test-token",
  ANNOUNCEMENT_CHANNEL_ID: "111",
};

async function call(method, path, body, profileId = "admin1") {
  const headers = { "Content-Type": "application/json" };
  if (profileId) Object.assign(headers, authHeaders(profileId));
  const init = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

// ---- 種資料：admin、officer、學生甲（強）、學生乙（弱）、pending、停用 ----
function seedProfile(id, name, role, approval = "approved") {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at, approval_status) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, name, `${id}@example.com`, role, "2026-09-01T00:00:00.000Z", approval);
  seedSession(db, id);
}
seedProfile("admin1", "管理員", "admin");
seedProfile("officer1", "幹部丙", "student");
seedProfile("stuA", "學生甲", "student");
seedProfile("stuB", "學生乙", "student");
seedProfile("pending1", "待核准", "student", "pending");
seedProfile("disabled1", "已停用", "student");
db.prepare("INSERT INTO team_members (profile_id, student_id, team_role, updated_at) VALUES ('officer1', 'S001', 'officer', '2026-09-01T00:00:00.000Z')").run();
db.prepare("INSERT INTO team_members (profile_id, student_id, team_role, updated_at) VALUES ('stuA', 'S002', NULL, '2026-09-01T00:00:00.000Z')").run();
db.prepare("INSERT INTO account_status (profile_id, disabled, updated_at) VALUES ('disabled1', 1, '2026-09-01T00:00:00.000Z')").run();

const LESSON_IDS = ["java-1", "java-2", "java-3", "java-4", "git-1", "wpilib-2", "wpilib-3",
  "sensors-1", "sensors-3", "sensors-2", "ir-3", "command-1", "command-2", "ir-1",
  "command-3", "sensors-4", "ir-2", "wpilib-1", "git-2", "ir-4",
  "router-1", "climber-1", "vision-2", "turret-1"];
// stuA 完成全部 24 課；stuB 完成前 5 課（階段一）
for (const [pid, lessons] of [["stuA", LESSON_IDS], ["stuB", LESSON_IDS.slice(0, 5)]]) {
  for (const lid of lessons) {
    db.prepare(`INSERT INTO robot_code (profile_id, lesson_id, code, passed_code, passed, attempts, metrics, updated_at)
      VALUES (?, ?, 'code', 'code', 1, 1, NULL, '2026-12-01T00:00:00.000Z')`).run(pid, lid);
  }
}
// stuA OJ AC 10 題（+ rb-/lesson- 各 1 題不應計入）；stuB AC 1 題
for (let i = 1; i <= 10; i++) {
  db.prepare(`INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at)
    VALUES (?, 'stuA', '學生甲', ?, 'AC', 1, 1, 'x', '2026-12-01T00:00:00.000Z')`).run(`oj-a-${i}`, `oj-${i}`);
}
for (const pid of ["rb-1", "lesson-1"]) {
  db.prepare(`INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at)
    VALUES (?, 'stuA', '學生甲', ?, 'AC', 1, 1, 'x', '2026-12-01T00:00:00.000Z')`).run(`oj-x-${pid}`, pid);
}
db.prepare(`INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at)
  VALUES ('oj-b-1', 'stuB', '學生乙', 'oj-1', 'AC', 1, 1, 'x', '2026-12-01T00:00:00.000Z')`).run();

// 出席：5 個活動日（台北 12/1~12/5 上午 10:00 = UTC 02:00）
// stuA 全勤 5 天、stuB 2 天、officer1 3 天
function checkin(id, pid, day, minutes = 120) {
  const inAt = `2026-12-0${day}T02:00:00.000Z`;
  const outAt = new Date(Date.parse(inAt) + minutes * 60000).toISOString();
  db.prepare(`INSERT INTO attendance_logs (id, profile_id, check_in_at, check_out_at, duration_minutes, note, is_flagged, created_at)
    VALUES (?, ?, ?, ?, ?, '', 0, ?)`).run(id, pid, inAt, outAt, minutes, inAt);
}
for (let d = 1; d <= 5; d++) checkin(`att-a-${d}`, "stuA", d);
checkin("att-b-1", "stuB", 1); checkin("att-b-2", "stuB", 2);
for (let d = 1; d <= 3; d++) checkin(`att-o-${d}`, "officer1", d);

console.log("\n== 排行榜與徽章 ==");
{
  check("未登入 GET /api/leaderboard 回 401", (await call("GET", "/api/leaderboard", undefined, null)).status === 401);
  const r = await call("GET", "/api/leaderboard", undefined, "stuB");
  check("學員可看排行榜 200", r.status === 200 && r.data.ok === true);
  const names = r.data.entries.map((e) => e.name);
  check("排除 pending 與停用帳號", !names.includes("待核准") && !names.includes("已停用"), names.join(","));
  check("不露 email/學號/profileId", !JSON.stringify(r.data).includes("@example.com") &&
    !JSON.stringify(r.data).includes("S002") && !("profileId" in r.data.entries[0]));
  const a = r.data.entries.find((e) => e.name === "學生甲");
  const b = r.data.entries.find((e) => e.name === "學生乙");
  check("stuA 課程 24、OJ AC 10（rb/lesson 不計）、出席 5 天",
    a.completedLessons === 24 && a.ojAc === 10 && a.attendanceDays === 5, JSON.stringify(a));
  check("綜合分 = 24×10+10×5+5×2 = 300", a.score === 300, `score=${a.score}`);
  check("stuA 名次 1、stuB 綜合分 5×10+1×5+2×2=59", a.rank === 1 && b.score === 59);
  check("isMe 標記正確", b.isMe === true && a.isMe === false && r.data.me.name === "學生乙");
  for (const badge of ["stage-foundation", "stage-integration", "lessons-20", "oj-10", "attend-5", "perfect-attendance"]) {
    check(`stuA 獲得徽章 ${badge}`, a.badges.includes(badge));
  }
  check("stuA 未獲得 oj-20/attend-10", !a.badges.includes("oj-20") && !a.badges.includes("attend-10"));
  check("stuB 獲得 stage-foundation/lessons-5/oj-1，未全勤",
    b.badges.includes("stage-foundation") && b.badges.includes("lessons-5") &&
    b.badges.includes("oj-1") && !b.badges.includes("perfect-attendance") &&
    !b.badges.includes("stage-drivetrain"));
  check("badgeDefs 齊全（6 階段+5 課程+4 OJ+4 出席+全勤+五技能主線各3=35）", r.data.badgeDefs.length === 35,
    `n=${r.data.badgeDefs.length}`);
  check("totalActivityDays=5", r.data.totalActivityDays === 5);
}

console.log("\n== 證書資格 ==");
{
  check("未登入 GET /api/certificate 回 401", (await call("GET", "/api/certificate", undefined, null)).status === 401);
  const a = await call("GET", "/api/certificate", undefined, "stuA");
  check("24 課完成者 eligible 且有完成日期",
    a.data.eligible === true && a.data.completedLessons === 24 && !!a.data.completedAt && a.data.name === "學生甲");
  const b = await call("GET", "/api/certificate", undefined, "stuB");
  check("未完成者顯示還差 19 課", b.data.eligible === false && b.data.remainingLessons === 19 && b.data.completedAt === null);
}

console.log("\n== 賽季日曆 ==");
{
  const pub = await call("GET", "/api/season-calendar", undefined, null);
  check("未登入可讀賽季日曆（官網公開）且初始為空", pub.status === 200 && pub.data.teamEvents.length === 0);
  const ev = [{ id: "e1", kind: "regional", titleZh: "2027 新北區域賽", titleEn: "2027 New Taipei Regional",
    date: "2027-03-10", endDate: "2027-03-13", noteZh: "隊伍參賽", noteEn: "Team competing" }];
  check("學員 POST 賽季日曆回 403", (await call("POST", "/api/admin/season-calendar", { events: ev }, "stuA")).status === 403);
  check("幹部 POST 賽季日曆回 403（admin 限定）", (await call("POST", "/api/admin/season-calendar", { events: ev }, "officer1")).status === 403);
  check("未登入 POST 回 401", (await call("POST", "/api/admin/season-calendar", { events: ev }, null)).status === 401);
  const bad = await call("POST", "/api/admin/season-calendar",
    { events: [{ titleZh: "x", date: "2027-13-40" }] }, "admin1");
  check("不合法日期回 400", bad.status === 400);
  const bad2 = await call("POST", "/api/admin/season-calendar",
    { events: [{ titleZh: "x", date: "2027-03-10", endDate: "2027-03-01" }] }, "admin1");
  check("結束日早於開始日回 400", bad2.status === 400);
  const ok = await call("POST", "/api/admin/season-calendar", { events: ev }, "admin1");
  check("管理員儲存成功", ok.status === 200 && ok.data.teamEvents.length === 1);
  const pub2 = await call("GET", "/api/season-calendar", undefined, null);
  check("公開讀到隊伍日期", pub2.data.teamEvents[0].titleZh === "2027 新北區域賽" &&
    pub2.data.teamEvents[0].endDate === "2027-03-13");
  // 還原為空（不影響後續）
  await call("POST", "/api/admin/season-calendar", { events: [] }, "admin1");
}

console.log("\n== 出席率報表 ==");
{
  check("未登入回 401", (await call("GET", "/api/admin/attendance-report", undefined, null)).status === 401);
  check("一般學員回 403", (await call("GET", "/api/admin/attendance-report", undefined, "stuA")).status === 403);
  const r = await call("GET", "/api/admin/attendance-report?from=2026-12-01&to=2026-12-31&granularity=week",
    undefined, "officer1");
  check("幹部可看報表 200", r.status === 200 && r.data.ok === true);
  const rep = r.data.report;
  check("活動日 5、成員 4（admin/officer/甲/乙）", rep.totalActivityDays === 5 && rep.memberCount === 4,
    `days=${rep.totalActivityDays} members=${rep.memberCount}`);
  const a = rep.members.find((m) => m.name === "學生甲");
  const b = rep.members.find((m) => m.name === "學生乙");
  check("stuA 出席率 100%（5/5）、stuB 40%（2/5）", a.rate === 100 && b.rate === 40);
  check("stuA 在場 600 分鐘", a.totalMinutes === 600);
  // 全隊 = (5+2+3+0)/(5×4)=50%
  check("全隊出席率 50%", rep.teamRate === 50, `teamRate=${rep.teamRate}`);
  check("週趨勢有桶且活動日合計 5",
    rep.trend.length >= 1 && rep.trend.reduce((s, t) => s + t.activityDays, 0) === 5);
  check("定義文字存在", typeof rep.definition === "string" && rep.definition.includes("活動天數"));
  const m = await call("GET", "/api/admin/attendance-report?from=2026-12-01&to=2026-12-31&granularity=month",
    undefined, "admin1");
  check("月趨勢單桶 2026-12", m.data.report.trend.length === 1 && m.data.report.trend[0].bucket === "2026-12");
  const empty = await call("GET", "/api/admin/attendance-report?from=2026-01-01&to=2026-01-31", undefined, "admin1");
  check("無活動期間 rate 為 null 不除以零",
    empty.data.report.totalActivityDays === 0 && empty.data.report.teamRate === null &&
    empty.data.report.members.every((x) => x.rate === null));
  check("from>to 回 400",
    (await call("GET", "/api/admin/attendance-report?from=2026-12-31&to=2026-12-01", undefined, "admin1")).status === 400);
}

console.log("\n== 作業截止提醒（mock 時間）==");
{
  // 推播訂閱：stuA、stuB、officer1 各一；admin 也有（不應收到）
  async function subscribe(pid) {
    const keys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const pub = b64url(await crypto.subtle.exportKey("raw", keys.publicKey));
    const auth = b64url(crypto.getRandomValues(new Uint8Array(16)));
    db.prepare(`INSERT INTO push_subscriptions (profile_id, endpoint, p256dh, auth, created_at)
      VALUES (?, ?, ?, ?, '2026-12-01T00:00:00.000Z')`)
      .run(pid, `https://fcm.googleapis.com/fcm/send/${pid}`, pub, auth);
  }
  for (const pid of ["stuA", "stuB", "officer1", "admin1"]) await subscribe(pid);

  // 課程作業：2026-12-15 截止（純日期=台北 12/15 23:59:59）；stuA 已交
  db.prepare(`INSERT INTO assignments (id, title, lesson_id, description, due_date, created_by, created_at)
    VALUES ('hw1', '飛輪 PID 作業', 'ir-1', '', '2026-12-15', 'admin1', '2026-12-10T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO submissions (id, assignment_id, profile_id, content, score, comment, created_at)
    VALUES ('sub1', 'hw1', 'stuA', 'done', NULL, '', '2026-12-12T00:00:00.000Z')`).run();
  // 隊伍作業：ISO 截止 2026-12-15T04:00Z（台北 12:00）；無人繳交
  db.prepare(`INSERT INTO team_assignments (id, title, description, due_date, created_by, created_at)
    VALUES ('thw1', '機構圖繳交', '', '2026-12-15T04:00:00.000Z', 'admin1', '2026-12-10T00:00:00.000Z')`).run();
  // 無截止時間作業：不應提醒
  db.prepare(`INSERT INTO assignments (id, title, lesson_id, description, due_date, created_by, created_at)
    VALUES ('hw-nodue', '無期限作業', 'java-1', '', NULL, 'admin1', '2026-12-10T00:00:00.000Z')`).run();
  // 已截止作業：不應提醒
  db.prepare(`INSERT INTO team_assignments (id, title, description, due_date, created_by, created_at)
    VALUES ('thw-past', '已截止作業', '', '2026-12-01T00:00:00.000Z', 'admin1', '2026-11-01T00:00:00.000Z')`).run();

  const runCron = (iso) => worker.scheduled({ scheduledTime: Date.parse(iso) }, env);

  // 12/14 00:00Z：hw1 距截止 ~40h、thw1 距截止 28h → 都不在 24h 內，不提醒
  await runCron("2026-12-14T00:00:00.000Z");
  check("24 小時外不提醒", pushPosts.length === 0 && discordPosts.length === 0,
    `push=${pushPosts.length} discord=${discordPosts.length}`);

  // 12/14 12:00Z：thw1 距截止 16h → 24h 提醒（officer/甲/乙 3 人未交）；
  // hw1 距截止 ~27.99h → 還不提醒
  await runCron("2026-12-14T12:00:00.000Z");
  check("隊伍作業 24h 提醒推播 3 人（不含 admin）", pushPosts.length === 3 &&
    !pushPosts.some((u) => u.endsWith("/admin1")), pushPosts.join(","));
  check("Discord 彙總 1 則含未交人數不列姓名",
    discordPosts.length === 1 && discordPosts[0].content.includes("機構圖繳交") &&
    discordPosts[0].content.includes("3 人未繳交") && !discordPosts[0].content.includes("學生甲"));

  // 同時間重跑：不重複
  await runCron("2026-12-14T12:01:00.000Z");
  check("重跑 cron 不重複提醒", pushPosts.length === 3 && discordPosts.length === 1);

  // 12/15 03:30Z：thw1 距截止 30 分 → 1h 提醒再推 3 人；
  // hw1 距截止（12/15 15:59:59Z）~12.5h → 24h 提醒，未交者 officer/乙 2 人（甲已交）
  await runCron("2026-12-15T03:30:00.000Z");
  check("1h 門檻再提醒 + 課程作業 24h 只提醒未交 2 人",
    pushPosts.length === 3 + 3 + 2, `push=${pushPosts.length}`);
  check("Discord 彙總共 3 則", discordPosts.length === 3,
    discordPosts.map((d) => d.content.split("\n")[0]).join(" | "));
  const hwDiscord = discordPosts.find((d) => d.content.includes("飛輪 PID"));
  check("課程作業彙總未交 2 人", !!hwDiscord && hwDiscord.content.includes("2 人未繳交"));

  // 12/15 15:30Z：hw1 距截止 ~30 分 → 1h 提醒 2 人
  await runCron("2026-12-15T15:30:00.000Z");
  check("課程作業 1h 門檻提醒未交 2 人", pushPosts.length === 10, `push=${pushPosts.length}`);

  // 全部截止後重跑：不再提醒；無期限/已截止作業從未提醒
  await runCron("2026-12-16T00:00:00.000Z");
  check("截止後不再提醒", pushPosts.length === 10 && discordPosts.length === 4);
  const reminderRows = db.prepare("SELECT assignment_kind, assignment_id, threshold_hours, recipient_count FROM assignment_reminders ORDER BY assignment_id, threshold_hours").all();
  check("提醒紀錄 4 筆（2 作業 × 2 門檻）", reminderRows.length === 4, JSON.stringify(reminderRows));
  check("無期限與已截止作業無提醒紀錄",
    !reminderRows.some((r) => r.assignment_id === "hw-nodue" || r.assignment_id === "thw-past"));
}

console.log("\n== 前端靜態檢查 ==");
{
  const read = (f) => readFileSync(join(root, f), "utf8");
  const app = read("src/App.tsx");
  const guardStart = app.indexOf("<Route element={<ProtectedRoute />}>");
  check("/leaderboard 與 /attendance-report 在登入守衛內",
    app.indexOf('path="/leaderboard"') > guardStart &&
    app.indexOf('path="/attendance-report"') > guardStart);
  const cert = read("src/components/certificate-card.tsx");
  check("證書 Canvas 1080×1350 + 下載/分享",
    cert.includes("CERT_WIDTH = 1080") && cert.includes("CERT_HEIGHT = 1350") &&
    cert.includes("toBlob") && cert.includes("navigator"));
  check("LearnIndex 有證書入口", read("src/pages/learn/LearnIndex.tsx").includes("CertificateCard"));
  check("排行榜頁可切換單項排行", read("src/pages/Leaderboard.tsx").includes("SORT_TABS"));
  const lbPage = read("src/pages/Leaderboard.tsx");
  check("排行榜前三名獎牌旁有數字名次＋sr-only 第 N 名（不只靠 emoji）",
    lbPage.includes("MEDALS[rank - 1]") && lbPage.includes("第 {rank} 名"));
  check("我的徽章已獲得/尚未獲得有文字（不只靠透明度與 ✓）",
    lbPage.includes('earned ? "已獲得" : "尚未獲得"'));
  check("表格徽章說明不只放 title（sr-only 同步）",
    lbPage.includes('<span className="sr-only">：{def.description}</span>'));
  const season = read("src/lib/season.ts");
  check("官方日期含 FIRST 來源與 2027 Kickoff",
    season.includes("firstinspires.org/programs/calendar") && season.includes("2027-01-09T12:00:00-05:00"));
  const site = read("src/pages/public/OfficialSite.tsx");
  check("官網倒數區塊 + 未設定文案",
    site.includes('id="season-calendar"') && site.includes("日期公布後更新") &&
    site.includes("SeasonCountdown"));
  const admin = read("src/pages/admin/TeachingAdmin.tsx");
  check("教學管理有徽章總覽與賽季日曆分頁",
    admin.includes("BadgesAdmin") && admin.includes("SeasonCalendarAdmin"));
  check("出席率頁有 CSV 匯出與定義註明",
    read("src/pages/AttendanceReport.tsx").includes("attendanceCsv") &&
    read("src/lib/features-api.ts").includes("﻿"));
  const attReport = read("src/pages/AttendanceReport.tsx");
  check("出席率快速期間為 radiogroup 且標示目前區間（自訂區間全未選）",
    attReport.includes('role="radiogroup" aria-label="快速期間" onKeyDown={radioGroupKeyDown}') &&
    attReport.includes("aria-checked={activePresetIndex === pIdx}") &&
    attReport.includes("activePresetIndex >= 0 ? activePresetIndex : null"));
  check("出席率重新查詢時舊報表有 aria-busy＋sr-only 狀態播報",
    attReport.includes('aria-busy={loading}') &&
    attReport.includes("出席率報表查詢中，以下仍是上一次查詢結果。"));
}

globalThis.fetch = realFetch;
console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) { console.log("失敗項目：", failures.join("；")); process.exit(1); }
