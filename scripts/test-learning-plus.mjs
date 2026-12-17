// 學習強化測試（2026-12-17）：錯題本間隔複習、程式碼審查、成就證書分享。
// node:sqlite 模擬 D1（全部 migrations），不連正式環境。
// 用法：node scripts/test-learning-plus.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { seedSession, authHeaders } from "./auth-test-helper.mjs";
import { buildCertificatePdf } from "../src/lib/certificate-pdf.ts";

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
const now = new Date().toISOString();
function seed(id, name, role, officer = false) {
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at, approval_status) VALUES (?, ?, ?, ?, ?, 'approved')")
    .run(id, name, `${id}@example.com`, role, now);
  if (officer) {
    db.prepare("INSERT INTO team_members (profile_id, team_role, updated_at) VALUES (?, 'officer', ?)")
      .run(id, now);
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

console.log("\n== 未登入 401（公開證書除外）==");
for (const p of ["/api/learning/wrong-book", "/api/learning/code-review/mine",
  "/api/learning/code-review/targets", "/api/learning/certificates"]) {
  const r = await call("GET", p, null);
  check(`GET ${p} 未登入 401`, r.status === 401, `status=${r.status}`);
}
let r = await call("GET", "/api/public/certificate/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", null);
check("公開證書假 token 404（不洩個資）", r.status === 404 && !JSON.stringify(r.data).includes("學員"));

console.log("\n== 錯題本收集與不洩答案 ==");
const wrongBody = {
  track: "machining", lessonId: "machining-1", lessonTitle: "安全",
  questions: [{
    question: "進加工區前最先要做什麼？",
    options: ["戴護目鏡並確認安全規範", "直接開機", "戴手套操作旋轉機具"],
    answerIndex: 0, chosenIndex: 1, chosenText: "直接開機",
    explanation: "安全規範與護目鏡是第一步。", hint: "想想安全課的第一原則。",
  }],
};
r = await call("POST", "/api/learning/wrong-book/record", "stu1", wrongBody);
check("答錯自動收集 1 題", r.status === 200 && r.data.recorded === 1, JSON.stringify(r.data));
r = await call("POST", "/api/learning/wrong-book/record", "stu1", {
  ...wrongBody,
  questions: [{ ...wrongBody.questions[0], chosenIndex: 0, chosenText: "戴護目鏡並確認安全規範" }],
});
check("答對不收集（rejected）", r.data.recorded === 0 && r.data.rejected === 1);
r = await call("POST", "/api/learning/wrong-book/record", "stu1", {
  track: "machining", lessonId: "machining-99", questions: wrongBody.questions,
});
check("假課程 id 400", r.status === 400);
r = await call("GET", "/api/learning/wrong-book", "stu1");
check("本人看得到錯題（主線/課程/錯次/到期）",
  r.status === 200 && r.data.items.length === 1
  && r.data.items[0].track === "machining" && r.data.items[0].wrongCount === 1
  && r.data.items[0].nextReviewAt && r.data.summary.active === 1);
check("列表不回正解與詳解",
  !("answerIndex" in r.data.items[0]) && !("explanation" in r.data.items[0])
  && !JSON.stringify(r.data).includes("安全規範與護目鏡是第一步"));
const itemId = r.data.items[0].id;
r = await call("GET", "/api/learning/wrong-book", "stu2");
check("他人錯題本是空的（僅本人）", r.data.items.length === 0);

console.log("\n== 間隔複習 ==");
r = await call("POST", `/api/learning/wrong-book/${itemId}/review`, "stu1", { chosenIndex: 0 });
check("未到期複習 409 not_due", r.status === 409 && r.data.error === "not_due");
r = await call("POST", `/api/learning/wrong-book/${itemId}/review`, "stu2", { chosenIndex: 0 });
check("他人複習我的錯題 404", r.status === 404);
// 模擬到期
const due = () => db.prepare(
  "UPDATE quiz_wrong_items SET next_review_at = ? WHERE id = ?")
  .run(new Date(Date.now() - 1000).toISOString(), itemId);
due();
r = await call("POST", `/api/learning/wrong-book/${itemId}/review`, "stu1", { chosenIndex: 2 });
check("複習答錯：只給提示、不給正解/詳解、間隔重置",
  r.status === 200 && r.data.correct === false && r.data.hint.includes("安全課")
  && !r.data.correctOption && !r.data.explanation
  && r.data.item.wrongCount === 2 && r.data.item.reviewLevel === 0
  && new Date(r.data.item.nextReviewAt).getTime() > Date.now());
due();
r = await call("POST", `/api/learning/wrong-book/${itemId}/review`, "stu1", { chosenIndex: 0 });
check("複習答對：給正解與詳解、間隔拉長到 1 天",
  r.data.correct === true && r.data.correctOption.includes("護目鏡")
  && r.data.explanation.includes("第一步") && r.data.item.reviewLevel === 1
  && new Date(r.data.item.nextReviewAt).getTime() > Date.now() + 20 * 3600 * 1000);
// 連續答對到精通（3 天、7 天、精通）
for (const expectLevel of [2, 3]) {
  due();
  r = await call("POST", `/api/learning/wrong-book/${itemId}/review`, "stu1", { chosenIndex: 0 });
  check(`間隔拉長 level=${expectLevel}`, r.data.correct && r.data.item.reviewLevel === expectLevel);
}
due();
r = await call("POST", `/api/learning/wrong-book/${itemId}/review`, "stu1", { chosenIndex: 0 });
check("最後一輪答對精通移出", r.data.mastered === true && r.data.item.masteredAt);
r = await call("GET", "/api/learning/wrong-book?status=active", "stu1");
check("精通後待複習為空", r.data.items.length === 0 && r.data.summary.mastered === 1);
r = await call("POST", "/api/learning/wrong-book/record", "stu1", wrongBody);
check("精通後測驗再錯重新加入", r.data.recorded === 1);
r = await call("GET", "/api/learning/wrong-book", "stu1");
check("重新加入錯次累計且 level 重置",
  r.data.items[0].wrongCount === 3 && r.data.items[0].reviewLevel === 0
  && r.data.items[0].masteredAt === null);
r = await call("DELETE", `/api/learning/wrong-book/${itemId}`, "stu2");
check("他人不可刪我的錯題 404", r.status === 404);
r = await call("DELETE", `/api/learning/wrong-book/${itemId}`, "stu1");
check("本人可移除錯題", r.status === 200);

console.log("\n== 程式碼審查權限與串 ==");
db.prepare(`INSERT INTO robot_code (profile_id, lesson_id, code, passed_code, passed, attempts, updated_at)
  VALUES ('stu1', 'java-1', 'class A {}', 'class A { int x; }', 1, 2, ?),
         ('officer1', 'java-1', 'class B {}', NULL, 0, 1, ?)`).run(now, now);
r = await call("GET", "/api/learning/code-review/targets", "stu1");
check("學員不可看全員清單 403", r.status === 403);
r = await call("GET", "/api/learning/code-review/targets", "officer1");
check("幹部看批改清單（無 email）",
  r.status === 200 && r.data.targets.length === 2
  && !JSON.stringify(r.data).includes("@example.com"));
r = await call("POST", "/api/learning/code-review", "stu1",
  { profileId: "stu1", lessonId: "java-1", body: "自己批改" });
check("學員不可新增批改 403", r.status === 403);
r = await call("POST", "/api/learning/code-review", "officer1",
  { profileId: "officer1", lessonId: "java-1", body: "批改自己" });
check("幹部不可批改自己 403", r.status === 403);
r = await call("POST", "/api/learning/code-review", "officer1",
  { profileId: "stu1", lessonId: "java-1", body: "變數命名可以更清楚，型別用對了。" });
check("幹部批改學員程式 201（含快照）",
  r.status === 201 && r.data.review.codeSnapshot.includes("class A"), JSON.stringify(r.data));
const rootId = r.data.review.id;
r = await call("GET", "/api/learning/code-review?profileId=stu1&lessonId=java-1", "stu2");
check("學員不可看他人審查 403", r.status === 403);
r = await call("GET", "/api/learning/code-review?profileId=stu1&lessonId=java-1", "stu1");
check("學員看自己收到的審查與程式",
  r.status === 200 && r.data.reviews.length === 1 && r.data.code.passed === true);
r = await call("GET", "/api/learning/code-review/mine", "stu1");
check("我收到的審查彙總", r.data.lessons.length === 1 && r.data.lessons[0].threads === 1);
const notif = db.prepare(
  "SELECT COUNT(*) AS n FROM notifications WHERE profile_id = 'stu1' AND kind = 'code_review'").get();
check("批改通知學員（站內訊息匣）", notif.n >= 1);
r = await call("POST", "/api/learning/code-review", "stu1",
  { profileId: "stu1", lessonId: "java-1", body: "謝謝，我改好了。", parentId: rootId });
check("學員回覆自己的審查", r.status === 201 && r.data.review.parentId === rootId);
const replyId = r.data.review.id;
r = await call("POST", "/api/learning/code-review", "stu2",
  { profileId: "stu1", lessonId: "java-1", body: "亂入", parentId: rootId });
check("他人不可回覆別人的審查串 403", r.status === 403);
r = await call("PUT", `/api/learning/code-review/${rootId}`, "stu1", { body: "竄改" });
check("非作者不可改留言 403", r.status === 403);
r = await call("PUT", `/api/learning/code-review/${rootId}`, "officer1", { body: "補充：命名用 camelCase。" });
check("作者可改自己的留言", r.status === 200 && r.data.review.body.includes("camelCase"));
r = await call("DELETE", `/api/learning/code-review/${replyId}`, "officer1");
check("幹部不可刪他人留言 403", r.status === 403);
r = await call("DELETE", `/api/learning/code-review/${replyId}`, "admin1");
check("管理員可刪留言", r.status === 200);
const audit = db.prepare(
  "SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'learning.code_review_delete'").get();
check("管理員刪除留審計", audit.n >= 1);
r = await call("DELETE", `/api/learning/code-review/${rootId}`, "officer1");
check("作者可刪自己的批改串", r.status === 200);

console.log("\n== 成就證書與分享（個資預設不公開）==");
r = await call("GET", "/api/learning/certificates", "stu1");
check("六主線證書狀態齊全",
  r.status === 200 && r.data.certificates.length === 6
  && r.data.certificates.every((c) => c.share.isPublic === false));
r = await call("POST", "/api/learning/certificates/machining/share", "stu1",
  { isPublic: true, consent: true });
check("未完成主線不可分享 409", r.status === 409);
// 加工 9 課全通過
for (let i = 1; i <= 9; i++) {
  db.prepare(`INSERT INTO track_progress (profile_id, track, lesson_id, status, attempts, updated_at)
    VALUES ('stu1', 'machining', ?, 'passed', 1, ?)`).run(`machining-${i}`, now);
}
r = await call("GET", "/api/learning/certificates", "stu1");
const mach = r.data.certificates.find((c) => c.track === "machining");
check("加工全完成證書資格", mach.eligible === true && mach.completedLessons === 9);
r = await call("POST", "/api/learning/certificates/machining/share", "stu1",
  { isPublic: true, consent: false });
check("未同意不可公開 400", r.status === 400);
r = await call("POST", "/api/learning/certificates/machining/share", "stu1",
  { isPublic: true, consent: true });
check("本人同意後開啟公開連結", r.status === 200 && r.data.isPublic === true && r.data.path.startsWith("/certificate/"));
const token = r.data.path.split("/").pop();
r = await call("GET", `/api/public/certificate/${token}`, null);
check("公開連結回姓名/主線（無 email/學號/id）",
  r.status === 200 && r.data.certificate.name === "學員甲"
  && r.data.certificate.track === "machining"
  && !JSON.stringify(r.data).includes("@") && !("profileId" in r.data.certificate));
r = await call("POST", "/api/learning/certificates/machining/share/regenerate", "stu1", {});
const token2 = r.data.path.split("/").pop();
check("重新產生連結換 token", r.status === 200 && token2 !== token);
r = await call("GET", `/api/public/certificate/${token}`, null);
check("舊連結失效 404", r.status === 404);
r = await call("POST", "/api/learning/certificates/machining/share", "stu1",
  { isPublic: false, consent: false });
check("關閉公開", r.status === 200 && r.data.isPublic === false);
r = await call("GET", `/api/public/certificate/${token2}`, null);
check("關閉後公開連結 404 不洩姓名",
  r.status === 404 && !JSON.stringify(r.data).includes("學員甲"));
r = await call("POST", "/api/learning/certificates/machining/share", "stu2",
  { isPublic: true, consent: true });
check("他人不能用我的完成紀錄分享（自己未完成 409）", r.status === 409);

console.log("\n== 證書 PDF 結構 ==");
const pdf = buildCertificatePdf(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 1080, 1350);
const pdfText = new TextDecoder("latin1").decode(pdf);
check("PDF header/xref/EOF 與 DCTDecode 圖片",
  pdfText.startsWith("%PDF-1.4") && pdfText.includes("/DCTDecode")
  && pdfText.includes("xref") && pdfText.trimEnd().endsWith("%%EOF"));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
