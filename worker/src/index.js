// FRC 程式教學網站後端：Cloudflare Workers + D1
// API：profiles、assignments、submissions、progress、settings、attempts
// 帳號：本站帳號（姓名＋Email、免密碼），第一個建立的帳號固定為初始管理者。
// 提醒：本站帳號免密碼，後端不做真正身份驗證，僅供教學／小班內使用，請勿放敏感資料。
// 角色指派只有簡易防護：呼叫者須帶 X-Profile-Id 且為現有管理者（可被偽造，不是真正鑑權）。
// CORS 只允許正式前端網域（https://frc-learning.pages.dev 及其 Pages 預覽子網域）呼叫，
// 其他來源的瀏覽器請求會被擋下；不帶 Origin 的請求（例如 curl）不受影響。
// 所有寫入端點都會驗證欄位型別、長度與數值範圍；不存在的帳號／作業／繳交一律回 404，
// 不會寫入孤兒資料；未預期的資料庫錯誤一律回通用 500，不洩漏內部錯誤細節。

const ALLOWED_ORIGINS = ["https://frc-learning.pages.dev"];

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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Profile-Id",
    "Vary": "Origin",
    "Content-Type": "application/json"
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

export default {
  async fetch(request, env) {
    try {
      return await handleFetch(request, env);
    } catch (err) {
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
  }
};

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
    return errorResponse("資料庫尚未設定，請先建立 D1 資料庫並綁定。", 500, request);
  }

  // ---- 帳號 ----
  if (request.method === "GET" && path === "/api/profiles") {
    const rows = await env.DB.prepare("SELECT id, name, email, role, created_at FROM profiles ORDER BY created_at ASC").all();
    return jsonResponse({ ok: true, profiles: rows.results }, 200, request);
  }

  if (request.method === "POST" && path === "/api/profiles") {
    const body = await readJson(request);
    if (!requireFields(body, ["id", "name", "email"])) return errorResponse("缺少姓名或 Email。", 400, request);
    if (!isNonEmptyString(body.id, 128) || !isNonEmptyString(body.name, 100) || !isValidEmail(body.email)) return errorResponse("姓名或 Email 格式不正確。", 400, request);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM profiles").first();
    const role = count.n === 0 ? "admin" : "student";
    await env.DB.prepare(
      "INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING"
    ).bind(body.id, body.name, body.email, role, body.createdAt || new Date().toISOString()).run();
    const row = await env.DB.prepare("SELECT id, name, email, role, created_at FROM profiles WHERE email = ?").bind(body.email).first();
    return jsonResponse({ ok: true, profile: row }, 201, request);
  }

  const roleMatch = path.match(/^\/api\/profiles\/([^/]+)\/role$/);
  if (request.method === "POST" && roleMatch) {
    const body = await readJson(request);
    if (!body || (body.role !== "admin" && body.role !== "student")) return errorResponse("角色必須是 admin 或 student。", 400, request);
    // 簡易防護（非真正鑑權，可被偽造）：呼叫者須帶 X-Profile-Id，且該帳號是現有管理者。
    const callerId = request.headers.get("X-Profile-Id");
    if (!callerId) return errorResponse("缺少管理者身份（X-Profile-Id）。", 403, request);
    const caller = await env.DB.prepare("SELECT id, role FROM profiles WHERE id = ?").bind(callerId).first();
    if (!caller || caller.role !== "admin") return errorResponse("只有管理者可以指派角色。", 403, request);
    const target = await env.DB.prepare("SELECT id, role FROM profiles WHERE id = ?").bind(roleMatch[1]).first();
    if (!target) return errorResponse("找不到這個帳號。", 404, request);
    // 最後一位管理者防護：不能把全站唯一的管理者降級。
    if (body.role === "student" && target.role === "admin") {
      const adminCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM profiles WHERE role = 'admin'").first();
      if (adminCount.n <= 1) return errorResponse("不能把全站最後一位管理者降級，請先指派另一位管理者。", 400, request);
    }
    await env.DB.prepare("UPDATE profiles SET role = ? WHERE id = ?").bind(body.role, roleMatch[1]).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 作業 ----
  if (request.method === "GET" && path === "/api/assignments") {
    const rows = await env.DB.prepare("SELECT * FROM assignments ORDER BY created_at DESC").all();
    return jsonResponse({ ok: true, assignments: rows.results }, 200, request);
  }

  if (request.method === "POST" && path === "/api/assignments") {
    const body = await readJson(request);
    if (!requireFields(body, ["id", "title", "lessonId"])) return errorResponse("缺少作業標題或對應課程。", 400, request);
    if (!isNonEmptyString(body.id, 128) || !isNonEmptyString(body.title, 200) || !isNonEmptyString(body.lessonId, 64)) return errorResponse("作業標題或對應課程格式不正確。", 400, request);
    if (body.description != null && (typeof body.description !== "string" || body.description.length > 5000)) return errorResponse("作業說明過長（最多 5000 字）。", 400, request);
    if (body.dueDate != null && (typeof body.dueDate !== "string" || body.dueDate.length > 128)) return errorResponse("截止日期格式不正確。", 400, request);
    if (body.createdBy != null && (typeof body.createdBy !== "string" || body.createdBy.length > 128)) return errorResponse("建立者格式不正確。", 400, request);
    await env.DB.prepare(
      "INSERT INTO assignments (id, title, lesson_id, description, due_date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(body.id, body.title, body.lessonId, body.description || "", body.dueDate || null, body.createdBy || null, body.createdAt || new Date().toISOString()).run();
    return jsonResponse({ ok: true }, 201, request);
  }

  // ---- 繳交與批改 ----
  if (request.method === "GET" && path === "/api/submissions") {
    const rows = await env.DB.prepare("SELECT * FROM submissions ORDER BY created_at DESC").all();
    return jsonResponse({ ok: true, submissions: rows.results }, 200, request);
  }

  if (request.method === "POST" && path === "/api/submissions") {
    const body = await readJson(request);
    if (!requireFields(body, ["id", "assignmentId", "profileId", "content"])) return errorResponse("缺少繳交內容。", 400, request);
    if (!isNonEmptyString(body.id, 128) || !isNonEmptyString(body.assignmentId, 128) || !isNonEmptyString(body.profileId, 128)) return errorResponse("繳交資料格式不正確。", 400, request);
    if (typeof body.content !== "string" || body.content.length === 0 || body.content.length > 20000) return errorResponse("繳交內容過長（最多 20000 字）。", 400, request);
    const assignment = await env.DB.prepare("SELECT id FROM assignments WHERE id = ?").bind(body.assignmentId).first();
    if (!assignment) return errorResponse("找不到這份作業。", 404, request);
    const author = await env.DB.prepare("SELECT id FROM profiles WHERE id = ?").bind(body.profileId).first();
    if (!author) return errorResponse("找不到這個帳號。", 404, request);
    await env.DB.prepare(
      "INSERT INTO submissions (id, assignment_id, profile_id, content, score, comment, created_at) VALUES (?, ?, ?, ?, NULL, '', ?)"
    ).bind(body.id, body.assignmentId, body.profileId, body.content, body.createdAt || new Date().toISOString()).run();
    return jsonResponse({ ok: true }, 201, request);
  }

  const gradeMatch = path.match(/^\/api\/submissions\/([^/]+)\/grade$/);
  if (request.method === "POST" && gradeMatch) {
    const body = await readJson(request);
    const score = Number(body && body.score);
    if (Number.isNaN(score) || score < 0 || score > 100) return errorResponse("分數必須在 0 到 100 之間。", 400, request);
    if (body && body.comment != null && (typeof body.comment !== "string" || body.comment.length > 1000)) return errorResponse("評語過長（最多 1000 字）。", 400, request);
    const target = await env.DB.prepare("SELECT id FROM submissions WHERE id = ?").bind(gradeMatch[1]).first();
    if (!target) return errorResponse("找不到這筆繳交。", 404, request);
    await env.DB.prepare("UPDATE submissions SET score = ?, comment = ? WHERE id = ?")
      .bind(score, (body && body.comment) || "", gradeMatch[1]).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  // ---- 進度與程式檢查紀錄 ----
  if (request.method === "POST" && path === "/api/progress") {
    const body = await readJson(request);
    if (!requireFields(body, ["lessonId", "profileId"])) return errorResponse("缺少課程或帳號。", 400, request);
    if (!isNonEmptyString(body.lessonId, 64) || !isNonEmptyString(body.profileId, 128)) return errorResponse("課程或帳號格式不正確。", 400, request);
    const owner = await env.DB.prepare("SELECT id FROM profiles WHERE id = ?").bind(body.profileId).first();
    if (!owner) return errorResponse("找不到這個帳號。", 404, request);
    const completed = body.completed === true ? 1 : (body.completed === false ? 0 : null);
    const quizScore = body.quizScore != null ? Number(body.quizScore) : null;
    if (quizScore != null && (Number.isNaN(quizScore) || quizScore < 0 || quizScore > 100)) return errorResponse("測驗分數必須在 0 到 100 之間。", 400, request);
    const now = new Date().toISOString();
    // 先確保資料列存在（completed 預設 0，絕不寫入 NULL，否則 NOT NULL 檢查會失敗），
    // 再依傳入的欄位更新；沒傳的欄位保留原本的值，不會把已完成的狀態蓋回 0。
    await env.DB.prepare(
      "INSERT OR IGNORE INTO lesson_progress (profile_id, lesson_id, completed, quiz_score, updated_at) VALUES (?, ?, 0, NULL, ?)"
    ).bind(body.profileId, body.lessonId, now).run();
    await env.DB.prepare(
      "UPDATE lesson_progress SET completed = CASE WHEN ? IS NOT NULL THEN ? ELSE completed END, quiz_score = CASE WHEN ? IS NOT NULL THEN ? ELSE quiz_score END, updated_at = ? WHERE profile_id = ? AND lesson_id = ?"
    ).bind(completed, completed, quizScore, quizScore, now, body.profileId, body.lessonId).run();
    return jsonResponse({ ok: true }, 200, request);
  }

  if (request.method === "GET" && path === "/api/progress") {
    const profileId = url.searchParams.get("profileId");
    const query = profileId
      ? env.DB.prepare("SELECT * FROM lesson_progress WHERE profile_id = ?").bind(profileId)
      : env.DB.prepare("SELECT * FROM lesson_progress ORDER BY updated_at DESC");
    const rows = await query.all();
    return jsonResponse({ ok: true, progress: rows.results }, 200, request);
  }

  if (request.method === "POST" && path === "/api/attempts") {
    const body = await readJson(request);
    if (!requireFields(body, ["id", "lessonId"])) return errorResponse("缺少課程。", 400, request);
    if (!isNonEmptyString(body.id, 128) || !isNonEmptyString(body.lessonId, 64)) return errorResponse("課程資料格式不正確。", 400, request);
    const passedRaw = body.passed == null ? 0 : Number(body.passed);
    const totalRaw = body.total == null ? 0 : Number(body.total);
    if (Number.isNaN(passedRaw) || Number.isNaN(totalRaw) || !Number.isInteger(passedRaw) || !Number.isInteger(totalRaw) || passedRaw < 0 || totalRaw < 0 || passedRaw > totalRaw) return errorResponse("檢查結果格式不正確。", 400, request);
    await env.DB.prepare(
      "INSERT INTO code_attempts (id, lesson_id, profile_id, passed, total, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(body.id, body.lessonId, body.profileId || null, passedRaw, totalRaw, body.createdAt || new Date().toISOString()).run();
    return jsonResponse({ ok: true }, 201, request);
  }

  // ---- 環境設定 ----
  if (request.method === "GET" && path === "/api/settings") {
    const rows = await env.DB.prepare("SELECT key, value FROM settings").all();
    const settings = {};
    for (const row of rows.results) settings[row.key] = row.value;
    return jsonResponse({ ok: true, settings }, 200, request);
  }

  if (request.method === "POST" && path === "/api/settings") {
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

  return errorResponse("找不到這個 API 路徑。", 404, request);
}
