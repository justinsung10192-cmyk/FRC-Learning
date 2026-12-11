// FRC 程式教學網站前端主程式
// 帳號：本站帳號（姓名＋Email、免密碼），第一個帳號固定為初始管理者；
//   建立與登入一律以後端 POST /api/profiles 回傳的帳號（id 與角色）為準。
// 資料來源：以後端為準，啟動與切換畫面時從後端讀取帳號、作業、繳交、進度與環境設定；
//   後端連不到時才用瀏覽器 localStorage 備援，並顯示離線提示。
// 進度依帳號分開儲存，切換帳號會讀取該帳號的進度，登出後不再顯示前一位使用者的進度。
// AI 除錯：Key 與端點只存 localStorage，不上傳、不存資料庫。

import { STAGES, LESSONS, getLesson } from "./curriculum.js";
import { createSimulation, SIMULATION_META, flywheelSettlesNearTarget } from "./simulations.js";

const API_BASE = "https://frc-learning-api.justinsung1019-2.workers.dev"; // 後端 Workers 網址
const LS = {
  profile: "frc.profile",
  profiles: "frc.profiles",
  progress: "frc.progress",
  attempts: "frc.attempts",
  assignments: "frc.assignments",
  submissions: "frc.submissions",
  settings: "frc.settings",
  ai: "frc.ai"
};

function loadLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function saveLS(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}
function uid() {
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- 狀態 ----
let currentProfile = loadLS(LS.profile, null);
let currentLesson = null;
let currentSim = null;
let quizAnswers = {};
let backendOnline = true;

// 本機快取：啟動時先用 localStorage，之後以後端資料為準更新。
let profilesCache = loadLS(LS.profiles, []);
let assignmentsCache = loadLS(LS.assignments, []);
let submissionsCache = loadLS(LS.submissions, []);
let settingsCache = loadLS(LS.settings, {});
let allProgressRows = []; // 後端 GET /api/progress 回傳的全部進度列

// 進度以帳號 id 分開儲存：{ [profileId]: { [lessonId]: { completed, quizScore } } }。
// 舊版是扁平格式（直接以課程 id 為 key），第一次載入時搬到目前帳號名下。
function migrateProgress(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const keys = Object.keys(raw);
  const looksFlat = keys.some((k) => LESSONS.some((l) => l.id === k));
  if (!looksFlat) return raw;
  const owner = currentProfile ? currentProfile.id : "guest";
  const migrated = { [owner]: raw };
  saveLS(LS.progress, migrated);
  return migrated;
}
let progressCache = migrateProgress(loadLS(LS.progress, {}));

function progressOwnerId() { return currentProfile ? currentProfile.id : "guest"; }
function myProgress() { return progressCache[progressOwnerId()] || {}; }
function saveMyProgress(map) {
  progressCache[progressOwnerId()] = map;
  saveLS(LS.progress, progressCache);
}

// ---- 後端連線 ----
function setOffline(on) {
  backendOnline = !on;
  const banner = document.getElementById("offline-banner");
  if (banner) banner.classList.toggle("hidden", !on);
}

async function api(path, options = {}) {
  if (!API_BASE) throw new Error("未設定後端網址");
  let res;
  try {
    res = await fetch(API_BASE + path, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
  } catch {
    setOffline(true);
    throw new Error("後端連線失敗，已改用本機儲存");
  }
  if (!res.ok) {
    let message = "後端回應 " + res.status;
    try {
      const data = await res.json();
      if (data && data.error) message = data.error;
    } catch { /* 忽略解析失敗 */ }
    if (res.status >= 500) setOffline(true);
    throw new Error(message);
  }
  setOffline(false);
  return res.json();
}
function apiGet(path) { return api(path); }

function mergeById(serverList, localList) {
  const ids = new Set((serverList || []).map((x) => x.id));
  return [...(serverList || []), ...(localList || []).filter((x) => !ids.has(x.id))];
}

// 從後端讀取全部資料並更新快取；以後端為準，後端連不到時保留本機快取並顯示離線提示。
let refreshing = false;
async function refreshFromBackend() {
  if (refreshing) return;
  refreshing = true;
  try {
    const [profilesRes, assignmentsRes, submissionsRes, progressRes, settingsRes] = await Promise.all([
      apiGet("/api/profiles"),
      apiGet("/api/assignments"),
      apiGet("/api/submissions"),
      apiGet("/api/progress"),
      apiGet("/api/settings")
    ]);
    profilesCache = mergeById(profilesRes.profiles, profilesCache);
    assignmentsCache = mergeById(assignmentsRes.assignments, assignmentsCache);
    submissionsCache = mergeById(submissionsRes.submissions, submissionsCache);
    allProgressRows = progressRes.progress || [];
    if (settingsRes.settings && Object.keys(settingsRes.settings).length > 0) settingsCache = settingsRes.settings;
    saveLS(LS.profiles, profilesCache);
    saveLS(LS.assignments, assignmentsCache);
    saveLS(LS.submissions, submissionsCache);
    saveLS(LS.settings, settingsCache);

    // 進度以後端資料重建（分帳號）；本機有、後端沒有的紀錄補上，不直接丟掉。
    const grouped = {};
    for (const row of allProgressRows) {
      if (!grouped[row.profile_id]) grouped[row.profile_id] = {};
      grouped[row.profile_id][row.lesson_id] = { completed: row.completed === 1, quizScore: row.quiz_score };
    }
    for (const [pid, map] of Object.entries(progressCache)) {
      if (!grouped[pid]) { grouped[pid] = map; continue; }
      for (const [lessonId, entry] of Object.entries(map)) {
        const serverEntry = grouped[pid][lessonId];
        if (!serverEntry) { grouped[pid][lessonId] = entry; continue; }
        if (serverEntry.quizScore == null && entry.quizScore != null) serverEntry.quizScore = entry.quizScore;
        if (!serverEntry.completed && entry.completed) serverEntry.completed = entry.completed;
      }
    }
    progressCache = grouped;
    saveLS(LS.progress, progressCache);

    // 目前帳號以伺服器資料為準（id 與角色）；若本機 id 在後端不存在，
    // 改以 Email 對上伺服器帳號，並把舊 id 下的進度搬過去，避免產生孤兒資料。
    if (currentProfile) {
      const fresh = profilesCache.find((p) => p.id === currentProfile.id)
        || profilesCache.find((p) => p.email === currentProfile.email);
      if (fresh) {
        if (fresh.id !== currentProfile.id) {
          const oldBucket = progressCache[currentProfile.id];
          if (oldBucket) {
            progressCache[fresh.id] = { ...(progressCache[fresh.id] || {}), ...oldBucket };
            delete progressCache[currentProfile.id];
            saveLS(LS.progress, progressCache);
          }
        }
        currentProfile = fresh;
        saveLS(LS.profile, currentProfile);
      }
    }
    setOffline(false);
    renderAccount();
    renderLessons();
    const activeView = VIEWS.find((v) => {
      const el = document.getElementById("view-" + v);
      return el && !el.classList.contains("hidden");
    });
    if (activeView === "assignments") renderAssignments();
    if (activeView === "admin") renderAdmin();
  } catch {
    setOffline(true);
  } finally {
    refreshing = false;
  }
}

// ---- 檢視切換 ----
const VIEWS = ["account", "lessons", "lesson", "assignments", "admin", "ai"];
function showView(name) {
  // 切換畫面時一律停止模擬（離開課程頁才停；進入課程頁時模擬剛建立好，不能停）。
  if (name !== "lesson" && currentSim) { currentSim.stop(); currentSim = null; }
  VIEWS.forEach((v) => {
    const el = document.getElementById("view-" + v);
    if (el) el.classList.toggle("hidden", v !== name);
  });
  if (name === "lessons") renderLessons();
  if (name === "assignments") { renderAssignments(); refreshFromBackend(); }
  if (name === "admin") { renderAdmin(); refreshFromBackend(); }
  if (name === "account") renderAccount();
}
document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => showView(btn.dataset.view));
});

