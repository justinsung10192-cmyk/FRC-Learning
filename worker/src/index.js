// FRC 程式教學網站後端：Cloudflare Workers + D1
// API：profiles、assignments、submissions、progress、settings
// 帳號：Email 驗證碼註冊 + 密碼登入（PBKDF2），opaque session token（Bearer）鑑權；
// 第一個建立的帳號固定為初始管理者。舊免密碼帳號登入時強制走驗證碼更新流程。
// 寄信可插拔：設定 RESEND_API_KEY + EMAIL_FROM 後自動寄碼；未設定時管理者在管理頁看碼轉交。
// CORS 只允許正式前端網域（https://frc7526.com、www、舊 pages.dev 及其預覽子網域）呼叫，
// 其他來源的瀏覽器請求會被擋下；不帶 Origin 的請求（例如 curl）不受影響。
// 所有寫入端點都會驗證欄位型別、長度與數值範圍；不存在的帳號／作業／繳交一律回 404，
// 不會寫入孤兒資料；未預期的資料庫錯誤一律回通用 500，不洩漏內部錯誤細節。

import { OJ_PROBLEMS } from "./oj-problems.js";
import { ROBOT_PROBLEMS } from "./robot-problems.js";
import { getJudge0Pool, JudgeBusyError } from "./judge0-pool.js";
import {
  handleCourseRoutes, getActiveCourse,
  programmingLessonIdsFrom, simLessonIdsFrom,
} from "./course-content.js";
import {
  readServerState, runServerJob, enqueueServerJob, verifyServerSignature, signFileToken,
  handleServerHeartbeat, handleServerPoll, handleServerResult, listLegacyDriveRefs,
  schoolServerConfigured,
} from "./school-server.js";
import { handleLearningRoutes } from "./learning-plus.js";
import { handleLegacyRoutes } from "./legacy.js";
import { handleMeetingAiRoutes, cleanupExpiredMeetingAi } from "./meeting-ai.js";

const ALLOWED_ORIGINS = ["https://frc7526.com", "https://www.frc7526.com", "https://frc-learning.pages.dev"];

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  try {
    const u = new URL(origin);
    return u.protocol === "https:" && u.hostname.endsWith(".frc-learning.pages.dev");
  } catch {
    return false;
  }
}

function corsHeaders(request) {
  const origin = request ? request.headers.get("Origin") : null;
  return {
    "Access-Control-Allow-Origin": origin && isAllowedOrigin(origin) ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Bot-Secret, X-Site-Unlock",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin",
    "Content-Type": "application/json",
    // API 回應含個資/進度，一律不快取；nosniff/frame 保護避免被當文件嵌入。
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'"
  };
}

function jsonResponse(data, status = 200, request) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders(request) });
}

function errorResponse(message, status = 400, request) {
  return jsonResponse({ ok: false, error: message }, status, request);
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function requireFields(body, fields) {
  return fields.every((f) => body && body[f] !== undefined && body[f] !== "" && body[f] !== null);
}

// 欄位驗證小工具：擋下錯型別、超長字串與不合理數值。
function isNonEmptyString(v, max) {
  return typeof v === "string" && v.length > 0 && v.length <= max;
}

function isValidEmail(email) {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ---- 整併版新增小工具（隊務端點共用；A 的小工具一字未動） ----
function newId() {
  return crypto.randomUUID();
}

function isJsonObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// 白板 scene_data（便條＋畫布筆觸）JSON 字元上限，與前端 SCENE_DATA_MAX_CHARS 一致。
const SCENE_DATA_MAX_CHARS = 1_500_000;
function sceneDataTooLarge(sceneData) {
  return sceneData != null && JSON.stringify(sceneData).length > SCENE_DATA_MAX_CHARS;
}

function isStringArray(v, maxItem = 200, maxCount = 200) {
  return Array.isArray(v) && v.length <= maxCount && v.every((x) => typeof x === "string" && x.length <= maxItem);
}

// 大型 JSON 欄位大小上限（字元數）：避免單一請求把超大物件塞進 D1。
function jsonTooLarge(v, maxChars) {
  return v != null && JSON.stringify(v).length > maxChars;
}

function parseJsonText(text, fallback) {
  if (text == null || text === "") return fallback;
  try {
    const v = JSON.parse(text);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

async function getProfile(env, id) {
  if (!id) return null;
  return await env.DB.prepare("SELECT id, name, email, role, created_at FROM profiles WHERE id = ?").bind(id).first();
}

async function isOfficer(env, profileId) {
  if (!profileId) return false;
  const row = await env.DB.prepare("SELECT team_role FROM team_members WHERE profile_id = ?").bind(profileId).first();
  return !!row && row.team_role === "officer";
}

function isBot(request, env) {
  const secret = env.BOT_SECRET;
  if (!secret) return false;
  // timingSafeEqual 定義於下方登入系統段（function 宣告會 hoist）。
  return timingSafeEqual(request.headers.get("X-Bot-Secret"), secret);
}

// ---- 登入系統（Email 驗證碼 + 密碼 + opaque session token）----
// 密碼：PBKDF2-HMAC-SHA256，100,000 iterations（Cloudflare Workers 上限即 100k，超過會拋錯），16 bytes 隨機鹽，
// password_hash 存 "pbkdf2$<iterations>$<base64 衍生金鑰>"，password_salt 存 base64 鹽。
// 驗證碼：6 位數，DB 存 SHA-256(email:purpose:code) 供比對；另存 AES-GCM 加密碼
// （key 由 CODE_ENCRYPTION_KEY 或既有 secret 衍生）供管理者在寄信未設定時查看轉交；
// 完全無 secret 時存 "plain:" 明文（僅 admin API 可讀、記錄存取、10 分鐘過期）。
// 風險取捨：DB 外洩且 secret 同時外洩時，未過期碼可被解密（效期僅 10 分鐘）；
// 寄信設定完成後管理頁仍可看碼作為備援，存取一律寫 admin_code_views。
// Session：32 bytes 隨機 token，DB 只存 SHA-256 hash，效期 30 天，登出即撤銷。
const PBKDF2_ITERATIONS = 100000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;
const CODE_RESEND_INTERVAL_MS = 60 * 1000;
const CODE_DAILY_LIMIT = 10;

function normalizeEmail(email) {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}
function b64encode(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function b64decode(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64urlEncode(bytes) {
  return b64encode(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return {
    passwordHash: `pbkdf2$${PBKDF2_ITERATIONS}$${b64encode(new Uint8Array(bits))}`,
    passwordSalt: b64encode(salt),
  };
}
async function verifyPassword(password, storedHash, storedSalt) {
  if (!storedHash || !storedSalt) return false;
  const parts = String(storedHash).split("$");
  if (parts.length !== 3 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  // 上限 100k（Workers PBKDF2 上限）：DB 被竄改成天文數字時不讓登入變成 DoS。
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 100000) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  let salt;
  try { salt = b64decode(storedSalt); } catch { return false; }
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return timingSafeEqual(b64encode(new Uint8Array(bits)), parts[2]);
}
function isStrongEnoughPassword(pw) {
  return typeof pw === "string" && pw.length >= 8 && pw.length <= 200;
}
async function getProfileByEmail(env, email) {
  return await env.DB.prepare(
    "SELECT id, name, email, role, created_at, email_verified, password_hash, password_salt, approval_status FROM profiles WHERE lower(email) = ?"
  ).bind(email).first();
}
function publicProfile(row) {
  return row ? { id: row.id, name: row.name, email: row.email, role: row.role, created_at: row.created_at, approval_status: row.approval_status || "approved" } : null;
}
async function issueSession(env, profileId) {
  const token = b64urlEncode(crypto.getRandomValues(new Uint8Array(32)));
  const now = new Date();
  await env.DB.prepare("INSERT INTO sessions (token_hash, profile_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256Hex(token), profileId, new Date(now.getTime() + SESSION_TTL_MS).toISOString(), now.toISOString()).run();
  return token;
}
function bearerToken(request) {
  const auth = request.headers.get("Authorization") || "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}
// 以 Bearer token 解析呼叫者；同一 request 內快取。X-Profile-Id 不再接受。
const callerCache = new WeakMap();
async function resolveCaller(request, env) {
  if (callerCache.has(request)) return callerCache.get(request);
  let caller = null;
  const token = bearerToken(request);
  if (token) {
    const row = await env.DB.prepare(
      "SELECT p.id, p.name, p.email, p.role, p.created_at, p.email_verified, p.password_hash, p.approval_status, s.expires_at AS session_expires_at, COALESCE(a.disabled, 0) AS disabled FROM sessions s JOIN profiles p ON p.id = s.profile_id LEFT JOIN account_status a ON a.profile_id = p.id WHERE s.token_hash = ?"
    ).bind(await sha256Hex(token)).first();
    if (row && new Date(row.session_expires_at).getTime() > Date.now()) caller = row;
  }
  callerCache.set(request, caller);
  return caller;
}
function unauthorized(request) {
  return jsonResponse({ ok: false, error: "unauthorized", message: "請先登入。" }, 401, request);
}
function upgradeRequired(request) {
  return jsonResponse({ ok: false, error: "upgrade_required", message: "舊帳號需先完成 Email 驗證並設定密碼。" }, 403, request);
}
// 呼叫者須為已完成驗證的登入帳號；否則回傳錯誤 Response。
async function requireCaller(request, env) {
  const caller = await resolveCaller(request, env);
  if (!caller) return { error: unauthorized(request) };
  if (!caller.email_verified || !caller.password_hash) return { error: upgradeRequired(request) };
  if (caller.disabled) return { error: errorResponse("這個帳號已被管理者停用，請聯絡管理者。", 403, request) };
  if (caller.approval_status === "pending") {
    return { error: jsonResponse({ ok: false, error: "pending_approval", message: "帳號尚未啟用，請用加入金鑰重新註冊啟用，或聯絡管理者。" }, 403, request) };
  }
  if (caller.approval_status === "rejected") {
    return { error: jsonResponse({ ok: false, error: "approval_rejected", message: "帳號尚未啟用，請用加入金鑰重新註冊啟用，或聯絡管理者。" }, 403, request) };
  }
  return { caller };
}
async function requireAdmin(request, env) {
  const { caller, error } = await requireCaller(request, env);
  if (error) return { error };
  if (caller.role !== "admin") return { error: errorResponse("只有管理者可以執行這個操作。", 403, request) };
  return { caller };
}
async function requireModerator(request, env) {
  const { caller, error } = await requireCaller(request, env);
  if (error) return { error };
  if (caller.role === "admin" || (await isOfficer(env, caller.id))) return { caller };
  return { error: errorResponse("只有管理者或幹部可以執行這個操作。", 403, request) };
}
// 「可用管理者」= 已核准、已驗證且設密碼、未停用（真的登得進後台者）。
// 最後管理者防護以此計數：只數 role='admin' 會被停用/待啟用的
// 管理者灌水，導致唯一可用管理者被降級/刪除後後台無人能進。
async function countUsableAdmins(env) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM profiles p
     LEFT JOIN account_status a ON a.profile_id = p.id
     WHERE p.role = 'admin' AND p.approval_status = 'approved'
       AND p.email_verified = 1 AND p.password_hash IS NOT NULL
       AND COALESCE(a.disabled, 0) = 0`).first();
  return row ? row.n : 0;
}
// 目前在隊成員數（2026-12-15）：已核准、未停用、幹部設為在隊者。
// 公開 API 只回這個數字，不洩漏名單；欄位未 migration 的舊測試 DB 回 null。
async function countActiveMembers(env) {
  try {
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM profiles p
       LEFT JOIN account_status a ON a.profile_id = p.id
       WHERE p.approval_status = 'approved' AND p.is_active_member = 1
         AND COALESCE(a.disabled, 0) = 0`).first();
    return row ? row.n : 0;
  } catch { return null; }
}

// ---- 站內通知中心 / 操作審計（2026-12-14，migration 0011）----
// auditLog / notifyProfiles 一律不 throw：通知與審計是輔助紀錄，
// 失敗（例如舊測試 DB 尚未套用 0011）只記錄 log，不擋主流程。
// detail 只存安全欄位：鍵名含 password/secret/key/token/hash 者一律剔除，
// 字串截斷，避免密碼、金鑰明文或密鑰被寫進審計紀錄。
function sanitizeAuditDetail(detail) {
  if (!isJsonObject(detail)) return {};
  const out = {};
  for (const [k, v] of Object.entries(detail)) {
    if (/password|secret|token|hash|salt|api[_-]?key|join[_-]?key|admin[_-]?code/i.test(k)) continue;
    if (typeof v === "string") out[k] = v.slice(0, 300);
    else if (typeof v === "number" || typeof v === "boolean" || v === null) out[k] = v;
  }
  return out;
}
async function auditLog(env, actor, action, targetType, targetId, detail) {
  try {
    await env.DB.prepare(
      "INSERT INTO audit_logs (id, actor_id, actor_name, action, target_type, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(newId(), actor && actor.id ? actor.id : null,
      actor && actor.name ? String(actor.name).slice(0, 100) : "",
      action, targetType || "", targetId || null,
      JSON.stringify(sanitizeAuditDetail(detail)), new Date().toISOString()).run();
  } catch (err) {
    console.error(`審計紀錄寫入失敗（${action}）：${err && err.message ? err.message : err}`);
  }
}
// 站內訊息匣寫入：每位收件人一列；dedupeKey 有值時同收件人只留一列
// （cron 截止提醒重跑/多實例防重複）。url 限站內路徑，外部連結改回首頁。
async function notifyProfiles(env, profileIds, { kind, title, body, url, dedupeKey }) {
  const ids = [...new Set((profileIds || []).filter((id) => typeof id === "string" && id))];
  if (ids.length === 0) return 0;
  const safeUrl = typeof url === "string" && url.startsWith("/") && !url.startsWith("//")
    ? url.slice(0, 500) : "/";
  let inserted = 0;
  try {
    const now = new Date().toISOString();
    for (const pid of ids) {
      const res = await env.DB.prepare(
        `INSERT OR IGNORE INTO notifications
           (id, profile_id, kind, title, body, url, dedupe_key, read_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      ).bind(newId(), pid, String(kind || "system").slice(0, 40),
        String(title || "").slice(0, 200), String(body || "").slice(0, 2000),
        safeUrl, dedupeKey || null, now).run();
      if (res.meta && res.meta.changes > 0) inserted += 1;
    }
  } catch (err) {
    console.error(`站內通知寫入失敗：${err && err.message ? err.message : err}`);
  }
  return inserted;
}
// 已核准、未停用成員 id（公告/推播訊息匣收件人）；excludeIds 排除發送者本人。
async function approvedMemberIds(env, excludeIds = []) {
  const rows = await env.DB.prepare(
    `SELECT p.id FROM profiles p
     LEFT JOIN account_status a ON a.profile_id = p.id
     WHERE p.approval_status = 'approved' AND COALESCE(a.disabled, 0) = 0`
  ).all();
  const exclude = new Set(excludeIds);
  return rows.results.map((r) => r.id).filter((id) => !exclude.has(id));
}
async function moderatorIds(env, excludeIds = []) {
  const rows = await env.DB.prepare(
    `SELECT p.id FROM profiles p
     LEFT JOIN team_members tm ON tm.profile_id = p.id
     LEFT JOIN account_status a ON a.profile_id = p.id
     WHERE p.approval_status = 'approved' AND COALESCE(a.disabled, 0) = 0
       AND (p.role = 'admin' OR tm.team_role = 'officer')`
  ).all();
  const exclude = new Set(excludeIds);
  return rows.results.map((r) => r.id).filter((id) => !exclude.has(id));
}

// 驗證碼加密（管理者查看用）：key 由 secret 衍生；無 secret 時明文前綴標記。
// 同一組 encryptCode/decryptCode 也加密團隊加入金鑰與幹部 AI 金鑰，
// 因此加密來源順序不可因新增 secret 而改變：現行資料以 DISCORD_TOKEN
// 衍生金鑰加密，BOT_SECRET 只能排在它後面，否則舊資料全部解不開
// （加入金鑰會被自動換新、幹部 AI 金鑰失效）。解密依序嘗試所有
// 已設定的 secret，讓日後新增 CODE_ENCRYPTION_KEY 也不會弄丟舊資料。
function codeEncryptionSecrets(env) {
  const list = [env.CODE_ENCRYPTION_KEY, env.DISCORD_TOKEN, env.BOT_SECRET]
    .filter((s) => typeof s === "string" && s.length > 0);
  return [...new Set(list)];
}
async function codeAesKey(secret) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("frc-email-code-enc:" + secret));
  return await crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encryptCode(env, code) {
  const [secret] = codeEncryptionSecrets(env);
  if (!secret) return "plain:" + code;
  const key = await codeAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(code));
  return "aesgcm:" + b64encode(iv) + ":" + b64encode(new Uint8Array(ct));
}
async function decryptCode(env, stored) {
  if (!stored) return null;
  if (stored.startsWith("plain:")) return stored.slice(6);
  if (!stored.startsWith("aesgcm:")) return null;
  const [, ivB64, ctB64] = stored.split(":");
  for (const secret of codeEncryptionSecrets(env)) {
    try {
      const key = await codeAesKey(secret);
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64decode(ivB64) }, key, b64decode(ctB64));
      return new TextDecoder().decode(pt);
    } catch {
      // 換下一個 secret 再試；全部失敗才回 null。
    }
  }
  return null;
}
// 寄信路徑（Cloudflare 本身不能一般寄信：Email Routing 是收信轉寄、
// Workers send_email 只能寄帳號內已驗證地址）：
// 1) 校內伺服器 Gmail SMTP（經佇列，伺服器在線且設定完成時自動啟用）
// 2) 選配 Brevo API（BREVO_API_KEY + EMAIL_FROM，單一寄件者驗證免網域，預設關閉）
// 3) 舊 Resend（RESEND_API_KEY + EMAIL_FROM，相容保留）
function emailConfigured(env) {
  return !!((env.BREVO_API_KEY || env.RESEND_API_KEY) && env.EMAIL_FROM);
}
async function schoolMailOnline(env) {
  const state = await readServerState(env);
  return state.online && state.capabilities && state.capabilities.mail === true;
}
// 驗證碼開關：EMAIL_CODE_ENABLED="true" 強制開；或校內伺服器寄信在線自動開；
// 或已設定外部寄信 API。伺服器離線且無外部 API 時自動關閉（維持現行行為）。
async function emailCodeEnabled(env) {
  if (env.EMAIL_CODE_ENABLED === "true") return true;
  if (env.EMAIL_CODE_ENABLED === "false") return false;
  if (emailConfigured(env)) return true;
  return schoolMailOnline(env);
}
function codeDisabled(request) {
  return jsonResponse({ ok: false, error: "code_disabled", message: "驗證碼功能暫時停用，註冊不需驗證碼；忘記密碼請聯絡管理者重設。" }, 403, request);
}
async function sendCodeEmail(env, email, code, purpose) {
  const label = purpose === "register" ? "註冊驗證" : purpose === "reset" ? "重設密碼" : "舊帳號更新驗證";
  const subject = `FRC 7526 ${label}驗證碼：${code}`;
  const text = `你的 FRC 7526 ${label}驗證碼是 ${code}，10 分鐘內有效。\n\n若不是你本人操作，請忽略這封信。\n— FRC 7526 團隊網站`;
  // 校內伺服器優先（Gmail SMTP，經拉取佇列；等結果最多 20 秒）。
  if (await schoolMailOnline(env)) {
    const outcome = await runServerJob(env, "email", { to: email, subject, text }, 20_000);
    if (outcome && outcome.ok) return { sent: true, configured: true, via: "school-server" };
    if (!emailConfigured(env)) return { sent: false, configured: true, via: "school-server" };
  }
  if (env.BREVO_API_KEY && env.EMAIL_FROM) {
    try {
      const fromMatch = String(env.EMAIL_FROM).match(/^(.*?)\s*<([^>]+)>$/);
      const sender = fromMatch
        ? { name: fromMatch[1].trim() || "FRC 7526", email: fromMatch[2].trim() }
        : { name: "FRC 7526", email: String(env.EMAIL_FROM).trim() };
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ sender, to: [{ email }], subject, textContent: text }),
      });
      return { sent: res.ok, configured: true, via: "brevo" };
    } catch {
      return { sent: false, configured: true, via: "brevo" };
    }
  }
  if (!emailConfigured(env)) return { sent: false, configured: false };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], subject, text }),
    });
    return { sent: res.ok, configured: true, via: "resend" };
  } catch {
    return { sent: false, configured: true, via: "resend" };
  }
}
// 產生並儲存驗證碼（含寄碼速率限制）；回傳 { error } 或 { code, sent, configured }。
async function createEmailCode(request, env, email, purpose) {
  const now = new Date();
  const recent = await env.DB.prepare(
    "SELECT created_at FROM email_codes WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1"
  ).bind(email, purpose).first();
  if (recent && now.getTime() - new Date(recent.created_at).getTime() < CODE_RESEND_INTERVAL_MS) {
    return { error: errorResponse("驗證碼寄送太頻繁，請 60 秒後再試。", 429, request) };
  }
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const daily = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM email_codes WHERE email = ? AND created_at >= ?"
  ).bind(email, dayAgo).first();
  if (daily.n >= CODE_DAILY_LIMIT) {
    return { error: errorResponse("今日驗證碼次數已達上限，請明天再試或聯絡管理者。", 429, request) };
  }
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
  // 新碼使同 email+purpose 的舊未用碼失效。
  await env.DB.prepare("UPDATE email_codes SET used_at = ? WHERE email = ? AND purpose = ? AND used_at IS NULL")
    .bind(now.toISOString(), email, purpose).run();
  await env.DB.prepare(
    "INSERT INTO email_codes (id, email, code_hash, code_enc, purpose, expires_at, attempts, used_at, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?)"
  ).bind(newId(), email, await sha256Hex(`${email}:${purpose}:${code}`), await encryptCode(env, code),
    purpose, new Date(now.getTime() + CODE_TTL_MS).toISOString(), now.toISOString()).run();
  const mail = await sendCodeEmail(env, email, code, purpose);
  return { code, sent: mail.sent, configured: mail.configured };
}
// 驗證碼比對：錯碼累計 attempts，達 5 次失效；成功即標記 used（單次使用）。
async function consumeEmailCode(request, env, email, purpose, code) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
    return { error: errorResponse("驗證碼格式不正確。", 400, request) };
  }
  const row = await env.DB.prepare(
    "SELECT id, code_hash, expires_at, attempts FROM email_codes WHERE email = ? AND purpose = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1"
  ).bind(email, purpose).first();
  if (!row) return { error: errorResponse("驗證碼不正確或已失效，請重新取得。", 400, request) };
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare("UPDATE email_codes SET used_at = ? WHERE id = ?").bind(new Date().toISOString(), row.id).run();
    return { error: errorResponse("驗證碼已過期，請重新取得。", 400, request) };
  }
  const expected = await sha256Hex(`${email}:${purpose}:${code}`);
  if (!timingSafeEqual(expected, row.code_hash)) {
    const attempts = row.attempts + 1;
    if (attempts >= CODE_MAX_ATTEMPTS) {
      await env.DB.prepare("UPDATE email_codes SET attempts = ?, used_at = ? WHERE id = ?")
        .bind(attempts, new Date().toISOString(), row.id).run();
      return { error: errorResponse("驗證碼錯誤次數過多，已失效，請重新取得。", 400, request) };
    }
    await env.DB.prepare("UPDATE email_codes SET attempts = ? WHERE id = ?").bind(attempts, row.id).run();
    return { error: errorResponse("驗證碼不正確。", 400, request) };
  }
  await env.DB.prepare("UPDATE email_codes SET used_at = ? WHERE id = ?").bind(new Date().toISOString(), row.id).run();
  return { ok: true };
}
// 登入失敗鎖定：5 次失敗起鎖定，鎖定時間隨失敗次數倍增（上限 60 分鐘）。
async function authRateRow(env, email, kind) {
  return await env.DB.prepare("SELECT fail_count, locked_until FROM auth_rate WHERE email = ? AND kind = ?")
    .bind(email, kind).first();
}
async function recordAuthFailure(env, email, kind) {
  const row = await authRateRow(env, email, kind);
  const fails = (row ? row.fail_count : 0) + 1;
  let lockedUntil = null;
  if (fails >= 5) {
    const minutes = Math.min(2 ** (fails - 5), 60);
    lockedUntil = new Date(Date.now() + minutes * 60 * 1000).toISOString();
  }
  await env.DB.prepare(
    "INSERT INTO auth_rate (email, kind, fail_count, locked_until, last_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email, kind) DO UPDATE SET fail_count = excluded.fail_count, locked_until = excluded.locked_until, last_at = excluded.last_at"
  ).bind(email, kind, fails, lockedUntil, new Date().toISOString()).run();
}
async function clearAuthFailures(env, email, kind) {
  await env.DB.prepare("DELETE FROM auth_rate WHERE email = ? AND kind = ?").bind(email, kind).run();
}
function isLocked(row) {
  return !!(row && row.locked_until && new Date(row.locked_until).getTime() > Date.now());
}

// ---- 通用視窗限流（借 auth_rate 表：email 欄存主體 key、fail_count 為窗內次數、
// last_at 為窗起點）與 IP 主體。IP 只存 SHA-256 前綴，不存原始位址。
async function ipRateKey(request) {
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip) return null;
  return "ip:" + (await sha256Hex(ip)).slice(0, 32);
}
async function windowRateCount(env, key, kind, windowMs) {
  if (!key) return 0;
  const row = await env.DB.prepare(
    "SELECT fail_count, last_at FROM auth_rate WHERE email = ? AND kind = ?"
  ).bind(key, kind).first();
  if (!row || Date.now() - Date.parse(row.last_at) >= windowMs) return 0;
  return row.fail_count;
}
async function bumpWindowRate(env, key, kind, windowMs) {
  if (!key) return;
  const now = Date.now();
  const row = await env.DB.prepare(
    "SELECT fail_count, last_at FROM auth_rate WHERE email = ? AND kind = ?"
  ).bind(key, kind).first();
  if (!row || now - Date.parse(row.last_at) >= windowMs) {
    await env.DB.prepare(
      "INSERT INTO auth_rate (email, kind, fail_count, locked_until, last_at) VALUES (?, ?, 1, NULL, ?) ON CONFLICT(email, kind) DO UPDATE SET fail_count = 1, locked_until = NULL, last_at = excluded.last_at"
    ).bind(key, kind, new Date(now).toISOString()).run();
  } else {
    await env.DB.prepare(
      "UPDATE auth_rate SET fail_count = fail_count + 1 WHERE email = ? AND kind = ?"
    ).bind(key, kind).run();
  }
}
// 原子搶占間隔槽（判題/模擬）：條件 UPDATE 成功（changes>0）才算搶到，
// 併發請求只有一個能通過，避免「先查後寫」被同時送出繞過間隔限制。
async function claimIntervalSlot(env, key, kind, intervalMs) {
  const now = Date.now();
  const cutoff = new Date(now - intervalMs).toISOString();
  const nowIso = new Date(now).toISOString();
  const upd = await env.DB.prepare(
    "UPDATE auth_rate SET last_at = ? WHERE email = ? AND kind = ? AND last_at <= ?"
  ).bind(nowIso, key, kind, cutoff).run();
  if (upd.meta && upd.meta.changes > 0) return true;
  const ins = await env.DB.prepare(
    "INSERT OR IGNORE INTO auth_rate (email, kind, fail_count, locked_until, last_at) VALUES (?, ?, 0, NULL, ?)"
  ).bind(key, kind, nowIso).run();
  return !!(ins.meta && ins.meta.changes > 0);
}
// 使用者提供的連結一律限 https 且不帶帳密（擋 javascript:/data: stored XSS 與釣魚）。
function isHttpsUrl(v, max = 2048) {
  if (typeof v !== "string" || v.length === 0 || v.length > max) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch { return false; }
}

// ---- 公開個人資料頁（2026-12-15 定案）----
// 隊員 opt-in 公開（預設關閉），指導老師由幹部管理。公開 API 只回傳
// is_public=1 的公開欄位，絕不含 email/學號/登入資訊。
// 分組三組（可多選）：程式配電 / 加工繪圖 / 公關行政。
const PUBLIC_GROUPS = ["programming-electrical", "fabrication-design", "pr-admin"];
const SOCIAL_HOSTS = {
  instagram: ["instagram.com", "www.instagram.com"],
  facebook: ["facebook.com", "www.facebook.com", "m.facebook.com"],
  threads: ["threads.net", "www.threads.net", "threads.com", "www.threads.com"],
  youtube: ["youtube.com", "www.youtube.com", "youtu.be"],
  github: ["github.com", "www.github.com"],
  website: null, // 任意 https（仍擋 javascript:/data:/帳密）
};
const PHOTO_MAX_CHARS = 600_000; // data URL 字元上限（約 450KB 圖檔）
function validatePhotoData(v) {
  if (v == null || v === "") return { ok: true, value: null };
  if (typeof v !== "string" || v.length > PHOTO_MAX_CHARS) return { ok: false };
  const m = v.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return { ok: false }; // SVG/HTML/gif 一律擋
  let head;
  try { head = b64decode(m[2].slice(0, 64)); } catch { return { ok: false }; }
  const magicOk =
    (m[1] === "jpeg" && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) ||
    (m[1] === "png" && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) ||
    (m[1] === "webp" && head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 &&
      head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50);
  return magicOk ? { ok: true, value: v } : { ok: false };
}
// 入學年份（屆次）：null/未填 = 未填屆次；有填須為 2015–2035 整數。
// 回傳 { ok, value }；指導老師不適用，呼叫端不帶入此欄位。
const ENROLLMENT_YEAR_MIN = 2015;
const ENROLLMENT_YEAR_MAX = 2035;
function validateEnrollmentYear(v) {
  if (v == null || v === "") return { ok: true, value: null };
  if (!Number.isInteger(v) || v < ENROLLMENT_YEAR_MIN || v > ENROLLMENT_YEAR_MAX) return { ok: false };
  return { ok: true, value: v };
}
function validatePublicProfileFields(body, { allowEnrollmentYear = false } = {}) {
  if (!isJsonObject(body)) return null;
  const enrollment = allowEnrollmentYear
    ? validateEnrollmentYear(body.enrollmentYear) : { ok: true, value: null };
  if (!enrollment.ok) return null;
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  const bio = typeof body.bio === "string" ? body.bio.trim() : "";
  const officerTitle = typeof body.officerTitle === "string" ? body.officerTitle.trim() : "";
  if (displayName.length > 60 || bio.length > 500 || officerTitle.length > 60) return null;
  if (!Array.isArray(body.groups) || body.groups.length > PUBLIC_GROUPS.length) return null;
  const groups = [...new Set(body.groups)];
  if (!groups.every((g) => PUBLIC_GROUPS.includes(g))) return null;
  if (!Array.isArray(body.socials) || body.socials.length > 6) return null;
  const socials = [];
  for (const s of body.socials) {
    if (!isJsonObject(s) || !(s.platform in SOCIAL_HOSTS)) return null;
    if (!isHttpsUrl(s.url, 500)) return null;
    const hosts = SOCIAL_HOSTS[s.platform];
    if (hosts && !hosts.includes(new URL(s.url).hostname.toLowerCase())) return null;
    socials.push({ platform: s.platform, url: s.url });
  }
  const photo = validatePhotoData(body.photoData);
  if (!photo.ok) return null;
  return {
    isPublic: body.isPublic === true ? 1 : 0,
    displayName, bio, officerTitle, groups, socials, photoData: photo.value,
    enrollmentYear: enrollment.value,
  };
}
// 公開目錄單筆：隊員含入學年份（未填 null），指導老師不含屆次欄位。
function publicMemberView(row, fallbackName, { includeEnrollmentYear = false } = {}) {
  return {
    id: row.profile_id || row.id,
    name: (row.display_name || row.name || fallbackName || "").trim(),
    bio: row.bio || "",
    groups: parseJsonText(row.groups_json, []),
    officerTitle: row.officer_title || row.title || "",
    socials: parseJsonText(row.socials_json, []),
    photoData: row.photo_data || null,
    ...(includeEnrollmentYear ? { enrollmentYear: row.enrollment_year ?? null } : {}),
  };
}

// ---- 團隊加入金鑰（新會員註冊用，取代管理員手動核准）----
// 金鑰以 AES-GCM 加密存 app_settings.team_join_key（encryptCode/decryptCode，
// key 由既有 secret 衍生），管理者可在帳號管理頁查看/重新產生/自訂；
// 比對走 SHA-256 後常數時間比較，錯誤嘗試以 auth_rate(kind='join_key') 限流。
// 取捨：加密儲存可回顯原文方便管理者轉交隊員；DB 與 secret 同時外洩時金鑰可被解密，
// 管理者可隨時重新產生使舊金鑰立即失效。
const TEAM_KEY_SETTING = "team_join_key";
function generateTeamKey() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 去除易混淆字元
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const body = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return `FRC7526-${body.slice(0, 5)}-${body.slice(5)}`;
}
async function storeTeamKey(env, key) {
  await env.DB.prepare(
    "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  ).bind(TEAM_KEY_SETTING, await encryptCode(env, key), new Date().toISOString()).run();
}
// 取得目前金鑰；尚未設定時自動產生一組隨機金鑰（管理者登入後在管理頁看得到）。
async function currentTeamKey(env) {
  const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = ?").bind(TEAM_KEY_SETTING).first();
  const existing = row ? await decryptCode(env, row.value) : null;
  if (existing) return existing;
  const key = generateTeamKey();
  await storeTeamKey(env, key);
  return key;
}
async function teamKeyMatches(env, supplied) {
  if (typeof supplied !== "string" || !supplied.trim()) return false;
  const expected = await currentTeamKey(env);
  const [a, b] = await Promise.all([sha256Hex(supplied.trim()), sha256Hex(expected)]);
  return timingSafeEqual(a, b);
}


// ---- 全站門鎖（2026-12-17 使用者核准：全封，含隊伍平台）----
// 開啟時所有 API（含公開官網資料、證書、招募）一律先通過門鎖；
// 前端啟動時查 /api/site-lock/status，未解鎖只顯示密碼頁、不渲染任何內容。
// 放行（機器對機器，擋了會斷線）：校內伺服器 heartbeat/poll/result（HMAC 簽章）、
// Discord bot 錄音上傳 bot-ingest（X-Bot-Secret）；另放行 health 與門鎖本身端點。
// Discord 公告同步走 cron 主動拉取、無入站 webhook，不受影響。
// 密碼只存 PBKDF2 雜湊+鹽（app_settings，migration 0027 種入預設密碼雜湊，
// 預設關閉上線）；解鎖 token 為 HMAC 簽名（效期 24 小時），版本號遞增即全失效。
// 錯誤嘗試以 auth_rate 限流（每 IP 鎖定升級 + 每小時視窗上限，學校 NAT 門檻放寬）。
const SITE_LOCK_TTL_MS = 24 * 60 * 60 * 1000;
const SITE_LOCK_ALLOWLIST = new Set([
  "/api/health",
  "/api/site-lock/status",
  "/api/site-lock/unlock",
  "/api/server/heartbeat",
  "/api/server/poll",
  "/api/server/result",
  "/api/bot-ingest",
  "/api/bot-meeting",
  "/api/bot-meeting/poll",
  "/api/bot-meeting/ack",
]);

async function siteLockState(env) {
  try {
    const rows = await env.DB.prepare(
      "SELECT key, value FROM app_settings WHERE key IN ('site_lock_enabled','site_lock_password_hash','site_lock_password_salt','site_lock_version')"
    ).all();
    const m = Object.fromEntries((rows.results || []).map((r) => [r.key, r.value]));
    return {
      enabled: m.site_lock_enabled === "1",
      passwordHash: m.site_lock_password_hash || null,
      passwordSalt: m.site_lock_password_salt || null,
      version: Number.parseInt(m.site_lock_version || "1", 10) || 1,
    };
  } catch {
    // app_settings 尚未 migration 的舊測試 DB：視為未啟用，不擋站。
    return { enabled: false, passwordHash: null, passwordSalt: null, version: 1 };
  }
}

async function siteLockSigningKey(env, state) {
  // 簽名金鑰由既有 secret 衍生；無 secret 時退回密碼雜湊（改密碼即失效）。
  const material = codeEncryptionSecret(env) || state.passwordHash || "frc-site-lock";
  const digest = await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode("frc-site-lock-sign:" + material));
  return crypto.subtle.importKey("raw", digest, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function issueSiteUnlockToken(env, state) {
  const payload = b64urlEncode(new TextEncoder().encode(JSON.stringify({
    v: state.version,
    exp: Date.now() + SITE_LOCK_TTL_MS,
  })));
  const key = await siteLockSigningKey(env, state);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return `${payload}.${b64urlEncode(new Uint8Array(sig))}`;
}

function siteUnlockTokenFromRequest(request) {
  const header = request.headers.get("X-Site-Unlock");
  if (header) return header.trim();
  const cookie = request.headers.get("Cookie") || "";
  const m = cookie.match(/(?:^|;\s*)frc_site_unlock=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

async function siteUnlockValid(request, env, state) {
  const token = siteUnlockTokenFromRequest(request);
  if (!token || typeof token !== "string" || token.length > 512) return false;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sigB64 = token.slice(dot + 1);
  let parsed;
  try {
    const json = new TextDecoder().decode(
      b64decode(payload.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (payload.length % 4)) % 4)));
    parsed = JSON.parse(json);
  } catch { return false; }
  if (!parsed || parsed.v !== state.version || !(parsed.exp > Date.now())) return false;
  try {
    const key = await siteLockSigningKey(env, state);
    const sig = b64decode(sigB64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (sigB64.length % 4)) % 4));
    return await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(payload));
  } catch { return false; }
}

function siteLockedResponse(request) {
  const res = jsonResponse(
    { ok: false, error: "site_locked", message: "網站目前關閉中，請輸入門鎖密碼。" }, 503, request);
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Retry-After", "3600");
  return res;
}

// 門鎖閘門：回傳 Response 表示擋下；回傳 null 表示放行。
// 會議 AI 機器端點含動態 meeting id，以路徑樣式放行（鑑權在模組內：
// X-Bot-Secret 或校內伺服器 HMAC），與 bot-ingest 同屬機器對機器。
const SITE_LOCK_ALLOWLIST_PATTERNS = [
  /^\/api\/meetings\/[^/]+\/ai\/bot\/(recording-complete|transcript-chunk|status)$/,
];
async function siteLockGate(request, env, path) {
  if (SITE_LOCK_ALLOWLIST.has(path)) return null;
  if (SITE_LOCK_ALLOWLIST_PATTERNS.some((re) => re.test(path))) return null;
  const state = await siteLockState(env);
  if (!state.enabled) return null;
  if (await siteUnlockValid(request, env, state)) return null;
  return siteLockedResponse(request);
}

async function setSiteLockSetting(env, key, value) {
  await env.DB.prepare(
    "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  ).bind(key, value, new Date().toISOString()).run();
}

// ---- 校內伺服器檔案儲存（取代 Google Drive，2026-12-17 使用者指示徹底移除） ----
// 新上傳一律校內伺服器（tunnel 直連分段上傳）；伺服器離線明確回 503，不退回 Drive。
// 既有 Drive 參照唯讀保留待遷移（/api/admin/drive-migration），遷移後值改 srv:<fileId>。
const FILE_UPLOAD_MAX_BYTES = 20 * 1024 * 1024 * 1024; // 單檔上限 20 GB（另受伺服器配額限制）
const DANGEROUS_FILE_TYPES = ["text/html", "application/xhtml+xml", "image/svg+xml", "text/javascript", "application/javascript"];
const DANGEROUS_FILE_EXTS = [".html", ".htm", ".xhtml", ".svg", ".js", ".mjs"];

function isDangerousFile(fileName, fileType) {
  if (fileType && DANGEROUS_FILE_TYPES.includes(String(fileType).toLowerCase())) return true;
  const lower = String(fileName || "").toLowerCase();
  return DANGEROUS_FILE_EXTS.some((ext) => lower.endsWith(ext));
}

// ---- 個人檔案區（2026-12-23，migration 0031）----
// server_files.scope='personal' 為私人檔：僅本人與管理者可下載/刪除/改名，
// 幹部不可（404 不洩漏存在性），且不可被課程/繳交/簽核引用（canAttach
// 一律 false），避免私人檔經共享路徑外洩。隊伍檔（'team'，含 0031 未
// 套用環境的舊列 scope 為 undefined）行為完全不變。
const PERSONAL_FILE_MAX_BYTES = 1024 * 1024 * 1024; // 私人單檔上限 1 GB
const PERSONAL_DEFAULT_QUOTA_BYTES = 2 * 1024 * 1024 * 1024; // 預設配額 2 GB
const PERSONAL_QUOTA_MAX_BYTES = 100 * 1024 * 1024 * 1024; // 配額設定上限 100 GB
const PERSONAL_DEFAULT_QUOTA_KEY = "personal_files_default_quota_bytes";
// 私人檔額外禁止可執行檔（隊伍檔維持既有 isDangerousFile 規則不變）。
const EXECUTABLE_FILE_EXTS = [".exe", ".bat", ".cmd", ".ps1", ".sh", ".msi", ".com", ".scr", ".vbs"];
function isExecutableFile(fileName) {
  const lower = String(fileName || "").toLowerCase();
  return EXECUTABLE_FILE_EXTS.some((ext) => lower.endsWith(ext));
}
function isPersonalFile(row) {
  return !!row && row.scope === "personal";
}
// 分類標籤驗證：undefined/null/空字串（去頭尾空白後）= 未分類（null）；
// 其餘須為 ≤60 字字串，禁路徑分隔符與控制字元。回 { ok, folder }。
function validatePersonalFolder(value) {
  if (value == null) return { ok: true, folder: null };
  if (typeof value !== "string") return { ok: false, folder: null };
  const folder = value.trim();
  if (folder === "") return { ok: true, folder: null };
  if (folder.length > 60 || /[/\\]/.test(folder) || /[\u0000-\u001f\u007f]/.test(folder)) {
    return { ok: false, folder: null };
  }
  return { ok: true, folder };
}
// 私人檔改名驗證：去頭尾空白後 1–500 字，禁路徑分隔符與控制字元，
// 且不得改成危險/可執行副檔名。回 { ok, name } 或 { ok:false, error }。
function validatePersonalFileName(value) {
  if (typeof value !== "string") return { ok: false, error: "檔案名稱格式不正確。" };
  const name = value.trim();
  if (!name || name.length > 500 || /[/\\]/.test(name) || /[\u0000-\u001f\u007f]/.test(name)) {
    return { ok: false, error: "檔案名稱格式不正確（最多 500 字，不可含 / 或 \\）。" };
  }
  if (isDangerousFile(name, null) || isExecutableFile(name)) {
    return { ok: false, error: "不支援這種檔案類型，請改用其他副檔名。" };
  }
  return { ok: true, name };
}
function personalFilesUnavailable(request) {
  return jsonResponse({
    ok: false, error: "personal_files_unavailable",
    message: "個人檔案區尚未啟用，請聯絡管理者。",
  }, 503, request);
}
// 預設配額：app_settings 可覆寫（0–100 GB 整數），未設定/格式錯誤/
// app_settings 不存在一律回內建預設 2 GB，不讓設定錯誤放大配額。
async function personalDefaultQuotaBytes(env) {
  try {
    const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = ?")
      .bind(PERSONAL_DEFAULT_QUOTA_KEY).first();
    const parsed = row ? Number(row.value) : NaN;
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= PERSONAL_QUOTA_MAX_BYTES) return parsed;
  } catch { /* 走內建預設 */ }
  return PERSONAL_DEFAULT_QUOTA_BYTES;
}
// 某人的有效配額：personal_file_quotas 個別覆寫優先，否則預設值。
// 0031 未套用（表不存在）時 throw，呼叫端 fail-closed 回 503。
async function personalQuotaFor(env, profileId) {
  const defaultQuotaBytes = await personalDefaultQuotaBytes(env);
  const row = await env.DB.prepare(
    "SELECT quota_bytes FROM personal_file_quotas WHERE profile_id = ?"
  ).bind(profileId).first();
  if (row && Number.isInteger(row.quota_bytes) && row.quota_bytes >= 0) {
    return { quotaBytes: row.quota_bytes, defaultQuotaBytes, hasCustomQuota: true };
  }
  return { quotaBytes: defaultQuotaBytes, defaultQuotaBytes, hasCustomQuota: false };
}
// 私人檔用量：ready + 未過期 pending 預留（上傳中先占配額，防平行上傳
// 超額；已過期 pending 由清理排程刪除，不再占配額）。
// 0031 未套用（scope 欄位不存在）時 throw，呼叫端 fail-closed 回 503。
async function personalUsageBytes(env, profileId) {
  const row = await env.DB.prepare(
    `SELECT COALESCE(SUM(size), 0) AS bytes FROM server_files
     WHERE owner_id = ? AND scope = 'personal'
       AND (status = 'ready' OR (status = 'pending'
         AND (expires_at IS NULL OR expires_at > ?)))`
  ).bind(profileId, new Date().toISOString()).first();
  return row && Number.isFinite(row.bytes) ? row.bytes : 0;
}
function personalFileView(row) {
  return {
    id: row.id,
    name: row.name || "uploaded-file",
    type: row.type || null,
    size: row.size != null ? row.size : null,
    folder: row.folder || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || row.finalized_at || row.created_at || null,
  };
}
function newServerFileId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// 上傳 session 頻率限制（每人每小時 30 次，借 auth_rate）。
async function checkUploadSessionRate(env, profileId) {
  const now = Date.now();
  const row = await env.DB.prepare(
    "SELECT fail_count, locked_until, last_at FROM auth_rate WHERE email = ? AND kind = 'file_upload'"
  ).bind(profileId).first();
  if (row && isLocked(row)) return false;
  const windowStart = row ? Date.parse(row.last_at) : NaN;
  if (!row || !Number.isFinite(windowStart) || now - windowStart >= 3600_000) {
    await env.DB.prepare(
      "INSERT INTO auth_rate (email, kind, fail_count, locked_until, last_at) VALUES (?, 'file_upload', 1, NULL, ?) ON CONFLICT(email, kind) DO UPDATE SET fail_count = 1, locked_until = NULL, last_at = excluded.last_at"
    ).bind(profileId, new Date(now).toISOString()).run();
    return true;
  }
  if (row.fail_count >= 30) return false;
  await env.DB.prepare(
    "UPDATE auth_rate SET fail_count = fail_count + 1 WHERE email = ? AND kind = 'file_upload'"
  ).bind(profileId).run();
  return true;
}
// 檔案 token 效期：下載/刪除短效 15 分鐘（洩漏網址的可用窗口最小化）；
// 上傳 token 例外保留 6 小時——20 GB 分段上傳＋斷點續傳無法在 15 分鐘內
// 完成，且前端尚無 refresh 流程；上傳 token 綁定 fileId+uid+name+size+type，
// 洩漏僅能對該預留檔續傳同大小內容，不能讀取或刪除。
const FILE_TOKEN_TTL_SEC = 15 * 60;
const FILE_UPLOAD_TOKEN_TTL_SEC = 6 * 3600;

// 讀 server_files 列；SELECT * 相容 0026 未套用環境（status 欄位不存在時
// 視為 ready）。查無列或 DB 錯誤一律回 null，呼叫端 fail-closed 回 404，
// 不洩漏檔案是否存在。
async function getServerFile(env, fileId) {
  try {
    return await env.DB.prepare("SELECT * FROM server_files WHERE id = ?").bind(fileId).first();
  } catch { return null; }
}
function serverFileReady(row) {
  return !!row && (row.status == null || row.status === "ready");
}
async function isFileModerator(env, caller) {
  return caller.role === "admin" || (await isOfficer(env, caller.id));
}
// 檔案是否被課程引用（教材為全體登入成員共享，幹部建立課程即共享意圖）。
async function isCourseReferencedFile(env, fileId) {
  try {
    const row = await env.DB.prepare(
      "SELECT id FROM courses WHERE drive_file_id = ? LIMIT 1").bind(`srv:${fileId}`).first();
    if (row) return true;
  } catch { /* 繼續查課程內容引用 */ }
  // 課程 Markdown 內嵌圖片/影片（srv: 參照）：被任一已發布課程版本
  // 引用即視為課程共享，登入學員可取得簽名網址；草稿不算（幹部/擁有者
  // 本來就有權限預覽）。
  try {
    const row = await env.DB.prepare(
      "SELECT id FROM course_content_versions WHERE status = 'published' AND content_json LIKE ? LIMIT 1")
      .bind(`%srv:${fileId}%`).first();
    return !!row;
  } catch { return false; }
}
// 舊檔（owner_id 為 NULL：Drive 遷移/bot 錄音）是否被呼叫者自己的
// 隊伍繳交或簽核附件引用；僅供 owner 未知舊檔保留本人存取，
// 有 owner 的檔案不走此路徑，避免把他人 fileId 塞進自己繳交來取得授權。
async function isOwnSubmissionReferencedFile(env, callerId, fileId) {
  const ref = `srv:${fileId}`;
  try {
    const signoff = await env.DB.prepare(
      "SELECT id FROM signoff_submissions WHERE profile_id = ? AND file_url = ? LIMIT 1"
    ).bind(callerId, ref).first();
    if (signoff) return true;
  } catch { /* 表不存在視為未引用 */ }
  try {
    const team = await env.DB.prepare(
      "SELECT id FROM team_submissions WHERE profile_id = ? AND drive_images LIKE ? LIMIT 1"
    ).bind(callerId, `%${ref}%`).first();
    return !!team;
  } catch { return false; }
}
// 下載簽發授權：擁有者或 admin/officer；另含課程共享與舊檔本人引用例外。
// 私人檔收緊為僅本人與管理者（幹部/課程引用/舊檔例外一律不適用）。
// 回傳 { row, via } 或 null（不存在/未授權/未 finalize 一律 null → 404）。
async function authorizeServerFileDownload(env, caller, fileId) {
  const row = await getServerFile(env, fileId);
  if (!serverFileReady(row)) return null;
  if (row.owner_id && row.owner_id === caller.id) return { row, via: "owner" };
  if (isPersonalFile(row)) {
    return caller.role === "admin" ? { row, via: "admin" } : null;
  }
  if (await isFileModerator(env, caller)) return { row, via: "moderator" };
  if (await isCourseReferencedFile(env, fileId)) return { row, via: "course" };
  if (!row.owner_id && (await isOwnSubmissionReferencedFile(env, caller.id, fileId))) {
    return { row, via: "legacy-own-submission" };
  }
  return null;
}
// 刪除授權：僅擁有者或 admin/officer（課程共享/舊檔引用不含刪除權；
// owner 未知的舊檔僅幹部可刪）。私人檔收緊為僅本人與管理者。
// pending 預留列亦可由有權者刪除清理（私人 pending 同理，僅本人/admin）。
async function authorizeServerFileDelete(env, caller, fileId) {
  const row = await getServerFile(env, fileId);
  if (!row) return null;
  if (row.owner_id && row.owner_id === caller.id) return { row, via: "owner" };
  if (isPersonalFile(row)) {
    return caller.role === "admin" ? { row, via: "admin" } : null;
  }
  if (await isFileModerator(env, caller)) return { row, via: "moderator" };
  return null;
}
// 把 srv: 參照寫入繳交/簽核/課程前的授權：只能引用自己擁有（或幹部
// 管理）的 ready 檔案；owner 未知舊檔限課程共享或本人既有引用，
// 防把他人 fileId 塞進自己資料再反向取得下載授權。
// 私人檔一律不可引用（本人/管理者亦然），防經共享路徑外洩。
async function canAttachServerFile(env, caller, fileId) {
  const row = await getServerFile(env, fileId);
  if (!serverFileReady(row)) return false;
  if (isPersonalFile(row)) return false;
  if (row.owner_id && row.owner_id === caller.id) return true;
  if (await isFileModerator(env, caller)) return true;
  if (!row.owner_id) {
    if (await isCourseReferencedFile(env, fileId)) return true;
    return isOwnSubmissionReferencedFile(env, caller.id, fileId);
  }
  return false;
}

// 簽發校內檔案下載網址（15 分鐘、綁定 fileId+uid）；伺服器離線回 null。
async function signedServerFileUrl(env, fileId, name, type, uid) {
  const state = await readServerState(env);
  if (!state.online || !state.tunnelUrl) return null;
  const token = await signFileToken(env, {
    fileId, op: "download", uid: uid || "system",
    name: name || undefined, type: type || undefined,
    exp: Math.floor(Date.now() / 1000) + FILE_TOKEN_TTL_SEC,
  });
  return `${state.tunnelUrl}/files/${encodeURIComponent(fileId)}?token=${encodeURIComponent(token)}`;
}
// 課程檔案網址：srv: 走校內簽名連結（綁定瀏覽者 uid）；
// 舊 Drive id 唯讀保留並標示待遷移。
async function courseFileUrls(env, course, uid) {
  const ref = course.drive_file_id;
  if (!ref) return { downloadUrl: null, previewUrl: null, pendingMigration: false, serverOnline: false };
  if (String(ref).startsWith("srv:")) {
    // 私人檔不可被課程引用（canAttach 已擋寫入）；萬一舊資料/手動改 DB
    // 掛上私人檔，課程列表也不簽發網址，fail-closed。
    const row = await getServerFile(env, String(ref).slice(4));
    if (isPersonalFile(row)) {
      return { downloadUrl: null, previewUrl: null, pendingMigration: false, serverOnline: false };
    }
    const url = await signedServerFileUrl(env, String(ref).slice(4), course.file_name, course.file_type, uid);
    return { downloadUrl: url, previewUrl: url, pendingMigration: false, serverOnline: !!url };
  }
  const id = encodeURIComponent(ref);
  return {
    downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
    previewUrl: `https://drive.google.com/file/d/${id}/preview`,
    pendingMigration: true, serverOnline: false,
  };
}
// 刪除校內檔案（Worker 經 tunnel 帶 delete token，15 分鐘、綁定 uid）；
// 離線/失敗回 false 不擋主流程。授權由呼叫端先行驗證，審計亦由呼叫端寫。
async function deleteServerFile(env, fileId, uid) {
  const state = await readServerState(env);
  if (!state.online || !state.tunnelUrl) return false;
  const token = await signFileToken(env, {
    fileId, op: "delete", uid: uid || "system",
    exp: Math.floor(Date.now() / 1000) + FILE_TOKEN_TTL_SEC,
  });
  try {
    const res = await fetch(`${state.tunnelUrl}/files/${encodeURIComponent(fileId)}`, {
      method: "DELETE", headers: { "X-File-Token": token },
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      await env.DB.prepare("DELETE FROM server_files WHERE id = ?").bind(fileId).run().catch(() => {});
      return true;
    }
  } catch { /* 忽略 */ }
  return false;
}

// ---- Web Push：WebCrypto VAPID JWT（不用 web-push 套件） ----
function base64UrlEncode(bytes) {
  const bin = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str) {
  const norm = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(norm + "=".repeat((4 - (norm.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// VAPID_PRIVATE_KEY 須為 PKCS8 DER 的 base64url 編碼；簽出每組 origin 一份 JWT。
async function makeVapidJwt(env, audience) {
  const keyBytes = base64UrlDecode(env.VAPID_PRIVATE_KEY);
  const key = await crypto.subtle.importKey(
    "pkcs8", keyBytes, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]
  );
  const header = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(new TextEncoder().encode(JSON.stringify({
    aud: audience,
    exp: now + 12 * 60 * 60,
    sub: env.VAPID_SUBJECT || "mailto:admin@example.com"
  })));
  const unsigned = `${header}.${payload}`;
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(unsigned)
  );
  return `${unsigned}.${base64UrlEncode(sig)}`;
}

// ---- Web Push payload 加密：RFC 8291（ECDH + HKDF）＋ RFC 8188 aes128gcm ----
// 全部用 WebCrypto，不用 web-push 套件。單一 record（rs=4096），
// 明文尾端加 0x02 分隔填充（最後一個 record 的標記）。
function concatBytes(...parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}

async function hkdf(ikmBytes, saltBytes, infoBytes, lengthBytes) {
  const baseKey = await crypto.subtle.importKey("raw", ikmBytes, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: saltBytes, info: infoBytes },
    baseKey,
    lengthBytes * 8
  );
  return new Uint8Array(bits);
}

// sub：{ p256dh, auth }（皆 base64url）；plaintext：Uint8Array。
// 回傳 aes128gcm 編碼的 body：salt(16) || rs(4, BE) || keyid 長度(1) ||
// 伺服器臨時公鑰(65) || AES-128-GCM 密文（含 16 bytes tag）。
async function encryptPushPayload(sub, plaintext) {
  const uaPublic = base64UrlDecode(sub.p256dh);
  const authSecret = base64UrlDecode(sub.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) throw new Error("invalid p256dh");
  if (authSecret.length < 16) throw new Error("invalid auth secret");
  // 單一 record：明文 + 0x02 分隔 + GCM tag(16) 必須放得進 rs=4096。
  if (plaintext.length + 1 + 16 > 4096) throw new Error("push payload too large");

  // 伺服器臨時 ECDH 金鑰對（每則通知一把，公鑰放進 body 的 keyid）。
  const serverKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]
  );
  const serverPublic = new Uint8Array(await crypto.subtle.exportKey("raw", serverKeys.publicKey));
  const uaKey = await crypto.subtle.importKey(
    "raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []
  );
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaKey }, serverKeys.privateKey, 256
  ));

  // RFC 8291 §3.3：IKM = HKDF(salt=auth_secret, IKM=ecdh_secret,
  // info="WebPush: info\0" || ua_public || as_public, L=32)
  const keyInfo = concatBytes(
    new TextEncoder().encode("WebPush: info\0"), uaPublic, serverPublic
  );
  const ikm = await hkdf(ecdhSecret, authSecret, keyInfo, 32);

  // RFC 8188 §2.2：CEK 與 NONCE 由 IKM 以隨機 salt 衍生。
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, salt, new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, salt, new TextEncoder().encode("Content-Encoding: nonce\0"), 12);

  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const record = concatBytes(plaintext, new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, tagLength: 128 }, aesKey, record
  ));

  const header = new Uint8Array(16 + 4 + 1 + serverPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false); // rs，big-endian
  header[20] = serverPublic.length; // keyid 長度（65）
  header.set(serverPublic, 21);
  return concatBytes(header, ciphertext);
}

// 推播訂閱 endpoint 驗證：只接受 https 且 host 為已知推播服務，
// 避免訂閱被當成 SSRF／任意 URL 的 POST 目標（sendPushToSubs 會對
// endpoint 發 POST 並帶 VAPID Authorization）。keys 須為合法 base64url：
// p256dh 解碼後 65 bytes 且首 byte 0x04（未壓縮 P-256 公鑰），
// auth 解碼後至少 16 bytes（RFC 8291 auth secret）。
const PUSH_ENDPOINT_HOSTS = ["fcm.googleapis.com", "web.push.apple.com"];
const PUSH_ENDPOINT_SUFFIXES = [".push.services.mozilla.com", ".notify.windows.com", ".wns.windows.com"];
function isValidPushEndpoint(endpoint) {
  let u;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  return PUSH_ENDPOINT_HOSTS.includes(host) ||
    host === "push.services.mozilla.com" ||
    PUSH_ENDPOINT_SUFFIXES.some((suffix) => host.endsWith(suffix));
}
function isValidPushKeys(p256dh, auth) {
  const b64url = /^[A-Za-z0-9_-]+={0,2}$/;
  if (!b64url.test(p256dh) || !b64url.test(auth)) return false;
  try {
    const pub = base64UrlDecode(p256dh);
    const secret = base64UrlDecode(auth);
    return pub.length === 65 && pub[0] === 0x04 && secret.length >= 16 && secret.length <= 64;
  } catch {
    return false;
  }
}

// 對所有推播訂閱者發送一則 Web Push（/api/push/send 與 Discord 公告排程共用）。
// 呼叫端須先確認 VAPID 金鑰已設定；失效訂閱（404/410）自動清除。
async function sendPushToAll(env, notification) {
  const subs = await env.DB.prepare("SELECT endpoint, p256dh, auth FROM push_subscriptions").all();
  return sendPushToSubs(env, subs.results, notification);
}

async function sendPushToSubs(env, subsList, { title, body, url }) {
  const subs = { results: subsList };
  const payload = new TextEncoder().encode(JSON.stringify({ title, body: body || "", url: url || "/" }));
  const jwtByOrigin = new Map();
  let sent = 0;
  let failed = 0;
  for (const sub of subs.results) {
    try {
      const origin = new URL(sub.endpoint).origin;
      if (!jwtByOrigin.has(origin)) jwtByOrigin.set(origin, await makeVapidJwt(env, origin));
      // RFC 8291 + RFC 8188：每筆訂閱用其 p256dh/auth 分別加密，
      // body 為 aes128gcm 編碼的密文，推播服務無法讀取內容。
      const encrypted = await encryptPushPayload(sub, payload);
      const res = await fetch(sub.endpoint, {
        method: "POST",
        headers: {
          Authorization: `vapid t=${jwtByOrigin.get(origin)}, k=${env.VAPID_PUBLIC_KEY}`,
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: "86400"
        },
        body: encrypted
      });
      if (res.ok || res.status === 201) sent += 1;
      else {
        failed += 1;
        // 404/410 表示訂閱已失效（瀏覽器取消或過期），清掉避免之後每次都失敗。
        if (res.status === 404 || res.status === 410) {
          await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(sub.endpoint).run();
        }
      }
    } catch {
      failed += 1;
    }
  }
  return { sent, failed, total: subs.results.length };
}

// ---- Discord 公告推播（免主機版：Cron 每分鐘輪詢公告頻道） ----
// 需要 env.DISCORD_TOKEN（Secret）與 env.ANNOUNCEMENT_CHANNEL_ID；
// 任一未設定就 no-op，使用者之後在 Cloudflare 後台設定後自動啟動。
// last seen message id 存 app_settings（key: discord_last_message_id），
// 直接寫 DB，不經 app-settings API 的 key 白名單。
const DISCORD_USER_AGENT = "FRC7526-AnnouncementPush (https://frc-learning.pages.dev, 1.0)";

// 共用：POST 一則訊息到 Discord 頻道。allowed_mentions 關閉解析，
// 避免標題／姓名含 @everyone 等字樣時誤觸全體提及。
// Discord 失敗只記錄並回傳 false，不影響呼叫端主流程。
async function postDiscordMessage(env, channelId, content, logLabel) {
  if (!env.DISCORD_TOKEN || !channelId) return false;
  try {
    const res = await fetch(
      `https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bot ${env.DISCORD_TOKEN}`,
          "Content-Type": "application/json",
          "User-Agent": DISCORD_USER_AGENT
        },
        body: JSON.stringify({ content: String(content).slice(0, 2000), allowed_mentions: { parse: [] } })
      }
    );
    if (!res.ok) {
      console.error(`Discord ${logLabel}失敗：HTTP ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Discord ${logLabel}失敗：${err && err.message ? err.message : err}`);
    return false;
  }
}

// 網站管理者發通知時，同步一則到 Discord 公告頻道。
async function postDiscordAnnouncement(env, { title, body, url }) {
  const lines = [`📢 ${title}`];
  if (body) lines.push(body);
  if (url && url !== "/") {
    lines.push(/^https?:\/\//i.test(url)
      ? url
      : `https://frc7526.com${url.startsWith("/") ? url : `/${url}`}`);
  }
  return postDiscordMessage(env, env.ANNOUNCEMENT_CHANNEL_ID, lines.join("\n"), "公告同步");
}

// ---- Discord 簽到通知（簽到／簽退成功後同步到簽到頻道） ----
// 需要 env.DISCORD_TOKEN（與公告共用同一隻 bot）與 env.ATTENDANCE_CHANNEL_ID；
// 任一未設定就靜默略過並回傳 false，簽到 API 照常成功、回應 discord:false。
// 只讀 ATTENDANCE_CHANNEL_ID，不影響公告 poller（只讀 ANNOUNCEMENT_CHANNEL_ID）。
function formatTaipeiDateTime(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

async function postDiscordAttendance(env, content) {
  return postDiscordMessage(env, env.ATTENDANCE_CHANNEL_ID, content, "簽到通知");
}

async function handleDiscordAnnouncementPush(env) {
  if (!env.DISCORD_TOKEN || !env.ANNOUNCEMENT_CHANNEL_ID || !env.DB) return;
  // VAPID 未設定時仍寫入站內訊息匣（推播只是其中一個管道）。

  let messages;
  try {
    const res = await fetch(
      `https://discord.com/api/v10/channels/${encodeURIComponent(env.ANNOUNCEMENT_CHANNEL_ID)}/messages?limit=10`,
      {
        headers: {
          Authorization: `Bot ${env.DISCORD_TOKEN}`,
          "User-Agent": DISCORD_USER_AGENT
        }
      }
    );
    if (res.status === 429) return; // 被限流就跳過本次，下分鐘再試。
    if (!res.ok) {
      // 401 Token 錯誤／403 無權限／404 頻道不存在：記錄後結束，不要 throw 洗版。
      console.error(`Discord 公告讀取失敗：HTTP ${res.status}`);
      return;
    }
    messages = await res.json();
  } catch (err) {
    console.error(`Discord 公告讀取失敗：${err && err.message ? err.message : err}`);
    return;
  }
  if (!Array.isArray(messages) || messages.length === 0) return;

  // Discord 回傳由新到舊；snowflake id 以 BigInt 比較大小（即時間順序）。
  const sorted = [...messages]
    .filter((m) => m && typeof m.id === "string" && /^\d+$/.test(m.id))
    .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
  if (sorted.length === 0) return;
  const latestId = sorted[sorted.length - 1].id;

  const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'discord_last_message_id'").first();
  const lastSeen = row && typeof row.value === "string" && /^\d+$/.test(row.value) ? row.value : null;

  const saveLastSeen = () => env.DB.prepare(
    "INSERT INTO app_settings (key, value, updated_at) VALUES ('discord_last_message_id', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  ).bind(latestId, new Date().toISOString()).run();

  if (lastSeen === null) {
    // 首次執行：只記錄目前最新訊息，不推播舊公告。
    await saveLastSeen();
    return;
  }

  const fresh = sorted.filter(
    (m) => BigInt(m.id) > BigInt(lastSeen) && !(m.author && m.author.bot)
  );
  for (const message of fresh) {
    const content = typeof message.content === "string" ? message.content.trim() : "";
    const body = content
      ? content.slice(0, 200)
      : "（附件或嵌入內容，請至 Discord 查看）";
    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
      await sendPushToAll(env, { title: "📢 社團公告", body, url: "/dashboard" });
    }
    // Discord 公告同步進站內訊息匣（dedupe 以 Discord 訊息 id 防重跑重複）；
    // 不自動建立站內公告，避免未經幹部確認的內容變成正式公告。
    try {
      await notifyProfiles(env, await approvedMemberIds(env), {
        kind: "discord", title: "📢 社團公告（Discord）", body,
        url: "/announcements", dedupeKey: `discord:${message.id}`,
      });
    } catch (err) {
      console.error(`Discord 公告訊息匣寫入失敗：${err && err.message ? err.message : err}`);
    }
  }
  // 即使最新訊息是 bot 發的也要更新，避免每分鐘重複掃描同一批。
  if (BigInt(latestId) > BigInt(lastSeen)) await saveLastSeen();
}

// ---- 線上判題（OJ）：ZeroJudge 式，Judge0 CE 判題服務 ----
// 題目與隱藏測資在 ./oj-problems.js（部署 Worker 時必須連同該模組一起上傳）。
// 判題走 ./judge0-pool.js 分流層：未設定 JUDGE0_KEYS / JUDGE0_KEY_1..N 時
// 維持單一公開端點 https://ce.judge0.com 無金鑰；設定多組金鑰後輪流分派、
// 保守限速、失敗冷卻換組、全域排隊（設定方式見 docs/Judge0多帳號分流.md）。
// Java (JDK 17) language_id=91，base64 傳輸。
// Piston 公開執行端點 2026-12 實測回 401 需授權，故不用。
const OJ_CODE_MAX_CHARS = 20000;
const OJ_MIN_INTERVAL_MS = 10000;
const OJ_DAILY_LIMIT = 100;

// 實戰主線階段一判題題（rb-*）與 OJ 題庫共用判題接口；
// /api/oj/problems 列表仍只回 OJ 30 題，rb- 題不進列表。
// （舊 lesson-* 56 題已移除；歷史 oj_submissions 紀錄保留不動。）
const ALL_OJ_PROBLEMS = [...OJ_PROBLEMS, ...ROBOT_PROBLEMS];

// 輸出比對：逐行去除尾端空白、忽略文末空行；floatTolerance 有值時改逐 token 數值容差比對。
function ojOutputMatches(actual, expected, floatTolerance) {
  const norm = (s) => String(s ?? "").replace(/\r\n/g, "\n").split("\n").map((l) => l.replace(/[ \t]+$/, ""));
  const a = norm(actual), e = norm(expected);
  while (a.length && a[a.length - 1] === "") a.pop();
  while (e.length && e[e.length - 1] === "") e.pop();
  if (floatTolerance != null) {
    const at = a.join("\n").split(/\s+/).filter(Boolean);
    const et = e.join("\n").split(/\s+/).filter(Boolean);
    if (at.length !== et.length) return false;
    return at.every((tok, i) => {
      const an = Number(tok), en = Number(et[i]);
      if (Number.isFinite(an) && Number.isFinite(en)) return Math.abs(an - en) <= floatTolerance;
      return tok === et[i];
    });
  }
  return a.length === e.length && a.every((line, i) => line === e[i]);
}

// 送一組測資到 Judge0（經分流層排隊／限速／換組重試）。
// 回傳 {statusId, stdout, stderr, compileOutput, timeMs}；
// 排隊或全組冷卻 throw JudgeBusyError（呼叫端轉 503 友善訊息），
// 其他判題服務錯誤 throw JudgeUnavailableError（呼叫端轉 502）。
async function ojRunOne(env, code, stdin) {
  // 判題語言由引擎設定決定（預設 Java JDK17=91）；無發布設定用 pool 預設。
  let languageId;
  try {
    const active = await getActiveCourse(env, parseJsonText);
    const id = active.engine && active.engine.judge && active.engine.judge.judge0LanguageId;
    if (Number.isInteger(id)) languageId = id;
  } catch { /* 設定讀取失敗不擋判題 */ }
  return getJudge0Pool(env).run(code, stdin, languageId);
}

function ojPublicProblem(p) {
  return {
    id: p.id, title: p.title, category: p.category, difficulty: p.difficulty,
    tags: p.tags, statement: p.statement, inputSpec: p.inputSpec,
    outputSpec: p.outputSpec, constraints: p.constraints, samples: p.samples,
    testCount: p.tests.length,
    // 實戰主線階段一判題題（rb-*）附所屬課程 id，供課程頁對應；OJ／舊課程題無此欄位。
    ...(p.lessonId ? { lessonId: p.lessonId } : {}),
  };
}

// ---- 實戰主線課程（robot_code）：20 課順序固定，lesson id 沿用舊 id 對應進度 ----
const ROBOT_LESSON_IDS = [
  "java-1", "java-2", "java-3", "java-4", "git-1",
  "wpilib-2", "wpilib-3", "sensors-1", "sensors-3", "sensors-2",
  "ir-3", "command-1", "command-2", "ir-1", "command-3",
  "sensors-4", "ir-2", "wpilib-1", "git-2", "ir-4",
  "router-1", "climber-1", "vision-2", "turret-1",
];
const ROBOT_CODE_MAX_CHARS = 20000;
const ROBOT_METRICS_MAX_CHARS = 4000;
// 行為模擬情境課（課 6-20）；伺服器模式走自有模擬伺服器，未設定/連不上時前端備援執行。
const SIM_LESSON_IDS = ROBOT_LESSON_IDS.slice(5);

// 課程雙版本（2026-12-16）：啟用版已發布內容的課 id 清單（isolate 快取，
// 由 getActiveCourse 30 秒 TTL 控制）；無發布內容時退回上方種子清單。
// 進度以 lesson id 對應保留，切換版本不重置學員資料。
let activeLessonIds = ROBOT_LESSON_IDS;
let activeSimLessonIds = SIM_LESSON_IDS;
async function refreshCourseIds(env) {
  try {
    const active = await getActiveCourse(env, parseJsonText);
    activeLessonIds = programmingLessonIdsFrom(active.content) || ROBOT_LESSON_IDS;
    activeSimLessonIds = simLessonIdsFrom(active.content) || SIM_LESSON_IDS;
  } catch { /* 讀取失敗維持種子清單 */ }
  return activeLessonIds;
}

function robotRecord(row) {
  return {
    lessonId: row.lesson_id,
    code: row.code,
    passedCode: row.passed_code,
    passed: row.passed === 1,
    attempts: row.attempts,
    metrics: row.metrics == null ? null : parseJsonText(row.metrics, null),
    updatedAt: row.updated_at,
  };
}

// 依 20 課順序彙總：已通過課數、已通過課 id、目前課程（第一課未通過者；全通過為 null）。
function robotProgressSummary(rows) {
  const byLesson = new Map(rows.map((r) => [r.lesson_id, r]));
  const completedLessonIds = activeLessonIds.filter((id) => byLesson.get(id)?.passed === 1);
  const currentLessonId = activeLessonIds.find((id) => byLesson.get(id)?.passed !== 1) ?? null;
  return { byLesson, completedLessonIds, completedLessons: completedLessonIds.length, currentLessonId };
}

// ---- 程式主線統一 41 課（2026-12-20 幹部完成狀況改進、2026-12-21 加網路資源 3 課）----
// 前端 LESSONS = mergeConceptLessons(綜合課) 共 41 課：24 綜合課
// （robot_code.passed/passed_code）＋17 觀念課（lesson_progress.completed）。
// 幹部總覽/明細/技能主線總覽的程式欄位一律用本清單彙總，不再只查
// robot_code 以 24 為分母（觀念課完成永遠看不到、卡點錯位的根因）。
// D1 啟用版內容優先：已含觀念課（41 課）照其順序/kind；只有綜合課時
// 比照前端 mergeConceptLessons 把種子觀念課注入對應綜合課之前；
// 無發布內容用下方種子清單（順序/kind/課名與前端一致）。
const CONCEPT_LESSON_SEED = [
  { id: "java-1a", anchorId: "java-1", title: "變數與型別入門" },
  { id: "java-2a", anchorId: "java-2", title: "條件判斷" },
  { id: "java-3a", anchorId: "java-3", title: "類別與物件" },
  { id: "java-4a", anchorId: "java-4", title: "方法、參數與回傳" },
  { id: "git-1a", anchorId: "git-1", title: "Git 入門：VS Code 圖形操作" },
  { id: "git-1b", anchorId: "git-1", title: "分支、合併與同步" },
  { id: "resources-1", anchorId: "wpilib-2", title: "網路資源怎麼找：官方文件與範例地圖" },
  { id: "wpilib-2a", anchorId: "wpilib-2", title: "橋接：看懂 starter 骨架" },
  { id: "sensors-2a", anchorId: "sensors-2", title: "PID 直覺：誤差與 P" },
  { id: "resources-2", anchorId: "ir-3", title: "底盤程式去哪找範例：差速、麥克納姆與 Swerve" },
  { id: "command-1a", anchorId: "command-1", title: "邊緣偵測與計數" },
  { id: "command-2a", anchorId: "command-2", title: "狀態機入門" },
  { id: "ir-1a", anchorId: "ir-1", title: "飛輪與前饋" },
  { id: "sensors-4a", anchorId: "sensors-4", title: "Limelight 入門" },
  { id: "wpilib-1a", anchorId: "wpilib-1", title: "自動模式結構" },
  { id: "ir-4a", anchorId: "ir-4", title: "專案結構與匯出" },
  { id: "resources-3", anchorId: "git-2", title: "讀開源隊伍程式：版本、授權與改成自己的" },
];
const CONCEPT_LESSON_ID_SET = new Set(CONCEPT_LESSON_SEED.map((l) => l.id));
// 綜合課種子課名（與前端 CANONICAL_TITLES 覆蓋後顯示一致；未覆蓋者用原課名）。
const COMPREHENSIVE_LESSON_TITLES = {
  "java-1": "運算、輸入輸出", "java-2": "迴圈", "java-3": "建構子與封裝",
  "java-4": "static、多載與傳參照", "git-1": "隊上格式約定與 String 方法",
  "wpilib-2": "馬達控制器", "wpilib-3": "搖桿與 Arcade Drive",
  "sensors-1": "編碼器", "sensors-3": "陀螺儀", "sensors-2": "PID 入門完整版",
  "ir-3": "進球機構：把地上的球吸進來",
  "command-1": "輸送帶與計數：把球排好、數清楚",
  "command-2": "機構協調：狀態機讓進球不卡、不重數",
  "ir-1": "飛輪 PID 與前饋：把轉速穩穩守住",
  "command-3": "射球序列：到速才送球，一顆一顆來",
  "sensors-4": "Limelight 瞄準：用視覺把目標對到正前方",
  "ir-2": "距離與角度計算：多遠就用多少轉速",
  "wpilib-1": "自動模式", "git-2": "按鈕綁定與指令組合",
  "ir-4": "完整比賽與匯出", "router-1": "控制盤轉盤 Router",
  "climber-1": "吊掛 Climber", "vision-2": "視覺辨識擴充",
  "turret-1": "旋轉砲塔 Turret（進階）",
};
// 匯出涵蓋課（前端 WPILIB_LESSON_ORDER）：19 課模擬綜合課的 passed_code
// 組裝成 WPILib 專案；未滿也可先匯出（缺課以骨架標示），19/19 為完整。
const EXPORT_LESSON_IDS = [
  "wpilib-2", "wpilib-3", "sensors-1", "sensors-3", "sensors-2", "ir-3",
  "command-1", "command-2", "ir-1", "command-3", "sensors-4", "ir-2",
  "vision-2", "wpilib-1", "git-2", "ir-4", "router-1", "climber-1", "turret-1",
];

function seedUnifiedLessons() {
  const out = [];
  for (const id of ROBOT_LESSON_IDS) {
    for (const c of CONCEPT_LESSON_SEED) {
      if (c.anchorId === id) out.push({ id: c.id, kind: "concept", title: c.title });
    }
    out.push({ id, kind: "comprehensive", title: COMPREHENSIVE_LESSON_TITLES[id] || id });
  }
  return out.map((l, i) => ({ ...l, number: i + 1 }));
}

function unifiedLessonsFromContent(content) {
  const lessons = content && content.programming && Array.isArray(content.programming.lessons)
    ? content.programming.lessons.filter((l) => l && typeof l.id === "string" && l.id)
    : [];
  if (!lessons.length) return seedUnifiedLessons();
  const sorted = lessons
    .map((l, i) => ({ l, i }))
    .sort((a, b) => (Number.isInteger(a.l.number) ? a.l.number : a.i + 1) -
      (Number.isInteger(b.l.number) ? b.l.number : b.i + 1) || a.i - b.i)
    .map((x) => x.l);
  const present = new Set(sorted.map((l) => l.id));
  const seen = new Set();
  const out = [];
  const pushConcept = (c) => {
    if (seen.has(c.id)) return;
    seen.add(c.id);
    out.push({ id: c.id, kind: "concept", title: c.title });
  };
  for (const lesson of sorted) {
    for (const c of CONCEPT_LESSON_SEED) {
      if (c.anchorId === lesson.id && !present.has(c.id)) pushConcept(c);
    }
    if (seen.has(lesson.id)) continue;
    seen.add(lesson.id);
    const kind = lesson.kind === "concept" || CONCEPT_LESSON_ID_SET.has(lesson.id)
      ? "concept" : "comprehensive";
    // 綜合課課名比照前端 CANONICAL_TITLES 覆蓋（D1 舊標題不錯位顯示）。
    const title = (kind === "comprehensive" && COMPREHENSIVE_LESSON_TITLES[lesson.id]) ||
      (typeof lesson.title === "string" && lesson.title.trim() ? lesson.title : lesson.id);
    out.push({ id: lesson.id, kind, title });
  }
  for (const c of CONCEPT_LESSON_SEED) if (!present.has(c.id)) pushConcept(c);
  return out.map((l, i) => ({ ...l, number: i + 1 }));
}

async function getUnifiedProgrammingLessons(env) {
  try {
    // 幹部總覽非熱路徑：強制讀最新啟用版，避免 isolate 快取讓清單落後發布。
    const active = await getActiveCourse(env, parseJsonText, true);
    return unifiedLessonsFromContent(active.content);
  } catch {
    return seedUnifiedLessons();
  }
}

// lesson_progress 查詢（migration 0029 mini 欄位；舊環境缺欄時 fallback
// 回 NULL，不編造部分進度，也不讓總覽整體失敗）。
async function queryLessonProgressRows(env, profileId = null) {
  const where = profileId ? " WHERE profile_id = ?" : "";
  const bind = (stmt) => (profileId ? stmt.bind(profileId) : stmt);
  try {
    const rows = await bind(env.DB.prepare(
      `SELECT profile_id, lesson_id, completed, quiz_score, mini_done, mini_total, updated_at FROM lesson_progress${where}`
    )).all();
    return rows.results;
  } catch {
    const rows = await bind(env.DB.prepare(
      `SELECT profile_id, lesson_id, completed, quiz_score, updated_at FROM lesson_progress${where}`
    )).all();
    return rows.results.map((r) => ({ ...r, mini_done: null, mini_total: null }));
  }
}

// 依統一清單彙總單一學員：觀念課看 lesson_progress.completed、
// 綜合課看 robot_code.passed；attempted = 有任一學習證據（嘗試/小關卡/測驗）。
function summarizeUnifiedProgress(lessons, codeRows, progressRows) {
  const codeBy = new Map((codeRows || []).map((r) => [r.lesson_id, r]));
  const progBy = new Map((progressRows || []).map((r) => [r.lesson_id, r]));
  const states = lessons.map((lesson) => {
    const code = codeBy.get(lesson.id) || null;
    const prog = progBy.get(lesson.id) || null;
    const completed = lesson.kind === "concept"
      ? prog?.completed === 1
      : code?.passed === 1;
    const attempted = completed || Boolean(code) ||
      (prog != null && ((prog.mini_done ?? 0) > 0 || prog.quiz_score != null || prog.completed === 1));
    const hasPassedCode = Boolean(code && (
      code.has_passed_code === 1 ||
      (typeof code.passed_code === "string" && code.passed_code.trim() !== "")));
    const lastActivity = [code?.updated_at, prog?.updated_at].filter(Boolean).sort().pop() || null;
    return { lesson, code, prog, completed, attempted, hasPassedCode, lastActivity };
  });
  const completedStates = states.filter((s) => s.completed);
  const conceptStates = states.filter((s) => s.lesson.kind === "concept");
  const comprehensiveStates = states.filter((s) => s.lesson.kind !== "concept");
  const current = states.find((s) => !s.completed) || null;
  const exportReadyCount = EXPORT_LESSON_IDS.filter((id) =>
    states.some((s) => s.lesson.id === id && s.hasPassedCode)).length;
  const attemptedLessonIds = states.filter((s) => s.attempted).map((s) => s.lesson.id);
  return {
    states,
    completedLessons: completedStates.length,
    totalLessons: lessons.length,
    percent: lessons.length ? Math.round((completedStates.length / lessons.length) * 100) : 0,
    completedLessonIds: completedStates.map((s) => s.lesson.id),
    conceptCompleted: conceptStates.filter((s) => s.completed).length,
    conceptTotal: conceptStates.length,
    comprehensivePassed: comprehensiveStates.filter((s) => s.completed).length,
    comprehensiveTotal: comprehensiveStates.length,
    currentLessonId: current ? current.lesson.id : null,
    currentLesson: current
      ? { id: current.lesson.id, kind: current.lesson.kind, number: current.lesson.number, title: current.lesson.title }
      : null,
    attemptedLessons: attemptedLessonIds.length,
    attemptedLessonIds,
    status: completedStates.length >= lessons.length && lessons.length > 0
      ? "completed"
      : attemptedLessonIds.length > 0 ? "in-progress" : "not-started",
    passedCodeCount: states.filter((s) => s.hasPassedCode).length,
    exportReadyCount,
    exportTotal: EXPORT_LESSON_IDS.length,
    exportComplete: exportReadyCount >= EXPORT_LESSON_IDS.length,
    exportStatus: exportReadyCount >= EXPORT_LESSON_IDS.length
      ? "complete" : exportReadyCount > 0 ? "partial" : "none",
    lastLessonActivity: states.map((s) => s.lastActivity).filter(Boolean).sort().pop() || null,
  };
}

// 幹部總覽/明細共用的學員彙總欄位（不含逐課 states）。
function unifiedSummaryFields(summary) {
  const { states: _states, lastLessonActivity: _last, ...fields } = summary;
  return fields;
}

// Cron 清理過期認證資料（每分鐘跑，DELETE 皆以時間條件限定、量小）:
// - sessions：已過期者（resolveCaller 本來就擋，清理只是回收空間）。
// - email_codes：過期超過 48 小時者（保留 48 小時確保不影響
//   createEmailCode 的 24 小時每日上限計數）。
// - auth_rate：30 天未活動且未在鎖定期者（登入失敗升級計數 30 天後重置）。
async function cleanupExpiredAuthData(env) {
  if (!env.DB) return;
  try {
    const now = Date.now();
    await env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?")
      .bind(new Date(now).toISOString()).run();
    await env.DB.prepare("DELETE FROM email_codes WHERE expires_at <= ?")
      .bind(new Date(now - 48 * 60 * 60 * 1000).toISOString()).run();
    await env.DB.prepare(
      "DELETE FROM auth_rate WHERE last_at <= ? AND (locked_until IS NULL OR locked_until <= ?)"
    ).bind(new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString(), new Date(now).toISOString()).run();
    // 0011 表可能尚未套用（舊環境）：各自 try，缺表不影響其他清理。
    try {
      await env.DB.prepare("DELETE FROM notifications WHERE read_at IS NOT NULL AND read_at <= ?")
        .bind(new Date(now - 180 * 24 * 60 * 60 * 1000).toISOString()).run();
    } catch { /* 0011 未套用 */ }
    try {
      await env.DB.prepare("DELETE FROM audit_logs WHERE created_at <= ?")
        .bind(new Date(now - 730 * 24 * 60 * 60 * 1000).toISOString()).run();
    } catch { /* 0011 未套用 */ }
    // 0026：上傳預留（pending）過期逾 24 小時未 finalize 者清列；
    // 校內伺服器端未完成檔案由伺服器自行清理，ready 列永不自動刪。
    try {
      await env.DB.prepare(
        "DELETE FROM server_files WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= ?"
      ).bind(new Date(now - 24 * 60 * 60 * 1000).toISOString()).run();
    } catch { /* 0026 未套用 */ }
  } catch (err) {
    console.error(`過期認證資料清理失敗：${err && err.message ? err.message : err}`);
  }
}


// ---- 五項功能（2026-12-14）：排行榜/徽章、賽季日曆、截止提醒、證書、出席率 ----
// 全部由既有資料即時計算，不寫入學員資料；唯一新表 assignment_reminders（0008）
// 只記錄提醒已送狀態。賽季隊伍日期存 app_settings.season_calendar（JSON）。

const ROBOT_STAGES = [
  { id: "foundation", label: "階段一：工具與 Java 基礎", lessonIds: ROBOT_LESSON_IDS.slice(0, 5) },
  { id: "drivetrain", label: "階段二：底盤", lessonIds: ROBOT_LESSON_IDS.slice(5, 10) },
  { id: "intake", label: "階段三：進球與輸送", lessonIds: ROBOT_LESSON_IDS.slice(10, 13) },
  { id: "shooter", label: "階段四：射手與瞄準", lessonIds: ROBOT_LESSON_IDS.slice(13, 17) },
  { id: "integration", label: "階段五：自動與整合", lessonIds: ROBOT_LESSON_IDS.slice(17, 20) },
  { id: "components", label: "階段六：部件進階", lessonIds: ROBOT_LESSON_IDS.slice(20, 24) },
];

// 徽章定義：依現有資料可判定者。icon 為前端顯示用 emoji，description 說明條件。
const BADGE_DEFS = [
  ...ROBOT_STAGES.map((st) => ({
    id: `stage-${st.id}`, label: `${st.label.split("：")[1]}完成`, icon: "🏁",
    description: `完成${st.label}全部課程`,
  })),
  { id: "lessons-5", label: "課程起步", icon: "🌱", description: "完成 5 課" },
  { id: "lessons-10", label: "課程過半", icon: "🚀", description: "完成 10 課" },
  { id: "lessons-15", label: "課程衝刺", icon: "🔥", description: "完成 15 課" },
  { id: "lessons-20", label: "主線完工", icon: "🏆", description: "完成主線 20 課" },
  { id: "lessons-24", label: "機器人完工", icon: "👑", description: "完成全部 24 課（含部件進階）" },
  { id: "oj-1", label: "判題首 AC", icon: "✅", description: "歷史線上判題 AC 1 題" },
  { id: "oj-10", label: "判題十題", icon: "💻", description: "歷史線上判題 AC 10 題" },
  { id: "oj-20", label: "判題二十題", icon: "🧠", description: "歷史線上判題 AC 20 題" },
  { id: "oj-30", label: "判題全制霸", icon: "👑", description: "歷史線上判題 AC 全部 30 題" },
  { id: "attend-5", label: "出席 5 天", icon: "📅", description: "累計簽到出席 5 天" },
  { id: "attend-10", label: "出席 10 天", icon: "⭐", description: "累計簽到出席 10 天" },
  { id: "attend-20", label: "出席 20 天", icon: "🌟", description: "累計簽到出席 20 天" },
  { id: "attend-30", label: "出席 30 天", icon: "💎", description: "累計簽到出席 30 天" },
  { id: "perfect-attendance", label: "全勤", icon: "🎖️", description: "有簽到活動的日子全數出席（至少 5 個活動日）" },
  // 繪圖/加工主線（2026-12-14）：門檻以完成課數計，不宣稱「全部完成」
  // （各主線總課數由內容檔定義，約 10 課）。
  { id: "fusion-1", label: "繪圖起步", icon: "🎨", description: "完成繪圖（Fusion）主線 1 課" },
  { id: "fusion-5", label: "繪圖進階", icon: "📐", description: "完成繪圖（Fusion）主線 5 課" },
  { id: "fusion-10", label: "繪圖十課", icon: "🏗️", description: "完成繪圖（Fusion）主線 10 課" },
  { id: "machining-1", label: "加工起步", icon: "🔩", description: "完成加工主線 1 課" },
  { id: "machining-5", label: "加工進階", icon: "🛠️", description: "完成加工主線 5 課" },
  { id: "machining-9", label: "加工完成", icon: "⚙️", description: "完成加工主線全部 9 課" },
  { id: "electrical-1", label: "配電起步", icon: "⚡", description: "完成配電與氣動主線 1 課" },
  { id: "electrical-4", label: "配電進階", icon: "🔌", description: "完成配電與氣動主線 4 課" },
  { id: "electrical-8", label: "配電氣動完成", icon: "💨", description: "完成配電與氣動主線 8 課" },
  { id: "competition-1", label: "比賽起步", icon: "🏁", description: "完成比賽實務主線 1 課" },
  { id: "competition-4", label: "比賽進階", icon: "🧭", description: "完成比賽實務主線 4 課" },
  { id: "competition-8", label: "比賽實務完成", icon: "🏆", description: "完成比賽實務主線 8 課" },
  { id: "outreach-1", label: "公關起步", icon: "📣", description: "完成公關行政主線 1 課" },
  { id: "outreach-3", label: "公關進階", icon: "🤝", description: "完成公關行政主線 3 課" },
  { id: "outreach-6", label: "公關行政完成", icon: "🌟", description: "完成公關行政主線 6 課" },
];

function computeBadges(stats, totalActivityDays) {
  const earned = new Set();
  for (const st of ROBOT_STAGES) {
    if (st.lessonIds.every((id) => stats.passedLessonIds.has(id))) earned.add(`stage-${st.id}`);
  }
  for (const n of [5, 10, 15, 20, 24]) if (stats.completedLessons >= n) earned.add(`lessons-${n}`);
  for (const n of [1, 10, 20, 30]) if (stats.ojAc >= n) earned.add(`oj-${n}`);
  for (const n of [5, 10, 20, 30]) if (stats.attendanceDays >= n) earned.add(`attend-${n}`);
  if (totalActivityDays >= 5 && stats.attendanceDays >= totalActivityDays) earned.add("perfect-attendance");
  for (const n of [1, 5, 10]) if ((stats.fusionPassed || 0) >= n) earned.add(`fusion-${n}`);
  for (const n of [1, 5, 9]) if ((stats.machiningPassed || 0) >= n) earned.add(`machining-${n}`);
  for (const n of [1, 4, 8]) if ((stats.electricalPassed || 0) >= n) earned.add(`electrical-${n}`);
  for (const n of [1, 4, 8]) if ((stats.competitionPassed || 0) >= n) earned.add(`competition-${n}`);
  for (const n of [1, 3, 6]) if ((stats.outreachPassed || 0) >= n) earned.add(`outreach-${n}`);
  return BADGE_DEFS.filter((b) => earned.has(b.id)).map((b) => b.id);
}

// 全員統計（排行榜/徽章共用）：只回姓名與統計，不含 email/學號/profileId。
// 計分：綜合分 = 技能主線完成課數×10 + 判題 AC 題數×5 + 出席天數×2（介面註明）；
// completedLessons 維持程式主線完成數（前端既有欄位），繪圖/加工另回
// 各技能主線完成數並同權重計入綜合分。
// 出席天數 = 台北日期 distinct 簽到天數；ojAc 只計 /oj 30 題（排除 lesson-/rb-）。
let leaderboardCache = null; // { at, entries(with _pid), totalActivityDays }
let ojStatsCache = null; // { at, rows } OJ 全班統計快取
const LEADERBOARD_CACHE_MS = 30000;
async function computeLeaderboard(env, callerId) {
  if (leaderboardCache && Date.now() - leaderboardCache.at < LEADERBOARD_CACHE_MS) {
    return {
      entries: leaderboardCache.entries.map((e) => {
        const { _pid, ...rest } = e;
        return { ...rest, isMe: _pid === callerId };
      }),
      totalActivityDays: leaderboardCache.totalActivityDays,
    };
  }
  const [profiles, codeRows, ojRows, attendRows, activity, trackRows] = await Promise.all([
    env.DB.prepare(
    `SELECT p.id, p.name FROM profiles p
     LEFT JOIN account_status a ON a.profile_id = p.id
     WHERE p.approval_status = 'approved' AND COALESCE(a.disabled, 0) = 0
     ORDER BY p.created_at ASC`
    ).all(),
    env.DB.prepare(
      "SELECT profile_id, lesson_id FROM robot_code WHERE passed = 1"
    ).all(),
    env.DB.prepare(
      `SELECT profile_id, COUNT(DISTINCT problem_id) AS oj_ac FROM oj_submissions
       WHERE verdict = 'AC' AND problem_id NOT LIKE 'lesson-%' AND problem_id NOT LIKE 'rb-%'
       GROUP BY profile_id`
    ).all(),
    env.DB.prepare(
      `SELECT profile_id, COUNT(DISTINCT date(check_in_at, '+8 hours')) AS days, COUNT(*) AS checkins
       FROM attendance_logs GROUP BY profile_id`
    ).all(),
    env.DB.prepare(
      "SELECT COUNT(DISTINCT date(check_in_at, '+8 hours')) AS days FROM attendance_logs"
    ).first(),
    // 繪圖/加工完成數（track_progress passed）。migration 0009 尚未套用的環境
    // （部署順序或舊測試）查不到表時視為 0，不讓排行榜整體失敗。
    (async () => {
      try {
        return await env.DB.prepare(
          `SELECT profile_id, track, lesson_id FROM track_progress WHERE status = 'passed'`
        ).all();
      } catch (err) {
        console.error(`排行榜主線完成數查詢失敗（0009 未套用？）：${err && err.message ? err.message : err}`);
        return { results: [] };
      }
    })(),
  ]);
  const totalActivityDays = activity ? activity.days : 0;
  const passedBy = new Map();
  for (const r of codeRows.results) {
    if (!ROBOT_LESSON_IDS.includes(r.lesson_id)) continue;
    if (!passedBy.has(r.profile_id)) passedBy.set(r.profile_id, new Set());
    passedBy.get(r.profile_id).add(r.lesson_id);
  }
  const ojBy = new Map(ojRows.results.map((r) => [r.profile_id, r.oj_ac]));
  const attendBy = new Map(attendRows.results.map((r) => [r.profile_id, r]));
  const trackBy = new Map();
  for (const r of trackRows.results) {
    // 只計白名單內的真實課程，忽略歷史/異常的假 lesson_id 列。
    if (!isValidTrackLesson(r.track, r.lesson_id)) continue;
    if (!trackBy.has(r.profile_id)) trackBy.set(r.profile_id, { fusion: 0, machining: 0, electrical: 0, competition: 0, outreach: 0 });
    trackBy.get(r.profile_id)[r.track] += 1;
  }
  const entries = profiles.results.map((p) => {
    const passedLessonIds = passedBy.get(p.id) || new Set();
    const completedLessons = passedLessonIds.size;
    const fusionPassed = trackBy.get(p.id)?.fusion || 0;
    const machiningPassed = trackBy.get(p.id)?.machining || 0;
    const electricalPassed = trackBy.get(p.id)?.electrical || 0;
    const competitionPassed = trackBy.get(p.id)?.competition || 0;
    const outreachPassed = trackBy.get(p.id)?.outreach || 0;
    const ojAc = ojBy.get(p.id) || 0;
    const attendanceDays = attendBy.get(p.id)?.days || 0;
    const checkins = attendBy.get(p.id)?.checkins || 0;
    const score = (completedLessons + fusionPassed + machiningPassed + electricalPassed + competitionPassed + outreachPassed) * 10 + ojAc * 5 + attendanceDays * 2;
    const badges = computeBadges(
      { passedLessonIds, completedLessons, ojAc, attendanceDays, fusionPassed, machiningPassed, electricalPassed, competitionPassed, outreachPassed },
      totalActivityDays);
    return {
      _pid: p.id,
      name: p.name, isMe: p.id === callerId,
      completedLessons, totalLessons: ROBOT_LESSON_IDS.length,
      fusionPassed, machiningPassed, electricalPassed, competitionPassed, outreachPassed,
      ojAc, attendanceDays, checkins, score, badges, badgeCount: badges.length,
    };
  });
  entries.sort((a, b) => b.score - a.score || b.completedLessons - a.completedLessons ||
    b.ojAc - a.ojAc || b.attendanceDays - a.attendanceDays || a.name.localeCompare(b.name, "zh-Hant"));
  entries.forEach((e, i) => { e.rank = i + 1; });
  leaderboardCache = { at: Date.now(), entries, totalActivityDays };
  return {
    entries: entries.map((e) => { const { _pid, ...rest } = e; return rest; }),
    totalActivityDays,
  };
}

// ---- 賽季日曆：隊伍專屬日期（區域賽/營隊等）管理員編輯，存 app_settings JSON ----
const SEASON_CALENDAR_KEY = "season_calendar";
const SEASON_EVENT_KINDS = ["regional", "camp", "competition", "other"];

function isValidDateOnly(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// 驗證並正規化管理員送入的隊伍日期清單；不合法回 null。
function normalizeSeasonEvents(input) {
  if (!Array.isArray(input) || input.length > 30) return null;
  const out = [];
  for (const ev of input) {
    if (!isJsonObject(ev)) return null;
    const titleZh = typeof ev.titleZh === "string" ? ev.titleZh.trim() : "";
    const titleEn = typeof ev.titleEn === "string" ? ev.titleEn.trim() : "";
    const noteZh = typeof ev.noteZh === "string" ? ev.noteZh.trim() : "";
    const noteEn = typeof ev.noteEn === "string" ? ev.noteEn.trim() : "";
    const kind = SEASON_EVENT_KINDS.includes(ev.kind) ? ev.kind : "other";
    if (!titleZh || titleZh.length > 100 || titleEn.length > 100) return null;
    if (noteZh.length > 300 || noteEn.length > 300) return null;
    if (!isValidDateOnly(ev.date)) return null;
    const endDate = ev.endDate == null || ev.endDate === "" ? null : ev.endDate;
    if (endDate !== null && (!isValidDateOnly(endDate) || endDate < ev.date)) return null;
    out.push({
      id: isNonEmptyString(ev.id, 64) ? ev.id : newId(),
      kind, titleZh, titleEn, date: ev.date, endDate, noteZh, noteEn,
    });
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

async function readSeasonEvents(env) {
  const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = ?")
    .bind(SEASON_CALENDAR_KEY).first();
  if (!row || !row.value) return [];
  const parsed = parseJsonText(row.value, []);
  return normalizeSeasonEvents(parsed) || [];
}

// ---- 作業截止提醒（cron 每分鐘）：截止前 24 小時與 1 小時各一次 ----
// 只提醒未交者（approved、未停用、非 admin）；assignment_reminders 先搶記
// （INSERT OR IGNORE + changes 判斷）防多實例/重跑重複。Discord 只發彙總
// （作業名＋未交人數，不列姓名）到公告頻道。
function parseDueDate(due) {
  if (typeof due !== "string" || !due.trim()) return null;
  const v = due.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    // 不存在的曆日（2026-02-30）Date.parse 會默默進位到 3/2，必須先擋。
    if (!isValidDateOnly(v)) return null;
    // 純日期 = 台北時間當天 23:59:59 截止（前端 date input 慣例）。
    const t = Date.parse(`${v}T23:59:59+08:00`);
    return Number.isNaN(t) ? null : t;
  }
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(v)) {
    if (!isValidDateOnly(v.slice(0, 10))) return null;
    // 無時區的 datetime-local 視為台北時間。
    const t = Date.parse(`${v.replace(" ", "T")}+08:00`);
    return Number.isNaN(t) ? null : t;
  }
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

async function handleAssignmentReminders(env, now = new Date()) {
  if (!env.DB) return { reminded: 0 };
  const nowMs = now.getTime();
  let reminded = 0;
  try {
    const sources = [
      { kind: "course", label: "課程作業", url: "/learn/assignments",
        listSql: "SELECT id, title, due_date FROM assignments WHERE due_date IS NOT NULL AND due_date <> ''",
        subSql: "SELECT DISTINCT profile_id FROM submissions WHERE assignment_id = ?" },
      { kind: "team", label: "隊伍作業", url: "/assignments",
        listSql: "SELECT id, title, due_date FROM team_assignments WHERE due_date IS NOT NULL AND due_date <> ''",
        subSql: "SELECT DISTINCT profile_id FROM team_submissions WHERE assignment_id = ?" },
    ];
    for (const src of sources) {
      const rows = await env.DB.prepare(src.listSql).all();
      for (const a of rows.results) {
        const dueMs = parseDueDate(a.due_date);
        if (dueMs === null) continue;
        const remainMs = dueMs - nowMs;
        if (remainMs <= 0 || remainMs > 24 * 3600 * 1000) continue;
        const threshold = remainMs <= 3600 * 1000 ? 1 : 24;
        // 先搶記：已提醒過（changes=0）就跳過，確保各門檻只送一次。
        const claim = await env.DB.prepare(
          `INSERT OR IGNORE INTO assignment_reminders
             (assignment_kind, assignment_id, threshold_hours, recipient_count, sent_at)
           VALUES (?, ?, ?, 0, ?)`
        ).bind(src.kind, a.id, threshold, now.toISOString()).run();
        if (!claim.meta || claim.meta.changes === 0) continue;
        const submitted = new Set(
          (await env.DB.prepare(src.subSql).bind(a.id).all()).results.map((r) => r.profile_id));
        const members = await env.DB.prepare(
          `SELECT p.id FROM profiles p
           LEFT JOIN account_status s ON s.profile_id = p.id
           WHERE p.approval_status = 'approved' AND COALESCE(s.disabled, 0) = 0 AND p.role <> 'admin'`
        ).all();
        const recipients = members.results.map((r) => r.id).filter((id) => !submitted.has(id));
        await env.DB.prepare(
          `UPDATE assignment_reminders SET recipient_count = ?
           WHERE assignment_kind = ? AND assignment_id = ? AND threshold_hours = ?`
        ).bind(recipients.length, src.kind, a.id, threshold).run();
        if (recipients.length === 0) continue;
        reminded += 1;
        const dueText = formatTaipeiDateTime(new Date(dueMs));
        const whenText = threshold === 1 ? "1 小時內" : "24 小時內";
        await notifyProfiles(env, recipients, {
          kind: "assignment_due", title: `⏰ ${src.label}即將截止`,
          body: `「${a.title}」將於 ${dueText} 截止（${whenText}），你尚未繳交。`,
          url: src.url,
          dedupeKey: `assignment-due:${src.kind}:${a.id}:${threshold}`,
        });
        if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
          const placeholders = recipients.map(() => "?").join(",");
          const subs = await env.DB.prepare(
            `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE profile_id IN (${placeholders})`
          ).bind(...recipients).all();
          if (subs.results.length > 0) {
            await sendPushToSubs(env, subs.results, {
              title: `⏰ ${src.label}即將截止`,
              body: `「${a.title}」將於 ${dueText} 截止（${whenText}），你尚未繳交。`,
              url: src.url,
            });
          }
        }
        await postDiscordAnnouncement(env, {
          title: `${src.label}截止提醒`,
          body: `「${a.title}」將於 ${dueText} 截止（${whenText}），尚有 ${recipients.length} 人未繳交。`,
          url: src.url,
        });
      }
    }
  } catch (err) {
    console.error(`作業截止提醒失敗：${err && err.message ? err.message : err}`);
  }
  return { reminded };
}

// ---- 出席率報表（admin/officer）：期間內活動日為分母 ----
// 個人出席率 = 本人有簽到天數 / 期間內全隊有簽到活動天數（台北日期）。
// 趨勢桶（週=台北週一開始、月=台北年月）：全隊出席率 =
// Σ個人出席天數 / (桶內活動天數 × 成員數)。
function taipeiDateStr(ms) {
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
// 台北「今天」的 UTC ISO 區間 [start, end)：audit_logs.created_at 存
// UTC ISO，每日計數（AI 上限）須用區間查詢；用 UTC 日期 LIKE 前綴會在
// 台北凌晨 00:00–08:00 仍計前一天（2026-12-17 修復）。
function taipeiDayRangeUtc(nowMs) {
  const startMs = Date.parse(`${taipeiDateStr(nowMs)}T00:00:00+08:00`);
  return {
    start: new Date(startMs).toISOString(),
    end: new Date(startMs + 24 * 3600 * 1000).toISOString(),
  };
}
function bucketKey(dateStr, granularity) {
  if (granularity === "month") return dateStr.slice(0, 7);
  const d = new Date(`${dateStr}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // 週一=0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

async function attendanceReport(env, from, to, granularity) {
  // check_in_at 為 ISO UTC；以台北日期範圍過濾（from 00:00+08 ~ to 23:59+08）。
  const fromMs = Date.parse(`${from}T00:00:00+08:00`);
  const toMs = Date.parse(`${to}T23:59:59+08:00`);
  const [profiles, logs] = await Promise.all([
    env.DB.prepare(
      `SELECT p.id, p.name, p.role, tm.team_role FROM profiles p
       LEFT JOIN team_members tm ON tm.profile_id = p.id
       LEFT JOIN account_status a ON a.profile_id = p.id
       WHERE p.approval_status = 'approved' AND COALESCE(a.disabled, 0) = 0
       ORDER BY p.created_at ASC`
    ).all(),
    env.DB.prepare(
      `SELECT profile_id, check_in_at, duration_minutes FROM attendance_logs
       WHERE check_in_at >= ? AND check_in_at <= ? ORDER BY check_in_at ASC`
    ).bind(new Date(fromMs).toISOString(), new Date(toMs).toISOString()).all(),
  ]);
  const activityDays = new Set();
  const perPerson = new Map(profiles.results.map((p) => [p.id, {
    name: p.name, role: p.role, teamRole: p.team_role || null,
    days: new Set(), checkins: 0, totalMinutes: 0,
  }]));
  const buckets = new Map();
  for (const log of logs.results) {
    const day = taipeiDateStr(Date.parse(log.check_in_at));
    activityDays.add(day);
    const person = perPerson.get(log.profile_id);
    if (person) {
      person.days.add(day);
      person.checkins += 1;
      person.totalMinutes += log.duration_minutes || 0;
    }
    const key = bucketKey(day, granularity);
    if (!buckets.has(key)) buckets.set(key, { bucket: key, activityDays: new Set(), personDays: new Set(), checkins: 0 });
    const b = buckets.get(key);
    b.activityDays.add(day);
    b.personDays.add(`${log.profile_id}|${day}`);
    b.checkins += 1;
  }
  const totalActivityDays = activityDays.size;
  const memberCount = profiles.results.length;
  const members = [...perPerson.values()].map((p) => ({
    name: p.name, role: p.role, teamRole: p.teamRole,
    attendedDays: p.days.size, checkins: p.checkins, totalMinutes: p.totalMinutes,
    rate: totalActivityDays > 0 ? Math.round((p.days.size / totalActivityDays) * 1000) / 10 : null,
  })).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.attendedDays - a.attendedDays ||
    a.name.localeCompare(b.name, "zh-Hant"));
  const trend = [...buckets.values()].sort((a, b) => a.bucket.localeCompare(b.bucket)).map((b) => ({
    bucket: b.bucket,
    activityDays: b.activityDays.size,
    personDays: b.personDays.size,
    checkins: b.checkins,
    teamRate: b.activityDays.size > 0 && memberCount > 0
      ? Math.round((b.personDays.size / (b.activityDays.size * memberCount)) * 1000) / 10
      : null,
  }));
  const totalPersonDays = members.reduce((sum, m) => sum + m.attendedDays, 0);
  return {
    from, to, granularity, memberCount, totalActivityDays,
    teamRate: totalActivityDays > 0 && memberCount > 0
      ? Math.round((totalPersonDays / (totalActivityDays * memberCount)) * 1000) / 10 : null,
    definition: "個人出席率 = 本人有簽到天數 ÷ 期間內全隊有簽到活動天數（台北日期）；全隊出席率 = 全員出席天數總和 ÷（活動天數 × 成員數）。",
    members, trend,
  };
}

// ---- 繪圖（Fusion）/ 加工主線（2026-12-14，TRACKS_SPEC.md；migration 0009）----
// 進度存 track_progress（程式主線仍存 robot_code）；幹部簽核存 signoff_submissions，
// 核准時同步寫 track_progress passed。通知沿用既有管道：Web Push（sendPushToSubs，
// 依 profile_id 篩訂閱）+ Discord 公告頻道（postDiscordAnnouncement）；
// 通知任何失敗只記錄、不擋提交/審核主流程。
const TRACKS = ["fusion", "machining", "electrical", "competition", "outreach"];
const TRACK_LABELS = { fusion: "繪圖（Fusion）", machining: "加工", electrical: "配電與氣動", competition: "比賽實務", outreach: "公關行政" };
const TRACK_LESSON_ID_MAX = 64;
const TRACK_METRICS_MAX_CHARS = 4000;
const SIGNOFF_CONTENT_MAX = 5000;
const SIGNOFF_FILE_URL_MAX = 2048;
const SIGNOFF_FILE_NAME_MAX = 255;
const SIGNOFF_COMMENT_MAX = 2000;

// lessonId 白名單（2026-12-14 bug 修復）：只接受內容檔實際存在的 10+10 課。
// 舊版只驗 "<track>-" 前綴，學員可用 API 灌入任意假課（fusion-xxx）刷
// 排行榜分數/徽章並讓完成數超過總課數。課程增減時須同步此清單與
// src/data/*-course.ts。
const TRACK_LESSON_IDS = {
  fusion: Array.from({ length: 10 }, (_, i) => `fusion-${i + 1}`),
  machining: Array.from({ length: 9 }, (_, i) => `machining-${i + 1}`), // 2026-12-15 依指定順序重構為 9 課
  electrical: Array.from({ length: 8 }, (_, i) => `electrical-${i + 1}`),
  competition: Array.from({ length: 8 }, (_, i) => `competition-${i + 1}`),
  outreach: Array.from({ length: 6 }, (_, i) => `outreach-${i + 1}`),
};
// 簽核課（acceptance="signoff"）：只能由幹部核准寫入 passed，
// 學員不可用 PUT /api/tracks/progress passed=true 自行繞過簽核，
// 也不可對非簽核課提交簽核。與內容檔 acceptance 欄位同步。
const TRACK_SIGNOFF_LESSON_IDS = {
  fusion: ["fusion-8", "fusion-9"],
  machining: [], // 加工主線僅教原理、無操作簽核（2026-12-15）
  electrical: ["electrical-3", "electrical-8"],
  competition: ["competition-4", "competition-8"],
  outreach: ["outreach-2", "outreach-5"],
};
// 可提交簽核的課程 = 簽核課 + geometry 課的幹部簽核備援（fusion-4/5，
// 前端 TrackLessonPage 在幾何判定爭議時提供備援表單）。
const TRACK_SIGNOFF_ALLOWED_IDS = {
  fusion: [...TRACK_SIGNOFF_LESSON_IDS.fusion, "fusion-4", "fusion-5"],
  machining: [...TRACK_SIGNOFF_LESSON_IDS.machining],
  electrical: [...TRACK_SIGNOFF_LESSON_IDS.electrical],
  competition: [...TRACK_SIGNOFF_LESSON_IDS.competition],
  outreach: [...TRACK_SIGNOFF_LESSON_IDS.outreach],
};
function isValidTrackLesson(track, lessonId) {
  return TRACKS.includes(track) &&
    typeof lessonId === "string" && lessonId.length <= TRACK_LESSON_ID_MAX &&
    TRACK_LESSON_IDS[track].includes(lessonId);
}
function isSignoffTrackLesson(track, lessonId) {
  return isValidTrackLesson(track, lessonId) &&
    TRACK_SIGNOFF_LESSON_IDS[track].includes(lessonId);
}
function isSignoffAllowedLesson(track, lessonId) {
  return isValidTrackLesson(track, lessonId) &&
    TRACK_SIGNOFF_ALLOWED_IDS[track].includes(lessonId);
}

// fileUrl 限 https 連結或校內檔案參照 srv:<fileId>，擋 javascript:/data:/http 與帶帳密的 URL。
function isValidSignoffFileUrl(v) {
  if (typeof v !== "string" || v.length === 0 || v.length > SIGNOFF_FILE_URL_MAX) return false;
  if (/^srv:[0-9a-f]{32}$/.test(v)) return true;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}

function trackProgressRecord(row) {
  return {
    track: row.track, lessonId: row.lesson_id, status: row.status,
    passed: row.status === "passed", attempts: row.attempts,
    metrics: row.metrics == null ? null : parseJsonText(row.metrics, null),
    updatedAt: row.updated_at,
  };
}

function signoffRecord(row) {
  return {
    id: row.id, profileId: row.profile_id,
    ...(row.profile_name ? { profileName: row.profile_name } : {}),
    track: row.track, lessonId: row.lesson_id,
    content: row.content, fileUrl: row.file_url, fileName: row.file_name,
    status: row.status, reviewerId: row.reviewer_id, comment: row.comment,
    createdAt: row.created_at, reviewedAt: row.reviewed_at,
  };
}

// 依 profile_id 篩推播訂閱發送（截止提醒同款）；VAPID 未設定或無訂閱回零計數。
// 可能 throw（DB 錯誤），呼叫端一律 try/catch 包住，通知失敗不擋主流程。
async function pushToProfiles(env, profileIds, notification) {
  const zero = { sent: 0, failed: 0, total: 0 };
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || profileIds.length === 0) return zero;
  const placeholders = profileIds.map(() => "?").join(",");
  const subs = await env.DB.prepare(
    `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE profile_id IN (${placeholders})`
  ).bind(...profileIds).all();
  if (subs.results.length === 0) return zero;
  return sendPushToSubs(env, subs.results, notification);
}

// 新簽核提交通知幹部：推播給 admin/officer（不含提交者本人）+ Discord 公告頻道彙總。
// 全程不 throw；回傳各管道結果供 API 回應標示。
async function notifyModeratorsSignoff(env, caller, submission) {
  const label = `${TRACK_LABELS[submission.track]}課程 ${submission.lessonId}`;
  let push = { sent: 0, failed: 0, total: 0 };
  try {
    const mods = await env.DB.prepare(
      `SELECT p.id FROM profiles p
       LEFT JOIN team_members tm ON tm.profile_id = p.id
       LEFT JOIN account_status a ON a.profile_id = p.id
       WHERE p.approval_status = 'approved' AND COALESCE(a.disabled, 0) = 0
         AND (p.role = 'admin' OR tm.team_role = 'officer')`
    ).all();
    const modIds = mods.results.map((r) => r.id).filter((id) => id !== caller.id);
    await notifyProfiles(env, modIds, {
      kind: "signoff_submitted", title: "📝 新的簽核提交",
      body: `${caller.name} 提交了${label}，待幹部簽核。`, url: "/admin/tracks",
    });
    push = await pushToProfiles(env, modIds,
      { title: "📝 新的簽核提交", body: `${caller.name} 提交了${label}，待幹部簽核。`, url: "/admin" });
  } catch (err) {
    console.error(`簽核幹部推播失敗：${err && err.message ? err.message : err}`);
  }
  let discord = false;
  try {
    discord = await postDiscordAnnouncement(env, {
      title: "新的簽核提交",
      body: `${caller.name} 提交了${label}，待幹部簽核。`,
      url: "/admin",
    });
  } catch (err) {
    console.error(`簽核 Discord 通知失敗：${err && err.message ? err.message : err}`);
  }
  return { push, discord };
}

// 審核結果通知學員（推播）；不 throw，失敗回零計數。
async function notifyStudentReview(env, submissionRow, decision, comment) {
  const label = `${TRACK_LABELS[submissionRow.track]}課程 ${submissionRow.lesson_id}`;
  await notifyProfiles(env, [submissionRow.profile_id], {
    kind: "signoff_review",
    title: decision === "approved" ? "✅ 簽核通過" : "↩️ 簽核退回",
    body: decision === "approved"
      ? `${label}已核准通過。${comment ? `幹部評語：${comment}` : ""}`
      : `${label}被退回。幹部評語：${comment}`,
    url: `/learn/${submissionRow.track}/${submissionRow.lesson_id}`,
  });
  try {
    return await pushToProfiles(env, [submissionRow.profile_id], {
      title: decision === "approved" ? "✅ 簽核通過" : "↩️ 簽核退回",
      body: decision === "approved"
        ? `${label}已核准通過。${comment ? `幹部評語：${comment}` : ""}`
        : `${label}被退回。幹部評語：${comment}`,
      url: `/learn/${submissionRow.track}/${submissionRow.lesson_id}`,
    });
  } catch (err) {
    console.error(`簽核結果推播失敗：${err && err.message ? err.message : err}`);
    return { sent: 0, failed: 0, total: 0 };
  }
}

export default {
  async fetch(request, env) {
    try {
      return await handleFetch(request, env);
    } catch (err) {
      console.log("unhandled error", request.method, new URL(request.url).pathname, err && err.stack || err);
      // 未預期的錯誤一律回通用訊息，不把資料庫錯誤細節或堆疊洩漏給呼叫端。
      const msg = err && err.message ? String(err.message) : "";
      if (msg.includes("UNIQUE constraint failed")) {
        return errorResponse("資料已存在，請勿重複建立。", 409, request);
      }
      if (msg.includes("NOT NULL constraint failed") || msg.includes("CHECK constraint failed")) {
        return errorResponse("資料不符合格式，請檢查後再試。", 400, request);
      }
      return errorResponse("伺服器發生錯誤，請稍後再試。", 500, request);
    }
  },

  // Cron Trigger（每分鐘）：Discord 公告頻道新訊息 → Web Push，
  // 並順手清理過期 sessions／email_codes／auth_rate（見 cleanupExpiredAuthData）。
  async scheduled(event, env) {
    await handleDiscordAnnouncementPush(env);
    await handleAssignmentReminders(env,
      event && event.scheduledTime ? new Date(event.scheduledTime) : new Date());
    await cleanupExpiredAuthData(env);
    // 會議 AI 保存期限：到期清除逐字稿與校內錄音檔（見 meeting-ai.js）。
    await cleanupExpiredMeetingAi(env, meetingAiDeps());
  }
};

// 會議 AI 模組相依注入（函式宣告 hoist，scheduled 與路由分派共用）。
function meetingAiDeps() {
  return {
    jsonResponse, errorResponse, readJson, requireCaller, requireModerator,
    isOfficer, isBot, auditLog, newId, parseJsonText,
    aiGenerate, getOfficerAiSettings, decryptCode,
    aiDailyLimit: AI_DAILY_LIMIT,
    taipeiDayRangeUtc: (ms) => taipeiDayRangeUtc(ms),
    postDiscordMessage, formatTaipeiDateTime,
    readServerState, enqueueServerJob, deleteServerFile, signedServerFileUrl,
    verifyServerSignature,
  };
}


// ---- 官網內容管理 + AI 介面助理（2026-12-15）----
// 權限鎖死：此模組只能讀寫 site_content_versions（內容/造型/動畫）。
// AI 路徑只接受白名單 path 的 patch、schema 驗證後產生草稿，永遠不發布；
// 碰不到帳號/權限/加入金鑰/個資/成績/部署/任何金鑰（金鑰僅管理員設定、永不回傳）。
const SITE_CONTENT_KEYS = ["version","countdown","theme","style","animation","sections","hero","stats","texts","nav","lists",
  "history","groups","seasons","outreach","sponsors","faqs","news","photos","mediaLinks",
  "contact","seo","logoData","customSections","blocks","resourceBin"];
const SITE_SECTION_IDS = ["hero","visitor","about","culture","teams","seasons","outreach",
  "season-calendar","sponsors","members","join","faq","media","platform","news","photos"];
const SITE_ACCENTS = ["blue-violet","deep-blue","sky","emerald","rose","amber","violet-esports","orange-campus","mono","red-black","ocean","sakura"];
const AI_DAILY_LIMIT = 30;

function isPlainObject(v){return v&&typeof v==="object"&&!Array.isArray(v);}
function siteUrlOk(v){
  if(typeof v!=="string"||v.length>600) return false;
  if(/^#[a-zA-Z0-9_-]+$/.test(v)) return true;
  if(/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return true;
  return isHttpsUrl(v,600);
}
// 遞迴驗證：擋 HTML/JS 注入字串、javascript:/data: 連結、超長字串、危險 key。
function validateSiteValue(v, depth){
  if(depth>8) return false;
  if(v===null||typeof v==="boolean") return true;
  if(typeof v==="number") return Number.isFinite(v)&&Math.abs(v)<1e7;
  if(typeof v==="string"){
    if(v.length>700000) return false;
    if(v.startsWith("data:image/")) return validatePhotoData(v).ok;
    if(v.length>4000) return false;
    if(/<\s*\/?\s*(script|iframe|img|a|div|span|style|link|object|embed|form|input|button|svg|math)\b/i.test(v)) return false;
    if(/^\s*(javascript|data|vbscript):/i.test(v)) return false;
    if(/\bon\w+\s*=/i.test(v)) return false;
    return true;
  }
  if(Array.isArray(v)) return v.length<=200 && v.every(x=>validateSiteValue(x,depth+1));
  if(isPlainObject(v)){
    const ks=Object.keys(v);
    if(ks.length>200) return false;
    return ks.every(k=>!/^(__proto__|constructor|prototype)$/.test(k)&&validateSiteValue(v[k],depth+1));
  }
  return false;
}
function validateSiteContent(c){
  if(!isPlainObject(c)) return "內容格式不正確";
  delete c.activeMemberCount; // 自動計算值不存入內容（公開 API 即時帶入）
  for(const k of Object.keys(c)) if(!SITE_CONTENT_KEYS.includes(k)) return `不允許的欄位：${k}`;
  if(JSON.stringify(c).length>4_000_000) return "內容太大";
  if(!validateSiteValue(c,0)) return "內容含不允許的字串、連結或圖片格式";
  // 造型/動畫數值上下限
  const st=c.style||{}, an=c.animation||{};
  if(st.accent&&!SITE_ACCENTS.includes(st.accent)) return "主題色不在預設色票內";
  const range=(v,lo,hi)=>v===undefined||(typeof v==="number"&&v>=lo&&v<=hi);
  if(!range(st.titleScale,0.8,1.4)||!range(st.fontScale,0.9,1.15)||!range(st.radius,0,32)||
     !range(st.spacing,0.8,1.3)||!range(st.bgIntensity,0,1)) return "造型數值超出允許範圍";
  if(st.cardStyle&&!["plain","border","glow","glass"].includes(st.cardStyle)) return "卡片樣式不正確";
  if(an.effect&&!["fade","slide","glow","float","none"].includes(an.effect)) return "動畫效果不正確";
  if(an.trigger&&!["scroll","load"].includes(an.trigger)) return "動畫觸發方式不正確";
  if(!range(an.speed,0.5,2)||!range(an.intensity,0,1)) return "動畫數值超出允許範圍";
  if(c.stats!==undefined){
    if(!Array.isArray(c.stats)||c.stats.length>12) return "統計設定不正確";
    let autoCount=0;
    for(const x of c.stats){
      if(!isPlainObject(x)) return "統計設定不正確";
      if(x.auto!==undefined&&x.auto!=="activeMembers") return "統計自動項目不正確";
      if(x.auto==="activeMembers") autoCount++;
    }
    if(autoCount>1) return "目前在隊成員統計只能有一項";
  }
  if(c.countdown!==undefined){
    const cd=c.countdown;
    if(!isPlainObject(cd)) return "倒數設定不正確";
    for(const k of Object.keys(cd)) if(!["enabled","targetAt","title","desc","expiredTitle","expiredDesc"].includes(k)) return "倒數設定不正確";
    if(cd.enabled!==undefined&&typeof cd.enabled!=="boolean") return "倒數顯示開關不正確";
    if(cd.targetAt!==undefined&&cd.targetAt!==null){
      if(typeof cd.targetAt!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(cd.targetAt))
        return "倒數目標時間格式不正確（需含時區，如 2027-01-09T09:00:00+08:00）";
      const ms=Date.parse(cd.targetAt);
      if(!Number.isFinite(ms)||ms<Date.parse("2020-01-01T00:00:00+08:00")||ms>Date.parse("2100-12-31T23:59:59+08:00"))
        return "倒數目標時間超出允許範圍";
    }
    for(const k of ["title","desc","expiredTitle","expiredDesc"])
      if(cd[k]!==undefined&&(!isPlainObject(cd[k])||typeof cd[k].zh!=="string"||typeof (cd[k].en??"")!=="string"))
        return "倒數文字格式不正確";
  }
  if(c.sections!==undefined){
    if(!Array.isArray(c.sections)||c.sections.length>SITE_SECTION_IDS.length) return "區塊設定不正確";
    for(const s of c.sections) if(!isPlainObject(s)||!SITE_SECTION_IDS.includes(s.id)||typeof s.visible!=="boolean") return "區塊設定不正確";
  }
  if(c.blocks!==undefined){
    if(!Array.isArray(c.blocks)||c.blocks.length>80) return "細區塊設定不正確";
    for(const b of c.blocks) if(!isPlainObject(b)||typeof b.id!=="string"||!/^[a-z-]+\.[a-z-]+$/.test(b.id)||typeof b.visible!=="boolean") return "細區塊設定不正確";
  }
  if(c.resourceBin!==undefined){
    if(!Array.isArray(c.resourceBin)||c.resourceBin.length>80) return "可用資源區設定不正確";
    for(const r of c.resourceBin) if(!isPlainObject(r)||typeof r.id!=="string"||!["block","section","custom"].includes(r.kind)||typeof r.refId!=="string") return "可用資源區設定不正確";
  }
  // 連結白名單（https / #錨點 / mailto）
  const urls=[];
  const collect=(v)=>{ if(Array.isArray(v))v.forEach(collect);
    else if(isPlainObject(v)) for(const [k,val] of Object.entries(v)){
      if((k==="url"||k==="href"||k==="instagram"||k==="facebook")&&typeof val==="string"&&val) urls.push(val);
      else collect(val); } };
  collect(c);
  if(urls.some(u=>!siteUrlOk(u))) return "連結必須是 https、#錨點或 mailto";
  if(c.contact&&c.contact.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.contact.email)) return "聯絡信箱格式不正確";
  return null;
}

// 版本列摘要：與前一版比對頂層區塊，幹部看得出哪版改了什麼；不回傳 content_json。
const SITE_TOP_LABELS={hero:"主視覺",stats:"統計",countdown:"倒數",texts:"區塊文字",nav:"導覽",lists:"卡片清單",news:"最新消息",photos:"照片牆",sponsors:"贊助牆",seasons:"賽季歷程",history:"歷史沿革",groups:"組別介紹",outreach:"推廣活動",faqs:"常見問題",mediaLinks:"媒體連結",contact:"聯絡方式",seo:"分享設定",logoData:"Logo",style:"造型",animation:"動畫",theme:"主題色",sections:"區塊開關排序",customSections:"自訂區塊",blocks:"細區塊",resourceBin:"可用資源區"};
function summarizeSiteVersions(rows){
  return (rows||[]).map((r,i)=>{
    const cur=parseJsonText(r.content_json,null);
    const prev=rows[i+1]?parseJsonText(rows[i+1].content_json,null):null;
    let summary="";
    if(cur&&prev){
      const keys=new Set([...Object.keys(cur),...Object.keys(prev)]);
      const changed=[...keys].filter(k=>JSON.stringify(cur[k])!==JSON.stringify(prev[k]))
        .map(k=>SITE_TOP_LABELS[k]||k);
      summary=changed.length?`修改：${changed.join("、")}`:"與前一版相同";
    } else if(cur) summary="最早版本";
    const {content_json,...rest}=r;
    return {...rest,summary};
  });
}
async function siteContentRow(env,status){
  return env.DB.prepare("SELECT * FROM site_content_versions WHERE status=? ORDER BY created_at DESC LIMIT 1").bind(status).first();
}
async function saveSiteVersion(env,caller,content,status,note){
  const id=newId(), now=new Date().toISOString();
  if(status==="published") await env.DB.prepare("UPDATE site_content_versions SET status='archived' WHERE status='published'").run();
  if(status==="draft") await env.DB.prepare("UPDATE site_content_versions SET status='archived' WHERE status='draft'").run();
  await env.DB.prepare("INSERT INTO site_content_versions (id,content_json,status,note,created_by,created_at,published_at) VALUES (?,?,?,?,?,?,?)")
    .bind(id,JSON.stringify(content),status,note||"",caller?caller.id:null,now,status==="published"?now:null).run();
  return id;
}
// AI patch 白名單 path：只允許內容/造型/動畫欄位。
const AI_PATH_RE=/^(countdown|style|animation|theme|hero|texts|nav|lists|stats|sections|history|groups|seasons|outreach|sponsors|faqs|news|mediaLinks|contact|seo|customSections)(\.[a-zA-Z0-9_-]+|\[\d+\])*$/;
function applyAiPatch(content,patch){
  if(!Array.isArray(patch)||patch.length===0||patch.length>60) return {error:"AI 變更格式不正確"};
  const next=JSON.parse(JSON.stringify(content));
  const summary=[];
  for(const op of patch){
    if(!isPlainObject(op)||typeof op.path!=="string"||!("value" in op)) return {error:"AI 變更格式不正確"};
    if(!AI_PATH_RE.test(op.path)) return {error:`AI 不允許修改此欄位：${op.path}`};
    if(/(__proto__|constructor|prototype|password|token|secret|key|role|permission|account|profile|join|\.auto$|activeMembers)/i.test(op.path))
      return {error:`AI 不允許修改此欄位：${op.path}`};
    const parts=op.path.replace(/\[(\d+)\]/g,".$1").split(".");
    let cur=next;
    for(let i=0;i<parts.length-1;i++){
      const k=/^\d+$/.test(parts[i])?Number(parts[i]):parts[i];
      if(cur[k]===undefined) cur[k]=/^\d+$/.test(parts[i+1])?[]:{};
      cur=cur[k];
      if(typeof cur!=="object"||cur===null) return {error:`AI 路徑不正確：${op.path}`};
    }
    const last=/^\d+$/.test(parts[parts.length-1])?Number(parts[parts.length-1]):parts[parts.length-1];
    cur[last]=op.value;
    summary.push(typeof op.summary==="string"&&op.summary?op.summary.slice(0,120):op.path);
  }
  const err=validateSiteContent(next);
  if(err) return {error:err};
  return {content:next,summary};
}
// ---- 幹部個人 AI 設定（2026-12-15 使用者定案）----
// 各幹部自備金鑰（Gemini/OpenAI/Claude/DeepSeek/OpenRouter/OpenAI 相容自訂），
// 加密保存、永不回傳、只能本人使用；管理員看不到也用不了別人的金鑰。
// 全站共用永久金鑰已移除（migration 0018 刪除 ai_gemini_key）。
const AI_PROVIDERS = {
  gemini: { label: "Gemini", defaultModel: "gemini-2.5-flash", image: true, pdf: true },
  openai: { label: "OpenAI", defaultModel: "gpt-4o-mini", image: true, pdf: false },
  claude: { label: "Claude", defaultModel: "claude-sonnet-4-5", image: true, pdf: true },
  deepseek: { label: "DeepSeek", defaultModel: "deepseek-chat", image: false, pdf: false },
  openrouter: { label: "OpenRouter", defaultModel: "openai/gpt-4o-mini", image: true, pdf: false },
  groq: { label: "Groq（gsk_）", defaultModel: "openai/gpt-oss-120b", image: false, pdf: false },
  xai: { label: "Grok（xAI，xai-）", defaultModel: "grok-4", image: false, pdf: false },
  custom: { label: "OpenAI 相容自訂端點", defaultModel: "", image: true, pdf: false },
};
const AI_NO_KEY_MSG = "你尚未設定自己的 AI 金鑰，AI 功能停用中。請到「AI 助理」分頁的「我的 AI 設定」選擇供應商並填入你自己的金鑰（Gemini 可在 Google AI Studio 免費申請；OpenAI/Claude/DeepSeek/OpenRouter 到各供應商官網申請）。人工內容管理不受影響。";

/** 自訂端點防 SSRF：只允許 https 公開主機，擋內網/本機/保留位址與 URL 內嵌帳密。 */
function validateAiBaseUrl(raw) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 300) return null;
  let u;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") ||
      host.endsWith(".lan") || host.endsWith(".home")) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224) return null;
  }
  if (host.includes(":") || host.startsWith("[")) return null; // IPv6 字面位址一律擋
  return u.toString().replace(/\/+$/, "");
}

async function getOfficerAiSettings(env, profileId) {
  try {
    return await env.DB.prepare(
      "SELECT provider, model, base_url, api_key_enc FROM officer_ai_settings WHERE profile_id = ?")
      .bind(profileId).first();
  } catch { return null; }
}

function aiHttpError(providerLabel, status, bodyText) {
  const t = String(bodyText || "").slice(0, 500);
  if (status === 401 || status === 403) {
    return `${providerLabel} 金鑰錯誤或無權限（HTTP ${status}），請檢查你自己的金鑰是否正確、是否已啟用。未套用任何 AI 結果。`;
  }
  if (status === 402 || status === 429 || /quota|insufficient|balance|rate.?limit/i.test(t)) {
    return `${providerLabel} 額度不足或請求太頻繁（HTTP ${status}），請檢查你的帳號額度或稍後再試。未套用任何 AI 結果。`;
  }
  if (status === 404 || /model.*(not found|does not exist|invalid)/i.test(t)) {
    return `${providerLabel} 模型不存在或你的帳號無權使用此模型（HTTP ${status}），請在「我的 AI 設定」換一個模型。未套用任何 AI 結果。`;
  }
  if (status === 400) {
    return `${providerLabel} 拒絕這次請求（HTTP 400），可能是模型不支援此內容（例如文件/圖片）或參數不符，請換模型再試。未套用任何 AI 結果。`;
  }
  return `${providerLabel} 服務回應異常（HTTP ${status}），未套用任何 AI 結果。請稍後再試。`;
}

/**
 * 用操作者本人的 AI 設定產生文字。
 * opts: { prompt, filePart?: {mime,data}, temperature?, timeoutMs?, json?: boolean, settingsOverride? }
 * 回 { text } 或 { error, code }。檔案能力依供應商檢查，不支援明確提示不假裝。
 */
async function aiGenerate(env, caller, opts) {
  const row = opts.settingsOverride || await getOfficerAiSettings(env, caller.id);
  if (!row) return { error: AI_NO_KEY_MSG, code: "no_key" };
  const provider = row.provider;
  const meta = AI_PROVIDERS[provider];
  if (!meta) return { error: "你的 AI 供應商設定不正確，請重新設定。", code: "bad_settings" };
  const apiKey = row.apiKeyPlain || await decryptCode(env, row.api_key_enc);
  if (!apiKey) return { error: "你的 AI 金鑰無法讀取，請在「我的 AI 設定」重新填入金鑰。", code: "no_key" };
  const model = (row.model || meta.defaultModel || "").trim();
  if (!model) return { error: "你尚未設定 AI 模型，請在「我的 AI 設定」填寫模型名稱。", code: "bad_settings" };
  const filePart = opts.filePart || null;
  if (filePart) {
    const isPdf = filePart.mime === "application/pdf";
    if (isPdf && !meta.pdf) {
      return { error: `你目前的供應商 ${meta.label}（模型 ${model}）不支援 PDF 文件辨識。請改用 Gemini 或 Claude，或先把 PDF 轉成圖片/Word 再上傳。未產生草稿。`, code: "unsupported_file" };
    }
    if (!isPdf && !meta.image) {
      return { error: `你目前的供應商 ${meta.label}（模型 ${model}）不支援圖片辨識。請改用 Gemini、OpenAI 或 Claude 等支援圖片的模型；Word/Excel 等可擷取文字的文件仍可辨識。未產生草稿。`, code: "unsupported_file" };
    }
  }
  const temperature = opts.temperature ?? 0.2;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 45000);
  try {
    let res, text = null;
    if (provider === "gemini") {
      const parts = [{ text: opts.prompt }];
      if (filePart) parts.push({ inline_data: { mime_type: filePart.mime, data: filePart.data } });
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        { method: "POST", signal: ctrl.signal,
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({ contents: [{ parts }],
            generationConfig: { temperature, ...(opts.json ? { responseMimeType: "application/json" } : {}) } }) });
      if (!res.ok) return { error: aiHttpError(meta.label, res.status, await res.text().catch(() => "")) };
      const data = await res.json().catch(() => null);
      text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || null;
    } else if (provider === "claude") {
      const content = [];
      if (filePart) {
        content.push(filePart.mime === "application/pdf"
          ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: filePart.data } }
          : { type: "image", source: { type: "base64", media_type: filePart.mime, data: filePart.data } });
      }
      content.push({ type: "text", text: opts.prompt });
      res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "x-api-key": apiKey,
          "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model, max_tokens: 8192, temperature,
          messages: [{ role: "user", content }] }) });
      if (!res.ok) return { error: aiHttpError(meta.label, res.status, await res.text().catch(() => "")) };
      const data = await res.json().catch(() => null);
      text = Array.isArray(data?.content)
        ? data.content.filter((b) => b.type === "text").map((b) => b.text).join("") : null;
    } else {
      // OpenAI 相容：openai / deepseek / openrouter / custom
      const bases = {
        openai: "https://api.openai.com/v1",
        deepseek: "https://api.deepseek.com",
        openrouter: "https://openrouter.ai/api/v1",
        groq: "https://api.groq.com/openai/v1",
        xai: "https://api.x.ai/v1",
      };
      let base = bases[provider];
      if (provider === "custom") {
        base = validateAiBaseUrl(row.base_url || "");
        if (!base) return { error: "你的自訂端點網址不正確（限 https 公開網址，不可為內網/本機位址），請重新設定。", code: "bad_settings" };
      }
      const url = base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
      const content = [{ type: "text", text: opts.prompt }];
      if (filePart) {
        content.push({ type: "image_url",
          image_url: { url: `data:${filePart.mime};base64,${filePart.data}` } });
      }
      res = await fetch(url, {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, temperature,
          ...(opts.json && provider !== "deepseek" ? { response_format: { type: "json_object" } } : {}),
          messages: [{ role: "user", content: filePart ? content : opts.prompt }] }) });
      if (!res.ok) return { error: aiHttpError(meta.label, res.status, await res.text().catch(() => "")) };
      const data = await res.json().catch(() => null);
      text = data?.choices?.[0]?.message?.content || null;
    }
    if (!text || !String(text).trim()) return { error: `${meta.label} 未回傳可用內容，未套用任何 AI 結果。` };
    // 部分模型會包 ```json 圍欄，剝掉再交給呼叫端解析
    text = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    return { text, provider, model };
  } catch (e) {
    return { error: e && e.name === "AbortError"
      ? `${meta.label} 回應逾時，未套用任何 AI 結果。請稍後再試或換模型。`
      : `${meta.label} 連線失敗，未套用任何 AI 結果。請檢查網路與端點設定。` };
  } finally { clearTimeout(timer); }
}

async function geminiSitePatch(env,caller,instruction,current){
  const prompt=[
    "你是 FRC 7526 官網的介面助理。幹部指令如下，請只輸出 JSON：{\"patch\":[{\"path\":\"...\",\"value\":...,\"summary\":\"中文變更摘要\"}]}。",
    "path 白名單根欄位：countdown,style,animation,theme,hero,texts,nav,lists,stats,sections,history,groups,seasons,outreach,sponsors,faqs,news,mediaLinks,contact,seo,customSections。",
    "style: accent(blue-violet|deep-blue|sky|emerald|rose|amber|violet-esports|orange-campus|mono|red-black|ocean|sakura),heroDark(bool),titleScale(0.8-1.4),fontScale(0.9-1.15),radius(0-32),spacing(0.8-1.3),cardStyle(plain|border|glow|glass),bgIntensity(0-1)。",
    "造型模板（幹部說換成某風格時整套套用 style+animation）：深藍科技 accent=deep-blue,heroDark=true,cardStyle=glow,radius=16,bgIntensity=0.8,animation glow；翠綠活力 emerald,glass,24,0.6,float；紫色電競 violet-esports,heroDark=true,glow,12,0.9,glow speed1.3；暖橙校園 orange-campus,border,28,0.5,fade；黑白極簡 mono,heroDark=true,plain,8,0.15,fade speed0.7；紅黑競賽 red-black,heroDark=true,glow,10,0.85,slide speed1.4；海洋藍 ocean,heroDark=true,glass,24,0.7,float；櫻花粉 sakura,glass,32,0.55,float speed0.7；藍紫經典 blue-violet,border,24,0.6,fade；天空晴朗 sky,border,20,0.65,slide；玫瑰舞台 rose,heroDark=true,glow,18,0.75,glow；琥珀夕陽 amber,glass,22,0.6,fade。",
    "animation: effect(fade|slide|glow|float|none),speed(0.5-2),intensity(0-1),trigger(scroll|load)。",
    "countdown 倒數設定：enabled(bool 顯示開關)、targetAt(目標時刻 ISO 含 +08:00 如 2027-01-09T09:00:00+08:00，未定用 null 不要編造日期)、title/desc/expiredTitle/expiredDesc(雙語)。",
    "雙語文字格式 {\"zh\":\"...\",\"en\":\"...\"}；新增消息加到 news 陣列尾端（path 用 news[索引]，項目 {id,title:{zh,en},body:{zh,en},photoData:null,pinned:false,date:\"YYYY-MM-DD\"}）。",
    "禁止 HTML/CSS/JS、禁止改帳號/權限/金鑰/個資。不要編造未提供的事實；日期未知就用今天日期字串由幹部再改。",
    "目前內容（節錄）："+JSON.stringify({countdown:current.countdown,style:current.style,animation:current.animation,hero:current.hero,texts:current.texts,news:(current.news||[]).slice(-3),sections:current.sections}).slice(0,6000),
    "幹部指令："+instruction,
  ].join("\n");
  const ai = await aiGenerate(env, caller, { prompt, temperature: 0.2, timeoutMs: 45000, json: true });
  if (ai.error) return ai;
  let parsed; try{parsed=JSON.parse(ai.text);}catch{return {error:"AI 回傳格式錯誤，未產生草稿。"};}
  return {patch:parsed.patch};
}


// ---- 英文自動翻譯（2026-12-15）：只回譯文，幹部確認後才套用到草稿 ----
// 專有名詞固定譯法；數字/日期/連結/信箱不變形。沒金鑰回 no_key，人工編輯不受影響。
async function geminiTranslate(env, caller, items) {
  const prompt = [
    "你是 FRC 7526 官網的中英翻譯。把下列中文逐項翻成自然英文，只輸出 JSON：{\"translations\":[{\"id\":\"...\",\"en\":\"...\"}]}，id 必須與輸入相同、不可增減。",
    "專有名詞固定譯法：FRC 7526 / FRC Team 7526 不變；Welcome to Team 不變；高雄中學=Kaohsiung Senior High School；高雄女中=Kaohsiung Girls' Senior High School；雄中/雄女依上下文用校名或 our schools；程式配電=Programming & Electrical；加工繪圖=Fabrication & Design；公關行政=PR & Administration；南科模擬賽=STSP simulation event；FIRST Robotics Competition 不變；賽事名稱（Regional 等）保留英文原名。",
    "數字、年份、日期、金額、連結、email、IG 帳號（@kskgfrc_7526）、{year} 等佔位符原樣保留，不可增減或改寫。不要加解釋、不要 HTML。",
    "待翻譯項目：" + JSON.stringify(items),
  ].join("\n");
  const ai = await aiGenerate(env, caller, { prompt, temperature: 0.1, timeoutMs: 60000, json: true });
  if (ai.error) return ai;
  let parsed; try { parsed = JSON.parse(ai.text); } catch { return { error: "AI 譯文格式錯誤，未套用任何翻譯。" }; }
  if (!Array.isArray(parsed.translations)) return { error: "AI 譯文格式錯誤，未套用任何翻譯。" };
  const wanted = new Set(items.map((x) => x.id));
  const out = [];
  for (const t of parsed.translations) {
    if (!isPlainObject(t) || !wanted.has(t.id) || typeof t.en !== "string") continue;
    const en = t.en.trim().slice(0, 4000);
    if (!en || /<\s*\/?\s*(script|iframe|img|a|div|span|style|link|object|embed|form|input|button|svg|math)\b/i.test(en)) continue;
    if (/^\s*(javascript|data|vbscript):/i.test(en)) continue;
    out.push({ id: t.id, en });
  }
  if (!out.length) return { error: "AI 未回傳可用譯文，未套用任何翻譯。" };
  return { translations: out };
}

// ---- 文件辨識（2026-12-15）：僅幹部；AI 只產 patch 建議，幹部勾選後才成草稿 ----
// 檔案預設不保存（keepFile=true 才存 doc_uploads，僅幹部可刪、永不公開）。
// 疑似個資（電話/email/身分證格式）的變更預設排除並警示。
const DOC_MIMES = {
  "application/pdf": "pdf", "image/jpeg": "image", "image/png": "image", "image/webp": "image",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "office",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "office",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "office",
};
const PII_RE = /([A-Z][12]\d{8})|(09\d{2}[- ]?\d{3}[- ]?\d{3})|([\w.+-]+@[\w-]+\.[\w.]+)/;
function patchHasPii(op) {
  const s = JSON.stringify(op.value || "");
  // 隊伍公開信箱不算個資
  return PII_RE.test(s.replace(/frc7526@gmail\.com/g, ""));
}
async function geminiDocPatch(env, caller, instruction, filePart, textPart) {
  const prompt = [
    "你是 FRC 7526 官網文件辨識助理。從文件擷取可公開的官網內容更新，只輸出 JSON：",
    "{\"patch\":[{\"path\":\"...\",\"value\":...,\"summary\":\"中文摘要\",\"source\":\"第X頁/段落\",\"confidence\":\"high|low\"}],\"notes\":[\"待確認事項\"]}",
    "path 白名單根欄位：hero,texts,nav,lists,stats,history,groups,seasons,outreach,sponsors,faqs,news,mediaLinks,contact,seo,customSections。",
    "雙語 {\"zh\":\"...\",\"en\":\"...\"}；贊助廠商加 sponsors[索引] {name,logoData:null}；賽季 seasons[索引]；消息 news[索引]。",
    "數字/日期/金額必須在 source 標明出處頁碼或段落；不確定標 confidence=low 並寫入 notes，不要編造。",
    "不要擷取個人電話/email/身分證/內部機密；禁止 HTML/JS；禁止改帳號/權限/金鑰。",
    instruction ? "幹部補充說明：" + instruction : "",
    textPart ? "文件文字內容：\n" + textPart.slice(0, 30000) : "",
  ].join("\n");
  const ai = await aiGenerate(env, caller, { prompt, filePart, temperature: 0.1, timeoutMs: 90000, json: true });
  if (ai.error) return ai;
  let parsed; try { parsed = JSON.parse(ai.text); } catch { return { error: "AI 回傳格式錯誤，未產生草稿。" }; }
  return { patch: parsed.patch, notes: Array.isArray(parsed.notes) ? parsed.notes.slice(0, 20) : [] };
}

// ---- 賽季工具組（2026-12-17）：偵查／賽程／對手資料庫／檢錄清單 ----
// 權限：全域閘門已擋未登入；本模組再逐端點判定——
// 偵查紀錄成員可新增、只能改/刪自己，幹部/管理員可改/刪全部；
// 賽程與對手資料庫幹部建檔編輯、成員唯讀；檢錄成員可打勾備註，
// 幹部簽核完成/重置新一輪。資料為隊內記錄，不公開、不含個資欄位。
const INSPECTION_DEFAULT_ITEMS = [
  ["size-weight", "尺寸重量", "機器人尺寸符合當季手冊上限（長×寬×高）"],
  ["weight", "尺寸重量", "重量符合當季手冊上限（含電池/bumpers 依手冊定義）"],
  ["bumpers", "Bumpers", "Bumpers 尺寸、高度、覆蓋範圍與固定方式符合手冊"],
  ["bumper-color", "Bumpers", "紅/藍聯盟色 bumpers 備齊且可快速更換、隊號清楚"],
  ["electrical-main", "電氣", "主開關（main breaker）位置可及、標示清楚"],
  ["electrical-wiring", "電氣", "配線固定、無裸露/破損、保險絲與線徑符合手冊"],
  ["battery", "電氣", "電池固定牢靠、端子絕緣、備用電池充電狀態確認"],
  ["radio", "電氣", "Radio/通訊設備固定與供電正常、隊號設定正確"],
  ["pneumatic-pressure", "氣動", "氣壓不超過手冊上限、洩壓閥與壓力錶可讀"],
  ["pneumatic-leak", "氣動", "氣管/接頭無漏氣、固定牢靠"],
  ["safety-edges", "安全", "無尖銳邊角、突出物符合手冊安全規定"],
  ["safety-estop", "安全", "緊急停止/停用方式確認，隊員知道如何停機"],
  ["docs-bom", "文件備品", "BOM（物料清單）/成本文件依手冊備妥"],
  ["spares", "文件備品", "備品清單確認（電池、馬達、控制器、保險絲、工具）"],
];

function seasonNum(v, min, max) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}
function seasonTeam(v) {
  const n = seasonNum(v, 1, 99999);
  return n !== null && Number.isInteger(n) ? n : null;
}
function seasonStr(v, max) {
  return typeof v === "string" && v.length <= max ? v.trim() : null;
}

async function handleSeasonTools(request, env, path, url) {
  if (!path.startsWith("/api/season/")) return null;
  const { caller, error } = await requireCaller(request, env);
  if (error) return error;
  const moderator = caller.role === "admin" || (await isOfficer(env, caller.id));
  const now = () => new Date().toISOString();
  const body = (request.method === "POST" || request.method === "PUT")
    ? await readJson(request) : null;
  if ((request.method === "POST" || request.method === "PUT") && !isJsonObject(body)) {
    return errorResponse("缺少內容，請檢查後再試。", 400, request);
  }

  // ---- 偵查紀錄 ----
  const scoutRow = (r) => ({
    id: r.id, eventName: r.event_name, matchLabel: r.match_label,
    teamNumber: r.team_number, allianceColor: r.alliance_color,
    autoScore: r.auto_score, teleopScore: r.teleop_score,
    endgameScore: r.endgame_score,
    totalScore: r.auto_score + r.teleop_score + r.endgame_score,
    defenseRating: r.defense_rating, breakdown: r.breakdown === 1,
    breakdownNote: r.breakdown_note, notes: r.notes,
    createdBy: r.created_by, createdByName: r.created_by_name,
    createdAt: r.created_at, updatedAt: r.updated_at,
  });
  const parseScout = (b, base) => {
    const eventName = b.eventName !== undefined ? seasonStr(b.eventName, 120) : base?.event_name;
    const matchLabel = b.matchLabel !== undefined ? seasonStr(b.matchLabel, 60) : base?.match_label;
    const teamNumber = b.teamNumber !== undefined ? seasonTeam(b.teamNumber) : base?.team_number;
    const allianceColor = b.allianceColor !== undefined ? b.allianceColor : base?.alliance_color;
    const autoScore = b.autoScore !== undefined ? seasonNum(b.autoScore, 0, 10000) : base?.auto_score;
    const teleopScore = b.teleopScore !== undefined ? seasonNum(b.teleopScore, 0, 10000) : base?.teleop_score;
    const endgameScore = b.endgameScore !== undefined ? seasonNum(b.endgameScore, 0, 10000) : base?.endgame_score;
    const defenseRating = b.defenseRating !== undefined ? seasonNum(b.defenseRating, 0, 5) : base?.defense_rating;
    const breakdownNote = b.breakdownNote !== undefined ? seasonStr(b.breakdownNote, 500) : base?.breakdown_note;
    const notes = b.notes !== undefined ? seasonStr(b.notes, 2000) : base?.notes;
    if (eventName == null || matchLabel == null || teamNumber == null
      || !["red", "blue"].includes(allianceColor)
      || autoScore == null || teleopScore == null || endgameScore == null
      || defenseRating == null || !Number.isInteger(defenseRating)
      || breakdownNote == null || notes == null
      || (b.breakdown !== undefined && typeof b.breakdown !== "boolean")) return null;
    return {
      eventName, matchLabel, teamNumber, allianceColor, autoScore, teleopScore,
      endgameScore, defenseRating, breakdownNote, notes,
      breakdown: b.breakdown !== undefined ? (b.breakdown ? 1 : 0) : (base?.breakdown ?? 0),
    };
  };

  if (request.method === "GET" && path === "/api/season/scout") {
    const event = (url.searchParams.get("event") || "").slice(0, 120);
    const team = seasonTeam(url.searchParams.get("team"));
    let sql = "SELECT * FROM scout_records WHERE 1=1";
    const binds = [];
    if (event) { sql += " AND event_name = ?"; binds.push(event); }
    if (team) { sql += " AND team_number = ?"; binds.push(team); }
    sql += " ORDER BY created_at DESC LIMIT 2000";
    const rows = await env.DB.prepare(sql).bind(...binds).all();
    const events = await env.DB.prepare(
      "SELECT DISTINCT event_name FROM scout_records WHERE event_name != '' ORDER BY event_name").all();
    return jsonResponse({ ok: true, records: rows.results.map(scoutRow),
      events: events.results.map((r) => r.event_name) }, 200, request);
  }
  if (request.method === "GET" && path === "/api/season/scout/stats") {
    const event = (url.searchParams.get("event") || "").slice(0, 120);
    const rows = event
      ? await env.DB.prepare("SELECT * FROM scout_records WHERE event_name = ?").bind(event).all()
      : await env.DB.prepare("SELECT * FROM scout_records").all();
    const byTeam = new Map();
    for (const r of rows.results) {
      const total = r.auto_score + r.teleop_score + r.endgame_score;
      let s = byTeam.get(r.team_number);
      if (!s) {
        s = { teamNumber: r.team_number, matches: 0, auto: 0, teleop: 0,
          endgame: 0, total: 0, maxTotal: 0, breakdowns: 0, defense: 0 };
        byTeam.set(r.team_number, s);
      }
      s.matches += 1; s.auto += r.auto_score; s.teleop += r.teleop_score;
      s.endgame += r.endgame_score; s.total += total;
      s.maxTotal = Math.max(s.maxTotal, total);
      s.breakdowns += r.breakdown; s.defense += r.defense_rating;
    }
    const round1 = (n) => Math.round(n * 10) / 10;
    const stats = [...byTeam.values()].map((s) => ({
      teamNumber: s.teamNumber, matches: s.matches,
      avgAuto: round1(s.auto / s.matches), avgTeleop: round1(s.teleop / s.matches),
      avgEndgame: round1(s.endgame / s.matches), avgTotal: round1(s.total / s.matches),
      maxTotal: s.maxTotal, breakdownRate: round1((s.breakdowns / s.matches) * 100),
      avgDefense: round1(s.defense / s.matches),
    })).sort((a, b) => b.avgTotal - a.avgTotal || b.maxTotal - a.maxTotal);
    return jsonResponse({ ok: true, stats }, 200, request);
  }
  if (request.method === "POST" && path === "/api/season/scout") {
    const v = parseScout(body, null);
    if (!v || !v.eventName || !v.matchLabel) {
      return errorResponse("偵查紀錄格式不正確：賽事、場次、隊號與得分必填。", 400, request);
    }
    const id = newId(); const ts = now();
    await env.DB.prepare(
      `INSERT INTO scout_records (id, event_name, match_label, team_number, alliance_color,
        auto_score, teleop_score, endgame_score, defense_rating, breakdown,
        breakdown_note, notes, created_by, created_by_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, v.eventName, v.matchLabel, v.teamNumber, v.allianceColor, v.autoScore,
      v.teleopScore, v.endgameScore, v.defenseRating, v.breakdown, v.breakdownNote,
      v.notes, caller.id, caller.name || "", ts, ts).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }
  const scoutMatch = path.match(/^\/api\/season\/scout\/([^/]+)$/);
  if (scoutMatch && (request.method === "PUT" || request.method === "DELETE")) {
    const row = await env.DB.prepare("SELECT * FROM scout_records WHERE id = ?")
      .bind(scoutMatch[1]).first();
    if (!row) return errorResponse("找不到這筆偵查紀錄。", 404, request);
    if (!moderator && row.created_by !== caller.id) {
      return errorResponse("只能修改或刪除自己建立的偵查紀錄；幹部可處理全部。", 403, request);
    }
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM scout_records WHERE id = ?").bind(row.id).run();
      if (moderator && row.created_by !== caller.id) {
        await auditLog(env, caller, "season.scout_delete", "scout_record", row.id,
          { teamNumber: row.team_number, eventName: row.event_name });
      }
      return jsonResponse({ ok: true }, 200, request);
    }
    const v = parseScout(body, row);
    if (!v || !v.eventName || !v.matchLabel) {
      return errorResponse("偵查紀錄格式不正確：賽事、場次、隊號與得分必填。", 400, request);
    }
    await env.DB.prepare(
      `UPDATE scout_records SET event_name=?, match_label=?, team_number=?, alliance_color=?,
        auto_score=?, teleop_score=?, endgame_score=?, defense_rating=?, breakdown=?,
        breakdown_note=?, notes=?, updated_at=? WHERE id=?`
    ).bind(v.eventName, v.matchLabel, v.teamNumber, v.allianceColor, v.autoScore,
      v.teleopScore, v.endgameScore, v.defenseRating, v.breakdown, v.breakdownNote,
      v.notes, now(), row.id).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 賽程表（幹部建、成員看）----
  const schedRow = (r) => ({
    id: r.id, eventName: r.event_name, matchLabel: r.match_label,
    scheduledAt: r.scheduled_at,
    red: [r.red1, r.red2, r.red3], blue: [r.blue1, r.blue2, r.blue3],
    notes: r.notes, createdAt: r.created_at, updatedAt: r.updated_at,
  });
  const parseSchedule = (b, base) => {
    const eventName = b.eventName !== undefined ? seasonStr(b.eventName, 120) : base?.event_name;
    const matchLabel = b.matchLabel !== undefined ? seasonStr(b.matchLabel, 60) : base?.match_label;
    const scheduledAt = b.scheduledAt !== undefined ? seasonStr(b.scheduledAt, 64) : base?.scheduled_at;
    const notes = b.notes !== undefined ? seasonStr(b.notes, 1000) : base?.notes;
    const teams = (v, fallback) => {
      if (v === undefined) return fallback;
      if (!Array.isArray(v) || v.length > 3) return null;
      const out = [null, null, null];
      for (let i = 0; i < v.length; i++) {
        if (v[i] === null || v[i] === "") continue;
        const t = seasonTeam(v[i]);
        if (t === null) return null;
        out[i] = t;
      }
      return out;
    };
    const red = teams(b.red, base ? [base.red1, base.red2, base.red3] : [null, null, null]);
    const blue = teams(b.blue, base ? [base.blue1, base.blue2, base.blue3] : [null, null, null]);
    if (eventName == null || matchLabel == null || scheduledAt == null
      || notes == null || !red || !blue) return null;
    return { eventName, matchLabel, scheduledAt, notes, red, blue };
  };
  if (request.method === "GET" && path === "/api/season/schedule") {
    const event = (url.searchParams.get("event") || "").slice(0, 120);
    const rows = event
      ? await env.DB.prepare("SELECT * FROM match_schedule WHERE event_name = ? ORDER BY scheduled_at, match_label LIMIT 1000").bind(event).all()
      : await env.DB.prepare("SELECT * FROM match_schedule ORDER BY scheduled_at, match_label LIMIT 1000").all();
    return jsonResponse({ ok: true, schedule: rows.results.map(schedRow) }, 200, request);
  }
  if (request.method === "POST" && path === "/api/season/schedule") {
    if (!moderator) return errorResponse("只有管理者或幹部可以建立賽程。", 403, request);
    const v = parseSchedule(body, null);
    if (!v || !v.eventName || !v.matchLabel) {
      return errorResponse("賽程格式不正確：賽事與場次必填，隊號需為數字。", 400, request);
    }
    const id = newId(); const ts = now();
    await env.DB.prepare(
      `INSERT INTO match_schedule (id, event_name, match_label, scheduled_at,
        red1, red2, red3, blue1, blue2, blue3, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, v.eventName, v.matchLabel, v.scheduledAt, ...v.red, ...v.blue,
      v.notes, caller.id, ts, ts).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }
  const schedMatch = path.match(/^\/api\/season\/schedule\/([^/]+)$/);
  if (schedMatch && (request.method === "PUT" || request.method === "DELETE")) {
    if (!moderator) return errorResponse("只有管理者或幹部可以修改賽程。", 403, request);
    const row = await env.DB.prepare("SELECT * FROM match_schedule WHERE id = ?")
      .bind(schedMatch[1]).first();
    if (!row) return errorResponse("找不到這筆賽程。", 404, request);
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM match_schedule WHERE id = ?").bind(row.id).run();
      await auditLog(env, caller, "season.schedule_delete", "match_schedule", row.id,
        { eventName: row.event_name, matchLabel: row.match_label });
      return jsonResponse({ ok: true }, 200, request);
    }
    const v = parseSchedule(body, row);
    if (!v || !v.eventName || !v.matchLabel) {
      return errorResponse("賽程格式不正確：賽事與場次必填，隊號需為數字。", 400, request);
    }
    await env.DB.prepare(
      `UPDATE match_schedule SET event_name=?, match_label=?, scheduled_at=?,
        red1=?, red2=?, red3=?, blue1=?, blue2=?, blue3=?, notes=?, updated_at=? WHERE id=?`
    ).bind(v.eventName, v.matchLabel, v.scheduledAt, ...v.red, ...v.blue,
      v.notes, now(), row.id).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 對手資料庫（幹部建檔、學員可查；手動建檔＋來源標示，不爬取）----
  const oppRow = (r) => ({
    id: r.id, teamNumber: r.team_number, year: r.year, teamName: r.team_name,
    robotName: r.robot_name, specs: r.specs, abilities: r.abilities,
    eventResults: r.event_results, resultType: r.result_type,
    sourceLabel: r.source_label, sourceUrl: r.source_url, notes: r.notes,
    createdByName: r.created_by_name, createdAt: r.created_at, updatedAt: r.updated_at,
  });
  const parseOpponent = (b, base) => {
    const teamNumber = b.teamNumber !== undefined ? seasonTeam(b.teamNumber) : base?.team_number;
    const year = b.year !== undefined ? seasonNum(b.year, 1992, 2100) : base?.year;
    const resultType = b.resultType !== undefined ? b.resultType : base?.result_type;
    const fields = {};
    for (const [key, col, max] of [["teamName", "team_name", 200], ["robotName", "robot_name", 200],
      ["specs", "specs", 4000], ["abilities", "abilities", 4000],
      ["eventResults", "event_results", 4000], ["sourceLabel", "source_label", 200],
      ["sourceUrl", "source_url", 600], ["notes", "notes", 4000]]) {
      fields[key] = b[key] !== undefined ? seasonStr(b[key], max) : base?.[col];
      if (fields[key] == null) return null;
    }
    if (teamNumber == null || year == null || !Number.isInteger(year)
      || !["official", "simulated"].includes(resultType)) return null;
    if (fields.sourceUrl && !/^https:\/\//.test(fields.sourceUrl)) return null;
    return { teamNumber, year, resultType, ...fields };
  };
  if (request.method === "GET" && path === "/api/season/opponents") {
    const team = seasonTeam(url.searchParams.get("team"));
    const year = seasonNum(url.searchParams.get("year"), 1992, 2100);
    let sql = "SELECT * FROM opponent_teams WHERE 1=1";
    const binds = [];
    if (team) { sql += " AND team_number = ?"; binds.push(team); }
    if (year) { sql += " AND year = ?"; binds.push(year); }
    sql += " ORDER BY team_number ASC, year DESC, updated_at DESC LIMIT 2000";
    const rows = await env.DB.prepare(sql).bind(...binds).all();
    return jsonResponse({ ok: true, opponents: rows.results.map(oppRow) }, 200, request);
  }
  if (request.method === "POST" && path === "/api/season/opponents") {
    if (!moderator) return errorResponse("只有管理者或幹部可以新增對手資料。", 403, request);
    const v = parseOpponent(body, null);
    if (!v) return errorResponse("對手資料格式不正確：隊號、年份必填，來源連結需為 https。", 400, request);
    const id = newId(); const ts = now();
    await env.DB.prepare(
      `INSERT INTO opponent_teams (id, team_number, year, team_name, robot_name, specs,
        abilities, event_results, result_type, source_label, source_url, notes,
        created_by, created_by_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, v.teamNumber, v.year, v.teamName, v.robotName, v.specs, v.abilities,
      v.eventResults, v.resultType, v.sourceLabel, v.sourceUrl, v.notes,
      caller.id, caller.name || "", ts, ts).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }
  const oppMatch = path.match(/^\/api\/season\/opponents\/([^/]+)$/);
  if (oppMatch && (request.method === "PUT" || request.method === "DELETE")) {
    if (!moderator) return errorResponse("只有管理者或幹部可以修改對手資料。", 403, request);
    const row = await env.DB.prepare("SELECT * FROM opponent_teams WHERE id = ?")
      .bind(oppMatch[1]).first();
    if (!row) return errorResponse("找不到這筆對手資料。", 404, request);
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM opponent_teams WHERE id = ?").bind(row.id).run();
      await auditLog(env, caller, "season.opponent_delete", "opponent_team", row.id,
        { teamNumber: row.team_number, year: row.year });
      return jsonResponse({ ok: true }, 200, request);
    }
    const v = parseOpponent(body, row);
    if (!v) return errorResponse("對手資料格式不正確：隊號、年份必填，來源連結需為 https。", 400, request);
    await env.DB.prepare(
      `UPDATE opponent_teams SET team_number=?, year=?, team_name=?, robot_name=?, specs=?,
        abilities=?, event_results=?, result_type=?, source_label=?, source_url=?, notes=?,
        updated_at=? WHERE id=?`
    ).bind(v.teamNumber, v.year, v.teamName, v.robotName, v.specs, v.abilities,
      v.eventResults, v.resultType, v.sourceLabel, v.sourceUrl, v.notes, now(), row.id).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 檢錄清單（成員打勾備註；幹部簽核完成/重置新一輪）----
  const createRound = async (title) => {
    const id = newId(); const ts = now();
    await env.DB.prepare(
      `INSERT INTO inspection_rounds (id, title, status, created_by, created_by_name, created_at)
       VALUES (?, ?, 'open', ?, ?, ?)`
    ).bind(id, title, caller.id, caller.name || "", ts).run();
    for (let i = 0; i < INSPECTION_DEFAULT_ITEMS.length; i++) {
      const [key, category, label] = INSPECTION_DEFAULT_ITEMS[i];
      await env.DB.prepare(
        `INSERT INTO inspection_items (id, round_id, item_key, category, label, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(newId(), id, key, category, label, i).run();
    }
    return id;
  };
  const roundPayload = async (round) => {
    const items = await env.DB.prepare(
      "SELECT * FROM inspection_items WHERE round_id = ? ORDER BY sort_order")
      .bind(round.id).all();
    return {
      id: round.id, title: round.title, status: round.status,
      createdByName: round.created_by_name, createdAt: round.created_at,
      completedByName: round.completed_by_name, completedAt: round.completed_at,
      items: items.results.map((i) => ({
        id: i.id, itemKey: i.item_key, category: i.category, label: i.label,
        checked: i.checked === 1, note: i.note,
        checkedByName: i.checked_by_name, checkedAt: i.checked_at,
      })),
    };
  };
  if (request.method === "GET" && path === "/api/season/inspection") {
    let round = await env.DB.prepare(
      "SELECT * FROM inspection_rounds ORDER BY created_at DESC LIMIT 1").first();
    if (!round) {
      // 首次使用自動建立第一輪（預設項目），成員到場即可打勾。
      await createRound("檢錄清單");
      round = await env.DB.prepare(
        "SELECT * FROM inspection_rounds ORDER BY created_at DESC LIMIT 1").first();
    }
    const history = await env.DB.prepare(
      "SELECT id, title, status, created_at, completed_by_name, completed_at FROM inspection_rounds ORDER BY created_at DESC LIMIT 20").all();
    return jsonResponse({ ok: true, round: await roundPayload(round),
      history: history.results.map((h) => ({
        id: h.id, title: h.title, status: h.status, createdAt: h.created_at,
        completedByName: h.completed_by_name, completedAt: h.completed_at,
      })) }, 200, request);
  }
  if (request.method === "POST" && path === "/api/season/inspection/rounds") {
    if (!moderator) return errorResponse("只有管理者或幹部可以重置檢錄清單（開新一輪）。", 403, request);
    const title = body.title !== undefined ? seasonStr(body.title, 120) : "檢錄清單";
    if (!title) return errorResponse("檢錄清單標題格式不正確。", 400, request);
    const id = await createRound(title);
    await auditLog(env, caller, "season.inspection_new_round", "inspection_round", id, { title });
    const round = await env.DB.prepare("SELECT * FROM inspection_rounds WHERE id = ?").bind(id).first();
    return jsonResponse({ ok: true, round: await roundPayload(round) }, 201, request);
  }
  const itemMatch = path.match(/^\/api\/season\/inspection\/items\/([^/]+)$/);
  if (itemMatch && request.method === "PUT") {
    const item = await env.DB.prepare("SELECT * FROM inspection_items WHERE id = ?")
      .bind(itemMatch[1]).first();
    if (!item) return errorResponse("找不到這個檢錄項目。", 404, request);
    const round = await env.DB.prepare("SELECT * FROM inspection_rounds WHERE id = ?")
      .bind(item.round_id).first();
    if (round && round.status === "completed") {
      return errorResponse("這一輪已簽核完成；如需修改請幹部開新一輪。", 409, request);
    }
    if (body.checked !== undefined && typeof body.checked !== "boolean") {
      return errorResponse("打勾狀態格式不正確。", 400, request);
    }
    const note = body.note !== undefined ? seasonStr(body.note, 1000) : item.note;
    if (note == null) return errorResponse("備註過長（最多 1000 字）。", 400, request);
    const checked = body.checked !== undefined ? (body.checked ? 1 : 0) : item.checked;
    await env.DB.prepare(
      `UPDATE inspection_items SET checked=?, note=?, checked_by=?, checked_by_name=?, checked_at=?
       WHERE id=?`
    ).bind(checked, note,
      checked ? caller.id : null, checked ? (caller.name || "") : "",
      checked ? now() : null, item.id).run();
    return jsonResponse({ ok: true }, 200, request);
  }
  const completeMatch = path.match(/^\/api\/season\/inspection\/rounds\/([^/]+)\/complete$/);
  if (completeMatch && request.method === "POST") {
    if (!moderator) return errorResponse("只有管理者或幹部可以簽核完成檢錄。", 403, request);
    const round = await env.DB.prepare("SELECT * FROM inspection_rounds WHERE id = ?")
      .bind(completeMatch[1]).first();
    if (!round) return errorResponse("找不到這一輪檢錄。", 404, request);
    if (round.status === "completed") return errorResponse("這一輪已簽核完成。", 409, request);
    const remaining = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM inspection_items WHERE round_id = ? AND checked = 0")
      .bind(round.id).first();
    if (remaining && remaining.n > 0) {
      return errorResponse(`還有 ${remaining.n} 項未打勾，全部完成後才能簽核。`, 409, request);
    }
    await env.DB.prepare(
      `UPDATE inspection_rounds SET status='completed', completed_by=?,
        completed_by_name=?, completed_at=? WHERE id=?`
    ).bind(caller.id, caller.name || "", now(), round.id).run();
    await auditLog(env, caller, "season.inspection_complete", "inspection_round", round.id,
      { title: round.title });
    const updated = await env.DB.prepare("SELECT * FROM inspection_rounds WHERE id = ?")
      .bind(round.id).first();
    return jsonResponse({ ok: true, round: await roundPayload(updated) }, 200, request);
  }

  return errorResponse("找不到這個功能路徑，請重新整理後再試。", 404, request);
}

async function handleFetch(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  if (request.method === "GET" && path === "/api/health") {
    return jsonResponse({ ok: true, service: "frc-learning-api" }, 200, request);
  }

  if (!env.DB) {
    return errorResponse("伺服器尚未完成設定，請稍後再試；若持續發生請聯絡管理者。", 500, request);
  }

  // ---- 全站門鎖端點（狀態/解鎖放行；管理端點在閘門後，開啟時須先解鎖）----
  if (request.method === "GET" && path === "/api/site-lock/status") {
    const state = await siteLockState(env);
    const unlocked = !state.enabled || (await siteUnlockValid(request, env, state));
    const res = jsonResponse({ ok: true, locked: state.enabled, unlocked }, 200, request);
    if (state.enabled) res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }
  if (request.method === "POST" && path === "/api/site-lock/unlock") {
    const state = await siteLockState(env);
    if (!state.enabled) return jsonResponse({ ok: true, locked: false, unlocked: true }, 200, request);
    const ipKey = (await ipRateKey(request)) || "ip:unknown";
    if (isLocked(await authRateRow(env, ipKey, "site_lock"))) {
      return errorResponse("密碼錯誤次數過多，請稍後再試。", 429, request);
    }
    if ((await windowRateCount(env, ipKey, "site_lock_ip", 3600_000)) >= 60) {
      return errorResponse("嘗試次數過多，請稍後再試。", 429, request);
    }
    const body = await readJson(request);
    const supplied = body && typeof body.password === "string" ? body.password : "";
    const ok = supplied.length > 0 && supplied.length <= 200 && state.passwordHash
      ? await verifyPassword(supplied, state.passwordHash, state.passwordSalt)
      : false;
    if (!ok) {
      await recordAuthFailure(env, ipKey, "site_lock");
      await bumpWindowRate(env, ipKey, "site_lock_ip", 3600_000);
      return jsonResponse({ ok: false, error: "invalid_site_password", message: "門鎖密碼不正確。" }, 403, request);
    }
    await clearAuthFailures(env, ipKey, "site_lock");
    const token = await issueSiteUnlockToken(env, state);
    const res = jsonResponse(
      { ok: true, locked: true, unlocked: true, unlockToken: token, expiresInSec: SITE_LOCK_TTL_MS / 1000 },
      200, request);
    // 簽名 cookie（Worker 網域）+ 回傳 token 供前端以 X-Site-Unlock header 攜帶
    // （前端在 frc7526.com、API 在 workers.dev，跨網域 cookie 不保證送達）。
    res.headers.append("Set-Cookie",
      `frc_site_unlock=${encodeURIComponent(token)}; Path=/; Max-Age=${SITE_LOCK_TTL_MS / 1000}; HttpOnly; Secure; SameSite=None`);
    return res;
  }

  // 全站門鎖閘門（全封）：除放行清單外，開啟時未解鎖一律 503 + noindex。
  {
    const blocked = await siteLockGate(request, env, path);
    if (blocked) return blocked;
  }

  // 門鎖管理（僅管理員；門鎖開啟時已由上方閘門要求先解鎖，
  // 故關閉流程 = 輸入門鎖密碼進入 → 管理員登入 → 在此關閉）。
  if (request.method === "GET" && path === "/api/admin/site-lock") {
    const { error } = await requireAdmin(request, env);
    if (error) return error;
    const state = await siteLockState(env);
    return jsonResponse(
      { ok: true, enabled: state.enabled, hasPassword: !!state.passwordHash }, 200, request);
  }
  if (request.method === "POST" && path === "/api/admin/site-lock") {
    const { caller, error } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!isJsonObject(body) || (body.enabled === undefined && body.password === undefined)) {
      return errorResponse("請提供 enabled（開關）或 password（新密碼）。", 400, request);
    }
    if (body.enabled !== undefined && typeof body.enabled !== "boolean") {
      return errorResponse("enabled 必須是 true 或 false。", 400, request);
    }
    if (body.password !== undefined &&
        (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 200)) {
      return errorResponse("門鎖密碼至少需要 8 個字（最多 200 字）。", 400, request);
    }
    const state = await siteLockState(env);
    if (body.enabled === true && !state.passwordHash && body.password === undefined) {
      return errorResponse("尚未設定門鎖密碼，請先設定密碼再開啟。", 400, request);
    }
    if (body.password !== undefined) {
      const { passwordHash, passwordSalt } = await hashPassword(body.password);
      await setSiteLockSetting(env, "site_lock_password_hash", passwordHash);
      await setSiteLockSetting(env, "site_lock_password_salt", passwordSalt);
    }
    if (body.enabled !== undefined) {
      await setSiteLockSetting(env, "site_lock_enabled", body.enabled ? "1" : "0");
    }
    // 版本遞增：既有解鎖 token 全失效（改密碼後舊密碼解的鎖不算數；
    // 重新開啟時所有人需重新輸入）。
    await setSiteLockSetting(env, "site_lock_version", String(state.version + 1));
    await auditLog(env, caller, "site_lock.update", "site_lock", null, {
      enabled: body.enabled === undefined ? state.enabled : body.enabled,
      passwordChanged: body.password !== undefined,
    });
    const next = await siteLockState(env);
    return jsonResponse(
      { ok: true, enabled: next.enabled, hasPassword: !!next.passwordHash }, 200, request);
  }

  // ---- 登入系統 ----
  if (request.method === "GET" && path === "/api/auth/status") {
    return jsonResponse({ ok: true, emailConfigured: emailConfigured(env), emailCodeEnabled: await emailCodeEnabled(env) }, 200, request);
  }

  if (request.method === "POST" && path === "/api/auth/request-code") {
    if (!await emailCodeEnabled(env)) return codeDisabled(request);
    const body = await readJson(request);
    const email = normalizeEmail(body && body.email);
    const purpose = body && body.purpose;
    if (!isValidEmail(email) || !["register", "reset", "upgrade"].includes(purpose)) {
      return errorResponse("Email 或用途格式不正確。", 400, request);
    }
    const existing = await getProfileByEmail(env, email);
    if (purpose === "register" && existing) {
      // 已有帳號：已驗證者請登入；舊帳號（未設密碼）走強制更新流程。
      if (existing.password_hash) {
        return jsonResponse({ ok: false, error: "email_exists", message: "此 Email 已有帳號，請直接登入。" }, 409, request);
      }
      return jsonResponse({ ok: false, error: "upgrade_required", message: "此 Email 是舊帳號，請走舊帳號更新流程設定密碼。" }, 409, request);
    }
    // reset 需已驗證帳號、upgrade 需舊帳號；不符合時回通用成功不洩漏帳號存在與否。
    const eligible =
      purpose === "register" ? !existing :
      purpose === "reset" ? !!(existing && existing.password_hash) :
      !!(existing && !existing.password_hash);
    if (!eligible) {
      return jsonResponse({ ok: true, emailConfigured: emailConfigured(env), expiresInSec: 600 }, 200, request);
    }
    const created = await createEmailCode(request, env, email, purpose);
    if (created.error) return created.error;
    return jsonResponse({ ok: true, emailConfigured: created.configured, sent: created.sent, expiresInSec: 600 }, 200, request);
  }

  if (request.method === "POST" && path === "/api/auth/register") {
    const body = await readJson(request);
    const email = normalizeEmail(body && body.email);
    if (!isValidEmail(email) || !isNonEmptyString(body && body.name, 100)) {
      return errorResponse("姓名或 Email 格式不正確。", 400, request);
    }
    if (!isStrongEnoughPassword(body.password)) return errorResponse("密碼至少需要 8 個字。", 400, request);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM profiles").first();
    const isFirst = count.n === 0;
    const existing = await getProfileByEmail(env, email);
    if (existing && existing.approval_status === "approved") {
      return jsonResponse({ ok: false, error: "email_exists", message: "此 Email 已有帳號，請直接登入。" }, 409, request);
    }
    // 加入金鑰：第一個註冊者免金鑰自動成為管理者；其餘需正確金鑰才建帳號並直接核准。
    if (!isFirst) {
      if (isLocked(await authRateRow(env, email, "join_key"))) {
        return errorResponse("金鑰錯誤次數過多，請稍後再試。", 429, request);
      }
      // 每 Email 鎖定可被輪換 Email 繞過，另加每 IP 視窗上限（學校 NAT 共用 IP，
      // 門檻放寬為每小時 30 次失敗）。
      const ipKey = await ipRateKey(request);
      if ((await windowRateCount(env, ipKey, "join_key_ip", 3600_000)) >= 30) {
        return errorResponse("金鑰錯誤次數過多，請稍後再試。", 429, request);
      }
      if (!(await teamKeyMatches(env, body.teamKey))) {
        await recordAuthFailure(env, email, "join_key");
        await bumpWindowRate(env, ipKey, "join_key_ip", 3600_000);
        return jsonResponse({ ok: false, error: "invalid_team_key", message: "加入金鑰不正確，請向管理者取得正確金鑰後再註冊。" }, 403, request);
      }
      await clearAuthFailures(env, email, "join_key");
    }
    if (await emailCodeEnabled(env) && !existing) {
      const consumed = await consumeEmailCode(request, env, email, "register", body.code);
      if (consumed.error) return consumed.error;
    }
    if (existing) {
      // 既有 pending/rejected 帳號：金鑰正確且密碼相符即啟用（取代手動核准）。
      const ok = existing.password_hash
        ? await verifyPassword(body.password, existing.password_hash, existing.password_salt)
        : false;
      if (!ok) {
        return jsonResponse({ ok: false, error: "email_exists", message: "此 Email 已有待啟用帳號，請用原密碼加加入金鑰重新註冊，或聯絡管理者。" }, 409, request);
      }
      await env.DB.prepare("UPDATE profiles SET name = ?, approval_status = 'approved', approved_at = ? WHERE id = ?")
        .bind(body.name.trim(), new Date().toISOString(), existing.id).run();
      const token = await issueSession(env, existing.id);
      const row = await getProfileByEmail(env, email);
      return jsonResponse({ ok: true, token, profile: publicProfile(row) }, 200, request);
    }
    const { passwordHash, passwordSalt } = await hashPassword(body.password);
    const role = isFirst ? "admin" : "student";
    const id = newId();
    const now = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO profiles (id, name, email, role, created_at, email_verified, password_hash, password_salt, approval_status, approved_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, 'approved', ?)"
    ).bind(id, body.name.trim(), email, role, now, passwordHash, passwordSalt, now).run();
    const token = await issueSession(env, id);
    const row = await getProfileByEmail(env, email);
    return jsonResponse({ ok: true, token, profile: publicProfile(row) }, 201, request);
  }

  // 舊帳號強制更新：驗證碼 + 設密碼，資料與角色全保留。
  if (request.method === "POST" && path === "/api/auth/upgrade") {
    if (!await emailCodeEnabled(env)) return codeDisabled(request);
    const body = await readJson(request);
    const email = normalizeEmail(body && body.email);
    if (!isValidEmail(email)) return errorResponse("Email 格式不正確。", 400, request);
    if (!isStrongEnoughPassword(body.password)) return errorResponse("密碼至少需要 8 個字。", 400, request);
    const existing = await getProfileByEmail(env, email);
    if (!existing || existing.password_hash) {
      return errorResponse("此 Email 不需要更新，或帳號不存在，請直接登入。", 400, request);
    }
    const consumed = await consumeEmailCode(request, env, email, "upgrade", body.code);
    if (consumed.error) return consumed.error;
    const { passwordHash, passwordSalt } = await hashPassword(body.password);
    const name = isNonEmptyString(body.name, 100) ? body.name.trim() : existing.name;
    await env.DB.prepare("UPDATE profiles SET name = ?, email_verified = 1, password_hash = ?, password_salt = ? WHERE id = ?")
      .bind(name, passwordHash, passwordSalt, existing.id).run();
    await clearAuthFailures(env, email, "login");
    const token = await issueSession(env, existing.id);
    return jsonResponse({ ok: true, token, profile: publicProfile({ ...existing, name }) }, 200, request);
  }

  if (request.method === "POST" && path === "/api/auth/reset-password") {
    if (!await emailCodeEnabled(env)) return codeDisabled(request);
    const body = await readJson(request);
    const email = normalizeEmail(body && body.email);
    if (!isValidEmail(email)) return errorResponse("Email 格式不正確。", 400, request);
    if (!isStrongEnoughPassword(body.password)) return errorResponse("密碼至少需要 8 個字。", 400, request);
    const existing = await getProfileByEmail(env, email);
    if (!existing || !existing.password_hash) {
      return errorResponse("驗證碼不正確或已失效，請重新取得。", 400, request);
    }
    const consumed = await consumeEmailCode(request, env, email, "reset", body.code);
    if (consumed.error) return consumed.error;
    const { passwordHash, passwordSalt } = await hashPassword(body.password);
    await env.DB.prepare("UPDATE profiles SET email_verified = 1, password_hash = ?, password_salt = ? WHERE id = ?")
      .bind(passwordHash, passwordSalt, existing.id).run();
    // 重設密碼撤銷所有既有 session，再發新 token。
    await env.DB.prepare("DELETE FROM sessions WHERE profile_id = ?").bind(existing.id).run();
    await clearAuthFailures(env, email, "login");
    const token = await issueSession(env, existing.id);
    return jsonResponse({ ok: true, token, profile: publicProfile(existing) }, 200, request);
  }

  if (request.method === "POST" && path === "/api/auth/login") {
    const body = await readJson(request);
    const email = normalizeEmail(body && body.email);
    if (!isValidEmail(email) || typeof (body && body.password) !== "string" || !body.password) {
      return errorResponse("Email 或密碼不正確。", 401, request);
    }
    if (isLocked(await authRateRow(env, email, "login"))) {
      return errorResponse("登入失敗次數過多，請稍後再試。", 429, request);
    }
    // 每 IP 失敗上限擋跨帳號 credential stuffing（共用 NAT 門檻放寬）。
    const loginIpKey = await ipRateKey(request);
    if ((await windowRateCount(env, loginIpKey, "login_ip", 3600_000)) >= 60) {
      return errorResponse("登入失敗次數過多，請稍後再試。", 429, request);
    }
    const existing = await getProfileByEmail(env, email);
    if (existing && !existing.password_hash) {
      // 舊帳號強制更新（規格流程）：導向驗證碼 + 設密碼。
      return upgradeRequired(request);
    }
    const ok = existing
      ? await verifyPassword(body.password, existing.password_hash, existing.password_salt)
      : await verifyPassword(body.password, `pbkdf2$${PBKDF2_ITERATIONS}$${b64encode(new Uint8Array(32))}`, b64encode(new Uint8Array(16)));
    if (!existing || !ok) {
      await recordAuthFailure(env, email, "login");
      await bumpWindowRate(env, loginIpKey, "login_ip", 3600_000);
      return errorResponse("Email 或密碼不正確。", 401, request);
    }
    const status = await env.DB.prepare("SELECT disabled FROM account_status WHERE profile_id = ?").bind(existing.id).first();
    if (status && status.disabled) return errorResponse("這個帳號已被管理者停用，請聯絡管理者。", 403, request);
    await clearAuthFailures(env, email, "login");
    const token = await issueSession(env, existing.id);
    return jsonResponse({ ok: true, token, profile: publicProfile(existing) }, 200, request);
  }

  if (request.method === "POST" && path === "/api/auth/logout") {
    const token = bearerToken(request);
    if (token) {
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  if (request.method === "GET" && path === "/api/auth/me") {
    // pending/rejected 也可查申請狀態；僅擋未登入/未驗證/停用。
    const caller = await resolveCaller(request, env);
    if (!caller) return unauthorized(request);
    if (!caller.email_verified || !caller.password_hash) return upgradeRequired(request);
    if (caller.disabled) return errorResponse("這個帳號已被管理者停用，請聯絡管理者。", 403, request);
    const member = await env.DB.prepare("SELECT student_id, avatar_url, team_role FROM team_members WHERE profile_id = ?")
      .bind(caller.id).first();
    return jsonResponse({
      ok: true,
      profile: {
        ...publicProfile(caller),
        teamRole: member ? member.team_role : null,
        student_id: member ? member.student_id : null,
        avatar_url: member ? member.avatar_url : null,
        disabled: false,
      },
    }, 200, request);
  }

  // 管理者查看待驗證碼（寄信未設定時轉交學員）；存取記錄於 admin_code_views。
  if (request.method === "GET" && path === "/api/auth/pending-codes") {
    if (!await emailCodeEnabled(env)) return codeDisabled(request);
    const { caller, error } = await requireAdmin(request, env);
    if (error) return error;
    await env.DB.prepare("INSERT INTO admin_code_views (id, admin_id, viewed_at) VALUES (?, ?, ?)")
      .bind(newId(), caller.id, new Date().toISOString()).run();
    const rows = await env.DB.prepare(
      "SELECT email, purpose, code_enc, attempts, expires_at, created_at FROM email_codes WHERE used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 100"
    ).bind(new Date().toISOString()).all();
    const codes = [];
    for (const r of rows.results) {
      codes.push({
        email: r.email, purpose: r.purpose, code: await decryptCode(env, r.code_enc),
        attempts: r.attempts, expires_at: r.expires_at, created_at: r.created_at,
      });
    }
    return jsonResponse({ ok: true, emailConfigured: emailConfigured(env), codes }, 200, request);
  }

  // 首位管理者 bootstrap：尚無任何已驗證管理者時，舊 admin 帳號可用既有
  // 管理員授權碼（app_settings.admin_code）取回自己的更新驗證碼；
  // 一旦有管理者完成驗證，此端點永久停用。嘗試次數受鎖定限制。
  if (request.method === "POST" && path === "/api/auth/bootstrap-code") {
    if (!await emailCodeEnabled(env)) return codeDisabled(request);
    const body = await readJson(request);
    const email = normalizeEmail(body && body.email);
    if (!isValidEmail(email) || typeof (body && body.adminCode) !== "string" || !body.adminCode) {
      return errorResponse("Email 或授權碼格式不正確，請檢查後再試。", 400, request);
    }
    if (isLocked(await authRateRow(env, email, "bootstrap"))) {
      return errorResponse("嘗試次數過多，請稍後再試。", 429, request);
    }
    const verifiedAdmins = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM profiles WHERE role = 'admin' AND email_verified = 1 AND password_hash IS NOT NULL"
    ).first();
    if (verifiedAdmins.n > 0) return errorResponse("已有管理者完成驗證，請由管理者在管理頁查看驗證碼。", 403, request);
    const target = await getProfileByEmail(env, email);
    const setting = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'admin_code'").first();
    if (!target || target.role !== "admin" || target.password_hash || !setting || !setting.value ||
        !timingSafeEqual(body.adminCode, setting.value)) {
      await recordAuthFailure(env, email, "bootstrap");
      return errorResponse("授權碼不正確，或此帳號不符合首位管理者更新條件。", 403, request);
    }
    const row = await env.DB.prepare(
      "SELECT code_enc, expires_at FROM email_codes WHERE email = ? AND purpose = 'upgrade' AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1"
    ).bind(email, new Date().toISOString()).first();
    if (!row) return errorResponse("尚無有效驗證碼，請先取得驗證碼。", 400, request);
    await clearAuthFailures(env, email, "bootstrap");
    return jsonResponse({ ok: true, code: await decryptCode(env, row.code_enc), expires_at: row.expires_at }, 200, request);
  }


  // 團隊加入金鑰管理（僅管理者）：查看目前金鑰、重新產生、自訂。
  if (request.method === "GET" && path === "/api/admin/team-key") {
    const { caller, error } = await requireAdmin(request, env);
    if (error) return error;
    const teamKey = await currentTeamKey(env);
    await auditLog(env, caller, "team_key.view", "team_key", null, {});
    return jsonResponse({ ok: true, teamKey }, 200, request);
  }
  if (request.method === "POST" && path === "/api/admin/team-key") {
    const { caller, error } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    let key;
    if (body && body.action === "regenerate") {
      key = generateTeamKey();
    } else if (body && typeof body.teamKey === "string") {
      key = body.teamKey.trim();
      if (key.length < 10 || key.length > 64 || /\s/.test(key)) {
        return errorResponse("金鑰需為 10–64 個字且不能含空白（太短容易被猜中）。", 400, request);
      }
    } else {
      return errorResponse("請選擇重新產生金鑰，或輸入自訂金鑰。", 400, request);
    }
    await storeTeamKey(env, key);
    await auditLog(env, caller,
      body && body.action === "regenerate" ? "team_key.regenerate" : "team_key.customize",
      "team_key", null, {});
    return jsonResponse({ ok: true, teamKey: key }, 200, request);
  }

  // 管理者重設學員密碼（驗證碼停用期間的忘記密碼途徑）；重設後撤銷該帳號所有 session。
  const adminResetMatch = path.match(/^\/api\/admin\/profiles\/([^/]+)\/reset-password$/);
  if (request.method === "POST" && adminResetMatch) {
    const { caller, error } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!isStrongEnoughPassword(body && body.password)) return errorResponse("密碼至少需要 8 個字。", 400, request);
    const targetId = decodeURIComponent(adminResetMatch[1]);
    const target = await env.DB.prepare("SELECT id, email FROM profiles WHERE id = ?").bind(targetId).first();
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    const { passwordHash, passwordSalt } = await hashPassword(body.password);
    await env.DB.prepare("UPDATE profiles SET email_verified = 1, password_hash = ?, password_salt = ? WHERE id = ?")
      .bind(passwordHash, passwordSalt, targetId).run();
    await env.DB.prepare("DELETE FROM sessions WHERE profile_id = ?").bind(targetId).run();
    await clearAuthFailures(env, normalizeEmail(target.email), "login");
    await auditLog(env, caller, "account.reset_password", "profile", targetId, {});
    await notifyProfiles(env, [targetId], {
      kind: "security", title: "🔐 密碼已被管理者重設",
      body: "你的密碼已由管理者重設，所有裝置已登出，請用新密碼重新登入。若非你本人要求，請聯絡管理者。",
      url: "/account",
    });
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 學習強化（錯題本／程式碼審查／證書分享，2026-12-17）----
  // 公開證書連結免登入（僅本人開啟公開才回姓名）；其餘 /api/learning/*
  // 由模組內逐一 requireCaller 與幹部檢查，故在全域閘門前分派。
  if (path.startsWith("/api/learning/") || path.startsWith("/api/public/certificate/")) {
    return await handleLearningRoutes(request, env, path, url, {
      jsonResponse, errorResponse, readJson, requireCaller, isOfficer,
      auditLog, notifyProfiles, pushToProfiles, newId, parseJsonText,
      sha256Hex,
      getActiveCourse: (e) => getActiveCourse(e, parseJsonText),
      robotLessonIds: ROBOT_LESSON_IDS, trackLessonIds: TRACK_LESSON_IDS,
    });
  }

  // ---- 傳承與招募（校友牆／歷屆機器人／招募報名／贊助商／曝光計數，2026-12-17）----
  // 公開讀取、報名送出與曝光計數免登入；後台由模組內 requireModerator
  // 把關，故在全域閘門前分派。招募個資不公開、不建帳號、不寄信。
  if (path === "/api/public/legacy" || path === "/api/public/recruit"
    || path === "/api/public/stats/view" || path.startsWith("/api/admin/legacy")) {
    return await handleLegacyRoutes(request, env, path, url, {
      jsonResponse, errorResponse, readJson, requireModerator, moderatorIds,
      notifyProfiles, pushToProfiles, postDiscordAnnouncement, auditLog, newId,
      ipRateKey, windowRateCount, bumpWindowRate, isHttpsUrl,
    });
  }

  // ---- 會議 AI 紀錄（2026-12-19，migration 0028）----
  // 列表/詳情/草稿編輯/AI 動作/機器端點由模組內逐一鑑權（幹部、隊員、
  // X-Bot-Secret/HMAC），故在全域閘門前分派；手動新增會議（POST
  // /api/meetings）與 PUT/DELETE 整場仍走下方既有路由。
  {
    const meetingAiResponse = await handleMeetingAiRoutes(
      request, env, path, url, meetingAiDeps());
    if (meetingAiResponse) return meetingAiResponse;
  }

  // 全域鑑權閘門：除登入系統、bot-secret 路徑與推播公鑰外，所有 API 都需
  // 有效 session token；舊帳號（未驗證/未設密碼）回 403 upgrade_required。
  const publicPaths = ["/api/bot-ingest", "/api/push/send", "/api/push/public-key", "/api/server/heartbeat", "/api/server/poll", "/api/server/result",
    ...(request.method === "GET" && path === "/api/season-calendar" ? ["/api/season-calendar"] : []),
    ...(request.method === "GET" && path === "/api/public/members" ? ["/api/public/members"] : []),
    ...(request.method === "GET" && path === "/api/public/site-content" ? ["/api/public/site-content"] : [])];
  if (!publicPaths.includes(path)) {
    const { error } = await requireCaller(request, env);
    if (error) return error;
  }

  // ---- 賽季工具組（偵查／賽程／對手資料庫／檢錄）----
  if (path.startsWith("/api/season/")) {
    return await handleSeasonTools(request, env, path, url);
  }


  // ---- 課程內容管理（雙版本，2026-12-16）----
  if (path === "/api/course/content" || path.startsWith("/api/admin/course")) {
    const courseResponse = await handleCourseRoutes(request, env, path, url, {
      jsonResponse, errorResponse, readJson, requireModerator, requireAdmin,
      auditLog, newId, parseJsonText,
      // AI 改課程助理複用官網 CMS 的幹部自備金鑰產生器與每日上限。
      aiGenerate, aiDailyLimit: AI_DAILY_LIMIT,
      aiDayRange: () => taipeiDayRangeUtc(Date.now()),
    });
    if (courseResponse) {
      await refreshCourseIds(env);
      return courseResponse;
    }
  }

  // ---- 官網內容管理 + AI 介面助理 ----
  if (request.method === "GET" && path === "/api/public/site-content") {
    const row = await siteContentRow(env, "published");
    return jsonResponse({ ok: true,
      content: row ? parseJsonText(row.content_json, null) : null,
      activeMemberCount: await countActiveMembers(env) }, 200, request);
  }
  if (path.startsWith("/api/admin/site-content")) {
    // 回復版本幹部可做（出事不用等管理員）；匯出/匯入備份仍限管理員。
    const isAdminOnly = path.endsWith("/export") || path.endsWith("/import");
    const { caller, error } = isAdminOnly ? await requireAdmin(request, env)
      : await requireModerator(request, env);
    if (error) return error;
    if (request.method === "GET" && path === "/api/admin/site-content") {
      const [pub, draft, versions] = await Promise.all([
        siteContentRow(env, "published"), siteContentRow(env, "draft"),
        env.DB.prepare("SELECT v.id,v.status,v.note,v.created_by,v.created_at,v.published_at,v.content_json,p.name AS created_by_name FROM site_content_versions v LEFT JOIN profiles p ON p.id=v.created_by ORDER BY v.created_at DESC LIMIT 30").all(),
      ]);
      const ownAi = await getOfficerAiSettings(env, caller.id);
      return jsonResponse({ ok: true,
        published: pub ? parseJsonText(pub.content_json, null) : null,
        draft: draft ? parseJsonText(draft.content_json, null) : null,
        versions: summarizeSiteVersions(versions.results), aiConfigured: !!ownAi,
        activeMemberCount: await countActiveMembers(env),
        isAdmin: caller.role === "admin" }, 200, request);
    }
    if (request.method === "POST" && path === "/api/admin/site-content/editor-op") {
      const body = await readJson(request);
      const op = body && body.op;
      if (!["cancel","block_delete","block_restore","section_delete","section_restore","custom_delete","custom_restore"].includes(op))
        return errorResponse("操作類型不正確。", 400, request);
      await auditLog(env, caller, `site_content.${op}`, "site_content", null,
        { refId: typeof body.refId === "string" ? body.refId.slice(0, 80) : null,
          label: typeof body.label === "string" ? body.label.slice(0, 120) : null });
      return jsonResponse({ ok: true }, 200, request);
    }
    if (request.method === "POST" && path === "/api/admin/site-content/draft") {
      const body = await readJson(request);
      const err = validateSiteContent(body && body.content);
      if (err) return errorResponse(err, 400, request);
      const id = await saveSiteVersion(env, caller, body.content, "draft", body.note || "手動草稿");
      await auditLog(env, caller, "site_content.draft", "site_content", id, {});
      return jsonResponse({ ok: true, id }, 200, request);
    }
    if (request.method === "POST" && path === "/api/admin/site-content/publish") {
      const body = await readJson(request);
      let content = body && body.content;
      if (!content) {
        const draft = await siteContentRow(env, "draft");
        if (!draft) return errorResponse("目前沒有草稿可發布。", 400, request);
        content = parseJsonText(draft.content_json, null);
      }
      const err = validateSiteContent(content);
      if (err) return errorResponse(err, 400, request);
      const id = await saveSiteVersion(env, caller, content, "published", (body && body.note) || "發布");
      await env.DB.prepare("UPDATE site_content_versions SET status='archived' WHERE status='draft'").run();
      await auditLog(env, caller, "site_content.publish", "site_content", id, {});
      return jsonResponse({ ok: true, id }, 200, request);
    }
    if (request.method === "POST" && path === "/api/admin/site-content/restore") {
      const body = await readJson(request);
      const row = body && body.versionId
        ? await env.DB.prepare("SELECT * FROM site_content_versions WHERE id=?").bind(body.versionId).first() : null;
      if (!row) return errorResponse("找不到這個版本。", 404, request);
      const content = parseJsonText(row.content_json, null);
      const err = validateSiteContent(content);
      if (err) return errorResponse(err, 400, request);
      const id = await saveSiteVersion(env, caller, content, "published", `回復版本 ${row.id.slice(0, 8)}`);
      await auditLog(env, caller, "site_content.restore", "site_content", id, { from: row.id });
      return jsonResponse({ ok: true, id }, 200, request);
    }
    if (request.method === "GET" && path === "/api/admin/site-content/export") {
      const pub = await siteContentRow(env, "published");
      await auditLog(env, caller, "site_content.export", "site_content", pub ? pub.id : null, {});
      return jsonResponse({ ok: true, content: pub ? parseJsonText(pub.content_json, null) : null }, 200, request);
    }
    if (request.method === "POST" && path === "/api/admin/site-content/import") {
      const body = await readJson(request);
      const err = validateSiteContent(body && body.content);
      if (err) return errorResponse(`匯入內容驗證失敗：${err}`, 400, request);
      const id = await saveSiteVersion(env, caller, body.content, "draft", "匯入內容（待預覽確認後發布）");
      await auditLog(env, caller, "site_content.import", "site_content", id, {});
      return jsonResponse({ ok: true, id }, 200, request);
    }
    // 我的 AI 設定（各幹部自備金鑰）：只能讀寫本人設定，金鑰永不回傳。
    if (path === "/api/admin/site-content/ai-settings" &&
        (request.method === "GET" || request.method === "POST")) {
      const own = await getOfficerAiSettings(env, caller.id);
      const dayRange = taipeiDayRangeUtc(Date.now());
      let usage = null;
      try {
        usage = await env.DB.prepare(
          "SELECT COUNT(*) AS n FROM audit_logs WHERE action='site_ai.request' AND actor_id=? AND created_at >= ? AND created_at < ?")
          .bind(caller.id, dayRange.start, dayRange.end).first();
      } catch { usage = null; }
      const view = () => ({
        configured: !!own,
        provider: own ? own.provider : "gemini",
        model: own ? own.model : AI_PROVIDERS.gemini.defaultModel,
        baseUrl: own ? (own.base_url || "") : "",
        usageToday: usage ? usage.n : 0,
        dailyLimit: AI_DAILY_LIMIT,
        providers: Object.entries(AI_PROVIDERS).map(([key, v]) => ({
          key, label: v.label, defaultModel: v.defaultModel, image: v.image, pdf: v.pdf })),
      });
      if (request.method === "GET") return jsonResponse({ ok: true, aiSettings: view() }, 200, request);
      const body = await readJson(request);
      if (!isPlainObject(body)) return errorResponse("AI 設定格式不正確，請重新整理後再試。", 400, request);
      if (body.action === "delete") {
        await env.DB.prepare("DELETE FROM officer_ai_settings WHERE profile_id = ?")
          .bind(caller.id).run();
        await auditLog(env, caller, "site_ai.key_delete", "officer_ai_settings", caller.id, {});
        return jsonResponse({ ok: true, aiSettings: { ...view(), configured: false } }, 200, request);
      }
      const provider = typeof body.provider === "string" ? body.provider : "";
      if (!AI_PROVIDERS[provider]) {
        return errorResponse("供應商不正確（Gemini/OpenAI/Claude/DeepSeek/OpenRouter/Groq/Grok(xAI)/自訂端點）。", 400, request);
      }
      const model = (typeof body.model === "string" && body.model.trim())
        ? body.model.trim() : AI_PROVIDERS[provider].defaultModel;
      if (!model || model.length > 120 || /[\s<>"']/.test(model)) {
        return errorResponse("模型名稱格式不正確。", 400, request);
      }
      let baseUrl = null;
      if (provider === "custom") {
        baseUrl = validateAiBaseUrl(body.baseUrl || "");
        if (!baseUrl) {
          return errorResponse("自訂端點網址不正確：限 https 公開網址，不可為內網/本機位址，請重新設定。", 400, request);
        }
      }
      // 金鑰正規化：去 Bearer 前綴、包覆引號與空白/換行（複製貼上常夾帶）。
      // 不以單一供應商格式擋人（sk-/AIza/gsk_/sk-or-/sk-ant-/自訂任意格式皆可），
      // 驗證寬鬆：非空即可，對不對由供應商呼叫時回錯誤再提示。
      let newKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
      newKey = newKey.replace(/^Bearer\s+/i, "").trim();
      if ((newKey.startsWith('"') && newKey.endsWith('"')) ||
          (newKey.startsWith("'") && newKey.endsWith("'"))) newKey = newKey.slice(1, -1).trim();
      newKey = newKey.replace(/\s+/g, "");
      if (newKey && (newKey.length < 4 || newKey.length > 2000)) {
        return errorResponse("金鑰看起來不完整，請確認已完整複製整把金鑰（各家格式皆可）再貼上。", 400, request);
      }
      if (body.action === "test") {
        // 測試連線：用表單金鑰（未填則用已保存的本人金鑰），不保存。
        const keyPlain = newKey || (own && own.provider === provider
          ? await decryptCode(env, own.api_key_enc) : null);
        if (!keyPlain) return errorResponse("請先填入你的金鑰再測試連線。", 400, request);
        const ai = await aiGenerate(env, caller, {
          prompt: "Reply with exactly: OK", temperature: 0, timeoutMs: 30000,
          settingsOverride: { provider, model, base_url: baseUrl, apiKeyPlain: keyPlain },
        });
        if (ai.error) return jsonResponse({ ok: false, error: ai.error, code: ai.code || "ai_error" }, 502, request);
        await auditLog(env, caller, "site_ai.test", "officer_ai_settings", caller.id, { provider, model });
        return jsonResponse({ ok: true, message: `連線成功（${AI_PROVIDERS[provider].label}・${model}）` }, 200, request);
      }
      if (!newKey && !(own && own.provider === provider)) {
        return errorResponse("請填入你自己的金鑰（更換供應商時必須重新填金鑰）。", 400, request);
      }
      const keyEnc = newKey ? await encryptCode(env, newKey) : own.api_key_enc;
      await env.DB.prepare(
        `INSERT INTO officer_ai_settings (profile_id, provider, model, base_url, api_key_enc, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(profile_id) DO UPDATE SET provider = excluded.provider, model = excluded.model,
           base_url = excluded.base_url, api_key_enc = excluded.api_key_enc, updated_at = excluded.updated_at`)
        .bind(caller.id, provider, model, baseUrl, keyEnc, new Date().toISOString()).run();
      await auditLog(env, caller, "site_ai.key_set", "officer_ai_settings", caller.id, { provider, model });
      return jsonResponse({ ok: true, aiSettings: {
        configured: true, provider, model, baseUrl: baseUrl || "",
        usageToday: usage ? usage.n : 0, dailyLimit: AI_DAILY_LIMIT,
        providers: view().providers } }, 200, request);
    }
    if (request.method === "POST" && path === "/api/admin/site-content/ai") {
      const body = await readJson(request);
      const instruction = body && typeof body.instruction === "string" ? body.instruction.trim() : "";
      if (!instruction || instruction.length > 1000) return errorResponse("請輸入 1000 字內的中文指令。", 400, request);
      const dayRange = taipeiDayRangeUtc(Date.now());
      const used = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM audit_logs WHERE action='site_ai.request' AND actor_id=? AND created_at >= ? AND created_at < ?")
        .bind(caller.id, dayRange.start, dayRange.end).first();
      if (used && used.n >= AI_DAILY_LIMIT) return errorResponse("今天 AI 助理使用次數已達上限，明天再試。", 429, request);
      await auditLog(env, caller, "site_ai.request", "site_content", null, { instruction: instruction.slice(0, 200) });
      // AI 只能以目前草稿（或已發布）為基底產生新草稿，永不直接發布。
      const base = (await siteContentRow(env, "draft")) || (await siteContentRow(env, "published"));
      if (!base) return errorResponse("尚無內容基底，請先儲存一版內容。", 400, request);
      const current = parseJsonText(base.content_json, null);
      const ai = await geminiSitePatch(env, caller, instruction, current);
      if (ai.error) return jsonResponse({ ok: false, error: ai.error, code: ai.code || "ai_error" }, ai.code === "no_key" ? 503 : 502, request);
      const applied = applyAiPatch(current, ai.patch);
      if (applied.error) return errorResponse(`AI 變更被擋下：${applied.error}。未產生草稿，線上內容不受影響。`, 400, request);
      const id = await saveSiteVersion(env, caller, applied.content, "draft", `AI 草稿：${instruction.slice(0, 60)}`);
      await auditLog(env, caller, "site_ai.draft", "site_content", id, { summary: applied.summary });
      return jsonResponse({ ok: true, id, summary: applied.summary, draft: applied.content }, 200, request);
    }

    if (request.method === "POST" && path === "/api/admin/site-content/translate") {
      const body = await readJson(request);
      const items = body && Array.isArray(body.items) ? body.items : null;
      if (!items || items.length === 0 || items.length > 120) {
        return errorResponse("翻譯項目格式不正確（1–120 項）。", 400, request);
      }
      let total = 0;
      for (const it of items) {
        if (!isPlainObject(it) || typeof it.id !== "string" || !it.id || it.id.length > 300 ||
            typeof it.zh !== "string" || !it.zh.trim() || it.zh.length > 2000) {
          return errorResponse("翻譯項目格式不正確（id 必填、中文 1–2000 字）。", 400, request);
        }
        total += it.zh.length;
      }
      if (total > 30000) return errorResponse("一次翻譯文字太多，請分批翻譯。", 400, request);
      const dayRange = taipeiDayRangeUtc(Date.now());
      const used = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM audit_logs WHERE action='site_ai.request' AND actor_id=? AND created_at >= ? AND created_at < ?")
        .bind(caller.id, dayRange.start, dayRange.end).first();
      if (used && used.n >= AI_DAILY_LIMIT) return errorResponse("今天 AI 使用次數已達上限，明天再試；英文欄位仍可手動編輯。", 429, request);
      await auditLog(env, caller, "site_ai.request", "site_content", null,
        { translateItems: items.length });
      const ai = await geminiTranslate(env, caller, items.map((x) => ({ id: x.id, zh: x.zh })));
      if (ai.error) return jsonResponse({ ok: false, error: ai.error, code: ai.code || "ai_error" },
        ai.code === "no_key" ? 503 : 502, request);
      await auditLog(env, caller, "site_ai.translate", "site_content", null,
        { items: items.length, translated: ai.translations.length });
      return jsonResponse({ ok: true, translations: ai.translations }, 200, request);
    }
    if (request.method === "POST" && path === "/api/admin/site-content/doc-recognize") {
      const body = await readJson(request);
      const fileName = body && typeof body.fileName === "string" ? body.fileName.slice(0, 200) : "";
      const mime = body && typeof body.mime === "string" ? body.mime : "";
      const kind = DOC_MIMES[mime];
      if (!fileName || !kind) return errorResponse("只支援 PDF、Word(docx)、PowerPoint(pptx)、Excel(xlsx) 與 jpg/png/webp 圖片；可執行檔與 SVG/HTML 不接受。", 400, request);
      if (/\.(exe|bat|sh|js|html?|svg|zip|rar)$/i.test(fileName)) return errorResponse("此檔案類型不接受。", 400, request);
      const size = Number(body.size) || 0;
      if (size <= 0 || size > 8 * 1024 * 1024) return errorResponse("檔案大小需在 8MB 以內。", 400, request);
      let filePart = null, textPart = null;
      if (kind === "office") {
        textPart = typeof body.text === "string" ? body.text : "";
        if (!textPart.trim()) return errorResponse("無法從此文件擷取文字，請確認檔案未損壞或改傳 PDF。", 400, request);
        if (textPart.length > 200000) textPart = textPart.slice(0, 200000);
      } else {
        const data = typeof body.dataBase64 === "string" ? body.dataBase64 : "";
        if (!data || data.length > 11_000_000 || !/^[A-Za-z0-9+/=]+$/.test(data))
          return errorResponse("檔案內容格式不正確或太大（上限 8MB）。", 400, request);
        filePart = { mime, data };
      }
      await auditLog(env, caller, "site_doc.upload", "site_content", null, { fileName, mime, size });
      if (body.keepFile === true) {
        await env.DB.prepare("INSERT INTO doc_uploads (id,file_name,mime,size,data_b64,uploaded_by,created_at) VALUES (?,?,?,?,?,?,?)")
          .bind(newId(), fileName, mime, size, filePart ? filePart.data : null, caller.id, new Date().toISOString()).run();
      }
      const ai = await geminiDocPatch(env, caller, typeof body.instruction === "string" ? body.instruction.slice(0, 500) : "", filePart, textPart);
      if (ai.error) return jsonResponse({ ok: false, error: ai.error, code: ai.code || "ai_error" }, ai.code === "no_key" ? 503 : 502, request);
      if (!Array.isArray(ai.patch)) return errorResponse("AI 辨識結果格式錯誤，未產生草稿。", 502, request);
      const ops = [], excluded = [];
      for (const op of ai.patch.slice(0, 60)) {
        if (!isPlainObject(op) || typeof op.path !== "string" || !AI_PATH_RE.test(op.path)) { excluded.push({ path: String(op && op.path), reason: "欄位不在允許範圍" }); continue; }
        if (patchHasPii(op)) { excluded.push({ path: op.path, reason: "疑似含個人資料（電話/email/身分證格式），預設不帶入" }); continue; }
        ops.push({ path: op.path, value: op.value,
          summary: typeof op.summary === "string" ? op.summary.slice(0, 200) : op.path,
          source: typeof op.source === "string" ? op.source.slice(0, 120) : "文件（未標頁碼）",
          confidence: op.confidence === "low" ? "low" : "high" });
      }
      await auditLog(env, caller, "site_doc.recognize", "site_content", null, { fileName, ops: ops.length, excluded: excluded.length });
      return jsonResponse({ ok: true, ops, excluded, notes: ai.notes || [] }, 200, request);
    }
    if (request.method === "POST" && path === "/api/admin/site-content/doc-apply") {
      const body = await readJson(request);
      const base = (await siteContentRow(env, "draft")) || (await siteContentRow(env, "published"));
      if (!base) return errorResponse("尚無內容基底，請先儲存一版內容。", 400, request);
      const applied = applyAiPatch(parseJsonText(base.content_json, null), body && body.ops);
      if (applied.error) return errorResponse(`勾選的變更被擋下：${applied.error}。未產生草稿。`, 400, request);
      const id = await saveSiteVersion(env, caller, applied.content, "draft", "文件辨識草稿（幹部勾選確認）");
      await auditLog(env, caller, "site_doc.apply", "site_content", id, { summary: applied.summary });
      return jsonResponse({ ok: true, id, summary: applied.summary, draft: applied.content }, 200, request);
    }
    if (request.method === "GET" && path === "/api/admin/site-content/doc-files") {
      const rows = await env.DB.prepare("SELECT id,file_name,mime,size,created_at FROM doc_uploads ORDER BY created_at DESC LIMIT 50").all();
      return jsonResponse({ ok: true, files: rows.results }, 200, request);
    }
    const docDel = path.match(/^\/api\/admin\/site-content\/doc-files\/([^/]+)$/);
    if (request.method === "DELETE" && docDel) {
      await env.DB.prepare("DELETE FROM doc_uploads WHERE id=?").bind(decodeURIComponent(docDel[1])).run();
      await auditLog(env, caller, "site_doc.delete_file", "site_content", docDel[1], {});
      return jsonResponse({ ok: true }, 200, request);
    }
    return errorResponse("找不到這個內容管理操作。", 404, request);
  }

  // ---- 帳號 ----
  if (request.method === "GET" && path === "/api/profiles") {
    // 全員 email 清單限幹部以上（管理後台用），一般學員不需取得。
    const { caller: profCaller, error: profAuthError } = await requireModerator(request, env);
    if (profAuthError) return profAuthError;
    const rows = await env.DB.prepare("SELECT id, name, email, role, created_at, email_verified FROM profiles ORDER BY created_at ASC").all();
    // 個資最小揭露：幹部看進度只需姓名/角色，email 僅管理者可見。
    const profiles = profCaller.role === "admin"
      ? rows.results
      : rows.results.map(({ email, ...rest }) => ({ ...rest, email: null }));
    return jsonResponse({ ok: true, profiles }, 200, request);
  }

  const roleMatch = path.match(/^\/api\/profiles\/([^/]+)\/role$/);
  if (request.method === "POST" && roleMatch) {
    const body = await readJson(request);
    if (!body || (body.role !== "admin" && body.role !== "student")) return errorResponse("角色格式不正確，請重新整理後再試。", 400, request);
    const { caller: roleCaller, error: authError } = await requireAdmin(request, env);
    if (authError) return authError;
    const target = await env.DB.prepare("SELECT id, role FROM profiles WHERE id = ?").bind(roleMatch[1]).first();
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    // 不可降級自己（防誤觸鎖死；要交接請由另一位管理者操作）。
    if (body.role === "student" && target.id === roleCaller.id) {
      return errorResponse("不能把自己的管理者身分降級，請由另一位管理者操作。", 400, request);
    }
    // 最後一位「可用」管理者防護（停用/待啟用者不計）。
    if (body.role === "student" && target.role === "admin" && (await countUsableAdmins(env)) <= 1) {
      return errorResponse("不能把全站最後一位可用管理者降級，請先指派另一位管理者。", 400, request);
    }
    await env.DB.prepare("UPDATE profiles SET role = ? WHERE id = ?").bind(body.role, roleMatch[1]).run();
    if (body.role === "student") {
      // 降權後若也不是幹部，個人 AI 金鑰一併刪除
      let tm = null;
      try {
        tm = await env.DB.prepare("SELECT team_role FROM team_members WHERE profile_id = ?")
          .bind(roleMatch[1]).first();
      } catch { tm = null; }
      if (!tm || tm.team_role !== "officer") {
        try {
          await env.DB.prepare("DELETE FROM officer_ai_settings WHERE profile_id = ?")
            .bind(roleMatch[1]).run();
        } catch { /* 舊 DB 無此表 */ }
      }
    }
    await auditLog(env, roleCaller, "account.role_change", "profile", roleMatch[1],
      { from: target.role, to: body.role });
    if (target.role !== body.role) {
      await notifyProfiles(env, [roleMatch[1]], {
        kind: "role", title: "👤 你的角色已變更",
        body: body.role === "admin" ? "你已被設為管理者。" : "你的管理者身分已被移除，現在是一般學員。",
        url: "/dashboard",
      });
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 作業 ----
  if (request.method === "GET" && path === "/api/assignments") {
    const rows = await env.DB.prepare("SELECT * FROM assignments ORDER BY created_at DESC").all();
    return jsonResponse({ ok: true, assignments: rows.results }, 200, request);
  }

  if (request.method === "POST" && path === "/api/assignments") {
    const { error: authError, caller } = await requireModerator(request, env);
    if (authError) return authError;
    const body = await readJson(request);
    if (!requireFields(body, ["id", "title", "lessonId"])) return errorResponse("缺少作業標題或對應課程。", 400, request);
    if (!isNonEmptyString(body.id, 128) || !isNonEmptyString(body.title, 200) || !isNonEmptyString(body.lessonId, 64)) return errorResponse("作業標題或對應課程格式不正確。", 400, request);
    if (body.description != null && (typeof body.description !== "string" || body.description.length > 5000)) return errorResponse("作業說明過長（最多 5000 字）。", 400, request);
    if (body.dueDate != null && (typeof body.dueDate !== "string" || body.dueDate.length > 128)) return errorResponse("截止日期格式不正確。", 400, request);
    if (body.createdBy != null && (typeof body.createdBy !== "string" || body.createdBy.length > 128)) return errorResponse("建立者格式不正確。", 400, request);
    await env.DB.prepare(
      "INSERT INTO assignments (id, title, lesson_id, description, due_date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(body.id, body.title, body.lessonId, body.description || "", body.dueDate || null, caller.id, new Date().toISOString()).run();
    return jsonResponse({ ok: true }, 201, request);
  }

  // 課程作業與繳交刪除：僅管理員（幹部維持出作業/批改，不刪他人內容），
  // 連同繳交與截止提醒紀錄一併刪除，留審計。
  const assignmentDeleteMatch = path.match(/^\/api\/assignments\/([^/]+)$/);
  if (request.method === "DELETE" && assignmentDeleteMatch) {
    const { error, caller } = await requireAdmin(request, env);
    if (error) return error;
    const assignmentId = decodeURIComponent(assignmentDeleteMatch[1]);
    const assignment = await env.DB.prepare("SELECT * FROM assignments WHERE id = ?").bind(assignmentId).first();
    if (!assignment) return errorResponse("找不到這份作業。", 404, request);
    await env.DB.prepare("DELETE FROM submissions WHERE assignment_id = ?").bind(assignmentId).run();
    await env.DB.prepare("DELETE FROM assignment_reminders WHERE assignment_kind = 'course' AND assignment_id = ?").bind(assignmentId).run();
    await env.DB.prepare("DELETE FROM assignments WHERE id = ?").bind(assignmentId).run();
    await auditLog(env, caller, "assignment.delete", "assignment", assignmentId,
      { title: assignment.title, createdBy: assignment.created_by });
    return jsonResponse({ ok: true }, 200, request);
  }

  const submissionDeleteMatch = path.match(/^\/api\/submissions\/([^/]+)$/);
  if (request.method === "DELETE" && submissionDeleteMatch) {
    const { error, caller } = await requireAdmin(request, env);
    if (error) return error;
    const submissionId = decodeURIComponent(submissionDeleteMatch[1]);
    const submission = await env.DB.prepare("SELECT id, assignment_id, profile_id FROM submissions WHERE id = ?").bind(submissionId).first();
    if (!submission) return errorResponse("找不到這筆繳交。", 404, request);
    await env.DB.prepare("DELETE FROM submissions WHERE id = ?").bind(submissionId).run();
    await auditLog(env, caller, "submission.delete", "submission", submissionId,
      { assignmentId: submission.assignment_id, authorId: submission.profile_id });
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 繳交與批改 ----
  if (request.method === "GET" && path === "/api/submissions") {
    const { caller } = await requireCaller(request, env);
    const canSeeAll = caller.role === "admin" || (await isOfficer(env, caller.id));
    const rows = canSeeAll
      ? await env.DB.prepare("SELECT * FROM submissions ORDER BY created_at DESC").all()
      : await env.DB.prepare("SELECT * FROM submissions WHERE profile_id = ? ORDER BY created_at DESC").bind(caller.id).all();
    return jsonResponse({ ok: true, submissions: rows.results }, 200, request);
  }

  if (request.method === "POST" && path === "/api/submissions") {
    const { caller } = await requireCaller(request, env);
    const body = await readJson(request);
    // 繳交一律本人（幹部/管理者也不可代繳或竄改他人繳交）。
    if (body && body.profileId && body.profileId !== caller.id) {
      return errorResponse("只能為自己繳交作業。", 403, request);
    }
    if (!requireFields(body, ["id", "assignmentId", "profileId", "content"])) return errorResponse("缺少繳交內容。", 400, request);
    if (!isNonEmptyString(body.id, 128) || !isNonEmptyString(body.assignmentId, 128) || !isNonEmptyString(body.profileId, 128)) return errorResponse("繳交資料格式不正確。", 400, request);
    if (typeof body.content !== "string" || body.content.length === 0 || body.content.length > 20000) return errorResponse("繳交內容過長（最多 20000 字）。", 400, request);
    const assignment = await env.DB.prepare("SELECT id FROM assignments WHERE id = ?").bind(body.assignmentId).first();
    if (!assignment) return errorResponse("找不到這份作業。", 404, request);
    const author = await env.DB.prepare("SELECT id FROM profiles WHERE id = ?").bind(body.profileId).first();
    if (!author) return errorResponse("找不到這個帳號。", 404, request);
    await env.DB.prepare(
      "INSERT INTO submissions (id, assignment_id, profile_id, content, score, comment, created_at) VALUES (?, ?, ?, ?, NULL, '', ?)"
    ).bind(body.id, body.assignmentId, body.profileId, body.content, new Date().toISOString()).run();
    return jsonResponse({ ok: true }, 201, request);
  }

  const gradeMatch = path.match(/^\/api\/submissions\/([^/]+)\/grade$/);
  if (request.method === "POST" && gradeMatch) {
    const { caller: gradeCaller, error: authError } = await requireModerator(request, env);
    if (authError) return authError;
    const body = await readJson(request);
    // Number("")／Number(null) 都是 0：缺分數不能被當成 0 分（明填 0 合法）。
    const rawScore = body && body.score;
    const score = typeof rawScore === "number" || (typeof rawScore === "string" && rawScore.trim() !== "")
      ? Number(rawScore) : NaN;
    if (!Number.isFinite(score) || score < 0 || score > 100) return errorResponse("分數必須在 0 到 100 之間。", 400, request);
    if (body && body.comment != null && (typeof body.comment !== "string" || body.comment.length > 1000)) return errorResponse("評語過長（最多 1000 字）。", 400, request);
    const target = await env.DB.prepare("SELECT id, profile_id FROM submissions WHERE id = ?").bind(gradeMatch[1]).first();
    if (!target) return errorResponse("找不到這筆繳交。", 404, request);
    if (target.profile_id === gradeCaller.id) return errorResponse("不能批改自己的繳交，請由其他幹部或管理者批改。", 403, request);
    await env.DB.prepare("UPDATE submissions SET score = ?, comment = ? WHERE id = ?")
      .bind(score, (body && body.comment) || "", gradeMatch[1]).run();
    await auditLog(env, gradeCaller, "assignment.grade", "submission", gradeMatch[1], { score });
    await notifyProfiles(env, [target.profile_id], {
      kind: "assignment_graded", title: "📝 課程作業已批改",
      body: `你的繳交得到 ${score} 分。${body && body.comment ? `評語：${String(body.comment).slice(0, 300)}` : ""}`,
      url: "/learn/assignments",
    });
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 進度 ----
  if (request.method === "POST" && path === "/api/progress") {
    const { caller } = await requireCaller(request, env);
    const body = await readJson(request);
    // 進度一律本人寫入（幹部只讀全班進度，不可代寫/竄改）。
    if (body && body.profileId && body.profileId !== caller.id) {
      return errorResponse("只能更新自己的進度。", 403, request);
    }
    if (!requireFields(body, ["lessonId", "profileId"])) return errorResponse("缺少課程或帳號。", 400, request);
    if (!isNonEmptyString(body.lessonId, 64) || !isNonEmptyString(body.profileId, 128)) return errorResponse("課程或帳號格式不正確。", 400, request);
    const owner = await env.DB.prepare("SELECT id FROM profiles WHERE id = ?").bind(body.profileId).first();
    if (!owner) return errorResponse("找不到這個帳號。", 404, request);
    const completed = body.completed === true ? 1 : (body.completed === false ? 0 : null);
    const quizScore = body.quizScore != null ? Number(body.quizScore) : null;
    if (quizScore != null && (Number.isNaN(quizScore) || quizScore < 0 || quizScore > 100)) return errorResponse("測驗分數必須在 0 到 100 之間。", 400, request);
    // 小關卡部分進度（0029）：miniDone/miniTotal 須成對、整數、done<=total。
    // 只記錄最遠進度供幹部看卡點，不影響 completed/passed_code 判定。
    const hasMini = body.miniDone !== undefined || body.miniTotal !== undefined;
    let miniDone = null, miniTotal = null;
    if (hasMini) {
      if (!Number.isInteger(body.miniDone) || !Number.isInteger(body.miniTotal) ||
          body.miniTotal < 1 || body.miniTotal > 100 ||
          body.miniDone < 0 || body.miniDone > body.miniTotal) {
        return errorResponse("小關卡進度格式不正確。", 400, request);
      }
      miniDone = body.miniDone;
      miniTotal = body.miniTotal;
    }
    const now = new Date().toISOString();
    // 先確保資料列存在（completed 預設 0，絕不寫入 NULL，否則 NOT NULL 檢查會失敗），
    // 再依傳入的欄位更新；沒傳的欄位保留原本的值，不會把已完成的狀態蓋回 0。
    // quiz_score 保留最高分、completed 一旦完成不倒退：重試低分或 stale 前端
    // 送 completed=false 都不覆寫先前通過紀錄（與 robot_code passed 不倒退同原則）。
    await env.DB.prepare(
      "INSERT OR IGNORE INTO lesson_progress (profile_id, lesson_id, completed, quiz_score, updated_at) VALUES (?, ?, 0, NULL, ?)"
    ).bind(body.profileId, body.lessonId, now).run();
    const updateSql = hasMini
      ? "UPDATE lesson_progress SET completed = CASE WHEN ? IS NOT NULL THEN MAX(COALESCE(completed, 0), ?) ELSE completed END, quiz_score = CASE WHEN ? IS NOT NULL THEN MAX(COALESCE(quiz_score, 0), ?) ELSE quiz_score END, mini_done = MIN(MAX(COALESCE(mini_done, 0), ?), ?), mini_total = ?, updated_at = ? WHERE profile_id = ? AND lesson_id = ?"
      : "UPDATE lesson_progress SET completed = CASE WHEN ? IS NOT NULL THEN MAX(COALESCE(completed, 0), ?) ELSE completed END, quiz_score = CASE WHEN ? IS NOT NULL THEN MAX(COALESCE(quiz_score, 0), ?) ELSE quiz_score END, updated_at = ? WHERE profile_id = ? AND lesson_id = ?";
    try {
      await env.DB.prepare(updateSql).bind(
        ...(hasMini
          ? [completed, completed, quizScore, quizScore, miniDone, miniTotal, miniTotal, now, body.profileId, body.lessonId]
          : [completed, completed, quizScore, quizScore, now, body.profileId, body.lessonId])
      ).run();
    } catch (err) {
      // 0029 尚未套用的舊環境：mini 欄位不存在時退回舊更新，不擋完成回報。
      if (!hasMini || !/mini_(done|total)/.test(String(err && err.message ? err.message : err))) throw err;
      await env.DB.prepare(
        "UPDATE lesson_progress SET completed = CASE WHEN ? IS NOT NULL THEN MAX(COALESCE(completed, 0), ?) ELSE completed END, quiz_score = CASE WHEN ? IS NOT NULL THEN MAX(COALESCE(quiz_score, 0), ?) ELSE quiz_score END, updated_at = ? WHERE profile_id = ? AND lesson_id = ?"
      ).bind(completed, completed, quizScore, quizScore, now, body.profileId, body.lessonId).run();
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  if (request.method === "GET" && path === "/api/progress") {
    const { caller } = await requireCaller(request, env);
    const canSeeAll = caller.role === "admin" || (await isOfficer(env, caller.id));
    const profileId = canSeeAll ? url.searchParams.get("profileId") : caller.id;
    const query = profileId
      ? env.DB.prepare("SELECT * FROM lesson_progress WHERE profile_id = ?").bind(profileId)
      : env.DB.prepare("SELECT * FROM lesson_progress ORDER BY updated_at DESC");
    const rows = await query.all();
    return jsonResponse({ ok: true, progress: rows.results }, 200, request);
  }

  // 小關卡作答紀錄（0030）：學員端每次作答回報，本人寫入；
  // 幹部在 robot-student 明細看每個小關卡的通過/答錯內容/嘗試序號。
  // 缺表（migration 未套用）回 ok:false 不擋上課，前端 fire-and-forget。
  if (request.method === "POST" && path === "/api/mini-attempts") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.lessonId, 64)) {
      return errorResponse("課程格式不正確。", 400, request);
    }
    if (!Number.isInteger(body.miniIndex) || body.miniIndex < 0 || body.miniIndex > 99) {
      return errorResponse("小關卡序號格式不正確。", 400, request);
    }
    if (typeof body.correct !== "boolean") {
      return errorResponse("作答結果格式不正確。", 400, request);
    }
    const miniTitle = typeof body.miniTitle === "string" ? body.miniTitle.slice(0, 200) : "";
    const kind = ["choice", "fill", "parsons", "vscode"].includes(body.kind) ? body.kind : "";
    const answer = typeof body.answer === "string" ? body.answer.slice(0, 2000) : "";
    try {
      const count = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM mini_attempts WHERE profile_id = ? AND lesson_id = ? AND mini_index = ?"
      ).bind(caller.id, body.lessonId, body.miniIndex).first();
      const attemptNo = (count?.n || 0) + 1;
      await env.DB.prepare(
        `INSERT INTO mini_attempts
           (id, profile_id, lesson_id, mini_index, mini_title, kind, answer, correct, attempt_no, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(newId(), caller.id, body.lessonId, body.miniIndex, miniTitle, kind,
        answer, body.correct ? 1 : 0, attemptNo, new Date().toISOString()).run();
      return jsonResponse({ ok: true, attemptNo }, 200, request);
    } catch (err) {
      if (/mini_attempts/.test(String(err && err.message ? err.message : err))) {
        return jsonResponse({ ok: false, reason: "not_migrated" }, 200, request);
      }
      throw err;
    }
  }

  // ---- 環境設定 ----
  if (request.method === "GET" && path === "/api/settings") {
    const rows = await env.DB.prepare("SELECT key, value FROM settings").all();
    const settings = {};
    for (const row of rows.results) settings[row.key] = row.value;
    return jsonResponse({ ok: true, settings }, 200, request);
  }

  if (request.method === "POST" && path === "/api/settings") {
    const { error: authError } = await requireAdmin(request, env);
    if (authError) return authError;
    const body = await readJson(request);
    if (!body || typeof body !== "object") return errorResponse("缺少設定內容。", 400, request);
    // 只更新請求裡有提供的欄位，沒提供的保留原值；空請求一律拒絕，避免把全部設定洗成空白。
    const defs = [
      ["wpilibVersion", "version"],
      ["javaVersion", "version"],
      ["wheelDiameterMeters", "number", 0.01, 1],
      ["gearRatio", "number", 0.1, 100],
      ["maxRpm", "number", 0, 10000]
    ];
    const provided = defs.filter(([key]) => body[key] !== undefined);
    if (provided.length === 0) return errorResponse("請至少提供一項設定。", 400, request);
    for (const [key, kind, min, max] of provided) {
      const raw = body[key];
      let value;
      if (kind === "version") {
        if (typeof raw !== "string" || raw.trim() === "" || raw.length > 50) return errorResponse("版本設定格式不正確。", 400, request);
        value = raw.trim();
      } else {
        if ((typeof raw !== "string" && typeof raw !== "number") || raw === "" || raw == null) return errorResponse("數值設定格式不正確。", 400, request);
        const num = Number(raw);
        if (Number.isNaN(num) || num < min || num > max) return errorResponse("數值設定超出合理範圍。", 400, request);
        value = String(num);
      }
      await env.DB.prepare(
        "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      ).bind(key, value, new Date().toISOString()).run();
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  // ================= 整併版新增端點（隊務） =================
  // 身分以 Bearer session token 為準（全域閘門已驗證）；
  // 管理者操作檢查 profiles.role='admin'；幹部操作檢查 admin 或 team_members.team_role='officer'；
  // 寫入端點驗證型別／長度；不存在的 id 回 404；錯誤為通用中文訊息。

  // ---- 帳號延伸：隊員列表／幹部指派／學號／停用／刪除／授權碼 ----
  if (request.method === "GET" && path === "/api/team/members") {
    // 含全員 email/學號/停用狀態/統計，限幹部以上（簽到代簽、繳交審閱、管理頁用）。
    const { caller: memCaller, error: memAuthError } = await requireModerator(request, env);
    if (memAuthError) return memAuthError;
    const rows = await env.DB.prepare(
      "SELECT p.id, p.name, p.email, p.role, p.created_at, p.email_verified, p.approval_status, tm.student_id, tm.avatar_url, tm.team_role, COALESCE(s.disabled, 0) AS disabled FROM profiles p LEFT JOIN team_members tm ON tm.profile_id = p.id LEFT JOIN account_status s ON s.profile_id = p.id ORDER BY p.created_at ASC"
    ).all();
    // 計數以 3 條 GROUP BY 一次取回（原為每位成員 3 條查詢的 N+1，
    // 100 人 = 301 條 D1 往返；壓力測試見 scripts/stress-local.mjs）。
    const [attRows, subRows, ideaRows] = await Promise.all([
      env.DB.prepare("SELECT profile_id, COUNT(*) AS n FROM attendance_logs GROUP BY profile_id").all(),
      env.DB.prepare("SELECT profile_id, COUNT(*) AS n FROM team_submissions GROUP BY profile_id").all(),
      env.DB.prepare("SELECT author_id AS profile_id, COUNT(*) AS n FROM ideas GROUP BY author_id").all(),
    ]);
    const attBy = new Map(attRows.results.map((r) => [r.profile_id, r.n]));
    const subBy = new Map(subRows.results.map((r) => [r.profile_id, r.n]));
    const ideaBy = new Map(ideaRows.results.map((r) => [r.profile_id, r.n]));
    // 個資最小揭露：幹部代簽/審閱只需姓名與角色，email/學號僅管理者可見。
    const seePrivate = memCaller.role === "admin";
    const members = rows.results.map((r) => ({
      id: r.id, name: r.name, email: seePrivate ? r.email : null, role: r.role, created_at: r.created_at, email_verified: r.email_verified === 1, approval_status: r.approval_status,
      student_id: seePrivate ? (r.student_id || null) : null, avatar_url: r.avatar_url || null,
      team_role: r.team_role || null, disabled: r.disabled === 1,
      stats: { attendance: attBy.get(r.id) || 0, submissions: subBy.get(r.id) || 0, ideas: ideaBy.get(r.id) || 0 }
    }));
    return jsonResponse({ ok: true, members }, 200, request);
  }

  const memberRoleMatch = path.match(/^\/api\/team\/members\/([^/]+)\/role$/);
  if (request.method === "POST" && memberRoleMatch) {
    const { error, caller } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    const teamRole = body && (body.teamRole !== undefined ? body.teamRole : body.role);
    if (teamRole !== "officer" && teamRole !== "member" && teamRole !== null) return errorResponse("幹部角色格式不正確。", 400, request);
    const target = await getProfile(env, memberRoleMatch[1]);
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    const now = new Date().toISOString();
    if (teamRole === "officer") {
      await env.DB.prepare(
        "INSERT INTO team_members (profile_id, student_id, avatar_url, team_role, updated_at) VALUES (?, NULL, NULL, 'officer', ?) ON CONFLICT(profile_id) DO UPDATE SET team_role = 'officer', updated_at = excluded.updated_at"
      ).bind(memberRoleMatch[1], now).run();
    } else {
      await env.DB.prepare("UPDATE team_members SET team_role = NULL, updated_at = ? WHERE profile_id = ?").bind(now, memberRoleMatch[1]).run();
      if (target.role !== "admin") {
        try {
          await env.DB.prepare("DELETE FROM officer_ai_settings WHERE profile_id = ?")
            .bind(memberRoleMatch[1]).run();
        } catch { /* 舊 DB 無此表 */ }
      }
    }
    await auditLog(env, caller, "account.officer_change", "profile", memberRoleMatch[1],
      { to: teamRole === "officer" ? "officer" : "member" });
    await notifyProfiles(env, [memberRoleMatch[1]], {
      kind: "role", title: "👤 你的幹部身分已變更",
      body: teamRole === "officer" ? "你已被指派為幹部，可使用幹部功能（簽核、批改、公告等）。" : "你的幹部身分已被移除。",
      url: "/dashboard",
    });
    return jsonResponse({ ok: true }, 200, request);
  }

  const studentIdMatch = path.match(/^\/api\/team\/members\/([^/]+)\/student-id$/);
  if (request.method === "POST" && studentIdMatch) {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const targetId = studentIdMatch[1];
    if (caller.id !== targetId && caller.role !== "admin") return errorResponse("只能修改自己的學號與頭像。", 403, request);
    const target = await getProfile(env, targetId);
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    const body = await readJson(request);
    if (!body || typeof body !== "object") return errorResponse("缺少學號或頭像。", 400, request);
    if (body.studentId != null && (typeof body.studentId !== "string" || body.studentId.length > 64)) return errorResponse("學號格式不正確。", 400, request);
    if (body.avatarUrl != null && body.avatarUrl !== "" && !isHttpsUrl(body.avatarUrl, 500)) return errorResponse("頭像網址格式不正確（限 https 連結、最多 500 字）。", 400, request);
    if (body.studentId === undefined && body.avatarUrl === undefined) return errorResponse("請至少提供學號或頭像。", 400, request);
    const now = new Date().toISOString();
    const existing = await env.DB.prepare("SELECT student_id, avatar_url FROM team_members WHERE profile_id = ?").bind(targetId).first();
    const studentId = body.studentId !== undefined ? body.studentId : (existing ? existing.student_id : null);
    const avatarUrl = body.avatarUrl !== undefined ? body.avatarUrl : (existing ? existing.avatar_url : null);
    await env.DB.prepare(
      "INSERT INTO team_members (profile_id, student_id, avatar_url, team_role, updated_at) VALUES (?, ?, ?, NULL, ?) ON CONFLICT(profile_id) DO UPDATE SET student_id = excluded.student_id, avatar_url = excluded.avatar_url, updated_at = excluded.updated_at"
    ).bind(targetId, studentId, avatarUrl, now).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  const disableMatch = path.match(/^\/api\/profiles\/([^/]+)\/disable$/);
  if (request.method === "POST" && disableMatch) {
    const { caller: disableCaller, error } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || typeof body.disabled !== "boolean") return errorResponse("停用狀態格式不正確。", 400, request);
    const target = await getProfile(env, disableMatch[1]);
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    if (body.disabled && target.id === disableCaller.id) {
      return errorResponse("不能停用自己的帳號，請由另一位管理者操作。", 400, request);
    }
    // 防鎖死：停用全站最後一位「可用」管理者會讓後台無人能進。
    if (body.disabled && target.role === "admin" && (await countUsableAdmins(env)) <= 1) {
      return errorResponse("不能停用全站最後一位可用管理者，請先指派另一位管理者。", 400, request);
    }
    await env.DB.prepare(
      "INSERT INTO account_status (profile_id, disabled, updated_at) VALUES (?, ?, ?) ON CONFLICT(profile_id) DO UPDATE SET disabled = excluded.disabled, updated_at = excluded.updated_at"
    ).bind(disableMatch[1], body.disabled ? 1 : 0, new Date().toISOString()).run();
    await auditLog(env, disableCaller,
      body.disabled ? "account.disable" : "account.enable",
      "profile", disableMatch[1], { targetName: target.name || "" });
    return jsonResponse({ ok: true }, 200, request);
  }

  const deleteProfileMatch = path.match(/^\/api\/profiles\/([^/]+)$/);
  if (request.method === "DELETE" && deleteProfileMatch) {
    const { caller: deleteCaller, error } = await requireAdmin(request, env);
    if (error) return error;
    const target = await getProfile(env, deleteProfileMatch[1]);
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    if (target.id === deleteCaller.id) {
      return errorResponse("不能刪除自己的帳號，請由另一位管理者操作。", 400, request);
    }
    // 拒刪最後一位「可用」管理者。
    if (target.role === "admin" && (await countUsableAdmins(env)) <= 1) {
      return errorResponse("不能刪除全站最後一位可用管理者，請先指派另一位管理者。", 400, request);
    }
    // 連同相關資料刪除（與帳號管理 UI 說明一致）：個人資料列刪除，
    // 團隊內容（集會/教材/提案/討論）保留但作者改 NULL，避免外鍵擋下刪除
    // 或留下孤兒個資。先查現有資料表，舊測試 DB 缺表時跳過該表。
    const targetId = deleteProfileMatch[1];
    const existingTables = new Set(
      (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all())
        .results.map((r) => r.name));
    const deleteRows = [
      ["sessions", "profile_id"], ["push_subscriptions", "profile_id"],
      ["team_members", "profile_id"], ["account_status", "profile_id"],
      ["attendance_logs", "profile_id"], ["submissions", "profile_id"],
      ["team_submissions", "profile_id"], ["lesson_progress", "profile_id"],
      ["code_attempts", "profile_id"], ["robot_code", "profile_id"],
      ["track_progress", "profile_id"], ["signoff_submissions", "profile_id"],
      ["oj_submissions", "profile_id"], ["idea_votes", "profile_id"],
      ["idea_comments", "profile_id"], ["discussion_comments", "profile_id"],
      ["whiteboards", "owner_id"], ["notifications", "profile_id"],
      ["officer_ai_settings", "profile_id"], ["public_profiles", "profile_id"],
      ["quiz_wrong_items", "profile_id"], ["certificate_shares", "profile_id"],
      ["code_reviews", "profile_id"],
    ];
    const nullifyRows = [
      ["meetings", "created_by"], ["courses", "created_by"],
      ["assignments", "created_by"], ["team_assignments", "created_by"],
      ["ideas", "author_id"], ["discussion_threads", "author_id"],
      ["signoff_submissions", "reviewer_id"], ["announcements", "author_id"],
      ["code_reviews", "author_id"],
    ];
    for (const [table, column] of deleteRows) {
      if (existingTables.has(table)) {
        await env.DB.prepare(`DELETE FROM ${table} WHERE ${column} = ?`).bind(targetId).run();
      }
    }
    for (const [table, column] of nullifyRows) {
      if (existingTables.has(table)) {
        await env.DB.prepare(`UPDATE ${table} SET ${column} = NULL WHERE ${column} = ?`).bind(targetId).run();
      }
    }
    await env.DB.prepare("DELETE FROM profiles WHERE id = ?").bind(targetId).run();
    // 審計在刪除後寫入（actor 為操作者，不受刪除影響），保留目標姓名快照供追溯。
    await auditLog(env, deleteCaller, "account.delete", "profile", targetId,
      { targetName: target.name || "", targetRole: target.role || "" });
    return jsonResponse({ ok: true }, 200, request);
  }

  // 管理者授權碼兌換：比照 join_key 用 auth_rate(kind='admin_redeem') 鎖定，
  // 5 次失敗起鎖定且時間倍增，避免已登入帳號暴力猜測授權碼。
  if (request.method === "POST" && path === "/api/admin/redeem") {
    const { caller } = await requireCaller(request, env);
    const body = await readJson(request);
    if (!body || typeof body.code !== "string") return errorResponse("授權碼格式不正確。", 400, request);
    if (body.profileId && body.profileId !== caller.id) return errorResponse("只能為自己兌換管理者授權碼。", 403, request);
    const redeemKey = normalizeEmail(caller.email) || caller.id;
    if (isLocked(await authRateRow(env, redeemKey, "admin_redeem"))) {
      return errorResponse("授權碼錯誤次數過多，請稍後再試。", 429, request);
    }
    const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'admin_code'").first();
    if (!row || !row.value || !timingSafeEqual(body.code, row.value)) {
      await recordAuthFailure(env, redeemKey, "admin_redeem");
      return errorResponse("授權碼不正確。", 400, request);
    }
    await clearAuthFailures(env, redeemKey, "admin_redeem");
    await env.DB.prepare("UPDATE profiles SET role = 'admin' WHERE id = ?").bind(caller.id).run();
    await auditLog(env, caller, "account.admin_redeem", "profile", caller.id, {});
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 簽到 ----
  if (request.method === "GET" && path === "/api/attendance") {
    // 一般學員只能看自己簽到（含備註）；幹部可看全員或指定成員。
    const { caller: attCaller } = await requireCaller(request, env);
    const attCanSeeAll = attCaller.role === "admin" || (await isOfficer(env, attCaller.id));
    const profileId = attCanSeeAll ? url.searchParams.get("profileId") : attCaller.id;
    const query = profileId
      ? env.DB.prepare("SELECT * FROM attendance_logs WHERE profile_id = ? ORDER BY check_in_at DESC").bind(profileId)
      : env.DB.prepare("SELECT * FROM attendance_logs ORDER BY check_in_at DESC LIMIT 100");
    const rows = await query.all();
    return jsonResponse({ ok: true, attendance: rows.results }, 200, request);
  }

  if (request.method === "POST" && path === "/api/attendance") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.profileId, 128)) return errorResponse("缺少帳號。", 400, request);
    if (body.note != null && (typeof body.note !== "string" || body.note.length > 500)) return errorResponse("備註過長（最多 500 字）。", 400, request);
    const target = await getProfile(env, body.profileId);
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    // 本人簽到，或幹部代簽；其他人不可代簽。
    if (caller.id !== body.profileId && caller.role !== "admin" && !(await isOfficer(env, caller.id))) {
      return errorResponse("只能為自己簽到。", 403, request);
    }
    // 簽到/簽退循環會洗 Discord 簽到頻道：每人每小時簽到上限 10 次。
    if ((await windowRateCount(env, caller.id, "checkin", 3600_000)) >= 10) {
      return errorResponse("簽到次數太頻繁，請稍後再試。", 429, request);
    }
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    // 原子插入（2026-12-14 競態修復）：WHERE NOT EXISTS 在同一 SQL 內檢查
    // 未簽退紀錄，併發/重複點擊只有一筆能寫入，其餘回 400 且不發 Discord。
    const inserted = await env.DB.prepare(
      `INSERT INTO attendance_logs (id, profile_id, check_in_at, check_out_at, duration_minutes, note, is_flagged, created_at)
       SELECT ?, ?, ?, NULL, NULL, ?, 0, ?
       WHERE NOT EXISTS (SELECT 1 FROM attendance_logs WHERE profile_id = ? AND check_out_at IS NULL)`
    ).bind(id, body.profileId, now, body.note || "", now, body.profileId).run();
    if (!inserted.meta || inserted.meta.changes === 0) {
      return errorResponse("已有未簽退的簽到紀錄，請先簽退。", 400, request);
    }
    await bumpWindowRate(env, caller.id, "checkin", 3600_000);
    // 簽到成功後同步 Discord 簽到頻道（代簽時顯示被簽到者姓名）；
    // 未設定頻道或 Discord 失敗只回 discord:false，不影響簽到結果。
    const checkInName = String(target.name || "").replace(/\s+/g, " ").trim() || "隊員";
    const discord = await postDiscordAttendance(
      env,
      `✅ ${checkInName} 已簽到（${formatTaipeiDateTime(new Date(now))}）`
    );
    return jsonResponse({ ok: true, id, discord }, 201, request);
  }

  const checkoutMatch = path.match(/^\/api\/attendance\/([^/]+)\/checkout$/);
  if (request.method === "POST" && checkoutMatch) {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const log = await env.DB.prepare("SELECT * FROM attendance_logs WHERE id = ?").bind(checkoutMatch[1]).first();
    if (!log) return errorResponse("找不到這筆簽到紀錄。", 404, request);
    if (caller.id !== log.profile_id && caller.role !== "admin" && !(await isOfficer(env, caller.id))) {
      return errorResponse("只能為自己簽退。", 403, request);
    }
    if (log.check_out_at) return errorResponse("這筆紀錄已經簽退。", 400, request);
    const now = new Date();
    const duration = Math.max(1, Math.round((now.getTime() - new Date(log.check_in_at).getTime()) / 60000));
    // 原子簽退：WHERE check_out_at IS NULL 防併發重複簽退覆寫時長/重發 Discord。
    const updated = await env.DB.prepare(
      "UPDATE attendance_logs SET check_out_at = ?, duration_minutes = ? WHERE id = ? AND check_out_at IS NULL")
      .bind(now.toISOString(), duration, checkoutMatch[1]).run();
    if (!updated.meta || updated.meta.changes === 0) {
      return errorResponse("這筆紀錄已經簽退。", 400, request);
    }
    // 簽退成功後同步 Discord 簽到頻道（代簽退時顯示被簽退者姓名）；
    // 未設定頻道或 Discord 失敗只回 discord:false，不影響簽退結果。
    let checkOutName = caller.id === log.profile_id ? caller.name : null;
    if (!checkOutName) {
      try {
        const target = await getProfile(env, log.profile_id);
        checkOutName = target && target.name;
      } catch {
        checkOutName = null;
      }
    }
    checkOutName = String(checkOutName || "").replace(/\s+/g, " ").trim() || "隊員";
    const discord = await postDiscordAttendance(
      env,
      `👋 ${checkOutName} 已簽退（${formatTaipeiDateTime(now)}，在場 ${Math.floor(duration / 60)} 小時 ${duration % 60} 分）`
    );
    return jsonResponse({ ok: true, duration_minutes: duration, discord }, 200, request);
  }

  const flagMatch = path.match(/^\/api\/attendance\/([^/]+)\/flag$/);
  if (request.method === "POST" && flagMatch) {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const log = await env.DB.prepare("SELECT id, is_flagged FROM attendance_logs WHERE id = ?").bind(flagMatch[1]).first();
    if (!log) return errorResponse("找不到這筆簽到紀錄。", 404, request);
    const body = await readJson(request);
    const flagged = body && typeof body.flagged === "boolean" ? (body.flagged ? 1 : 0) : (log.is_flagged ? 0 : 1);
    await env.DB.prepare("UPDATE attendance_logs SET is_flagged = ? WHERE id = ?").bind(flagged, flagMatch[1]).run();
    return jsonResponse({ ok: true, is_flagged: flagged === 1 }, 200, request);
  }

  // ---- 集會 ----
  // GET 列表/詳情改由 meeting-ai.js 處理（隊員只看已發布、逐字稿僅幹部）；
  // 此處保留手動新增與 PUT/DELETE 整場。

  if (request.method === "POST" && path === "/api/meetings") {
    // 前端「新增會議」限幹部，後端同步（一般學員不可建立集會紀錄）。
    const { error, caller } = await requireModerator(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.title, 200) || !isNonEmptyString(body.meetingDate, 128)) return errorResponse("集會標題或日期格式不正確。", 400, request);
    if (body.category != null && (typeof body.category !== "string" || body.category.length > 64)) return errorResponse("集會分類格式不正確。", 400, request);
    if (body.attendees != null && !isStringArray(body.attendees, 200, 200)) return errorResponse("出席者格式不正確（最多 200 人）。", 400, request);
    if (body.contentMarkdown != null && (typeof body.contentMarkdown !== "string" || body.contentMarkdown.length > 20000)) return errorResponse("會議紀錄過長（最多 20000 字）。", 400, request);
    if (body.actionItems != null && (!Array.isArray(body.actionItems) || body.actionItems.length > 100 || jsonTooLarge(body.actionItems, 50000) || body.actionItems.some((a) => !isJsonObject(a) || typeof a.text !== "string" || a.text.length > 500))) return errorResponse("待辦事項格式不正確（最多 100 項）。", 400, request);
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare(
      "INSERT INTO meetings (id, title, meeting_date, category, attendees, content_markdown, action_items, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, body.title, body.meetingDate, body.category || "", JSON.stringify(body.attendees || []), body.contentMarkdown || "", JSON.stringify(body.actionItems || []), caller.id, now).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  const meetingMatch = path.match(/^\/api\/meetings\/([^/]+)$/);
  if (meetingMatch && (request.method === "PUT" || request.method === "DELETE")) {
    const meeting = await env.DB.prepare("SELECT * FROM meetings WHERE id = ?").bind(meetingMatch[1]).first();
    if (!meeting) return errorResponse("找不到這場集會。", 404, request);
    // 集會編輯/刪除限幹部以上（與前端一致；被取消幹部身分者不再保留編輯權）。
    const { error, caller: meetingCaller } = await requireModerator(request, env);
    if (error) return error;
    if (request.method === "DELETE") {
      // AI 會議整場刪除時一併刪校內錄音檔（best-effort；離線時檔案留待
      // 人工清理，審計記錄 recordingFileDeleted 供追蹤）。
      let recordingFileDeleted = null;
      const segmentRefs = (() => {
        try {
          const v = JSON.parse(meeting.segments_json || "[]");
          return Array.isArray(v)
            ? v.map((x) => x && x.fileRef).filter((r) => /^srv:[0-9a-f]{32}$/.test(r || ""))
            : [];
        } catch { return []; }
      })();
      const refsToDelete = [
        ...(meeting.recording_file_ref
          && /^srv:[0-9a-f]{32}$/.test(meeting.recording_file_ref)
          ? [meeting.recording_file_ref] : []),
        ...segmentRefs,
      ];
      if (refsToDelete.length) {
        recordingFileDeleted = true;
        for (const ref of refsToDelete) {
          if (!(await deleteServerFile(env, ref.slice(4), meetingCaller.id))) {
            recordingFileDeleted = false;
          }
        }
      }
      await env.DB.prepare("DELETE FROM meetings WHERE id = ?").bind(meetingMatch[1]).run();
      await auditLog(env, meetingCaller, "meeting.delete", "meeting", meeting.id,
        { title: meeting.title, recordingFileDeleted });
      return jsonResponse({ ok: true }, 200, request);
    }
    const body = await readJson(request);
    if (!body || typeof body !== "object") return errorResponse("缺少集會內容。", 400, request);
    if (body.title != null && !isNonEmptyString(body.title, 200)) return errorResponse("集會標題格式不正確。", 400, request);
    if (body.meetingDate != null && !isNonEmptyString(body.meetingDate, 128)) return errorResponse("集會日期格式不正確。", 400, request);
    if (body.category != null && (typeof body.category !== "string" || body.category.length > 64)) return errorResponse("集會分類格式不正確。", 400, request);
    if (body.attendees != null && !isStringArray(body.attendees, 200, 200)) return errorResponse("出席者格式不正確（最多 200 人）。", 400, request);
    if (body.contentMarkdown != null && (typeof body.contentMarkdown !== "string" || body.contentMarkdown.length > 20000)) return errorResponse("會議紀錄過長（最多 20000 字）。", 400, request);
    if (body.actionItems != null && (!Array.isArray(body.actionItems) || body.actionItems.length > 100 || jsonTooLarge(body.actionItems, 50000) || body.actionItems.some((a) => !isJsonObject(a) || typeof a.text !== "string" || a.text.length > 500))) return errorResponse("待辦事項格式不正確（最多 100 項）。", 400, request);
    await env.DB.prepare(
      "UPDATE meetings SET title = COALESCE(?, title), meeting_date = COALESCE(?, meeting_date), category = COALESCE(?, category), attendees = COALESCE(?, attendees), content_markdown = COALESCE(?, content_markdown), action_items = COALESCE(?, action_items) WHERE id = ?"
    ).bind(
      body.title ?? null, body.meetingDate ?? null, body.category ?? null,
      body.attendees !== undefined ? JSON.stringify(body.attendees) : null,
      body.contentMarkdown ?? null,
      body.actionItems !== undefined ? JSON.stringify(body.actionItems) : null,
      meetingMatch[1]
    ).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 白板 ----
  if (request.method === "GET" && path === "/api/whiteboards") {
    const { caller } = await requireCaller(request, env);
    // 管理員可列出全部白板以便刪除（moderation）；他人未公開的個人白板
    // 只回中繼資料、內容遮罩（scene_redacted），不讀內容。一般成員看
    // 自己的＋公開（含共享）白板。
    const rows = caller.role === "admin"
      ? await env.DB.prepare("SELECT * FROM whiteboards ORDER BY updated_at DESC").all()
      : await env.DB.prepare("SELECT * FROM whiteboards WHERE owner_id = ? OR is_public_view = 1 ORDER BY updated_at DESC").bind(caller.id).all();
    return jsonResponse({
      ok: true,
      whiteboards: rows.results.map((w) => {
        const redacted = caller.role === "admin" && w.owner_id !== caller.id
          && w.board_type !== "shared" && !w.is_public_view;
        return {
          ...w,
          scene_data: redacted ? { notes: [] } : parseJsonText(w.scene_data, { notes: [] }),
          scene_redacted: redacted ? 1 : 0,
        };
      }),
    }, 200, request);
  }

  if (request.method === "POST" && path === "/api/whiteboards") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.title, 200)) return errorResponse("白板標題格式不正確。", 400, request);
    if (body.boardType != null && body.boardType !== "personal" && body.boardType !== "shared") return errorResponse("白板類型格式不正確。", 400, request);
    if (body.eventTag != null && (typeof body.eventTag !== "string" || body.eventTag.length > 100)) return errorResponse("活動標籤格式不正確。", 400, request);
    if (body.sceneData != null && !isJsonObject(body.sceneData)) return errorResponse("白板內容格式不正確。", 400, request);
    if (sceneDataTooLarge(body.sceneData)) return errorResponse("白板內容過大（上限約 1.5MB），請清除部分筆觸或便條。", 400, request);
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    const boardType = body.boardType || "personal";
    // 共享白板限幹部建立（與前端一致；學員只能建個人白板）。
    if (boardType === "shared" && caller.role !== "admin" && !(await isOfficer(env, caller.id))) {
      return errorResponse("只有管理者或幹部可以建立共享白板。", 403, request);
    }
    const isPublic = boardType === "shared" ? 1 : (body.isPublicView === true ? 1 : 0);
    await env.DB.prepare(
      "INSERT INTO whiteboards (id, title, board_type, event_tag, owner_id, scene_data, is_public_view, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, body.title, boardType, body.eventTag || "", caller.id, JSON.stringify(body.sceneData || { notes: [] }), isPublic, now, now).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  const whiteboardMatch = path.match(/^\/api\/whiteboards\/([^/]+)$/);
  if (whiteboardMatch && (request.method === "PUT" || request.method === "DELETE")) {
    const board = await env.DB.prepare("SELECT * FROM whiteboards WHERE id = ?").bind(whiteboardMatch[1]).first();
    if (!board) return errorResponse("找不到這個白板。", 404, request);
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    // 與前端一致：個人白板只有擁有者可編輯（幹部/管理者也不可看改他人私人白板）；
    // 共享白板所有登入隊員（含一般學員）都可編輯內容；刪除限擁有者或管理者。
    const moderator = caller.role === "admin" || (await isOfficer(env, caller.id));
    const canEdit = board.board_type === "shared" ? true : caller.id === board.owner_id;
    const canDelete = caller.id === board.owner_id || caller.role === "admin";
    if (request.method === "DELETE" ? !canDelete : !canEdit) {
      return errorResponse(request.method === "DELETE"
        ? "只有擁有者或管理者可以刪除白板。"
        : "個人白板只有擁有者可以修改。", 403, request);
    }
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM whiteboards WHERE id = ?").bind(whiteboardMatch[1]).run();
      if (caller.role === "admin") {
        await auditLog(env, caller, "whiteboard.delete", "whiteboard", board.id,
          { title: board.title, boardType: board.board_type, ownerId: board.owner_id });
      }
      return jsonResponse({ ok: true }, 200, request);
    }
    const body = await readJson(request);
    if (!body || typeof body !== "object") return errorResponse("缺少白板內容。", 400, request);
    if (body.title != null && !isNonEmptyString(body.title, 200)) return errorResponse("白板標題格式不正確。", 400, request);
    if (body.boardType != null && body.boardType !== "personal" && body.boardType !== "shared") return errorResponse("白板類型格式不正確。", 400, request);
    if (body.eventTag != null && (typeof body.eventTag !== "string" || body.eventTag.length > 100)) return errorResponse("活動標籤格式不正確。", 400, request);
    if (body.sceneData != null && !isJsonObject(body.sceneData)) return errorResponse("白板內容格式不正確。", 400, request);
    if (sceneDataTooLarge(body.sceneData)) return errorResponse("白板內容過大（上限約 1.5MB），請清除部分筆觸或便條。", 400, request);
    if (body.isPublicView != null && typeof body.isPublicView !== "boolean") return errorResponse("公開設定格式不正確。", 400, request);
    // 學員可編輯共享白板內容，但不可改白板類型/公開設定（防把共享板
    // 改成個人或關閉公開竄改全隊白板，也不可把個人板改成共享繞過建立限制）；
    // 類型與公開設定調整限幹部以上。
    if (!moderator && ((body.boardType != null && body.boardType !== board.board_type)
      || (body.isPublicView != null && (body.isPublicView ? 1 : 0) !== (board.is_public_view ? 1 : 0)))) {
      return errorResponse("只有管理者或幹部可以變更白板類型或公開設定。", 403, request);
    }
    await env.DB.prepare(
      "UPDATE whiteboards SET title = COALESCE(?, title), board_type = COALESCE(?, board_type), event_tag = COALESCE(?, event_tag), scene_data = COALESCE(?, scene_data), is_public_view = COALESCE(?, is_public_view), updated_at = ? WHERE id = ?"
    ).bind(
      body.title ?? null, body.boardType ?? null, body.eventTag ?? null,
      body.sceneData !== undefined ? JSON.stringify(body.sceneData) : null,
      body.isPublicView !== undefined ? (body.isPublicView ? 1 : 0) : null,
      new Date().toISOString(), whiteboardMatch[1]
    ).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 集思廣益：提案 ----
  if (request.method === "GET" && path === "/api/ideas") {
    const { caller } = await requireCaller(request, env);
    const callerId = caller.id;
    const rows = await env.DB.prepare("SELECT * FROM ideas ORDER BY created_at DESC").all();
    const ideas = [];
    for (const idea of rows.results) {
      const voted = callerId
        ? await env.DB.prepare("SELECT 1 AS x FROM idea_votes WHERE idea_id = ? AND profile_id = ?").bind(idea.id, callerId).first()
        : null;
      const comments = await env.DB.prepare("SELECT COUNT(*) AS n FROM idea_comments WHERE idea_id = ?").bind(idea.id).first();
      ideas.push({
        ...idea, tags: parseJsonText(idea.tags, []), blocks: parseJsonText(idea.blocks, {}),
        votedByMe: !!voted, commentsCount: comments.n
      });
    }
    return jsonResponse({ ok: true, ideas }, 200, request);
  }

  if (request.method === "POST" && path === "/api/ideas") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.title, 200)) return errorResponse("提案標題格式不正確。", 400, request);
    if (body.tags != null && !isStringArray(body.tags, 64, 20)) return errorResponse("標籤格式不正確（最多 20 個）。", 400, request);
    if (body.blocks != null && !isJsonObject(body.blocks)) return errorResponse("提案內容格式不正確。", 400, request);
    if (jsonTooLarge(body.blocks, 100000)) return errorResponse("提案內容過大（上限約 100KB）。", 400, request);
    if ((await windowRateCount(env, caller.id, "post", 3600_000)) >= 60) return errorResponse("發文太頻繁，請稍後再試。", 429, request);
    await bumpWindowRate(env, caller.id, "post", 3600_000);
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare(
      "INSERT INTO ideas (id, title, status, tags, blocks, author_id, upvotes_count, created_at) VALUES (?, ?, 'open', ?, ?, ?, 0, ?)"
    ).bind(id, body.title, JSON.stringify(body.tags || []), JSON.stringify(body.blocks || {}), caller.id, now).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  const ideaVoteMatch = path.match(/^\/api\/ideas\/([^/]+)\/vote$/);
  if (request.method === "POST" && ideaVoteMatch) {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const idea = await env.DB.prepare("SELECT id, upvotes_count FROM ideas WHERE id = ?").bind(ideaVoteMatch[1]).first();
    if (!idea) return errorResponse("找不到這個提案。", 404, request);
    const existing = await env.DB.prepare("SELECT 1 AS x FROM idea_votes WHERE idea_id = ? AND profile_id = ?").bind(ideaVoteMatch[1], caller.id).first();
    let voted;
    if (existing) {
      await env.DB.prepare("DELETE FROM idea_votes WHERE idea_id = ? AND profile_id = ?").bind(ideaVoteMatch[1], caller.id).run();
      voted = false;
    } else {
      await env.DB.prepare("INSERT INTO idea_votes (idea_id, profile_id) VALUES (?, ?)").bind(ideaVoteMatch[1], caller.id).run();
      voted = true;
    }
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM idea_votes WHERE idea_id = ?").bind(ideaVoteMatch[1]).first();
    await env.DB.prepare("UPDATE ideas SET upvotes_count = ? WHERE id = ?").bind(count.n, ideaVoteMatch[1]).run();
    return jsonResponse({ ok: true, voted, upvotes: count.n }, 200, request);
  }

  const ideaStatusMatch = path.match(/^\/api\/ideas\/([^/]+)\/status$/);
  if (request.method === "POST" && ideaStatusMatch) {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const body = await readJson(request);
    const allowed = ["open", "discussing", "adopted", "in_progress", "done"];
    if (!body || !allowed.includes(body.status)) return errorResponse("提案狀態格式不正確。", 400, request);
    const idea = await env.DB.prepare("SELECT id FROM ideas WHERE id = ?").bind(ideaStatusMatch[1]).first();
    if (!idea) return errorResponse("找不到這個提案。", 404, request);
    await env.DB.prepare("UPDATE ideas SET status = ? WHERE id = ?").bind(body.status, ideaStatusMatch[1]).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  const ideaCommentsMatch = path.match(/^\/api\/ideas\/([^/]+)\/comments$/);
  if (ideaCommentsMatch && (request.method === "GET" || request.method === "POST")) {
    const idea = await env.DB.prepare("SELECT id FROM ideas WHERE id = ?").bind(ideaCommentsMatch[1]).first();
    if (!idea) return errorResponse("找不到這個提案。", 404, request);
    if (request.method === "GET") {
      const rows = await env.DB.prepare("SELECT * FROM idea_comments WHERE idea_id = ? ORDER BY created_at ASC").bind(ideaCommentsMatch[1]).all();
      return jsonResponse({ ok: true, comments: rows.results }, 200, request);
    }
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.content, 5000)) return errorResponse("留言內容格式不正確。", 400, request);
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare("INSERT INTO idea_comments (id, idea_id, profile_id, content, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(id, ideaCommentsMatch[1], caller.id, body.content, now).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  // ---- 集思廣益：討論串 ----
  if (request.method === "GET" && path === "/api/discussions") {
    const rows = await env.DB.prepare("SELECT * FROM discussion_threads ORDER BY created_at DESC").all();
    const threads = [];
    for (const t of rows.results) {
      const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM discussion_comments WHERE thread_id = ?").bind(t.id).first();
      threads.push({ ...t, commentsCount: c.n });
    }
    return jsonResponse({ ok: true, discussions: threads }, 200, request);
  }

  if (request.method === "POST" && path === "/api/discussions") {
    // 討論串由管理者建立（與前端一致；學員/幹部可留言參與）。
    const { error, caller } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.title, 200)) return errorResponse("討論串標題格式不正確。", 400, request);
    if ((await windowRateCount(env, caller.id, "post", 3600_000)) >= 60) return errorResponse("發文太頻繁，請稍後再試。", 429, request);
    await bumpWindowRate(env, caller.id, "post", 3600_000);
    if (body.content != null && (typeof body.content !== "string" || body.content.length > 20000)) return errorResponse("討論串內容過長（最多 20000 字）。", 400, request);
    if (body.authorName != null && (typeof body.authorName !== "string" || body.authorName.length > 100)) return errorResponse("作者名稱格式不正確。", 400, request);
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare("INSERT INTO discussion_threads (id, title, content, author_id, author_name, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, body.title, body.content || "", caller.id, caller.name || "", now).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  const discussionCommentsMatch = path.match(/^\/api\/discussions\/([^/]+)\/comments$/);
  if (discussionCommentsMatch && (request.method === "GET" || request.method === "POST")) {
    const thread = await env.DB.prepare("SELECT id FROM discussion_threads WHERE id = ?").bind(discussionCommentsMatch[1]).first();
    if (!thread) return errorResponse("找不到這個討論串。", 404, request);
    if (request.method === "GET") {
      const rows = await env.DB.prepare("SELECT * FROM discussion_comments WHERE thread_id = ? ORDER BY created_at ASC").bind(discussionCommentsMatch[1]).all();
      return jsonResponse({ ok: true, comments: rows.results }, 200, request);
    }
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.content, 5000)) return errorResponse("留言內容格式不正確。", 400, request);
    if (body.authorName != null && (typeof body.authorName !== "string" || body.authorName.length > 100)) return errorResponse("作者名稱格式不正確。", 400, request);
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare("INSERT INTO discussion_comments (id, thread_id, profile_id, author_name, content, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, discussionCommentsMatch[1], caller.id, caller.name || "", body.content, now).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  // ---- 內容刪除（討論串／訊息／提案／留言）----
  // 管理員可刪除任何討論串、訊息、提案與留言（moderation，留審計）；
  // 作者可刪除自己的提案與留言；幹部不另給刪除他人內容的權限。
  const discussionDeleteMatch = path.match(/^\/api\/discussions\/([^/]+)$/);
  if (request.method === "DELETE" && discussionDeleteMatch) {
    const { error, caller } = await requireAdmin(request, env);
    if (error) return error;
    const threadId = decodeURIComponent(discussionDeleteMatch[1]);
    const thread = await env.DB.prepare("SELECT * FROM discussion_threads WHERE id = ?").bind(threadId).first();
    if (!thread) return errorResponse("找不到這個討論串。", 404, request);
    await env.DB.prepare("DELETE FROM discussion_comments WHERE thread_id = ?").bind(threadId).run();
    await env.DB.prepare("DELETE FROM discussion_threads WHERE id = ?").bind(threadId).run();
    await auditLog(env, caller, "discussion.delete", "discussion_thread", threadId,
      { title: thread.title, authorId: thread.author_id });
    return jsonResponse({ ok: true }, 200, request);
  }

  const discussionCommentDeleteMatch = path.match(/^\/api\/discussions\/([^/]+)\/comments\/([^/]+)$/);
  if (request.method === "DELETE" && discussionCommentDeleteMatch) {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const commentId = decodeURIComponent(discussionCommentDeleteMatch[2]);
    const comment = await env.DB.prepare("SELECT * FROM discussion_comments WHERE id = ? AND thread_id = ?")
      .bind(commentId, decodeURIComponent(discussionCommentDeleteMatch[1])).first();
    if (!comment) return errorResponse("找不到這則留言。", 404, request);
    if (caller.role !== "admin" && comment.profile_id !== caller.id) {
      return errorResponse("只有留言作者或管理者可以刪除留言。", 403, request);
    }
    await env.DB.prepare("DELETE FROM discussion_comments WHERE id = ?").bind(commentId).run();
    if (caller.role === "admin") {
      await auditLog(env, caller, "discussion_comment.delete", "discussion_comment", commentId,
        { threadId: comment.thread_id, authorId: comment.profile_id });
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  const ideaDeleteMatch = path.match(/^\/api\/ideas\/([^/]+)$/);
  if (request.method === "DELETE" && ideaDeleteMatch) {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const ideaId = decodeURIComponent(ideaDeleteMatch[1]);
    const idea = await env.DB.prepare("SELECT * FROM ideas WHERE id = ?").bind(ideaId).first();
    if (!idea) return errorResponse("找不到這個提案。", 404, request);
    if (caller.role !== "admin" && idea.author_id !== caller.id) {
      return errorResponse("只有提案作者或管理者可以刪除提案。", 403, request);
    }
    await env.DB.prepare("DELETE FROM idea_comments WHERE idea_id = ?").bind(ideaId).run();
    await env.DB.prepare("DELETE FROM idea_votes WHERE idea_id = ?").bind(ideaId).run();
    await env.DB.prepare("DELETE FROM ideas WHERE id = ?").bind(ideaId).run();
    if (caller.role === "admin") {
      await auditLog(env, caller, "idea.delete", "idea", ideaId,
        { title: idea.title, authorId: idea.author_id });
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  const ideaCommentDeleteMatch = path.match(/^\/api\/ideas\/([^/]+)\/comments\/([^/]+)$/);
  if (request.method === "DELETE" && ideaCommentDeleteMatch) {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const commentId = decodeURIComponent(ideaCommentDeleteMatch[2]);
    const comment = await env.DB.prepare("SELECT * FROM idea_comments WHERE id = ? AND idea_id = ?")
      .bind(commentId, decodeURIComponent(ideaCommentDeleteMatch[1])).first();
    if (!comment) return errorResponse("找不到這則留言。", 404, request);
    if (caller.role !== "admin" && comment.profile_id !== caller.id) {
      return errorResponse("只有留言作者或管理者可以刪除留言。", 403, request);
    }
    await env.DB.prepare("DELETE FROM idea_comments WHERE id = ?").bind(commentId).run();
    if (caller.role === "admin") {
      await auditLog(env, caller, "idea_comment.delete", "idea_comment", commentId,
        { ideaId: comment.idea_id, authorId: comment.profile_id });
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 課程檔案 metadata ----
  if (request.method === "GET" && path === "/api/courses") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const rows = await env.DB.prepare("SELECT * FROM courses ORDER BY created_at DESC").all();
    const courses = [];
    for (const course of rows.results) {
      courses.push({ ...course, ...(await courseFileUrls(env, course, caller.id)) });
    }
    return jsonResponse({ ok: true, courses }, 200, request);
  }

  if (request.method === "POST" && path === "/api/courses") {
    // 前端「新增課程」限幹部，後端同步（避免學員塞任意檔案進課程區）。
    const { error, caller } = await requireModerator(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.title, 200)) return errorResponse("課程標題格式不正確。", 400, request);
    if (body.description != null && (typeof body.description !== "string" || body.description.length > 5000)) return errorResponse("課程說明過長（最多 5000 字）。", 400, request);
    if (body.category != null && (typeof body.category !== "string" || body.category.length > 64)) return errorResponse("課程分類格式不正確。", 400, request);
    if (body.driveFileId != null && (typeof body.driveFileId !== "string" || !/^(srv:[0-9a-f]{32}|[A-Za-z0-9_-]{1,200})$/.test(body.driveFileId))) return errorResponse("檔案編號格式不正確。", 400, request);
    if (body.fileName != null && (typeof body.fileName !== "string" || body.fileName.length > 500)) return errorResponse("檔案名稱過長。", 400, request);
    if (body.fileType != null && (typeof body.fileType !== "string" || body.fileType.length > 200)) return errorResponse("檔案類型格式不正確。", 400, request);
    if (body.fileSize != null && (!Number.isInteger(Number(body.fileSize)) || Number(body.fileSize) < 0)) return errorResponse("檔案大小格式不正確。", 400, request);
    if (body.durationMinutes != null && (!Number.isInteger(Number(body.durationMinutes)) || Number(body.durationMinutes) < 0)) return errorResponse("課程長度格式不正確。", 400, request);
    // srv: 參照須為已 finalize 的檔案（幹部可引用任何 ready 檔共享為教材；
    // pending/不存在一律 404，不把未完成上傳掛上課程）。
    if (typeof body.driveFileId === "string" && body.driveFileId.startsWith("srv:")
        && !(await canAttachServerFile(env, caller, body.driveFileId.slice(4)))) {
      return errorResponse("找不到這個檔案。", 404, request);
    }
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare(
      "INSERT INTO courses (id, title, description, category, drive_file_id, file_name, file_type, file_size, duration_minutes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, body.title, body.description || "", body.category || "", body.driveFileId || null, body.fileName || null, body.fileType || null, body.fileSize != null ? Number(body.fileSize) : null, body.durationMinutes != null ? Number(body.durationMinutes) : null, caller.id, now).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  const courseMatch = path.match(/^\/api\/courses\/([^/]+)$/);
  if (request.method === "DELETE" && courseMatch) {
    const { error, caller: courseCaller } = await requireModerator(request, env);
    if (error) return error;
    const course = await env.DB.prepare("SELECT id, title, drive_file_id FROM courses WHERE id = ?").bind(courseMatch[1]).first();
    if (!course) return errorResponse("找不到這門課程。", 404, request);
    await env.DB.prepare("DELETE FROM courses WHERE id = ?").bind(courseMatch[1]).run();
    await auditLog(env, courseCaller, "course.delete", "course", course.id,
      { title: course.title });
    // 附帶的校內檔案盡力刪除（伺服器離線或失敗不影響課程刪除結果）；
    // 刪除成功另留 file.delete 審計（與檔案刪除端點同一 action）。
    if (course.drive_file_id && String(course.drive_file_id).startsWith("srv:")) {
      const fileId = String(course.drive_file_id).slice(4);
      try {
        // 私人檔不隨課程刪除（僅本人/admin 經檔案端點刪）；其餘照舊盡力刪。
        const attached = await getServerFile(env, fileId);
        if (!isPersonalFile(attached) && (await deleteServerFile(env, fileId, courseCaller.id))) {
          await auditLog(env, courseCaller, "file.delete", "server_file", fileId,
            { via: "course-delete", courseId: course.id });
        }
      } catch { /* 忽略 */ }
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 校內伺服器佇列（HMAC 簽章；伺服器主動領工作，無公網 IP 也能運作） ----
  if (request.method === "POST" && (path === "/api/server/heartbeat" || path === "/api/server/poll" || path === "/api/server/result")) {
    const rawBody = await request.text();
    const verified = await verifyServerSignature(env, request, rawBody);
    if (!verified.ok) return jsonResponse({ ok: false, error: verified.error }, verified.status, request);
    let body = {};
    try { body = rawBody ? JSON.parse(rawBody) : {}; } catch { return errorResponse("內容格式不正確。", 400, request); }
    try {
      if (path === "/api/server/heartbeat") return jsonResponse(await handleServerHeartbeat(env, body), 200, request);
      if (path === "/api/server/poll") return jsonResponse(await handleServerPoll(env, body), 200, request);
      const result = await handleServerResult(env, body);
      return jsonResponse(result, result.status || 200, request);
    } catch {
      return errorResponse("伺服器佇列暫時無法使用。", 500, request);
    }
  }

  // 校內伺服器狀態（登入者可看是否在線；不露 tunnel 網址細節給一般學員以外資訊）。
  if (request.method === "GET" && path === "/api/server/status") {
    const { error } = await requireCaller(request, env);
    if (error) return error;
    const state = await readServerState(env);
    return jsonResponse({
      ok: true, configured: state.configured, online: state.online,
      capabilities: state.capabilities, storage: state.storage,
      lastSeenAt: state.lastSeenAt,
    }, 200, request);
  }

  // ---- 校內檔案上傳：建立 session（瀏覽器分段直傳 tunnel，支援數 GB 影片） ----
  if (request.method === "POST" && path === "/api/files/upload-session") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.fileName, 500)) return errorResponse("檔案名稱格式不正確（最多 500 字）。", 400, request);
    // scope 省略 = 隊伍檔（既有前端行為不變）；'personal' = 私人檔；
    // 其他值一律 400，不猜測、不降級。
    const scope = body.scope == null ? "team" : body.scope;
    if (scope !== "team" && scope !== "personal") return errorResponse("檔案範圍格式不正確。", 400, request);
    const isPersonal = scope === "personal";
    const folderCheck = validatePersonalFolder(body.folder);
    if (!folderCheck.ok) return errorResponse("分類名稱格式不正確（最多 60 字，不可含 / 或 \\）。", 400, request);
    // 分類僅私人檔儲存；隊伍檔忽略 folder（驗證仍做，避免前端誤傳被吞）。
    const folder = isPersonal ? folderCheck.folder : null;
    const fileType = body.fileType == null || body.fileType === "" ? "application/octet-stream" : body.fileType;
    if (typeof fileType !== "string" || fileType.length > 200 || !/^[\w.+-]+\/[\w.+-]+$/.test(fileType)) return errorResponse("檔案類型格式不正確。", 400, request);
    if (isDangerousFile(body.fileName, fileType) || (isPersonal && isExecutableFile(body.fileName))) {
      return errorResponse("不支援這種檔案類型，請改上傳影片、圖片、文件或壓縮檔。", 400, request);
    }
    if (!Number.isInteger(body.fileSize) || body.fileSize <= 0) return errorResponse("檔案大小格式不正確。", 400, request);
    if (isPersonal && body.fileSize > PERSONAL_FILE_MAX_BYTES) return errorResponse("檔案太大，個人檔案單一檔案上限為 1 GB。", 400, request);
    if (body.fileSize > FILE_UPLOAD_MAX_BYTES) return errorResponse("檔案太大，單一檔案上限為 20 GB。", 400, request);
    const state = await readServerState(env);
    if (!state.online || !state.tunnelUrl) {
      return jsonResponse({ ok: false, error: "server_offline", message: "校內伺服器目前離線，上傳暫時不可用，請稍後再試。" }, 503, request);
    }
    if (state.storage && Number.isFinite(state.storage.quotaBytes) && Number.isFinite(state.storage.usedBytes)
        && state.storage.usedBytes + body.fileSize > state.storage.quotaBytes) {
      return errorResponse("校內伺服器儲存空間不足，請聯絡管理者清理或擴充配額。", 507, request);
    }
    if (isPersonal) {
      // 配額檢查（ready + 未過期 pending + 新檔 ≤ 配額）。
      // 0031 未套用時查詢 throw → fail-closed 503，絕不降級成隊伍檔。
      let quota;
      let usageBytes;
      try {
        quota = await personalQuotaFor(env, caller.id);
        usageBytes = await personalUsageBytes(env, caller.id);
      } catch {
        return personalFilesUnavailable(request);
      }
      if (usageBytes + body.fileSize > quota.quotaBytes) {
        return errorResponse("個人檔案空間不足，請先刪除不需要的檔案，或聯絡管理者調整配額。", 507, request);
      }
    }
    if (!(await checkUploadSessionRate(env, caller.id))) {
      return errorResponse("上傳次數太頻繁，請稍後再試。", 429, request);
    }
    const fileId = newServerFileId();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + FILE_UPLOAD_TOKEN_TTL_SEC * 1000);
    // 先預留目錄列綁定 owner（pending），finalize 只能由預留者完成，
    // 防他人搶先登記/冒領 fileId。預留失敗 fail-closed 不簽 token。
    try {
      await env.DB.prepare(
        "INSERT INTO server_files (id, name, type, size, owner_id, status, expires_at, created_at, scope, folder, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)"
      ).bind(fileId, body.fileName, fileType, body.fileSize, caller.id,
        expiresAt.toISOString(), now.toISOString(), scope, folder, now.toISOString()).run();
    } catch {
      if (isPersonal) {
        // 私人檔預留失敗（多半 0031 未套用）fail-closed 503，
        // 不走舊欄位降級——降級會把私人檔寫成隊伍檔外洩給幹部。
        return personalFilesUnavailable(request);
      }
      // 0026/0031 未套用環境的隊伍檔降級：先試 0026 欄位，再試最舊欄位
      // 預留 owner（status 視為 ready，finalize 授權不變）；皆失敗 → 503。
      try {
        await env.DB.prepare(
          "INSERT INTO server_files (id, name, type, size, owner_id, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)"
        ).bind(fileId, body.fileName, fileType, body.fileSize, caller.id,
          expiresAt.toISOString(), now.toISOString()).run();
      } catch {
        try {
          await env.DB.prepare(
            "INSERT INTO server_files (id, name, type, size, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?)"
          ).bind(fileId, body.fileName, fileType, body.fileSize, caller.id, now.toISOString()).run();
        } catch {
          return jsonResponse({ ok: false, error: "file_catalog_unavailable", message: "檔案目錄暫時無法使用，上傳請稍後再試。" }, 503, request);
        }
      }
    }
    const token = await signFileToken(env, {
      fileId, op: "upload", uid: caller.id,
      name: body.fileName, size: body.fileSize, type: fileType,
      exp: Math.floor(expiresAt.getTime() / 1000),
    });
    return jsonResponse({
      ok: true, fileId, token, scope, folder,
      uploadBaseUrl: `${state.tunnelUrl}/files/${fileId}`,
      chunkSize: 8 * 1024 * 1024,
      tokenExpiresAt: expiresAt.toISOString(),
    }, 200, request);
  }

  // 上傳完成登記：僅預留者（owner）可 finalize 自己 pending 的檔案；
  // 不存在/他人/已過期預留一律 404 不洩漏。metadata 以預留列為準，
  // 不接受 finalize body 改名/改型別（防 content-type 偽裝）。
  // 已 ready 且為本人者重複 finalize 冪等回 200（前端重試安全）。
  if (request.method === "POST" && path === "/api/files/finalize") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || typeof body.fileId !== "string" || !/^[0-9a-f]{32}$/.test(body.fileId)) return errorResponse("檔案編號格式不正確。", 400, request);
    const row = await getServerFile(env, body.fileId);
    if (!row || !row.owner_id || row.owner_id !== caller.id) {
      return errorResponse("找不到這個檔案。", 404, request);
    }
    if (row.status === "pending") {
      if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) {
        return errorResponse("找不到這個檔案。", 404, request);
      }
      const now = new Date().toISOString();
      let updated = false;
      try {
        const res = await env.DB.prepare(
          "UPDATE server_files SET status = 'ready', finalized_at = ?, expires_at = NULL WHERE id = ? AND owner_id = ? AND status = 'pending'"
        ).bind(now, body.fileId, caller.id).run();
        updated = !!(res.meta && res.meta.changes > 0);
      } catch { updated = false; }
      if (!updated) {
        // 併發下已被本人 finalize（ready）視為冪等成功，否則 404。
        const again = await getServerFile(env, body.fileId);
        if (!again || again.owner_id !== caller.id || !serverFileReady(again)) {
          return errorResponse("找不到這個檔案。", 404, request);
        }
      }
    }
    const name = row.name || "uploaded-file";
    const type = row.type || null;
    const size = row.size != null ? row.size : null;
    const url = await signedServerFileUrl(env, body.fileId, name, type, caller.id);
    return jsonResponse({
      ok: true, id: `srv:${body.fileId}`, fileId: body.fileId, name, mimeType: type, size,
      scope: row.scope || "team", folder: row.folder || null,
      webViewLink: url, downloadUrl: url, previewUrl: url,
    }, 200, request);
  }

  // 簽發下載連結（srv: 校內檔案先驗擁有者/幹部/課程共享/舊檔本人引用，
  // 未授權與不存在同回 404；授權通過但伺服器離線才回 503。
  // 舊 Drive id 回唯讀連結並標示待遷移，存取由 Google 共享設定決定）。
  if (request.method === "POST" && path === "/api/files/sign") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    const ref = body && typeof body.fileRef === "string" ? body.fileRef : "";
    if (ref.startsWith("srv:") && /^[0-9a-f]{32}$/.test(ref.slice(4))) {
      const fileId = ref.slice(4);
      const auth = await authorizeServerFileDownload(env, caller, fileId);
      if (!auth) return errorResponse("找不到這個檔案。", 404, request);
      // name/type 以目錄列為準，不接受請求端指定（防偽裝型別/檔名）。
      const url = await signedServerFileUrl(env, fileId, auth.row.name, auth.row.type, caller.id);
      if (!url) return jsonResponse({ ok: false, error: "server_offline", message: "校內伺服器目前離線，檔案暫時無法開啟，請稍後再試。" }, 503, request);
      return jsonResponse({
        ok: true, url, pendingMigration: false,
        expiresAt: new Date(Date.now() + FILE_TOKEN_TTL_SEC * 1000).toISOString(),
      }, 200, request);
    }
    const driveMatch = ref.match(/drive\.google\.com\/(?:file\/d\/|.*[?&]id=)([A-Za-z0-9_-]{10,200})/)
      || (/^[A-Za-z0-9_-]{10,200}$/.test(ref) ? [null, ref] : null);
    if (driveMatch) {
      const id = encodeURIComponent(driveMatch[1]);
      return jsonResponse({
        ok: true, pendingMigration: true,
        url: `https://drive.google.com/file/d/${id}/view`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
      }, 200, request);
    }
    return errorResponse("檔案參照格式不正確。", 400, request);
  }

  const fileDeleteMatch = path.match(/^\/api\/files\/([^/]+)$/);
  if (request.method === "DELETE" && fileDeleteMatch) {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const ref = decodeURIComponent(fileDeleteMatch[1]);
    const fileId = ref.startsWith("srv:") ? ref.slice(4) : ref;
    if (!/^[0-9a-f]{32}$/.test(fileId)) return errorResponse("檔案編號格式不正確。", 400, request);
    // 僅擁有者或 admin/officer 可刪；不存在/未授權同回 404 不洩漏存在性。
    const auth = await authorizeServerFileDelete(env, caller, fileId);
    if (!auth) return errorResponse("找不到這個檔案。", 404, request);
    const deleted = await deleteServerFile(env, fileId, caller.id);
    if (!deleted) return jsonResponse({ ok: false, error: "server_offline", message: "校內伺服器目前離線，檔案刪除稍後再試。" }, 503, request);
    await auditLog(env, caller, "file.delete", "server_file", fileId, {
      ownerId: auth.row.owner_id || null, name: auth.row.name || null,
      size: auth.row.size != null ? auth.row.size : null, via: auth.via,
    });
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 個人檔案區（2026-12-23，migration 0031）----
  // 清單：預設看自己的私人檔；管理者可加 ?ownerId= 看他人（回 owner）。
  // 非管理者指定他人一律 404，不洩漏他人檔案區是否存在。
  // usageBytes 含未過期 pending 預留（與配額檢查同口徑），files 僅 ready。
  if (request.method === "GET" && path === "/api/personal-files") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const ownerIdParam = url.searchParams.get("ownerId");
    let owner = { id: caller.id, name: caller.name };
    if (ownerIdParam && ownerIdParam !== caller.id) {
      if (caller.role !== "admin") return errorResponse("找不到這個檔案區。", 404, request);
      const target = await getProfile(env, ownerIdParam);
      if (!target) return errorResponse("找不到這個檔案區。", 404, request);
      owner = { id: target.id, name: target.name };
    }
    let rows;
    let quota;
    let usageBytes;
    try {
      rows = await env.DB.prepare(
        `SELECT * FROM server_files
         WHERE owner_id = ? AND scope = 'personal' AND status = 'ready'
         ORDER BY created_at DESC`
      ).bind(owner.id).all();
      quota = await personalQuotaFor(env, owner.id);
      usageBytes = await personalUsageBytes(env, owner.id);
    } catch {
      return personalFilesUnavailable(request);
    }
    const files = rows.results.map(personalFileView);
    const folders = [...new Set(files.map((f) => f.folder).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "zh-Hant"));
    const state = await readServerState(env);
    return jsonResponse({
      ok: true, owner, files, folders, usageBytes,
      quotaBytes: quota.quotaBytes, defaultQuotaBytes: quota.defaultQuotaBytes,
      hasCustomQuota: quota.hasCustomQuota,
      serverOnline: state.online, maxFileBytes: PERSONAL_FILE_MAX_BYTES,
    }, 200, request);
  }

  // 改名/改分類：僅本人或管理者，且僅私人 ready 檔；其餘一律 404
  // （含隊伍檔、pending、他人私人檔，幹部亦同）。folder 空字串/null=未分類。
  const personalFileMatch = path.match(/^\/api\/personal-files\/([^/]+)$/);
  if (request.method === "PATCH" && personalFileMatch) {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const ref = decodeURIComponent(personalFileMatch[1]);
    const fileId = ref.startsWith("srv:") ? ref.slice(4) : ref;
    if (!/^[0-9a-f]{32}$/.test(fileId)) return errorResponse("檔案編號格式不正確。", 400, request);
    const body = await readJson(request);
    if (!isJsonObject(body)
        || (!Object.prototype.hasOwnProperty.call(body, "name")
          && !Object.prototype.hasOwnProperty.call(body, "folder"))) {
      return errorResponse("請提供要修改的檔案名稱或分類。", 400, request);
    }
    let nextName;
    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const nameCheck = validatePersonalFileName(body.name);
      if (!nameCheck.ok) return errorResponse(nameCheck.error, 400, request);
      nextName = nameCheck.name;
    }
    let nextFolder;
    let folderProvided = false;
    if (Object.prototype.hasOwnProperty.call(body, "folder")) {
      const folderCheck = validatePersonalFolder(body.folder);
      if (!folderCheck.ok) return errorResponse("分類名稱格式不正確（最多 60 字，不可含 / 或 \\）。", 400, request);
      nextFolder = folderCheck.folder;
      folderProvided = true;
    }
    const row = await getServerFile(env, fileId);
    if (!row || !isPersonalFile(row) || !serverFileReady(row)
        || (row.owner_id !== caller.id && caller.role !== "admin")) {
      return errorResponse("找不到這個檔案。", 404, request);
    }
    const now = new Date().toISOString();
    const sets = ["updated_at = ?"];
    const binds = [now];
    if (nextName !== undefined) { sets.push("name = ?"); binds.push(nextName); }
    if (folderProvided) { sets.push("folder = ?"); binds.push(nextFolder); }
    binds.push(fileId);
    try {
      await env.DB.prepare(
        `UPDATE server_files SET ${sets.join(", ")} WHERE id = ? AND scope = 'personal'`
      ).bind(...binds).run();
    } catch {
      return personalFilesUnavailable(request);
    }
    const updated = await getServerFile(env, fileId);
    await auditLog(env, caller, "personal_file.update", "server_file", fileId, {
      ownerId: row.owner_id || null,
      ...(nextName !== undefined ? { name: nextName } : {}),
      ...(folderProvided ? { folder: nextFolder } : {}),
    });
    return jsonResponse({ ok: true, file: personalFileView(updated || row) }, 200, request);
  }

  // 管理員總覽：每位成員的私人檔用量/檔數/有效配額（幹部不可看）。
  // role 合併 profiles.role 與幹部身分（admin/officer/student）。
  // usageBytes/fileCount 含未過期 pending 預留，與配額口徑一致。
  if (request.method === "GET" && path === "/api/admin/personal-files") {
    const { error } = await requireAdmin(request, env);
    if (error) return error;
    let rows;
    let defaultQuotaBytes;
    try {
      defaultQuotaBytes = await personalDefaultQuotaBytes(env);
      rows = await env.DB.prepare(
        `SELECT p.id, p.name, p.role, tm.team_role,
                COALESCE(u.usage_bytes, 0) AS usage_bytes,
                COALESCE(u.file_count, 0) AS file_count,
                q.quota_bytes AS custom_quota_bytes
         FROM profiles p
         LEFT JOIN team_members tm ON tm.profile_id = p.id
         LEFT JOIN personal_file_quotas q ON q.profile_id = p.id
         LEFT JOIN (
           SELECT owner_id, SUM(size) AS usage_bytes, COUNT(*) AS file_count
           FROM server_files
           WHERE scope = 'personal'
             AND (status = 'ready' OR (status = 'pending'
               AND (expires_at IS NULL OR expires_at > ?)))
           GROUP BY owner_id
         ) u ON u.owner_id = p.id
         ORDER BY usage_bytes DESC, p.name ASC`
      ).bind(new Date().toISOString()).all();
    } catch {
      return personalFilesUnavailable(request);
    }
    return jsonResponse({
      ok: true, defaultQuotaBytes,
      users: rows.results.map((r) => ({
        id: r.id, name: r.name,
        role: r.role === "admin" ? "admin" : (r.team_role === "officer" ? "officer" : r.role),
        usageBytes: r.usage_bytes || 0,
        fileCount: r.file_count || 0,
        quotaBytes: r.custom_quota_bytes != null ? r.custom_quota_bytes : defaultQuotaBytes,
        hasCustomQuota: r.custom_quota_bytes != null,
      })),
    }, 200, request);
  }

  // 管理員改配額：profileId=null 改預設（app_settings），
  // 否則 upsert 該成員的個別配額。quotaBytes 0–100 GB 整數。
  if (request.method === "PATCH" && path === "/api/admin/personal-files/quota") {
    const { error, caller } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!isJsonObject(body)
        || !Object.prototype.hasOwnProperty.call(body, "profileId")
        || !Number.isInteger(body.quotaBytes)
        || body.quotaBytes < 0 || body.quotaBytes > PERSONAL_QUOTA_MAX_BYTES) {
      return errorResponse("配額格式不正確（0 到 100 GB 的整數位元組）。", 400, request);
    }
    const now = new Date().toISOString();
    if (body.profileId === null) {
      try {
        await env.DB.prepare(
          "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
        ).bind(PERSONAL_DEFAULT_QUOTA_KEY, String(body.quotaBytes), now).run();
      } catch {
        return personalFilesUnavailable(request);
      }
      await auditLog(env, caller, "personal_file.quota_update", "app_settings", null, {
        profileId: null, quotaBytes: body.quotaBytes,
      });
      return jsonResponse({
        ok: true, profileId: null, quotaBytes: body.quotaBytes,
        defaultQuotaBytes: body.quotaBytes,
      }, 200, request);
    }
    if (typeof body.profileId !== "string" || !body.profileId) {
      return errorResponse("成員編號格式不正確。", 400, request);
    }
    const target = await getProfile(env, body.profileId);
    if (!target) return errorResponse("找不到這位成員。", 404, request);
    try {
      await env.DB.prepare(
        `INSERT INTO personal_file_quotas (profile_id, quota_bytes, updated_by, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(profile_id) DO UPDATE SET
           quota_bytes = excluded.quota_bytes,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      ).bind(body.profileId, body.quotaBytes, caller.id, now).run();
    } catch {
      return personalFilesUnavailable(request);
    }
    await auditLog(env, caller, "personal_file.quota_update", "profile", body.profileId, {
      profileId: body.profileId, quotaBytes: body.quotaBytes,
    });
    return jsonResponse({
      ok: true, profileId: body.profileId, quotaBytes: body.quotaBytes,
      hasCustomQuota: true, defaultQuotaBytes: await personalDefaultQuotaBytes(env),
    }, 200, request);
  }

  // ---- Drive 既有檔案遷移（幹部）：盤點 + 派工作給校內伺服器搬檔 ----
  if (request.method === "GET" && path === "/api/admin/drive-migration") {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const refs = await listLegacyDriveRefs(env);
    const state = await readServerState(env);
    return jsonResponse({ ok: true, pending: refs, pendingCount: refs.length, serverOnline: state.online }, 200, request);
  }
  if (request.method === "POST" && path === "/api/admin/drive-migration/start") {
    const { error, caller } = await requireModerator(request, env);
    if (error) return error;
    const state = await readServerState(env);
    if (!state.online) return jsonResponse({ ok: false, error: "server_offline", message: "校內伺服器離線，遷移需伺服器在線時執行。" }, 503, request);
    const refs = await listLegacyDriveRefs(env);
    let queued = 0;
    for (const ref of refs.slice(0, 50)) {
      const jobId = await enqueueServerJob(env, "migrate-drive", {
        driveFileId: ref.driveFileId, newFileId: newServerFileId(),
        name: ref.name || "migrated-file", type: ref.type || null,
      }); // 只派工不等結果（大檔搬移耗時），完成後由 result 套用連結更新
      if (jobId) queued++;
    }
    await auditLog(env, caller, "drive_migration.start", "server", null, { queued });
    return jsonResponse({ ok: true, queued, pendingCount: refs.length }, 200, request);
  }

  // ---- 隊伍作業 ----
  if (request.method === "GET" && path === "/api/team/assignments") {
    const rows = await env.DB.prepare("SELECT * FROM team_assignments ORDER BY created_at DESC").all();
    return jsonResponse({ ok: true, assignments: rows.results }, 200, request);
  }

  if (request.method === "POST" && path === "/api/team/assignments") {
    const { error, caller } = await requireModerator(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.title, 200)) return errorResponse("作業標題格式不正確。", 400, request);
    if (body.description != null && (typeof body.description !== "string" || body.description.length > 5000)) return errorResponse("作業說明過長（最多 5000 字）。", 400, request);
    if (body.dueDate != null && (typeof body.dueDate !== "string" || body.dueDate.length > 128)) return errorResponse("截止日期格式不正確。", 400, request);
    for (const key of ["allowGithub", "allowImage", "allowText"]) {
      if (body[key] != null && typeof body[key] !== "boolean") return errorResponse("繳交方式格式不正確。", 400, request);
    }
    const now = new Date().toISOString();
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare(
      "INSERT INTO team_assignments (id, title, description, due_date, allow_github, allow_image, allow_text, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, body.title, body.description || "", body.dueDate || null, body.allowGithub === false ? 0 : 1, body.allowImage === false ? 0 : 1, body.allowText === false ? 0 : 1, caller.id, now).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  if (request.method === "GET" && path === "/api/team/submissions") {
    const { caller } = await requireCaller(request, env);
    const canSeeAll = caller.role === "admin" || (await isOfficer(env, caller.id));
    const assignmentId = url.searchParams.get("assignmentId");
    const profileId = canSeeAll ? url.searchParams.get("profileId") : caller.id;
    let rows;
    if (assignmentId && canSeeAll) {
      rows = await env.DB.prepare("SELECT * FROM team_submissions WHERE assignment_id = ? ORDER BY submitted_at DESC").bind(assignmentId).all();
    } else if (assignmentId) {
      rows = await env.DB.prepare("SELECT * FROM team_submissions WHERE assignment_id = ? AND profile_id = ? ORDER BY submitted_at DESC").bind(assignmentId, caller.id).all();
    } else if (profileId) {
      rows = await env.DB.prepare("SELECT * FROM team_submissions WHERE profile_id = ? ORDER BY submitted_at DESC").bind(profileId).all();
    } else {
      rows = await env.DB.prepare("SELECT * FROM team_submissions ORDER BY submitted_at DESC").all();
    }
    return jsonResponse({ ok: true, submissions: rows.results.map((s) => ({ ...s, github_meta: parseJsonText(s.github_meta, null), drive_images: parseJsonText(s.drive_images, null) })) }, 200, request);
  }

  if (request.method === "POST" && path === "/api/team/submissions") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.assignmentId, 128) || !isNonEmptyString(body.profileId, 128)) return errorResponse("缺少作業或帳號。", 400, request);
    if (body.githubUrl != null && body.githubUrl !== "" && !isHttpsUrl(body.githubUrl, 1000)) return errorResponse("繳交連結格式不正確（限 https 連結）。", 400, request);
    if (body.githubBranch != null && (typeof body.githubBranch !== "string" || body.githubBranch.length > 200)) return errorResponse("分支名稱格式不正確。", 400, request);
    if (body.githubMeta != null && !isJsonObject(body.githubMeta)) return errorResponse("繳交資料格式不正確。", 400, request);
    if (jsonTooLarge(body.githubMeta, 20000)) return errorResponse("繳交資料過大（上限約 20KB）。", 400, request);
    if (body.driveImages != null && !isJsonObject(body.driveImages)) return errorResponse("繳交圖片格式不正確。", 400, request);
    if (jsonTooLarge(body.driveImages, 20000)) return errorResponse("繳交圖片資料過大（上限約 20KB）。", 400, request);
    if (body.driveImages != null && Object.values(body.driveImages).some(
      (v) => v != null && v !== "" && !(typeof v === "string" && (/^(srv:[0-9a-f]{32}|[A-Za-z0-9_-]{10,200})$/.test(v) || isHttpsUrl(v, 1000)))
    )) return errorResponse("繳交圖片格式不正確。", 400, request);
    if (body.textContent != null && (typeof body.textContent !== "string" || body.textContent.length > 20000)) return errorResponse("文字繳交過長（最多 20000 字）。", 400, request);
    // 繳交一律本人（幹部只檢視/回饋，不可代繳或覆寫他人繳交）。
    if (caller.id !== body.profileId) {
      return errorResponse("只能為自己繳交作業。", 403, request);
    }
    // srv: 圖片參照須為本人擁有（或幹部管理）的 ready 檔案，
    // 防引用他人 fileId 後反向取得下載授權；未授權同回 404。
    if (body.driveImages != null) {
      for (const v of Object.values(body.driveImages)) {
        if (typeof v === "string" && v.startsWith("srv:")
            && !(await canAttachServerFile(env, caller, v.slice(4)))) {
          return errorResponse("找不到這個檔案。", 404, request);
        }
      }
    }
    const assignment = await env.DB.prepare("SELECT id FROM team_assignments WHERE id = ?").bind(body.assignmentId).first();
    if (!assignment) return errorResponse("找不到這份作業。", 404, request);
    const author = await getProfile(env, body.profileId);
    if (!author) return errorResponse("找不到這個帳號。", 404, request);
    const now = new Date().toISOString();
    // 同一人同一份作業已有繳交時更新該筆（沿用 B 的行為），否則新增。
    const existing = await env.DB.prepare("SELECT id FROM team_submissions WHERE assignment_id = ? AND profile_id = ?").bind(body.assignmentId, body.profileId).first();
    if (existing) {
      await env.DB.prepare(
        "UPDATE team_submissions SET github_url = ?, github_branch = ?, github_meta = ?, drive_images = ?, text_content = ?, submitted_at = ? WHERE id = ?"
      ).bind(
        body.githubUrl ?? null, body.githubBranch ?? null,
        body.githubMeta !== undefined ? JSON.stringify(body.githubMeta) : null,
        body.driveImages !== undefined ? JSON.stringify(body.driveImages) : null,
        body.textContent ?? null, now, existing.id
      ).run();
      return jsonResponse({ ok: true, id: existing.id }, 200, request);
    }
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare(
      "INSERT INTO team_submissions (id, assignment_id, profile_id, github_url, github_branch, github_meta, drive_images, text_content, officer_feedback, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)"
    ).bind(
      id, body.assignmentId, body.profileId, body.githubUrl ?? null, body.githubBranch ?? null,
      body.githubMeta !== undefined ? JSON.stringify(body.githubMeta) : null,
      body.driveImages !== undefined ? JSON.stringify(body.driveImages) : null,
      body.textContent ?? null, now
    ).run();
    return jsonResponse({ ok: true, id }, 201, request);
  }

  const teamFeedbackMatch = path.match(/^\/api\/team\/submissions\/([^/]+)\/feedback$/);
  if (request.method === "POST" && teamFeedbackMatch) {
    const { caller: feedbackCaller, error } = await requireModerator(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || typeof body.feedback !== "string" || body.feedback.length > 5000) return errorResponse("回饋內容格式不正確。", 400, request);
    const target = await env.DB.prepare("SELECT id, profile_id FROM team_submissions WHERE id = ?").bind(teamFeedbackMatch[1]).first();
    if (!target) return errorResponse("找不到這筆繳交。", 404, request);
    if (target.profile_id === feedbackCaller.id) return errorResponse("不能回饋自己的繳交，請由其他幹部或管理者回饋。", 403, request);
    await env.DB.prepare("UPDATE team_submissions SET officer_feedback = ? WHERE id = ?").bind(body.feedback, teamFeedbackMatch[1]).run();
    await auditLog(env, feedbackCaller, "assignment.feedback", "team_submission", teamFeedbackMatch[1], {});
    await notifyProfiles(env, [target.profile_id], {
      kind: "assignment_feedback", title: "📝 隊伍作業有新回饋",
      body: String(body.feedback).slice(0, 500), url: "/assignments",
    });
    return jsonResponse({ ok: true }, 200, request);
  }

  // 隊伍作業與繳交刪除：僅管理員，連同繳交與截止提醒紀錄，留審計。
  const teamAssignmentDeleteMatch = path.match(/^\/api\/team\/assignments\/([^/]+)$/);
  if (request.method === "DELETE" && teamAssignmentDeleteMatch) {
    const { error, caller } = await requireAdmin(request, env);
    if (error) return error;
    const assignmentId = decodeURIComponent(teamAssignmentDeleteMatch[1]);
    const assignment = await env.DB.prepare("SELECT * FROM team_assignments WHERE id = ?").bind(assignmentId).first();
    if (!assignment) return errorResponse("找不到這份作業。", 404, request);
    await env.DB.prepare("DELETE FROM team_submissions WHERE assignment_id = ?").bind(assignmentId).run();
    await env.DB.prepare("DELETE FROM assignment_reminders WHERE assignment_kind = 'team' AND assignment_id = ?").bind(assignmentId).run();
    await env.DB.prepare("DELETE FROM team_assignments WHERE id = ?").bind(assignmentId).run();
    await auditLog(env, caller, "team_assignment.delete", "team_assignment", assignmentId,
      { title: assignment.title, createdBy: assignment.created_by });
    return jsonResponse({ ok: true }, 200, request);
  }

  const teamSubmissionDeleteMatch = path.match(/^\/api\/team\/submissions\/([^/]+)$/);
  if (request.method === "DELETE" && teamSubmissionDeleteMatch) {
    const { error, caller } = await requireAdmin(request, env);
    if (error) return error;
    const submissionId = decodeURIComponent(teamSubmissionDeleteMatch[1]);
    const submission = await env.DB.prepare("SELECT id, assignment_id, profile_id FROM team_submissions WHERE id = ?").bind(submissionId).first();
    if (!submission) return errorResponse("找不到這筆繳交。", 404, request);
    await env.DB.prepare("DELETE FROM team_submissions WHERE id = ?").bind(submissionId).run();
    await auditLog(env, caller, "team_submission.delete", "team_submission", submissionId,
      { assignmentId: submission.assignment_id, authorId: submission.profile_id });
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 推播 ----
  if (request.method === "GET" && path === "/api/push/public-key") {
    return jsonResponse({ ok: true, publicKey: env.VAPID_PUBLIC_KEY || null }, 200, request);
  }

  if (request.method === "POST" && path === "/api/push/subscriptions") {
    const { error, caller } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.profileId, 128) || !isNonEmptyString(body.endpoint, 1000) || !isNonEmptyString(body.p256dh, 500) || !isNonEmptyString(body.auth, 500)) {
      return errorResponse("訂閱資料格式不正確。", 400, request);
    }
    if (!isValidPushEndpoint(body.endpoint) || !isValidPushKeys(body.p256dh, body.auth)) {
      return errorResponse("訂閱資料格式不正確。", 400, request);
    }
    if (caller.id !== body.profileId) return errorResponse("只能為自己建立推播訂閱。", 403, request);
    const target = await getProfile(env, body.profileId);
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    // 每人訂閱數上限，避免灌入大量 endpoint 放大每次推播的對外請求。
    const subCount = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM push_subscriptions WHERE profile_id = ?").bind(body.profileId).first();
    const already = await env.DB.prepare(
      "SELECT 1 AS x FROM push_subscriptions WHERE profile_id = ? AND endpoint = ?"
    ).bind(body.profileId, body.endpoint).first();
    if (!already && subCount && subCount.n >= 10) {
      return errorResponse("推播訂閱裝置數已達上限，請先在舊裝置取消訂閱。", 429, request);
    }
    await env.DB.prepare(
      "INSERT INTO push_subscriptions (profile_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(profile_id, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at"
    ).bind(body.profileId, body.endpoint, body.p256dh, body.auth, new Date().toISOString()).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  if (request.method === "DELETE" && path === "/api/push/subscriptions") {
    const body = await readJson(request);
    const profileId = (body && body.profileId) || url.searchParams.get("profileId");
    const endpoint = (body && body.endpoint) || url.searchParams.get("endpoint");
    if (!isNonEmptyString(profileId, 128) || !isNonEmptyString(endpoint, 1000)) return errorResponse("缺少訂閱資料。", 400, request);
    const { caller, error: authError } = await requireCaller(request, env);
    if (authError) return authError;
    if (caller.id !== profileId) return errorResponse("只能刪除自己的推播訂閱。", 403, request);
    await env.DB.prepare("DELETE FROM push_subscriptions WHERE profile_id = ? AND endpoint = ?").bind(profileId, endpoint).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  if (request.method === "POST" && path === "/api/push/send") {
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.title, 200)) return errorResponse("缺少通知標題。", 400, request);
    if (body.body != null && (typeof body.body !== "string" || body.body.length > 2000)) return errorResponse("通知內文過長（最多 2000 字）。", 400, request);
    if (body.url != null && (typeof body.url !== "string" || body.url.length > 1000)) return errorResponse("通知連結格式不正確。", 400, request);
    // 推播連結限站內路徑或 https（管理者發外部說明連結為既有功能；
    // SW 點擊時只導向站內，外部連結僅出現在 Discord 同步訊息）。
    if (body.url) {
      const u = body.url.trim();
      const okUrl = (u.startsWith("/") && !u.startsWith("//")) || isHttpsUrl(u, 1000);
      if (!okUrl) return errorResponse("通知連結格式不正確（限站內路徑或 https 連結）。", 400, request);
    }
    // 管理者（Bearer token）或機器人（x-bot-secret）可發送。
    // 保留呼叫者身分：只有網站管理者發的通知才同步到 Discord，
    // bot-secret 呼叫多半源自 Discord 公告本身，同步回去會重複發。
    let callerType = isBot(request, env) ? "bot" : null;
    let pushCaller = null;
    if (!callerType) {
      const { caller, error } = await requireAdmin(request, env);
      if (error) return error;
      callerType = "admin";
      pushCaller = caller;
    }
    const notification = {
      title: body.title,
      body: body.body || "",
      url: body.url || "/"
    };
    // 推播同步進站內訊息匣：沒開推播/沒看到推播的人也能在站內查到。
    // 外部 https 連結不進訊息匣點擊（notifyProfiles 只收站內路徑）。
    const inboxCount = await notifyProfiles(env, await approvedMemberIds(env), {
      kind: "push", title: notification.title, body: notification.body,
      url: notification.url.startsWith("/") ? notification.url : "/notifications",
    });
    let sent = 0, failed = 0, total = 0;
    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
      ({ sent, failed, total } = await sendPushToAll(env, notification));
    }
    const discord = callerType === "admin"
      ? await postDiscordAnnouncement(env, notification)
      : false;
    await auditLog(env, pushCaller || { id: null, name: "Discord bot" },
      "push.send", "push", null,
      { title: notification.title, sent, total, inboxCount, discord, via: callerType });
    return jsonResponse({
      ok: true, sent, failed, total, discord, inboxCount,
      pushConfigured: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    }, 200, request);
  }

  // ---- 機器人錄音上傳（x-bot-secret；收音檔 multipart → 校內伺服器 → courses insert） ----
  if (request.method === "POST" && path === "/api/bot-ingest") {
    if (!isBot(request, env)) return errorResponse("未授權。", 401, request);
    let form;
    try {
      form = await request.formData();
    } catch {
      return errorResponse("上傳內容格式不正確。", 400, request);
    }
    const title = (typeof form.get("title") === "string" && form.get("title").trim()) || "Discord 會議錄音";
    // 會議錄音契約：kind=meeting-full|meeting-segment（+meetingId/segment*）
    // 只存校內檔案回 srv: 參照，不建 courses 列；會議列由 /api/bot-meeting
    // completed 事件建立/更新。無 kind 的舊上傳維持建 courses 列相容。
    const kind = typeof form.get("kind") === "string" ? form.get("kind").trim() : "";
    const isMeetingUpload = kind === "meeting-full" || kind === "meeting-segment";
    if (kind && !isMeetingUpload) return errorResponse("kind 格式不正確（限 meeting-full/meeting-segment）。", 400, request);
    const ingestMeetingId = typeof form.get("meetingId") === "string" ? form.get("meetingId").trim() : "";
    if (isMeetingUpload && !/^mtg_\d{8}T\d{6}_[0-9a-f]{8}$/.test(ingestMeetingId)) {
      return errorResponse("meetingId 格式不正確（需 mtg_YYYYMMDDTHHMMSS_8碼）。", 400, request);
    }
    let segmentIndex = null;
    if (kind === "meeting-segment") {
      segmentIndex = Number.parseInt(form.get("segmentIndex"), 10);
      if (!Number.isInteger(segmentIndex) || segmentIndex < 0 || segmentIndex >= 200) {
        return errorResponse("segmentIndex 格式不正確。", 400, request);
      }
    }
    const fileName = (typeof form.get("fileName") === "string" && form.get("fileName").trim()) || `${title}.webm`;
    const fileType = (typeof form.get("fileType") === "string" && form.get("fileType").trim()) || "audio/webm";
    const file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function" || file.size === 0) return errorResponse("缺少音訊檔案。", 400, request);
    // multipart 會把整包檔案載入 Worker 記憶體，上限 100MB（錄音遠低於此）。
    if (file.size > 100 * 1024 * 1024) return errorResponse("音訊檔案太大（上限 100MB）。", 413, request);
    if (title.length > 200 || fileName.length > 500) return errorResponse("檔案名稱過長。", 400, request);
    if (!/^audio\/[\w.+-]+$/.test(fileType)) return errorResponse("檔案類型格式不正確（限音訊）。", 400, request);
    const state = await readServerState(env);
    if (!state.online || !state.tunnelUrl) return errorResponse("校內伺服器目前離線，錄音上傳暫時不可用，請稍後再試。", 503, request);
    try {
      const fileId = newServerFileId();
      const token = await signFileToken(env, {
        fileId, op: "upload", uid: "discord-bot", name: fileName, size: file.size, type: fileType,
        exp: Math.floor(Date.now() / 1000) + FILE_TOKEN_TTL_SEC,
      });
      const bytes = await file.arrayBuffer();
      const chunkRes = await fetch(`${state.tunnelUrl}/files/${fileId}/chunk?offset=0`, {
        method: "PUT", headers: { "X-File-Token": token, "Content-Type": "application/octet-stream" },
        body: bytes, signal: AbortSignal.timeout(120000),
      });
      if (!chunkRes.ok) throw new Error("school upload failed");
      const completeRes = await fetch(`${state.tunnelUrl}/files/${fileId}/complete`, {
        method: "POST", headers: { "X-File-Token": token }, signal: AbortSignal.timeout(30000),
      });
      if (!completeRes.ok) throw new Error("school upload complete failed");
      const now = new Date().toISOString();
      await env.DB.prepare(
        "INSERT OR IGNORE INTO server_files (id, name, type, size, owner_id, created_at) VALUES (?, ?, ?, ?, NULL, ?)"
      ).bind(fileId, fileName, fileType, file.size, now).run().catch(() => {});
      if (isMeetingUpload) {
        await auditLog(env, { id: null, name: "Discord bot" },
          "meeting_ai.ingest", "meeting", ingestMeetingId,
          { kind, segmentIndex, size: file.size });
        return jsonResponse(
          { ok: true, fileId: `srv:${fileId}`, meetingId: ingestMeetingId, kind, segmentIndex },
          200, request);
      }
      const courseId = newId();
      await env.DB.prepare(
        "INSERT INTO courses (id, title, description, category, drive_file_id, file_name, file_type, file_size, duration_minutes, created_by, created_at) VALUES (?, ?, 'Discord 語音頻道會議錄音', '錄音', ?, ?, ?, ?, NULL, NULL, ?)"
      ).bind(courseId, title, `srv:${fileId}`, fileName, fileType, file.size, now).run();
      return jsonResponse({ ok: true, fileId: `srv:${fileId}`, courseId }, 200, request);
    } catch {
      return errorResponse("上傳到校內伺服器失敗，請稍後再試。", 500, request);
    }
  }

  // ---- 整併版設定（只允許 github_repo、admin_code 兩個 key） ----
  if (request.method === "GET" && path === "/api/app-settings") {
    // 白名單回傳：只露 github_repo 與 admin_code（遮罩為空字串）；
    // team_join_key、discord_* 等內部設定一律不外露。
    const rows = await env.DB.prepare(
      "SELECT key, value FROM app_settings WHERE key IN ('github_repo', 'admin_code')").all();
    const settings = {};
    for (const row of rows.results) {
      settings[row.key] = row.key === "admin_code" ? "" : row.value;
    }
    return jsonResponse({ ok: true, settings }, 200, request);
  }

  if (request.method === "POST" && path === "/api/app-settings") {
    const { caller, error } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || typeof body !== "object") return errorResponse("缺少設定內容。", 400, request);
    const allowedKeys = ["github_repo", "admin_code"];
    const provided = allowedKeys.filter((key) => body[key] !== undefined);
    if (provided.length === 0) return errorResponse("請至少提供一項設定。", 400, request);
    for (const key of Object.keys(body)) {
      if (!allowedKeys.includes(key)) return errorResponse("不允許的設定項目。", 400, request);
    }
    for (const key of provided) {
      const raw = body[key];
      if (typeof raw !== "string" || raw.length === 0 || raw.length > 200) return errorResponse("設定格式不正確。", 400, request);
      if (key === "github_repo" && !/^[^/\s]+\/[^/\s]+$/.test(raw.trim())) return errorResponse("設定格式不正確。", 400, request);
      if (key === "admin_code" && raw.trim().length < 12) return errorResponse("管理者授權碼至少需要 12 個字。", 400, request);
      await env.DB.prepare(
        "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      ).bind(key, raw.trim(), new Date().toISOString()).run();
    }
    await auditLog(env, caller, "settings.app_update", "app_settings", null,
      { keys: provided.join(",") });
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 實戰主線課程程式碼（robot_code）----
  // GET 回自己的全部紀錄（含 code 與 passedCode，供還原編輯與匯出）；學員只能讀自己，
  // 全班／單一學員檢視走下方 admin 端點（admin 或 officer）。
  if (request.method === "GET" && path === "/api/robot-code") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    await refreshCourseIds(env);
    const rows = await env.DB.prepare(
      "SELECT lesson_id, code, passed_code, passed, attempts, metrics, updated_at FROM robot_code WHERE profile_id = ?"
    ).bind(caller.id).all();
    const summary = robotProgressSummary(rows.results);
    const records = activeLessonIds
      .filter((id) => summary.byLesson.has(id))
      .map((id) => robotRecord(summary.byLesson.get(id)));
    return jsonResponse({
      ok: true, records,
      completedLessons: summary.completedLessons,
      currentLessonId: summary.currentLessonId,
      totalLessons: activeLessonIds.length,
    }, 200, request);
  }

  // PUT 每次驗收嘗試呼叫一次：attempts+1；passed 一旦 true 不倒退；
  // code 保存最新嘗試版，passed_code 保存最近通過版（通過時才更新）。
  if (request.method === "PUT" && path === "/api/robot-code") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    await refreshCourseIds(env);
    const body = await readJson(request);
    if (!body || typeof body.lessonId !== "string" || !activeLessonIds.includes(body.lessonId)) {
      return errorResponse("課程不存在。", 400, request);
    }
    if (typeof body.code !== "string") return errorResponse("缺少程式碼。", 400, request);
    if (body.code.length > ROBOT_CODE_MAX_CHARS) {
      return errorResponse(`程式碼太長（上限 ${ROBOT_CODE_MAX_CHARS} 字）。`, 400, request);
    }
    if (body.passed !== undefined && typeof body.passed !== "boolean") {
      return errorResponse("完成狀態格式不正確，請重新整理後再試。", 400, request);
    }
    const metricsProvided = body.metrics !== undefined;
    if (metricsProvided && body.metrics !== null &&
        (!isJsonObject(body.metrics) || JSON.stringify(body.metrics).length > ROBOT_METRICS_MAX_CHARS)) {
      return errorResponse("驗收數據格式不正確，請重新整理後再試。", 400, request);
    }
    let passed = body.passed === true ? 1 : 0;
    // 階段一（前 5 課）由伺服器判題：passed 須有該課全部 rb 題 AC 紀錄佐證，
    // 否則降級為未通過（嘗試照常記錄），擋直接打 API 自報通過。
    // 階段二至五為行為模擬（瀏覽器備援模式無伺服器佐證），維持前端判定。
    if (passed === 1 && ROBOT_PROBLEMS.some((pr) => pr.lessonId === body.lessonId)) {
      const lessonProblems = ROBOT_PROBLEMS.filter((pr) => pr.lessonId === body.lessonId);
      if (lessonProblems.length > 0) {
        const placeholders = lessonProblems.map(() => "?").join(",");
        const ac = await env.DB.prepare(
          `SELECT COUNT(DISTINCT problem_id) AS n FROM oj_submissions
           WHERE profile_id = ? AND verdict = 'AC' AND problem_id IN (${placeholders})`
        ).bind(caller.id, ...lessonProblems.map((pr) => pr.id)).first();
        if (!ac || ac.n < lessonProblems.length) passed = 0;
      }
    }
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO robot_code (profile_id, lesson_id, code, passed_code, passed, attempts, metrics, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(profile_id, lesson_id) DO UPDATE SET
         code = excluded.code,
         passed_code = CASE WHEN excluded.passed = 1 THEN excluded.code ELSE robot_code.passed_code END,
         passed = MAX(robot_code.passed, excluded.passed),
         attempts = robot_code.attempts + 1,
         metrics = CASE WHEN ? = 1 AND NOT (robot_code.passed = 1 AND excluded.passed = 0)
                        THEN excluded.metrics ELSE robot_code.metrics END,
         updated_at = excluded.updated_at`
    ).bind(
      caller.id, body.lessonId, body.code, passed ? body.code : null, passed,
      metricsProvided && body.metrics !== null ? JSON.stringify(body.metrics) : null,
      now, metricsProvided ? 1 : 0
    ).run();
    const row = await env.DB.prepare(
      "SELECT lesson_id, code, passed_code, passed, attempts, metrics, updated_at FROM robot_code WHERE profile_id = ? AND lesson_id = ?"
    ).bind(caller.id, body.lessonId).first();
    return jsonResponse({ ok: true, record: robotRecord(row) }, 200, request);
  }

  // ---- 進度儲存（lesson_drafts，2026-12-16）----
  // 同一堂課不一定要一次完成：未完成作答存自己的帳號，之後回來接著做。
  // 與 robot_code.passed_code / 成績完全分開，存未完成進度不覆寫已通過紀錄；
  // payload 淺層合併（程式區/測驗區各自存，不互相覆寫）。只能讀寫自己。
  if ((request.method === "GET" || request.method === "PUT") && path === "/api/lesson-draft") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    await refreshCourseIds(env);
    // 純新增表（migration 0021）；正式 D1 未跑 migration 時也自動建表，
    // 只新增不刪改既有學員資料。
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS lesson_drafts (
         profile_id TEXT NOT NULL, track TEXT NOT NULL, lesson_id TEXT NOT NULL,
         payload_json TEXT NOT NULL, updated_at TEXT NOT NULL,
         PRIMARY KEY (profile_id, track, lesson_id))`
    ).run();
    const body = request.method === "PUT" ? await readJson(request) : null;
    const track = request.method === "PUT" ? body?.track : url.searchParams.get("track");
    const lessonId = request.method === "PUT" ? body?.lessonId : url.searchParams.get("lessonId");
    const validLesson = track === "programming"
      ? typeof lessonId === "string" && activeLessonIds.includes(lessonId)
      : isValidTrackLesson(track, lessonId);
    if (!validLesson) return errorResponse("主線或課程不存在。", 400, request);
    if (request.method === "GET") {
      const row = await env.DB.prepare(
        "SELECT payload_json, updated_at FROM lesson_drafts WHERE profile_id = ? AND track = ? AND lesson_id = ?"
      ).bind(caller.id, track, lessonId).first();
      return jsonResponse({
        ok: true,
        draft: row
          ? { payload: parseJsonText(row.payload_json, {}), updatedAt: row.updated_at }
          : null,
      }, 200, request);
    }
    if (!isJsonObject(body.payload)) return errorResponse("進度內容格式不正確。", 400, request);
    const incoming = JSON.stringify(body.payload);
    if (incoming.length > 200000) return errorResponse("進度內容太長，無法儲存。", 400, request);
    const existing = await env.DB.prepare(
      "SELECT payload_json FROM lesson_drafts WHERE profile_id = ? AND track = ? AND lesson_id = ?"
    ).bind(caller.id, track, lessonId).first();
    const merged = { ...parseJsonText(existing?.payload_json, {}), ...body.payload };
    const mergedJson = JSON.stringify(merged);
    if (mergedJson.length > 400000) return errorResponse("進度內容太長，無法儲存。", 400, request);
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO lesson_drafts (profile_id, track, lesson_id, payload_json, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(profile_id, track, lesson_id) DO UPDATE SET
         payload_json = excluded.payload_json, updated_at = excluded.updated_at`
    ).bind(caller.id, track, lessonId, mergedJson, now).run();
    return jsonResponse({ ok: true, draft: { payload: merged, updatedAt: now } }, 200, request);
  }

  // 行為模擬驗收代理：設定 SIM_SERVER_URL + SIM_SERVER_SECRET 後轉送自有模擬伺服器
  // 真編譯執行學員 WPILib 風格 Java 並回行為判定；未設定/連不上/逾時回 mode:"fallback"，
  // 前端改走瀏覽器備援執行同一情境。判定結果保存仍走 PUT /api/robot-code。
  if (request.method === "POST" && path === "/api/sim/run") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    await refreshCourseIds(env);
    if (!body || typeof body.lessonId !== "string" || !activeSimLessonIds.includes(body.lessonId)) {
      return errorResponse("課程不存在或本課不使用模擬驗收。", 400, request);
    }
    if (typeof body.code !== "string" || body.code.length === 0) {
      return errorResponse("缺少程式碼。", 400, request);
    }
    if (body.code.length > 30000) return errorResponse("程式碼太長（上限 30000 字）。", 400, request);
    // 校內伺服器在線時行為模擬走佇列（真編譯執行 harness）；離線退回下方路徑。
    if (!(await claimIntervalSlot(env, caller.id, "sim_run", 5000))) {
      return jsonResponse({ ok: false, mode: "fallback", reason: "rate_limited" }, 200, request);
    }
    const schoolSim = await runServerJob(env, "sim", {
      lessonId: body.lessonId, code: body.code,
    }, 35_000).catch(() => null);
    if (schoolSim && schoolSim.ok && schoolSim.result && typeof schoolSim.result === "object") {
      return jsonResponse({ ...schoolSim.result, mode: "server" }, 200, request);
    }
    if (!env.SIM_SERVER_URL || !env.SIM_SERVER_SECRET) {
      // 校內伺服器已設定 secret 但離線/未上線時標示 server_offline，
      // 不要誤報「伺服器未設定」；secret 未設才是 not_configured。
      // 伺服器在線但工作逾時/失敗則是 server_error。
      const state = await readServerState(env).catch(() => null);
      const reason = state && state.configured
        ? (state.online ? "server_error" : "server_offline")
        : "not_configured";
      return jsonResponse({ ok: false, mode: "fallback", reason }, 200, request);
    }
    try {
      const base = String(env.SIM_SERVER_URL).replace(/\/+$/, "");
      const res = await fetch(base + "/api/sim/run", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Sim-Secret": env.SIM_SERVER_SECRET },
        body: JSON.stringify({ lessonId: body.lessonId, code: body.code }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        return jsonResponse({ ok: false, mode: "fallback", reason: "server_error", status: res.status }, 200, request);
      }
      const data = await res.json().catch(() => null);
      if (!data || typeof data !== "object") {
        return jsonResponse({ ok: false, mode: "fallback", reason: "bad_response" }, 200, request);
      }
      return jsonResponse({ ...data, mode: "server" }, 200, request);
    } catch {
      return jsonResponse({ ok: false, mode: "fallback", reason: "unreachable" }, 200, request);
    }
  }

  // 全班總覽（admin 或 officer）：統一 41 課（24 綜合＋17 觀念）彙總。
  // 完成定義：綜合課 robot_code.passed、觀念課 lesson_progress.completed；
  // lastActivity 取 robot_code／lesson_progress／判題送出的較新者；
  // 匯出狀態依前端 WPILIB 19 課 passed_code 覆蓋（未滿可先匯出骨架版）。
  if (request.method === "GET" && path === "/api/admin/robot-overview") {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const lessons = await getUnifiedProgrammingLessons(env);
    const [profiles, codeRows, progressRows, ojRows] = await Promise.all([
      env.DB.prepare(
        "SELECT p.id, p.name, p.role, tm.team_role FROM profiles p LEFT JOIN team_members tm ON tm.profile_id = p.id ORDER BY p.created_at ASC"
      ).all(),
      env.DB.prepare(
        `SELECT profile_id, lesson_id, passed, attempts, updated_at,
           CASE WHEN passed_code IS NOT NULL AND TRIM(passed_code) <> '' THEN 1 ELSE 0 END AS has_passed_code
         FROM robot_code`
      ).all(),
      queryLessonProgressRows(env),
      env.DB.prepare(
        `SELECT profile_id,
           COUNT(DISTINCT CASE WHEN verdict = 'AC' AND problem_id NOT LIKE 'lesson-%' AND problem_id NOT LIKE 'rb-%' THEN problem_id END) AS oj_ac,
           MAX(created_at) AS last_oj
         FROM oj_submissions GROUP BY profile_id`
      ).all(),
    ]);
    const groupByProfile = (rows) => {
      const map = new Map();
      for (const r of rows) {
        if (!map.has(r.profile_id)) map.set(r.profile_id, []);
        map.get(r.profile_id).push(r);
      }
      return map;
    };
    const codeByProfile = groupByProfile(codeRows.results);
    const progressByProfile = groupByProfile(progressRows);
    const ojByProfile = new Map(ojRows.results.map((r) => [r.profile_id, r]));
    const students = profiles.results.map((p) => {
      const summary = summarizeUnifiedProgress(
        lessons, codeByProfile.get(p.id) || [], progressByProfile.get(p.id) || []);
      const oj = ojByProfile.get(p.id);
      const lastActivity = [summary.lastLessonActivity, oj?.last_oj || ""]
        .filter(Boolean).sort().pop() || null;
      return {
        profileId: p.id, name: p.name, role: p.role, teamRole: p.team_role || null,
        ...unifiedSummaryFields(summary),
        lastActivity,
        ojAc: oj ? oj.oj_ac : 0,
      };
    });
    return jsonResponse({
      ok: true, students,
      totalLessons: lessons.length,
      conceptTotal: lessons.filter((l) => l.kind === "concept").length,
      comprehensiveTotal: lessons.filter((l) => l.kind !== "concept").length,
      exportTotal: EXPORT_LESSON_IDS.length,
      lessons,
    }, 200, request);
  }

  // 單一學員逐課明細（admin 或 officer）：固定回統一 41 課逐課狀態。
  // 觀念課 attempts=null（無嘗試計數，不編造）、mini 未記錄回 null；
  // 綜合課保留 code/passedCode 唯讀檢視。
  const robotStudentMatch = path.match(/^\/api\/admin\/robot-student\/([^/]+)$/);
  if (request.method === "GET" && robotStudentMatch) {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const profileId = decodeURIComponent(robotStudentMatch[1]);
    const profile = await env.DB.prepare(
      "SELECT p.id, p.name, p.role, tm.team_role FROM profiles p LEFT JOIN team_members tm ON tm.profile_id = p.id WHERE p.id = ?"
    ).bind(profileId).first();
    if (!profile) return errorResponse("找不到這個帳號。", 404, request);
    const lessons = await getUnifiedProgrammingLessons(env);
    const [rows, progressRows] = await Promise.all([
      env.DB.prepare(
        "SELECT lesson_id, code, passed_code, passed, attempts, metrics, updated_at FROM robot_code WHERE profile_id = ?"
      ).bind(profileId).all(),
      queryLessonProgressRows(env, profileId),
    ]);
    const summary = summarizeUnifiedProgress(lessons, rows.results, progressRows);
    // 小關卡作答紀錄（0030）：逐課逐關彙總；缺表/無紀錄回空陣列，
    // 前端顯示「未記錄」，不編造歷史作答。僅幹部/admin（上方 requireModerator）。
    let miniByLesson = new Map();
    try {
      const miniRows = await env.DB.prepare(
        `SELECT lesson_id, mini_index, mini_title, kind, answer, correct, attempt_no, created_at
         FROM mini_attempts WHERE profile_id = ?
         ORDER BY lesson_id ASC, mini_index ASC, created_at ASC, attempt_no ASC
         LIMIT 5000`
      ).bind(profileId).all();
      for (const r of miniRows.results) {
        if (!miniByLesson.has(r.lesson_id)) miniByLesson.set(r.lesson_id, new Map());
        const byIndex = miniByLesson.get(r.lesson_id);
        if (!byIndex.has(r.mini_index)) {
          byIndex.set(r.mini_index, {
            index: r.mini_index, title: r.mini_title || "", kind: r.kind || "",
            passed: false, attempts: 0, wrongAttempts: [], lastCorrect: null,
          });
        }
        const ch = byIndex.get(r.mini_index);
        if (r.mini_title) ch.title = r.mini_title;
        if (r.kind) ch.kind = r.kind;
        ch.attempts += 1;
        if (r.correct === 1) {
          ch.passed = true;
          ch.lastCorrect = { answer: r.answer, attemptNo: r.attempt_no, at: r.created_at };
        } else {
          ch.wrongAttempts.push({ answer: r.answer, attemptNo: r.attempt_no, at: r.created_at });
        }
      }
    } catch { miniByLesson = new Map(); }
    const detailLessons = summary.states.map(({ lesson, code, prog, completed, attempted, hasPassedCode, lastActivity }) => ({
      lessonId: lesson.id,
      number: lesson.number,
      title: lesson.title,
      kind: lesson.kind,
      status: completed ? "passed" : attempted ? "attempted" : "not-started",
      passed: completed,
      completed,
      attempts: lesson.kind === "concept" ? null : (code ? code.attempts : 0),
      miniDone: prog?.mini_done ?? null,
      miniTotal: prog?.mini_total ?? null,
      quizScore: prog?.quiz_score ?? null,
      hasPassedCode,
      metrics: code && code.metrics != null ? parseJsonText(code.metrics, null) : null,
      updatedAt: lastActivity,
      lastActivity,
      code: lesson.kind === "concept" ? null : (code ? code.code : null),
      passedCode: lesson.kind === "concept" ? null : (code ? code.passed_code : null),
      miniChallenges: miniByLesson.has(lesson.id)
        ? [...miniByLesson.get(lesson.id).values()].sort((a, b) => a.index - b.index)
        : [],
    }));
    return jsonResponse({
      ok: true,
      profile: { profileId: profile.id, name: profile.name, role: profile.role, teamRole: profile.team_role || null },
      ...unifiedSummaryFields(summary),
      lessons: detailLessons,
    }, 200, request);
  }

  // ---- 技能主線進度與幹部簽核 ----
  // 學員只能讀寫自己（caller.id 綁定，不接受傳入 profileId）；
  // 待簽核清單/審核/技能主線總覽限 admin 或 officer（requireModerator）。

  // 自己技能主線進度：records 為各主線逐課紀錄；
  // 程式主線只回彙總（逐課 code 紀錄走 GET /api/robot-code）。
  if (request.method === "GET" && path === "/api/tracks/progress") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const rows = await env.DB.prepare(
      "SELECT track, lesson_id, status, attempts, metrics, updated_at FROM track_progress WHERE profile_id = ? ORDER BY track ASC, lesson_id ASC"
    ).bind(caller.id).all();
    const records = rows.results
      .filter((r) => isValidTrackLesson(r.track, r.lesson_id))
      .map(trackProgressRecord);
    const summary = {};
    for (const track of TRACKS) {
      const mine = records.filter((r) => r.track === track);
      summary[track] = {
        passed: mine.filter((r) => r.passed).length,
        attempted: mine.filter((r) => !r.passed).length,
        passedLessonIds: mine.filter((r) => r.passed).map((r) => r.lessonId),
      };
    }
    const codeRows = await env.DB.prepare(
      "SELECT lesson_id, passed FROM robot_code WHERE profile_id = ?"
    ).bind(caller.id).all();
    const robotSummary = robotProgressSummary(codeRows.results);
    return jsonResponse({
      ok: true, records, summary,
      programming: {
        completedLessons: robotSummary.completedLessons,
        totalLessons: ROBOT_LESSON_IDS.length,
        currentLessonId: robotSummary.currentLessonId,
        completedLessonIds: robotSummary.completedLessonIds,
      },
    }, 200, request);
  }

  // 記錄一次嘗試：attempts+1；passed 一旦 true 不倒退（同 robot-code 慣例）。
  // metrics 未提供時保留舊值，明確傳 null 則清空；但已 passed 後的失敗重試
  // 不覆寫通過時的驗收 metrics（stale 前端/競態也不倒退）。
  if (request.method === "PUT" && path === "/api/tracks/progress") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isValidTrackLesson(body.track, body.lessonId)) {
      return errorResponse("主線或課程不存在。", 400, request);
    }
    if (body.passed === true && isSignoffTrackLesson(body.track, body.lessonId)) {
      return errorResponse("本課為幹部簽核課，需提交簽核並經幹部核准才算通過。", 403, request);
    }
    if (body.passed !== undefined && typeof body.passed !== "boolean") {
      return errorResponse("完成狀態格式不正確，請重新整理後再試。", 400, request);
    }
    const metricsProvided = body.metrics !== undefined;
    if (metricsProvided && body.metrics !== null &&
        (!isJsonObject(body.metrics) || JSON.stringify(body.metrics).length > TRACK_METRICS_MAX_CHARS)) {
      return errorResponse("驗收數據格式不正確，請重新整理後再試。", 400, request);
    }
    const status = body.passed === true ? "passed" : "attempted";
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO track_progress (profile_id, track, lesson_id, status, attempts, metrics, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(profile_id, track, lesson_id) DO UPDATE SET
         status = CASE WHEN track_progress.status = 'passed' OR excluded.status = 'passed'
                       THEN 'passed' ELSE 'attempted' END,
         attempts = track_progress.attempts + 1,
         metrics = CASE WHEN ? = 1 AND NOT (track_progress.status = 'passed' AND excluded.status = 'attempted')
                        THEN excluded.metrics ELSE track_progress.metrics END,
         updated_at = excluded.updated_at`
    ).bind(
      caller.id, body.track, body.lessonId, status,
      metricsProvided && body.metrics !== null ? JSON.stringify(body.metrics) : null,
      now, metricsProvided ? 1 : 0
    ).run();
    const row = await env.DB.prepare(
      "SELECT track, lesson_id, status, attempts, metrics, updated_at FROM track_progress WHERE profile_id = ? AND track = ? AND lesson_id = ?"
    ).bind(caller.id, body.track, body.lessonId).first();
    return jsonResponse({ ok: true, record: trackProgressRecord(row) }, 200, request);
  }

  // 提交待簽核：同課已有 pending 則更新該筆（created_at 更新為本次提交時間，
  // 待審佇列依此排序）；通知幹部推播+Discord，失敗不擋提交。
  // content 與 fileUrl 至少一項；fileUrl 限 https 或 srv: 參照。
  if (request.method === "POST" && path === "/api/tracks/signoff") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isValidTrackLesson(body.track, body.lessonId)) {
      return errorResponse("主線或課程不存在。", 400, request);
    }
    if (!isSignoffAllowedLesson(body.track, body.lessonId)) {
      return errorResponse("本課不是幹部簽核課，請依課程頁的驗收方式完成。", 400, request);
    }
    if (body.content != null && (typeof body.content !== "string" || body.content.length > SIGNOFF_CONTENT_MAX)) {
      return errorResponse(`提交說明過長（最多 ${SIGNOFF_CONTENT_MAX} 字）。`, 400, request);
    }
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const fileUrl = body.fileUrl == null || body.fileUrl === "" ? null : body.fileUrl;
    if (fileUrl !== null && !isValidSignoffFileUrl(fileUrl)) {
      return errorResponse("檔案連結格式不正確（限 https 連結）。", 400, request);
    }
    if (body.fileName != null && (typeof body.fileName !== "string" || body.fileName.length > SIGNOFF_FILE_NAME_MAX)) {
      return errorResponse("檔案名稱過長。", 400, request);
    }
    const fileName = typeof body.fileName === "string" && body.fileName.trim() ? body.fileName.trim() : null;
    if (!content && !fileUrl) {
      return errorResponse("請填寫提交說明或附上檔案連結。", 400, request);
    }
    // srv: 附件須為本人擁有（或幹部管理）的 ready 檔案；未授權同回 404。
    if (typeof fileUrl === "string" && fileUrl.startsWith("srv:")
        && !(await canAttachServerFile(env, caller, fileUrl.slice(4)))) {
      return errorResponse("找不到這個檔案。", 404, request);
    }
    // 每次提交都會推播+Discord 通知幹部，限每人每小時 20 次防洗版。
    if ((await windowRateCount(env, caller.id, "signoff", 3600_000)) >= 20) {
      return errorResponse("簽核提交太頻繁，請稍後再試。", 429, request);
    }
    await bumpWindowRate(env, caller.id, "signoff", 3600_000);
    const now = new Date().toISOString();
    const updatePending = async (id) => {
      const res = await env.DB.prepare(
        `UPDATE signoff_submissions SET content = ?, file_url = ?, file_name = ?, created_at = ?
         WHERE id = ? AND status = 'pending'`
      ).bind(content, fileUrl, fileName, now, id).run();
      return !!(res.meta && res.meta.changes > 0);
    };
    let submissionId = null;
    let updated = false;
    const existing = await env.DB.prepare(
      `SELECT id FROM signoff_submissions
       WHERE profile_id = ? AND track = ? AND lesson_id = ? AND status = 'pending'
       ORDER BY created_at DESC LIMIT 1`
    ).bind(caller.id, body.track, body.lessonId).first();
    if (existing && await updatePending(existing.id)) {
      submissionId = existing.id;
      updated = true;
    } else {
      // 無 pending（或剛被審核掉）：新增。併發下撞 partial unique index 時
      // 改更新對方剛建立的 pending，不回 409 讓學員重送。
      submissionId = newId();
      try {
        await env.DB.prepare(
          `INSERT INTO signoff_submissions
             (id, profile_id, track, lesson_id, content, file_url, file_name, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
        ).bind(submissionId, caller.id, body.track, body.lessonId, content, fileUrl, fileName, now).run();
      } catch (err) {
        if (!err || !String(err.message).includes("UNIQUE constraint failed")) throw err;
        const raced = await env.DB.prepare(
          `SELECT id FROM signoff_submissions
           WHERE profile_id = ? AND track = ? AND lesson_id = ? AND status = 'pending'
           ORDER BY created_at DESC LIMIT 1`
        ).bind(caller.id, body.track, body.lessonId).first();
        if (!raced || !(await updatePending(raced.id))) throw err;
        submissionId = raced.id;
        updated = true;
      }
    }
    const row = await env.DB.prepare(
      "SELECT * FROM signoff_submissions WHERE id = ?"
    ).bind(submissionId).first();
    const submission = signoffRecord(row);
    const notified = await notifyModeratorsSignoff(env, caller, submission);
    return jsonResponse({ ok: true, submission, updated, notified }, updated ? 200 : 201, request);
  }

  // 自己提交紀錄（含審核結果與評語），新到舊。
  if (request.method === "GET" && path === "/api/tracks/signoff/mine") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const rows = await env.DB.prepare(
      "SELECT * FROM signoff_submissions WHERE profile_id = ? ORDER BY created_at DESC LIMIT 200"
    ).bind(caller.id).all();
    return jsonResponse({ ok: true, submissions: rows.results.map(signoffRecord) }, 200, request);
  }

  // 待簽核清單（moderator）：?status=pending（預設）/approved/rejected/all。
  // pending 依提交時間舊到新（佇列順序），其餘新到舊；附 pending 總數供徽章顯示。
  if (request.method === "GET" && path === "/api/admin/signoffs") {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const status = url.searchParams.get("status") || "pending";
    if (!["pending", "approved", "rejected", "all"].includes(status)) {
      return errorResponse("status 必須是 pending、approved、rejected 或 all。", 400, request);
    }
    const order = status === "pending" ? "ASC" : "DESC";
    const rows = status === "all"
      ? await env.DB.prepare(
          `SELECT s.*, p.name AS profile_name FROM signoff_submissions s
           JOIN profiles p ON p.id = s.profile_id
           ORDER BY s.created_at ${order} LIMIT 200`).all()
      : await env.DB.prepare(
          `SELECT s.*, p.name AS profile_name FROM signoff_submissions s
           JOIN profiles p ON p.id = s.profile_id
           WHERE s.status = ? ORDER BY s.created_at ${order} LIMIT 200`).bind(status).all();
    const pending = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM signoff_submissions WHERE status = 'pending'"
    ).first();
    return jsonResponse({
      ok: true, status, submissions: rows.results.map(signoffRecord),
      pendingCount: pending ? pending.n : 0,
    }, 200, request);
  }

  // 審核（moderator）：核准同時寫 track_progress passed；退回必須附評語。
  // 已審核過的提交回 409（WHERE status='pending' 防併發重複審核）；通知學員推播，失敗不擋。
  const signoffReviewMatch = path.match(/^\/api\/admin\/signoffs\/([^/]+)\/review$/);
  if (request.method === "POST" && signoffReviewMatch) {
    const { caller, error } = await requireModerator(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || (body.decision !== "approved" && body.decision !== "rejected")) {
      return errorResponse("decision 必須是 approved 或 rejected。", 400, request);
    }
    if (body.comment != null && (typeof body.comment !== "string" || body.comment.length > SIGNOFF_COMMENT_MAX)) {
      return errorResponse(`評語過長（最多 ${SIGNOFF_COMMENT_MAX} 字）。`, 400, request);
    }
    const comment = typeof body.comment === "string" && body.comment.trim() ? body.comment.trim() : null;
    if (body.decision === "rejected" && !comment) {
      return errorResponse("退回時請附上評語，學員才知道要改什麼。", 400, request);
    }
    const submissionId = decodeURIComponent(signoffReviewMatch[1]);
    const existing = await env.DB.prepare(
      "SELECT * FROM signoff_submissions WHERE id = ?"
    ).bind(submissionId).first();
    if (!existing) return errorResponse("找不到這筆簽核提交。", 404, request);
    if (existing.status !== "pending") {
      return errorResponse("這筆提交已審核過，不能重複審核。", 409, request);
    }
    if (existing.profile_id === caller.id) {
      return errorResponse("不能簽核自己的提交，請由其他幹部或管理者審核。", 403, request);
    }
    const now = new Date().toISOString();
    const res = await env.DB.prepare(
      `UPDATE signoff_submissions
       SET status = ?, reviewer_id = ?, comment = ?, reviewed_at = ?
       WHERE id = ? AND status = 'pending'`
    ).bind(body.decision, caller.id, comment, now, submissionId).run();
    if (!res.meta || res.meta.changes === 0) {
      return errorResponse("這筆提交已審核過，不能重複審核。", 409, request);
    }
    if (body.decision === "approved") {
      // 核准寫進度 passed；attempts 已有紀錄時不加（審核不是新嘗試），
      // 無紀錄時以 1 計（本次提交）。metrics 保留既有值。
      await env.DB.prepare(
        `INSERT INTO track_progress (profile_id, track, lesson_id, status, attempts, metrics, updated_at)
         VALUES (?, ?, ?, 'passed', 1, NULL, ?)
         ON CONFLICT(profile_id, track, lesson_id) DO UPDATE SET
           status = 'passed', updated_at = excluded.updated_at`
      ).bind(existing.profile_id, existing.track, existing.lesson_id, now).run();
    }
    const row = await env.DB.prepare(
      `SELECT s.*, p.name AS profile_name FROM signoff_submissions s
       JOIN profiles p ON p.id = s.profile_id WHERE s.id = ?`
    ).bind(submissionId).first();
    const push = await notifyStudentReview(env, existing, body.decision, comment);
    await auditLog(env, caller, "signoff.review", "signoff_submission", submissionId,
      { decision: body.decision, track: existing.track, lessonId: existing.lesson_id,
        studentName: row.profile_name || "" });
    return jsonResponse({
      ok: true, submission: signoffRecord(row), notified: { push },
    }, 200, request);
  }

  // 全班技能主線總覽（moderator）：程式（robot_code）+ 其他技能主線（track_progress）
  // 完成數與逐課 id、待簽核數、最後活動。名單慣例同 robot-overview（全部帳號）。
  if (request.method === "GET" && path === "/api/admin/tracks-overview") {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const unifiedLessons = await getUnifiedProgrammingLessons(env);
    const [profiles, codeRows, progressRows, trackRows, pendingRows] = await Promise.all([
      env.DB.prepare(
        "SELECT p.id, p.name, p.role, tm.team_role FROM profiles p LEFT JOIN team_members tm ON tm.profile_id = p.id ORDER BY p.created_at ASC"
      ).all(),
      env.DB.prepare(
        `SELECT profile_id, lesson_id, passed, attempts, updated_at,
           CASE WHEN passed_code IS NOT NULL AND TRIM(passed_code) <> '' THEN 1 ELSE 0 END AS has_passed_code
         FROM robot_code`
      ).all(),
      queryLessonProgressRows(env),
      env.DB.prepare(
        "SELECT profile_id, track, lesson_id, status, updated_at FROM track_progress"
      ).all(),
      env.DB.prepare(
        "SELECT profile_id, COUNT(*) AS n FROM signoff_submissions WHERE status = 'pending' GROUP BY profile_id"
      ).all(),
    ]);
    const codeByProfile = new Map();
    for (const r of codeRows.results) {
      if (!codeByProfile.has(r.profile_id)) codeByProfile.set(r.profile_id, []);
      codeByProfile.get(r.profile_id).push(r);
    }
    const progressByProfile = new Map();
    for (const r of progressRows) {
      if (!progressByProfile.has(r.profile_id)) progressByProfile.set(r.profile_id, []);
      progressByProfile.get(r.profile_id).push(r);
    }
    const trackByProfile = new Map();
    for (const r of trackRows.results) {
      if (!trackByProfile.has(r.profile_id)) trackByProfile.set(r.profile_id, []);
      trackByProfile.get(r.profile_id).push(r);
    }
    const pendingByProfile = new Map(pendingRows.results.map((r) => [r.profile_id, r.n]));
    let pendingSignoffs = 0;
    const students = profiles.results.map((p) => {
      const codeMine = codeByProfile.get(p.id) || [];
      const robotSummary = summarizeUnifiedProgress(
        unifiedLessons, codeMine, progressByProfile.get(p.id) || []);
      const trackMine = (trackByProfile.get(p.id) || [])
        .filter((r) => isValidTrackLesson(r.track, r.lesson_id));
      const trackSummary = {};
      for (const track of TRACKS) {
        const mine = trackMine.filter((r) => r.track === track);
        trackSummary[track] = {
          passed: mine.filter((r) => r.status === "passed").length,
          attempted: mine.filter((r) => r.status !== "passed").length,
          passedLessonIds: mine.filter((r) => r.status === "passed").map((r) => r.lesson_id),
          attemptedLessonIds: mine.filter((r) => r.status !== "passed").map((r) => r.lesson_id),
        };
      }
      const pending = pendingByProfile.get(p.id) || 0;
      pendingSignoffs += pending;
      const lastActivity = [...codeMine, ...trackMine, ...(progressByProfile.get(p.id) || [])]
        .map((r) => r.updated_at).filter(Boolean).sort().pop() || null;
      return {
        profileId: p.id, name: p.name, role: p.role, teamRole: p.team_role || null,
        programming: {
          completedLessons: robotSummary.completedLessons,
          totalLessons: unifiedLessons.length,
          currentLessonId: robotSummary.currentLessonId,
          completedLessonIds: robotSummary.completedLessonIds,
          conceptCompleted: robotSummary.conceptCompleted,
          conceptTotal: robotSummary.conceptTotal,
          comprehensivePassed: robotSummary.comprehensivePassed,
          comprehensiveTotal: robotSummary.comprehensiveTotal,
          percent: robotSummary.percent,
        },
        fusion: trackSummary.fusion,
        machining: trackSummary.machining,
        electrical: trackSummary.electrical,
        competition: trackSummary.competition,
        outreach: trackSummary.outreach,
        pendingSignoffs: pending,
        lastActivity,
      };
    });
    return jsonResponse({
      ok: true, students,
      programmingTotalLessons: unifiedLessons.length,
      pendingSignoffs,
    }, 200, request);
  }

  // ---- 線上判題（OJ）----
  if (request.method === "GET" && path === "/api/oj/problems") {
    const { caller } = await requireCaller(request, env);
    const callerId = caller.id;
    const [stats, mine] = await Promise.all([
      // 全班統計掃 oj_submissions 全表，30 秒 isolate 快取省 D1 rows-read；
      // 本 isolate 送出成功時失效（見 /api/oj/submit），個人狀態即時查。
      (async () => {
        if (ojStatsCache && Date.now() - ojStatsCache.at < 30000) return ojStatsCache.rows;
        const rows = await env.DB.prepare(
          "SELECT problem_id, COUNT(*) AS total, SUM(CASE WHEN verdict='AC' THEN 1 ELSE 0 END) AS ac FROM oj_submissions GROUP BY problem_id"
        ).all();
        ojStatsCache = { at: Date.now(), rows };
        return rows;
      })(),
      callerId
        ? env.DB.prepare(
            "SELECT problem_id, MAX(CASE WHEN verdict='AC' THEN 1 ELSE 0 END) AS ac, COUNT(*) AS tries FROM oj_submissions WHERE profile_id = ? GROUP BY problem_id"
          ).bind(callerId).all()
        : Promise.resolve({ results: [] }),
    ]);
    const statMap = new Map(stats.results.map((r) => [r.problem_id, r]));
    const myMap = new Map(mine.results.map((r) => [r.problem_id, r]));
    const problems = OJ_PROBLEMS.map((p) => {
      const s = statMap.get(p.id);
      const m = myMap.get(p.id);
      return {
        id: p.id, title: p.title, category: p.category, difficulty: p.difficulty, tags: p.tags,
        submissions: s ? s.total : 0,
        acSubmissions: s ? s.ac : 0,
        acRate: s && s.total > 0 ? Math.round((s.ac / s.total) * 1000) / 10 : null,
        myStatus: m ? (m.ac ? "ac" : "attempted") : "none",
        myTries: m ? m.tries : 0,
      };
    });
    return jsonResponse({ ok: true, problems }, 200, request);
  }

  const ojProblemMatch = path.match(/^\/api\/oj\/problems\/([^/]+)$/);
  if (request.method === "GET" && ojProblemMatch) {
    const problem = ALL_OJ_PROBLEMS.find((p) => p.id === decodeURIComponent(ojProblemMatch[1]));
    if (!problem) return errorResponse("找不到這道題目。", 404, request);
    let mySubmissions = [];
    const { caller } = await requireCaller(request, env);
    const callerId = caller.id;
    if (callerId) {
      const rows = await env.DB.prepare(
        "SELECT id, verdict, passed, total, code, created_at FROM oj_submissions WHERE profile_id = ? AND problem_id = ? ORDER BY created_at DESC LIMIT 20"
      ).bind(callerId, problem.id).all();
      mySubmissions = rows.results;
    }
    return jsonResponse({ ok: true, problem: ojPublicProblem(problem), mySubmissions }, 200, request);
  }

  // 參考解解鎖：該使用者對該題失敗送出 >= 5 次（WA/CE/RE/TLE 皆計）
  // 或已 AC，才回傳 solution；未解鎖回 403 並附目前失敗次數。oj/rb 題皆適用。
  const ojSolutionMatch = path.match(/^\/api\/oj\/problems\/([^/]+)\/solution$/);
  if (request.method === "GET" && ojSolutionMatch) {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const problem = ALL_OJ_PROBLEMS.find((p) => p.id === decodeURIComponent(ojSolutionMatch[1]));
    if (!problem || typeof problem.solution !== "string" || !problem.solution) {
      return errorResponse("找不到這道題目。", 404, request);
    }
    const stats = await env.DB.prepare(
      "SELECT SUM(CASE WHEN verdict = 'AC' THEN 1 ELSE 0 END) AS ac_count, SUM(CASE WHEN verdict <> 'AC' THEN 1 ELSE 0 END) AS failed_count FROM oj_submissions WHERE profile_id = ? AND problem_id = ?"
    ).bind(caller.id, problem.id).first();
    const failedAttempts = (stats && stats.failed_count) || 0;
    const acCount = (stats && stats.ac_count) || 0;
    if (acCount === 0 && failedAttempts < 5) {
      return jsonResponse({
        ok: false, error: "solution_locked",
        message: `參考解尚未解鎖：失敗送出滿 5 次或通過本題後即可查看（目前失敗 ${failedAttempts} 次）。`,
        failedAttempts, requiredFailedAttempts: 5, unlocked: false,
      }, 403, request);
    }
    return jsonResponse({
      ok: true, problemId: problem.id, solution: problem.solution,
      failedAttempts, unlocked: true,
    }, 200, request);
  }

  if (request.method === "GET" && path === "/api/oj/admin-summary") {
    // 教學進度統計（姓名+AC 數，無 email）：幹部可看，與其他總覽一致。
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const rows = await env.DB.prepare(
      "SELECT profile_id, profile_name, COUNT(DISTINCT CASE WHEN verdict='AC' AND problem_id NOT LIKE 'lesson-%' AND problem_id NOT LIKE 'rb-%' THEN problem_id END) AS ac_problems, COUNT(DISTINCT CASE WHEN verdict='AC' AND problem_id LIKE 'lesson-%' THEN problem_id END) AS lesson_ac_problems, COUNT(DISTINCT CASE WHEN verdict='AC' AND problem_id LIKE 'rb-%' THEN problem_id END) AS robot_ac_problems, COUNT(*) AS submissions FROM oj_submissions GROUP BY profile_id, profile_name ORDER BY ac_problems DESC"
    ).all();
    return jsonResponse({ ok: true, summary: rows.results, totalProblems: OJ_PROBLEMS.length, totalRobotProblems: ROBOT_PROBLEMS.length, judge: getJudge0Pool(env).health() }, 200, request);
  }

  // 判題分流健康狀態（幹部/管理員）：各組成功/失敗/冷卻/佇列，
  // 絕不回金鑰或完整端點網址；計數為本 isolate 近似值（scope 欄位標示）。
  if (request.method === "GET" && path === "/api/oj/judge-health") {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    return jsonResponse({ ok: true, judge: getJudge0Pool(env).health() }, 200, request);
  }

  if (request.method === "POST" && path === "/api/oj/submit") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || typeof body.problemId !== "string" || typeof body.code !== "string" || !body.code.trim()) {
      return errorResponse("缺少題目或程式碼。", 400, request);
    }
    if (body.code.length > OJ_CODE_MAX_CHARS) {
      return errorResponse(`程式碼太長（上限 ${OJ_CODE_MAX_CHARS} 字）。`, 400, request);
    }
    const problem = ALL_OJ_PROBLEMS.find((p) => p.id === body.problemId);
    if (!problem) return errorResponse("找不到這道題目。", 404, request);

    // 保護免費判題服務：送出間隔與每日上限（以台北時間日期計）。
    const last = await env.DB.prepare(
      "SELECT created_at FROM oj_submissions WHERE profile_id = ? ORDER BY created_at DESC LIMIT 1"
    ).bind(caller.id).first();
    const now = Date.now();
    if (last && now - Date.parse(last.created_at) < OJ_MIN_INTERVAL_MS) {
      return errorResponse("送出太頻繁，請等 10 秒再試。", 429, request);
    }
    // 台北今日 00:00 對應的 UTC 範圍查詢（吃 profile_id+created_at 索引，
    // 取代 date(created_at, '+8 hours') 的逐列函數計算）。
    const taipeiNow = new Date(now + 8 * 3600 * 1000);
    const dayStartMs = Date.UTC(
      taipeiNow.getUTCFullYear(), taipeiNow.getUTCMonth(), taipeiNow.getUTCDate()
    ) - 8 * 3600 * 1000;
    if (!(await claimIntervalSlot(env, caller.id, "oj_submit", OJ_MIN_INTERVAL_MS))) {
      return errorResponse("送出太頻繁，請等 10 秒再試。", 429, request);
    }
    const todayCount = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM oj_submissions WHERE profile_id = ? AND created_at >= ? AND created_at < ?"
    ).bind(caller.id, new Date(dayStartMs).toISOString(), new Date(dayStartMs + 24 * 3600 * 1000).toISOString()).first();
    if (todayCount && todayCount.n >= OJ_DAILY_LIMIT) {
      return errorResponse(`今天送出次數已達上限（${OJ_DAILY_LIMIT} 次），明天再來練習。`, 429, request);
    }

    let runs;
    let results;
    // 校內伺服器在線時判題走校內（自製 Java 判題，early-stop）；離線/逾時/失敗
    // 自動退回免費 Judge0，學員無感。校內結果 runs 格式與 Judge0 相同。
    const schoolJudge = await runServerJob(env, "judge", {
      code: body.code,
      tests: problem.tests.map((t) => ({ input: t.input, output: t.output })),
      floatTolerance: problem.floatTolerance ?? null,
      timeLimitMs: 5000,
    }, 45_000).catch(() => null);
    if (schoolJudge && schoolJudge.ok && schoolJudge.result
        && Array.isArray(schoolJudge.result.runs) && schoolJudge.result.runs.length > 0) {
      runs = schoolJudge.result.runs;
      results = [];
      for (let i = 0; i < runs.length && i < problem.tests.length; i++) {
        const r = runs[i];
        const t = problem.tests[i];
        let verdict;
        if (r.statusId === 6) verdict = "CE";
        else if (r.statusId === 5) verdict = "TLE";
        else if (r.statusId >= 7 && r.statusId <= 12) verdict = "RE";
        else verdict = ojOutputMatches(r.stdout, t.output, problem.floatTolerance) ? "AC" : "WA";
        results.push({ index: i + 1, verdict, timeMs: r.timeMs });
        if (verdict !== "AC") break;
      }
    } else try {
      // 省額度早停（2026-12-16 使用者同意）：依測資順序逐組判，
      // 第一組非 AC（WA/RE/TLE/CE）即停，不再送其餘測資浪費
      // Judge0 額度。相同 stdin 只判一次
      // （快取重用）。Judge0 內部錯誤（13/14）整批回 502、不寫紀錄。
      const byInput = new Map();
      runs = [];
      results = [];
      for (let i = 0; i < problem.tests.length; i++) {
        const t = problem.tests[i];
        let r = byInput.get(t.input);
        if (!r) {
          r = await ojRunOne(env, body.code, t.input);
          byInput.set(t.input, r);
        }
        runs.push(r);
        if (r.statusId === 13 || r.statusId === 14) break;
        let verdict;
        if (r.statusId === 6) verdict = "CE";
        else if (r.statusId === 5) verdict = "TLE";
        else if (r.statusId >= 7 && r.statusId <= 12) verdict = "RE";
        else verdict = ojOutputMatches(r.stdout, t.output, problem.floatTolerance) ? "AC" : "WA";
        results.push({ index: i + 1, verdict, timeMs: r.timeMs });
        if (verdict !== "AC") break; // 早停：其餘測資未判
      }
    } catch (err) {
      if (err instanceof JudgeBusyError) {
        // 排隊／全組冷卻：不硬打上游，請學員稍後再送（不寫送出紀錄、
        // 不計每日次數；10 秒送出間隔仍生效，避免立即重送灌爆佇列）。
        return jsonResponse({
          ok: false, error: "judge_busy",
          message: `判題目前排隊較多，請等約 ${err.retryAfterSeconds} 秒再送出。`,
          retryAfterSeconds: err.retryAfterSeconds,
        }, 503, request);
      }
      return errorResponse("判題服務暫時無法使用，請稍後再試。", 502, request);
    }
    if (runs.some((r) => r.statusId === 13 || r.statusId === 14)) {
      return errorResponse("判題服務暫時無法使用，請稍後再試。", 502, request);
    }

    // results 只含已判組（早停後其餘未判）；total 為全題測資組數，
    // passed 為已通過組數，前端以 passed/total ＋早停註明呈現。
    const total = problem.tests.length;
    const passed = results.filter((r) => r.verdict === "AC").length;
    const failedResult = results.find((r) => r.verdict !== "AC") || null;
    const verdict = failedResult ? failedResult.verdict : "AC";
    const failedIndex = failedResult ? failedResult.index : null;
    const earlyStopped = Boolean(failedResult) && results.length < total;
    const compileError = verdict === "CE"
      ? (runs.find((r) => r.compileOutput)?.compileOutput || "").slice(0, 2000)
      : undefined;
    // 判題回饋（學習系統用）：WA/TLE 回失敗組的 input/expected/actual，
    // RE 回 stderr 摘要；各截斷 500 字，避免大測資灌爆回應。
    const trunc500 = (v) => String(v ?? "").slice(0, 500);
    let failure;
    let runtimeError;
    if (verdict === "WA" || verdict === "TLE") {
      const i = failedIndex - 1;
      failure = {
        index: failedIndex,
        input: trunc500(problem.tests[i].input),
        expected: trunc500(problem.tests[i].output),
        actual: trunc500(runs[i].stdout),
      };
    } else if (verdict === "RE") {
      const i = failedIndex - 1;
      runtimeError = trunc500(runs[i].stderr) || "程式執行時發生錯誤（無錯誤訊息輸出）。";
    }

    const submissionId = newId();
    const createdAt = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO oj_submissions (id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(submissionId, caller.id, caller.name, problem.id, verdict, passed, total, body.code, createdAt).run();
    ojStatsCache = null;
    leaderboardCache = null;

    return jsonResponse({
      ok: true, submissionId, verdict, passed, total, results,
      earlyStopped, failedIndex,
      ...(compileError ? { compileError } : {}),
      ...(failure ? { failure } : {}),
      ...(runtimeError ? { runtimeError } : {}),
    }, 200, request);
  }


  // ---- 五項功能端點（2026-12-14）----
  if (request.method === "GET" && path === "/api/leaderboard") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const { entries, totalActivityDays } = await computeLeaderboard(env, caller.id);
    const me = entries.find((e) => e.isMe) || null;
    return jsonResponse({
      ok: true, entries, me, totalActivityDays,
      badgeDefs: BADGE_DEFS,
      scoring: "綜合分 = 技能主線完成課數（程式+繪圖+加工+配電氣動+比賽實務+公關行政）×10 + 歷史判題 AC 題數×5（線上判題已移除，歷史分數保留）+ 出席天數×2",
    }, 200, request);
  }

  if (request.method === "GET" && path === "/api/certificate") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const rows = await env.DB.prepare(
      "SELECT lesson_id, updated_at FROM robot_code WHERE profile_id = ? AND passed = 1"
    ).bind(caller.id).all();
    const passed = rows.results.filter((r) => ROBOT_LESSON_IDS.includes(r.lesson_id));
    const completedLessons = new Set(passed.map((r) => r.lesson_id)).size;
    const eligible = completedLessons >= ROBOT_LESSON_IDS.length;
    const completedAt = eligible
      ? passed.map((r) => r.updated_at).sort().pop() : null;
    return jsonResponse({
      ok: true, eligible, name: caller.name,
      completedLessons, totalLessons: ROBOT_LESSON_IDS.length,
      remainingLessons: ROBOT_LESSON_IDS.length - completedLessons,
      completedAt,
    }, 200, request);
  }

  // 公開：官網賽季倒數讀隊伍專屬日期（未設定回空陣列，前端顯示「日期公布後更新」）。
  if (request.method === "GET" && path === "/api/season-calendar") {
    return jsonResponse({ ok: true, teamEvents: await readSeasonEvents(env) }, 200, request);
  }

// 公開：官網隊員/指導老師目錄。只回傳 opt-in 公開者與公開欄位，
  // 絕不含 email/學號/登入資訊；停用/未核准帳號不出現。
  if (request.method === "GET" && path === "/api/public/members") {
    const members = await env.DB.prepare(
      `SELECT pp.profile_id, pp.display_name, pp.bio, pp.groups_json, pp.officer_title,
              pp.socials_json, pp.photo_data, pp.enrollment_year, p.name AS account_name
       FROM public_profiles pp JOIN profiles p ON p.id = pp.profile_id
       LEFT JOIN account_status a ON a.profile_id = p.id
       WHERE pp.is_public = 1 AND p.approval_status = 'approved' AND COALESCE(a.disabled, 0) = 0
       ORDER BY pp.enrollment_year IS NULL ASC, pp.enrollment_year DESC, pp.updated_at ASC`
    ).all();
    const mentors = await env.DB.prepare(
      `SELECT id, name, bio, groups_json, title, socials_json, photo_data
       FROM mentor_profiles WHERE is_public = 1 ORDER BY sort_order ASC, updated_at ASC`
    ).all();
    return jsonResponse({
      ok: true,
      activeMemberCount: await countActiveMembers(env),
      members: members.results.map((r) => publicMemberView(r, r.account_name, { includeEnrollmentYear: true })),
      mentors: mentors.results.map((r) => publicMemberView(r)),
    }, 200, request);
  }

  // 本人公開頁設定（讀取）：未設定回預設關閉的空白表單。
  if (request.method === "GET" && path === "/api/public-profile/me") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const row = await env.DB.prepare(
      "SELECT * FROM public_profiles WHERE profile_id = ?"
    ).bind(caller.id).first();
    return jsonResponse({
      ok: true,
      profile: row ? {
        isPublic: row.is_public === 1,
        displayName: row.display_name, bio: row.bio,
        groups: parseJsonText(row.groups_json, []),
        officerTitle: row.officer_title,
        socials: parseJsonText(row.socials_json, []),
        photoData: row.photo_data,
        enrollmentYear: row.enrollment_year ?? null,
      } : { isPublic: false, displayName: "", bio: "", groups: [], officerTitle: "", socials: [], photoData: null, enrollmentYear: null },
    }, 200, request);
  }

  // 本人公開頁設定（寫入）：只有已加入隊伍（核准+登入）的帳號可設定。
  if (request.method === "POST" && path === "/api/public-profile/me") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    const fields = validatePublicProfileFields(body, { allowEnrollmentYear: true });
    if (!fields) return errorResponse("公開資料格式不正確（入學年份須為 2015–2035 整數或留空；分組/社群連結/照片/長度限制）。", 400, request);
    await env.DB.prepare(
      `INSERT INTO public_profiles (profile_id, is_public, display_name, bio, groups_json, officer_title, socials_json, photo_data, enrollment_year, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(profile_id) DO UPDATE SET is_public = excluded.is_public, display_name = excluded.display_name,
         bio = excluded.bio, groups_json = excluded.groups_json, officer_title = excluded.officer_title,
         socials_json = excluded.socials_json, photo_data = excluded.photo_data,
         enrollment_year = excluded.enrollment_year, updated_at = excluded.updated_at`
    ).bind(caller.id, fields.isPublic, fields.displayName, fields.bio, JSON.stringify(fields.groups),
      fields.officerTitle, JSON.stringify(fields.socials), fields.photoData, fields.enrollmentYear,
      new Date().toISOString()).run();
    await auditLog(env, caller, "public_profile.update", "public_profile", caller.id,
      { isPublic: fields.isPublic === 1 });
    return jsonResponse({ ok: true, isPublic: fields.isPublic === 1 }, 200, request);
  }

  // 幹部/管理員下架不當公開頁（只關公開，不刪本人設定）。
  const takedownMatch = path.match(/^\/api\/admin\/public-profiles\/([^/]+)\/takedown$/);
  if (request.method === "POST" && takedownMatch) {
    const { caller, error } = await requireModerator(request, env);
    if (error) return error;
    const targetId = decodeURIComponent(takedownMatch[1]);
    const upd = await env.DB.prepare(
      "UPDATE public_profiles SET is_public = 0, updated_at = ? WHERE profile_id = ?"
    ).bind(new Date().toISOString(), targetId).run();
    if (!upd.meta || upd.meta.changes === 0) return errorResponse("找不到這個公開頁。", 404, request);
    await auditLog(env, caller, "public_profile.takedown", "public_profile", targetId, {});
    await notifyProfiles(env, [targetId], {
      kind: "security", title: "公開個人資料頁已被下架",
      body: "幹部已將你的公開個人資料頁關閉，如有疑問請聯絡幹部。", url: "/account",
    });
    return jsonResponse({ ok: true }, 200, request);
  }

  // 幹部/管理員代改隊員入學年份（屆次）：只改年份，不動本人其他公開設定與公開開關；
  // 尚無公開資料列者先建一列預設未公開，本人之後在帳號頁可再改。
  const yearMatch = path.match(/^\/api\/admin\/public-profiles\/([^/]+)\/enrollment-year$/);
  if (request.method === "POST" && yearMatch) {
    const { caller, error } = await requireModerator(request, env);
    if (error) return error;
    const targetId = decodeURIComponent(yearMatch[1]);
    const body = await readJson(request);
    const year = isJsonObject(body) ? validateEnrollmentYear(body.enrollmentYear) : { ok: false };
    if (!year.ok) return errorResponse("入學年份須為 2015–2035 整數，或留空清除。", 400, request);
    const target = await env.DB.prepare(
      "SELECT id FROM profiles WHERE id = ? AND approval_status = 'approved'"
    ).bind(targetId).first();
    if (!target) return errorResponse("找不到這位隊員。", 404, request);
    await env.DB.prepare(
      `INSERT INTO public_profiles (profile_id, enrollment_year, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(profile_id) DO UPDATE SET enrollment_year = excluded.enrollment_year,
         updated_at = excluded.updated_at`
    ).bind(targetId, year.value, new Date().toISOString()).run();
    await auditLog(env, caller, "public_profile.enrollment_year", "public_profile", targetId,
      { enrollmentYear: year.value });
    if (targetId !== caller.id) {
      await notifyProfiles(env, [targetId], {
        kind: "security", title: "入學年份（屆次）已由幹部更新",
        body: year.value ? `幹部已將你的入學年份設為 ${year.value}（${year.value} 屆），可在帳號頁確認或修改。`
          : "幹部已清除你的入學年份（屆次），可在帳號頁重新設定。",
        url: "/account",
      });
    }
    return jsonResponse({ ok: true, enrollmentYear: year.value }, 200, request);
  }

  // 幹部/管理員設定隊員在隊狀態：影響官網「目前在隊成員」自動統計。
  // 一般隊員不能改自己或他人的在隊狀態（requireModerator 後端驗證）。
  const activeMatch = path.match(/^\/api\/admin\/public-profiles\/([^/]+)\/active-member$/);
  if (request.method === "POST" && activeMatch) {
    const { caller, error } = await requireModerator(request, env);
    if (error) return error;
    const targetId = decodeURIComponent(activeMatch[1]);
    const body = await readJson(request);
    if (!isJsonObject(body) || typeof body.isActiveMember !== "boolean") {
      return errorResponse("在隊狀態格式不正確（isActiveMember 須為 true 或 false）。", 400, request);
    }
    const target = await env.DB.prepare(
      "SELECT id, is_active_member FROM profiles WHERE id = ? AND approval_status = 'approved'"
    ).bind(targetId).first();
    if (!target) return errorResponse("找不到這位隊員。", 404, request);
    const next = body.isActiveMember ? 1 : 0;
    await env.DB.prepare("UPDATE profiles SET is_active_member = ? WHERE id = ?")
      .bind(next, targetId).run();
    await auditLog(env, caller, "member.active_status", "profile", targetId,
      { isActiveMember: body.isActiveMember });
    if (targetId !== caller.id && target.is_active_member !== next) {
      await notifyProfiles(env, [targetId], {
        kind: "security", title: "在隊狀態已由幹部更新",
        body: body.isActiveMember
          ? "幹部已將你的狀態設為「在隊」，會計入官網目前在隊成員數。"
          : "幹部已將你的狀態設為「不在隊」（例如畢業/離隊），官網目前在隊成員數不再計入；帳號與學習紀錄不受影響。",
        url: "/account",
      });
    }
    return jsonResponse({ ok: true, isActiveMember: body.isActiveMember,
      activeMemberCount: await countActiveMembers(env) }, 200, request);
  }

  // 指導老師管理（幹部/管理員）：老師不需帳號，公開與否由幹部控制。
  if (request.method === "GET" && path === "/api/admin/mentors") {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const rows = await env.DB.prepare(
      "SELECT * FROM mentor_profiles ORDER BY sort_order ASC, updated_at ASC"
    ).all();
    // 隊員清單（含尚未設定公開資料者）：幹部可代改入學年份與下架公開頁。
    // 只回姓名/公開狀態/入學年份，不含 email/學號。
    const pub = await env.DB.prepare(
      `SELECT p.id AS profile_id, COALESCE(pp.is_public, 0) AS is_public, p.name,
              p.is_active_member,
              pp.enrollment_year, (pp.profile_id IS NOT NULL) AS has_profile
       FROM profiles p
       LEFT JOIN public_profiles pp ON pp.profile_id = p.id
       LEFT JOIN account_status a ON a.profile_id = p.id
       WHERE p.approval_status = 'approved' AND COALESCE(a.disabled, 0) = 0
       ORDER BY pp.enrollment_year IS NULL ASC, pp.enrollment_year DESC, p.name ASC`
    ).all();
    return jsonResponse({
      ok: true,
      mentors: rows.results.map((r) => ({
        id: r.id, name: r.name, isPublic: r.is_public === 1, bio: r.bio,
        groups: parseJsonText(r.groups_json, []), officerTitle: r.title,
        socials: parseJsonText(r.socials_json, []), photoData: r.photo_data,
        sortOrder: r.sort_order,
      })),
      activeMemberCount: await countActiveMembers(env),
      memberPages: pub.results.map((r) => ({
        profileId: r.profile_id, name: r.name, isPublic: r.is_public === 1,
        isActiveMember: r.is_active_member !== 0,
        enrollmentYear: r.enrollment_year ?? null, hasProfile: r.has_profile === 1,
      })),
    }, 200, request);
  }

  if (request.method === "POST" && path === "/api/admin/mentors") {
    const { caller, error } = await requireModerator(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!isJsonObject(body)) return errorResponse("指導老師資料格式不正確，請檢查後再試。", 400, request);
    if (body.action === "delete") {
      if (!isNonEmptyString(body.id, 128)) return errorResponse("缺少指導老師編號，請重新整理後再試。", 400, request);
      const del = await env.DB.prepare("DELETE FROM mentor_profiles WHERE id = ?").bind(body.id).run();
      if (!del.meta || del.meta.changes === 0) return errorResponse("找不到這位指導老師。", 404, request);
      await auditLog(env, caller, "mentor.delete", "mentor", body.id, {});
      return jsonResponse({ ok: true }, 200, request);
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 60) return errorResponse("指導老師姓名格式不正確（1–60 字）。", 400, request);
    const fields = validatePublicProfileFields({ ...body, displayName: name, officerTitle: body.officerTitle ?? body.title ?? "" });
    if (!fields) return errorResponse("指導老師資料格式不正確（分組/社群連結/照片/長度限制）。", 400, request);
    const sortOrder = Number.isInteger(body.sortOrder) ? Math.max(-999, Math.min(999, body.sortOrder)) : 0;
    const id = isNonEmptyString(body.id, 128) ? body.id : newId();
    await env.DB.prepare(
      `INSERT INTO mentor_profiles (id, name, is_public, bio, groups_json, title, socials_json, photo_data, sort_order, created_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, is_public = excluded.is_public, bio = excluded.bio,
         groups_json = excluded.groups_json, title = excluded.title, socials_json = excluded.socials_json,
         photo_data = excluded.photo_data, sort_order = excluded.sort_order, updated_at = excluded.updated_at`
    ).bind(id, name, fields.isPublic, fields.bio, JSON.stringify(fields.groups), fields.officerTitle,
      JSON.stringify(fields.socials), fields.photoData, sortOrder, caller.id, new Date().toISOString()).run();
    await auditLog(env, caller, "mentor.upsert", "mentor", id, { isPublic: fields.isPublic === 1 });
    return jsonResponse({ ok: true, id }, 200, request);
  }

  if (request.method === "POST" && path === "/api/admin/season-calendar") {
    const { caller, error } = await requireAdmin(request, env);
    if (error) return error;
    const body = await readJson(request);
    const events = body ? normalizeSeasonEvents(body.events) : null;
    if (!events) return errorResponse("賽季日期格式不正確（標題必填、日期需為 YYYY-MM-DD、結束日不可早於開始日、最多 30 筆）。", 400, request);
    await env.DB.prepare(
      "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
    ).bind(SEASON_CALENDAR_KEY, JSON.stringify(events), new Date().toISOString()).run();
    await auditLog(env, caller, "season_calendar.update", "season_calendar", null,
      { eventCount: events.length });
    return jsonResponse({ ok: true, teamEvents: events }, 200, request);
  }

  if (request.method === "GET" && path === "/api/admin/attendance-report") {
    const { error } = await requireModerator(request, env);
    if (error) return error;
    const today = taipeiDateStr(Date.now());
    const defaultFrom = taipeiDateStr(Date.now() - 89 * 24 * 3600 * 1000);
    const from = url.searchParams.get("from") || defaultFrom;
    const to = url.searchParams.get("to") || today;
    const granularity = url.searchParams.get("granularity") === "month" ? "month" : "week";
    if (!isValidDateOnly(from) || !isValidDateOnly(to) || from > to) {
      return errorResponse("期間格式不正確（起訖日期需為 YYYY-MM-DD，且開始日不可晚於結束日）。", 400, request);
    }
    const report = await attendanceReport(env, from, to, granularity);
    return jsonResponse({ ok: true, report }, 200, request);
  }


  // ---- 個人資料與密碼自助修改（2026-12-14）----
  // 改姓名（學號/頭像沿用 /api/team/members/:id/student-id 本人端點）。
  if (request.method === "POST" && path === "/api/auth/profile") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.name, 100) || !body.name.trim()) {
      return errorResponse("姓名格式不正確（1–100 字）。", 400, request);
    }
    await env.DB.prepare("UPDATE profiles SET name = ? WHERE id = ?")
      .bind(body.name.trim(), caller.id).run();
    await auditLog(env, caller, "account.profile_update", "profile", caller.id,
      { from: caller.name || "", to: body.name.trim() });
    const member = await env.DB.prepare(
      "SELECT student_id, avatar_url, team_role FROM team_members WHERE profile_id = ?"
    ).bind(caller.id).first();
    return jsonResponse({
      ok: true,
      profile: {
        ...publicProfile({ ...caller, name: body.name.trim() }),
        teamRole: member ? member.team_role : null,
        student_id: member ? member.student_id : null,
        avatar_url: member ? member.avatar_url : null,
        disabled: false,
      },
    }, 200, request);
  }

  // 自助改密碼：驗舊密碼（錯誤次數鎖定比照登入）、新密碼至少 8 字且
  // 不可與舊密碼相同；改後撤銷其他所有 session，本裝置 session 保留。
  if (request.method === "POST" && path === "/api/auth/change-password") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || typeof body.currentPassword !== "string" || !body.currentPassword) {
      return errorResponse("請輸入目前密碼。", 400, request);
    }
    if (!isStrongEnoughPassword(body.newPassword)) {
      return errorResponse("新密碼至少需要 8 個字。", 400, request);
    }
    if (body.newPassword === body.currentPassword) {
      return errorResponse("新密碼不可與目前密碼相同。", 400, request);
    }
    const rateKey = normalizeEmail(caller.email) || caller.id;
    if (isLocked(await authRateRow(env, rateKey, "change_password"))) {
      return errorResponse("舊密碼錯誤次數過多，請稍後再試。", 429, request);
    }
    const row = await env.DB.prepare(
      "SELECT password_hash, password_salt FROM profiles WHERE id = ?"
    ).bind(caller.id).first();
    const ok = row
      ? await verifyPassword(body.currentPassword, row.password_hash, row.password_salt)
      : false;
    if (!ok) {
      await recordAuthFailure(env, rateKey, "change_password");
      return errorResponse("目前密碼不正確。", 400, request);
    }
    await clearAuthFailures(env, rateKey, "change_password");
    const { passwordHash, passwordSalt } = await hashPassword(body.newPassword);
    await env.DB.prepare(
      "UPDATE profiles SET password_hash = ?, password_salt = ? WHERE id = ?"
    ).bind(passwordHash, passwordSalt, caller.id).run();
    const currentToken = bearerToken(request);
    const currentHash = currentToken ? await sha256Hex(currentToken) : "";
    const revoked = await env.DB.prepare(
      "DELETE FROM sessions WHERE profile_id = ? AND token_hash <> ?"
    ).bind(caller.id, currentHash).run();
    await auditLog(env, caller, "account.change_password", "profile", caller.id,
      { revokedSessions: revoked.meta ? revoked.meta.changes : 0 });
    await notifyProfiles(env, [caller.id], {
      kind: "security", title: "🔐 密碼已變更",
      body: "你的密碼剛剛被變更，其他裝置已登出。若不是你本人操作，請立即聯絡管理者。",
      url: "/account",
    });
    return jsonResponse({
      ok: true, revokedSessions: revoked.meta ? revoked.meta.changes : 0,
    }, 200, request);
  }

  // ---- 站內公告（2026-12-14）----
  // 幹部/管理員發佈、置頂、下架；學員可讀已發佈公告；未登入一律 401
  // （全域閘門）。與 Discord/推播關係：站內公告是正式紀錄，發佈時可勾選
  // 同步 Discord 公告頻道與 Web Push；不勾選就只進站內訊息匣。
  // Discord 頻道新訊息會推播+進訊息匣，但不自動變成站內公告。
  const announcementRecord = (r) => ({
    id: r.id, title: r.title, body: r.body,
    pinned: r.pinned === 1, status: r.status,
    authorId: r.author_id, authorName: r.author_name,
    createdAt: r.created_at, updatedAt: r.updated_at,
  });
  if (request.method === "GET" && path === "/api/announcements") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const canModerateAnn = caller.role === "admin" || (await isOfficer(env, caller.id));
    const includeArchived = canModerateAnn && url.searchParams.get("includeArchived") === "1";
    const rows = includeArchived
      ? await env.DB.prepare(
          "SELECT * FROM announcements ORDER BY pinned DESC, created_at DESC LIMIT 100").all()
      : await env.DB.prepare(
          "SELECT * FROM announcements WHERE status = 'published' ORDER BY pinned DESC, created_at DESC LIMIT 100").all();
    return jsonResponse({
      ok: true, canManage: canModerateAnn,
      announcements: rows.results.map(announcementRecord),
    }, 200, request);
  }

  if (request.method === "POST" && path === "/api/announcements") {
    const { caller, error } = await requireModerator(request, env);
    if (error) return error;
    const body = await readJson(request);
    if (!body || !isNonEmptyString(body.title, 200) || !body.title.trim()) {
      return errorResponse("公告標題格式不正確（1–200 字）。", 400, request);
    }
    if (body.body != null && (typeof body.body !== "string" || body.body.length > 10000)) {
      return errorResponse("公告內文過長（最多 10000 字）。", 400, request);
    }
    if ((await windowRateCount(env, caller.id, "announcement", 3600_000)) >= 20) {
      return errorResponse("公告發佈太頻繁，請稍後再試。", 429, request);
    }
    await bumpWindowRate(env, caller.id, "announcement", 3600_000);
    const now = new Date().toISOString();
    const id = newId();
    const title = body.title.trim();
    const text = typeof body.body === "string" ? body.body.trim() : "";
    await env.DB.prepare(
      `INSERT INTO announcements
         (id, title, body, pinned, status, author_id, author_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'published', ?, ?, ?, ?)`
    ).bind(id, title, text, body.pinned === true ? 1 : 0,
      caller.id, caller.name || "", now, now).run();
    const inboxCount = await notifyProfiles(
      env, await approvedMemberIds(env, [caller.id]), {
        kind: "announcement", title: `📢 ${title}`,
        body: text.slice(0, 500), url: "/announcements",
        dedupeKey: `announcement:${id}`,
      });
    let discord = false;
    if (body.syncDiscord === true) {
      discord = await postDiscordAnnouncement(env, { title, body: text, url: "/announcements" });
    }
    let push = { sent: 0, failed: 0, total: 0 };
    if (body.syncPush === true && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
      try {
        push = await sendPushToAll(env, {
          title: `📢 ${title}`, body: text.slice(0, 200), url: "/announcements",
        });
      } catch (err) {
        console.error(`公告推播失敗：${err && err.message ? err.message : err}`);
      }
    }
    await auditLog(env, caller, "announcement.create", "announcement", id,
      { title, pinned: body.pinned === true, syncDiscord: body.syncDiscord === true,
        syncPush: body.syncPush === true, inboxCount });
    const row = await env.DB.prepare("SELECT * FROM announcements WHERE id = ?").bind(id).first();
    return jsonResponse({
      ok: true, announcement: announcementRecord(row), inboxCount, discord, push,
    }, 201, request);
  }

  const announcementMatch = path.match(/^\/api\/announcements\/([^/]+)$/);
  if (announcementMatch && (request.method === "PUT" || request.method === "DELETE")) {
    const { caller, error } = await requireModerator(request, env);
    if (error) return error;
    const annId = decodeURIComponent(announcementMatch[1]);
    const existing = await env.DB.prepare(
      "SELECT * FROM announcements WHERE id = ?").bind(annId).first();
    if (!existing) return errorResponse("找不到這則公告。", 404, request);
    if (request.method === "DELETE") {
      // 永久刪除僅管理員；幹部用下架（status=archived）即可。
      if (caller.role !== "admin") {
        return errorResponse("只有管理者可以永久刪除公告，幹部請用下架。", 403, request);
      }
      await env.DB.prepare("DELETE FROM announcements WHERE id = ?").bind(annId).run();
      await auditLog(env, caller, "announcement.delete", "announcement", annId,
        { title: existing.title });
      return jsonResponse({ ok: true }, 200, request);
    }
    const body = await readJson(request);
    if (!body || typeof body !== "object") return errorResponse("缺少公告內容。", 400, request);
    if (body.title != null && (!isNonEmptyString(body.title, 200) || !body.title.trim())) {
      return errorResponse("公告標題格式不正確（1–200 字）。", 400, request);
    }
    if (body.body != null && (typeof body.body !== "string" || body.body.length > 10000)) {
      return errorResponse("公告內文過長（最多 10000 字）。", 400, request);
    }
    if (body.status != null && body.status !== "published" && body.status !== "archived") {
      return errorResponse("公告狀態必須是 published 或 archived。", 400, request);
    }
    if (body.pinned != null && typeof body.pinned !== "boolean") {
      return errorResponse("置頂狀態格式不正確。", 400, request);
    }
    const now = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE announcements SET
         title = COALESCE(?, title), body = COALESCE(?, body),
         pinned = COALESCE(?, pinned), status = COALESCE(?, status),
         updated_at = ?
       WHERE id = ?`
    ).bind(
      body.title != null ? body.title.trim() : null,
      body.body != null ? body.body.trim() : null,
      body.pinned != null ? (body.pinned ? 1 : 0) : null,
      body.status ?? null, now, annId).run();
    const action = body.status === "archived" && existing.status !== "archived"
      ? "announcement.archive"
      : body.status === "published" && existing.status !== "published"
        ? "announcement.republish" : "announcement.update";
    await auditLog(env, caller, action, "announcement", annId,
      { title: body.title != null ? body.title.trim() : existing.title,
        pinned: body.pinned != null ? body.pinned : existing.pinned === 1 });
    const row = await env.DB.prepare("SELECT * FROM announcements WHERE id = ?").bind(annId).first();
    return jsonResponse({ ok: true, announcement: announcementRecord(row) }, 200, request);
  }

  // ---- 站內通知中心（訊息匣）----
  // 只能讀/標記自己的通知；未讀數供頂欄鈴鐺與側欄徽章。
  const notificationRecord = (r) => ({
    id: r.id, kind: r.kind, title: r.title, body: r.body, url: r.url,
    read: r.read_at !== null, readAt: r.read_at, createdAt: r.created_at,
  });
  if (request.method === "GET" && path === "/api/notifications/unread-count") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM notifications WHERE profile_id = ? AND read_at IS NULL"
    ).bind(caller.id).first();
    return jsonResponse({ ok: true, unreadCount: row ? row.n : 0 }, 200, request);
  }

  if (request.method === "GET" && path === "/api/notifications") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const limitRaw = Number(url.searchParams.get("limit") || 50);
    const limit = Number.isInteger(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 50;
    const unreadOnly = url.searchParams.get("unreadOnly") === "1";
    const rows = unreadOnly
      ? await env.DB.prepare(
          "SELECT * FROM notifications WHERE profile_id = ? AND read_at IS NULL ORDER BY created_at DESC LIMIT ?"
        ).bind(caller.id, limit).all()
      : await env.DB.prepare(
          "SELECT * FROM notifications WHERE profile_id = ? ORDER BY created_at DESC LIMIT ?"
        ).bind(caller.id, limit).all();
    const unread = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM notifications WHERE profile_id = ? AND read_at IS NULL"
    ).bind(caller.id).first();
    return jsonResponse({
      ok: true, unreadCount: unread ? unread.n : 0,
      notifications: rows.results.map(notificationRecord),
    }, 200, request);
  }

  if (request.method === "POST" && path === "/api/notifications/read-all") {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const res = await env.DB.prepare(
      "UPDATE notifications SET read_at = ? WHERE profile_id = ? AND read_at IS NULL"
    ).bind(new Date().toISOString(), caller.id).run();
    return jsonResponse({
      ok: true, marked: res.meta ? res.meta.changes : 0, unreadCount: 0,
    }, 200, request);
  }

  const notificationReadMatch = path.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (request.method === "POST" && notificationReadMatch) {
    const { caller, error } = await requireCaller(request, env);
    if (error) return error;
    const res = await env.DB.prepare(
      "UPDATE notifications SET read_at = COALESCE(read_at, ?) WHERE id = ? AND profile_id = ?"
    ).bind(new Date().toISOString(),
      decodeURIComponent(notificationReadMatch[1]), caller.id).run();
    if (!res.meta || res.meta.changes === 0) {
      return errorResponse("找不到這則通知。", 404, request);
    }
    const unread = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM notifications WHERE profile_id = ? AND read_at IS NULL"
    ).bind(caller.id).first();
    return jsonResponse({ ok: true, unreadCount: unread ? unread.n : 0 }, 200, request);
  }

  // ---- 操作審計紀錄查詢（僅管理員）----
  if (request.method === "GET" && path === "/api/admin/audit-logs") {
    const { error } = await requireAdmin(request, env);
    if (error) return error;
    const limitRaw = Number(url.searchParams.get("limit") || 100);
    const limit = Number.isInteger(limitRaw) ? Math.min(500, Math.max(1, limitRaw)) : 100;
    const action = url.searchParams.get("action") || "";
    if (action && !/^[a-z0-9_.]{1,60}$/.test(action)) {
      return errorResponse("action 格式不正確。", 400, request);
    }
    const rows = action
      ? await env.DB.prepare(
          "SELECT * FROM audit_logs WHERE action = ? ORDER BY created_at DESC LIMIT ?"
        ).bind(action, limit).all()
      : await env.DB.prepare(
          "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?"
        ).bind(limit).all();
    return jsonResponse({
      ok: true,
      auditLogs: rows.results.map((r) => ({
        id: r.id, actorId: r.actor_id, actorName: r.actor_name,
        action: r.action, targetType: r.target_type, targetId: r.target_id,
        detail: parseJsonText(r.detail, {}), createdAt: r.created_at,
      })),
    }, 200, request);
  }

  // ---- 資料匯出備份（僅管理員）----
  // JSON 全量隊務資料 / CSV 單一資料集。不含：密碼 hash/salt、session、
  // 驗證碼、推播訂閱金鑰、app_settings 敏感值（admin_code/加入金鑰/
  // Discord 狀態）。每表上限 5000 列，超限在 truncated 標示。
  if (request.method === "GET" && path === "/api/admin/export") {
    const { caller, error } = await requireAdmin(request, env);
    if (error) return error;
    const format = url.searchParams.get("format") || "json";
    const dataset = url.searchParams.get("dataset") || "";
    const EXPORT_LIMIT = 5000;
    const EXPORT_TABLES = {
      profiles: "SELECT id, name, email, role, approval_status, email_verified, approved_by, approved_at, created_at FROM profiles ORDER BY created_at ASC",
      team_members: "SELECT profile_id, student_id, avatar_url, team_role, updated_at FROM team_members",
      account_status: "SELECT profile_id, disabled, updated_at FROM account_status",
      attendance_logs: "SELECT * FROM attendance_logs ORDER BY check_in_at ASC",
      meetings: "SELECT * FROM meetings ORDER BY meeting_date ASC",
      announcements: "SELECT * FROM announcements ORDER BY created_at ASC",
      courses: "SELECT * FROM courses ORDER BY created_at ASC",
      assignments: "SELECT * FROM assignments ORDER BY created_at ASC",
      submissions: "SELECT * FROM submissions ORDER BY created_at ASC",
      team_assignments: "SELECT * FROM team_assignments ORDER BY created_at ASC",
      team_submissions: "SELECT * FROM team_submissions ORDER BY submitted_at ASC",
      lesson_progress: "SELECT * FROM lesson_progress ORDER BY updated_at ASC",
      robot_code: "SELECT profile_id, lesson_id, code, passed_code, passed, attempts, metrics, updated_at FROM robot_code ORDER BY updated_at ASC",
      track_progress: "SELECT * FROM track_progress ORDER BY updated_at ASC",
      signoff_submissions: "SELECT * FROM signoff_submissions ORDER BY created_at ASC",
      oj_submissions: "SELECT id, profile_id, profile_name, problem_id, verdict, passed, total, code, created_at FROM oj_submissions ORDER BY created_at ASC",
      ideas: "SELECT * FROM ideas ORDER BY created_at ASC",
      idea_comments: "SELECT * FROM idea_comments ORDER BY created_at ASC",
      discussion_threads: "SELECT * FROM discussion_threads ORDER BY created_at ASC",
      discussion_comments: "SELECT * FROM discussion_comments ORDER BY created_at ASC",
      whiteboards: "SELECT id, title, board_type, event_tag, owner_id, is_public_view, created_at, updated_at FROM whiteboards ORDER BY updated_at ASC",
      settings: "SELECT key, value, updated_at FROM settings",
      quiz_wrong_items: "SELECT id, profile_id, track, lesson_id, lesson_title, question, wrong_count, correct_streak, review_level, last_wrong_at, next_review_at, mastered_at, created_at, updated_at FROM quiz_wrong_items ORDER BY created_at ASC",
      code_reviews: "SELECT id, profile_id, lesson_id, author_id, author_name, author_role, parent_id, body, created_at, updated_at FROM code_reviews ORDER BY created_at ASC",
      // 證書分享不匯出 token（分享能力連結視同密鑰）。
      certificate_shares: "SELECT id, profile_id, track, is_public, created_at, updated_at FROM certificate_shares ORDER BY created_at ASC",
      audit_logs: "SELECT * FROM audit_logs ORDER BY created_at ASC",
    };
    if (format !== "json" && format !== "csv") {
      return errorResponse("format 必須是 json 或 csv。", 400, request);
    }
    if (format === "csv" && !EXPORT_TABLES[dataset]) {
      return errorResponse(
        `CSV 匯出請指定 dataset（${Object.keys(EXPORT_TABLES).join("、")}）。`, 400, request);
    }
    // 先寫審計，匯出內容才包含本次匯出紀錄。
    await auditLog(env, caller, "data.export", "export", null,
      { format, dataset: format === "csv" ? dataset : "all" });
    const existingTables = new Set(
      (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all())
        .results.map((r) => r.name));
    const stamp = taipeiDateStr(Date.now()); // 檔名日期用台北日，凌晨匯出不差一天
    if (format === "csv") {
      if (!existingTables.has(dataset)) {
        return errorResponse("這個資料集目前不存在，請重新整理後再試；若持續發生請聯絡管理者。", 404, request);
      }
      const rows = (await env.DB.prepare(
        `${EXPORT_TABLES[dataset]} LIMIT ${EXPORT_LIMIT + 1}`).all()).results;
      const truncated = rows.length > EXPORT_LIMIT;
      const data = truncated ? rows.slice(0, EXPORT_LIMIT) : rows;
      const columns = data.length > 0 ? Object.keys(data[0]) : [];
      const esc = (v) => {
        let text = v == null ? "" : String(v);
        // CSV injection 防護：= + - @ | % 開頭（前置空白亦然）加單引號。
        if (/^\s*[=+\-@|%]/.test(text)) text = "'" + text;
        return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
      };
      const content = "﻿" + [
        columns.map(esc).join(","),
        ...data.map((r) => columns.map((c) => esc(r[c])).join(",")),
      ].join("\n");
      return jsonResponse({
        ok: true, format, dataset, rowCount: data.length, truncated,
        filename: `frc7526-${dataset}-${stamp}.csv`,
        contentType: "text/csv;charset=utf-8", content,
      }, 200, request);
    }
    const tables = {};
    const counts = {};
    const truncated = [];
    const missing = [];
    for (const [name, sql] of Object.entries(EXPORT_TABLES)) {
      if (!existingTables.has(name)) { missing.push(name); continue; }
      const rows = (await env.DB.prepare(`${sql} LIMIT ${EXPORT_LIMIT + 1}`).all()).results;
      if (rows.length > EXPORT_LIMIT) truncated.push(name);
      tables[name] = rows.slice(0, EXPORT_LIMIT);
      counts[name] = tables[name].length;
    }
    // app_settings 只匯出非敏感公開設定。
    if (existingTables.has("app_settings")) {
      const rows = (await env.DB.prepare(
        "SELECT key, value, updated_at FROM app_settings WHERE key IN ('github_repo', 'season_calendar')"
      ).all()).results;
      tables.app_settings_public = rows;
      counts.app_settings_public = rows.length;
    }
    return jsonResponse({
      ok: true, format, exportedAt: new Date().toISOString(),
      exportedBy: caller.name || "",
      filename: `frc7526-export-${stamp}.json`,
      counts, truncated, missingTables: missing,
      excluded: [
        "profiles.password_hash / password_salt", "sessions", "email_codes",
        "auth_rate", "push_subscriptions（推播金鑰）",
        "app_settings 敏感值（admin_code、team_join_key、discord_*）",
        "whiteboards.scene_data（僅匯出中繼資料）",
        "certificate_shares.token（證書分享連結）",
      ],
      tables,
    }, 200, request);
  }

  return errorResponse("找不到這個功能路徑，請重新整理後再試。", 404, request);
}
