// 繪圖/加工主線後端測試（任務 F）：track_progress 進度讀寫（passed 不倒退）、
// 幹部簽核全流程（提交→待審→核准寫進度 passed；退回附評語；重複提交更新 pending）、
// 權限 401/403 與只能讀自己、通知（幹部推播+Discord／學員推播）失敗不擋、
// 三主線總覽、排行榜/徽章納入三主線完成數。
// 用 node:sqlite 模擬 D1（全部 migrations 含 0009），mock fetch 攔截 Discord 與
// Web Push，不連正式環境。用法：node scripts/test-tracks-api.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

const db = new DatabaseSync(":memory:");
for (const f of ["0001_init.sql", "0002_team.sql", "0003_oj.sql", "0004_robot_code.sql",
                 "0007_indexes.sql", "0008_features.sql", "0009_tracks.sql"]) {
  db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}
applyAuthMigration(db, root);

// VAPID 金鑰（測試用即時產生）
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const vapidKeys = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const vapidPrivate = b64url(await crypto.subtle.exportKey("pkcs8", vapidKeys.privateKey));
const vapidPublic = b64url(await crypto.subtle.exportKey("raw", vapidKeys.publicKey));

// mock fetch：Discord 公告 + 推播 endpoint；可切換失敗模式驗證「通知失敗不擋」。
const discordPosts = [];
const pushPosts = [];
let discordFail = false, pushFail = false;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes("discord.com/api")) {
    if (discordFail) throw new Error("mock discord down");
    if ((init.method || "GET") === "POST") {
      discordPosts.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "999" }), { status: 200 });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  }
  if (u.includes("fcm.googleapis.com")) {
    if (pushFail) throw new Error("mock push down");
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

const now = new Date().toISOString();
function seedProfile(id, name, role) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, name, `${id}@test.local`, role, now);
  seedSession(db, id);
}
seedProfile("u1", "學員一", "student");
seedProfile("u2", "學員二", "student");
seedProfile("o1", "幹部", "student");
seedProfile("a1", "管理者", "admin");
db.prepare("INSERT INTO team_members (profile_id, student_id, avatar_url, team_role, updated_at) VALUES ('o1', NULL, NULL, 'officer', ?)")
  .run(now);

