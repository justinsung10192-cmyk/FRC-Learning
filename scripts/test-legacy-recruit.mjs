// 傳承與招募測試（2026-12-17）：校友同意公開、機器人官方/模擬標示、
// 招募報名（同意勾選/蜜罐/重複/IP 限流/幹部通知/審核權限）、
// 贊助商公開開關、曝光計數無個資。node:sqlite 模擬 D1（全部
// migrations），mock Discord，不連正式環境。
// 用法：node scripts/test-legacy-recruit.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} — ${detail}`); }
}

const db = new DatabaseSync(":memory:");
for (const f of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
  db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}
const env = {
  DISCORD_TOKEN: "test-token",
  ANNOUNCEMENT_CHANNEL_ID: "123",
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
const discordBodies = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).includes("discord.com/api")) {
    discordBodies.push(JSON.parse(init.body).content);
    return new Response(JSON.stringify({ id: "1" }), { status: 200 });
  }
  return realFetch(url, init);
};

function seed(id, name, role, officer = false) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at, approval_status) VALUES (?, ?, ?, ?, ?, 'approved')")
    .run(id, name, `${id}@example.com`, role, new Date().toISOString());
  if (officer) {
    db.prepare("INSERT INTO team_members (profile_id, team_role, updated_at) VALUES (?, 'officer', ?)")
      .run(id, new Date().toISOString());
  }
  seedSession(db, id);
}
seed("admin1", "管理員", "admin");
seed("officer1", "幹部甲", "student", true);
seed("stu1", "學員甲", "student");

