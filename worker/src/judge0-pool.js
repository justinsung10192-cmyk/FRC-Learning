// Judge0 多帳號／多端點分流層（2026-12-16）。
//
// 目的：全班同時送出時，把每一組測資（= 一次 Judge0 submission）
// 輪流分派到多組合法持有的 Judge0 帳號金鑰／端點，並以保守速率、
// 隨機抖動、失敗冷卻與全域排隊平滑尖峰，降低單一帳號被限流的機率。
// 這不是保證不被封：額度與條款以供應商為準，只能用自己合法持有、
// 且條款允許這樣使用的帳號；請求標頭誠實標示本站，不偽造身分。
//
// 設定（Worker secrets，勿寫進程式碼或 Git）：
//   JUDGE0_KEYS：JSON 陣列。字串 = RapidAPI 金鑰；物件可指定
//     { label, apiKey, baseUrl, host, authHeader, authToken,
//       languageId, perMinute, maxConcurrent, minIntervalMs,
//       dailyLimit, weight }
//   或 JUDGE0_KEY_1..JUDGE0_KEY_10（可配 JUDGE0_BASE_URL_n /
//     JUDGE0_HOST_n / JUDGE0_LABEL_n）。
//   都未設定時維持原行為：單一公開端點 https://ce.judge0.com 無金鑰。
//
// 狀態（冷卻、計數、佇列）存在 Worker isolate 記憶體：同一 isolate
// 內精確，多 isolate 時各算各的，健康端點會標示 scope=isolate。
// 因此速率參數刻意保守，留多實例餘裕。

export const JUDGE0_PUBLIC_BASE = "https://ce.judge0.com";
export const JUDGE0_RAPIDAPI_BASE = "https://judge0-ce.p.rapidapi.com";
export const JUDGE0_RAPIDAPI_HOST = "judge0-ce.p.rapidapi.com";
export const JUDGE0_JAVA_ID = 91;

const MAX_ENDPOINTS = 10;
const AUTH_HEADERS = new Set(["x-rapidapi-key", "x-auth-token", "authorization"]);

export class JudgeBusyError extends Error {
  constructor(retryAfterSeconds, kind = "busy") {
    super("judge busy");
    this.name = "JudgeBusyError";
    this.code = "judge_busy";
    this.kind = kind;
    this.retryAfterSeconds = Math.max(1, Math.ceil(retryAfterSeconds || 10));
  }
}

export class JudgeUnavailableError extends Error {
  constructor(kind = "unavailable", status = null) {
    super("judge unavailable");
    this.name = "JudgeUnavailableError";
    this.code = "judge_unavailable";
    this.kind = kind;
    this.status = status;
  }
}

function clampNumber(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
function clampInt(value, fallback, min, max) {
  return Math.round(clampNumber(value, fallback, min, max));
}
function cleanString(value, max = 512) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : "";
}

function normalizeBaseUrl(raw) {
  const v = cleanString(raw, 512).replace(/\/+$/, "");
  if (!v) return "";
  let u;
  try { u = new URL(v); } catch { return ""; }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) return "";
  if (u.username || u.password) return "";
  return v;
}

function globalLimits(env) {
  return {
    perMinute: clampNumber(env.JUDGE0_PER_MINUTE, 48, 1, 600),
    minIntervalMs: clampNumber(env.JUDGE0_MIN_INTERVAL_MS, 750, 0, 60000),
    jitterMs: clampNumber(env.JUDGE0_JITTER_MS, 250, 0, 10000),
    maxConcurrentPerEndpoint: clampInt(env.JUDGE0_MAX_CONCURRENT_PER_ENDPOINT, 2, 1, 16),
    globalMaxConcurrent: clampInt(env.JUDGE0_GLOBAL_MAX_CONCURRENT, 8, 1, 64),
    globalMinIntervalMs: clampNumber(env.JUDGE0_GLOBAL_MIN_INTERVAL_MS, 100, 0, 10000),
    globalJitterMs: clampNumber(env.JUDGE0_GLOBAL_JITTER_MS, 150, 0, 10000),
    queueMaxWaiting: clampInt(env.JUDGE0_QUEUE_MAX_WAITING, 64, 0, 1000),
    queueWaitMs: clampNumber(env.JUDGE0_QUEUE_WAIT_MS, 30000, 0, 120000),
    maxAttempts: clampInt(env.JUDGE0_MAX_ATTEMPTS, 3, 1, 5),
    dailyLimit: env.JUDGE0_DAILY_LIMIT == null || env.JUDGE0_DAILY_LIMIT === ""
      ? null : clampInt(env.JUDGE0_DAILY_LIMIT, 0, 0, 1000000) || null,
    timeoutMs: clampNumber(env.JUDGE0_TIMEOUT_MS, 30000, 1000, 120000),
  };
}