// ---- 帳號 ----
function allProfiles() { return profilesCache; }

function renderAccount() {
  const status = document.getElementById("account-status");
  const form = document.getElementById("account-form");
  const actions = document.getElementById("account-actions");
  const note = document.getElementById("first-account-note");
  const navAdmin = document.getElementById("nav-admin");
  const profiles = allProfiles();
  if (currentProfile) {
    status.innerHTML = "<p>已登入：<strong>" + escapeHtml(currentProfile.name) + "</strong>（" + escapeHtml(currentProfile.email) + "）· 角色：" + (currentProfile.role === "admin" ? "管理者" : "學員") + "</p>";
    form.classList.add("hidden");
    actions.classList.remove("hidden");
  } else {
    status.innerHTML = "<p>尚未登入。請建立帳號或用已建立的 Email 登入。</p>";
    form.classList.remove("hidden");
    actions.classList.add("hidden");
    note.textContent = !backendOnline
      ? "離線備援模式：無法確認全站帳號，連線恢復後會以後端資料為準。"
      : profiles.length === 0
        ? "這是全站第一個帳號，建立後會自動成為初始管理者。"
        : "已有 " + profiles.length + " 個帳號。輸入已建立的 Email 即可登入該帳號。";
  }
  navAdmin.classList.toggle("hidden", !(currentProfile && currentProfile.role === "admin"));
}

document.getElementById("btn-create-profile").addEventListener("click", async () => {
  const name = document.getElementById("profile-name").value.trim();
  const email = document.getElementById("profile-email").value.trim().toLowerCase();
  if (!name || !email || !email.includes("@")) {
    alert("請填寫姓名與正確的 Email。");
    return;
  }
  // 先問後端：是否已有這個 Email；有的話直接用後端回傳的帳號登入。
  try {
    const data = await apiGet("/api/profiles");
    const found = (data.profiles || []).find((p) => p.email === email);
    if (found) {
      currentProfile = found;
      profilesCache = mergeById(data.profiles, profilesCache);
      saveLS(LS.profiles, profilesCache);
      saveLS(LS.profile, currentProfile);
      await refreshFromBackend();
      renderAccount();
      renderLessons();
      return;
    }
    // 後端沒有這個 Email，建立新帳號；角色由後端決定，一律用回傳的帳號資料。
    const created = await api("/api/profiles", { method: "POST", body: JSON.stringify({ id: uid(), name, email }) });
    if (!created || !created.profile) throw new Error("後端未回傳帳號資料");
    currentProfile = created.profile;
    saveLS(LS.profile, currentProfile);
    await refreshFromBackend();
    renderAccount();
    renderLessons();
    return;
  } catch (err) {
    // 後端連不到時才用本機備援（離線提示由 api() 顯示）。
    if (err && err.message === "後端未回傳帳號資料") {
      alert("建立帳號失敗：" + err.message);
      return;
    }
    setOffline(true);
    const profiles = profilesCache;
    const existing = profiles.find((p) => p.email === email);
    if (existing) {
      currentProfile = existing;
      saveLS(LS.profile, currentProfile);
      renderAccount();
      renderLessons();
      return;
    }
    const isFirst = profiles.length === 0;
    const profile = { id: uid(), name, email, role: isFirst ? "admin" : "student", createdAt: new Date().toISOString() };
    profiles.push(profile);
    profilesCache = profiles;
    saveLS(LS.profiles, profilesCache);
    saveLS(LS.profile, profile);
    currentProfile = profile;
    renderAccount();
    renderLessons();
  }
});

