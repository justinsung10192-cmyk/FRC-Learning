// 傳承與招募（2026-12-17，migration 0025）：校友牆、歷屆機器人檔案、
// 招募報名表、贊助商專區資料與官網曝光計數。
// 由 index.js 在全域鑑權閘門前分派（公開讀取/報名/計數需免登入；
// 後台端點在本模組內逐一 requireModerator 把關）。
//
// 邊界：
// - 校友預設不公開，本人同意（consent_public=1）才出現在公開 API。
// - 招募報名存 D1、預設不公開、僅幹部/管理員可讀；不自動建帳號、
//   不寄信（Email 未啟用），後續由幹部依聯絡方式主動聯繫。
//   Discord 通知不貼報名者個資，只提醒幹部進後台查看。
// - 贊助等級僅為感謝呈現分類，不對應金額、不承諾回饋。
// - 曝光計數只存日期+指標+次數，不存 IP/裝置/個資。
// - 照片/logo 僅接受 https 連結（校內伺服器未上線，無上傳假象）。

export const RECRUIT_GROUPS = [
  "programming-electrical", "fabrication-design", "pr-admin", "undecided",
];
export const RECRUIT_GROUP_LABELS = {
  "programming-electrical": "程式配電",
  "fabrication-design": "加工繪圖",
  "pr-admin": "公關行政",
  undecided: "還不確定",
};
export const RECRUIT_STATUSES = ["pending", "contacting", "accepted", "rejected"];
export const SPONSOR_TIERS = ["special-thanks", "partner", "supporter"];
export const STAT_METRICS = ["page_view", "sponsor_view"];

const RECRUIT_IP_HOURLY_LIMIT = 5;
const STAT_IP_HOURLY_LIMIT = 120;

function isObj(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
// 回傳修剪後字串；型別錯誤或超長回 null（呼叫端回 400）。
function str(v, max) {
  return typeof v === "string" && v.length <= max ? v.trim() : null;
}
function optInt(v, min, max) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}
function bool01(v) {
  return v === true || v === 1 ? 1 : v === false || v === 0 ? 0 : undefined;
}
function taipeiDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

