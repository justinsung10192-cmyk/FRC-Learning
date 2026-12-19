// 校內伺服器（Windows、無公網 IP）與 Cloudflare Worker 並行整合。
// 連線全 outbound：校內伺服器以 HMAC 簽章主動 heartbeat / long-poll 領工作
// （判題、行為模擬、寄信、Drive 遷移），影片/檔案經 cloudflared tunnel 直連。
// 伺服器離線時網站自動降級：判題退回免費 Judge0、模擬退回瀏覽器、
// 驗證碼自動關閉、上傳明確顯示不可用（不再使用 Google Drive）。
// 密鑰：Worker secret SCHOOL_SERVER_SECRET 與校內伺服器 config.json 同一組，
// 由安裝精靈產生後由管理者貼入 Cloudflare 後台；未設定時全部功能維持現況。

export const SERVER_ONLINE_WINDOW_MS = 90_000;
const JOB_TTL_MS = 10 * 60_000;

function b64urlEncode(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecodeText(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function hexEncode(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return hexEncode(new Uint8Array(sig));
}
function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function schoolServerConfigured(env) {
  return typeof env.SCHOOL_SERVER_SECRET === "string" && env.SCHOOL_SERVER_SECRET.length >= 32;
}

// 驗證校內伺服器請求簽章：X-Server-Timestamp（秒，±5 分鐘）+
// X-Server-Signature = HMAC(secret, ts + "." + rawBody)。回傳 {ok} 或 {status,error}。
export async function verifyServerSignature(env, request, rawBody) {
  const ts = request.headers.get("X-Server-Timestamp");
  const sig = request.headers.get("X-Server-Signature");
  if (!ts || !sig || !/^\d{10}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig)) {
    return { ok: false, status: 401, error: "unauthorized" };
  }
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) {
    return { ok: false, status: 401, error: "stale_timestamp" };
  }
  if (!schoolServerConfigured(env)) {
    return { ok: false, status: 503, error: "server_not_configured" };
  }
  const expected = await hmacHex(env.SCHOOL_SERVER_SECRET, `${ts}.${rawBody}`);
  if (!timingSafeEqualStr(expected, sig)) {
    return { ok: false, status: 401, error: "bad_signature" };
  }
  return { ok: true };
}

// 檔案 token（上傳/下載/刪除）：base64url(JSON) + "." + HMAC hex。
// 校內伺服器以同一密鑰驗證；token 綁定 fileId + op + uid（簽發對象）
// 與到期時間 exp（三者皆必填，缺一律拒絕，未授權不可下載）。
// 注意：uid 是簽發綁定與審計依據；校內伺服器無使用者 session，
// 無法驗證持有人身分，洩漏的下載網址在 exp 前仍可被他人使用，
// 故下載/刪除 token 一律短效（Worker 端 15 分鐘內）。
export async function signFileToken(env, payload) {
  const head = b64urlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacHex(env.SCHOOL_SERVER_SECRET, head);
  return `${head}.${sig}`;
}
export async function verifyFileToken(env, token, op, expectedUid) {
  if (!schoolServerConfigured(env) || typeof token !== "string") return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const head = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = await hmacHex(env.SCHOOL_SERVER_SECRET, head);
  if (!timingSafeEqualStr(expected, sig)) return null;
  try {
    const payload = JSON.parse(b64urlDecodeText(head));
    if (payload.op !== op || !/^[0-9a-f]{32}$/.test(payload.fileId || "")) return null;
    if (typeof payload.uid !== "string" || !payload.uid) return null;
    if (expectedUid !== undefined && payload.uid !== expectedUid) return null;
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)
        || payload.exp * 1000 <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

// 讀伺服器狀態（server_state 單列）；表不存在（migration 未套用）回離線。
export async function readServerState(env) {
  if (!schoolServerConfigured(env) || !env.DB) {
    return { configured: false, online: false, tunnelUrl: null, capabilities: {}, storage: null, lastSeenAt: null };
  }
  try {
    const row = await env.DB.prepare(
      "SELECT tunnel_url, capabilities_json, storage_json, version, last_seen_at FROM server_state WHERE id = 1",
    ).first();
    if (!row || !row.last_seen_at) {
      return { configured: true, online: false, tunnelUrl: null, capabilities: {}, storage: null, lastSeenAt: null };
    }
    const online = Date.now() - Date.parse(row.last_seen_at) <= SERVER_ONLINE_WINDOW_MS;
    let capabilities = {};
    let storage = null;
    try { capabilities = JSON.parse(row.capabilities_json || "{}"); } catch { /* 忽略 */ }
    try { storage = JSON.parse(row.storage_json || "null"); } catch { /* 忽略 */ }
    return {
      configured: true, online,
      tunnelUrl: online ? row.tunnel_url : null,
      capabilities, storage, version: row.version || null,
      lastSeenAt: row.last_seen_at,
    };
  } catch {
    return { configured: true, online: false, tunnelUrl: null, capabilities: {}, storage: null, lastSeenAt: null };
  }
}

function newJobId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return hexEncode(bytes);
}

