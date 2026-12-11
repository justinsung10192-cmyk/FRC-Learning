// FRC 程式教學網站前端主程式
// 帳號：本站帳號（姓名＋Email、免密碼），第一個帳號固定為初始管理者。
// 資料來源：優先使用 Workers 後端 API，失敗時改用瀏覽器 localStorage 備援。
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

async function api(path, options = {}) {
  if (!API_BASE) throw new Error("未設定後端網址");
  const res = await fetch(API_BASE + path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  if (!res.ok) throw new Error("後端回應 " + res.status);
  return res.json();
}

// ---- 狀態 ----
let currentProfile = loadLS(LS.profile, null);
let currentLesson = null;
let currentSim = null;
let quizAnswers = {};

// ---- 檢視切換 ----
const VIEWS = ["account", "lessons", "lesson", "assignments", "admin", "ai", "deploy"];
function showView(name) {
  VIEWS.forEach((v) => {
    const el = document.getElementById("view-" + v);
    if (el) el.classList.toggle("hidden", v !== name);
  });
  if (name === "lessons") renderLessons();
  if (name === "assignments") renderAssignments();
  if (name === "admin") renderAdmin();
  if (name === "account") renderAccount();
}
document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => showView(btn.dataset.view));
});

// ---- 帳號 ----
function allProfiles() { return loadLS(LS.profiles, []); }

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
    note.textContent = profiles.length === 0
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
  const profiles = allProfiles();
  const existing = profiles.find((p) => p.email === email);
  if (existing) {
    currentProfile = existing;
    saveLS(LS.profile, currentProfile);
    renderAccount();
    return;
  }
  const isFirst = profiles.length === 0;
  const profile = { id: uid(), name, email, role: isFirst ? "admin" : "student", createdAt: new Date().toISOString() };
  profiles.push(profile);
  saveLS(LS.profiles, profiles);
  saveLS(LS.profile, profile);
  currentProfile = profile;
  try {
    await api("/api/profiles", { method: "POST", body: JSON.stringify(profile) });
  } catch { /* 後端未部署時用本機資料即可 */ }
  renderAccount();
  renderLessons();
});

document.getElementById("btn-logout").addEventListener("click", () => {
  currentProfile = null;
  localStorage.removeItem(LS.profile);
  renderAccount();
});

// ---- 課程總覽 ----
function myProgress() { return loadLS(LS.progress, {}); }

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
        <button data-lesson="${l.id}">進入課程</button>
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
function runChecks(code, lesson) {
  return lesson.checks.map((check) => {
    let passed = false;
    try { passed = new RegExp(check.pattern).test(code); } catch { passed = false; }
    return { ...check, passed };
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
      const q = lesson.quiz[qi];
      const wrap = btn.closest(".quiz-q");
      wrap.querySelectorAll(".options button").forEach((b) => {
        const o = Number(b.dataset.o);
        b.classList.toggle("correct", o === q.answerIndex);
        b.classList.toggle("wrong", o === oi && o !== q.answerIndex);
      });
      const ex = wrap.querySelector(".explain");
      ex.classList.remove("hidden");
      ex.textContent = (oi === q.answerIndex ? "答對了！ " : "答錯了，正確答案是「" + q.options[q.answerIndex] + "」。") + q.explanation;
    });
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
  } catch { /* 本機備援已記錄 */ }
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
  progress[currentLesson.id] = { ...(progress[currentLesson.id] || {}), quizScore: score, quizAt: new Date().toISOString() };
  saveLS(LS.progress, progress);
  try {
    await api("/api/progress", { method: "POST", body: JSON.stringify({ lessonId: currentLesson.id, profileId: currentProfile ? currentProfile.id : null, quizScore: score }) });
  } catch { /* 本機備援已記錄 */ }
  renderLessons();
});

document.getElementById("btn-mark-complete").addEventListener("click", async () => {
  if (!currentLesson) return;
  if (!currentProfile) { alert("請先建立帳號，進度才會記在你的帳號上。"); return; }
  const progress = myProgress();
  progress[currentLesson.id] = { ...(progress[currentLesson.id] || {}), completed: true, completedAt: new Date().toISOString() };
  saveLS(LS.progress, progress);
  document.getElementById("complete-result").textContent = "已標記完成。";
  try {
    await api("/api/progress", { method: "POST", body: JSON.stringify({ lessonId: currentLesson.id, profileId: currentProfile.id, completed: true }) });
  } catch { /* 本機備援已記錄 */ }
  renderLessons();
});

// ---- 模擬控制 ----
document.getElementById("btn-sim-start").addEventListener("click", () => {
  if (currentSim) currentSim.start();
});
document.getElementById("btn-sim-stop").addEventListener("click", () => {
  if (currentSim) currentSim.stop();
});
document.getElementById("btn-flywheel-apply").addEventListener("click", () => {
  const target = Number(document.getElementById("flywheel-target").value);
  if (currentSim && currentSim.setTarget) currentSim.setTarget(target);
});

