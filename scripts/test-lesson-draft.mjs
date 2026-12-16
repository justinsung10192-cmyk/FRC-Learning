// 進度儲存 API 回歸測試（2026-12-16 使用者指示：同一堂課不一定要一次完成）。
// 直接呼叫 worker fetch＋node:sqlite 模擬 D1，不連正式資料。
// 用法：node scripts/test-lesson-draft.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const db = new DatabaseSync(":memory:");
for (const f of ["0001_init.sql", "0002_team.sql", "0004_robot_code.sql", "0009_tracks.sql", "0021_lesson_drafts.sql"]) {
  db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}
applyAuthMigration(db, root);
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
function seedProfile(id, role) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, id, `${id}@example.com`, role, new Date().toISOString());
  seedSession(db, id);
}
seedProfile("u1", "student");
seedProfile("u2", "student");
// 既有通過紀錄：存未完成進度不得覆寫
db.prepare("INSERT INTO robot_code (profile_id, lesson_id, code, passed_code, passed, attempts, metrics, updated_at) VALUES ('u1','wpilib-2','attempt','PASSED_CODE',1,3,NULL,?)")
  .run(new Date().toISOString());

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else { failed += 1; console.log(`FAIL ${name} ${detail}`); }
}
async function call(method, path, body, token = "u1") {
  const init = { method, headers: { "Content-Type": "application/json" } };
  if (token) init.headers.Authorization = `Bearer test-token-${token}`;
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await worker.fetch(new Request("https://test.local" + path, init), env);
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  return { status: res.status, data };
}

// 查 seedSession token 格式：auth-test-helper 以 profile id 產生
{
  const rows = db.prepare("SELECT profile_id FROM sessions").all();
  check("session 已種入", rows.length === 2);
}

let r = await call("GET", "/api/lesson-draft?track=programming&lessonId=wpilib-2");
check("未存過回 draft=null", r.status === 200 && r.data.draft === null, JSON.stringify(r.data));

r = await call("PUT", "/api/lesson-draft", { track: "programming", lessonId: "wpilib-2", payload: { simCode: "half done" } });
check("儲存程式進度", r.status === 200 && r.data.draft.payload.simCode === "half done" && Boolean(r.data.draft.updatedAt));

r = await call("PUT", "/api/lesson-draft", { track: "programming", lessonId: "wpilib-2", payload: { quiz: { answers: { 0: 1 } } } });
check("測驗進度淺層合併不覆寫程式", r.data.draft.payload.simCode === "half done" && r.data.draft.payload.quiz.answers[0] === 1);

r = await call("GET", "/api/lesson-draft?track=programming&lessonId=wpilib-2");
check("讀回已存進度", r.data.draft.payload.simCode === "half done");

const robot = db.prepare("SELECT passed_code, passed, attempts FROM robot_code WHERE profile_id='u1'").get();
check("passed_code 不被未完成進度覆寫", robot.passed_code === "PASSED_CODE" && robot.passed === 1 && robot.attempts === 3);

r = await call("GET", "/api/lesson-draft?track=programming&lessonId=wpilib-2", undefined, "u2");
check("別人讀不到我的進度", r.status === 200 && r.data.draft === null);

r = await call("PUT", "/api/lesson-draft", { track: "fusion", lessonId: "fusion-3", payload: { checkedItems: [0, 2] } });
check("其他主線可存", r.status === 200 && r.data.draft.payload.checkedItems.length === 2);

r = await call("PUT", "/api/lesson-draft", { track: "fusion", lessonId: "fusion-99", payload: {} });
check("假課程拒絕", r.status === 400);
r = await call("PUT", "/api/lesson-draft", { track: "nope", lessonId: "x", payload: {} });
check("假主線拒絕", r.status === 400);
r = await call("PUT", "/api/lesson-draft", { track: "programming", lessonId: "wpilib-2", payload: "text" });
check("payload 非物件拒絕", r.status === 400);
r = await call("GET", "/api/lesson-draft?track=programming&lessonId=wpilib-2", undefined, null);
check("未登入 401", r.status === 401, `status=${r.status}`);

// UI 接線
for (const [name, path] of [
  ["程式主線", "../src/pages/learn/LessonPage.tsx"],
  ["其他五主線", "../src/pages/learn/TrackLessonPage.tsx"],
]) {
  const src = readFileSync(new URL(path, import.meta.url), "utf8");
  check(`${name}有儲存進度按鈕`, src.includes("SaveProgressBar"));
  check(`${name}載入已存進度`, src.includes("fetchLessonDraft"));
}
const bar = readFileSync(new URL("../src/components/save-progress.tsx", import.meta.url), "utf8");
check("未儲存離開提醒", bar.includes("beforeunload"));
check("儲存失敗可重試提示", bar.includes("再按一次儲存進度"));

console.log(`\ntest-lesson-draft: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