document.getElementById("btn-logout").addEventListener("click", () => {
  currentProfile = null;
  localStorage.removeItem(LS.profile);
  renderAccount();
  renderLessons();
});

// ---- 課程總覽 ----
function renderLessons() {
  const list = document.getElementById("stage-list");
  const progress = myProgress();
  const doneCount = LESSONS.filter((l) => progress[l.id] && progress[l.id].completed).length;
  document.getElementById("my-progress-text").textContent = doneCount + " / " + LESSONS.length + " 堂";
  document.getElementById("my-progress-bar").style.width = Math.round((doneCount / LESSONS.length) * 100) + "%";
  list.innerHTML = STAGES.map((stage) => {
    const lessons = LESSONS.filter((l) => l.stageId === stage.id);
    const cards = lessons.map((l) => {
      const done = progress[l.id] && progress[l.id].completed;
      const quizScore = progress[l.id] && progress[l.id].quizScore != null ? " · 測驗 " + progress[l.id].quizScore + "%" : "";
      return `<div class="lesson-card">
        <h3>第 ${l.number} 堂：${escapeHtml(l.title)}</h3>
        <p>${escapeHtml(l.summary)}${quizScore}</p>
        <span class="badge ${done ? "done" : ""}">${done ? "已完成" : "未完成"}</span>
        ${l.simulation ? `<span class="badge">2D 模擬</span>` : ""}
        ${l.exercises ? `<span class="badge">實作 ${l.exercises.length} 題</span>` : ""}
        <button data-lesson="${escapeHtml(l.id)}">進入課程</button>
      </div>`;
    }).join("");
    return `<h3>${escapeHtml(stage.title)}</h3><p class="muted">${escapeHtml(stage.description)}</p><div class="grid">${cards}</div>`;
  }).join("");
  list.querySelectorAll("[data-lesson]").forEach((btn) => {
    btn.addEventListener("click", () => openLesson(btn.dataset.lesson));
  });
}

document.getElementById("btn-back-lessons").addEventListener("click", () => showView("lessons"));

// ---- 單一課程 ----
// 檢查前先移除 Java 註解再比對，註解裡寫的程式碼不算數。
// 注意：字串裡的 // 也會被移除，教學用的簡易檢查可接受此限制。
function stripJavaComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

function runChecks(code, lesson) {
  const clean = stripJavaComments(code);
  return lesson.checks.map((check) => {
    let passed = false;
    try { passed = new RegExp(check.pattern).test(clean); } catch { passed = false; }
    return { ...check, passed };
  });
}

// ---- 教學細節區塊（概念／為什麼／步驟／對照表／常見錯誤／小提醒） ----
const DETAIL_KINDS = {
  concept: "概念",
  why: "為什麼這樣設計",
  steps: "步驟拆解",
  table: "對照表",
  mistake: "常見錯誤",
  tip: "小提醒"
};
function renderDetails(lesson) {
  const box = document.getElementById("lesson-details");
  if (!lesson.details || lesson.details.length === 0) { box.innerHTML = ""; return; }
  box.innerHTML = lesson.details.map((d) => {
    const label = DETAIL_KINDS[d.kind] || "補充";
    let body = "";
    if (d.kind === "steps") {
      body = "<ol>" + d.items.map((it) => "<li>" + escapeHtml(it) + "</li>").join("") + "</ol>";
    } else if (d.kind === "table") {
      body = "<table><thead><tr>" + d.headers.map((h) => "<th>" + escapeHtml(h) + "</th>").join("") + "</tr></thead><tbody>" +
        d.rows.map((row) => "<tr>" + row.map((cell) => "<td>" + escapeHtml(cell) + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
    } else {
      body = "<p>" + escapeHtml(d.body || "") + "</p>";
    }
    return `<div class="detail-block detail-${d.kind}"><h4>【${label}】${escapeHtml(d.title)}</h4>${body}</div>`;
  }).join("");
}

// ---- 範例程式碼逐行說明：點某一行顯示該行說明，點函式名稱顯示函式整體說明 ----
function renderAnnotatedExample(lesson) {
  const ae = lesson.annotatedExample;
  const codeEl = document.getElementById("annotated-code");
  const chipsEl = document.getElementById("function-chips");
  const noteEl = document.getElementById("line-note");
  const toggleBtn = document.getElementById("btn-toggle-all-notes");
  noteEl.classList.add("hidden");
  noteEl.innerHTML = "";
  toggleBtn.textContent = "展開全部說明";
  if (!ae) { codeEl.innerHTML = ""; chipsEl.innerHTML = ""; return; }
  chipsEl.innerHTML = (ae.functions || []).map((f) => `<button class="fn-chip" data-fn="${escapeHtml(f.name)}">${escapeHtml(f.name)}()</button>`).join("");
  const lines = ae.code.split("\n");
  codeEl.innerHTML = lines.map((line, i) => {
    const meta = ae.lines[i] || {};
    const fnMark = meta.fn ? ` <span class="fn-badge">函式 ${escapeHtml(meta.fn)}</span>` : "";
    return `<div class="code-line" data-line="${i}"><span class="ln">${i + 1}</span><code>${escapeHtml(line) || "&nbsp;"}</code>${fnMark}<div class="line-note-inline hidden">${escapeHtml(meta.note || "")}</div></div>`;
  }).join("");
  codeEl.querySelectorAll(".code-line").forEach((row) => {
    row.addEventListener("click", () => {
      codeEl.querySelectorAll(".code-line").forEach((r) => r.classList.remove("selected"));
      row.classList.add("selected");
      showLineNote(lesson, Number(row.dataset.line));
    });
  });
  chipsEl.querySelectorAll(".fn-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const name = chip.dataset.fn;
      const idx = (ae.lines || []).findIndex((m) => m.fn === name);
      if (idx < 0) return;
      codeEl.querySelectorAll(".code-line").forEach((r) => r.classList.toggle("selected", Number(r.dataset.line) === idx));
      showLineNote(lesson, idx);
      const row = codeEl.querySelector(`[data-line="${idx}"]`);
      if (row) row.scrollIntoView({ block: "nearest" });
    });
  });
  toggleBtn.onclick = () => {
    const expanded = codeEl.classList.toggle("show-all-notes");
    codeEl.querySelectorAll(".line-note-inline").forEach((el) => el.classList.toggle("hidden", !expanded));
    toggleBtn.textContent = expanded ? "收起全部說明" : "展開全部說明";
  };
}