// 推播訂閱：幹部、管理者、學員一各一台（驗證通知對象篩選）。
async function seedPush(profileId) {
  const keys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const pub = b64url(await crypto.subtle.exportKey("raw", keys.publicKey));
  const auth = b64url(crypto.getRandomValues(new Uint8Array(16)));
  db.prepare("INSERT INTO push_subscriptions (profile_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(profileId, `https://fcm.googleapis.com/fcm/send/${profileId}`, pub, auth, now);
}
await seedPush("o1");
await seedPush("a1");
await seedPush("u1");

async function call(method, path, body, profileId) {
  const init = { method, headers: { "Content-Type": "application/json",
    ...(profileId ? authHeaders(profileId) : {}) } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { /* noop */ }
  return { status: res.status, data };
}

console.log("\n== 未登入 401 ==");
{
  for (const [method, path, body] of [
    ["GET", "/api/tracks/progress"], ["PUT", "/api/tracks/progress", {}],
    ["POST", "/api/tracks/signoff", {}], ["GET", "/api/tracks/signoff/mine"],
    ["GET", "/api/admin/signoffs"], ["POST", "/api/admin/signoffs/x/review", {}],
    ["GET", "/api/admin/tracks-overview"],
  ]) {
    const r = await call(method, path, body);
    check(`未登入 ${method} ${path} 401`, r.status === 401, `status=${r.status}`);
  }
}

console.log("\n== 進度驗證與讀寫 ==");
{
  for (const [name, body] of [
    ["track 非 fusion/machining", { track: "programming", lessonId: "programming-1", passed: true }],
    ["lessonId 前綴與 track 不符", { track: "fusion", lessonId: "machining-1", passed: true }],
    ["lessonId 無前綴", { track: "fusion", lessonId: "sketch", passed: true }],
    ["lessonId 過長", { track: "fusion", lessonId: "fusion-" + "a".repeat(64), passed: true }],
    ["lessonId 含空白", { track: "fusion", lessonId: "fusion-a b", passed: true }],
    ["passed 非布林", { track: "fusion", lessonId: "fusion-sketch", passed: "yes" }],
    ["metrics 非物件", { track: "fusion", lessonId: "fusion-sketch", passed: true, metrics: [1] }],
    ["metrics 過大", { track: "fusion", lessonId: "fusion-sketch", passed: true, metrics: { x: "y".repeat(5000) } }],
  ]) {
    const r = await call("PUT", "/api/tracks/progress", body, "u1");
    check(`PUT progress ${name} 400`, r.status === 400, `status=${r.status}`);
  }

  const empty = await call("GET", "/api/tracks/progress", undefined, "u1");
  check("初始進度為空、三主線彙總齊全",
    empty.status === 200 && empty.data.records.length === 0 &&
    empty.data.summary.fusion.passed === 0 && empty.data.summary.machining.passed === 0 &&
    empty.data.programming.completedLessons === 0 &&
    empty.data.programming.totalLessons === 20 &&
    empty.data.programming.currentLessonId === "java-1");

  const att = await call("PUT", "/api/tracks/progress",
    { track: "fusion", lessonId: "fusion-sketch", passed: false, metrics: { score: 40 } }, "u1");
  check("第一次嘗試 attempted、attempts=1",
    att.status === 200 && att.data.record.status === "attempted" &&
    att.data.record.passed === false && att.data.record.attempts === 1 &&
    att.data.record.metrics.score === 40);
  const pass = await call("PUT", "/api/tracks/progress",
    { track: "fusion", lessonId: "fusion-sketch", passed: true, metrics: { score: 100 } }, "u1");
  check("通過後 passed、attempts=2",
    pass.data.record.status === "passed" && pass.data.record.attempts === 2);
  const retry = await call("PUT", "/api/tracks/progress",
    { track: "fusion", lessonId: "fusion-sketch", passed: false }, "u1");
  check("之後失敗 passed 不倒退、attempts=3、metrics 保留",
    retry.data.record.status === "passed" && retry.data.record.attempts === 3 &&
    retry.data.record.metrics.score === 100);

  // 程式主線彙總：種一課 robot_code passed。
  db.prepare(`INSERT INTO robot_code (profile_id, lesson_id, code, passed_code, passed, attempts, metrics, updated_at)
              VALUES ('u1', 'java-1', 'x', 'x', 1, 1, NULL, ?)`).run(now);
  // 學員二 machining 通過一課，驗證隔離。
  await call("PUT", "/api/tracks/progress",
    { track: "machining", lessonId: "machining-safety", passed: true }, "u2");

  const mine = await call("GET", "/api/tracks/progress", undefined, "u1");
  check("GET 自己進度：fusion passed=1、machining=0、程式完成 1 課",
    mine.data.summary.fusion.passed === 1 &&
    mine.data.summary.fusion.passedLessonIds.includes("fusion-sketch") &&
    mine.data.summary.machining.passed === 0 &&
    mine.data.programming.completedLessons === 1 &&
    mine.data.programming.currentLessonId === "java-2");
  const other = await call("GET", "/api/tracks/progress", undefined, "u2");
  check("學員二只讀到自己（machining passed=1、無 fusion 紀錄）",
    other.data.summary.machining.passed === 1 && other.data.records.length === 1 &&
    other.data.records[0].lessonId === "machining-safety");
}

console.log("\n== 簽核提交驗證與通知 ==");
let bracketId;
{
  for (const [name, body] of [
    ["content 與 fileUrl 皆空", { track: "fusion", lessonId: "fusion-bracket", content: "  " }],
    ["fileUrl 非 https", { track: "fusion", lessonId: "fusion-bracket", content: "x", fileUrl: "http://example.com/a.stl" }],
    ["fileUrl javascript:", { track: "fusion", lessonId: "fusion-bracket", content: "x", fileUrl: "javascript:alert(1)" }],
    ["content 過長", { track: "fusion", lessonId: "fusion-bracket", content: "x".repeat(5001) }],
    ["fileName 過長", { track: "fusion", lessonId: "fusion-bracket", content: "x", fileName: "x".repeat(256) }],
    ["lessonId 前綴不符", { track: "machining", lessonId: "fusion-bracket", content: "x" }],
  ]) {
    const r = await call("POST", "/api/tracks/signoff", body, "u1");
    check(`POST signoff ${name} 400`, r.status === 400, `status=${r.status}`);
  }

  const discordBefore = discordPosts.length, pushBefore = pushPosts.length;
  const sub = await call("POST", "/api/tracks/signoff", {
    track: "fusion", lessonId: "fusion-bracket",
    content: "支架建模完成，附 STEP 檔。",
    fileUrl: "https://drive.google.com/file/d/abc/view", fileName: "bracket.step",
  }, "u1");
  bracketId = sub.data?.submission?.id;
  check("提交成功 201 pending、updated=false",
    sub.status === 201 && sub.data.submission.status === "pending" &&
    sub.data.updated === false && !!bracketId);
  check("通知幹部：推播送達 officer+admin 共 2 台、Discord 已發",
    sub.data.notified.push.sent === 2 && sub.data.notified.discord === true &&
    pushPosts.length === pushBefore + 2 && discordPosts.length === discordBefore + 1 &&
    discordPosts.at(-1).content.includes("學員一") &&
    discordPosts.at(-1).content.includes("fusion-bracket"),
    JSON.stringify(sub.data.notified));

  const resub = await call("POST", "/api/tracks/signoff", {
    track: "fusion", lessonId: "fusion-bracket", content: "補上工程圖說明。",
  }, "u1");
  check("重複提交更新同一筆 pending（200、updated=true、同 id、內容更新）",
    resub.status === 200 && resub.data.updated === true &&
    resub.data.submission.id === bracketId &&
    resub.data.submission.content === "補上工程圖說明。" &&
    resub.data.submission.fileUrl === null);
  const mineList = await call("GET", "/api/tracks/signoff/mine", undefined, "u1");
  check("我的提交只有 1 筆（未重複新增）",
    mineList.data.submissions.length === 1 && mineList.data.submissions[0].id === bracketId);
  const otherMine = await call("GET", "/api/tracks/signoff/mine", undefined, "u2");
  check("學員二的提交清單為空（只能讀自己）", otherMine.data.submissions.length === 0);

  // DB 層不變量：同課第二筆 pending 直接 INSERT 應撞 partial unique index。
  let dupBlocked = false;
  try {
    db.prepare(`INSERT INTO signoff_submissions (id, profile_id, track, lesson_id, content, status, created_at)
                VALUES ('dup', 'u1', 'fusion', 'fusion-bracket', 'x', 'pending', ?)`).run(now);
  } catch { dupBlocked = true; }
  check("partial unique index 擋同課第二筆 pending", dupBlocked);
}

console.log("\n== 待簽核清單與審核權限 ==");
{
  const studentList = await call("GET", "/api/admin/signoffs", undefined, "u1");
  check("學員讀待簽核清單 403", studentList.status === 403);
  const studentReview = await call("POST", `/api/admin/signoffs/${bracketId}/review`,
    { decision: "approved" }, "u1");
  check("學員審核 403", studentReview.status === 403);
  const studentOverview = await call("GET", "/api/admin/tracks-overview", undefined, "u1");
  check("學員讀三主線總覽 403", studentOverview.status === 403);

  const list = await call("GET", "/api/admin/signoffs?status=pending", undefined, "o1");
  check("幹部待簽核清單含該筆、附學員姓名、pendingCount=1",
    list.status === 200 && list.data.submissions.length === 1 &&
    list.data.submissions[0].id === bracketId &&
    list.data.submissions[0].profileName === "學員一" &&
    list.data.pendingCount === 1);
  const badStatus = await call("GET", "/api/admin/signoffs?status=bogus", undefined, "o1");
  check("status 參數不合法 400", badStatus.status === 400);
}

console.log("\n== 審核核准 → 進度 passed ==");
{
  const badDecision = await call("POST", `/api/admin/signoffs/${bracketId}/review`,
    { decision: "maybe" }, "o1");
  check("decision 不合法 400", badDecision.status === 400);
  const notFound = await call("POST", "/api/admin/signoffs/nope/review",
    { decision: "approved" }, "o1");
  check("審核不存在的提交 404", notFound.status === 404);

  const pushBefore = pushPosts.length;
  const review = await call("POST", `/api/admin/signoffs/${bracketId}/review`,
    { decision: "approved", comment: "尺寸正確，做得好。" }, "o1");
  check("核准成功：status=approved、reviewer/評語/reviewedAt 齊全",
    review.status === 200 && review.data.submission.status === "approved" &&
    review.data.submission.reviewerId === "o1" &&
    review.data.submission.comment === "尺寸正確，做得好。" &&
    !!review.data.submission.reviewedAt);
  check("通知學員推播送達 1 台",
    review.data.notified.push.sent === 1 && pushPosts.length === pushBefore + 1 &&
    pushPosts.at(-1).endsWith("/u1"));

  const prog = await call("GET", "/api/tracks/progress", undefined, "u1");
  const bracket = prog.data.records.find((r) => r.lessonId === "fusion-bracket");
  check("核准寫進度 passed（fusion passed=2）",
    bracket?.status === "passed" && prog.data.summary.fusion.passed === 2);
  const mineList = await call("GET", "/api/tracks/signoff/mine", undefined, "u1");
  check("我的提交顯示核准與評語",
    mineList.data.submissions[0].status === "approved" &&
    mineList.data.submissions[0].comment === "尺寸正確，做得好。");

  const again = await call("POST", `/api/admin/signoffs/${bracketId}/review`,
    { decision: "approved" }, "a1");
  check("重複審核已核准提交 409", again.status === 409);
  const pending = await call("GET", "/api/admin/signoffs", undefined, "a1");
  check("待簽核清單已空、pendingCount=0",
    pending.data.submissions.length === 0 && pending.data.pendingCount === 0);
}

console.log("\n== 退回附評語 → 重新提交 → 核准 ==");
{
  const sub = await call("POST", "/api/tracks/signoff",
    { track: "machining", lessonId: "machining-lathe", content: "車削練習照片。" }, "u1");
  const latheId = sub.data.submission.id;
  check("加工簽核提交 201", sub.status === 201 && sub.data.submission.status === "pending");

  const noComment = await call("POST", `/api/admin/signoffs/${latheId}/review`,
    { decision: "rejected" }, "o1");
  check("退回未附評語 400", noComment.status === 400);

  const rejected = await call("POST", `/api/admin/signoffs/${latheId}/review`,
    { decision: "rejected", comment: "照片看不清刻度，請補拍。" }, "o1");
  check("退回成功附評語",
    rejected.status === 200 && rejected.data.submission.status === "rejected" &&
    rejected.data.submission.comment === "照片看不清刻度，請補拍。");
  const prog = await call("GET", "/api/tracks/progress", undefined, "u1");
  check("退回不寫 passed（machining passed 仍 0）",
    prog.data.summary.machining.passed === 0 &&
    !prog.data.records.some((r) => r.lessonId === "machining-lathe" && r.passed));

  const resub = await call("POST", "/api/tracks/signoff",
    { track: "machining", lessonId: "machining-lathe", content: "補拍刻度特寫。" }, "u1");
  check("退回後重新提交為新一筆 pending（201、新 id）",
    resub.status === 201 && resub.data.updated === false &&
    resub.data.submission.id !== latheId && resub.data.submission.status === "pending");

  const approve = await call("POST", `/api/admin/signoffs/${resub.data.submission.id}/review`,
    { decision: "approved" }, "a1");
  check("管理者核准重新提交", approve.status === 200 &&
    approve.data.submission.status === "approved" &&
    approve.data.submission.reviewerId === "a1");
  const prog2 = await call("GET", "/api/tracks/progress", undefined, "u1");
  check("machining 進度 passed=1", prog2.data.summary.machining.passed === 1);

  const rejectedList = await call("GET", "/api/admin/signoffs?status=rejected", undefined, "o1");
  check("?status=rejected 只回退回紀錄",
    rejectedList.data.submissions.length === 1 &&
    rejectedList.data.submissions[0].id === latheId);
}

console.log("\n== 通知失敗不擋提交/審核 ==");
{
  discordFail = true; pushFail = true;
  const sub = await call("POST", "/api/tracks/signoff",
    { track: "fusion", lessonId: "fusion-shaft", content: "軸件建模。" }, "u2");
  check("Discord+推播全掛時提交仍 201 pending",
    sub.status === 201 && sub.data.submission.status === "pending" &&
    sub.data.notified.discord === false &&
    sub.data.notified.push.sent === 0 && sub.data.notified.push.failed >= 1,
    JSON.stringify(sub.data.notified));
  const review = await call("POST", `/api/admin/signoffs/${sub.data.submission.id}/review`,
    { decision: "approved" }, "o1");
  check("推播掛時審核仍成功、進度照寫",
    review.status === 200 && review.data.submission.status === "approved" &&
    review.data.notified.push.sent === 0);
  discordFail = false; pushFail = false;
  const prog = await call("GET", "/api/tracks/progress", undefined, "u2");
  check("學員二 fusion-shaft 已 passed",
    prog.data.records.some((r) => r.lessonId === "fusion-shaft" && r.passed));
}

console.log("\n== 三主線總覽 ==");
{
  // 留一筆 pending 驗證總覽待簽核數。
  await call("POST", "/api/tracks/signoff",
    { track: "machining", lessonId: "machining-drill", content: "鑽孔練習。" }, "u2");
  for (const [label, pid] of [["officer", "o1"], ["admin", "a1"]]) {
    const ov = await call("GET", "/api/admin/tracks-overview", undefined, pid);
    const u1 = ov.data?.students?.find((s) => s.profileId === "u1");
    const u2 = ov.data?.students?.find((s) => s.profileId === "u2");
    check(`${label} 總覽：u1 程式1/繪圖2/加工1、u2 待簽核1、總待簽核1`,
      ov.status === 200 && ov.data.programmingTotalLessons === 20 &&
      u1?.programming.completedLessons === 1 && u1?.fusion.passed === 2 &&
      u1?.machining.passed === 1 && u1?.pendingSignoffs === 0 &&
      u2?.pendingSignoffs === 1 && ov.data.pendingSignoffs === 1 &&
      typeof u1?.lastActivity === "string",
      JSON.stringify({ u1, pending: ov.data?.pendingSignoffs }));
  }
}

console.log("\n== 排行榜/徽章納入三主線 ==");
{
  const lb = await call("GET", "/api/leaderboard", undefined, "u1");
  const me = lb.data?.me;
  // u1：程式1 + 繪圖2 + 加工1 = 4 課 ×10 = 40（無 OJ/出席）。
  check("u1 fusionPassed=2、machiningPassed=1、綜合分含三主線 =40",
    lb.status === 200 && me?.fusionPassed === 2 && me?.machiningPassed === 1 &&
    me?.completedLessons === 1 && me?.score === 40, JSON.stringify(me));
  check("徽章含 fusion-1/machining-1、未含 fusion-5",
    me?.badges.includes("fusion-1") && me?.badges.includes("machining-1") &&
    !me?.badges.includes("fusion-5"));
  check("badgeDefs 24 個（原 18 + 繪圖/加工各 3）、scoring 註明三主線",
    lb.data.badgeDefs.length === 24 && lb.data.scoring.includes("三主線"),
    `n=${lb.data.badgeDefs.length}`);
}

globalThis.fetch = realFetch;
console.log(`\ntracks API 測試：${passed} 通過，${failed} 失敗`);
process.exit(failed ? 1 : 0);
