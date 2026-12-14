// 登入系統測試：註冊全流程（mock 寄信）、舊帳號強制更新、錯誤/過期/次數上限、
// 速率限制、token 權限（冒充 admin 失敗、X-Profile-Id 偽造失效）、密碼非明文、登出撤銷。
// 用法：node scripts/test-auth.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration = ["0001_init.sql", "0002_team.sql", "0003_oj.sql", "0004_robot_code.sql", "0005_auth.sql", "0006_approval.sql"]
  .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n");

let passed = 0, failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

function makeEnv(extra = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(migration);
  const env = {
    EMAIL_CODE_ENABLED: "true", // 既有案例測驗證碼啟用流程；停用模式另有專節
    ...extra,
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
  async function call(method, path, body, headers = {}) {
    const init = { method, headers: { "Content-Type": "application/json", ...headers } };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await worker.fetch(new Request("https://test.local" + path, init), env);
    let data = null;
    try { data = await res.json(); } catch { /* ignore */ }
    return { status: res.status, data };
  }
  return { db, env, call };
}
const bearer = (t) => ({ Authorization: `Bearer ${t}` });
// 從 DB 讀明文碼（測試 env 無 secret 時 code_enc 為 plain: 前綴）
function plainCode(db, email, purpose) {
  const row = db.prepare(
    "SELECT code_enc FROM email_codes WHERE email=? AND purpose=? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1"
  ).get(email, purpose);
  return row && row.code_enc.startsWith("plain:") ? row.code_enc.slice(6) : null;
}

console.log("\n== 註冊全流程（寄信未設定，admin 看碼）==");
{
  const { db, call } = makeEnv();
  // 舊 admin + 舊學員先存在（模擬正式庫）
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES ('admin1','管理者','admin@test.local','admin',?)").run(new Date().toISOString());
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES ('stu1','舊學員','stu@test.local','student',?)").run(new Date().toISOString());
  db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('admin_code','secret-admin-code',?)").run(new Date().toISOString());
  db.prepare("INSERT INTO lesson_progress (profile_id,lesson_id,completed,updated_at) VALUES ('stu1','java-1',1,?)").run(new Date().toISOString());

  const st = await call("GET", "/api/auth/status");
  check("status 回 emailConfigured=false", st.status === 200 && st.data.emailConfigured === false);

  // 未登入存取既有 API → 401；X-Profile-Id 偽造失效
  check("無 token GET /api/profiles 回 401", (await call("GET", "/api/profiles")).status === 401);
  check("X-Profile-Id 偽造 admin 回 401", (await call("GET", "/api/profiles", undefined, { "X-Profile-Id": "admin1" })).status === 401);
  check("舊 POST /api/profiles 已移除（401）", (await call("POST", "/api/profiles", { id: "x", name: "X", email: "x@test.local" })).status === 401);

  // 舊帳號登入 → upgrade_required
  const legacyLogin = await call("POST", "/api/auth/login", { email: "stu@test.local", password: "whatever123" });
  check("舊帳號登入回 403 upgrade_required", legacyLogin.status === 403 && legacyLogin.data.error === "upgrade_required");

  // 首位 admin 更新：取碼 → bootstrap 用授權碼取回碼 → upgrade
  const rc = await call("POST", "/api/auth/request-code", { email: "admin@test.local", purpose: "upgrade" });
  check("upgrade 取碼 ok 且未寄信", rc.status === 200 && rc.data.emailConfigured === false);
  check("60 秒內重複取碼回 429", (await call("POST", "/api/auth/request-code", { email: "admin@test.local", purpose: "upgrade" })).status === 429);
  const bootBad = await call("POST", "/api/auth/bootstrap-code", { email: "admin@test.local", adminCode: "wrong" });
  check("bootstrap 授權碼錯誤回 403", bootBad.status === 403);
  const boot = await call("POST", "/api/auth/bootstrap-code", { email: "admin@test.local", adminCode: "secret-admin-code" });
  check("bootstrap 取回 6 位數碼", boot.status === 200 && /^\d{6}$/.test(boot.data.code), boot.data.code);
  const up = await call("POST", "/api/auth/upgrade", { email: "admin@test.local", code: boot.data.code, password: "admin-pass-123" });
  check("admin 更新成功發 token 且角色保留", up.status === 200 && !!up.data.token && up.data.profile.role === "admin");
  const adminToken = up.data.token;
  check("bootstrap 在已有已驗證 admin 後停用",
    (await call("POST", "/api/auth/bootstrap-code", { email: "admin@test.local", adminCode: "secret-admin-code" })).status === 403);
  const adminRow = db.prepare("SELECT password_hash, password_salt, email_verified FROM profiles WHERE id='admin1'").get();
  check("密碼非明文且 PBKDF2=100k(Workers上限)", adminRow.password_hash.startsWith("pbkdf2$100000$") && !adminRow.password_hash.includes("admin-pass") && adminRow.email_verified === 1 && !!adminRow.password_salt);

  // 舊學員更新：admin 在 pending-codes 看碼轉交
  await call("POST", "/api/auth/request-code", { email: "stu@test.local", purpose: "upgrade" });
  const pending = await call("GET", "/api/auth/pending-codes", undefined, bearer(adminToken));
  const stuCode = pending.data.codes.find((c) => c.email === "stu@test.local");
  check("admin 可看待驗證碼", pending.status === 200 && !!stuCode && /^\d{6}$/.test(stuCode.code));
  check("查看碼有存取紀錄", db.prepare("SELECT COUNT(*) n FROM admin_code_views").get().n >= 1);
  // 錯碼累計
  const wrong = stuCode.code === "000000" ? "000001" : "000000";
  check("錯碼回 400", (await call("POST", "/api/auth/upgrade", { email: "stu@test.local", code: wrong, password: "stu-pass-1234" })).status === 400);
  const stuUp = await call("POST", "/api/auth/upgrade", { email: "stu@test.local", code: stuCode.code, password: "stu-pass-1234" });
  check("舊學員更新成功、資料保留", stuUp.status === 200 && stuUp.data.profile.id === "stu1" &&
    db.prepare("SELECT completed FROM lesson_progress WHERE profile_id='stu1'").get().completed === 1);
  const stuToken = stuUp.data.token;
  check("碼單次使用（重用失敗）",
    (await call("POST", "/api/auth/upgrade", { email: "stu@test.local", code: stuCode.code, password: "stu-pass-1234" })).status === 400);

  // token 權限：學員冒充 admin 失敗
  check("學員 token 呼叫 pending-codes 回 403", (await call("GET", "/api/auth/pending-codes", undefined, bearer(stuToken))).status === 403);
  check("學員改自己角色回 403", (await call("POST", "/api/profiles/stu1/role", { role: "admin" }, bearer(stuToken))).status === 403);
  check("學員偽造 X-Profile-Id + 自己 token 仍非 admin",
    (await call("POST", "/api/profiles/stu1/role", { role: "admin" }, { ...bearer(stuToken), "X-Profile-Id": "admin1" })).status === 403);
  check("學員讀他人 progress 被限縮為自己",
    (await call("GET", "/api/progress?profileId=admin1", undefined, bearer(stuToken))).data.progress.every((r) => r.profile_id === "stu1"));
  check("admin token 可讀 profiles", (await call("GET", "/api/profiles", undefined, bearer(adminToken))).status === 200);
  check("偽造 token 回 401", (await call("GET", "/api/profiles", undefined, bearer("forged-token-value"))).status === 401);

  // 登入：錯密碼不洩漏、正確登入、登出撤銷
  const badLogin = await call("POST", "/api/auth/login", { email: "stu@test.local", password: "wrong-pass" });
  const ghostLogin = await call("POST", "/api/auth/login", { email: "ghost@test.local", password: "wrong-pass" });
  check("錯密碼與不存在帳號回應一致", badLogin.status === 401 && ghostLogin.status === 401 && badLogin.data.error === ghostLogin.data.error);
  const login = await call("POST", "/api/auth/login", { email: "STU@test.local", password: "stu-pass-1234" });
  check("Email+密碼登入成功（大小寫不敏感）", login.status === 200 && !!login.data.token);
  const sessRow = db.prepare("SELECT token_hash FROM sessions WHERE profile_id='stu1' ORDER BY created_at DESC LIMIT 1").get();
  check("DB 只存 token hash", sessRow.token_hash !== login.data.token && /^[0-9a-f]{64}$/.test(sessRow.token_hash));
  await call("POST", "/api/auth/logout", {}, bearer(login.data.token));
  check("登出後 token 失效", (await call("GET", "/api/auth/me", undefined, bearer(login.data.token))).status === 401);

  // 新註冊（加入金鑰取代手動核准）
  const keyRes = await call("GET", "/api/admin/team-key", undefined, bearer(adminToken));
  check("admin 可查看預設加入金鑰", keyRes.status === 200 && typeof keyRes.data.teamKey === "string" && keyRes.data.teamKey.length >= 6);
  const teamKey = keyRes.data.teamKey;
  check("學員不能查看加入金鑰", (await call("GET", "/api/admin/team-key", undefined, bearer(stuToken))).status === 403);
  check("學員不能更換加入金鑰", (await call("POST", "/api/admin/team-key", { action: "regenerate" }, bearer(stuToken))).status === 403);
  const settingsRes = await call("GET", "/api/app-settings");
  check("app-settings 不外洩加入金鑰", !JSON.stringify(settingsRes.data).includes(teamKey));
  const rcReg = await call("POST", "/api/auth/request-code", { email: "new@test.local", purpose: "register" });
  check("註冊取碼 ok", rcReg.status === 200);
  const regCode = plainCode(db, "new@test.local", "register");
  check("短密碼被拒", (await call("POST", "/api/auth/register", { email: "new@test.local", code: regCode, name: "新人", password: "short", teamKey })).status === 400);
  const wrongKey = await call("POST", "/api/auth/register", { email: "new@test.local", code: regCode, name: "新人", password: "new-pass-1234", teamKey: "WRONG-KEY-123" });
  check("錯誤金鑰被擋且不建帳號", wrongKey.status === 403 && wrongKey.data.error === "invalid_team_key" &&
    !db.prepare("SELECT id FROM profiles WHERE email='new@test.local'").get());
  const reg = await call("POST", "/api/auth/register", { email: "new@test.local", code: regCode, name: "新人", password: "new-pass-1234", teamKey });
  check("正確金鑰註冊成功為 student、直接 approved 並發 token", reg.status === 201 && reg.data.profile.role === "student" && reg.data.profile.approval_status === "approved" && !!reg.data.token);
  check("金鑰註冊後可直接存取 API", (await call("GET", "/api/auth/me", undefined, bearer(reg.data.token))).status === 200);
  check("學員不可讀全員 profiles 清單", (await call("GET", "/api/profiles", undefined, bearer(reg.data.token))).status === 403);
  check("手動核准端點已移除", (await call("GET", "/api/admin/pending-approvals", undefined, bearer(adminToken))).status === 404);
  check("已註冊 Email 再取註冊碼回 409 email_exists",
    (await call("POST", "/api/auth/request-code", { email: "new@test.local", purpose: "register" })).status === 409);

  // 忘記密碼重設 + 舊 session 撤銷
  const oldToken = reg.data.token;
  await call("POST", "/api/auth/request-code", { email: "new@test.local", purpose: "reset" });
  const resetCode = plainCode(db, "new@test.local", "reset");
  const reset = await call("POST", "/api/auth/reset-password", { email: "new@test.local", code: resetCode, password: "reset-pass-999" });
  check("重設密碼成功", reset.status === 200 && !!reset.data.token);
  check("重設後舊 session 撤銷", (await call("GET", "/api/auth/me", undefined, bearer(oldToken))).status === 401);
  check("新密碼可登入", (await call("POST", "/api/auth/login", { email: "new@test.local", password: "reset-pass-999" })).status === 200);
  check("不存在帳號 reset 取碼回通用 ok（不洩漏）",
    (await call("POST", "/api/auth/request-code", { email: "nobody@test.local", purpose: "reset" })).status === 200);

  // 授權碼兌換（本人）
  const redeemOther = await call("POST", "/api/admin/redeem", { profileId: "stu1", code: "secret-admin-code" }, bearer(reset.data.token));
  check("替他人兌換授權碼回 403", redeemOther.status === 403);
  const redeem = await call("POST", "/api/admin/redeem", { code: "secret-admin-code" }, bearer(reset.data.token));
  check("本人兌換授權碼成為 admin", redeem.status === 200 &&
    db.prepare("SELECT role FROM profiles WHERE email='new@test.local'").get().role === "admin");
}

console.log("\n== 既有 pending 帳號以金鑰啟用、舊帳號不受影響 ==");
{
  const { db, call } = makeEnv();
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES ('admin1','管理者','admin@test.local','admin',?)").run(new Date().toISOString());
  db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('admin_code','code-x',?)").run(new Date().toISOString());
  await call("POST", "/api/auth/request-code", { email: "admin@test.local", purpose: "upgrade" });
  const boot = await call("POST", "/api/auth/bootstrap-code", { email: "admin@test.local", adminCode: "code-x" });
  const up = await call("POST", "/api/auth/upgrade", { email: "admin@test.local", code: boot.data.code, password: "admin-pass-123" });
  check("舊帳號更新後 approval=approved 不受影響", up.data.profile.approval_status === "approved" &&
    (await call("GET", "/api/profiles", undefined, bearer(up.data.token))).status === 200);
  const teamKey = (await call("GET", "/api/admin/team-key", undefined, bearer(up.data.token))).data.teamKey;
  // 既有 pending 帳號（沿用 admin 的密碼 hash 模擬已知密碼）
  const adminRow = db.prepare("SELECT password_hash, password_salt FROM profiles WHERE id='admin1'").get();
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at,email_verified,password_hash,password_salt,approval_status) VALUES ('pend1','待啟用','pend@test.local','student',?,1,?,?,'pending')")
    .run(new Date().toISOString(), adminRow.password_hash, adminRow.password_salt);
  check("pending 帳號存取 API 被擋", (await call("GET", "/api/profiles", undefined, bearer(
    (await call("POST", "/api/auth/login", { email: "pend@test.local", password: "admin-pass-123" })).data.token))).status === 403);
  check("pending 用錯誤金鑰啟用被擋",
    (await call("POST", "/api/auth/register", { email: "pend@test.local", name: "待啟用", password: "admin-pass-123", teamKey: "WRONG-KEY" })).status === 403);
  const act = await call("POST", "/api/auth/register", { email: "pend@test.local", name: "待啟用", password: "admin-pass-123", teamKey });
  check("pending 用正確金鑰+原密碼啟用", act.status === 200 && act.data.profile.approval_status === "approved" &&
    (await call("GET", "/api/auth/me", undefined, bearer(act.data.token))).status === 200);
}