function normalizeEndpoint(raw, index, limits, errors) {
  let item = raw;
  if (typeof raw === "string") item = { apiKey: raw };
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    errors.push(`entry_${index + 1}_invalid`);
    return null;
  }
  const apiKey = cleanString(item.apiKey ?? item.key ?? item.rapidApiKey, 1024);
  const authToken = cleanString(item.authToken ?? item.token, 1024);
  let baseUrl = normalizeBaseUrl(item.baseUrl ?? item.base ?? item.url);
  let host = cleanString(item.host ?? item.rapidApiHost, 253).toLowerCase();
  if ((item.baseUrl ?? item.base ?? item.url) && !baseUrl) {
    errors.push(`entry_${index + 1}_base_url_invalid`);
    return null;
  }
  if (!baseUrl) {
    // 只給金鑰時預設 RapidAPI Judge0 CE；完全沒給金鑰則是公開端點。
    baseUrl = apiKey ? JUDGE0_RAPIDAPI_BASE : JUDGE0_PUBLIC_BASE;
  }
  const isRapid = /(^|\.)rapidapi\.com$/i.test(new URL(baseUrl).hostname);
  if (isRapid && !host) host = new URL(baseUrl).hostname;
  if (host && !/^[a-z0-9.-]+$/i.test(host)) host = "";

  let authHeader = cleanString(item.authHeader, 64).toLowerCase();
  let authValue = "";
  let authType = "none";
  if (authToken) {
    authHeader = AUTH_HEADERS.has(authHeader) ? authHeader : "x-auth-token";
    authValue = authToken;
    authType = authHeader === "authorization" ? "bearer" : "auth-token";
  } else if (apiKey) {
    authHeader = AUTH_HEADERS.has(authHeader)
      ? authHeader : (isRapid ? "x-rapidapi-key" : "x-auth-token");
    authValue = apiKey;
    authType = authHeader === "x-rapidapi-key" ? "rapidapi-key"
      : authHeader === "authorization" ? "bearer" : "auth-token";
  }
  if (authHeader === "authorization" && authValue && !/^bearer\s+/i.test(authValue)) {
    authValue = `Bearer ${authValue}`;
  }

  const label = cleanString(item.label ?? item.name, 40) || `judge-${index + 1}`;
  return {
    id: `ep-${index + 1}`,
    label,
    baseUrl,
    hostname: new URL(baseUrl).hostname,
    host: isRapid ? host : "",
    authHeader: authValue ? authHeader : "",
    authValue,
    authType,
    languageId: clampInt(item.languageId, JUDGE0_JAVA_ID, 1, 100000),
    perMinute: clampNumber(item.perMinute ?? item.ratePerMinute, limits.perMinute, 1, 600),
    maxConcurrent: clampInt(item.maxConcurrent ?? item.concurrency,
      limits.maxConcurrentPerEndpoint, 1, 16),
    minIntervalMs: clampNumber(item.minIntervalMs, limits.minIntervalMs, 0, 60000),
    dailyLimit: item.dailyLimit == null && item.quotaPerDay == null
      ? limits.dailyLimit
      : (clampInt(item.dailyLimit ?? item.quotaPerDay, 0, 0, 1000000) || null),
    weight: clampInt(item.weight, 1, 1, 5),
  };
}

