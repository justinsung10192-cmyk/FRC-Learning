// 公開個人資料頁權限/隱私測試（2026-12-15）：
// opt-in 預設不公開、公開 API 不洩漏 email/學號、社群 URL 白名單、
// 照片類型/大小/magic bytes、幹部下架、指導老師幹部管理、未核准不可設定。
// 用法：node scripts/test-public-profiles.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { seedSession, authHeaders } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration = ["0001_init.sql", "0002_team.sql", "0005_auth.sql", "0006_approval.sql",
  "0011_team_ops.sql", "0012_public_profiles.sql", "0016_enrollment_year.sql", "0017_active_member.sql"]
  .map((f) => readFileSync(join(root, "migrations", f), "utf8")).join("\n");

let passed = 0, failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; failures.push(name); console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

const db = new DatabaseSync(":memory:");
db.exec(migration);
const env = {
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

const now = new Date().toISOString();
for (const [id, name, role] of [["admin1", "管理者", "admin"], ["off1", "幹部", "student"],
  ["stu1", "學員甲", "student"], ["stu2", "學員乙", "student"], ["pend1", "待核准", "student"],
  ["stu3", "學員丙", "student"], ["stu4", "學員丁", "student"]]) {
  db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES (?,?,?,?,?)")
    .run(id, name, `${id}@test.local`, role, now);
  seedSession(db, id);
}
db.prepare("UPDATE profiles SET approval_status='pending' WHERE id='pend1'").run();
db.prepare("INSERT INTO team_members (profile_id, student_id, team_role, updated_at) VALUES ('off1','S001','officer',?)").run(now);
db.prepare("INSERT INTO team_members (profile_id, student_id, team_role, updated_at) VALUES ('stu1','S002',NULL,?)").run(now);

const jpeg = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]).toString("base64");
const base = {
  isPublic: true, displayName: "小明", bio: "喜歡機器人 <script>alert(1)</script>",
  groups: ["programming-electrical", "pr-admin"], officerTitle: "隊長",
  socials: [{ platform: "instagram", url: "https://www.instagram.com/example/" }],
  photoData: jpeg, enrollmentYear: 2024,
};

// 未登入：公開目錄可讀且初始為空；設定端點 401
let r = await call("GET", "/api/public/members");
check("未登入可讀公開目錄（初始空）", r.status === 200 && r.data.members.length === 0 && r.data.mentors.length === 0);
check("未登入設定公開頁回 401", (await call("POST", "/api/public-profile/me", base)).status === 401);
check("待核准帳號設定公開頁回 403", (await call("POST", "/api/public-profile/me", base, authHeaders("pend1"))).status === 403);

// 學員設定並公開
r = await call("POST", "/api/public-profile/me", base, authHeaders("stu1"));
check("學員可設定並開啟公開", r.status === 200 && r.data.isPublic === true);
r = await call("GET", "/api/public/members");
const m = r.data.members[0];
check("公開目錄出現已公開隊員", r.data.members.length === 1 && m.name === "小明" && m.officerTitle === "隊長");
check("公開 API 不含 email/學號/登入資訊",
  !JSON.stringify(r.data).includes("@test.local") && !JSON.stringify(r.data).includes("S002") &&
  !("email" in m) && !("student_id" in m));
check("多組選擇保留", JSON.stringify(m.groups) === JSON.stringify(["programming-electrical", "pr-admin"]));
check("公開目錄含入學年份（屆次）", m.enrollmentYear === 2024);
r = await call("GET", "/api/public-profile/me", undefined, authHeaders("stu1"));
check("本人設定讀回入學年份", r.status === 200 && r.data.profile.enrollmentYear === 2024);

// 預設不公開：stu2 只存不公開
await call("POST", "/api/public-profile/me", { ...base, isPublic: false, displayName: "乙" }, authHeaders("stu2"));
r = await call("GET", "/api/public/members");
check("未開啟公開者不出現在目錄", r.data.members.length === 1);

// 驗證：javascript:、假 IG 網域、SVG、假 jpeg、超大照片、非法分組
for (const [name, patch] of [
  ["javascript: 社群連結被擋", { socials: [{ platform: "website", url: "javascript:alert(1)" }] }],
  ["IG 平台假網域被擋", { socials: [{ platform: "instagram", url: "https://evil.example/x" }] }],
  ["SVG 照片被擋", { photoData: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }],
  ["HTML 偽裝 jpeg 被擋（magic bytes）", { photoData: "data:image/jpeg;base64," + Buffer.from("<html>hi").toString("base64") }],
  ["超大照片被擋", { photoData: "data:image/jpeg;base64," + "A".repeat(700000) }],
  ["非法分組被擋", { groups: ["hacking"] }],
  ["過長自介被擋", { bio: "x".repeat(501) }],
  ["入學年份太早（2014）被擋", { enrollmentYear: 2014 }],
  ["入學年份太晚（2036）被擋", { enrollmentYear: 2036 }],
  ["入學年份非整數被擋", { enrollmentYear: 2024.5 }],
  ["入學年份字串被擋", { enrollmentYear: "2024" }],
]) {
  const res = await call("POST", "/api/public-profile/me", { ...base, ...patch }, authHeaders("stu1"));
  check(name, res.status === 400);
}