console.log("\n== 驗證碼錯誤上限 / 過期 / 每日上限 / 登入鎖定 ==");
{
  const { db, call } = makeEnv();
  await call("POST", "/api/auth/request-code", { email: "a@test.local", purpose: "register" });
  const code = plainCode(db, "a@test.local", "register");
  const wrong = code === "111111" ? "111112" : "111111";
  for (let i = 0; i < 5; i++) {
    await call("POST", "/api/auth/register", { email: "a@test.local", code: wrong, name: "甲", password: "pass-123456" });
  }
  check("錯 5 次後正確碼也失效",
    (await call("POST", "/api/auth/register", { email: "a@test.local", code, name: "甲", password: "pass-123456" })).status === 400);

  // 過期碼
  db.prepare("UPDATE email_codes SET created_at = ? WHERE email='a@test.local'").run(new Date(Date.now() - 120000).toISOString());
  await call("POST", "/api/auth/request-code", { email: "a@test.local", purpose: "register" });
  const code2 = plainCode(db, "a@test.local", "register");
  db.prepare("UPDATE email_codes SET expires_at = ? WHERE email='a@test.local' AND used_at IS NULL")
    .run(new Date(Date.now() - 1000).toISOString());
  check("過期碼被拒", (await call("POST", "/api/auth/register", { email: "a@test.local", code: code2, name: "甲", password: "pass-123456" })).status === 400);

  // 每日上限：塞 10 筆歷史碼
  const ins = db.prepare("INSERT INTO email_codes (id,email,code_hash,purpose,expires_at,attempts,used_at,created_at) VALUES (?,?,?,'register',?,0,?,?)");
  for (let i = 0; i < 10; i++) {
    const t = new Date(Date.now() - (i + 2) * 3600000).toISOString();
    ins.run(`hist-${i}`, "b@test.local", "x", t, t, t);
  }
  check("每日取碼達上限回 429", (await call("POST", "/api/auth/request-code", { email: "b@test.local", purpose: "register" })).status === 429);

  // 登入鎖定遞增
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at,email_verified,password_hash,password_salt) VALUES ('u1','乙','u@test.local','student',?,1,'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=','AAAAAAAAAAAAAAAAAAAAAA==')")
    .run(new Date().toISOString());
  for (let i = 0; i < 5; i++) await call("POST", "/api/auth/login", { email: "u@test.local", password: "wrong-pass" });
  check("登入失敗 5 次後鎖定回 429", (await call("POST", "/api/auth/login", { email: "u@test.local", password: "wrong-pass" })).status === 429);
}

