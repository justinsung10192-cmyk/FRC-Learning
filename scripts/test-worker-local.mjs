// FRC 後端端到端測試：直接呼叫 worker/src/index.js 的 fetch，
// 用 node:sqlite 模擬 D1（同一份 migrations/0001_init.sql 建表），
// 驗證壓力／邊緣／資安修補：CORS 收緊、欄位驗證、404 檢查、
// 設定不被空請求洗掉、重複 id 回 409、錯誤不洩漏內部細節。
// 整併版：本機測試不連正式 D1、不碰 Drive／推播服務（無憑證時預期回 503）。
// 用法：node scripts/test-worker-local.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, authHeaders, seedSession } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration = readFileSync(join(root, "migrations/0001_init.sql"), "utf8")
  + "\n" + readFileSync(join(root, "migrations/0002_team.sql"), "utf8")
  + "\n" + readFileSync(join(root, "migrations/0007_indexes.sql"), "utf8");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

// ---- 模擬 D1：prepare().bind().run()/all()/first() ----
const db = new DatabaseSync(":memory:");
db.exec(migration);
applyAuthMigration(db, root);
const env = {
  DB: {
    // D1 的 prepare 同時支援直接 .run()/.all()/.first()（無參數語句）
    // 以及 .bind(...).run()/.all()/.first()，兩種都要模擬。
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...params) => ({
        run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
        all() { return { results: stmt.all(...params) }; },
        first() { const row = stmt.get(...params); return row === undefined ? null : row; }
      });
      return {
        bind: (...params) => bound(...params),
        run: () => bound().run(),
        all: () => bound().all(),
        first: () => bound().first()
      };
    }
  }
};

// 種入已驗證帳號（u1 admin、u2 student）與 session；call 預設帶 u1 token，
// headers.Authorization 明確給 null 時不帶（測未登入）。
function seedProfile(id, name, email, role) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, name, email, role, new Date().toISOString());
  seedSession(db, id);
}
seedProfile("u1", "第一人", "a@example.com", "admin");
seedProfile("u2", "學生甲", "s@example.com", "student");

async function call(method, path, body, headers = {}) {
  const merged = { "Content-Type": "application/json", ...headers };
  if (!("Authorization" in headers)) merged.Authorization = "Bearer test-token-u1";
  if (merged.Authorization === null) delete merged.Authorization;
  const init = { method, headers: merged };
  if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
  const req = new Request("https://test.local" + path, init);
  const res = await worker.fetch(req, env);
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data, headers: res.headers };
}
const settings = () => Object.fromEntries(db.prepare("SELECT key, value FROM settings").all().map((r) => [r.key, r.value]));
const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;

