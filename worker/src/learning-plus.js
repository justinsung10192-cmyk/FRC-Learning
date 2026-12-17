// 學習強化（2026-12-17，migration 0024）：錯題本間隔複習、程式碼審查、
// 成就證書分享。由 index.js 在全域鑑權閘門前分派（公開證書連結需免登入
// 讀取；其餘端點在本模組內逐一 requireCaller / 幹部檢查）。
//
// 邊界：
// - 錯題本僅本人；列表不回正解與詳解，複習答對才給詳解、答錯只給提示。
// - 程式碼審查學員僅看自己、幹部看全部；留言者改刪自己、管理員可刪（審計）。
// - 證書分享預設不公開，本人明確同意（consent）才公開姓名與完成資訊，
//   公開回應不含 email/學號/profile id；資格即時依通過紀錄重算。

export const LEARNING_TRACKS = [
  "programming", "fusion", "machining", "electrical", "competition", "outreach",
];
export const LEARNING_TRACK_LABELS = {
  programming: "程式主線",
  fusion: "繪圖主線（Fusion）",
  machining: "加工主線",
  electrical: "配電與氣動主線",
  competition: "比賽實務主線",
  outreach: "公關行政主線",
};
// 間隔複習：答錯後 10 分鐘首複習，答對依序拉長 1 天 → 3 天 → 7 天，
// 在 7 天間隔答對即精通移出待複習；答錯重置回首間隔（錯次多者 5 分鐘）。
export const REVIEW_INTERVALS_MS = [
  10 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
];
const FIRST_INTERVAL_FAST_MS = 5 * 60 * 1000;
const REVIEW_BODY_MAX = 4000;
const CODE_SNAPSHOT_MAX = 20000;