async function call(method, path, who, body, extraHeaders = {}) {
  const headers = { "Content-Type": "application/json", ...extraHeaders };
  if (who) Object.assign(headers, authHeaders(who));
  const init = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

console.log("\n== 後台權限 ==");
for (const [method, path] of [
  ["GET", "/api/admin/legacy"], ["GET", "/api/admin/legacy/applications"],
  ["POST", "/api/admin/legacy/alumni"], ["POST", "/api/admin/legacy/robots"],
  ["POST", "/api/admin/legacy/sponsors"],
]) {
  const r = await call(method, path, null, method === "POST" ? {} : undefined);
  check(`${method} ${path} 未登入 401`, r.status === 401, `status=${r.status}`);
  const s = await call(method, path, "stu1", method === "POST" ? {} : undefined);
  check(`${method} ${path} 學員 403`, s.status === 403, `status=${s.status}`);
}

console.log("\n== 校友牆（同意才公開）==");
let r = await call("POST", "/api/admin/legacy/alumni", "officer1", {
  name: "校友甲", cohortYear: 2021, groupLabel: "程式配電",
  destination: "就讀大學資訊工程", photoUrl: "https://example.com/a.jpg",
});
check("幹部新增校友（預設不公開）", r.status === 201 && r.data.item.consentPublic === false,
  `status=${r.status}`);
const alumniId = r.data.item.id;
r = await call("GET", "/api/public/legacy", null);
check("未同意校友不出現在公開 API", r.status === 200 && r.data.alumni.length === 0);
r = await call("PUT", `/api/admin/legacy/alumni/${alumniId}`, "officer1",
  { consentPublic: true });
check("開啟同意公開", r.status === 200 && r.data.item.consentPublic === true);
r = await call("GET", "/api/public/legacy", null);
check("同意後公開且不含內部欄位",
  r.data.alumni.length === 1 && r.data.alumni[0].name === "校友甲"
  && !("consentPublic" in r.data.alumni[0]));
r = await call("POST", "/api/admin/legacy/alumni", "officer1",
  { name: "校友乙", photoUrl: "javascript:alert(1)" });
check("非 https 照片連結被擋", r.status === 400, `status=${r.status}`);

console.log("\n== 歷屆機器人（官方/模擬標示）==");
r = await call("POST", "/api/admin/legacy/robots", "admin1", {
  year: 2026, name: "測試機器人", specs: "全向底盤", abilities: "射球",
  results: "土耳其賽未得名", resultType: "official", isPublic: true,
});
check("管理員新增公開機器人", r.status === 201, `status=${r.status}`);
r = await call("POST", "/api/admin/legacy/robots", "officer1", {
  year: 2027, name: "草稿機器人", results: "模擬賽冠軍", resultType: "simulated",
});
check("機器人預設不公開", r.status === 201 && r.data.item.isPublic === false);
r = await call("GET", "/api/public/legacy", null);
check("公開 API 只回已公開機器人且帶 resultType",
  r.data.robots.length === 1 && r.data.robots[0].resultType === "official");
r = await call("POST", "/api/admin/legacy/robots", "officer1",
  { year: 2026, name: "壞資料", resultType: "champion" });
check("不合法 resultType 被擋", r.status === 400);

console.log("\n== 贊助商（感謝分類、公開開關）==");
r = await call("POST", "/api/admin/legacy/sponsors", "officer1", {
  name: "測試贊助商", tier: "partner", yearsLabel: "2024–2026",
  internalNote: "內部備註不可公開",
});
check("贊助商預設不公開", r.status === 201 && r.data.item.isPublic === false);
const sponsorId = r.data.item.id;
r = await call("GET", "/api/public/legacy", null);
check("未公開贊助商不出現在公開 API", r.data.sponsors.length === 0);
await call("PUT", `/api/admin/legacy/sponsors/${sponsorId}`, "officer1", { isPublic: true });
r = await call("GET", "/api/public/legacy", null);
check("公開贊助商不含內部備註",
  r.data.sponsors.length === 1 && !("internalNote" in r.data.sponsors[0])
  && r.data.sponsors[0].tier === "partner");
r = await call("POST", "/api/admin/legacy/sponsors", "officer1",
  { name: "壞等級", tier: "gold-100k" });
check("金額式等級被擋", r.status === 400);

console.log("\n== 招募報名 ==");
const recruitBody = {
  name: "報名者甲", school: "測試高中", grade: "高一",
  groupInterest: "programming-electrical", contact: "@test_ig",
  intro: "喜歡寫程式", consent: true, website: "",
};
r = await call("POST", "/api/public/recruit", null, { ...recruitBody, consent: false });
check("未勾選同意被擋", r.status === 400);
r = await call("POST", "/api/public/recruit", null, { ...recruitBody, website: "spam" });
check("蜜罐假裝成功", r.status === 201);
let count = db.prepare("SELECT COUNT(*) AS n FROM recruit_applications").get().n;
check("蜜罐不寫入資料", count === 0, `count=${count}`);
r = await call("POST", "/api/public/recruit", null, recruitBody,
  { "CF-Connecting-IP": "203.0.113.1" });
check("正常報名 201", r.status === 201, `status=${r.status}`);
count = db.prepare("SELECT COUNT(*) AS n FROM recruit_applications").get().n;
check("報名寫入 D1 且待審",
  count === 1
  && db.prepare("SELECT status FROM recruit_applications").get().status === "pending");
const notif = db.prepare(
  "SELECT COUNT(*) AS n FROM notifications WHERE kind = 'recruit_application'").get().n;
check("幹部收到站內通知（admin+officer）", notif === 2, `n=${notif}`);
check("Discord 通知不含報名者個資",
  discordBodies.length >= 1 && !discordBodies.join(" ").includes("報名者甲")
  && !discordBodies.join(" ").includes("@test_ig"),
  discordBodies.join(" | "));
r = await call("POST", "/api/public/recruit", null, recruitBody,
  { "CF-Connecting-IP": "203.0.113.1" });
check("24 小時內重複報名 409", r.status === 409, `status=${r.status}`);
r = await call("GET", "/api/public/legacy", null);
check("公開 API 不含報名資料", !JSON.stringify(r.data).includes("報名者甲"));

console.log("\n== 報名審核 ==");
r = await call("GET", "/api/admin/legacy/applications", "officer1");
check("幹部看報名清單", r.status === 200 && r.data.applications.length === 1);
const appId = r.data.applications[0].id;
r = await call("PUT", `/api/admin/legacy/applications/${appId}`, "officer1",
  { status: "contacting", officerNote: "已私訊" });
check("更新狀態與備註", r.status === 200 && r.data.application.status === "contacting"
  && r.data.application.reviewedByName === "幹部甲");
r = await call("PUT", `/api/admin/legacy/applications/${appId}`, "officer1",
  { status: "hired" });
check("不合法狀態被擋", r.status === 400);
r = await call("GET", "/api/admin/legacy/applications?status=pending", "officer1");
check("狀態篩選", r.status === 200 && r.data.applications.length === 0);
const audits = db.prepare(
  "SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE 'recruit.%'").get().n;
check("查看/處理留審計", audits >= 2, `n=${audits}`);

console.log("\n== IP 限流 ==");
let lastStatus = 0;
for (let i = 0; i < 7; i++) {
  const rr = await call("POST", "/api/public/recruit", null,
    { ...recruitBody, name: `限流測試${i}`, contact: `@rl${i}` },
    { "CF-Connecting-IP": "203.0.113.99" });
  lastStatus = rr.status;
}
check("同 IP 每小時第 6 次起 429", lastStatus === 429, `status=${lastStatus}`);

console.log("\n== 曝光計數 ==");
r = await call("POST", "/api/public/stats/view", null, { metric: "page_view" });
check("瀏覽計數", r.status === 200 && r.data.counted === true);
await call("POST", "/api/public/stats/view", null, { metric: "sponsor_view" });
await call("POST", "/api/public/stats/view", null, { metric: "sponsor_view" });
r = await call("POST", "/api/public/stats/view", null, { metric: "evil" });
check("不合法指標被擋", r.status === 400);
r = await call("GET", "/api/admin/legacy", "officer1");
check("後台統計彙總",
  r.data.statTotals.page_view === 1 && r.data.statTotals.sponsor_view === 2
  && r.data.stats.length === 2, JSON.stringify(r.data.statTotals));
const statCols = db.prepare("PRAGMA table_info(page_view_stats)").all().map((c) => c.name);
check("計數表無個資欄位",
  JSON.stringify(statCols) === JSON.stringify(["day", "metric", "count"]),
  statCols.join(","));

console.log("\n== 刪除 ==");
r = await call("DELETE", `/api/admin/legacy/applications/${appId}`, "admin1");
check("刪除報名", r.status === 200);
r = await call("DELETE", `/api/admin/legacy/alumni/${alumniId}`, "officer1");
check("刪除校友", r.status === 200);
r = await call("GET", "/api/public/legacy", null);
check("刪除後公開 API 更新", r.data.alumni.length === 0);

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