function showLineNote(lesson, idx) {
  const ae = lesson.annotatedExample;
  if (!ae) return;
  const meta = ae.lines[idx] || {};
  const noteEl = document.getElementById("line-note");
  let html = "<p><strong>第 " + (idx + 1) + " 行：</strong> " + escapeHtml(meta.note || "") + "</p>";
  if (meta.fn) {
    const fn = (ae.functions || []).find((f) => f.name === meta.fn);
    if (fn) html += "<p><strong>函式 " + escapeHtml(fn.name) + "：</strong> " + escapeHtml(fn.summary) + "</p>";
  }
  noteEl.innerHTML = html;
  noteEl.classList.remove("hidden");
}

// ---- 實作題：範例＋空白起始程式，各自執行檢查、還原空白、查看參考答案 ----
function renderExercises(lesson) {
  const box = document.getElementById("exercise-list");
  const exercises = lesson.exercises || [];
  box.innerHTML = exercises.map((ex, i) => `
    <div class="exercise-card" data-ex="${escapeHtml(ex.id)}">
      <h4>實作 ${i + 1}：${escapeHtml(ex.title)}</h4>
      <p>${escapeHtml(ex.scenario)}</p>
      <p><strong>參考範例：</strong></p>
      <pre class="code-block">${escapeHtml(ex.exampleCode)}</pre>
      <p class="muted">${escapeHtml(ex.exampleNote)}</p>
      <label>你的程式碼（把「練習：」的地方填起來）</label>
      <textarea class="code ex-code" rows="10" spellcheck="false">${escapeHtml(ex.starterCode)}</textarea>
      <div class="sim-controls">
        <button class="primary" data-ex-check="${escapeHtml(ex.id)}">執行檢查</button>
        <button data-ex-reset="${escapeHtml(ex.id)}">還原空白</button>
        <button data-ex-solution="${escapeHtml(ex.id)}">查看參考答案</button>
        <span class="muted ex-result"></span>
      </div>
      <ul class="check-list ex-check-list"></ul>
      <pre class="code-block ex-solution hidden">${escapeHtml(ex.solution)}</pre>
    </div>`).join("");
  box.querySelectorAll("[data-ex-check]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const card = btn.closest(".exercise-card");
      const ex = exercises.find((e) => e.id === btn.dataset.exCheck);
      if (!ex) return;
      const code = card.querySelector(".ex-code").value;
      const results = runChecks(code, { checks: ex.checks });
      const passed = results.filter((r) => r.passed).length;
      card.querySelector(".ex-result").textContent = "通過 " + passed + " / " + results.length + " 項";
      card.querySelector(".ex-check-list").innerHTML = results.map((r) => `
        <li class="${r.passed ? "pass" : "fail"}">${r.passed ? "✓" : "✗"} ${escapeHtml(r.label)}
          ${r.passed ? "" : `<span class="hint">提示：${escapeHtml(r.hint)}</span>`}
        </li>`).join("");
      const attempts = loadLS(LS.attempts, []);
      attempts.push({ id: uid(), lessonId: lesson.id, profileId: currentProfile ? currentProfile.id : null, passed, total: results.length, createdAt: new Date().toISOString() });
      saveLS(LS.attempts, attempts);
      try {
        await api("/api/attempts", { method: "POST", body: JSON.stringify(attempts[attempts.length - 1]) });
      } catch { /* 後端失敗時本機已有紀錄，離線提示由 api() 顯示 */ }
    });
  });
  box.querySelectorAll("[data-ex-reset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".exercise-card");
      const ex = exercises.find((e) => e.id === btn.dataset.exReset);
      if (!ex) return;
      card.querySelector(".ex-code").value = ex.starterCode;
      card.querySelector(".ex-result").textContent = "";
      card.querySelector(".ex-check-list").innerHTML = "";
    });
  });
  box.querySelectorAll("[data-ex-solution]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".exercise-card");
      const sol = card.querySelector(".ex-solution");
      const hidden = sol.classList.toggle("hidden");
      btn.textContent = hidden ? "查看參考答案" : "收起參考答案";
    });
  });
}

