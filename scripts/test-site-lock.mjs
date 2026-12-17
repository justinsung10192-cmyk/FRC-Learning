// 全站門鎖測試（2026-12-17）：預設關閉、開啟後全封（公開 API/登入/證書皆擋）、
// 機器端點放行（server heartbeat/poll/result、bot-ingest、health）、
// 解鎖 token 簽名/效期/版本失效、錯誤限流、僅管理員可開關與改密碼。
// 用法：node scripts/test-site-lock.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const db = new DatabaseSync(":memory:");
db.exec(readFileSync(join(root, "migrations/0001_init.sql"), "utf8"));
db.exec(readFileSync(join(root, "migrations/0002_team.sql"), "utf8"));
applyAuthMigration(db, root);
db.exec(readFileSync(join(root, "migrations/0011_team_ops.sql"), "utf8"));
db.exec(readFileSync(join(root, "migrations/0013_site_content.sql"), "utf8"));
db.exec(readFileSync(join(root, "migrations/0027_site_lock.sql"), "utf8"));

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
        run: () => bound().run(),
        all: () => bound().all(),
        first: () => bound().first(),
      };
    },
  },
};

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`); }
}

function seedProfile(id, email, role) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, id, email, role, new Date().toISOString());
  seedSession(db, id);
}
seedProfile("admin1", "admin@example.com", "admin");
seedProfile("stu1", "stu@example.com", "student");

async function call(method, path, body, headers = {}) {
  const merged = { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.9", ...headers };
  const init = { method, headers: merged };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data, headers: res.headers };
}
const adminH = { Authorization: "Bearer test-token-admin1" };
const stuH = { Authorization: "Bearer test-token-stu1" };
// 預設密碼由 migration 種入雜湊，明文不進 repo：驗證預設密碼解鎖需
// 以環境變數傳入（SITE_LOCK_TEST_PW=... node scripts/test-site-lock.mjs），
// 未提供時該項以管理員改設的已知密碼替代驗證。
const DEFAULT_PW = process.env.SITE_LOCK_TEST_PW || null;

console.log("\n== 預設狀態 ==");
{
  const row = db.prepare("SELECT value FROM app_settings WHERE key='site_lock_enabled'").get();
  check("預設關閉上線", row.value === "0");
  const hash = db.prepare("SELECT value FROM app_settings WHERE key='site_lock_password_hash'").get().value;
  check("密碼只存 PBKDF2 雜湊", hash.startsWith("pbkdf2$100000$") && (!DEFAULT_PW || !hash.includes(DEFAULT_PW)));
  const s = await call("GET", "/api/site-lock/status");
  check("status 回未鎖定", s.status === 200 && s.data.locked === false && s.data.unlocked === true);
  const pub = await call("GET", "/api/public/site-content");
  check("關閉時公開 API 正常", pub.status === 200);
}

console.log("\n== 僅管理員可操作 ==");
{
  check("未登入查管理端點 401", (await call("GET", "/api/admin/site-lock")).status === 401);
  check("學員開啟門鎖 403", (await call("POST", "/api/admin/site-lock", { enabled: true }, stuH)).status === 403);
  check("學員改密碼 403", (await call("POST", "/api/admin/site-lock", { password: "studentpass1" }, stuH)).status === 403);
  const g = await call("GET", "/api/admin/site-lock", undefined, adminH);
  check("管理員可查狀態", g.status === 200 && g.data.enabled === false && g.data.hasPassword === true);
}

console.log("\n== 開啟後全封 ==");
let unlockToken;
const unlockPw = DEFAULT_PW || "test-lock-pass-0";
{
  if (!DEFAULT_PW) {
    // 未提供預設密碼明文時，先由管理員改設已知密碼再開啟驗證。
    await call("POST", "/api/admin/site-lock", { password: unlockPw }, adminH);
  }
  const on = await call("POST", "/api/admin/site-lock", { enabled: true }, adminH);
  check("管理員開啟門鎖", on.status === 200 && on.data.enabled === true);
  const s = await call("GET", "/api/site-lock/status");
  check("status 回已鎖定未解鎖", s.data.locked === true && s.data.unlocked === false);
  check("status 帶 noindex", (s.headers.get("x-robots-tag") || "").includes("noindex"));
  const pub = await call("GET", "/api/public/site-content");
  check("公開官網 API 被擋 503 site_locked", pub.status === 503 && pub.data.error === "site_locked");
  check("被擋回應帶 noindex", (pub.headers.get("x-robots-tag") || "").includes("noindex"));
  check("登入 API 被擋", (await call("POST", "/api/auth/login", { email: "admin@example.com", password: "x" })).status === 503);
  check("公開證書被擋", (await call("GET", "/api/public/certificate/abc")).status === 503);
  check("招募送出被擋", (await call("POST", "/api/public/recruit", {})).status === 503);
  check("已登入管理員未解鎖也被擋", (await call("GET", "/api/admin/site-lock", undefined, adminH)).status === 503);
  check("health 放行", (await call("GET", "/api/health")).status === 200);
  // 機器端點放行到各自鑑權（未帶簽章回其自身錯誤，而非 site_locked）
  for (const p of ["/api/server/heartbeat", "/api/server/poll", "/api/server/result"]) {
    const r = await call("POST", p, {});
    check(`${p} 放行至 HMAC 鑑權`, r.status !== 503 || r.data?.error !== "site_locked", `status=${r.status} err=${r.data?.error}`);
  }
  const bot = await call("POST", "/api/bot-ingest", {});
  check("bot-ingest 放行至 bot-secret 鑑權", bot.status === 401, `status=${bot.status}`);
}

console.log("\n== 解鎖 ==");
{
  const wrong = await call("POST", "/api/site-lock/unlock", { password: "wrong-password" });
  check("錯誤密碼 403", wrong.status === 403 && wrong.data.error === "invalid_site_password");
  const ok = await call("POST", "/api/site-lock/unlock", { password: unlockPw });
  check("預設密碼可解鎖", ok.status === 200 && !!ok.data.unlockToken);
  check("解鎖下簽名 cookie", (ok.headers.get("set-cookie") || "").includes("frc_site_unlock="));
  unlockToken = ok.data.unlockToken;
  const pub = await call("GET", "/api/public/site-content", undefined, { "X-Site-Unlock": unlockToken });
  check("帶解鎖 token 公開 API 正常", pub.status === 200);
  const cookiePub = await call("GET", "/api/public/site-content", undefined,
    { Cookie: `frc_site_unlock=${encodeURIComponent(unlockToken)}` });
  check("帶解鎖 cookie 公開 API 正常", cookiePub.status === 200);
  const tampered = await call("GET", "/api/public/site-content", undefined,
    { "X-Site-Unlock": unlockToken.slice(0, -2) + "xx" });
  check("竄改 token 被擋", tampered.status === 503);
  const s = await call("GET", "/api/site-lock/status", undefined, { "X-Site-Unlock": unlockToken });
  check("status 回已解鎖", s.data.locked === true && s.data.unlocked === true);
}

console.log("\n== 改密碼與關閉（管理員先解鎖）==");
{
  const h = { ...adminH, "X-Site-Unlock": unlockToken };
  const ch = await call("POST", "/api/admin/site-lock", { password: "new-lock-pass-1" }, h);
  check("管理員改密碼", ch.status === 200);
  const old = await call("GET", "/api/public/site-content", undefined, { "X-Site-Unlock": unlockToken });
  check("改密碼後舊解鎖失效", old.status === 503);
  check("舊密碼不能再解鎖",
    (await call("POST", "/api/site-lock/unlock", { password: unlockPw })).status === 403);
  const ok = await call("POST", "/api/site-lock/unlock", { password: "new-lock-pass-1" });
  check("新密碼可解鎖", ok.status === 200 && !!ok.data.unlockToken);
  unlockToken = ok.data.unlockToken;
  const off = await call("POST", "/api/admin/site-lock", { enabled: false },
    { ...adminH, "X-Site-Unlock": unlockToken });
  check("管理員關閉門鎖", off.status === 200 && off.data.enabled === false);
  check("關閉後公開 API 恢復", (await call("GET", "/api/public/site-content")).status === 200);
  check("太短密碼被拒",
    (await call("POST", "/api/admin/site-lock", { password: "short" }, adminH)).status === 400);
}

console.log("\n== 錯誤限流 ==");
{
  await call("POST", "/api/admin/site-lock", { enabled: true }, adminH);
  let last;
  for (let i = 0; i < 6; i++) {
    last = await call("POST", "/api/site-lock/unlock", { password: "bad-" + i },
      { "CF-Connecting-IP": "198.51.100.7" });
  }
  check("連續錯誤後限流 429", last.status === 429, `status=${last.status}`);
  // 還原關閉，避免影響後續（本測試 DB 為記憶體，僅求狀態乾淨）
  const ok = await call("POST", "/api/site-lock/unlock", { password: "new-lock-pass-1" });
  await call("POST", "/api/admin/site-lock", { enabled: false },
    { ...adminH, "X-Site-Unlock": ok.data.unlockToken });
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed) process.exit(1);
