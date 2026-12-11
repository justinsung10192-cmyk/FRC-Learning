// FRC 程式教學網站後端：Cloudflare Workers + D1
// API：profiles、assignments、submissions、progress、settings、attempts
// 帳號：本站帳號（姓名＋Email、免密碼），第一個建立的帳號固定為初始管理者。
// CORS 允許前端網域呼叫；正式部署時請把 ALLOW_ORIGIN 改成你的 Pages 網址。

const ALLOW_ORIGIN = "*";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOW_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json"
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders() });
}

function errorResponse(message, status = 400) {
  return jsonResponse({ ok: false, error: message }, status);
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (request.method === "GET" && path === "/api/health") {
      return jsonResponse({ ok: true, service: "frc-learning-api" });
    }

    if (!env.DB) {
      return errorResponse("資料庫尚未設定，請先建立 D1 資料庫並綁定。", 500);
    }

    // ---- 帳號 ----
    if (request.method === "GET" && path === "/api/profiles") {
      const rows = await env.DB.prepare("SELECT id, name, email, role, created_at FROM profiles ORDER BY created_at ASC").all();
      return jsonResponse({ ok: true, profiles: rows.results });
    }

    if (request.method === "POST" && path === "/api/profiles") {
      const body = await readJson(request);
      if (!requireFields(body, ["id", "name", "email"])) return errorResponse("缺少姓名或 Email。");
      const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM profiles").first();
      const role = count.n === 0 ? "admin" : "student";
      await env.DB.prepare(
        "INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING"
      ).bind(body.id, body.name, body.email, role, body.createdAt || new Date().toISOString()).run();
      const row = await env.DB.prepare("SELECT id, name, email, role, created_at FROM profiles WHERE email = ?").bind(body.email).first();
      return jsonResponse({ ok: true, profile: row }, 201);
    }

    const roleMatch = path.match(/^\/api\/profiles\/([^/]+)\/role$/);
    if (request.method === "POST" && roleMatch) {
      const body = await readJson(request);
      if (!body || (body.role !== "admin" && body.role !== "student")) return errorResponse("角色必須是 admin 或 student。");
      await env.DB.prepare("UPDATE profiles SET role = ? WHERE id = ?").bind(body.role, roleMatch[1]).run();
      return jsonResponse({ ok: true });
    }

    // ---- 作業 ----
    if (request.method === "GET" && path === "/api/assignments") {
      const rows = await env.DB.prepare("SELECT * FROM assignments ORDER BY created_at DESC").all();
      return jsonResponse({ ok: true, assignments: rows.results });
    }

    if (request.method === "POST" && path === "/api/assignments") {
      const body = await readJson(request);
      if (!requireFields(body, ["id", "title", "lessonId"])) return errorResponse("缺少作業標題或對應課程。");
      await env.DB.prepare(
        "INSERT INTO assignments (id, title, lesson_id, description, due_date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).bind(body.id, body.title, body.lessonId, body.description || "", body.dueDate || null, body.createdBy || null, body.createdAt || new Date().toISOString()).run();
      return jsonResponse({ ok: true }, 201);
    }

    // ---- 繳交與批改 ----
    if (request.method === "GET" && path === "/api/submissions") {
      const rows = await env.DB.prepare("SELECT * FROM submissions ORDER BY created_at DESC").all();
      return jsonResponse({ ok: true, submissions: rows.results });
    }

    if (request.method === "POST" && path === "/api/submissions") {
      const body = await readJson(request);
      if (!requireFields(body, ["id", "assignmentId", "profileId", "content"])) return errorResponse("缺少繳交內容。");
      await env.DB.prepare(
        "INSERT INTO submissions (id, assignment_id, profile_id, content, score, comment, created_at) VALUES (?, ?, ?, ?, NULL, '', ?)"
      ).bind(body.id, body.assignmentId, body.profileId, body.content, body.createdAt || new Date().toISOString()).run();
      return jsonResponse({ ok: true }, 201);
    }

    const gradeMatch = path.match(/^\/api\/submissions\/([^/]+)\/grade$/);
    if (request.method === "POST" && gradeMatch) {
      const body = await readJson(request);
      const score = Number(body && body.score);
      if (Number.isNaN(score) || score < 0 || score > 100) return errorResponse("分數必須在 0 到 100 之間。");
      await env.DB.prepare("UPDATE submissions SET score = ?, comment = ? WHERE id = ?")
        .bind(score, (body && body.comment) || "", gradeMatch[1]).run();
      return jsonResponse({ ok: true });
    }

    // ---- 進度與程式檢查紀錄 ----
    if (request.method === "POST" && path === "/api/progress") {
      const body = await readJson(request);
      if (!requireFields(body, ["lessonId", "profileId"])) return errorResponse("缺少課程或帳號。");
      await env.DB.prepare(
        "INSERT INTO lesson_progress (profile_id, lesson_id, completed, quiz_score, updated_at) VALUES (?, ?, ?, ?, ?) " +
        "ON CONFLICT(profile_id, lesson_id) DO UPDATE SET completed = COALESCE(excluded.completed, lesson_progress.completed), quiz_score = COALESCE(excluded.quiz_score, lesson_progress.quiz_score), updated_at = excluded.updated_at"
      ).bind(
        body.profileId, body.lessonId,
        body.completed === true ? 1 : (body.completed === false ? 0 : null),
        body.quizScore != null ? Number(body.quizScore) : null,
        new Date().toISOString()
      ).run();
      return jsonResponse({ ok: true });
    }

    if (request.method === "GET" && path === "/api/progress") {
      const profileId = url.searchParams.get("profileId");
      const query = profileId
        ? env.DB.prepare("SELECT * FROM lesson_progress WHERE profile_id = ?").bind(profileId)
        : env.DB.prepare("SELECT * FROM lesson_progress ORDER BY updated_at DESC");
      const rows = await query.all();
      return jsonResponse({ ok: true, progress: rows.results });
    }

    if (request.method === "POST" && path === "/api/attempts") {
      const body = await readJson(request);
      if (!requireFields(body, ["id", "lessonId"])) return errorResponse("缺少課程。");
      await env.DB.prepare(
        "INSERT INTO code_attempts (id, lesson_id, profile_id, passed, total, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(body.id, body.lessonId, body.profileId || null, Number(body.passed) || 0, Number(body.total) || 0, body.createdAt || new Date().toISOString()).run();
      return jsonResponse({ ok: true }, 201);
    }

    // ---- 環境設定 ----
    if (request.method === "GET" && path === "/api/settings") {
      const rows = await env.DB.prepare("SELECT key, value FROM settings").all();
      const settings = {};
      for (const row of rows.results) settings[row.key] = row.value;
      return jsonResponse({ ok: true, settings });
    }

    if (request.method === "POST" && path === "/api/settings") {
      const body = await readJson(request);
      if (!body) return errorResponse("缺少設定內容。");
      const entries = [
        ["wpilibVersion", String(body.wpilibVersion || "")],
        ["javaVersion", String(body.javaVersion || "")],
        ["wheelDiameterMeters", String(body.wheelDiameterMeters ?? "")],
        ["gearRatio", String(body.gearRatio ?? "")],
        ["maxRpm", String(body.maxRpm ?? "")]
      ];
      for (const [key, value] of entries) {
        await env.DB.prepare(
          "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
        ).bind(key, value, new Date().toISOString()).run();
      }
      return jsonResponse({ ok: true });
    }

    return errorResponse("找不到這個 API 路徑。", 404);
  }
};