function openLesson(id) {
  const lesson = getLesson(id);
  if (!lesson) return;
  currentLesson = lesson;
  quizAnswers = {};
  if (currentSim) { currentSim.stop(); currentSim = null; }
  document.getElementById("lesson-title").textContent = "第 " + lesson.number + " 堂：" + lesson.title;
  document.getElementById("lesson-summary").textContent = lesson.summary;
  document.getElementById("lesson-content").innerHTML = lesson.content.map((p) => "<p>" + escapeHtml(p) + "</p>").join("");
  renderDetails(lesson);
  renderAnnotatedExample(lesson);
  renderExercises(lesson);
  document.getElementById("lesson-code").value = lesson.starterCode;
  document.getElementById("check-list").innerHTML = "";
  document.getElementById("check-result").textContent = "";
  document.getElementById("quiz-result").textContent = "";
  document.getElementById("complete-result").textContent = "";
  renderQuiz(lesson);

  const simSection = document.getElementById("sim-section");
  if (lesson.simulation) {
    const meta = SIMULATION_META[lesson.simulation];
    simSection.classList.remove("hidden");
    document.getElementById("sim-title").textContent = meta.title;
    document.getElementById("sim-desc").textContent = meta.description;
    document.getElementById("flywheel-controls").classList.toggle("hidden", lesson.simulation !== "flywheel");
    const canvas = document.getElementById("sim-canvas");
    currentSim = createSimulation(lesson.simulation, canvas, document.getElementById("sim-status"));
  } else {
    simSection.classList.add("hidden");
  }
  showView("lesson");
}

function renderQuiz(lesson) {
  const box = document.getElementById("quiz-list");
  box.innerHTML = lesson.quiz.map((q, qi) => `
    <div class="quiz-q" data-q="${qi}">
      <p><strong>Q${qi + 1}.</strong> ${escapeHtml(q.question)}</p>
      <div class="options">
        ${q.options.map((opt, oi) => `<button data-q="${qi}" data-o="${oi}">${escapeHtml(opt)}</button>`).join("")}
      </div>
      <div class="explain hidden"></div>
    </div>`).join("");
  box.querySelectorAll(".options button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const qi = Number(btn.dataset.q);
      const oi = Number(btn.dataset.o);
      quizAnswers[qi] = oi;
      // 只記錄選擇並標示已選，不公布對錯、不顯示解說，等送出後再一次公布。
      const wrap = btn.closest(".quiz-q");
      wrap.querySelectorAll(".options button").forEach((b) => {
        b.classList.toggle("selected", Number(b.dataset.o) === oi);
        b.classList.remove("correct", "wrong");
      });
    });
  });
}

function revealQuiz(lesson) {
  document.querySelectorAll("#quiz-list .quiz-q").forEach((wrap) => {
    const qi = Number(wrap.dataset.q);
    const q = lesson.quiz[qi];
    const chosen = quizAnswers[qi];
    wrap.querySelectorAll(".options button").forEach((b) => {
      const o = Number(b.dataset.o);
      b.classList.toggle("correct", o === q.answerIndex);
      b.classList.toggle("wrong", o === chosen && o !== q.answerIndex);
      b.classList.remove("selected");
    });
    const ex = wrap.querySelector(".explain");
    ex.classList.remove("hidden");
    ex.textContent = (chosen === q.answerIndex ? "答對了！ " : "答錯了，正確答案是「" + q.options[q.answerIndex] + "」。") + q.explanation;
  });
}

document.getElementById("btn-run-check").addEventListener("click", async () => {
  if (!currentLesson) return;
  const code = document.getElementById("lesson-code").value;
  const results = runChecks(code, currentLesson);
  const passed = results.filter((r) => r.passed).length;
  document.getElementById("check-result").textContent = "通過 " + passed + " / " + results.length + " 項";
  document.getElementById("check-list").innerHTML = results.map((r) => `
    <li class="${r.passed ? "pass" : "fail"}">${r.passed ? "✓" : "✗"} ${escapeHtml(r.label)}
      ${r.passed ? "" : `<span class="hint">提示：${escapeHtml(r.hint)}</span>`}
    </li>`).join("");
  const attempts = loadLS(LS.attempts, []);
  attempts.push({ id: uid(), lessonId: currentLesson.id, profileId: currentProfile ? currentProfile.id : null, passed, total: results.length, createdAt: new Date().toISOString() });
  saveLS(LS.attempts, attempts);
  try {
    await api("/api/attempts", { method: "POST", body: JSON.stringify(attempts[attempts.length - 1]) });
  } catch { /* 後端失敗時本機已有紀錄，離線提示由 api() 顯示 */ }
});

document.getElementById("btn-reset-code").addEventListener("click", () => {
  if (currentLesson) document.getElementById("lesson-code").value = currentLesson.starterCode;
});