// 建立佇列工作；伺服器離線直接回 null（呼叫端走備援）。
export async function enqueueServerJob(env, type, payload) {
  const state = await readServerState(env);
  if (!state.online) return null;
  const id = newJobId();
  const now = new Date();
  try {
    await env.DB.prepare(
      "INSERT INTO server_jobs (id, type, payload_json, status, created_at, expires_at) VALUES (?, ?, ?, 'pending', ?, ?)",
    ).bind(id, type, JSON.stringify(payload), now.toISOString(),
      new Date(now.getTime() + JOB_TTL_MS).toISOString()).run();
  } catch {
    return null;
  }
  return id;
}

// 等待工作結果（D1 輪詢）；逾時回 null，呼叫端走備援（伺服器之後完成也無妨）。
export async function waitServerJob(env, jobId, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let row;
    try {
      row = await env.DB.prepare(
        "SELECT status, result_json, error FROM server_jobs WHERE id = ?",
      ).bind(jobId).first();
    } catch {
      return null;
    }
    if (!row) return null;
    if (row.status === "done") {
      try { return { ok: true, result: JSON.parse(row.result_json || "null") }; }
      catch { return { ok: true, result: null }; }
    }
    if (row.status === "failed") return { ok: false, error: row.error || "server_job_failed" };
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return null;
}

export async function runServerJob(env, type, payload, timeoutMs) {
  const jobId = await enqueueServerJob(env, type, payload);
  if (!jobId) return null;
  return waitServerJob(env, jobId, timeoutMs);
}

// heartbeat：登記 tunnel 網址與能力（mail/judge/sim/files）。
export async function handleServerHeartbeat(env, body) {
  const now = new Date().toISOString();
  const tunnelUrl = typeof body.tunnelUrl === "string" && /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(body.tunnelUrl)
    ? body.tunnelUrl.replace(/\/+$/, "") : null;
  await env.DB.prepare(
    `INSERT INTO server_state (id, tunnel_url, capabilities_json, storage_json, version, last_seen_at, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET tunnel_url = excluded.tunnel_url,
       capabilities_json = excluded.capabilities_json, storage_json = excluded.storage_json,
       version = excluded.version, last_seen_at = excluded.last_seen_at, updated_at = excluded.updated_at`,
  ).bind(
    tunnelUrl,
    JSON.stringify(body.capabilities && typeof body.capabilities === "object" ? body.capabilities : {}),
    JSON.stringify(body.storage && typeof body.storage === "object" ? body.storage : null),
    typeof body.version === "string" ? body.version.slice(0, 64) : null,
    now, now,
  ).run();
  // 順手清過期工作（量小、每 heartbeat 一次）。
  await env.DB.prepare(
    "DELETE FROM server_jobs WHERE expires_at <= ? AND status IN ('pending','claimed')",
  ).bind(now).run().catch(() => {});
  await env.DB.prepare(
    "DELETE FROM server_jobs WHERE status IN ('done','failed') AND completed_at <= ?",
  ).bind(new Date(Date.now() - 24 * 3600_000).toISOString()).run().catch(() => {});
  return { ok: true, serverTime: now };
}