export async function handleLegacyRoutes(request, env, path, url, deps) {
  const {
    jsonResponse, errorResponse, readJson, requireModerator, moderatorIds,
    notifyProfiles, pushToProfiles, postDiscordAnnouncement, auditLog, newId,
    ipRateKey, windowRateCount, bumpWindowRate, isHttpsUrl,
  } = deps;
  if (!path.startsWith("/api/public/legacy") && !path.startsWith("/api/public/recruit")
    && !path.startsWith("/api/public/stats") && !path.startsWith("/api/admin/legacy")) {
    return null;
  }
  const nowIso = () => new Date().toISOString();
  const urlField = (v) => {
    const s = str(v ?? "", 2048);
    if (s === null) return null;
    if (s !== "" && !isHttpsUrl(s)) return null;
    return s;
  };

  const alumniOut = (r, admin) => ({
    id: r.id, name: r.name, nameEn: r.name_en, cohortYear: r.cohort_year,
    groupLabel: r.group_label, groupLabelEn: r.group_label_en,
    destination: r.destination, destinationEn: r.destination_en,
    photoUrl: r.photo_url, sortOrder: r.sort_order,
    ...(admin ? { consentPublic: r.consent_public === 1, updatedAt: r.updated_at } : {}),
  });
  const robotOut = (r, admin) => ({
    id: r.id, year: r.year, name: r.name, nameEn: r.name_en,
    specs: r.specs, specsEn: r.specs_en, abilities: r.abilities,
    abilitiesEn: r.abilities_en, photoUrl: r.photo_url,
    results: r.results, resultsEn: r.results_en, resultType: r.result_type,
    sortOrder: r.sort_order,
    ...(admin ? { isPublic: r.is_public === 1, updatedAt: r.updated_at } : {}),
  });
  const sponsorOut = (r, admin) => ({
    id: r.id, name: r.name, nameEn: r.name_en, logoUrl: r.logo_url,
    tier: r.tier, year: r.year, yearsLabel: r.years_label,
    sortOrder: r.sort_order,
    ...(admin ? {
      isPublic: r.is_public === 1, internalNote: r.internal_note,
      updatedAt: r.updated_at,
    } : {}),
  });
  const applicationOut = (r) => ({
    id: r.id, name: r.name, school: r.school, grade: r.grade,
    groupInterest: r.group_interest, contact: r.contact, intro: r.intro,
    status: r.status, officerNote: r.officer_note,
    reviewedByName: r.reviewed_by_name, reviewedAt: r.reviewed_at,
    createdAt: r.created_at, updatedAt: r.updated_at,
  });

  // ---- 公開讀取：只回同意公開校友、已公開機器人與贊助商 ----
  if (request.method === "GET" && path === "/api/public/legacy") {
    const [alumni, robots, sponsors] = await Promise.all([
      env.DB.prepare(
        `SELECT * FROM alumni_profiles WHERE consent_public = 1
         ORDER BY cohort_year DESC, sort_order, name LIMIT 300`).all(),
      env.DB.prepare(
        `SELECT * FROM robot_archive WHERE is_public = 1
         ORDER BY year DESC, sort_order LIMIT 100`).all(),
      env.DB.prepare(
        `SELECT * FROM sponsor_records WHERE is_public = 1
         ORDER BY sort_order, name LIMIT 200`).all(),
    ]);
    return jsonResponse({
      ok: true,
      alumni: alumni.results.map((r) => alumniOut(r, false)),
      robots: robots.results.map((r) => robotOut(r, false)),
      sponsors: sponsors.results.map((r) => sponsorOut(r, false)),
    }, 200, request);
  }

  // ---- 招募報名（公開送出）----
  if (request.method === "POST" && path === "/api/public/recruit") {
    const body = await readJson(request);
    if (!isObj(body)) return errorResponse("表單內容不正確，請重新填寫。", 400, request);
    // 蜜罐：真人看不到的欄位被填 = 機器人，假裝成功但不寫入、不通知。
    if (typeof body.website === "string" && body.website.trim() !== "") {
      return jsonResponse({ ok: true }, 201, request);
    }
    const name = str(body.name, 60);
    const school = str(body.school, 80);
    const grade = str(body.grade ?? "", 30);
    const contact = str(body.contact, 120);
    const intro = str(body.intro ?? "", 2000);
    if (!name || !school || !contact || grade === null || intro === null) {
      return errorResponse("請填寫姓名、學校與聯絡方式（欄位長度需在限制內）。", 400, request);
    }
    if (!RECRUIT_GROUPS.includes(body.groupInterest)) {
      return errorResponse("請選擇想加入的組別。", 400, request);
    }
    if (body.consent !== true) {
      return errorResponse("請先勾選同意個資蒐集說明，才能送出報名。", 400, request);
    }
    const ipKey = await ipRateKey(request);
    if ((await windowRateCount(env, ipKey, "recruit_ip", 3600_000)) >= RECRUIT_IP_HOURLY_LIMIT) {
      return errorResponse("送出次數過多，請稍後再試，或直接私訊我們。", 429, request);
    }
    await bumpWindowRate(env, ipKey, "recruit_ip", 3600_000);
    // 同一人短時間重複送出：擋下並提示已收到，避免幹部收到重複名單。
    const dup = await env.DB.prepare(
      `SELECT id FROM recruit_applications
       WHERE name = ? AND contact = ? AND created_at >= ? LIMIT 1`,
    ).bind(name, contact, new Date(Date.now() - 24 * 3600_000).toISOString()).first();
    if (dup) {
      return errorResponse("我們已收到你的報名（24 小時內重複送出），幹部會主動聯繫你，請勿重複填寫。", 409, request);
    }
    const id = newId();
    const now = nowIso();
    await env.DB.prepare(
      `INSERT INTO recruit_applications
         (id, name, school, grade, group_interest, contact, intro, consent_at,
          status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ).bind(id, name, school, grade, body.groupInterest, contact, intro, now, now, now).run();
    // 通知幹部：站內訊息匣 + 推播 + Discord。Discord 不貼個資。
    try {
      const mods = await moderatorIds(env);
      await notifyProfiles(env, mods, {
        kind: "recruit_application", title: "📥 新的招募報名",
        body: `${name}（${school}）報名加入${RECRUIT_GROUP_LABELS[body.groupInterest]}組，請至後台查看並聯繫。`,
        url: "/admin/legacy", dedupeKey: `recruit:${id}`,
      });
      await pushToProfiles(env, mods, {
        title: "📥 新的招募報名",
        body: "有人填寫招募報名表，請至後台查看並聯繫。",
        url: "/admin/legacy",
      });
    } catch (err) {
      console.error(`招募報名幹部通知失敗：${err && err.message ? err.message : err}`);
    }
    try {
      await postDiscordAnnouncement(env, {
        title: "新的招募報名",
        body: "有人填寫官網招募報名表，請幹部至後台「傳承與招募」查看並聯繫（個資不貼 Discord）。",
        url: "/admin/legacy",
      });
    } catch (err) {
      console.error(`招募報名 Discord 通知失敗：${err && err.message ? err.message : err}`);
    }
    return jsonResponse({ ok: true }, 201, request);
  }

  // ---- 曝光計數（公開、無個資）----
  if (request.method === "POST" && path === "/api/public/stats/view") {
    const body = await readJson(request);
    if (!isObj(body) || !STAT_METRICS.includes(body.metric)) {
      return errorResponse("統計指標不正確。", 400, request);
    }
    const ipKey = await ipRateKey(request);
    if ((await windowRateCount(env, ipKey, "stats_ip", 3600_000)) >= STAT_IP_HOURLY_LIMIT) {
      return jsonResponse({ ok: true, counted: false }, 200, request);
    }
    await bumpWindowRate(env, ipKey, "stats_ip", 3600_000);
    await env.DB.prepare(
      `INSERT INTO page_view_stats (day, metric, count) VALUES (?, ?, 1)
       ON CONFLICT(day, metric) DO UPDATE SET count = count + 1`,
    ).bind(taipeiDay(), body.metric).run();
    return jsonResponse({ ok: true, counted: true }, 200, request);
  }

  // ---- 後台（幹部/管理員）----
  if (path.startsWith("/api/admin/legacy")) {
    const { caller, error } = await requireModerator(request, env);
    if (error) return error;

    if (request.method === "GET" && path === "/api/admin/legacy") {
      const since = taipeiDay(new Date(Date.now() - 29 * 24 * 3600_000));
      const [alumni, robots, sponsors, stats, totals, pending] = await Promise.all([
        env.DB.prepare("SELECT * FROM alumni_profiles ORDER BY cohort_year DESC, sort_order, name LIMIT 500").all(),
        env.DB.prepare("SELECT * FROM robot_archive ORDER BY year DESC, sort_order LIMIT 200").all(),
        env.DB.prepare("SELECT * FROM sponsor_records ORDER BY sort_order, name LIMIT 300").all(),
        env.DB.prepare("SELECT day, metric, count FROM page_view_stats WHERE day >= ? ORDER BY day").bind(since).all(),
        env.DB.prepare("SELECT metric, SUM(count) AS total FROM page_view_stats GROUP BY metric").all(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM recruit_applications WHERE status = 'pending'").first(),
      ]);
      return jsonResponse({
        ok: true,
        alumni: alumni.results.map((r) => alumniOut(r, true)),
        robots: robots.results.map((r) => robotOut(r, true)),
        sponsors: sponsors.results.map((r) => sponsorOut(r, true)),
        stats: stats.results,
        statTotals: Object.fromEntries(totals.results.map((r) => [r.metric, r.total])),
        pendingApplications: pending ? pending.n : 0,
      }, 200, request);
    }

    if (request.method === "GET" && path === "/api/admin/legacy/applications") {
      const status = url.searchParams.get("status");
      const rows = status && RECRUIT_STATUSES.includes(status)
        ? await env.DB.prepare(
          "SELECT * FROM recruit_applications WHERE status = ? ORDER BY created_at DESC LIMIT 500",
        ).bind(status).all()
        : await env.DB.prepare(
          "SELECT * FROM recruit_applications ORDER BY created_at DESC LIMIT 500").all();
      await auditLog(env, caller, "recruit.view_list", "recruit_application", null,
        { count: rows.results.length });
      return jsonResponse(
        { ok: true, applications: rows.results.map(applicationOut) }, 200, request);
    }

    const appMatch = path.match(/^\/api\/admin\/legacy\/applications\/([^/]+)$/);
    if (appMatch && request.method === "PUT") {
      const id = decodeURIComponent(appMatch[1]);
      const row = await env.DB.prepare(
        "SELECT * FROM recruit_applications WHERE id = ?").bind(id).first();
      if (!row) return errorResponse("找不到這筆報名。", 404, request);
      const body = await readJson(request);
      if (!isObj(body)) return errorResponse("內容不正確。", 400, request);
      const status = body.status !== undefined ? body.status : row.status;
      const note = body.officerNote !== undefined ? str(body.officerNote, 2000) : row.officer_note;
      if (!RECRUIT_STATUSES.includes(status) || note === null) {
        return errorResponse("狀態或備註不正確。", 400, request);
      }
      const now = nowIso();
      await env.DB.prepare(
        `UPDATE recruit_applications
         SET status = ?, officer_note = ?, reviewed_by = ?, reviewed_by_name = ?,
             reviewed_at = ?, updated_at = ? WHERE id = ?`,
      ).bind(status, note, caller.id, caller.name || "", now, now, id).run();
      await auditLog(env, caller, "recruit.update", "recruit_application", id, { status });
      const updated = await env.DB.prepare(
        "SELECT * FROM recruit_applications WHERE id = ?").bind(id).first();
      return jsonResponse({ ok: true, application: applicationOut(updated) }, 200, request);
    }
    if (appMatch && request.method === "DELETE") {
      const id = decodeURIComponent(appMatch[1]);
      const res = await env.DB.prepare(
        "DELETE FROM recruit_applications WHERE id = ?").bind(id).run();
      if (!res.meta || res.meta.changes === 0) {
        return errorResponse("找不到這筆報名。", 404, request);
      }
      await auditLog(env, caller, "recruit.delete", "recruit_application", id, {});
      return jsonResponse({ ok: true }, 200, request);
    }

    // 通用 CRUD：alumni / robots / sponsors
    const crud = {
      alumni: {
        table: "alumni_profiles", out: alumniOut, label: "校友",
        parse(body, base) {
          const name = body.name !== undefined ? str(body.name, 60) : base?.name;
          const nameEn = body.nameEn !== undefined ? str(body.nameEn, 80) : base?.name_en ?? "";
          const cohortYear = body.cohortYear !== undefined
            ? optInt(body.cohortYear, 1990, 2100) : base?.cohort_year ?? null;
          const groupLabel = body.groupLabel !== undefined ? str(body.groupLabel, 60) : base?.group_label ?? "";
          const groupLabelEn = body.groupLabelEn !== undefined ? str(body.groupLabelEn, 80) : base?.group_label_en ?? "";
          const destination = body.destination !== undefined ? str(body.destination, 300) : base?.destination ?? "";
          const destinationEn = body.destinationEn !== undefined ? str(body.destinationEn, 300) : base?.destination_en ?? "";
          const photoUrl = body.photoUrl !== undefined ? urlField(body.photoUrl) : base?.photo_url ?? "";
          const consent = body.consentPublic !== undefined
            ? bool01(body.consentPublic) : base?.consent_public ?? 0;
          const sortOrder = body.sortOrder !== undefined
            ? optInt(body.sortOrder, -1000, 1000) : base?.sort_order ?? 0;
          if (!name || nameEn === null || cohortYear === undefined || groupLabel === null
            || groupLabelEn === null || destination === null || destinationEn === null
            || photoUrl === null || consent === undefined || sortOrder === undefined
            || sortOrder === null) return null;
          return {
            cols: ["name", "name_en", "cohort_year", "group_label", "group_label_en",
              "destination", "destination_en", "photo_url", "consent_public", "sort_order"],
            vals: [name, nameEn, cohortYear, groupLabel, groupLabelEn, destination,
              destinationEn, photoUrl, consent, sortOrder],
            audit: { consentPublic: consent === 1 },
          };
        },
      },
      robots: {
        table: "robot_archive", out: robotOut, label: "歷屆機器人",
        parse(body, base) {
          const year = body.year !== undefined ? optInt(body.year, 1992, 2100) : base?.year;
          const name = body.name !== undefined ? str(body.name, 80) : base?.name;
          const nameEn = body.nameEn !== undefined ? str(body.nameEn, 100) : base?.name_en ?? "";
          const specs = body.specs !== undefined ? str(body.specs, 2000) : base?.specs ?? "";
          const specsEn = body.specsEn !== undefined ? str(body.specsEn, 2000) : base?.specs_en ?? "";
          const abilities = body.abilities !== undefined ? str(body.abilities, 2000) : base?.abilities ?? "";
          const abilitiesEn = body.abilitiesEn !== undefined ? str(body.abilitiesEn, 2000) : base?.abilities_en ?? "";
          const photoUrl = body.photoUrl !== undefined ? urlField(body.photoUrl) : base?.photo_url ?? "";
          const results = body.results !== undefined ? str(body.results, 1000) : base?.results ?? "";
          const resultsEn = body.resultsEn !== undefined ? str(body.resultsEn, 1000) : base?.results_en ?? "";
          const resultType = body.resultType !== undefined ? body.resultType : base?.result_type ?? "simulated";
          const isPublic = body.isPublic !== undefined ? bool01(body.isPublic) : base?.is_public ?? 0;
          const sortOrder = body.sortOrder !== undefined
            ? optInt(body.sortOrder, -1000, 1000) : base?.sort_order ?? 0;
          if (!year || !name || nameEn === null || specs === null || specsEn === null
            || abilities === null || abilitiesEn === null || photoUrl === null
            || results === null || resultsEn === null
            || !["official", "simulated"].includes(resultType)
            || isPublic === undefined || sortOrder === undefined || sortOrder === null) return null;
          return {
            cols: ["year", "name", "name_en", "specs", "specs_en", "abilities",
              "abilities_en", "photo_url", "results", "results_en", "result_type",
              "is_public", "sort_order"],
            vals: [year, name, nameEn, specs, specsEn, abilities, abilitiesEn, photoUrl,
              results, resultsEn, resultType, isPublic, sortOrder],
            audit: { year, resultType, isPublic: isPublic === 1 },
          };
        },
      },
      sponsors: {
        table: "sponsor_records", out: sponsorOut, label: "贊助商",
        parse(body, base) {
          const name = body.name !== undefined ? str(body.name, 120) : base?.name;
          const nameEn = body.nameEn !== undefined ? str(body.nameEn, 160) : base?.name_en ?? "";
          const logoUrl = body.logoUrl !== undefined ? urlField(body.logoUrl) : base?.logo_url ?? "";
          const tier = body.tier !== undefined ? body.tier : base?.tier ?? "supporter";
          const year = body.year !== undefined ? optInt(body.year, 1990, 2100) : base?.year ?? null;
          const yearsLabel = body.yearsLabel !== undefined ? str(body.yearsLabel, 60) : base?.years_label ?? "";
          const isPublic = body.isPublic !== undefined ? bool01(body.isPublic) : base?.is_public ?? 0;
          const internalNote = body.internalNote !== undefined ? str(body.internalNote, 1000) : base?.internal_note ?? "";
          const sortOrder = body.sortOrder !== undefined
            ? optInt(body.sortOrder, -1000, 1000) : base?.sort_order ?? 0;
          if (!name || nameEn === null || logoUrl === null || !SPONSOR_TIERS.includes(tier)
            || year === undefined || yearsLabel === null || isPublic === undefined
            || internalNote === null || sortOrder === undefined || sortOrder === null) return null;
          return {
            cols: ["name", "name_en", "logo_url", "tier", "year", "years_label",
              "is_public", "internal_note", "sort_order"],
            vals: [name, nameEn, logoUrl, tier, year, yearsLabel, isPublic,
              internalNote, sortOrder],
            audit: { tier, isPublic: isPublic === 1 },
          };
        },
      },
    };

    const crudMatch = path.match(/^\/api\/admin\/legacy\/(alumni|robots|sponsors)(?:\/([^/]+))?$/);
    if (crudMatch) {
      const def = crud[crudMatch[1]];
      const id = crudMatch[2] ? decodeURIComponent(crudMatch[2]) : null;
      if (request.method === "POST" && !id) {
        const body = await readJson(request);
        if (!isObj(body)) return errorResponse("內容不正確。", 400, request);
        const parsed = def.parse(body, null);
        if (!parsed) {
          return errorResponse(`${def.label}欄位不正確（必填、長度、年份或 https 連結格式）。`, 400, request);
        }
        const newRowId = newId();
        const now = nowIso();
        await env.DB.prepare(
          `INSERT INTO ${def.table} (id, ${parsed.cols.join(", ")}, created_by, created_at, updated_at)
           VALUES (?, ${parsed.cols.map(() => "?").join(", ")}, ?, ?, ?)`,
        ).bind(newRowId, ...parsed.vals, caller.id, now, now).run();
        await auditLog(env, caller, `legacy.${crudMatch[1]}_create`, def.table, newRowId, parsed.audit);
        const row = await env.DB.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).bind(newRowId).first();
        return jsonResponse({ ok: true, item: def.out(row, true) }, 201, request);
      }
      if (id && request.method === "PUT") {
        const base = await env.DB.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).bind(id).first();
        if (!base) return errorResponse(`找不到這筆${def.label}資料。`, 404, request);
        const body = await readJson(request);
        if (!isObj(body)) return errorResponse("內容不正確。", 400, request);
        const parsed = def.parse(body, base);
        if (!parsed) {
          return errorResponse(`${def.label}欄位不正確（必填、長度、年份或 https 連結格式）。`, 400, request);
        }
        await env.DB.prepare(
          `UPDATE ${def.table} SET ${parsed.cols.map((c) => `${c} = ?`).join(", ")}, updated_at = ?
           WHERE id = ?`,
        ).bind(...parsed.vals, nowIso(), id).run();
        await auditLog(env, caller, `legacy.${crudMatch[1]}_update`, def.table, id, parsed.audit);
        const row = await env.DB.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).bind(id).first();
        return jsonResponse({ ok: true, item: def.out(row, true) }, 200, request);
      }
      if (id && request.method === "DELETE") {
        const res = await env.DB.prepare(`DELETE FROM ${def.table} WHERE id = ?`).bind(id).run();
        if (!res.meta || res.meta.changes === 0) {
          return errorResponse(`找不到這筆${def.label}資料。`, 404, request);
        }
        await auditLog(env, caller, `legacy.${crudMatch[1]}_delete`, def.table, id, {});
        return jsonResponse({ ok: true }, 200, request);
      }
    }
    return errorResponse("找不到這個功能路徑。", 404, request);
  }

  return errorResponse("找不到這個功能路徑。", 404, request);
}
