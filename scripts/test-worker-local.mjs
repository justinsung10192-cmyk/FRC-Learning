// FRC 後端端到端測試：直接呼叫 worker/src/index.js 的 fetch，
// 用 node:sqlite 模擬 D1（同一份 migrations/0001_init.sql 建表），
// 驗證壓力／邊緣／資安修補：CORS 收緊、欄位驗證、404 檢查、
// 設定不被空請求洗掉、重複 id 回 409、錯誤不洩漏內部細節。
// 用法：node scripts/test-worker-local.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const migration = readFileSync(join(root, "migrations/0001_init.sql"), "utf8");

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

async function call(method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", ...headers } };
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

console.log("\n== 帳號 POST：型別、長度、Email 格式 ==");
{
  const r = await call("POST", "/api/profiles", { id: "u1", name: "第一人", email: "a@example.com" });
  check("第一個帳號為 admin", r.status === 201 && r.data.profile.role === "admin");
  check("重複 id 不同 email 回 409", (await call("POST", "/api/profiles", { id: "u1", name: "冒充", email: "b@example.com" })).status === 409);
  const dup = await call("POST", "/api/profiles", { id: "u2", name: "重複", email: "a@example.com" });
  check("重複 email 回 201 既有帳號、不新增", dup.status === 201 && dup.data.profile.id === "u1" && count("profiles") === 1);
  check("Email 無 @ 回 400", (await call("POST", "/api/profiles", { id: "u3", name: "X", email: "not-an-email" })).status === 400);
  check("姓名 101 字回 400", (await call("POST", "/api/profiles", { id: "u3", name: "名".repeat(101), email: "c@example.com" })).status === 400);
  check("姓名為數字回 400", (await call("POST", "/api/profiles", { id: "u3", name: 123, email: "c@example.com" })).status === 400);
  check("缺 email 回 400", (await call("POST", "/api/profiles", { id: "u3", name: "X" })).status === 400);
  const r2 = await call("POST", "/api/profiles", { id: "u2", name: "學生甲", email: "s@example.com" });
  check("第二個帳號為 student", r2.status === 201 && r2.data.profile.role === "student");
}

console.log("\n== 作業與繳交：存在檢查與長度上限 ==");
{
  const r = await call("POST", "/api/assignments", { id: "a1", title: "作業一", lessonId: "java-1" });
  check("建立作業回 201", r.status === 201);
  check("標題 201 字回 400", (await call("POST", "/api/assignments", { id: "a2", title: "題".repeat(201), lessonId: "java-1" })).status === 400);
  check("繳交到不存在的作業回 404", (await call("POST", "/api/submissions", { id: "s1", assignmentId: "nope", profileId: "u2", content: "code" })).status === 404);
  check("繳交用不存在的帳號回 404", (await call("POST", "/api/submissions", { id: "s1", assignmentId: "a1", profileId: "ghost", content: "code" })).status === 404);
  check("繳交內容 20001 字回 400", (await call("POST", "/api/submissions", { id: "s1", assignmentId: "a1", profileId: "u2", content: "x".repeat(20001) })).status === 400);
  check("繳交不存在資料後無孤兒列", count("submissions") === 0);
  const ok = await call("POST", "/api/submissions", { id: "s1", assignmentId: "a1", profileId: "u2", content: "我的程式碼" });
  check("正常繳交回 201", ok.status === 201);
}

console.log("\n== 進度與檢查紀錄：帳號存在檢查 ==");
{
  check("進度用不存在的帳號回 404", (await call("POST", "/api/progress", { lessonId: "java-1", profileId: "ghost", completed: true })).status === 404);
  check("進度寫入後無孤兒列", count("lesson_progress") === 0);
  const ok = await call("POST", "/api/progress", { lessonId: "java-1", profileId: "u2", quizScore: 80 });
  check("正常送測驗回 200", ok.status === 200);
  check("測驗分數 150 回 400", (await call("POST", "/api/progress", { lessonId: "java-1", profileId: "u2", quizScore: 150 })).status === 400);
  check("檢查 passed 大於 total 回 400", (await call("POST", "/api/attempts", { id: "t1", lessonId: "java-1", passed: 5, total: 3 })).status === 400);
  check("檢查負數回 400", (await call("POST", "/api/attempts", { id: "t1", lessonId: "java-1", passed: -1, total: 3 })).status === 400);
  check("正常檢查紀錄回 201", (await call("POST", "/api/attempts", { id: "t1", lessonId: "java-1", profileId: "u2", passed: 2, total: 3 })).status === 201);
}

console.log("\n== role 與 grade：不存在的 id 回 404（端到端） ==");
{
  check("role 無 header 回 403", (await call("POST", "/api/profiles/u2/role", { role: "admin" })).status === 403);
  check("role 假 caller 回 403", (await call("POST", "/api/profiles/u2/role", { role: "admin" }, { "X-Profile-Id": "ghost" })).status === 403);
  check("role 目標不存在回 404", (await call("POST", "/api/profiles/ghost/role", { role: "admin" }, { "X-Profile-Id": "u1" })).status === 404);
  check("role 錯誤訊息不洩漏內部資訊", (await call("POST", "/api/profiles/ghost/role", { role: "admin" }, { "X-Profile-Id": "u1" })).data.error === "找不到這個帳號。");
  check("最後一位管理者降級回 400", (await call("POST", "/api/profiles/u1/role", { role: "student" }, { "X-Profile-Id": "u1" })).status === 400);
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
  const dup = await call("POST", "/api/profiles", { id: "u1", name: "冒充", email: "z@example.com" });
  check("重複 id 錯誤訊息為通用文字、不含資料庫細節", dup.status === 409 && dup.data.error === "資料已存在，請勿重複建立。");
  check("錯誤回應不含堆疊或資料庫關鍵字", !/stack|D1_ERROR|SQLITE|constraint/i.test(JSON.stringify(dup.data)));
}

console.log("\n================ 結果 ================");
console.log(`通過 ${passed} 項，失敗 ${failed} 項`);
if (failed) { console.log("失敗項目：" + failures.join("、")); process.exit(1); }
console.log("ALL WORKER LOCAL TESTS PASSED");