// 解析 env 設定。回 { endpoints, limits, configErrors, mode }；
// endpoints 不含任何可外洩欄位以外的東西，但含 authValue，
// 呼叫端絕不可把 endpoints 原樣回給前端（健康狀態走 pool.health()）。
export function parseJudge0Config(env = {}) {
  const limits = globalLimits(env);
  const errors = [];
  let rawEntries = [];

  if (typeof env.JUDGE0_KEYS === "string" && env.JUDGE0_KEYS.trim()) {
    try {
      const parsed = JSON.parse(env.JUDGE0_KEYS);
      if (Array.isArray(parsed)) rawEntries = parsed;
      else if (parsed && typeof parsed === "object") rawEntries = [parsed];
      else errors.push("judge0_keys_not_array");
    } catch {
      errors.push("judge0_keys_invalid_json");
    }
  }
  for (let i = 1; i <= MAX_ENDPOINTS; i++) {
    const key = env[`JUDGE0_KEY_${i}`];
    if (typeof key === "string" && key.trim()) {
      rawEntries.push({
        label: env[`JUDGE0_LABEL_${i}`],
        apiKey: key,
        baseUrl: env[`JUDGE0_BASE_URL_${i}`],
        host: env[`JUDGE0_HOST_${i}`],
      });
    }
  }

  const endpoints = [];
  const seen = new Set();
  for (const raw of rawEntries.slice(0, MAX_ENDPOINTS)) {
    const ep = normalizeEndpoint(raw, endpoints.length, limits, errors);
    if (!ep) continue;
    // 同一端點同一把金鑰重複填入只算一組，避免誤以為有兩份額度。
    const dedupeKey = `${ep.baseUrl}\n${ep.authHeader}\n${ep.authValue}`;
    if (seen.has(dedupeKey)) { errors.push("duplicate_endpoint_ignored"); continue; }
    seen.add(dedupeKey);
    ep.id = `ep-${endpoints.length + 1}`;
    endpoints.push(ep);
  }
  if (rawEntries.length > MAX_ENDPOINTS) errors.push("too_many_endpoints_truncated");

  if (endpoints.length === 0) {
    endpoints.push(normalizeEndpoint(
      { label: "public", baseUrl: JUDGE0_PUBLIC_BASE }, 0, limits, []));
  }
  const mode = endpoints.length > 1 ? "multi"
    : endpoints[0].authValue ? "single-key" : "public";
  return { endpoints, limits, configErrors: [...new Set(errors)], mode };
}