console.log("\n== 寄信可插拔（mock Resend）==");
{
  const sent = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ id: "mock" }), { status: 200 });
  };
  try {
    const { db, call } = makeEnv({ RESEND_API_KEY: "re_test", EMAIL_FROM: "FRC 7526 <noreply@example.com>", DISCORD_TOKEN: "test-secret-for-enc" });
    const st = await call("GET", "/api/auth/status");
    check("設定後 emailConfigured=true", st.data.emailConfigured === true);
    const rc = await call("POST", "/api/auth/request-code", { email: "mail@test.local", purpose: "register" });
    check("取碼回 sent=true", rc.status === 200 && rc.data.sent === true);
    check("Resend API 被呼叫且含 6 位數碼", sent.length === 1 && sent[0].url.includes("api.resend.com") && /\d{6}/.test(sent[0].body.text));
    const row = db.prepare("SELECT code_enc, code_hash FROM email_codes WHERE email='mail@test.local'").get();
    check("有 secret 時碼以 AES-GCM 加密儲存（非明文）", row.code_enc.startsWith("aesgcm:") && !row.code_enc.includes(sent[0].body.text.match(/\d{6}/)[0]));
    const code = sent[0].body.text.match(/\d{6}/)[0];
    const reg = await call("POST", "/api/auth/register", { email: "mail@test.local", code, name: "郵件", password: "mail-pass-123" });
    check("以寄出碼註冊成功且為首位 admin", reg.status === 201 && reg.data.profile.role === "admin");
    // admin 仍可解密查看新碼（備援）
    await call("POST", "/api/auth/request-code", { email: "other@test.local", purpose: "register" });
    const pending = await call("GET", "/api/auth/pending-codes", undefined, bearer(reg.data.token));
    check("admin 可解密查看待驗證碼", pending.data.codes.some((c) => c.email === "other@test.local" && /^\d{6}$/.test(c.code)));
  } finally {
    globalThis.fetch = origFetch;
  }
}