document.getElementById("btn-submit-quiz").addEventListener("click", async () => {
  if (!currentLesson) return;
  const total = currentLesson.quiz.length;
  let correct = 0;
  currentLesson.quiz.forEach((q, qi) => { if (quizAnswers[qi] === q.answerIndex) correct += 1; });
  const score = Math.round((correct / total) * 100);
  document.getElementById("quiz-result").textContent = "答對 " + correct + " / " + total + " 題，得分 " + score + " 分";
  const progress = myProgress();
  const completed = Boolean(progress[currentLesson.id] && progress[currentLesson.id].completed);
  progress[currentLesson.id] = { ...(progress[currentLesson.id] || {}), quizScore: score, quizAt: new Date().toISOString() };
  saveMyProgress(progress);
  revealQuiz(currentLesson);
  if (currentProfile) {
    try {
      await api("/api/progress", { method: "POST", body: JSON.stringify({ lessonId: currentLesson.id, profileId: currentProfile.id, quizScore: score, completed }) });
    } catch { /* 後端失敗時本機已有紀錄，離線提示由 api() 顯示 */ }
  } else {
    document.getElementById("quiz-result").textContent += "（未登入，成績只存在本機）";
  }
  renderLessons();
});

document.getElementById("btn-mark-complete").addEventListener("click", async () => {
  if (!currentLesson) return;
  if (!currentProfile) { alert("請先建立帳號，進度才會記在你的帳號上。"); return; }
  const progress = myProgress();
  progress[currentLesson.id] = { ...(progress[currentLesson.id] || {}), completed: true, completedAt: new Date().toISOString() };
  saveMyProgress(progress);
  document.getElementById("complete-result").textContent = "已標記完成。";
  try {
    await api("/api/progress", { method: "POST", body: JSON.stringify({ lessonId: currentLesson.id, profileId: currentProfile.id, completed: true }) });
  } catch { /* 後端失敗時本機已有紀錄，離線提示由 api() 顯示 */ }
  renderLessons();
});

// ---- 模擬控制 ----
document.getElementById("btn-sim-start").addEventListener("click", () => {
  // 開始前先停掉舊迴圈，避免重複按開始疊加多個迴圈、模擬加速。
  if (currentSim) { currentSim.stop(); currentSim.start(); }
});
document.getElementById("btn-sim-stop").addEventListener("click", () => {
  if (currentSim) currentSim.stop();
});
document.getElementById("btn-flywheel-apply").addEventListener("click", () => {
  const raw = Number(document.getElementById("flywheel-target").value);
  if (Number.isNaN(raw)) { alert("請輸入數字目標轉速。"); return; }
  if (currentSim && currentSim.setTarget) currentSim.setTarget(raw);
  if (raw > 5676) {
    const status = document.getElementById("sim-status");
    if (status) status.textContent = "目標超過物理上限 5676 RPM，已以 5676 RPM 計算。";
  }
});

// ---- 作業 ----
function allAssignments() { return assignmentsCache; }
function allSubmissions() { return submissionsCache; }

function renderAssignments() {
  const box = document.getElementById("assignment-list");
  const assignments = allAssignments();
  const submissions = allSubmissions();
  if (assignments.length === 0) {
    box.innerHTML = "<p class='muted'>目前還沒有作業。管理者可以在管理後台出作業。</p>";
    return;
  }
  box.innerHTML = assignments.map((a) => {
    const mine = submissions.filter((s) => s.assignmentId === a.id && currentProfile && s.profileId === currentProfile.id);
    const graded = mine.find((s) => s.score != null);
    return `<div class="lesson-card">
      <h3>${escapeHtml(a.title)}</h3>
      <p>${escapeHtml(a.description || "")}</p>
      <p class="muted">對應課程：${escapeHtml((getLesson(a.lessonId) || {}).title || a.lessonId)}　截止：${escapeHtml(a.dueDate || "未設定")}</p>
      ${graded ? `<p>已批改：${graded.score} 分　評語：${escapeHtml(graded.comment || "")}</p>` : ""}
      <label>繳交內容（程式碼或文字說明）</label>
      <textarea rows="4" id="submit-${escapeHtml(a.id)}" placeholder="貼上你的程式碼或寫下做法…"></textarea>
      <button data-submit="${escapeHtml(a.id)}">繳交作業</button>
    </div>`;
  }).join("");
  box.querySelectorAll("[data-submit]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!currentProfile) { alert("請先建立帳號再繳交作業。"); return; }
      const assignmentId = btn.dataset.submit;
      const content = document.getElementById("submit-" + assignmentId).value.trim();
      if (!content) { alert("請先填寫繳交內容。"); return; }
      const submission = { id: uid(), assignmentId, profileId: currentProfile.id, content, score: null, comment: "", createdAt: new Date().toISOString() };
      const subs = allSubmissions();
      subs.push(submission);
      saveLS(LS.submissions, subs);
      try {
        await api("/api/submissions", { method: "POST", body: JSON.stringify(submission) });
        await refreshFromBackend();
      } catch { /* 後端失敗時本機已有紀錄，離線提示由 api() 顯示 */ }
      alert("已繳交。");
      renderAssignments();
    });
  });
}