function b64Encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
function b64Decode(b64) {
  if (!b64) return "";
  try {
    const bin = atob(b64);
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch { return ""; }
}

function parseRetryAfterMs(headerValue, nowMs) {
  if (!headerValue) return null;
  const secs = Number(headerValue);
  if (Number.isFinite(secs) && secs >= 0) return Math.min(secs * 1000, 3600_000);
  const at = Date.parse(headerValue);
  if (!Number.isNaN(at)) return Math.min(Math.max(at - nowMs, 0), 3600_000);
  return null;
}

export function createJudge0Pool(config, options = {}) {
  const limits = config.limits;
  const now = options.now || (() => Date.now());
  const random = options.random || Math.random;
  let fetchImpl = options.fetchImpl || ((...args) => globalThis.fetch(...args));

  const states = config.endpoints.map((ep) => ({
    ep,
    running: 0,
    nextStartAt: 0,
    tokens: Math.min(4, Math.max(1, ep.perMinute / 10)),
    lastRefillAt: now(),
    coolingUntil: 0,
    attempts: 0,
    success: 0,
    failure: 0,
    rateLimited: 0,
    consecutiveFailures: 0,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastErrorKind: null,
    dailyDay: "",
    dailyUsed: 0,
  }));
  // 輪流槽：weight 大的端點在輪流中出現較多次（方案額度不同時用）。
  const slots = [];
  states.forEach((s, i) => { for (let w = 0; w < s.ep.weight; w++) slots.push(i); });
  let cursor = Math.floor(random() * slots.length) % slots.length;
  let globalRunning = 0;
  let globalNextStartAt = 0;
  const queue = [];
  let wakeTimer = null;
  const createdAt = now();

  function refill(s, t) {
    const elapsed = Math.max(0, t - s.lastRefillAt);
    s.lastRefillAt = t;
    const capacity = Math.min(4, Math.max(1, s.ep.perMinute / 10));
    s.tokens = Math.min(capacity, s.tokens + (elapsed / 60000) * s.ep.perMinute);
  }
  function utcDay(t) { return new Date(t).toISOString().slice(0, 10); }
  function dailyReached(s, t) {
    if (s.dailyDay !== utcDay(t)) { s.dailyDay = utcDay(t); s.dailyUsed = 0; }
    return s.ep.dailyLimit != null && s.dailyUsed >= s.ep.dailyLimit;
  }
  // 端點目前不可用的原因與最早可用時間；可用回 null。
  function unavailableUntil(s, t) {
    if (dailyReached(s, t)) {
      const d = new Date(t);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
    }
    if (s.coolingUntil > t) return s.coolingUntil;
    if (s.running >= s.ep.maxConcurrent) return Infinity; // 等執行中結束
    refill(s, t);
    let until = t;
    if (s.nextStartAt > until) until = s.nextStartAt;
    if (globalNextStartAt > until) until = globalNextStartAt;
    if (s.tokens < 1) {
      until = Math.max(until, t + ((1 - s.tokens) / s.ep.perMinute) * 60000);
    }
    return until > t ? until : null;
  }

  function scheduleWake(delayMs) {
    if (wakeTimer != null) return;
    const delay = Math.min(Math.max(delayMs, 1), 60000);
    wakeTimer = setTimeout(() => { wakeTimer = null; pump(); }, delay);
  }

  function pickEndpoint(job, t) {
    for (let step = 0; step < slots.length; step++) {
      const idx = slots[(cursor + step) % slots.length];
      const s = states[idx];
      if (job.tried.has(s.ep.id)) continue;
      if (unavailableUntil(s, t) === null) {
        cursor = (cursor + step + 1) % slots.length;
        return s;
      }
    }
    return null;
  }
  function earliestAvailable(job, t) {
    let earliest = Infinity;
    for (const s of states) {
      if (job.tried.has(s.ep.id)) continue;
      const until = unavailableUntil(s, t);
      if (until === null) return t;
      // until=Infinity 表示該組只是執行中滿載，結束時間未知但通常很快；
      // 不可拿另一組的長冷卻當最早可用時間而誤判忙碌。
      if (until === Infinity) return Infinity;
      if (until < earliest) earliest = until;
    }
    return earliest;
  }

  function pump() {
    const t = now();
    // 先清掉等太久／確定等不到的 job，回友善忙碌而非硬打上游。
    for (let i = queue.length - 1; i >= 0; i--) {
      const job = queue[i];
      if (t > job.deadline) {
        queue.splice(i, 1);
        clearTimeout(job.timer);
        job.reject(new JudgeBusyError(10, "queue_timeout"));
        continue;
      }
      const earliest = earliestAvailable(job, t);
      if (!states.some((s) => !job.tried.has(s.ep.id))) {
        // 所有端點都已試過：依最後失敗種類回忙碌或不可用，不再重打。
        queue.splice(i, 1);
        clearTimeout(job.timer);
        job.reject(job.lastError || new JudgeBusyError(10));
      } else if (earliest > job.deadline && earliest !== Infinity) {
        // earliest=Infinity 代表端點只是執行中滿載，等它結束或等到
        // deadline 由上方逾時處理，不可提早誤判忙碌。
        queue.splice(i, 1);
        clearTimeout(job.timer);
        job.reject(new JudgeBusyError((earliest - t) / 1000, "cooling"));
      }
    }
    while (globalRunning < limits.globalMaxConcurrent && queue.length > 0) {
      let assigned = false;
      for (let i = 0; i < queue.length; i++) {
        const job = queue[i];
        const s = pickEndpoint(job, now());
        if (!s) continue;
        queue.splice(i, 1);
        clearTimeout(job.timer);
        assigned = true;
        void execute(job, s);
        break;
      }
      if (!assigned) break;
    }
    if (queue.length === 0 && wakeTimer != null) {
      clearTimeout(wakeTimer);
      wakeTimer = null;
    }
    if (queue.length > 0) {
      const t2 = now();
      let wake = Infinity;
      for (const job of queue) {
        const e = earliestAvailable(job, t2);
        if (e !== Infinity && e > t2 && e < wake) wake = e;
      }
      if (wake !== Infinity) scheduleWake(wake - t2);
      else scheduleWake(250); // 等執行中 job 結束時再 pump，這裡只是保險
    }
  }

  function coolDown(s, kind, retryAfterMs) {
    const t = now();
    let ms;
    if (kind === "quota") ms = Math.max(retryAfterMs || 0, 2 * 3600_000);
    else if (kind === "rate_limited") ms = Math.max(retryAfterMs || 0, 60_000);
    else if (kind === "auth") ms = Math.max(retryAfterMs || 0, 1800_000);
    else if (kind === "not_found") ms = 1800_000;
    else if (kind === "bad_request") ms = 300_000;
    else if (kind === "internal") ms = 10_000;
    else ms = Math.min(300_000, 15_000 * 2 ** Math.max(0, s.consecutiveFailures - 1));
    ms += Math.floor(random() * Math.min(5000, ms * 0.1));
    s.coolingUntil = Math.max(s.coolingUntil, t + ms);
    return ms;
  }

  async function execute(job, s) {
    const t = now();
    s.running++;
    globalRunning++;
    s.attempts++;
    if (s.dailyDay !== utcDay(t)) { s.dailyDay = utcDay(t); s.dailyUsed = 0; }
    s.dailyUsed++;
    refill(s, t);
    s.tokens = Math.max(0, s.tokens - 1);
    s.nextStartAt = t + s.ep.minIntervalMs + random() * limits.jitterMs;
    globalNextStartAt = t + limits.globalMinIntervalMs + random() * limits.globalJitterMs;
    job.attempts++;
    job.tried.add(s.ep.id);

    let outcome;
    try {
      outcome = await callJudge(s, job.code, job.stdin);
    } catch (err) {
      outcome = { error: err };
    }
    s.running--;
    globalRunning--;

    if (!outcome.error) {
      const result = outcome.result;
      if (result.statusId === 13 || result.statusId === 14) {
        // Judge0 內部錯誤：記失敗並冷卻，換一組重試；無其他組時把結果
        // 交回呼叫端（既有流程轉 502），不假裝成功。
        s.failure++;
        s.consecutiveFailures++;
        s.lastFailureAt = now();
        s.lastErrorKind = "internal";
        coolDown(s, "internal", null);
        if (job.attempts < limits.maxAttempts && states.some((x) => !job.tried.has(x.ep.id))) {
          requeue(job);
        } else {
          job.resolve(result);
        }
      } else {
        s.success++;
        s.consecutiveFailures = 0;
        s.lastSuccessAt = now();
        job.resolve(result);
      }
      pump();
      return;
    }

    const err = outcome.error;
    s.failure++;
    s.consecutiveFailures++;
    s.lastFailureAt = now();
    s.lastErrorKind = err.kind || "network";
    if (err.kind === "rate_limited" || err.kind === "quota") s.rateLimited++;
    coolDown(s, err.kind || "network", err.retryAfterMs || null);
    job.lastError = (err.kind === "rate_limited" || err.kind === "quota" || err.kind === "auth")
      ? new JudgeBusyError(Math.max(10, (s.coolingUntil - now()) / 1000), err.kind)
      : new JudgeUnavailableError(err.kind || "network", err.status || null);

    const hasUntried = states.some((x) => !job.tried.has(x.ep.id));
    if (job.attempts < limits.maxAttempts && hasUntried) {
      requeue(job);
    } else {
      job.reject(job.lastError);
    }
    pump();
  }

  function requeue(job) {
    // 重試排到佇列前端但仍受新端點速率／冷卻管制；等待預算重新起算一半，
    // 避免尖峰時一個 job 無限占用。
    job.deadline = now() + Math.max(5000, limits.queueWaitMs / 2);
    job.timer = setTimeout(() => pump(), Math.max(1, job.deadline - now()));
    queue.unshift(job);
  }

  async function callJudge(s, code, stdin) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limits.timeoutMs);
    try {
      const headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        // 誠實標示本站，不冒充瀏覽器。
        "User-Agent": "frc-learning-oj/1.0 (+https://frc-learning.pages.dev)",
      };
      if (s.ep.authHeader && s.ep.authValue) headers[s.ep.authHeader] = s.ep.authValue;
      if (s.ep.host) headers["x-rapidapi-host"] = s.ep.host;
      let res;
      try {
        res = await fetchImpl(`${s.ep.baseUrl}/submissions?base64_encoded=true&wait=true`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            language_id: s.ep.languageId,
            source_code: b64Encode(code),
            stdin: b64Encode(stdin),
            cpu_time_limit: 2,
            wall_time_limit: 5,
            memory_limit: 262144,
          }),
          signal: controller.signal,
        });
      } catch (err) {
        const kind = err && err.name === "AbortError" ? "timeout" : "network";
        throw Object.assign(new Error(kind), { kind });
      }
      const text = await res.text().catch(() => "");
      if (!res.ok) {
        let kind = "http_error";
        if (res.status === 429) {
          kind = /quota|daily|exceeded.*(day|quota)|plan/i.test(text) ? "quota" : "rate_limited";
        } else if (res.status === 401 || res.status === 403) kind = "auth";
        else if (res.status === 404) kind = "not_found";
        else if (res.status === 400 || res.status === 422) kind = "bad_request";
        else if (res.status >= 500) kind = "server_error";
        throw Object.assign(new Error(`judge http ${res.status}`), {
          kind,
          status: res.status,
          retryAfterMs: parseRetryAfterMs(
            res.headers && res.headers.get ? res.headers.get("retry-after") : null, now()),
        });
      }
      let data;
      try { data = JSON.parse(text); } catch {
        throw Object.assign(new Error("judge bad json"), { kind: "server_error", status: res.status });
      }
      return {
        result: {
          statusId: data.status?.id ?? 13,
          stdout: b64Decode(data.stdout),
          stderr: b64Decode(data.stderr),
          compileOutput: b64Decode(data.compile_output),
          timeMs: data.time != null ? Math.round(Number(data.time) * 1000) : null,
        },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function run(code, stdin) {
    return new Promise((resolve, reject) => {
      if (queue.length >= limits.queueMaxWaiting && globalRunning >= limits.globalMaxConcurrent) {
        reject(new JudgeBusyError(15, "queue_full"));
        return;
      }
      const job = {
        code, stdin, resolve, reject,
        attempts: 0, tried: new Set(), lastError: null,
        enqueuedAt: now(),
        deadline: now() + limits.queueWaitMs,
        timer: null,
      };
      job.timer = setTimeout(() => pump(), Math.max(1, limits.queueWaitMs));
      queue.push(job);
      pump();
    });
  }

  function health() {
    const t = now();
    return {
      mode: config.mode,
      scope: "isolate",
      createdAt: new Date(createdAt).toISOString(),
      generatedAt: new Date(t).toISOString(),
      configErrors: config.configErrors,
      queue: {
        running: globalRunning,
        waiting: queue.length,
        globalMaxConcurrent: limits.globalMaxConcurrent,
        queueMaxWaiting: limits.queueMaxWaiting,
        queueWaitMs: limits.queueWaitMs,
      },
      limits: {
        perMinute: limits.perMinute,
        minIntervalMs: limits.minIntervalMs,
        jitterMs: limits.jitterMs,
        maxAttempts: limits.maxAttempts,
      },
      endpoints: states.map((s) => {
        const cooling = s.coolingUntil > t;
        const exhausted = dailyReached(s, t);
        return {
          id: s.ep.id,
          label: s.ep.label,
          hostname: s.ep.hostname,
          authType: s.ep.authType,
          hasKey: Boolean(s.ep.authValue),
          status: exhausted ? "daily-exhausted" : cooling ? "cooling"
            : s.consecutiveFailures > 0 ? "degraded" : "healthy",
          running: s.running,
          attempts: s.attempts,
          success: s.success,
          failure: s.failure,
          rateLimited: s.rateLimited,
          consecutiveFailures: s.consecutiveFailures,
          coolingUntil: cooling ? new Date(s.coolingUntil).toISOString() : null,
          coolingRemainingMs: cooling ? s.coolingUntil - t : 0,
          lastSuccessAt: s.lastSuccessAt ? new Date(s.lastSuccessAt).toISOString() : null,
          lastFailureAt: s.lastFailureAt ? new Date(s.lastFailureAt).toISOString() : null,
          lastErrorKind: s.lastErrorKind,
          perMinute: s.ep.perMinute,
          maxConcurrent: s.ep.maxConcurrent,
          minIntervalMs: s.ep.minIntervalMs,
          dailyLimit: s.ep.dailyLimit,
          dailyUsedApprox: s.dailyUsed,
          weight: s.ep.weight,
        };
      }),
    };
  }

  return {
    run,
    health,
    setFetchImpl(fn) { fetchImpl = fn; },
    _states: states, // 測試用，勿外洩
  };
}

