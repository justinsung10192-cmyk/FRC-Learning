// 賽季工具組測試（2026-12-17）：偵查/統計/賽程/對手資料庫/檢錄權限與流程。
// node:sqlite 模擬 D1（全部 migrations），不連正式環境。
// 用法：node scripts/test-season-tools.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { seedSession, authHeaders } from "./auth-test-helper.mjs";
import { estimateAlliance } from "../src/lib/season-tools-calc.ts";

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
function seed(id, name, role, officer = false) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at, approval_status) VALUES (?, ?, ?, ?, ?, 'approved')")
    .run(id, name, `${id}@example.com`, role, new Date().toISOString());
  if (officer) {
    db.prepare("INSERT INTO team_members (profile_id, team_role, updated_at) VALUES (?, 'officer', ?)").run(id, new Date().toISOString());
  }
  seedSession(db, id);
}
seed("admin1", "管理員", "admin");
seed("officer1", "幹部甲", "student", true);
seed("stu1", "學員甲", "student");
seed("stu2", "學員乙", "student");

async function call(method, path, who, body) {
  const headers = { "Content-Type": "application/json" };
  if (who) Object.assign(headers, authHeaders(who));
  const init = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

console.log("\n== 未登入 401 ==");
for (const p of ["/api/season/scout", "/api/season/scout/stats", "/api/season/schedule",
  "/api/season/opponents", "/api/season/inspection"]) {
  const r = await call("GET", p, null);
  check(`GET ${p} 未登入 401`, r.status === 401, `status=${r.status}`);
}

console.log("\n== 偵查紀錄 ==");
const scoutBody = {
  eventName: "2026 測試賽", matchLabel: "Q1", teamNumber: 1111,
  allianceColor: "red", autoScore: 10, teleopScore: 40, endgameScore: 15,
  defenseRating: 3, breakdown: false, breakdownNote: "", notes: "穩",
};
let r = await call("POST", "/api/season/scout", "stu1", scoutBody);
check("學員可新增偵查", r.status === 201, `status=${r.status}`);
const scoutId = r.data.id;
r = await call("POST", "/api/season/scout", "stu1", { ...scoutBody, matchLabel: "Q2", breakdown: true, autoScore: 0, teleopScore: 10, endgameScore: 0 });
check("第二筆（含故障）", r.status === 201);
r = await call("POST", "/api/season/scout", "stu2", { ...scoutBody, teamNumber: 2222, autoScore: 20, teleopScore: 60, endgameScore: 15 });
check("另一隊偵查", r.status === 201);
r = await call("POST", "/api/season/scout", "stu1", { ...scoutBody, teamNumber: "abc" });
check("隊號非數字 400", r.status === 400, `status=${r.status}`);
r = await call("PUT", `/api/season/scout/${scoutId}`, "stu2", { ...scoutBody, notes: "竄改" });
check("學員不可改他人偵查 403", r.status === 403, `status=${r.status}`);
r = await call("PUT", `/api/season/scout/${scoutId}`, "stu1", { ...scoutBody, notes: "自己改" });
check("學員可改自己偵查", r.status === 200, `status=${r.status}`);
r = await call("DELETE", `/api/season/scout/${scoutId}`, "stu2");
check("學員不可刪他人偵查 403", r.status === 403, `status=${r.status}`);
r = await call("GET", "/api/season/scout/stats?event=" + encodeURIComponent("2026 測試賽"), "stu1");
const s1111 = r.data.stats.find((s) => s.teamNumber === 1111);
check("統計彙總 1111：2 場、場均 37.5、最高 65、故障率 50%",
  s1111 && s1111.matches === 2 && s1111.avgTotal === 37.5 && s1111.maxTotal === 65 && s1111.breakdownRate === 50,
  JSON.stringify(s1111));
check("統計依場均排序（2222 在前）", r.data.stats[0].teamNumber === 2222);
r = await call("DELETE", `/api/season/scout/${scoutId}`, "officer1");
check("幹部可刪他人偵查", r.status === 200, `status=${r.status}`);

console.log("\n== 賽程 ==");
const schedBody = {
  eventName: "2026 測試賽", matchLabel: "Q3", scheduledAt: "2026-03-01T09:00",
  red: [7526, 1111, null], blue: [2222, 3333, 4444], notes: "",
};
r = await call("POST", "/api/season/schedule", "stu1", schedBody);
check("學員不可建賽程 403", r.status === 403, `status=${r.status}`);
r = await call("POST", "/api/season/schedule", "officer1", schedBody);
check("幹部可建賽程", r.status === 201, `status=${r.status}`);
const schedId = r.data.id;
r = await call("GET", "/api/season/schedule", "stu1");
check("學員可看賽程", r.status === 200 && r.data.schedule.length === 1
  && r.data.schedule[0].red[0] === 7526 && r.data.schedule[0].red[2] === null);
r = await call("PUT", `/api/season/schedule/${schedId}`, "stu1", schedBody);
check("學員不可改賽程 403", r.status === 403);
r = await call("DELETE", `/api/season/schedule/${schedId}`, "officer1");
check("幹部可刪賽程", r.status === 200);

console.log("\n== 對手資料庫 ==");
const oppBody = {
  teamNumber: 1111, year: 2025, teamName: "測試隊", robotName: "Bot",
  specs: "swerve", abilities: "可爬升", eventResults: "八強",
  resultType: "official", sourceLabel: "The Blue Alliance",
  sourceUrl: "https://www.thebluealliance.com/team/1111", notes: "",
};
r = await call("POST", "/api/season/opponents", "stu1", oppBody);
check("學員不可建檔 403", r.status === 403, `status=${r.status}`);
r = await call("POST", "/api/season/opponents", "officer1", oppBody);
check("幹部可建檔", r.status === 201, `status=${r.status}`);
const oppId = r.data.id;
r = await call("POST", "/api/season/opponents", "officer1",
  { ...oppBody, year: 2024, resultType: "simulated", sourceUrl: "javascript:alert(1)" });
check("非 https 來源連結 400", r.status === 400, `status=${r.status}`);
r = await call("GET", "/api/season/opponents?team=1111", "stu1");
check("學員可查對手（官方標示）", r.status === 200 && r.data.opponents.length === 1
  && r.data.opponents[0].resultType === "official");
r = await call("PUT", `/api/season/opponents/${oppId}`, "stu1", oppBody);
check("學員不可改對手資料 403", r.status === 403);
r = await call("DELETE", `/api/season/opponents/${oppId}`, "admin1");
check("管理員可刪對手資料", r.status === 200);

console.log("\n== 檢錄清單 ==");
r = await call("GET", "/api/season/inspection", "stu1");
check("首次取得自動建第一輪＋預設項目", r.status === 200
  && r.data.round.status === "open" && r.data.round.items.length >= 12,
  `items=${r.data.round?.items?.length}`);
const roundId = r.data.round.id;
const items = r.data.round.items;
r = await call("POST", `/api/season/inspection/rounds/${roundId}/complete`, "officer1", {});
check("未全打勾不可簽核 409", r.status === 409, `status=${r.status}`);
r = await call("PUT", `/api/season/inspection/items/${items[0].id}`, "stu1",
  { checked: true, note: "實測合格" });
check("學員可打勾＋備註", r.status === 200, `status=${r.status}`);
for (const item of items.slice(1)) {
  await call("PUT", `/api/season/inspection/items/${item.id}`, "stu2", { checked: true });
}
r = await call("POST", `/api/season/inspection/rounds/${roundId}/complete`, "stu1", {});
check("學員不可簽核 403", r.status === 403, `status=${r.status}`);
r = await call("POST", `/api/season/inspection/rounds/${roundId}/complete`, "officer1", {});
check("幹部簽核完成（含簽核人）", r.status === 200
  && r.data.round.status === "completed" && r.data.round.completedByName === "幹部甲");
r = await call("PUT", `/api/season/inspection/items/${items[0].id}`, "stu1", { checked: false });
check("簽核後鎖定 409", r.status === 409, `status=${r.status}`);
r = await call("POST", "/api/season/inspection/rounds", "stu1", { title: "新一輪" });
check("學員不可重置 403", r.status === 403);
r = await call("POST", "/api/season/inspection/rounds", "officer1", { title: "賽前檢錄" });
check("幹部重置新一輪（項目全未打勾）", r.status === 201
  && r.data.round.items.every((i) => !i.checked));

console.log("\n== 聯盟試算（純前端）==");
const est = estimateAlliance([
  { teamNumber: 1, matches: 5, avgAuto: 10, avgTeleop: 40, avgEndgame: 0, avgTotal: 50, maxTotal: 70, breakdownRate: 0, avgDefense: 2 },
  { teamNumber: 2, matches: 5, avgAuto: 5, avgTeleop: 30, avgEndgame: 0, avgTotal: 35, maxTotal: 50, breakdownRate: 50, avgDefense: 5 },
  { teamNumber: 3, matches: 1, avgAuto: 0, avgTeleop: 20, avgEndgame: 0, avgTotal: 20, maxTotal: 20, breakdownRate: 0, avgDefense: 1 },
]);
check("試算總分 105", est.avgTotal === 105, JSON.stringify(est.avgTotal));
check("互補提示：endgame 全空", est.hints.some((h) => h.includes("endgame")));
check("互補提示：故障率偏高", est.hints.some((h) => h.includes("故障率")));
check("互補提示：防守角色", est.hints.some((h) => h.includes("防守")));
check("互補提示：紀錄場次太少", est.hints.some((h) => h.includes("只有 1 場")));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