// ---- 作業 ----
function allAssignments() { return loadLS(LS.assignments, []); }
function allSubmissions() { return loadLS(LS.submissions, []); }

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
      <textarea rows="4" id="submit-${a.id}" placeholder="貼上你的程式碼或寫下做法…"></textarea>
      <button data-submit="${a.id}">繳交作業</button>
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
      } catch { /* 本機備援已記錄 */ }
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

function renderAdmin() {
  if (!isAdmin()) {
    document.getElementById("admin-overview").innerHTML = "<p>只有管理者可以進入管理後台。第一個帳號為初始管理者，之後的角色由管理者指派。</p>";
    return;
  }
  const profiles = allProfiles();
  const progress = myProgress();
  const assignments = allAssignments();
  const submissions = allSubmissions();
  const doneTotal = LESSONS.length;
  const rows = profiles.map((p) => {
    const done = LESSONS.filter((l) => progress[l.id] && progress[l.id].completed).length;
    const scores = LESSONS.map((l) => (progress[l.id] || {}).quizScore).filter((s) => s != null);
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    return `<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.email)}</td><td>${p.role === "admin" ? "管理者" : "學員"}</td><td>${done} / ${doneTotal}</td><td>${scores.length ? avg + "%" : "—"}</td></tr>`;
  }).join("");
  document.getElementById("admin-progress-table").innerHTML = rows || "<tr><td colspan='5'>尚無帳號資料。</td></tr>";
  document.getElementById("admin-stats").textContent = "帳號 " + profiles.length + " 人 · 作業 " + assignments.length + " 份 · 繳交 " + submissions.length + " 件 · 課程 " + LESSONS.length + " 堂";

  const lessonSelect = document.getElementById("new-assignment-lesson");
  lessonSelect.innerHTML = LESSONS.map((l) => `<option value="${l.id}">第 ${l.number} 堂：${escapeHtml(l.title)}</option>`).join("");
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
          <input type="number" min="0" max="100" value="${s.score != null ? s.score : ""}" id="score-${s.id}">
          <label>評語</label>
          <input type="text" value="${escapeHtml(s.comment || "")}" id="comment-${s.id}">
          <button data-grade="${s.id}">儲存批改</button>
        </div>`;
      }).join("")
    : "<p class='muted'>目前沒有繳交。</p>";
  document.querySelectorAll("[data-grade]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.grade;
      const score = Number(document.getElementById("score-" + id).value);
      const comment = document.getElementById("comment-" + id).value;
      if (Number.isNaN(score) || score < 0 || score > 100) { alert("分數必須在 0 到 100 之間。"); return; }
      const subs = allSubmissions();
      const target = subs.find((s) => s.id === id);
      if (target) { target.score = score; target.comment = comment; saveLS(LS.submissions, subs); }
      try {
        await api("/api/submissions/" + id + "/grade", { method: "POST", body: JSON.stringify({ score, comment }) });
      } catch { /* 本機備援已記錄 */ }
      renderAdmin();
    });
  });

  document.getElementById("admin-accounts-table").innerHTML = profiles.map((p) => `
    <tr>
      <td>${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.email)}</td>
      <td>${p.role === "admin" ? "管理者" : "學員"}</td>
      <td>
        ${p.id === (currentProfile || {}).id ? "（你自己）" : `<button data-role="${p.id}" data-newrole="${p.role === "admin" ? "student" : "admin"}">改為${p.role === "admin" ? "學員" : "管理者"}</button>`}
      </td>
    </tr>`).join("");
  document.querySelectorAll("[data-role]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const profilesNow = allProfiles();
      const target = profilesNow.find((p) => p.id === btn.dataset.role);
      if (target) {
        target.role = btn.dataset.newrole;
        saveLS(LS.profiles, profilesNow);
        try {
          await api("/api/profiles/" + target.id + "/role", { method: "POST", body: JSON.stringify({ role: target.role }) });
        } catch { /* 本機備援已記錄 */ }
      }
      renderAdmin();
      renderAccount();
    });
  });

  const settings = loadLS(LS.settings, {});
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
  const assignment = { id: uid(), title, lessonId, description, dueDate, createdBy: currentProfile.id, createdAt: new Date().toISOString() };
  const assignments = allAssignments();
  assignments.push(assignment);
  saveLS(LS.assignments, assignments);
  try {
    await api("/api/assignments", { method: "POST", body: JSON.stringify(assignment) });
  } catch { /* 本機備援已記錄 */ }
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
  saveLS(LS.settings, settings);
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify(settings) });
  } catch { /* 本機備援已記錄 */ }
  document.getElementById("settings-result").textContent = "已儲存環境設定。";
});

// ---- 啟動 ----
renderAccount();
renderLessons();
renderAi();
showView("lessons");