// long-poll 領工作：原子 claim 一筆 pending（條件 UPDATE 防重複領取）。
export async function handleServerPoll(env, body) {
  const waitMs = Math.min(Math.max(Number(body.waitMs) || 0, 0), 25_000);
  const deadline = Date.now() + waitMs;
  // poll 本身也是心跳（更新 last_seen，但不覆蓋 tunnel 網址）。
  await env.DB.prepare(
    "UPDATE server_state SET last_seen_at = ? WHERE id = 1",
  ).bind(new Date().toISOString()).run().catch(() => {});
  for (;;) {
    const now = new Date().toISOString();
    const row = await env.DB.prepare(
      // meeting-record-start/stop 是給 Discord bot 的錄音指令（bot 以
      // /api/bot-meeting/poll 領取），校內伺服器不領、也不標失敗。
      "SELECT id, type, payload_json FROM server_jobs WHERE status = 'pending' AND expires_at > ? AND type NOT IN ('meeting-record-start', 'meeting-record-stop') ORDER BY created_at ASC LIMIT 1",
    ).bind(now).first();
    if (row) {
      const claim = await env.DB.prepare(
        "UPDATE server_jobs SET status = 'claimed', claimed_at = ? WHERE id = ? AND status = 'pending'",
      ).bind(now, row.id).run();
      if (claim.meta && claim.meta.changes > 0) {
        let payload = null;
        try { payload = JSON.parse(row.payload_json); } catch { /* 忽略 */ }
        return { ok: true, job: { id: row.id, type: row.type, payload } };
      }
      continue; // 被別人領走，再找下一筆
    }
    if (Date.now() >= deadline) return { ok: true, job: null };
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

// 回報結果；migrate-drive 成功時套用連結更新（備份對照表 drive_migration_map）。
export async function handleServerResult(env, body) {
  const jobId = typeof body.jobId === "string" ? body.jobId : "";
  if (!/^[0-9a-f]{32}$/.test(jobId)) return { ok: false, status: 400, error: "bad_job_id" };
  const row = await env.DB.prepare(
    "SELECT id, type, payload_json, status FROM server_jobs WHERE id = ?",
  ).bind(jobId).first();
  if (!row) return { ok: false, status: 404, error: "job_not_found" };
  if (row.status === "done" || row.status === "failed") return { ok: true, duplicate: true };
  const now = new Date().toISOString();
  const ok = body.ok === true;
  await env.DB.prepare(
    "UPDATE server_jobs SET status = ?, result_json = ?, error = ?, completed_at = ?, payload_json = '{}' WHERE id = ?",
  ).bind(
    ok ? "done" : "failed",
    ok ? JSON.stringify(body.result ?? null).slice(0, 200_000) : null,
    ok ? null : String(body.error || "failed").slice(0, 500),
    now, jobId,
  ).run();
  if (ok && row.type === "migrate-drive") {
    try {
      const payload = JSON.parse(row.payload_json);
      await applyDriveMigration(env, payload, body.result || {});
    } catch { /* 遷移套用失敗不影響結果回報，管理者可重跑 */ }
  }
  return { ok: true };
}

// 把既有 Drive 參照改指向校內儲存（srv:<fileId>），先寫對照表可回復。
export async function applyDriveMigration(env, payload, result) {
  const driveFileId = payload.driveFileId;
  const newFileId = result.fileId || payload.newFileId;
  if (!driveFileId || !newFileId) return;
  const srvRef = `srv:${newFileId}`;
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO drive_migration_map (drive_file_id, server_file_id, file_name, size, migrated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(drive_file_id) DO UPDATE SET server_file_id = excluded.server_file_id,
       migrated_at = excluded.migrated_at`,
  ).bind(driveFileId, newFileId, payload.name || null,
    Number.isFinite(result.size) ? result.size : null, now).run();
  await env.DB.prepare(
    "INSERT OR IGNORE INTO server_files (id, name, type, size, owner_id, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
  ).bind(newFileId, payload.name || "migrated-file", payload.type || null,
    Number.isFinite(result.size) ? result.size : null, now).run().catch(() => {});
  // courses.drive_file_id（欄位沿用，值改 srv: 前綴）
  await env.DB.prepare(
    "UPDATE courses SET drive_file_id = ? WHERE drive_file_id = ?",
  ).bind(srvRef, driveFileId).run().catch(() => {});
  // signoff_submissions.file_url（舊值為 Drive 連結或 id）
  await env.DB.prepare(
    "UPDATE signoff_submissions SET file_url = ? WHERE file_url LIKE ?",
  ).bind(srvRef, `%${driveFileId}%`).run().catch(() => {});
  // team_submissions.drive_images JSON：逐筆替換字串值
  const subs = await env.DB.prepare(
    "SELECT id, drive_images FROM team_submissions WHERE drive_images IS NOT NULL AND instr(drive_images, ?) > 0",
  ).bind(driveFileId).all().catch(() => ({ results: [] }));
  for (const s of subs.results || []) {
    try {
      const obj = JSON.parse(s.drive_images);
      let changed = false;
      for (const k of Object.keys(obj)) {
        if (typeof obj[k] === "string" && obj[k].includes(driveFileId)) {
          obj[k] = srvRef;
          changed = true;
        }
      }
      if (changed) {
        await env.DB.prepare("UPDATE team_submissions SET drive_images = ? WHERE id = ?")
          .bind(JSON.stringify(obj), s.id).run();
      }
    } catch { /* 忽略壞 JSON */ }
  }
}

// 盤點既有 Drive 參照（遷移前唯讀保留、後台標示待遷移）。
export async function listLegacyDriveRefs(env) {
  const refs = new Map();
  const add = (id, source) => {
    if (!id || typeof id !== "string" || id.startsWith("srv:")) return;
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(id)) return;
    if (!refs.has(id)) refs.set(id, { driveFileId: id, sources: [] });
    refs.get(id).sources.push(source);
  };
  try {
    const courses = await env.DB.prepare(
      "SELECT drive_file_id, file_name, file_type, file_size FROM courses WHERE drive_file_id IS NOT NULL AND drive_file_id NOT LIKE 'srv:%'",
    ).all();
    for (const c of courses.results || []) {
      add(c.drive_file_id, "courses");
      const ref = refs.get(c.drive_file_id);
      if (ref) { ref.name = c.file_name; ref.type = c.file_type; ref.size = c.file_size; }
    }
  } catch { /* 表不存在 */ }
  try {
    const subs = await env.DB.prepare(
      "SELECT drive_images FROM team_submissions WHERE drive_images IS NOT NULL",
    ).all();
    for (const s of subs.results || []) {
      try {
        const obj = JSON.parse(s.drive_images);
        for (const v of Object.values(obj)) {
          if (typeof v === "string") {
            const m = v.match(/drive\.google\.com\/(?:file\/d\/|.*[?&]id=)([A-Za-z0-9_-]{10,200})/);
            add(m ? m[1] : v, "team_submissions");
          }
        }
      } catch { /* 忽略 */ }
    }
  } catch { /* 表不存在 */ }
  try {
    const signoffs = await env.DB.prepare(
      "SELECT file_url, file_name FROM signoff_submissions WHERE file_url IS NOT NULL AND file_url NOT LIKE 'srv:%'",
    ).all();
    for (const s of signoffs.results || []) {
      const m = String(s.file_url).match(/drive\.google\.com\/(?:file\/d\/|.*[?&]id=)([A-Za-z0-9_-]{10,200})/);
      if (m) {
        add(m[1], "signoff_submissions");
        const ref = refs.get(m[1]);
        if (ref && !ref.name) ref.name = s.file_name;
      }
    }
  } catch { /* 表不存在 */ }
  return [...refs.values()];
}