function isObj(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function str(v, max) {
  return typeof v === "string" && v.length <= max ? v.trim() : null;
}
function normalizeQuestion(q) {
  return String(q || "").trim().replace(/\s+/g, " ");
}
function newShareToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function handleLearningRoutes(request, env, path, url, deps) {
  const {
    jsonResponse, errorResponse, readJson, requireCaller, isOfficer,
    auditLog, notifyProfiles, pushToProfiles, newId, parseJsonText,
    sha256Hex, getActiveCourse, robotLessonIds, trackLessonIds,
  } = deps;
  const isPublicCert = path.startsWith("/api/public/certificate/");
  if (!path.startsWith("/api/learning/") && !isPublicCert) return null;
  const nowIso = () => new Date().toISOString();
  const lessonIdsFor = (track) =>
    track === "programming" ? robotLessonIds : (trackLessonIds[track] || []);
  const isValidLesson = (track, lessonId) =>
    LEARNING_TRACKS.includes(track) &&
    typeof lessonId === "string" && lessonIdsFor(track).includes(lessonId);

  // ---- 證書資格（即時重算，六主線）----
  async function certificateStatus(profileId) {
    const out = {};
    const robotRows = await env.DB.prepare(
      "SELECT lesson_id, updated_at FROM robot_code WHERE profile_id = ? AND passed = 1",
    ).bind(profileId).all();
    const robotPassed = robotRows.results.filter((r) => robotLessonIds.includes(r.lesson_id));
    const robotDone = new Set(robotPassed.map((r) => r.lesson_id)).size;
    out.programming = {
      track: "programming", label: LEARNING_TRACK_LABELS.programming,
      completedLessons: robotDone, totalLessons: robotLessonIds.length,
      eligible: robotDone >= robotLessonIds.length,
      completedAt: robotDone >= robotLessonIds.length
        ? robotPassed.map((r) => r.updated_at).sort().pop() || null : null,
    };
    const trackRows = await env.DB.prepare(
      "SELECT track, lesson_id, updated_at FROM track_progress WHERE profile_id = ? AND status = 'passed'",
    ).bind(profileId).all();
    for (const track of LEARNING_TRACKS.slice(1)) {
      const ids = lessonIdsFor(track);
      const passed = trackRows.results.filter(
        (r) => r.track === track && ids.includes(r.lesson_id));
      const done = new Set(passed.map((r) => r.lesson_id)).size;
      out[track] = {
        track, label: LEARNING_TRACK_LABELS[track],
        completedLessons: done, totalLessons: ids.length,
        eligible: done >= ids.length,
        completedAt: done >= ids.length
          ? passed.map((r) => r.updated_at).sort().pop() || null : null,
      };
    }
    return out;
  }

  // ---- 公開證書連結（免登入；僅本人開啟公開且仍具資格才回姓名）----
  if (isPublicCert) {
    if (request.method !== "GET") return errorResponse("找不到這個功能路徑。", 404, request);
    const token = decodeURIComponent(path.slice("/api/public/certificate/".length));
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) {
      return errorResponse("證書連結不正確或已關閉公開。", 404, request);
    }
    const row = await env.DB.prepare(
      `SELECT cs.profile_id, cs.track, cs.is_public, p.name, p.approval_status,
              COALESCE(a.disabled, 0) AS disabled
       FROM certificate_shares cs JOIN profiles p ON p.id = cs.profile_id
       LEFT JOIN account_status a ON a.profile_id = p.id
       WHERE cs.token = ?`,
    ).bind(token).first();
    if (!row || row.is_public !== 1 || row.approval_status !== "approved" || row.disabled) {
      return errorResponse("證書連結不正確或已關閉公開。", 404, request);
    }
    const status = (await certificateStatus(row.profile_id))[row.track];
    if (!status || !status.eligible) {
      return errorResponse("證書連結不正確或已關閉公開。", 404, request);
    }
    return jsonResponse({
      ok: true,
      certificate: {
        name: row.name || "隊員",
        track: row.track,
        trackLabel: status.label,
        totalLessons: status.totalLessons,
        completedAt: status.completedAt,
      },
    }, 200, request);
  }

  const { caller, error } = await requireCaller(request, env);
  if (error) return error;
  const moderator = caller.role === "admin" || (await isOfficer(env, caller.id));
  const body = (request.method === "POST" || request.method === "PUT")
    ? await readJson(request) : null;
  if ((request.method === "POST" || request.method === "PUT") && !isObj(body)) {
    return errorResponse("缺少內容，請檢查後再試。", 400, request);
  }

  // ================= 錯題本 =================
  const wrongView = (r) => ({
    id: r.id, track: r.track, trackLabel: LEARNING_TRACK_LABELS[r.track],
    lessonId: r.lesson_id, lessonTitle: r.lesson_title,
    question: r.question,
    options: parseJsonText(r.options_json, []),
    hint: r.hint,
    wrongCount: r.wrong_count, correctStreak: r.correct_streak,
    reviewLevel: r.review_level,
    lastWrongAt: r.last_wrong_at, lastReviewedAt: r.last_reviewed_at,
    nextReviewAt: r.next_review_at, masteredAt: r.mastered_at,
    due: !r.mastered_at && new Date(r.next_review_at).getTime() <= Date.now(),
    // 刻意不回 answer_index / explanation：複習答對後才給詳解。
  });

  // 測驗答錯自動收集（前端送出測驗時呼叫）。後端有發布課程內容時以
  // 課程題庫為準核對題目與正解（前端選項洗牌不影響）；無發布內容
  // （種子模式）才採前端快照，與既有前端判題信任邊界一致。
  if (request.method === "POST" && path === "/api/learning/wrong-book/record") {
    const { track, lessonId, questions } = body;
    if (!isValidLesson(track, lessonId) || !Array.isArray(questions)
        || questions.length === 0 || questions.length > 10) {
      return errorResponse("錯題記錄格式不正確，請重新整理後再試。", 400, request);
    }
    let lessonTitle = str(body.lessonTitle, 200) || "";
    let canonical = null; // Map<正規化題目, {options, answerIndex, explanation, hint}>
    try {
      const active = await getActiveCourse(env);
      const content = active && active.content;
      if (content) {
        const lessons = track === "programming"
          ? (content.programming?.lessons || [])
          : (content.tracks?.[track] || []);
        const lesson = lessons.find((l) => l.id === lessonId);
        if (lesson) {
          lessonTitle = String(lesson.title || lessonTitle).slice(0, 200);
          canonical = new Map();
          for (const q of lesson.quiz || []) {
            canonical.set(normalizeQuestion(q.question), {
              options: q.options,
              answerIndex: track === "programming" ? q.answerIndex : q.answer,
              explanation: q.explanation || "",
              hint: q.hint || "",
            });
          }
        }
      }
    } catch { /* 讀不到發布內容時退回前端快照，不擋收集 */ }

    let recorded = 0;
    let rejected = 0;
    const now = Date.now();
    for (const item of questions) {
      if (!isObj(item)) { rejected++; continue; }
      const question = str(item.question, 2000);
      if (!question) { rejected++; continue; }
      let options; let answerIndex; let explanation; let hint;
      const canon = canonical ? canonical.get(normalizeQuestion(question)) : null;
      if (canonical && !canon) { rejected++; continue; }
      if (canon) {
        options = canon.options; answerIndex = canon.answerIndex;
        explanation = String(canon.explanation || "").slice(0, 4000);
        hint = String(canon.hint || "").slice(0, 1000);
        // 前端選項已洗牌：以所選文字判斷是否真的答錯。
        const chosenText = typeof item.chosenText === "string" ? item.chosenText : null;
        if (chosenText !== null && chosenText === options[answerIndex]) {
          rejected++; continue;
        }
      } else {
        options = item.options;
        answerIndex = item.answerIndex;
        explanation = str(item.explanation ?? "", 4000);
        hint = str(item.hint ?? "", 1000);
        if (!Array.isArray(options) || options.length < 2 || options.length > 8
            || !options.every((o) => typeof o === "string" && o.length > 0 && o.length <= 1000)
            || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length
            || explanation === null || hint === null
            || !Number.isInteger(item.chosenIndex)
            || item.chosenIndex === answerIndex
            || item.chosenIndex < 0 || item.chosenIndex >= options.length) {
          rejected++; continue;
        }
      }
      if (!Array.isArray(options) || options.length < 2
          || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) {
        rejected++; continue;
      }
      const questionKey = await sha256Hex(normalizeQuestion(question));
      const existing = await env.DB.prepare(
        `SELECT id, wrong_count FROM quiz_wrong_items
         WHERE profile_id = ? AND track = ? AND lesson_id = ? AND question_key = ?`,
      ).bind(caller.id, track, lessonId, questionKey).first();
      const wrongCount = (existing ? existing.wrong_count : 0) + 1;
      const interval = wrongCount >= 3 ? FIRST_INTERVAL_FAST_MS : REVIEW_INTERVALS_MS[0];
      const nextReviewAt = new Date(now + interval).toISOString();
      if (existing) {
        await env.DB.prepare(
          `UPDATE quiz_wrong_items SET lesson_title = ?, question = ?, options_json = ?,
             answer_index = ?, explanation = ?, hint = ?, wrong_count = ?,
             correct_streak = 0, review_level = 0, last_wrong_at = ?,
             next_review_at = ?, mastered_at = NULL, updated_at = ?
           WHERE id = ?`,
        ).bind(lessonTitle, question, JSON.stringify(options), answerIndex,
          explanation, hint, wrongCount, nowIso(), nextReviewAt, nowIso(),
          existing.id).run();
      } else {
        await env.DB.prepare(
          `INSERT INTO quiz_wrong_items
             (id, profile_id, track, lesson_id, lesson_title, question_key, question,
              options_json, answer_index, explanation, hint, wrong_count,
              correct_streak, review_level, last_wrong_at, last_reviewed_at,
              next_review_at, mastered_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?, NULL, ?, NULL, ?, ?)`,
        ).bind(newId(), caller.id, track, lessonId, lessonTitle, questionKey,
          question, JSON.stringify(options), answerIndex, explanation, hint,
          nowIso(), nextReviewAt, nowIso(), nowIso()).run();
      }
      recorded++;
    }
    return jsonResponse({ ok: true, recorded, rejected }, 200, request);
  }

  if (request.method === "GET" && path === "/api/learning/wrong-book") {
    const status = url.searchParams.get("status") || "active";
    if (!["active", "mastered", "all"].includes(status)) {
      return errorResponse("status 必須是 active、mastered 或 all。", 400, request);
    }
    const where = status === "active" ? "AND mastered_at IS NULL"
      : status === "mastered" ? "AND mastered_at IS NOT NULL" : "";
    const rows = await env.DB.prepare(
      `SELECT * FROM quiz_wrong_items WHERE profile_id = ? ${where}
       ORDER BY mastered_at IS NOT NULL ASC, next_review_at ASC, wrong_count DESC
       LIMIT 500`,
    ).bind(caller.id).all();
    const items = rows.results.map(wrongView);
    const summaryRow = await env.DB.prepare(
      `SELECT
         SUM(CASE WHEN mastered_at IS NULL THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN mastered_at IS NOT NULL THEN 1 ELSE 0 END) AS mastered,
         SUM(CASE WHEN mastered_at IS NULL AND next_review_at <= ? THEN 1 ELSE 0 END) AS due
       FROM quiz_wrong_items WHERE profile_id = ?`,
    ).bind(nowIso(), caller.id).first();
    return jsonResponse({
      ok: true, items,
      summary: {
        active: summaryRow?.active || 0,
        mastered: summaryRow?.mastered || 0,
        due: summaryRow?.due || 0,
      },
      intervalsLabel: "答錯後 10 分鐘首複習，答對依序間隔 1 天、3 天、7 天，之後答對即精通移出；複習答錯重置間隔。",
    }, 200, request);
  }

  const reviewMatch = path.match(/^\/api\/learning\/wrong-book\/([^/]+)\/review$/);
  if (request.method === "POST" && reviewMatch) {
    const row = await env.DB.prepare(
      "SELECT * FROM quiz_wrong_items WHERE id = ? AND profile_id = ?",
    ).bind(decodeURIComponent(reviewMatch[1]), caller.id).first();
    if (!row) return errorResponse("找不到這題錯題（或不是你的錯題）。", 404, request);
    if (row.mastered_at) {
      return jsonResponse({ ok: false, error: "already_mastered",
        message: "這題已精通，不需再複習；測驗再答錯會自動重新加入。" }, 409, request);
    }
    if (new Date(row.next_review_at).getTime() > Date.now()) {
      return jsonResponse({ ok: false, error: "not_due",
        message: "還沒到複習時間，先想一想提示，到期再作答效果更好。",
        nextReviewAt: row.next_review_at }, 409, request);
    }
    const options = parseJsonText(row.options_json, []);
    if (!Number.isInteger(body.chosenIndex) || body.chosenIndex < 0
        || body.chosenIndex >= options.length) {
      return errorResponse("請先選擇一個選項再送出。", 400, request);
    }
    const correct = body.chosenIndex === row.answer_index;
    const now = Date.now();
    if (correct) {
      const nextLevel = row.review_level + 1;
      const mastered = nextLevel >= REVIEW_INTERVALS_MS.length;
      const nextReviewAt = mastered
        ? row.next_review_at
        : new Date(now + REVIEW_INTERVALS_MS[nextLevel]).toISOString();
      await env.DB.prepare(
        `UPDATE quiz_wrong_items SET correct_streak = correct_streak + 1,
           review_level = ?, last_reviewed_at = ?, next_review_at = ?,
           mastered_at = ?, updated_at = ? WHERE id = ?`,
      ).bind(Math.min(nextLevel, REVIEW_INTERVALS_MS.length - 1), nowIso(),
        nextReviewAt, mastered ? nowIso() : null, nowIso(), row.id).run();
      const updated = await env.DB.prepare(
        "SELECT * FROM quiz_wrong_items WHERE id = ?").bind(row.id).first();
      return jsonResponse({
        ok: true, correct: true, mastered,
        // 答對才給正解與詳解。
        correctOption: options[row.answer_index],
        explanation: row.explanation || "",
        item: wrongView(updated),
      }, 200, request);
    }
    const wrongCount = row.wrong_count + 1;
    const interval = wrongCount >= 3 ? FIRST_INTERVAL_FAST_MS : REVIEW_INTERVALS_MS[0];
    await env.DB.prepare(
      `UPDATE quiz_wrong_items SET wrong_count = ?, correct_streak = 0,
         review_level = 0, last_wrong_at = ?, last_reviewed_at = ?,
         next_review_at = ?, updated_at = ? WHERE id = ?`,
    ).bind(wrongCount, nowIso(), nowIso(),
      new Date(now + interval).toISOString(), nowIso(), row.id).run();
    const updated = await env.DB.prepare(
      "SELECT * FROM quiz_wrong_items WHERE id = ?").bind(row.id).first();
    return jsonResponse({
      ok: true, correct: false, mastered: false,
      // 答錯只給提示，不公布正解與詳解。
      hint: row.hint || "回想本課課文與檢核清單裡對應的觀念，再判斷一次。",
      item: wrongView(updated),
    }, 200, request);
  }

  const wrongDeleteMatch = path.match(/^\/api\/learning\/wrong-book\/([^/]+)$/);
  if (request.method === "DELETE" && wrongDeleteMatch) {
    const res = await env.DB.prepare(
      "DELETE FROM quiz_wrong_items WHERE id = ? AND profile_id = ?",
    ).bind(decodeURIComponent(wrongDeleteMatch[1]), caller.id).run();
    if (!res.meta || res.meta.changes === 0) {
      return errorResponse("找不到這題錯題（或不是你的錯題）。", 404, request);
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  // ================= 程式碼審查 =================
  const reviewView = (r) => ({
    id: r.id, profileId: r.profile_id, lessonId: r.lesson_id,
    authorId: r.author_id, authorName: r.author_name, authorRole: r.author_role,
    parentId: r.parent_id, body: r.body,
    ...(r.parent_id ? {} : { codeSnapshot: r.code_snapshot }),
    createdAt: r.created_at, updatedAt: r.updated_at,
    mine: r.author_id === caller.id,
  });
  const authorRoleOf = async (profileId, role) =>
    role === "admin" ? "admin" : (await isOfficer(env, profileId)) ? "officer" : "student";

  // 幹部可批改對象：有程式紀錄的學員（不含 email/學號）。
  if (request.method === "GET" && path === "/api/learning/code-review/targets") {
    if (!moderator) return errorResponse("只有管理者或幹部可以看全員程式碼審查清單。", 403, request);
    const rows = await env.DB.prepare(
      `SELECT rc.profile_id, p.name, rc.lesson_id, rc.passed, rc.attempts,
              rc.updated_at,
              CASE WHEN rc.passed_code IS NOT NULL AND rc.passed_code != '' THEN 1 ELSE 0 END AS has_passed_code,
              (SELECT COUNT(*) FROM code_reviews cr
                WHERE cr.profile_id = rc.profile_id AND cr.lesson_id = rc.lesson_id
                  AND cr.parent_id IS NULL) AS review_count
       FROM robot_code rc JOIN profiles p ON p.id = rc.profile_id
       LEFT JOIN account_status a ON a.profile_id = p.id
       WHERE p.approval_status = 'approved' AND COALESCE(a.disabled, 0) = 0
         AND ((rc.code IS NOT NULL AND rc.code != '')
           OR (rc.passed_code IS NOT NULL AND rc.passed_code != ''))
       ORDER BY p.name ASC, rc.lesson_id ASC LIMIT 1000`,
    ).all();
    return jsonResponse({
      ok: true,
      targets: rows.results.map((r) => ({
        profileId: r.profile_id, name: r.name, lessonId: r.lesson_id,
        passed: r.passed === 1, attempts: r.attempts, updatedAt: r.updated_at,
        hasPassedCode: r.has_passed_code === 1, reviewCount: r.review_count,
        isMe: r.profile_id === caller.id,
      })),
    }, 200, request);
  }

  // 自己收到的審查彙總（學員個人頁；幹部亦可看自己的）。
  if (request.method === "GET" && path === "/api/learning/code-review/mine") {
    const rows = await env.DB.prepare(
      `SELECT lesson_id, COUNT(*) AS threads, MAX(created_at) AS latest_at
       FROM code_reviews WHERE profile_id = ? AND parent_id IS NULL
       GROUP BY lesson_id ORDER BY latest_at DESC`,
    ).bind(caller.id).all();
    return jsonResponse({
      ok: true,
      lessons: rows.results.map((r) => ({
        lessonId: r.lesson_id, threads: r.threads, latestAt: r.latest_at,
      })),
    }, 200, request);
  }

  if (request.method === "GET" && path === "/api/learning/code-review") {
    const profileId = url.searchParams.get("profileId") || caller.id;
    const lessonId = url.searchParams.get("lessonId") || "";
    if (!isValidLesson("programming", lessonId)) {
      return errorResponse("課程不存在，請重新整理後再試。", 400, request);
    }
    if (profileId !== caller.id && !moderator) {
      return errorResponse("學員只能看自己的程式碼審查。", 403, request);
    }
    const owner = await env.DB.prepare(
      "SELECT id, name FROM profiles WHERE id = ?").bind(profileId).first();
    if (!owner) return errorResponse("找不到這個學員。", 404, request);
    const codeRow = await env.DB.prepare(
      `SELECT lesson_id, code, passed_code, passed, attempts, updated_at
       FROM robot_code WHERE profile_id = ? AND lesson_id = ?`,
    ).bind(profileId, lessonId).first();
    const rows = await env.DB.prepare(
      `SELECT * FROM code_reviews WHERE profile_id = ? AND lesson_id = ?
       ORDER BY created_at ASC LIMIT 500`,
    ).bind(profileId, lessonId).all();
    return jsonResponse({
      ok: true,
      student: { profileId: owner.id, name: owner.name },
      lessonId,
      canReview: moderator && profileId !== caller.id,
      code: codeRow ? {
        code: codeRow.code, passedCode: codeRow.passed_code,
        passed: codeRow.passed === 1, attempts: codeRow.attempts,
        updatedAt: codeRow.updated_at,
      } : null,
      reviews: rows.results.map(reviewView),
    }, 200, request);
  }

  if (request.method === "POST" && path === "/api/learning/code-review") {
    const profileId = str(body.profileId, 128);
    const lessonId = str(body.lessonId, 64);
    const text = str(body.body, REVIEW_BODY_MAX);
    if (!profileId || !lessonId || !text || !isValidLesson("programming", lessonId)) {
      return errorResponse("審查內容不完整（需學員、課程與留言，留言上限 4000 字）。", 400, request);
    }
    let parent = null;
    if (body.parentId !== undefined && body.parentId !== null && body.parentId !== "") {
      const parentId = str(body.parentId, 128);
      if (!parentId) return errorResponse("回覆對象不正確。", 400, request);
      parent = await env.DB.prepare(
        "SELECT * FROM code_reviews WHERE id = ?").bind(parentId).first();
      if (!parent || parent.profile_id !== profileId || parent.lesson_id !== lessonId) {
        return errorResponse("找不到要回覆的審查留言。", 404, request);
      }
      // 回覆一律掛在批改串根留言下（單層串，不無限巢狀）。
      if (parent.parent_id) {
        parent = await env.DB.prepare(
          "SELECT * FROM code_reviews WHERE id = ?").bind(parent.parent_id).first();
        if (!parent) return errorResponse("找不到要回覆的審查留言。", 404, request);
      }
      if (profileId !== caller.id && !moderator) {
        return errorResponse("學員只能回覆自己程式的審查。", 403, request);
      }
    } else {
      if (!moderator) {
        return errorResponse("只有管理者或幹部可以對學員程式留言批改；學員可回覆自己收到的審查。", 403, request);
      }
      if (profileId === caller.id) {
        return errorResponse("不可批改自己的程式，請由另一位幹部或管理者審查。", 403, request);
      }
    }
    const owner = await env.DB.prepare(
      `SELECT p.id, p.name FROM profiles p
       LEFT JOIN account_status a ON a.profile_id = p.id
       WHERE p.id = ? AND p.approval_status = 'approved'
         AND COALESCE(a.disabled, 0) = 0`,
    ).bind(profileId).first();
    if (!owner) return errorResponse("找不到這個學員（或帳號未啟用）。", 404, request);
    let snapshot = null;
    if (!parent) {
      const codeRow = await env.DB.prepare(
        "SELECT code, passed_code FROM robot_code WHERE profile_id = ? AND lesson_id = ?",
      ).bind(profileId, lessonId).first();
      snapshot = (codeRow && (codeRow.passed_code || codeRow.code)) || null;
      if (!snapshot) {
        return errorResponse("這位學員本課尚無程式可批改。", 409, request);
      }
      snapshot = String(snapshot).slice(0, CODE_SNAPSHOT_MAX);
    }
    const id = newId();
    await env.DB.prepare(
      `INSERT INTO code_reviews
         (id, profile_id, lesson_id, author_id, author_name, author_role,
          parent_id, body, code_snapshot, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, profileId, lessonId, caller.id, caller.name || "",
      await authorRoleOf(caller.id, caller.role),
      parent ? parent.id : null, text, snapshot, nowIso(), nowIso()).run();
    // 通知：新批改通知學員；回覆通知學員與串根作者（排除自己）。
    const recipients = [...new Set(
      [profileId, parent ? parent.author_id : null]
        .filter((x) => x && x !== caller.id))];
    const title = parent ? "💬 程式碼審查有新回覆" : "📝 收到程式碼審查";
    const notifyBody = `${caller.name || "隊員"}在課程 ${lessonId} ${parent ? "回覆了審查" : "留下了批改"}：${text.slice(0, 120)}`;
    await notifyProfiles(env, recipients, {
      kind: "code_review", title, body: notifyBody,
      url: `/learning-hub?tab=review&lesson=${encodeURIComponent(lessonId)}`,
    });
    try {
      await pushToProfiles(env, recipients, {
        title, body: notifyBody,
        url: `/learning-hub?tab=review&lesson=${encodeURIComponent(lessonId)}`,
      });
    } catch { /* 推播失敗不擋留言 */ }
    const row = await env.DB.prepare(
      "SELECT * FROM code_reviews WHERE id = ?").bind(id).first();
    return jsonResponse({ ok: true, review: reviewView(row) }, 201, request);
  }

  const reviewItemMatch = path.match(/^\/api\/learning\/code-review\/([^/]+)$/);
  if ((request.method === "PUT" || request.method === "DELETE") && reviewItemMatch) {
    const row = await env.DB.prepare(
      "SELECT * FROM code_reviews WHERE id = ?",
    ).bind(decodeURIComponent(reviewItemMatch[1])).first();
    if (!row) return errorResponse("找不到這則審查留言。", 404, request);
    if (request.method === "PUT") {
      if (row.author_id !== caller.id) {
        return errorResponse("只能修改自己的審查留言。", 403, request);
      }
      const text = str(body.body, REVIEW_BODY_MAX);
      if (!text) return errorResponse("留言不可空白（上限 4000 字）。", 400, request);
      await env.DB.prepare(
        "UPDATE code_reviews SET body = ?, updated_at = ? WHERE id = ?",
      ).bind(text, nowIso(), row.id).run();
      const updated = await env.DB.prepare(
        "SELECT * FROM code_reviews WHERE id = ?").bind(row.id).first();
      return jsonResponse({ ok: true, review: reviewView(updated) }, 200, request);
    }
    const isAuthor = row.author_id === caller.id;
    if (!isAuthor && caller.role !== "admin") {
      return errorResponse("只能刪除自己的審查留言；管理員可刪除任何審查留言。", 403, request);
    }
    if (!row.parent_id) {
      await env.DB.prepare("DELETE FROM code_reviews WHERE parent_id = ?").bind(row.id).run();
    }
    await env.DB.prepare("DELETE FROM code_reviews WHERE id = ?").bind(row.id).run();
    await auditLog(env, caller, "learning.code_review_delete", "code_review", row.id, {
      studentId: row.profile_id, lessonId: row.lesson_id,
      authorId: row.author_id || "", byAdmin: caller.role === "admin" && !isAuthor,
      wasThread: !row.parent_id,
    });
    return jsonResponse({ ok: true }, 200, request);
  }

  // ================= 成就證書與分享 =================
  if (request.method === "GET" && path === "/api/learning/certificates") {
    const status = await certificateStatus(caller.id);
    const shares = await env.DB.prepare(
      "SELECT track, token, is_public FROM certificate_shares WHERE profile_id = ?",
    ).bind(caller.id).all();
    const shareByTrack = new Map(shares.results.map((r) => [r.track, r]));
    return jsonResponse({
      ok: true,
      certificates: LEARNING_TRACKS.map((track) => {
        const share = shareByTrack.get(track);
        return {
          ...status[track],
          share: share
            ? { isPublic: share.is_public === 1, path: `/certificate/${share.token}` }
            : { isPublic: false, path: null },
        };
      }),
    }, 200, request);
  }

  const shareMatch = path.match(/^\/api\/learning\/certificates\/([^/]+)\/share(\/regenerate)?$/);
  if (request.method === "POST" && shareMatch) {
    const track = decodeURIComponent(shareMatch[1]);
    if (!LEARNING_TRACKS.includes(track)) {
      return errorResponse("主線不存在。", 404, request);
    }
    const status = (await certificateStatus(caller.id))[track];
    if (!status.eligible) {
      return errorResponse(
        `尚未完成${status.label}全部 ${status.totalLessons} 課，還差 ${status.totalLessons - status.completedLessons} 課才能產生證書分享。`,
        409, request);
    }
    const regenerate = Boolean(shareMatch[2]);
    const existing = await env.DB.prepare(
      "SELECT * FROM certificate_shares WHERE profile_id = ? AND track = ?",
    ).bind(caller.id, track).first();
    let isPublic = existing ? existing.is_public === 1 : false;
    if (!regenerate) {
      if (typeof body.isPublic !== "boolean") {
        return errorResponse("請指定是否公開分享。", 400, request);
      }
      if (body.isPublic && body.consent !== true) {
        return errorResponse("公開證書會顯示你的姓名與完成資訊，請先勾選同意再開啟。", 400, request);
      }
      isPublic = body.isPublic;
    }
    const token = regenerate || !existing ? newShareToken() : existing.token;
    if (existing) {
      await env.DB.prepare(
        `UPDATE certificate_shares SET token = ?, is_public = ?, updated_at = ?
         WHERE id = ?`,
      ).bind(token, isPublic ? 1 : 0, nowIso(), existing.id).run();
    } else {
      await env.DB.prepare(
        `INSERT INTO certificate_shares
           (id, profile_id, track, token, is_public, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(newId(), caller.id, track, token, isPublic ? 1 : 0,
        nowIso(), nowIso()).run();
    }
    await auditLog(env, caller,
      regenerate ? "learning.certificate_share_regenerate"
        : isPublic ? "learning.certificate_share_public"
        : "learning.certificate_share_private",
      "certificate_share", track, { track, isPublic });
    return jsonResponse({
      ok: true, track, isPublic, path: `/certificate/${token}`,
    }, 200, request);
  }

  return errorResponse("找不到這個功能路徑，請重新整理後再試。", 404, request);
}