// isolate 內單例：設定指紋相同就沿用（冷卻／計數才有意義），
// secrets 變更（重新部署）會產生新 pool。
let cachedPool = null;
let cachedFingerprint = "";
export function getJudge0Pool(env = {}) {
  const relevant = {};
  for (const k of Object.keys(env).sort()) {
    if (k.startsWith("JUDGE0_")) relevant[k] = env[k];
  }
  const fingerprint = JSON.stringify(relevant);
  if (!cachedPool || fingerprint !== cachedFingerprint) {
    cachedPool = createJudge0Pool(parseJudge0Config(env));
    cachedFingerprint = fingerprint;
  }
  // 測試會替換 globalThis.fetch；正式環境即原生 fetch。
  cachedPool.setFetchImpl((...args) => globalThis.fetch(...args));
  return cachedPool;
}
export function _resetJudge0PoolForTests() {
  cachedPool = null;
  cachedFingerprint = "";
}

// ---- 使用者自備金鑰（2026-12-16）----
// 學員自己的 RapidAPI Judge0 金鑰只經 header 傳入 Worker 代打（保護隱藏
// 測資），不存伺服器、不進資料庫、不寫 log；每次送出建立一次性單組 pool，
// 用完即棄。格式檢查只擋明顯錯誤（空白/控制字元/過短過長），不回顯金鑰。
export function isValidUserJudgeKey(key) {
  return typeof key === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{15,255}$/.test(key);
}
export function createUserJudge0Pool(apiKey, env = {}) {
  // 只沿用速率相關 env，站方金鑰（JUDGE0_KEYS / JUDGE0_KEY_*）絕不混入
  // 使用者 pool，避免學員送出時誤用站方額度或把兩者狀態搞混。
  const cleanEnv = {};
  for (const k of Object.keys(env)) {
    if (k.startsWith("JUDGE0_") && k !== "JUDGE0_KEYS" && !/^JUDGE0_(KEY|BASE_URL|HOST|LABEL)_\d+$/.test(k)) {
      cleanEnv[k] = env[k];
    }
  }
  cleanEnv.JUDGE0_KEYS = JSON.stringify([{ label: "own-key", apiKey }]);
  return createJudge0Pool(parseJudge0Config(cleanEnv));
}