console.log("\n== 驗證碼停用模式（2026-12-14 緊急改版）==");
{
  const { db, call } = makeEnv({ EMAIL_CODE_ENABLED: "false" });
  // 隊務內容保留情境：先放課程/集會
  db.prepare("INSERT INTO courses (id,title,created_at) VALUES ('c1','課程一',?)").run(new Date().toISOString());
  db.prepare("INSERT INTO meetings (id,title,meeting_date,created_at) VALUES ('m1','集會一','2026-12-14',?)").run(new Date().toISOString());
  const st = await call("GET", "/api/auth/status");
  check("status 回 emailCodeEnabled=false", st.data.emailCodeEnabled === false);
  check("request-code 停用回 403", (await call("POST", "/api/auth/request-code", { email: "a@test.local", purpose: "register" })).status === 403);
  check("upgrade 停用回 403", (await call("POST", "/api/auth/upgrade", { email: "a@test.local", code: "123456", password: "password123" })).status === 403);
  check("reset-password 停用回 403", (await call("POST", "/api/auth/reset-password", { email: "a@test.local", code: "123456", password: "password123" })).status === 403);
  // 第一個註冊（無驗證碼）→ admin + approved
  const r1 = await call("POST", "/api/auth/register", { email: "boss@test.local", name: "管理者", password: "boss-pass-123" });
  check("第一個註冊成管理者且已核准", r1.status === 201 && r1.data.profile.role === "admin" && r1.data.profile.approval_status === "approved");
  check("管理者可存取 API", (await call("GET", "/api/profiles", undefined, bearer(r1.data.token))).status === 200);
  check("課程/集會內容仍在", (await call("GET", "/api/courses", undefined, bearer(r1.data.token))).data.courses?.length === 1 &&
    (await call("GET", "/api/meetings", undefined, bearer(r1.data.token))).data.meetings?.length === 1);
  // 第二個註冊：錯誤金鑰被擋不建帳號，正確金鑰直接啟用
  const wrongKeyReg = await call("POST", "/api/auth/register", { email: "stu@test.local", name: "學員", password: "stu-pass-123", teamKey: "WRONG-KEY" });
  check("錯誤金鑰註冊被擋且不建帳號", wrongKeyReg.status === 403 && !db.prepare("SELECT id FROM profiles WHERE email='stu@test.local'").get());
  const teamKey = (await call("GET", "/api/admin/team-key", undefined, bearer(r1.data.token))).data.teamKey;
  check("admin 看得到預設金鑰", typeof teamKey === "string" && teamKey.length >= 6);
  const r2 = await call("POST", "/api/auth/register", { email: "stu@test.local", name: "學員", password: "stu-pass-123", teamKey });
  check("正確金鑰註冊直接 approved", r2.status === 201 && r2.data.profile.approval_status === "approved");
  check("金鑰註冊後可存取 API", (await call("GET", "/api/auth/me", undefined, bearer(r2.data.token))).status === 200);
  // 錯誤密碼被擋
  check("錯誤密碼登入 401", (await call("POST", "/api/auth/login", { email: "stu@test.local", password: "wrong-pass" })).status === 401);
  // 重新產生金鑰：舊失效、新可用；學員不能看/改
  check("學員不能查看金鑰", (await call("GET", "/api/admin/team-key", undefined, bearer(r2.data.token))).status === 403);
  check("學員不能重新產生金鑰", (await call("POST", "/api/admin/team-key", { action: "regenerate" }, bearer(r2.data.token))).status === 403);
  const regen = await call("POST", "/api/admin/team-key", { action: "regenerate" }, bearer(r1.data.token));
  check("重新產生金鑰成功且與舊不同", regen.status === 200 && regen.data.teamKey !== teamKey);
  check("舊金鑰失效", (await call("POST", "/api/auth/register", { email: "s2@test.local", name: "二號", password: "stu-pass-123", teamKey })).status === 403);
  check("新金鑰可用", (await call("POST", "/api/auth/register", { email: "s2@test.local", name: "二號", password: "stu-pass-123", teamKey: regen.data.teamKey })).status === 201);
  // 自訂金鑰
  const custom = await call("POST", "/api/admin/team-key", { teamKey: "my-team-key-7526" }, bearer(r1.data.token));
  check("自訂金鑰成功", custom.status === 200 && custom.data.teamKey === "my-team-key-7526");
  check("自訂金鑰可用", (await call("POST", "/api/auth/register", { email: "s3@test.local", name: "三號", password: "stu-pass-123", teamKey: "my-team-key-7526" })).status === 201);
  check("太短自訂金鑰被拒", (await call("POST", "/api/admin/team-key", { teamKey: "abc" }, bearer(r1.data.token))).status === 400);
  // 猜金鑰限流：同 Email 錯 5 次後鎖定
  for (let i = 0; i < 5; i++) {
    await call("POST", "/api/auth/register", { email: "guess@test.local", name: "猜測者", password: "stu-pass-123", teamKey: "WRONG-" + i });
  }
  check("金鑰錯誤 5 次後鎖定回 429",
    (await call("POST", "/api/auth/register", { email: "guess@test.local", name: "猜測者", password: "stu-pass-123", teamKey: "my-team-key-7526" })).status === 429);
  // 管理者重設密碼 → 舊 session 失效、新密碼可登入
  const rp = await call("POST", `/api/admin/profiles/${r2.data.profile.id}/reset-password`, { password: "new-pass-456" }, bearer(r1.data.token));
  check("管理者重設密碼成功", rp.status === 200);
  check("重設後舊 token 失效 401", (await call("GET", "/api/profiles", undefined, bearer(r2.data.token))).status === 401);
  check("新密碼可登入", (await call("POST", "/api/auth/login", { email: "stu@test.local", password: "new-pass-456" })).status === 200);
  check("學員不能重設他人密碼", (await call("POST", `/api/admin/profiles/${r1.data.profile.id}/reset-password`, { password: "hack-pass-123" },
    bearer((await call("POST", "/api/auth/login", { email: "stu@test.local", password: "new-pass-456" })).data.token))).status === 403);
  // 登出撤銷
  const lg = await call("POST", "/api/auth/login", { email: "boss@test.local", password: "boss-pass-123" });
  await call("POST", "/api/auth/logout", {}, bearer(lg.data.token));
  check("登出後 token 失效", (await call("GET", "/api/profiles", undefined, bearer(lg.data.token))).status === 401);
}

console.log(`\n結果：${passed} 通過，${failed} 失敗`);
if (failed) { console.log("失敗項目：" + failures.join("、")); process.exit(1); }