console.log("\n== CORS 收緊 ==");
{
  const r = await call("GET", "/api/profiles", undefined, { Origin: "https://evil.example" });
  check("惡意 Origin 下 GET 仍正常回 200", r.status === 200 && r.data.ok === true, `status=${r.status}`);
  check("惡意 Origin 不回 *", r.headers.get("access-control-allow-origin") === "https://frc-learning.pages.dev", r.headers.get("access-control-allow-origin"));
  const r2 = await call("GET", "/api/profiles", undefined, { Origin: "https://frc-learning.pages.dev" });
  check("正式網域 Origin 正常回應", r2.headers.get("access-control-allow-origin") === "https://frc-learning.pages.dev");
  const r3 = await call("GET", "/api/profiles", undefined, { Origin: "https://x.frc-learning.pages.dev" });
  check("Pages 預覽子網域 Origin 允許", r3.headers.get("access-control-allow-origin") === "https://x.frc-learning.pages.dev");
  const pre = await call("OPTIONS", "/api/profiles", undefined, { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" });
  check("預覽 preflight 不回 *", pre.status === 204 && pre.headers.get("access-control-allow-origin") === "https://frc-learning.pages.dev");
}

console.log("\n== 設定 POST：空請求不再洗掉全部設定 ==");
{
  const before = settings();
  const r = await call("POST", "/api/settings", {});
  check("空物件 {} 回 400", r.status === 400, JSON.stringify(r.data));
  check("空請求後設定完全不變", JSON.stringify(settings()) === JSON.stringify(before));
  const r2 = await call("POST", "/api/settings", { maxRpm: "6000" });
  check("只給 maxRpm 回 200", r2.status === 200);
  check("只改 maxRpm，其他 4 項保留", settings().maxRpm === "6000" && settings().wpilibVersion === before.wpilibVersion && settings().javaVersion === before.javaVersion && settings().wheelDiameterMeters === before.wheelDiameterMeters && settings().gearRatio === before.gearRatio);
  await call("POST", "/api/settings", { maxRpm: "5000" });
  check("還原 maxRpm 後回 5000", settings().maxRpm === "5000");
  check("maxRpm 非數字回 400", (await call("POST", "/api/settings", { maxRpm: "abc" })).status === 400);
  check("maxRpm 超出範圍回 400", (await call("POST", "/api/settings", { maxRpm: 99999 })).status === 400);
  check("版本空白回 400", (await call("POST", "/api/settings", { wpilibVersion: "" })).status === 400);
  check("版本超長回 400", (await call("POST", "/api/settings", { wpilibVersion: "x".repeat(51) })).status === 400);
  check("只有未知欄位回 400", (await call("POST", "/api/settings", { unknownKey: "x" })).status === 400);
  check("無效 JSON 回 400", (await call("POST", "/api/settings", "{oops")).status === 400);
}

console.log("\n== 帳號：舊免密碼建立已移除（註冊流程見 test-auth）==");
{
  check("未登入 POST /api/profiles 回 401", (await call("POST", "/api/profiles", { id: "u9", name: "X", email: "x@example.com" }, { Authorization: null })).status === 401);
  check("已登入 POST /api/profiles 回 404（端點已移除）", (await call("POST", "/api/profiles", { id: "u9", name: "X", email: "x@example.com" })).status === 404);
  const list = await call("GET", "/api/profiles");
  check("帳號列表含 u1 admin、u2 student", list.status === 200 && list.data.profiles.length === 2 && list.data.profiles[0].role === "admin" && list.data.profiles[1].role === "student");
}

console.log("\n== 作業與繳交：存在檢查與長度上限 ==");
{
  const r = await call("POST", "/api/assignments", { id: "a1", title: "作業一", lessonId: "java-1" });
  check("建立作業回 201", r.status === 201);
  check("標題 201 字回 400", (await call("POST", "/api/assignments", { id: "a2", title: "題".repeat(201), lessonId: "java-1" })).status === 400);
  check("繳交到不存在的作業回 404", (await call("POST", "/api/submissions", { id: "s1", assignmentId: "nope", profileId: "u2", content: "code" }, { "Authorization": "Bearer test-token-u2" })).status === 404);
  check("代他人繳交回 403", (await call("POST", "/api/submissions", { id: "s1", assignmentId: "a1", profileId: "ghost", content: "code" }, { "Authorization": "Bearer test-token-u2" })).status === 403);
  check("繳交內容 20001 字回 400", (await call("POST", "/api/submissions", { id: "s1", assignmentId: "a1", profileId: "u2", content: "x".repeat(20001) }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("繳交不存在資料後無孤兒列", count("submissions") === 0);
  const ok = await call("POST", "/api/submissions", { id: "s1", assignmentId: "a1", profileId: "u2", content: "我的程式碼" }, { "Authorization": "Bearer test-token-u2" });
  check("正常繳交回 201", ok.status === 201);
}

console.log("\n== 進度與檢查紀錄：帳號存在檢查 ==");
{
  check("代他人寫進度回 403", (await call("POST", "/api/progress", { lessonId: "java-1", profileId: "ghost", completed: true }, { "Authorization": "Bearer test-token-u2" })).status === 403);
  check("進度寫入後無孤兒列", count("lesson_progress") === 0);
  const ok = await call("POST", "/api/progress", { lessonId: "java-1", profileId: "u2", quizScore: 80 }, { "Authorization": "Bearer test-token-u2" });
  check("正常送測驗回 200", ok.status === 200);
  // completed 一旦完成不倒退、quiz_score 保留最高分（stale 前端/重試低分不覆寫）
  await call("POST", "/api/progress", { lessonId: "java-1", profileId: "u2", completed: true }, authHeaders("u2"));
  await call("POST", "/api/progress", { lessonId: "java-1", profileId: "u2", completed: false, quizScore: 40 }, authHeaders("u2"));
  const progRow = db.prepare("SELECT completed, quiz_score FROM lesson_progress WHERE profile_id = 'u2' AND lesson_id = 'java-1'").get();
  check("completed=false 與低分不倒退（completed=1、quiz_score=80）",
    progRow.completed === 1 && progRow.quiz_score === 80,
    `completed=${progRow.completed} quiz=${progRow.quiz_score}`);
  check("測驗分數 150 回 400", (await call("POST", "/api/progress", { lessonId: "java-1", profileId: "u2", quizScore: 150 }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("POST /api/attempts 已移除回 404", (await call("POST", "/api/attempts", { id: "t1", lessonId: "java-1", profileId: "u2", passed: 2, total: 3 })).status === 404);
  check("attempts 移除後無寫入", count("code_attempts") === 0);
}

console.log("\n== role 與 grade：不存在的 id 回 404（端到端） ==");
{
  check("role 無 token 回 401", (await call("POST", "/api/profiles/u2/role", { role: "admin" }, { Authorization: null })).status === 401);
  check("role 假 token 回 401", (await call("POST", "/api/profiles/u2/role", { role: "admin" }, { "Authorization": "Bearer test-token-ghost" })).status === 401);
  check("role 目標不存在回 404", (await call("POST", "/api/profiles/ghost/role", { role: "admin" }, { "Authorization": "Bearer test-token-u1" })).status === 404);
  check("role 錯誤訊息不洩漏內部資訊", (await call("POST", "/api/profiles/ghost/role", { role: "admin" }, { "Authorization": "Bearer test-token-u1" })).data.error === "找不到這個帳號。");
  check("最後一位管理者降級回 400", (await call("POST", "/api/profiles/u1/role", { role: "student" }, { "Authorization": "Bearer test-token-u1" })).status === 400);
  check("grade 不存在回 404", (await call("POST", "/api/submissions/ghost/grade", { score: 90 })).status === 404);
  check("grade 分數 150 回 400", (await call("POST", "/api/submissions/s1/grade", { score: 150 })).status === 400);
  const g = await call("POST", "/api/submissions/s1/grade", { score: 90, comment: "很好" });
  check("正常批改回 200", g.status === 200);
}

console.log("\n== 通用邊緣：未知路徑、錯方法、無效 JSON ==");
{
  check("未知路徑回 404", (await call("GET", "/api/nope")).status === 404);
  check("DELETE 回 404", (await call("DELETE", "/api/profiles")).status === 404);
  check("PUT 回 404", (await call("PUT", "/api/progress", {})).status === 404);
  check("health 正常", (await call("GET", "/api/health")).status === 200);
  const dup = await call("POST", "/api/assignments", { id: "a1", title: "重複作業", lessonId: "java-1" });
  check("重複 id 錯誤訊息為通用文字、不含資料庫細節", dup.status === 409 && dup.data.error === "資料已存在，請勿重複建立。");
  check("錯誤回應不含堆疊或資料庫關鍵字", !/stack|D1_ERROR|SQLITE|constraint/i.test(JSON.stringify(dup.data)));
}

console.log("\n== 整併版：隊員／角色／停用／刪除／授權碼 ==");
{
  const r = await call("GET", "/api/team/members");
  check("隊員列表含 u1、u2", r.status === 200 && r.data.members.length === 2 && r.data.members[0].role === "admin");
  check("隊員列表含計數", r.data.members[0].stats && typeof r.data.members[0].stats.attendance === "number");
  seedProfile("u3", "幹部甲", "officer@example.com", "student");
  check("建立第三個帳號 u3", count("profiles") === 3);
  check("非管理者設幹部回 403", (await call("POST", "/api/team/members/u3/role", { teamRole: "officer" }, { "Authorization": "Bearer test-token-u2" })).status === 403);
  check("管理者設 u3 為幹部回 200", (await call("POST", "/api/team/members/u3/role", { teamRole: "officer" }, { "Authorization": "Bearer test-token-u1" })).status === 200);
  const m2 = await call("GET", "/api/team/members");
  check("列表顯示 u3 team_role=officer", m2.data.members.find((m) => m.id === "u3").team_role === "officer");
  check("設幹部目標不存在回 404", (await call("POST", "/api/team/members/ghost/role", { teamRole: "officer" }, { "Authorization": "Bearer test-token-u1" })).status === 404);
  check("本人設學號回 200", (await call("POST", "/api/team/members/u2/student-id", { studentId: "7526001", avatarUrl: "https://example.com/a.png" }, { "Authorization": "Bearer test-token-u2" })).status === 200);
  const m3 = await call("GET", "/api/team/members");
  check("列表顯示 u2 學號", m3.data.members.find((m) => m.id === "u2").student_id === "7526001");
  check("非本人非管理者設學號回 403", (await call("POST", "/api/team/members/u2/student-id", { studentId: "x" }, { "Authorization": "Bearer test-token-u3" })).status === 403);
  check("學號超長回 400", (await call("POST", "/api/team/members/u2/student-id", { studentId: "x".repeat(65) }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("停用 u3 回 200", (await call("POST", "/api/profiles/u3/disable", { disabled: true }, { "Authorization": "Bearer test-token-u1" })).status === 200);
  const m4 = await call("GET", "/api/team/members");
  check("列表顯示 u3 已停用", m4.data.members.find((m) => m.id === "u3").disabled === true);
  check("恢復 u3 回 200", (await call("POST", "/api/profiles/u3/disable", { disabled: false }, { "Authorization": "Bearer test-token-u1" })).status === 200);
  check("停用目標不存在回 404", (await call("POST", "/api/profiles/ghost/disable", { disabled: true }, { "Authorization": "Bearer test-token-u1" })).status === 404);
  check("非管理者停用回 403", (await call("POST", "/api/profiles/u3/disable", { disabled: true }, { "Authorization": "Bearer test-token-u2" })).status === 403);
  check("刪最後一位管理者回 400", (await call("DELETE", "/api/profiles/u1", undefined, { "Authorization": "Bearer test-token-u1" })).status === 400);
  check("未設授權碼時 redeem 回 400", (await call("POST", "/api/admin/redeem", { profileId: "u2", code: "test-admin-code" }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("app-settings 空請求回 400", (await call("POST", "/api/app-settings", {}, { "Authorization": "Bearer test-token-u1" })).status === 400);
  check("app-settings 未知 key 回 400", (await call("POST", "/api/app-settings", { nope: "x" }, { "Authorization": "Bearer test-token-u1" })).status === 400);
  check("github_repo 格式錯誤回 400", (await call("POST", "/api/app-settings", { github_repo: "not-a-repo" }, { "Authorization": "Bearer test-token-u1" })).status === 400);
  check("非管理者寫 app-settings 回 403", (await call("POST", "/api/app-settings", { github_repo: "a/b" }, { "Authorization": "Bearer test-token-u2" })).status === 403);
  check("admin_code 短於 12 字回 400", (await call("POST", "/api/app-settings", { admin_code: "short-code" }, { "Authorization": "Bearer test-token-u1" })).status === 400);
  check("管理者寫入授權碼回 200", (await call("POST", "/api/app-settings", { admin_code: "test-admin-code", github_repo: "justinsung10192-cmyk/7526s-online-home" }, { "Authorization": "Bearer test-token-u1" })).status === 200);
  db.prepare("INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('internal_secret', 'should-not-leak', ?)").run(new Date().toISOString());
  const s = await call("GET", "/api/app-settings");
  check("GET app-settings 白名單：回 github_repo、admin_code 遮罩、不露其他 key",
    s.status === 200 && s.data.settings.github_repo === "justinsung10192-cmyk/7526s-online-home" &&
    s.data.settings.admin_code === "" && !("internal_secret" in s.data.settings) &&
    !JSON.stringify(s.data).includes("should-not-leak"));
  check("錯誤授權碼 redeem 回 400", (await call("POST", "/api/admin/redeem", { profileId: "u2", code: "wrong" }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("正確授權碼 redeem 回 200", (await call("POST", "/api/admin/redeem", { profileId: "u2", code: "test-admin-code" }, { "Authorization": "Bearer test-token-u2" })).status === 200);
  const m5 = await call("GET", "/api/team/members");
  check("redeem 後 u2 變 admin", m5.data.members.find((m) => m.id === "u2").role === "admin");
  // redeem 限流：u3 連續錯 5 次後，即使正確碼也回 429 且角色不變。
  let redeemStatuses = [];
  for (let i = 0; i < 5; i++) {
    redeemStatuses.push((await call("POST", "/api/admin/redeem", { code: "wrong-" + i }, { "Authorization": "Bearer test-token-u3" })).status);
  }
  check("redeem 錯 5 次皆回 400", redeemStatuses.every((x) => x === 400), redeemStatuses.join(","));
  check("redeem 鎖定後正確碼回 429", (await call("POST", "/api/admin/redeem", { code: "test-admin-code" }, { "Authorization": "Bearer test-token-u3" })).status === 429);
  check("redeem 鎖定者角色未變", db.prepare("SELECT role FROM profiles WHERE id = 'u3'").get().role === "student");
  seedProfile("u4", "待刪", "del@example.com", "student");
  check("建立 u4", count("profiles") === 4);
  check("刪除 u4 回 200", (await call("DELETE", "/api/profiles/u4", undefined, { "Authorization": "Bearer test-token-u1" })).status === 200);
  check("刪除不存在帳號回 404", (await call("DELETE", "/api/profiles/ghost", undefined, { "Authorization": "Bearer test-token-u1" })).status === 404);
  seedProfile("u5", "學生乙", "s2@example.com", "student");
  check("建立一般學生 u5", count("profiles") === 4);
}

console.log("\n== 整併版：簽到 → 簽退 → duration、重複簽到拒絕 ==");
let attId;
{
  const r = await call("POST", "/api/attendance", { profileId: "u2", note: "到場" }, { "Authorization": "Bearer test-token-u2" });
  check("簽到回 201", r.status === 201 && r.data.id, JSON.stringify(r.data));
  attId = r.data.id;
  check("重複簽到回 400", (await call("POST", "/api/attendance", { profileId: "u2" }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("為不存在的帳號簽到回 404", (await call("POST", "/api/attendance", { profileId: "ghost" }, { "Authorization": "Bearer test-token-u1" })).status === 404);
  check("幫別人簽到（非幹部）回 403", (await call("POST", "/api/attendance", { profileId: "u2" }, { "Authorization": "Bearer test-token-u5" })).status === 403);
  const list = await call("GET", "/api/attendance?profileId=u2");
  check("查詢本人簽到有 1 筆、未簽退", list.status === 200 && list.data.attendance.length === 1 && list.data.attendance[0].check_out_at === null);
  check("幹部代簽 u5 回 201", (await call("POST", "/api/attendance", { profileId: "u5", note: "幹部代簽" }, { "Authorization": "Bearer test-token-u3" })).status === 201);
  const co = await call("POST", `/api/attendance/${attId}/checkout`, {}, { "Authorization": "Bearer test-token-u2" });
  check("簽退回 200 且 duration 至少 1 分鐘", co.status === 200 && co.data.duration_minutes >= 1, JSON.stringify(co.data));
  const row = db.prepare("SELECT duration_minutes, check_out_at FROM attendance_logs WHERE id = ?").get(attId);
  check("duration 已寫入資料庫", row.duration_minutes >= 1 && row.check_out_at !== null);
  check("重複簽退回 400", (await call("POST", `/api/attendance/${attId}/checkout`, {}, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("簽退不存在紀錄回 404", (await call("POST", "/api/attendance/ghost/checkout", {}, { "Authorization": "Bearer test-token-u1" })).status === 404);
  check("幹部 flag 回 200 且標記為 true", (await call("POST", `/api/attendance/${attId}/flag`, {}, { "Authorization": "Bearer test-token-u3" })).data.is_flagged === true);
  check("一般學生 flag 回 403", (await call("POST", `/api/attendance/${attId}/flag`, {}, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("flag 不存在紀錄回 404", (await call("POST", "/api/attendance/ghost/flag", {}, { "Authorization": "Bearer test-token-u1" })).status === 404);
}

console.log("\n== 整併版：集會 建立 → 讀取 → 更新 → 刪除 ==");
let meetingId;
{
  const r = await call("POST", "/api/meetings", { title: "週會", meetingDate: "2026-12-12", category: "例會", attendees: ["學生甲"], contentMarkdown: "# 紀錄", actionItems: [{ id: "t1", text: "做功課", done: false }] }, { "Authorization": "Bearer test-token-u3" });
  check("建立集會回 201", r.status === 201 && r.data.id, JSON.stringify(r.data));
  meetingId = r.data.id;
  const list = await call("GET", "/api/meetings");
  check("讀取集會含新建一筆、attendees 為陣列", list.data.meetings.some((m) => m.id === meetingId && Array.isArray(m.attendees) && m.attendees[0] === "學生甲"));
  check("他人更新集會回 403", (await call("PUT", `/api/meetings/${meetingId}`, { title: "竄改" }, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("建立者更新集會回 200", (await call("PUT", `/api/meetings/${meetingId}`, { title: "週會（更新）" }, { "Authorization": "Bearer test-token-u3" })).status === 200);
  const list2 = await call("GET", "/api/meetings");
  check("更新後標題已改", list2.data.meetings.find((m) => m.id === meetingId).title === "週會（更新）");
  check("更新不存在集會回 404", (await call("PUT", "/api/meetings/ghost", { title: "x" }, { "Authorization": "Bearer test-token-u1" })).status === 404);
  check("他人刪除集會回 403", (await call("DELETE", `/api/meetings/${meetingId}`, undefined, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("建立者刪除集會回 200", (await call("DELETE", `/api/meetings/${meetingId}`, undefined, { "Authorization": "Bearer test-token-u3" })).status === 200);
  const list3 = await call("GET", "/api/meetings");
  check("刪除後集會消失", !list3.data.meetings.some((m) => m.id === meetingId));
  check("刪除不存在集會回 404", (await call("DELETE", "/api/meetings/ghost", undefined, { "Authorization": "Bearer test-token-u1" })).status === 404);
}

console.log("\n== 整併版：提案 建立 → 投票 toggle → 留言 → 狀態；討論串 ==");
let ideaId, threadId;
{
  const r = await call("POST", "/api/ideas", { title: "新點子", tags: ["程式"] }, { "Authorization": "Bearer test-token-u2" });
  check("建立提案回 201", r.status === 201 && r.data.id, JSON.stringify(r.data));
  ideaId = r.data.id;
  const list = await call("GET", "/api/ideas", undefined, { "Authorization": "Bearer test-token-u2" });
  check("提案初始 0 票、本人未投", list.data.ideas.find((i) => i.id === ideaId).upvotes_count === 0 && list.data.ideas.find((i) => i.id === ideaId).votedByMe === false);
  const v1 = await call("POST", `/api/ideas/${ideaId}/vote`, {}, { "Authorization": "Bearer test-token-u2" });
  check("投票後 1 票、voted=true", v1.status === 200 && v1.data.voted === true && v1.data.upvotes === 1);
  const v2 = await call("POST", `/api/ideas/${ideaId}/vote`, {}, { "Authorization": "Bearer test-token-u2" });
  check("再投一次取消、0 票、voted=false", v2.status === 200 && v2.data.voted === false && v2.data.upvotes === 0);
  check("投不存在的提案回 404", (await call("POST", "/api/ideas/ghost/vote", {}, { "Authorization": "Bearer test-token-u2" })).status === 404);
  check("提案留言回 201", (await call("POST", `/api/ideas/${ideaId}/comments`, { content: "好主意" }, { "Authorization": "Bearer test-token-u5" })).status === 201);
  const comments = await call("GET", `/api/ideas/${ideaId}/comments`);
  check("讀取提案留言有 1 則", comments.data.comments.length === 1 && comments.data.comments[0].content === "好主意");
  check("讀取不存在提案的留言回 404", (await call("GET", "/api/ideas/ghost/comments")).status === 404);
  check("一般學生改狀態回 403", (await call("POST", `/api/ideas/${ideaId}/status`, { status: "discussing" }, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("狀態值錯誤回 400", (await call("POST", `/api/ideas/${ideaId}/status`, { status: "nope" }, { "Authorization": "Bearer test-token-u3" })).status === 400);
  check("幹部改狀態回 200", (await call("POST", `/api/ideas/${ideaId}/status`, { status: "discussing" }, { "Authorization": "Bearer test-token-u3" })).status === 200);
  const t = await call("POST", "/api/discussions", { title: "討論主題", content: "大家怎麼看？" }, { "Authorization": "Bearer test-token-u2" });
  check("建立討論串回 201", t.status === 201 && t.data.id);
  threadId = t.data.id;
  check("討論串留言回 201", (await call("POST", `/api/discussions/${threadId}/comments`, { content: "我覺得可以" }, { "Authorization": "Bearer test-token-u5" })).status === 201);
  const dc = await call("GET", `/api/discussions/${threadId}/comments`);
  check("讀取討論串留言有 1 則", dc.data.comments.length === 1);
  check("留言到不存在討論串回 404", (await call("POST", "/api/discussions/ghost/comments", { content: "x" }, { "Authorization": "Bearer test-token-u2" })).status === 404);
}

console.log("\n== 整併版：白板 建立 → 更新 scene_data → 刪除 ==");
let boardId;
{
  const r = await call("POST", "/api/whiteboards", { title: "我的白板", boardType: "personal", sceneData: { notes: [] } }, { "Authorization": "Bearer test-token-u2" });
  check("建立白板回 201", r.status === 201 && r.data.id, JSON.stringify(r.data));
  boardId = r.data.id;
  const mine = await call("GET", "/api/whiteboards", undefined, { "Authorization": "Bearer test-token-u2" });
  check("本人看得到自己的私人白板", mine.data.whiteboards.some((w) => w.id === boardId));
  seedProfile("u9wb", "學生乙", "s9wb@example.com", "student");
  const pub = await call("GET", "/api/whiteboards", undefined, authHeaders("u9wb"));
  check("非擁有者學員看不到他人私人白板", !pub.data.whiteboards.some((w) => w.id === boardId));
  const adminList = await call("GET", "/api/whiteboards");
  const redactedBoard = adminList.data.whiteboards.find((w) => w.id === boardId);
  check("管理員見他人個人白板中繼資料但內容遮罩",
    !!redactedBoard && redactedBoard.scene_redacted === 1 && redactedBoard.scene_data.notes.length === 0);
  check("他人更新白板回 403", (await call("PUT", `/api/whiteboards/${boardId}`, { sceneData: { notes: [{ id: "n1", x: 1, y: 2, text: "hi" }] } }, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("擁有者更新 scene_data 回 200", (await call("PUT", `/api/whiteboards/${boardId}`, { sceneData: { notes: [{ id: "n1", x: 10, y: 20, w: 100, h: 100, text: "便利貼", color: "yellow" }] } }, { "Authorization": "Bearer test-token-u2" })).status === 200);
  const after = await call("GET", "/api/whiteboards", undefined, { "Authorization": "Bearer test-token-u2" });
  check("scene_data 已更新為 1 張便利貼", after.data.whiteboards.find((w) => w.id === boardId).scene_data.notes.length === 1);
  // 畫布筆觸：與便條共存於 scene_data，PUT 後 GET 要完整還原
  const drawing = {
    version: 1, width: 1600, height: 1000,
    strokes: [
      { id: "s1", tool: "pen", color: "#1f2937", size: 4, opacity: 1, points: [[10, 10], [50.5, 60.5], [120, 30]] },
      { id: "s2", tool: "highlighter", color: "#eab308", size: 16, opacity: 0.35, points: [[0, 100], [300, 100]] },
      { id: "s3", tool: "rect", color: "#ef4444", size: 4, opacity: 1, points: [[200, 200], [500, 420]] },
      { id: "s4", tool: "eraser", color: "#1f2937", size: 12, opacity: 1, points: [[40, 40], [80, 80]] }
    ]
  };
  check("擁有者存畫布筆觸回 200", (await call("PUT", `/api/whiteboards/${boardId}`, { sceneData: { notes: [{ id: "n1", x: 10, y: 20, w: 100, h: 100, text: "便利貼", color: "yellow" }], drawing } }, { "Authorization": "Bearer test-token-u2" })).status === 200);
  const afterDraw = await call("GET", "/api/whiteboards", undefined, { "Authorization": "Bearer test-token-u2" });
  const savedScene = afterDraw.data.whiteboards.find((w) => w.id === boardId).scene_data;
  check("畫布筆觸完整還原（4 筆、便條保留）",
    savedScene.drawing.strokes.length === 4 &&
    savedScene.drawing.strokes[0].tool === "pen" &&
    savedScene.drawing.strokes[1].opacity === 0.35 &&
    savedScene.drawing.strokes[2].points[1][0] === 500 &&
    savedScene.notes.length === 1);
  check("他人存畫布筆觸回 403", (await call("PUT", `/api/whiteboards/${boardId}`, { sceneData: { notes: [], drawing } }, { "Authorization": "Bearer test-token-u5" })).status === 403);
  // scene_data 大小上限（1.5MB）：PUT 與 POST 超限都回 400，且不覆寫既有內容
  const oversized = { notes: [], drawing: { version: 1, width: 1600, height: 1000, strokes: [], pad: "x".repeat(1_600_000) } };
  check("PUT 超大 scene_data 回 400", (await call("PUT", `/api/whiteboards/${boardId}`, { sceneData: oversized }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("POST 超大 scene_data 回 400", (await call("POST", "/api/whiteboards", { title: "超大白板", boardType: "personal", sceneData: oversized }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  const afterOversized = await call("GET", "/api/whiteboards", undefined, { "Authorization": "Bearer test-token-u2" });
  check("超限請求未覆寫既有畫布", afterOversized.data.whiteboards.find((w) => w.id === boardId).scene_data.drawing.strokes.length === 4);
  check("更新不存在白板回 404", (await call("PUT", "/api/whiteboards/ghost", { title: "x" }, { "Authorization": "Bearer test-token-u1" })).status === 404);
  check("他人刪除白板回 403", (await call("DELETE", `/api/whiteboards/${boardId}`, undefined, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("擁有者刪除白板回 200", (await call("DELETE", `/api/whiteboards/${boardId}`, undefined, { "Authorization": "Bearer test-token-u2" })).status === 200);
}

console.log("\n== 整併版：課程檔案 metadata；隊伍作業 建立 → 繳交 → 幹部回饋 ==");
let teamAssignmentId, teamSubmissionId;
{
  const c = await call("POST", "/api/courses", { title: "錄影課程", description: "說明", category: "程式設計", driveFileId: "drive-123", fileName: "a.mp4", fileType: "video/mp4", fileSize: 12345 }, { "Authorization": "Bearer test-token-u3" });
  check("建立課程 metadata 回 201", c.status === 201 && c.data.id);
  const cl = await call("GET", "/api/courses");
  check("課程列表含新建課程", cl.data.courses.some((x) => x.id === c.data.id && x.drive_file_id === "drive-123"));
  check("一般學生刪課程回 403", (await call("DELETE", `/api/courses/${c.data.id}`, undefined, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("管理者刪課程回 200", (await call("DELETE", `/api/courses/${c.data.id}`, undefined, { "Authorization": "Bearer test-token-u1" })).status === 200);
  check("刪不存在課程回 404", (await call("DELETE", "/api/courses/ghost", undefined, { "Authorization": "Bearer test-token-u1" })).status === 404);
  check("一般學生出隊伍作業回 403", (await call("POST", "/api/team/assignments", { title: "作業" }, { "Authorization": "Bearer test-token-u5" })).status === 403);
  const a = await call("POST", "/api/team/assignments", { title: "隊伍作業一", description: "請繳交", dueDate: "2026-12-20", allowGithub: true, allowImage: true, allowText: true }, { "Authorization": "Bearer test-token-u3" });
  check("幹部出隊伍作業回 201", a.status === 201 && a.data.id, JSON.stringify(a.data));
  teamAssignmentId = a.data.id;
  const al = await call("GET", "/api/team/assignments");
  check("隊伍作業列表含新建作業", al.data.assignments.some((x) => x.id === teamAssignmentId));
  check("繳交到不存在的隊伍作業回 404", (await call("POST", "/api/team/submissions", { assignmentId: "ghost", profileId: "u2", textContent: "x" }, { "Authorization": "Bearer test-token-u2" })).status === 404);
  const s1 = await call("POST", "/api/team/submissions", { assignmentId: teamAssignmentId, profileId: "u2", textContent: "我的繳交", githubUrl: "https://github.com/x/y", githubBranch: "main" }, { "Authorization": "Bearer test-token-u2" });
  check("繳交隊伍作業回 201", s1.status === 201 && s1.data.id, JSON.stringify(s1.data));
  teamSubmissionId = s1.data.id;
  const s2 = await call("POST", "/api/team/submissions", { assignmentId: teamAssignmentId, profileId: "u2", textContent: "更新版繳交" }, { "Authorization": "Bearer test-token-u2" });
  check("同一人重繳更新同一筆（200、同 id）", s2.status === 200 && s2.data.id === teamSubmissionId);
  const sl = await call("GET", `/api/team/submissions?assignmentId=${teamAssignmentId}`);
  check("依作業查詢繳交只有 1 筆且內容已更新", sl.data.submissions.length === 1 && sl.data.submissions[0].text_content === "更新版繳交");
  check("一般學生寫回饋回 403", (await call("POST", `/api/team/submissions/${teamSubmissionId}/feedback`, { feedback: "好" }, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("幹部寫回饋回 200", (await call("POST", `/api/team/submissions/${teamSubmissionId}/feedback`, { feedback: "寫得很好" }, { "Authorization": "Bearer test-token-u3" })).status === 200);
  const sl2 = await call("GET", `/api/team/submissions?assignmentId=${teamAssignmentId}`);
  check("回饋已寫入", sl2.data.submissions[0].officer_feedback === "寫得很好");
  check("回饋到不存在的繳交回 404", (await call("POST", "/api/team/submissions/ghost/feedback", { feedback: "x" }, { "Authorization": "Bearer test-token-u1" })).status === 404);
}

console.log("\n== 整併版：推播訂閱 upsert、public-key、send 無金鑰回 503 ==");
{
  const pk = await call("GET", "/api/push/public-key");
  check("public-key 不需驗證、無金鑰回 null", pk.status === 200 && pk.data.publicKey === null);
  const ep = "https://fcm.googleapis.com/fcm/send/abc123";
  const p256dh = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64url");
  const authKey = Buffer.alloc(16, 2).toString("base64url");
  const authKey2 = Buffer.alloc(16, 3).toString("base64url");
  check("建立推播訂閱回 200", (await call("POST", "/api/push/subscriptions", { profileId: "u2", endpoint: ep, p256dh, auth: authKey }, { "Authorization": "Bearer test-token-u2" })).status === 200);
  check("重複訂閱 upsert 不新增（仍 1 筆）", (await call("POST", "/api/push/subscriptions", { profileId: "u2", endpoint: ep, p256dh, auth: authKey2 }, { "Authorization": "Bearer test-token-u2" })).status === 200 && count("push_subscriptions") === 1);
  check("Mozilla 推播 endpoint 允許", (await call("POST", "/api/push/subscriptions", { profileId: "u2", endpoint: "https://updates.push.services.mozilla.com/wpush/v2/abc", p256dh, auth: authKey }, { "Authorization": "Bearer test-token-u2" })).status === 200);
  check("刪除 Mozilla 訂閱", (await call("DELETE", "/api/push/subscriptions", { profileId: "u2", endpoint: "https://updates.push.services.mozilla.com/wpush/v2/abc" }, { "Authorization": "Bearer test-token-u2" })).status === 200 && count("push_subscriptions") === 1);
  check("非白名單 endpoint 回 400", (await call("POST", "/api/push/subscriptions", { profileId: "u2", endpoint: "https://example.com/push/abc", p256dh, auth: authKey }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("http endpoint 回 400", (await call("POST", "/api/push/subscriptions", { profileId: "u2", endpoint: "http://fcm.googleapis.com/fcm/send/abc", p256dh, auth: authKey }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("偽裝子網域 endpoint 回 400", (await call("POST", "/api/push/subscriptions", { profileId: "u2", endpoint: "https://fcm.googleapis.com.evil.example/push", p256dh, auth: authKey }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("p256dh 長度錯誤回 400", (await call("POST", "/api/push/subscriptions", { profileId: "u2", endpoint: ep, p256dh: "p256dh-value", auth: authKey }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("auth 太短回 400", (await call("POST", "/api/push/subscriptions", { profileId: "u2", endpoint: ep, p256dh, auth: Buffer.alloc(8, 2).toString("base64url") }, { "Authorization": "Bearer test-token-u2" })).status === 400);
  check("代他人建推播訂閱回 403", (await call("POST", "/api/push/subscriptions", { profileId: "ghost", endpoint: ep, p256dh, auth: authKey }, { "Authorization": "Bearer test-token-u2" })).status === 403);
  // 2026-12-14 行為變更：無 VAPID 時推播送不出，但通知仍寫入站內訊息匣，
  // 回 200 + pushConfigured:false（舊行為回 503 且通知遺失）。
  {
    const r = await call("POST", "/api/push/send", { title: "公告", body: "內容" }, { "Authorization": "Bearer test-token-u1" });
    check("無 VAPID 金鑰時 send 仍進訊息匣並標示 pushConfigured:false",
      r.status === 200 && r.data.pushConfigured === false && r.data.sent === 0);
  }
  check("一般學生 send 回 403", (await call("POST", "/api/push/send", { title: "公告" }, { "Authorization": "Bearer test-token-u5" })).status === 403);
  check("刪除推播訂閱回 200", (await call("DELETE", "/api/push/subscriptions", { profileId: "u2", endpoint: ep }, { "Authorization": "Bearer test-token-u2" })).status === 200);
  check("刪除後訂閱歸零", count("push_subscriptions") === 0);
}

console.log("\n== 整併版：Drive 上傳／bot-ingest 無憑證回 503、無 secret 回 401 ==");
async function callForm(method, path, form, headers = {}) {
  const req = new Request("https://test.local" + path, { method, headers: { ...headers }, body: form });
  const res = await worker.fetch(req, env);
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}
{
  const form = new FormData();
  form.append("file", new File(["hello"], "test.txt", { type: "text/plain" }));
  check("舊 multipart /api/drive/upload 已移除回 404", (await callForm("POST", "/api/drive/upload", form, { "Authorization": "Bearer test-token-u2" })).status === 404);
  check("無 Drive 憑證時刪檔回 503", (await call("DELETE", "/api/drive/abc123", undefined, { "Authorization": "Bearer test-token-u1" })).status === 503);
  check("一般學生刪 Drive 檔回 403", (await call("DELETE", "/api/drive/abc123", undefined, { "Authorization": "Bearer test-token-u5" })).status === 403);
  const form2 = new FormData();
  form2.append("title", "錄音");
  form2.append("file", new File(["audio"], "rec.webm", { type: "audio/webm" }));
  check("bot-ingest 無 secret 回 401", (await callForm("POST", "/api/bot-ingest", form2)).status === 401);
  env.BOT_SECRET = "test-secret";
  const form3 = new FormData();
  form3.append("title", "錄音");
  form3.append("file", new File(["audio"], "rec.webm", { type: "audio/webm" }));
  check("bot-ingest 有 secret 但無 Drive 憑證回 503", (await callForm("POST", "/api/bot-ingest", form3, { "X-Bot-Secret": "test-secret" })).status === 503);
  const form4 = new FormData();
  form4.append("title", "錄音");
  check("bot-ingest 有 secret 但缺檔案回 400", (await callForm("POST", "/api/bot-ingest", form4, { "X-Bot-Secret": "test-secret" })).status === 400);
  const form5 = new FormData();
  form5.append("title", "超大錄音");
  form5.append("file", new File([new Uint8Array(100 * 1024 * 1024 + 1)], "big.webm", { type: "audio/webm" }));
  check("bot-ingest 檔案超過 100MB 回 413", (await callForm("POST", "/api/bot-ingest", form5, { "X-Bot-Secret": "test-secret" })).status === 413);
}

console.log("\n== 整併版：Drive resumable upload-session／finalize（mock Google Drive） ==");
{
  const validSession = { fileName: "影片.mp4", fileType: "video/mp4", fileSize: 3 * 1024 * 1024 * 1024 };
  // 權限：未登入／不存在帳號
  check("upload-session 無身份回 401", (await call("POST", "/api/drive/upload-session", validSession, { Authorization: null })).status === 401);
  check("upload-session 假 token 回 401", (await call("POST", "/api/drive/upload-session", validSession, { "Authorization": "Bearer test-token-ghost" })).status === 401);
  check("finalize 無身份回 401", (await call("POST", "/api/drive/finalize", { fileId: "drivefile123456" }, { Authorization: null })).status === 401);
  // 驗證失敗（一般學生 u5 也可呼叫 requireCaller，驗證應先擋下）
  const asStudent = { "Authorization": "Bearer test-token-u5" };
  check("upload-session 缺檔名回 400", (await call("POST", "/api/drive/upload-session", { fileSize: 10 }, asStudent)).status === 400);
  check("upload-session 檔名 501 字回 400", (await call("POST", "/api/drive/upload-session", { ...validSession, fileName: "名".repeat(501) }, asStudent)).status === 400);
  check("upload-session fileSize 0 回 400", (await call("POST", "/api/drive/upload-session", { ...validSession, fileSize: 0 }, asStudent)).status === 400);
  check("upload-session fileSize 負數回 400", (await call("POST", "/api/drive/upload-session", { ...validSession, fileSize: -5 }, asStudent)).status === 400);
  check("upload-session fileSize 非整數回 400", (await call("POST", "/api/drive/upload-session", { ...validSession, fileSize: 1.5 }, asStudent)).status === 400);
  check("upload-session fileSize 字串回 400", (await call("POST", "/api/drive/upload-session", { ...validSession, fileSize: "123" }, asStudent)).status === 400);
  const tooBig = await call("POST", "/api/drive/upload-session", { ...validSession, fileSize: 21 * 1024 * 1024 * 1024 }, asStudent);
  check("upload-session 超過 20 GB 回 400 並說明上限", tooBig.status === 400 && tooBig.data.error.includes("20 GB"), JSON.stringify(tooBig.data));
  check("upload-session fileType 格式錯誤回 400", (await call("POST", "/api/drive/upload-session", { ...validSession, fileType: "notmime" }, asStudent)).status === 400);
  check("finalize fileId 太短回 400", (await call("POST", "/api/drive/finalize", { fileId: "x" }, asStudent)).status === 400);
  check("finalize fileId 含非法字元回 400", (await call("POST", "/api/drive/finalize", { fileId: "bad id!../etc" }, asStudent)).status === 400);
  // 未設定憑證：合法請求回 503 且訊息正確
  const noCredSession = await call("POST", "/api/drive/upload-session", validSession, asStudent);
  check("無憑證 upload-session 回 503", noCredSession.status === 503 && noCredSession.data.error === "檔案上傳服務尚未設定，請稍後再試。", JSON.stringify(noCredSession.data));
  const noCredFinalize = await call("POST", "/api/drive/finalize", { fileId: "drivefile123456" }, asStudent);
  check("無憑證 finalize 回 503", noCredFinalize.status === 503 && noCredFinalize.data.error === "檔案上傳服務尚未設定，請稍後再試。");

  // 設定假憑證並 mock Google Drive（token／session 建立／權限／metadata）
  env.GOOGLE_CLIENT_ID = "test-client";
  env.GOOGLE_CLIENT_SECRET = "test-secret";
  env.GOOGLE_REFRESH_TOKEN = "test-refresh";
  env.GOOGLE_DRIVE_FOLDER_ID = "folder-123";
  const realFetch = globalThis.fetch;
  const googleCalls = [];
  let sessionMode = "ok";
  globalThis.fetch = async (url, init = {}) => {
    googleCalls.push({ url: String(url), init });
    if (String(url).startsWith("https://oauth2.googleapis.com/token")) {
      return Response.json({ access_token: "fake-token" });
    }
    if (String(url).includes("uploadType=resumable")) {
      if (sessionMode === "fail") return new Response("google error", { status: 500 });
      return new Response(null, {
        status: 200,
        headers: { Location: "https://www.googleapis.com/upload/drive/v3/files?upload_id=SESSION123" },
      });
    }
    if (String(url).includes("/permissions")) return Response.json({ id: "perm1" });
    if (String(url).startsWith("https://www.googleapis.com/drive/v3/files/")) {
      if (String(url).includes("missingfile123")) return Response.json({ error: { code: 404 } }, { status: 404 });
      const fid = String(url).split("/files/")[1].split("?")[0];
      const base = { id: fid, name: "影片.mp4", mimeType: "video/mp4", size: "3221225472",
        webViewLink: `https://drive.google.com/file/d/${fid}/view`,
        createdTime: new Date().toISOString(), parents: ["folder-123"], trashed: false };
      if (fid === "oldfile1234567") return Response.json({ ...base, createdTime: new Date(Date.now() - 30 * 86400000).toISOString() });
      if (fid === "wrongparent123") return Response.json({ ...base, parents: ["someone-elses-folder"] });
      if (fid !== "drivefile123456" && fid !== "referencedfile1") return Response.json(base);
      return Response.json({
        id: "drivefile123456",
        name: "影片.mp4",
        mimeType: "video/mp4",
        size: "3221225472",
        webViewLink: "https://drive.google.com/file/d/drivefile123456/view",
        createdTime: new Date().toISOString(), parents: ["folder-123"], trashed: false,
      });
    }
    throw new Error("unexpected fetch: " + url);
  };
  try {
    const ok = await call("POST", "/api/drive/upload-session", validSession, asStudent);
    check("upload-session 成功回 sessionUrl", ok.status === 200 && ok.data.sessionUrl === "https://www.googleapis.com/upload/drive/v3/files?upload_id=SESSION123", JSON.stringify(ok.data));
    const initCall = googleCalls.find((c) => c.url.includes("uploadType=resumable"));
    check("session 建立帶 supportsAllDrives", initCall.url.includes("supportsAllDrives=true"));
    check("session 建立帶 Origin（正式網域，讓 Google Drive 回 CORS）", initCall.init.headers.Origin === "https://frc-learning.pages.dev", initCall.init.headers.Origin);
    check("session 建立帶 X-Upload-Content-Length（3GB）", initCall.init.headers["X-Upload-Content-Length"] === String(3 * 1024 * 1024 * 1024));
    check("session 建立帶 X-Upload-Content-Type", initCall.init.headers["X-Upload-Content-Type"] === "video/mp4");
    check("session 建立帶 Authorization", initCall.init.headers.Authorization === "Bearer fake-token");
    const metadata = JSON.parse(initCall.init.body);
    check("session metadata 帶 name／mimeType／parents", metadata.name === "影片.mp4" && metadata.mimeType === "video/mp4" && JSON.stringify(metadata.parents) === JSON.stringify(["folder-123"]), JSON.stringify(metadata));

    const preview = await call("POST", "/api/drive/upload-session", validSession, { ...asStudent, Origin: "https://abc.frc-learning.pages.dev" });
    const previewCall = googleCalls.filter((c) => c.url.includes("uploadType=resumable")).at(-1);
    check("預覽子網域 Origin 會轉給 Google Drive", preview.status === 200 && previewCall.init.headers.Origin === "https://abc.frc-learning.pages.dev");

    const evil = await call("POST", "/api/drive/upload-session", validSession, { ...asStudent, Origin: "https://evil.example" });
    const evilCall = googleCalls.filter((c) => c.url.includes("uploadType=resumable")).at(-1);
    check("惡意 Origin 不轉給 Google Drive（改用正式網域）", evil.status === 200 && evilCall.init.headers.Origin === "https://frc-learning.pages.dev");

    sessionMode = "fail";
    const failedSession = await call("POST", "/api/drive/upload-session", validSession, asStudent);
    check("Google Drive 建立 session 失敗回 500 中文訊息、不洩漏細節",
      failedSession.status === 500 && failedSession.data.error === "建立上傳工作階段失敗，請稍後再試。", JSON.stringify(failedSession.data));
    sessionMode = "ok";

    const fin = await call("POST", "/api/drive/finalize", { fileId: "drivefile123456" }, asStudent);
    check("finalize 成功回與舊上傳相同形狀",
      fin.status === 200 && fin.data.id === "drivefile123456" && fin.data.name === "影片.mp4" &&
      fin.data.mimeType === "video/mp4" && fin.data.size === "3221225472" &&
      fin.data.downloadUrl === "https://drive.google.com/uc?export=download&id=drivefile123456" &&
      fin.data.previewUrl === "https://drive.google.com/file/d/drivefile123456/preview" &&
      fin.data.thumbnailUrl === "https://drive.google.com/thumbnail?id=drivefile123456&sz=w2000",
      JSON.stringify(fin.data));
    const permCall = googleCalls.find((c) => c.url.includes("/permissions"));
    check("finalize 有設 anyone-reader 權限",
      !!permCall && JSON.parse(permCall.init.body).role === "reader" && JSON.parse(permCall.init.body).type === "anyone");
    check("finalize 不存在的檔案回 404", (await call("POST", "/api/drive/finalize", { fileId: "missingfile123" }, asStudent)).status === 404);
    // finalize 歸屬／新近驗證：舊檔、非上傳資料夾、已被引用者皆拒絕且不設權限。
    const permCount = () => googleCalls.filter((c) => c.url.includes("/permissions")).length;
    const permsBefore = permCount();
    check("finalize 30 天前舊檔回 403", (await call("POST", "/api/drive/finalize", { fileId: "oldfile1234567" }, asStudent)).status === 403);
    check("finalize 非上傳資料夾檔案回 403", (await call("POST", "/api/drive/finalize", { fileId: "wrongparent123" }, asStudent)).status === 403);
    db.prepare("INSERT INTO courses (id, title, drive_file_id, created_at) VALUES ('c-ref', '已引用課程', 'referencedfile1', ?)").run(new Date().toISOString());
    check("finalize 已被課程引用回 409", (await call("POST", "/api/drive/finalize", { fileId: "referencedfile1" }, asStudent)).status === 409);
    check("finalize 被拒時未設 anyone-reader", permCount() === permsBefore);
    // upload-session 每人頻率限制：窗內已達 30 次 → 429。
    db.prepare("INSERT INTO auth_rate (email, kind, fail_count, locked_until, last_at) VALUES ('u5', 'drive_upload', 30, NULL, ?) ON CONFLICT(email, kind) DO UPDATE SET fail_count = 30, locked_until = NULL, last_at = excluded.last_at").run(new Date().toISOString());
    const rateRes = await call("POST", "/api/drive/upload-session", validSession, asStudent);
    check("upload-session 超過每人頻率回 429", rateRes.status === 429, JSON.stringify(rateRes.data) + " row=" + JSON.stringify(db.prepare("SELECT * FROM auth_rate WHERE kind = 'drive_upload'").all()));
    db.prepare("DELETE FROM auth_rate WHERE email = 'u5' AND kind = 'drive_upload'").run();
  } finally {
    globalThis.fetch = realFetch;
    delete env.GOOGLE_CLIENT_ID;
    delete env.GOOGLE_CLIENT_SECRET;
    delete env.GOOGLE_REFRESH_TOKEN;
    delete env.GOOGLE_DRIVE_FOLDER_ID;
  }
  check("移除假憑證後 upload-session 回 503", (await call("POST", "/api/drive/upload-session", validSession, asStudent)).status === 503);
}


console.log("\n== 大欄位大小上限（S6） ==");
{
  const asU5 = { "Authorization": "Bearer test-token-u5" };
  const asU2 = { "Authorization": "Bearer test-token-u2" };
  check("ideas blocks 超過 100KB 回 400",
    (await call("POST", "/api/ideas", { title: "超大提案", blocks: { pad: "x".repeat(100001) } }, asU5)).status === 400);
  check("ideas tags 超過 20 個回 400",
    (await call("POST", "/api/ideas", { title: "多標籤", tags: Array.from({ length: 21 }, (_, i) => "t" + i) }, asU5)).status === 400);
  check("meetings attendees 超過 200 人回 400",
    (await call("POST", "/api/meetings", { title: "大會", meetingDate: "2026-12-20", attendees: Array.from({ length: 201 }, (_, i) => "人" + i) }, { "Authorization": "Bearer test-token-u3" })).status === 400);
  check("meetings actionItems 超過 100 項回 400",
    (await call("POST", "/api/meetings", { title: "大會", meetingDate: "2026-12-20", actionItems: Array.from({ length: 101 }, (_, i) => ({ text: "事項" + i })) }, { "Authorization": "Bearer test-token-u3" })).status === 400);
  check("team-submissions githubMeta 超過 20KB 回 400",
    (await call("POST", "/api/team/submissions", { assignmentId: teamAssignmentId, profileId: "u2", githubMeta: { pad: "x".repeat(20001) } }, asU2)).status === 400);
  check("team-submissions driveImages 超過 20KB 回 400",
    (await call("POST", "/api/team/submissions", { assignmentId: teamAssignmentId, profileId: "u2", driveImages: { pad: "x".repeat(20001) } }, asU2)).status === 400);
}

console.log("\n== Cron 清理過期認證資料 + 0007 索引 ==");
{
  const idxNames = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all().map((r) => r.name);
  for (const name of ["idx_idea_comments_idea_created", "idx_discussion_comments_thread_created",
    "idx_team_submissions_profile_submitted", "idx_team_submissions_assignment_profile",
    "idx_profiles_lower_email", "idx_push_subscriptions_endpoint"]) {
    check(`索引 ${name} 存在`, idxNames.includes(name));
  }
  const past = (ms) => new Date(Date.now() - ms).toISOString();
  db.prepare("INSERT INTO sessions (token_hash, profile_id, expires_at, created_at) VALUES ('expired-hash', 'u2', ?, ?)").run(past(1000), past(86400000));
  db.prepare("INSERT INTO email_codes (id, email, code_hash, purpose, expires_at, attempts, created_at) VALUES ('ec-old', 'x@example.com', 'h', 'register', ?, 0, ?)").run(past(3 * 86400000), past(3 * 86400000));
  db.prepare("INSERT INTO email_codes (id, email, code_hash, purpose, expires_at, attempts, created_at) VALUES ('ec-recent', 'x@example.com', 'h', 'register', ?, 0, ?)").run(past(3600000), past(3600000));
  db.prepare("INSERT INTO auth_rate (email, kind, fail_count, locked_until, last_at) VALUES ('stale@example.com', 'login', 3, NULL, ?)").run(past(31 * 86400000));
  const sessionsBefore = count("sessions");
  await worker.scheduled({}, env);
  check("Cron 清掉過期 session、保留有效 session",
    count("sessions") === sessionsBefore - 1 &&
    !db.prepare("SELECT 1 AS x FROM sessions WHERE token_hash = 'expired-hash'").get());
  check("Cron 清掉過期逾 48h 的 email_code、保留近期者",
    !db.prepare("SELECT 1 AS x FROM email_codes WHERE id = 'ec-old'").get() &&
    !!db.prepare("SELECT 1 AS x FROM email_codes WHERE id = 'ec-recent'").get());
  check("Cron 清掉 30 天未活動 auth_rate",
    !db.prepare("SELECT 1 AS x FROM auth_rate WHERE email = 'stale@example.com'").get());
}



console.log("\n== 資安修補：學員越權/資料最小化/URL scheme ==");
{
  const asStudent = { "Authorization": "Bearer test-token-u5" }; // u5 為一般學員（u2 已在前面兌換成 admin）
  const asOfficer = { "Authorization": "Bearer test-token-u3" };
  check("學員 GET /api/profiles 回 403", (await call("GET", "/api/profiles", undefined, asStudent)).status === 403);
  check("幹部 GET /api/profiles 回 200", (await call("GET", "/api/profiles", undefined, asOfficer)).status === 200);
  check("學員 GET /api/team/members 回 403", (await call("GET", "/api/team/members", undefined, asStudent)).status === 403);
  check("幹部 GET /api/team/members 回 200", (await call("GET", "/api/team/members", undefined, asOfficer)).status === 200);
  const attOther = await call("GET", "/api/attendance?profileId=u5", undefined, asStudent);
  check("學員查他人簽到只回自己", attOther.status === 200 && attOther.data.attendance.every((l) => l.profile_id === "u5"));
  check("學員 POST /api/courses 回 403", (await call("POST", "/api/courses", { title: "x" }, asStudent)).status === 403);
  check("學員 POST /api/meetings 回 403", (await call("POST", "/api/meetings", { title: "x", meetingDate: "2026-12-20" }, asStudent)).status === 403);
  check("githubUrl javascript: 回 400",
    (await call("POST", "/api/team/submissions", { assignmentId: teamAssignmentId, profileId: "u5", githubUrl: "javascript:alert(1)" }, asStudent)).status === 400);
  check("avatarUrl javascript: 回 400",
    (await call("POST", "/api/team/members/u5/student-id", { avatarUrl: "javascript:alert(1)" }, asStudent)).status === 400);
  check("push/send javascript: url 回 400",
    (await call("POST", "/api/push/send", { title: "x", url: "javascript:alert(1)" })).status === 400);
  check("drive delete 非法 fileId 回 400",
    (await call("DELETE", "/api/drive/..%2F..%2Fsecret", undefined, asOfficer)).status === 400);
  const hdr = await call("GET", "/api/health", undefined, { Authorization: null });
  check("API 安全標頭", hdr.headers.get("x-content-type-options") === "nosniff" &&
    hdr.headers.get("cache-control") === "no-store" && hdr.headers.get("x-frame-options") === "DENY");
}

console.log("\n================ 結果 ================");
console.log(`通過 ${passed} 項，失敗 ${failed} 項`);
if (failed) { console.log("失敗項目：" + failures.join("、")); process.exit(1); }
console.log("ALL WORKER LOCAL TESTS PASSED");