// 幹部下架；學員不能下架別人
check("學員不能下架他人公開頁", (await call("POST", "/api/admin/public-profiles/stu1/takedown", {}, authHeaders("stu2"))).status === 403);
r = await call("POST", "/api/admin/public-profiles/stu1/takedown", {}, authHeaders("off1"));
check("幹部可下架公開頁", r.status === 200);
r = await call("GET", "/api/public/members");
check("下架後目錄消失", r.data.members.length === 0);

// 指導老師：學員不可管理，幹部可新增/公開/刪除
const mentor = { name: "王老師", isPublic: true, bio: "指導老師", groups: ["fabrication-design"],
  officerTitle: "指導老師", socials: [], photoData: null };
check("學員不能管理指導老師", (await call("POST", "/api/admin/mentors", mentor, authHeaders("stu1"))).status === 403);
r = await call("POST", "/api/admin/mentors", mentor, authHeaders("off1"));
check("幹部可新增指導老師", r.status === 200 && !!r.data.id);
const mentorId = r.data.id;
r = await call("GET", "/api/public/members");
check("公開指導老師出現在目錄", r.data.mentors.length === 1 && r.data.mentors[0].name === "王老師");
r = await call("GET", "/api/admin/mentors", undefined, authHeaders("off1"));
check("幹部管理清單含老師與隊員公開頁狀態", r.status === 200 && r.data.mentors.length === 1 && Array.isArray(r.data.memberPages));
r = await call("POST", "/api/admin/mentors", { action: "delete", id: mentorId }, authHeaders("admin1"));
check("管理員可刪除指導老師", r.status === 200);
r = await call("GET", "/api/public/members");
check("刪除後目錄無指導老師", r.data.mentors.length === 0);

// ---- 入學年份（屆次）分組/排序/opt-in/幹部代改 ----
await call("POST", "/api/public-profile/me", { ...base, displayName: "甲", enrollmentYear: 2024 }, authHeaders("stu1"));
await call("POST", "/api/public-profile/me", { ...base, displayName: "丙", enrollmentYear: 2026 }, authHeaders("stu3"));
await call("POST", "/api/public-profile/me", { ...base, displayName: "丁", enrollmentYear: null }, authHeaders("stu4"));
await call("POST", "/api/public-profile/me", { ...base, isPublic: false, displayName: "乙", enrollmentYear: 2025 }, authHeaders("stu2"));
r = await call("GET", "/api/public/members");
check("目錄依屆次新到舊、未填最後",
  JSON.stringify(r.data.members.map((x) => x.enrollmentYear)) === JSON.stringify([2026, 2024, null]),
  JSON.stringify(r.data.members.map((x) => [x.name, x.enrollmentYear])));
check("未公開者屆次不外洩（opt-in）", !r.data.members.some((x) => x.name === "乙"));

// 幹部代改：學員不可、未登入 401、幹部可改且不動公開開關
check("未登入代改屆次回 401",
  (await call("POST", "/api/admin/public-profiles/stu4/enrollment-year", { enrollmentYear: 2023 })).status === 401);
check("學員不能代改他人屆次",
  (await call("POST", "/api/admin/public-profiles/stu4/enrollment-year", { enrollmentYear: 2023 }, authHeaders("stu1"))).status === 403);
check("代改非法年份被擋",
  (await call("POST", "/api/admin/public-profiles/stu4/enrollment-year", { enrollmentYear: 2000 }, authHeaders("off1"))).status === 400);
check("代改不存在隊員回 404",
  (await call("POST", "/api/admin/public-profiles/nobody/enrollment-year", { enrollmentYear: 2023 }, authHeaders("off1"))).status === 404);
r = await call("POST", "/api/admin/public-profiles/stu4/enrollment-year", { enrollmentYear: 2023 }, authHeaders("off1"));
check("幹部可代改入學年份", r.status === 200 && r.data.enrollmentYear === 2023);
r = await call("GET", "/api/public/members");
check("代改後目錄屆次更新且排序正確",
  JSON.stringify(r.data.members.map((x) => x.enrollmentYear)) === JSON.stringify([2026, 2024, 2023]));