// ---- AI 除錯 ----
function aiConfig() { return loadLS(LS.ai, { endpoint: "", key: "", model: "gpt-4o-mini" }); }
function renderAi() {
  const cfg = aiConfig();
  document.getElementById("ai-endpoint").value = cfg.endpoint || "";
  document.getElementById("ai-model").value = cfg.model || "gpt-4o-mini";
  document.getElementById("ai-key").value = "";
  const hasKey = Boolean(cfg.key);
  document.getElementById("ai-key-status").textContent = hasKey ? "已設定 API Key（只存在你的瀏覽器）。" : "尚未設定 API Key。";
  document.getElementById("ai-guide").classList.toggle("hidden", hasKey);
}
document.getElementById("btn-save-ai").addEventListener("click", () => {
  const endpoint = document.getElementById("ai-endpoint").value.trim();
  const key = document.getElementById("ai-key").value.trim();
  const model = document.getElementById("ai-model").value.trim() || "gpt-4o-mini";
  if (!endpoint || !key) { alert("請填寫 API 端點與 API Key。"); return; }
  saveLS(LS.ai, { endpoint, key, model });
  document.getElementById("ai-key").value = "";
  renderAi();
});
document.getElementById("btn-clear-ai").addEventListener("click", () => {
  localStorage.removeItem(LS.ai);
  renderAi();
});
document.getElementById("btn-ask-ai").addEventListener("click", async () => {
  const cfg = aiConfig();
  const answer = document.getElementById("ai-answer");
  if (!cfg.key || !cfg.endpoint) {
    answer.classList.remove("hidden");
    answer.textContent = "請先設定 API Key 與端點（上方欄位），再送出除錯請求。";
    return;
  }
  const code = document.getElementById("ai-code").value;
  const question = document.getElementById("ai-question").value;
  answer.classList.remove("hidden");
  answer.textContent = "思考中…";
  try {
    const res = await fetch(cfg.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cfg.key },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: "system", content: "你是一位 FRC 機器人程式教學助教，專長 Java 與 WPILib 2026。請用繁體中文回答，指出程式的問題與修正方向，不要一次給出完整答案，先引導學員自己思考。" },
          { role: "user", content: "問題：" + question + "\n程式碼：\n" + code }
        ]
      })
    });
    if (!res.ok) throw new Error("API 回應 " + res.status);
    const data = await res.json();
    answer.textContent = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "沒有收到回應，請檢查端點與 Key 是否正確。";
  } catch (err) {
    answer.textContent = "請求失敗：" + err.message + "。請檢查 API 端點、Key 與網路連線。";
  }
});

// ---- 管理後台 ----
function isAdmin() { return currentProfile && currentProfile.role === "admin"; }

// 後端進度列轉成逐人統計；離線時以後端最後一次資料為主、本機進度為輔。
function progressStatsByProfile() {
  const stats = {};
  for (const row of allProgressRows) {
    if (!stats[row.profile_id]) stats[row.profile_id] = { done: 0, scores: [] };
    if (row.completed === 1) stats[row.profile_id].done += 1;
    if (row.quiz_score != null) stats[row.profile_id].scores.push(row.quiz_score);
  }
  if (!backendOnline) {
    for (const [pid, map] of Object.entries(progressCache)) {
      if (pid === "guest" || stats[pid]) continue;
      const done = Object.values(map).filter((v) => v.completed).length;
      const scores = Object.values(map).map((v) => v.quizScore).filter((s) => s != null);
      stats[pid] = { done, scores };
    }
  }
  return stats;
}

