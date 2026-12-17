// 校內伺服器 Worker 端測試：HMAC 簽章、heartbeat/poll/result、檔案 token、
// 離線判定、Drive 遷移套用。用 mock D1（記憶體）跑 school-server.js。
// 用法：node scripts/test-school-server.mjs
import {
  verifyServerSignature, signFileToken, verifyFileToken, readServerState,
  enqueueServerJob, waitServerJob, handleServerHeartbeat, handleServerPoll,
  handleServerResult, listLegacyDriveRefs,
} from "../worker/src/school-server.js";
import { createHmac } from "node:crypto";

let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}`); }
}

// ---- mock D1：只支援本模組用到的 SQL 形狀 ----
function mockDb() {
  const state = { server_state: null, jobs: new Map(), courses: [], subs: [], signoffs: [], map: new Map(), files: new Map() };
  const prepare = (sql) => {
    const bound = (...args) => ({
      async first() {
        if (sql.includes("FROM server_state")) return state.server_state;
        if (sql.includes("FROM server_jobs WHERE id")) return state.jobs.get(args[0]) || null;
        if (sql.includes("status = 'pending'")) {
          const pending = [...state.jobs.values()]
            .filter((j) => j.status === "pending" && j.expires_at > args[0])
            .sort((a, b) => a.created_at.localeCompare(b.created_at));
          return pending[0] || null;
        }
        return null;
      },
      async all() {
        if (sql.includes("FROM courses")) return { results: state.courses };
        if (sql.includes("FROM team_submissions")) {
          return { results: sql.includes("instr")
            ? state.subs.filter((s) => s.drive_images && s.drive_images.includes(args[0]))
            : state.subs };
        }
        if (sql.includes("FROM signoff_submissions")) return { results: state.signoffs };
        return { results: [] };
      },
      async run() {
        if (sql.startsWith("INSERT INTO server_state") || sql.includes("INTO server_state")) {
          state.server_state = {
            tunnel_url: args[0], capabilities_json: args[1], storage_json: args[2],
            version: args[3], last_seen_at: args[4],
          };
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE server_state SET last_seen_at")) {
          if (state.server_state) state.server_state.last_seen_at = args[0];
          return { meta: { changes: state.server_state ? 1 : 0 } };
        }
        if (sql.startsWith("INSERT INTO server_jobs")) {
          state.jobs.set(args[0], {
            id: args[0], type: args[1], payload_json: args[2], status: "pending",
            created_at: args[3], expires_at: args[4],
          });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("SET status = 'claimed'")) {
          const job = state.jobs.get(args[1]);
          if (job && job.status === "pending") {
            job.status = "claimed"; job.claimed_at = args[0];
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        }
        if (sql.startsWith("UPDATE server_jobs SET status = ?")) {
          const job = state.jobs.get(args[4]);
          if (job) {
            job.status = args[0]; job.result_json = args[1];
            job.error = args[2]; job.completed_at = args[3];
          }
          return { meta: { changes: 1 } };
        }
        if (sql.includes("INTO drive_migration_map")) {
          state.map.set(args[0], { server_file_id: args[1] });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("INTO server_files")) {
          if (!state.files.has(args[0])) state.files.set(args[0], { id: args[0] });
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE courses SET drive_file_id")) {
          for (const c of state.courses) if (c.drive_file_id === args[1]) c.drive_file_id = args[0];
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE signoff_submissions SET file_url")) {
          const needle = args[1].replace(/%/g, "");
          for (const s of state.signoffs) if (s.file_url && s.file_url.includes(needle)) s.file_url = args[0];
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE team_submissions SET drive_images")) {
          const sub = state.subs.find((s) => s.id === args[1]);
          if (sub) sub.drive_images = args[0];
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      },
    });
    return { bind: bound, first: () => bound().first(), all: () => bound().all(), run: () => bound().run() };
  };
  return { prepare, _state: state };
}

const secret = "test-secret-at-least-32-characters-long!!";
const env = { SCHOOL_SERVER_SECRET: secret, DB: mockDb() };
const sign = (body, ts = Math.floor(Date.now() / 1000)) => ({
  "X-Server-Timestamp": String(ts),
  "X-Server-Signature": createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex"),
});
const req = (headers) => ({ headers: { get: (k) => headers[k] || null } });

console.log("\n== 簽章 ==");
{
  const body = JSON.stringify({ tunnelUrl: "https://abc.trycloudflare.com" });
  check("正確簽章通過", (await verifyServerSignature(env, req(sign(body)), body)).ok);
  check("竄改 body 拒絕 401", (await verifyServerSignature(env, req(sign(body)), body + "x")).status === 401);
  check("無簽章 401", (await verifyServerSignature(env, req({}), body)).status === 401);
  check("過期時間戳 401",
    (await verifyServerSignature(env, req(sign(body, Math.floor(Date.now() / 1000) - 3600)), body)).status === 401);
  const noSecret = { DB: env.DB };
  check("未設定密鑰 503", (await verifyServerSignature(noSecret, req(sign(body)), body)).status === 503);
}

console.log("\n== heartbeat / 狀態 / 佇列 ==");
{
  check("heartbeat 前離線", !(await readServerState(env)).online);
  await handleServerHeartbeat(env, {
    tunnelUrl: "https://abc.trycloudflare.com", version: "1.0.0",
    capabilities: { judge: true, sim: true, files: true, mail: true },
    storage: { usedBytes: 10, quotaBytes: 1000 },
  });
  const state = await readServerState(env);
  check("heartbeat 後在線 + tunnel", state.online && state.tunnelUrl === "https://abc.trycloudflare.com");
  check("mail 能力", state.capabilities.mail === true);

  const jobId = await enqueueServerJob(env, "judge", { code: "class Main{}" });
  check("enqueue 成功", !!jobId);
  const poll = await handleServerPoll(env, { waitMs: 0 });
  check("poll 領到工作", poll.job && poll.job.id === jobId && poll.job.type === "judge");
  const poll2 = await handleServerPoll(env, { waitMs: 0 });
  check("不重複領取", poll2.job === null);
  const result = await handleServerResult(env, {
    jobId, ok: true, result: { runs: [{ statusId: 3, stdout: "hi\n" }] },
  });
  check("result 回報", result.ok);
  const waited = await waitServerJob(env, jobId, 1000);
  check("wait 取得結果", waited.ok && waited.result.runs[0].stdout === "hi\n");
  const dup = await handleServerResult(env, { jobId, ok: true, result: {} });
  check("重複 result 忽略", dup.ok && dup.duplicate === true);
}

console.log("\n== 檔案 token ==");
{
  const token = await signFileToken(env, {
    fileId: "a".repeat(32), op: "download", uid: "stu1",
    exp: Math.floor(Date.now() / 1000) + 600,
  });
  check("正確 token 通過", !!(await verifyFileToken(env, token, "download")));
  check("uid 相符通過", !!(await verifyFileToken(env, token, "download", "stu1")));
  check("uid 不符拒絕", !(await verifyFileToken(env, token, "download", "stu2")));
  check("op 不符拒絕", !(await verifyFileToken(env, token, "delete")));
  check("竄改拒絕", !(await verifyFileToken(env, token.slice(0, -2) + "00", "download")));
  const expired = await signFileToken(env, {
    fileId: "a".repeat(32), op: "download", uid: "stu1",
    exp: Math.floor(Date.now() / 1000) - 10,
  });
  check("過期拒絕", !(await verifyFileToken(env, expired, "download")));
  const noUid = await signFileToken(env, {
    fileId: "a".repeat(32), op: "download",
    exp: Math.floor(Date.now() / 1000) + 600,
  });
  check("缺 uid 拒絕", !(await verifyFileToken(env, noUid, "download")));
  const noExp = await signFileToken(env, {
    fileId: "a".repeat(32), op: "download", uid: "stu1",
  });
  check("缺 exp 拒絕", !(await verifyFileToken(env, noExp, "download")));
}

console.log("\n== Drive 遷移 ==");
{
  const driveId = "1AbCdEfGhIjKlMnOpQrStUv";
  env.DB._state.courses.push({ drive_file_id: driveId, file_name: "lesson.mp4", file_type: "video/mp4", file_size: 123 });
  env.DB._state.subs.push({ id: "sub1", drive_images: JSON.stringify({ preview: driveId }) });
  env.DB._state.signoffs.push({ file_url: `https://drive.google.com/file/d/${driveId}/view`, file_name: "photo.jpg" });
  const refs = await listLegacyDriveRefs(env);
  check("盤點 1 個舊檔三處參照", refs.length === 1 && refs[0].sources.length === 3);

  const newFileId = "b".repeat(32);
  const jobId = await enqueueServerJob(env, "migrate-drive", {
    driveFileId: driveId, newFileId, name: "lesson.mp4", type: "video/mp4",
  });
  await handleServerPoll(env, { waitMs: 0 });
  await handleServerResult(env, { jobId, ok: true, result: { fileId: newFileId, size: 123 } });
  check("課程連結改 srv:", env.DB._state.courses[0].drive_file_id === `srv:${newFileId}`);
  check("繳交圖片改 srv:", JSON.parse(env.DB._state.subs[0].drive_images).preview === `srv:${newFileId}`);
  check("簽核附件改 srv:", env.DB._state.signoffs[0].file_url === `srv:${newFileId}`);
  check("對照表已寫", env.DB._state.map.get(driveId)?.server_file_id === newFileId);
  check("遷移後盤點歸零", (await listLegacyDriveRefs(env)).length === 0);
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