r = await call("POST", "/api/admin/public-profiles/stu2/enrollment-year", { enrollmentYear: 2025 }, authHeaders("off1"));
check("幹部代改未公開者年份成功", r.status === 200);
r = await call("GET", "/api/public/members");
check("代改不開啟公開（仍 opt-in）", !r.data.members.some((x) => x.name === "乙"));
r = await call("GET", "/api/public-profile/me", undefined, authHeaders("stu2"));
check("本人讀回幹部代改年份", r.data.profile.enrollmentYear === 2025 && r.data.profile.isPublic === false);
r = await call("POST", "/api/admin/public-profiles/stu4/enrollment-year", { enrollmentYear: null }, authHeaders("admin1"));
check("管理員可清除屆次", r.status === 200 && r.data.enrollmentYear === null);
r = await call("GET", "/api/admin/mentors", undefined, authHeaders("off1"));
const stu4Row = r.data.memberPages.find((x) => x.profileId === "stu4");
check("幹部清單含隊員屆次欄位", !!stu4Row && stu4Row.enrollmentYear === null && stu4Row.hasProfile === true);

// 指導老師不適用屆次：就算傳入年份也不儲存/不回傳
r = await call("POST", "/api/admin/mentors", { ...mentor, enrollmentYear: 2020 }, authHeaders("off1"));
check("幹部新增指導老師（帶年份欄位）", r.status === 200);
r = await call("GET", "/api/public/members");
check("指導老師公開資料無屆次欄位",
  r.data.mentors.length === 1 && !("enrollmentYear" in r.data.mentors[0]));


// ---- 在隊狀態（幹部設定）與目前在隊成員自動統計 ----
// 已核准帳號：admin1/off1/stu1/stu2/stu3/stu4 共 6 人（pend1 待核准不計），預設在隊
r = await call("GET", "/api/public/members");
check("公開 API 回在隊人數（預設全在隊、待核准不計）", r.data.activeMemberCount === 6,
  String(r.data.activeMemberCount));
check("公開 API 在隊統計只有數字、不洩漏名單",
  typeof r.data.activeMemberCount === "number" &&
  !JSON.stringify(r.data).includes("isActiveMember") &&
  !JSON.stringify(r.data).includes("@test.local"));
check("未登入切換在隊狀態回 401",
  (await call("POST", "/api/admin/public-profiles/stu1/active-member", { isActiveMember: false })).status === 401);
check("一般隊員不能改自己在隊狀態",
  (await call("POST", "/api/admin/public-profiles/stu1/active-member", { isActiveMember: false }, authHeaders("stu1"))).status === 403);
check("一般隊員不能改他人在隊狀態",
  (await call("POST", "/api/admin/public-profiles/stu2/active-member", { isActiveMember: false }, authHeaders("stu1"))).status === 403);
check("在隊狀態非布林被擋",
  (await call("POST", "/api/admin/public-profiles/stu1/active-member", { isActiveMember: "no" }, authHeaders("off1"))).status === 400);
check("切換不存在隊員回 404",
  (await call("POST", "/api/admin/public-profiles/nobody/active-member", { isActiveMember: false }, authHeaders("off1"))).status === 404);
check("切換待核准帳號回 404",
  (await call("POST", "/api/admin/public-profiles/pend1/active-member", { isActiveMember: false }, authHeaders("off1"))).status === 404);
r = await call("POST", "/api/admin/public-profiles/stu1/active-member", { isActiveMember: false }, authHeaders("off1"));
check("幹部可設不在隊並回最新人數", r.status === 200 && r.data.isActiveMember === false && r.data.activeMemberCount === 5);
r = await call("GET", "/api/public/members");
check("公開人數即時更新為 5", r.data.activeMemberCount === 5);
r = await call("GET", "/api/admin/mentors", undefined, authHeaders("off1"));
const stu1Row = r.data.memberPages.find((x) => x.profileId === "stu1");
check("幹部清單含在隊狀態與人數", !!stu1Row && stu1Row.isActiveMember === false && r.data.activeMemberCount === 5);
r = await call("POST", "/api/admin/public-profiles/stu1/active-member", { isActiveMember: true }, authHeaders("admin1"));
check("管理員可設回在隊", r.status === 200 && r.data.activeMemberCount === 6);
// 停用帳號不計入
db.prepare("INSERT INTO account_status (profile_id, disabled, updated_at) VALUES ('stu2',1,?) ON CONFLICT(profile_id) DO UPDATE SET disabled=1").run(now);
r = await call("GET", "/api/public/members");
check("停用帳號不計入在隊人數", r.data.activeMemberCount === 5);
db.prepare("UPDATE account_status SET disabled=0 WHERE profile_id='stu2'").run();

console.log(`\n公開個人資料頁測試：${passed} 通過、${failed} 失敗` + (failures.length ? `（${failures.join("；")}）` : ""));
process.exit(failed ? 1 : 0);