function renderAdmin() {
  const denied = document.getElementById("admin-denied");
  const tabs = document.getElementById("admin-tabs");
  const panes = ["overview", "assignments", "grading", "accounts", "settings"];
  if (!isAdmin()) {
    // 只用顯示／隱藏切換，絕不清空容器，以免把裡面的元素刪掉、之後無法渲染。
    denied.classList.remove("hidden");
    tabs.classList.add("hidden");
    panes.forEach((tab) => document.getElementById("admin-" + tab).classList.add("hidden"));
    return;
  }
  denied.classList.add("hidden");
  tabs.classList.remove("hidden");
  const activeBtn = document.querySelector("[data-admin-tab].active");
  const activeTab = activeBtn ? activeBtn.dataset.adminTab : "overview";
  panes.forEach((tab) => document.getElementById("admin-" + tab).classList.toggle("hidden", tab !== activeTab));

  const profiles = allProfiles();
  const assignments = allAssignments();
  const submissions = allSubmissions();
  const stats = progressStatsByProfile();
  const doneTotal = LESSONS.length;
  const rows = profiles.map((p) => {
    const s = stats[p.id] || { done: 0, scores: [] };
    const avg = s.scores.length ? Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length) : 0;
    return `<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.email)}</td><td>${p.role === "admin" ? "管理者" : "學員"}</td><td>${s.done} / ${doneTotal}</td><td>${s.scores.length ? avg + "%" : "—"}</td></tr>`;
  }).join("");
  document.getElementById("admin-progress-table").innerHTML = rows || "<tr><td colspan='5'>尚無帳號資料。</td></tr>";
  document.getElementById("admin-stats").textContent = "帳號 " + profiles.length + " 人 · 作業 " + assignments.length + " 份 · 繳交 " + submissions.length + " 件 · 課程 " + LESSONS.length + " 堂";

  const lessonSelect = document.getElementById("new-assignment-lesson");
  lessonSelect.innerHTML = LESSONS.map((l) => `<option value="${escapeHtml(l.id)}">第 ${l.number} 堂：${escapeHtml(l.title)}</option>`).join("");
  document.getElementById("admin-assignment-list").innerHTML = assignments.length
    ? assignments.map((a) => `<p><strong>${escapeHtml(a.title)}</strong>（${escapeHtml((getLesson(a.lessonId) || {}).title || "")}）　截止：${escapeHtml(a.dueDate || "未設定")}</p>`).join("")
    : "<p class='muted'>尚未建立作業。</p>";

  document.getElementById("grading-list").innerHTML = submissions.length
    ? submissions.map((s) => {
        const a = assignments.find((x) => x.id === s.assignmentId);
        const p = profiles.find((x) => x.id === s.profileId);
        return `<div class="lesson-card">
          <h3>${escapeHtml(a ? a.title : s.assignmentId)}</h3>
          <p class="muted">繳交者：${escapeHtml(p ? p.name : s.profileId)}　時間：${escapeHtml(s.createdAt)}</p>
          <pre>${escapeHtml(s.content)}</pre>
          <label>分數（0–100）</label>
          <input type="number" min="0" max="100" value="${s.score != null ? s.score : ""}" id="score-${escapeHtml(s.id)}">
          <label>評語</label>
          <input type="text" value="${escapeHtml(s.comment || "")}" id="comment-${escapeHtml(s.id)}">
          <button data-grade="${escapeHtml(s.id)}">儲存批改</button>
        </div>`;
      }).join("")
    : "<p class='muted'>目前沒有繳交。</p>";
  document.querySelectorAll("[data-grade]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.grade;
      const score = Number(document.getElementById("score-" + id).value);
      const comment = document.getElementById("comment-" + id).value;
      if (Number.isNaN(score) || score < 0 || score > 100) { alert("分數必須在 0 到 100 之間。"); return; }
      try {
        await api("/api/submissions/" + id + "/grade", { method: "POST", body: JSON.stringify({ score, comment }) });
        const subs = allSubmissions();
        const target = subs.find((s) => s.id === id);
        if (target) { target.score = score; target.comment = comment; saveLS(LS.submissions, subs); }
        await refreshFromBackend();
      } catch (err) {
        alert("批改失敗：" + err.message);
      }
      renderAdmin();
    });
  });

  document.getElementById("admin-accounts-table").innerHTML = profiles.map((p) => `
    <tr>
      <td>${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.email)}</td>
      <td>${p.role === "admin" ? "管理者" : "學員"}</td>
      <td>
        ${p.id === (currentProfile || {}).id ? "（你自己）" : `<button data-role="${escapeHtml(p.id)}" data-newrole="${p.role === "admin" ? "student" : "admin"}">改為${p.role === "admin" ? "學員" : "管理者"}</button>`}
      </td>
    </tr>`).join("");
  document.querySelectorAll("[data-role]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = profilesCache.find((p) => p.id === btn.dataset.role);
      if (!target || !currentProfile) return;
      try {
        await api("/api/profiles/" + target.id + "/role", {
          method: "POST",
          headers: { "X-Profile-Id": currentProfile.id },
          body: JSON.stringify({ role: btn.dataset.newrole })
        });
        target.role = btn.dataset.newrole;
        saveLS(LS.profiles, profilesCache);
        await refreshFromBackend();
      } catch (err) {
        alert("指派角色失敗：" + err.message);
      }
      renderAdmin();
      renderAccount();
    });
  });

  const settings = settingsCache;
  document.getElementById("setting-wpilib").value = settings.wpilibVersion || "2026.1.1";
  document.getElementById("setting-java").value = settings.javaVersion || "17";
  document.getElementById("setting-wheel").value = settings.wheelDiameterMeters != null ? settings.wheelDiameterMeters : 0.1524;
  document.getElementById("setting-gear").value = settings.gearRatio != null ? settings.gearRatio : 8.45;
  document.getElementById("setting-maxrpm").value = settings.maxRpm != null ? settings.maxRpm : 5000;
}

document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-admin-tab]").forEach((b) => b.classList.toggle("active", b === btn));
    ["overview", "assignments", "grading", "accounts", "settings"].forEach((tab) => {
      document.getElementById("admin-" + tab).classList.toggle("hidden", tab !== btn.dataset.adminTab);
    });
  });
});

document.getElementById("btn-create-assignment").addEventListener("click", async () => {
  const title = document.getElementById("new-assignment-title").value.trim();
  const lessonId = document.getElementById("new-assignment-lesson").value;
  const description = document.getElementById("new-assignment-desc").value.trim();
  const dueDate = document.getElementById("new-assignment-due").value;
  if (!title) { alert("請填寫作業標題。"); return; }
  if (!currentProfile) { alert("請先建立帳號。"); return; }
  const assignment = { id: uid(), title, lessonId, description, dueDate, createdBy: currentProfile.id, createdAt: new Date().toISOString() };
  const assignments = allAssignments();
  assignments.push(assignment);
  saveLS(LS.assignments, assignments);
  try {
    await api("/api/assignments", { method: "POST", body: JSON.stringify(assignment) });
    await refreshFromBackend();
  } catch { /* 後端失敗時本機已有草稿，離線提示由 api() 顯示 */ }
  document.getElementById("new-assignment-title").value = "";
  document.getElementById("new-assignment-desc").value = "";
  renderAdmin();
});

document.getElementById("btn-save-settings").addEventListener("click", async () => {
  const settings = {
    wpilibVersion: document.getElementById("setting-wpilib").value.trim(),
    javaVersion: document.getElementById("setting-java").value.trim(),
    wheelDiameterMeters: Number(document.getElementById("setting-wheel").value),
    gearRatio: Number(document.getElementById("setting-gear").value),
    maxRpm: Number(document.getElementById("setting-maxrpm").value)
  };
  settingsCache = settings;
  saveLS(LS.settings, settings);
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify(settings) });
    await refreshFromBackend();
  } catch { /* 後端失敗時本機已有設定，離線提示由 api() 顯示 */ }
  document.getElementById("settings-result").textContent = "已儲存環境設定。";
});

// ---- 啟動 ----
renderAccount();
renderLessons();
renderAi();
showView("lessons");
refreshFromBackend();
