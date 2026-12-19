// 課程雙版本內容管理（2026-12-16 階段一）：
// 六主線課程內容與引擎介面設定存 D1（course_content_versions /
// engine_config_versions），比照官網 CMS 的草稿/發布/回復模式，
// 2026/2027 兩版本並存，學員只看 app_settings.course_active_edition
// 啟用的版本。程式碼種子是備援：D1 無發布內容時 content/engine 回 null，
// 前端自動用種子，畫面不變。本模組不碰學員資料表。
//
// 權限：課程內容草稿/發布/回復 = 幹部（moderator）；引擎設定發布/回復、
// 版本切換、匯出/匯入/回復種子 = 管理員（邏輯類核准）。全部寫 audit。

import {
  classifyCourseAiOps, applyCourseAiOps, validateSourceUrl,
  buildCourseAiPrompt,
} from "./course-ai.js";

export const COURSE_EDITIONS = ["2026", "2027"];
export const COURSE_TRACK_IDS = ["fusion", "machining", "electrical", "competition", "outreach"];

// 引擎已知類別/方法（瀏覽器備援 harness-fallback 的裝置 shim 註冊表）。
// 別名目標必須落在這裡，改壞的設定在發布前就被擋下。
export const ENGINE_KNOWN_CLASSES = [
  "SparkMax", "SparkLowLevel", "MotorType", "DifferentialDrive",
  "SparkMaxConfig", "SparkBaseConfig", "ResetMode", "PersistMode",
  "XboxController", "CommandXboxController", "DigitalInput", "Encoder",
  "ADIS16470_IMU", "SmartDashboard", "NetworkTable", "NetworkTableEntry",
  "NetworkTableInstance", "PIDController", "MathUtil", "Timer",
  "Command", "Commands", "Trigger", "SubsystemBase", "CommandScheduler",
  "RelativeEncoder",
  // 2027 alpha shim 類別（Telemetry/Tunables/OnboardIMU/Gamepad/
  // CommandGamepad 走 classAliases 映射，不列已知類別以免擋別名）
  "Selectable", "CANPort", "ColorSensorV3", "I2C", "Color",
];
export const ENGINE_KNOWN_METHODS = [
  "set", "setVoltage", "get", "getEncoder", "getVelocity", "getPosition",
  "setPosition", "setInverted", "getInverted", "stopMotor", "disable",
  "configure", "inverted", "smartCurrentLimit", "idleMode",
  "arcadeDrive", "tankDrive", "curvatureDrive", "setDeadband", "setMaxOutput",
  "getLeftX", "getLeftY", "getRightX", "getRightY", "getAButton", "getBButton",
  "getDistance", "getRate", "getRaw", "setDistancePerPulse", "reset",
  "getAngle", "getRate", "putNumber", "getNumber", "putBoolean", "getBoolean",
  "putString", "getString", "getDefault", "getTable", "getEntry", "getDouble",
  "setDouble", "clamp", "applyDeadband", "inputModulus", "calculate",
  "setThrottle", "publish", "addDefault", "getSelected",
  "setPID", "atSetpoint", "getFPGATimestamp", "periodic",
];

const MAX_CONTENT_BYTES = 3_000_000;
const MAX_ENGINE_BYTES = 200_000;

function isObj(v) { return v && typeof v === "object" && !Array.isArray(v); }
function isStr(v, max = 20000) { return typeof v === "string" && v.length <= max; }
function isStrArr(v, maxItems = 200, maxLen = 20000) {
  return Array.isArray(v) && v.length <= maxItems && v.every((x) => isStr(x, maxLen));
}
const ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;

function validateQuiz(quiz, where, answerKey) {
  if (!Array.isArray(quiz) || quiz.length > 60) return `${where} 題庫格式不正確（最多 60 題）`;
  for (const [i, q] of quiz.entries()) {
    if (!isObj(q) || !isStr(q.question, 2000) || !q.question.trim())
      return `${where} 第 ${i + 1} 題題目不可空白`;
    if (!isStrArr(q.options, 8, 1000) || q.options.length < 2)
      return `${where} 第 ${i + 1} 題選項需 2–8 個`;
    // 空白選項會讓學員看到空按鈕；前後空白不同的同字選項也算重複。
    if (q.options.some((o) => !o.trim()))
      return `${where} 第 ${i + 1} 題選項不可空白`;
    if (new Set(q.options.map((o) => o.trim())).size !== q.options.length)
      return `${where} 第 ${i + 1} 題選項不可重複`;
    const ans = q[answerKey];
    if (!Number.isInteger(ans) || ans < 0 || ans >= q.options.length)
      return `${where} 第 ${i + 1} 題正解索引超出選項範圍`;
    if (q.explanation !== undefined && !isStr(q.explanation, 4000))
      return `${where} 第 ${i + 1} 題解析太長`;
    if (q.hint !== undefined && !isStr(q.hint, 2000))
      return `${where} 第 ${i + 1} 題提示太長`;
  }
  return null;
}

/** 課程內容文件驗證；回傳錯誤訊息或 null。 */
export function validateCourseContent(c, edition) {
  if (!isObj(c)) return "課程內容格式不正確";
  if (JSON.stringify(c).length > MAX_CONTENT_BYTES) return "課程內容太大";
  if (c.schemaVersion !== 1) return "schemaVersion 必須是 1";
  if (!COURSE_EDITIONS.includes(c.edition)) return "edition 必須是 2026 或 2027";
  if (edition && c.edition !== edition) return `內容 edition（${c.edition}）與目標版本（${edition}）不一致`;
  if (!isStr(c.label, 200) || !c.label.trim()) return "label 不可空白";
  if (!isObj(c.programming)) return "缺少 programming 主線";
  const stages = c.programming.stages;
  const lessons = c.programming.lessons;
  if (!Array.isArray(stages) || stages.length === 0 || stages.length > 20)
    return "programming.stages 需 1–20 個階段";
  const stageIds = new Set();
  for (const s of stages) {
    if (!isObj(s) || !ID_RE.test(s.id || "") || !isStr(s.title, 200) || !s.title.trim())
      return "階段 id/標題格式不正確";
    if (stageIds.has(s.id)) return `階段 id 重複：${s.id}`;
    stageIds.add(s.id);
    if (s.description !== undefined && !isStr(s.description, 4000)) return "階段說明太長";
  }
  if (!Array.isArray(lessons) || lessons.length === 0 || lessons.length > 60)
    return "programming.lessons 需 1–60 課";
  const lessonIds = new Set();
  const numbers = new Set();
  for (const l of lessons) {
    if (!isObj(l) || !ID_RE.test(l.id || "")) return "程式課 id 格式不正確";
    if (lessonIds.has(l.id)) return `程式課 id 重複：${l.id}`;
    lessonIds.add(l.id);
    if (!stageIds.has(l.stageId)) return `課 ${l.id} 的 stageId 不存在：${l.stageId}`;
    if (!Number.isInteger(l.number) || l.number < 1 || l.number > 99)
      return `課 ${l.id} 課號不正確`;
    if (numbers.has(l.number)) return `程式課課號重複：${l.number}`;
    numbers.add(l.number);
    if (!isStr(l.title, 200) || !l.title.trim()) return `課 ${l.id} 標題不可空白`;
    if (!isStr(l.summary, 2000)) return `課 ${l.id} 摘要太長`;
    if (!isStrArr(l.content, 100, 20000)) return `課 ${l.id} 課文格式不正確`;
    if (l.bodyMarkdown !== undefined && !isStr(l.bodyMarkdown, 200000))
      return `課 ${l.id} Markdown 課文太長`;
    if (l.details !== undefined) {
      if (!Array.isArray(l.details) || l.details.length > 40) return `課 ${l.id} details 太多`;
      for (const d of l.details) {
        if (!isObj(d) || !isStr(d.kind, 40) || !isStr(d.title, 300))
          return `課 ${l.id} details 格式不正確`;
        if (d.body !== undefined && !isStr(d.body, 20000)) return `課 ${l.id} details 內文太長`;
        if (d.items !== undefined && !isStrArr(d.items, 60, 4000)) return `課 ${l.id} details 條列格式不正確`;
        if (d.headers !== undefined && !isStrArr(d.headers, 12, 500)) return `課 ${l.id} details 表頭格式不正確`;
        if (d.rows !== undefined &&
          (!Array.isArray(d.rows) || d.rows.length > 60 ||
            !d.rows.every((r) => isStrArr(r, 12, 2000))))
          return `課 ${l.id} details 表格格式不正確`;
      }
    }
    const qErr = validateQuiz(l.quiz ?? [], `課 ${l.id}`, "answerIndex");
    if (qErr) return qErr;
    if (l.taskIntro !== undefined && !isStr(l.taskIntro, 8000)) return `課 ${l.id} 任務說明太長`;
    if (l.judgeProblemIds !== undefined &&
      (!Array.isArray(l.judgeProblemIds) || l.judgeProblemIds.length > 20 ||
        !l.judgeProblemIds.every((x) => typeof x === "string" && ID_RE.test(x))))
      return `課 ${l.id} judgeProblemIds 格式不正確`;
    if (l.judgeHints !== undefined) {
      if (!isObj(l.judgeHints)) return `課 ${l.id} judgeHints 格式不正確`;
      for (const v of Object.values(l.judgeHints))
        if (!isStr(v, 4000)) return `課 ${l.id} 判題提示太長`;
    }
    if (l.starter !== undefined && !isStr(l.starter, 30000)) return `課 ${l.id} starter 太長`;
    if (l.task !== undefined) {
      if (!isObj(l.task) || !isStr(l.task.goal, 4000)) return `課 ${l.id} task.goal 格式不正確`;
      if (l.task.apiDoc !== undefined && !isStrArr(l.task.apiDoc, 60, 4000))
        return `課 ${l.id} task.apiDoc 格式不正確`;
      if (l.task.hint !== undefined && !isStr(l.task.hint, 4000)) return `課 ${l.id} task.hint 太長`;
      if (l.task.timeoutSec !== undefined &&
        (typeof l.task.timeoutSec !== "number" || l.task.timeoutSec < 5 || l.task.timeoutSec > 300))
        return `課 ${l.id} task.timeoutSec 需 5–300 秒`;
    }
    if (l.subsystem !== undefined && !ID_RE.test(l.subsystem || ""))
      return `課 ${l.id} subsystem 格式不正確`;
  }
  if (!isObj(c.tracks)) return "缺少 tracks（其他五主線）";
  for (const track of COURSE_TRACK_IDS) {
    const arr = c.tracks[track];
    if (!Array.isArray(arr) || arr.length > 40) return `tracks.${track} 需 0–40 課`;
    const ids = new Set();
    for (const l of arr) {
      if (!isObj(l) || !ID_RE.test(l.id || "")) return `${track} 課 id 格式不正確`;
      if (ids.has(l.id)) return `${track} 課 id 重複：${l.id}`;
      ids.add(l.id);
      if (!Number.isInteger(l.number) || l.number < 1 || l.number > 99)
        return `${track} 課 ${l.id} 課號不正確`;
      if (!isStr(l.title, 200) || !l.title.trim()) return `${track} 課 ${l.id} 標題不可空白`;
      if (!isStr(l.summary, 2000)) return `${track} 課 ${l.id} 摘要太長`;
      if (!isStrArr(l.content, 100, 20000)) return `${track} 課 ${l.id} 課文格式不正確`;
      if (l.bodyMarkdown !== undefined && !isStr(l.bodyMarkdown, 200000))
        return `${track} 課 ${l.id} Markdown 課文太長`;
      if (l.task !== undefined && !isStr(l.task, 8000)) return `${track} 課 ${l.id} 任務太長`;
      if (!["quiz", "sim", "geometry", "signoff"].includes(l.acceptance))
        return `${track} 課 ${l.id} acceptance 必須是 quiz/sim/geometry/signoff`;
      const qErr = validateQuiz(l.quiz ?? [], `${track} 課 ${l.id}`, "answer");
      if (qErr) return qErr;
      if (l.checklist !== undefined && !isStrArr(l.checklist, 60, 2000))
        return `${track} 課 ${l.id} checklist 格式不正確`;
      if (l.simId !== undefined && !ID_RE.test(l.simId || "")) return `${track} 課 ${l.id} simId 格式不正確`;
      if (l.simIds !== undefined &&
        (!Array.isArray(l.simIds) || !l.simIds.every((x) => ID_RE.test(x || ""))))
        return `${track} 課 ${l.id} simIds 格式不正確`;
      if (l.videos !== undefined) {
        if (!Array.isArray(l.videos) || l.videos.length > 12) return `${track} 課 ${l.id} videos 太多`;
        for (const v of l.videos)
          if (!isObj(v) || !isStr(v.src, 1000) || !/^(\/|https:\/\/)/.test(v.src) || !isStr(v.title, 300))
            return `${track} 課 ${l.id} 影片格式不正確（src 限站內路徑或 https）`;
      }
      if (l.geometrySpec !== undefined) {
        const g = l.geometrySpec;
        if (!isObj(g) || !Array.isArray(g.bboxMm) || g.bboxMm.length !== 3 ||
          !g.bboxMm.every((x) => typeof x === "number" && x > 0 && x < 10000))
          return `${track} 課 ${l.id} geometrySpec 格式不正確`;
      }
    }
  }
  if (c.subsystems !== undefined) {
    if (!Array.isArray(c.subsystems) || c.subsystems.length > 30) return "subsystems 太多";
    const ids = new Set();
    for (const s of c.subsystems) {
      if (!isObj(s) || !ID_RE.test(s.id || "") || !isStr(s.label, 200) || !s.label.trim())
        return "subsystem id/名稱格式不正確";
      if (ids.has(s.id)) return `subsystem id 重複：${s.id}`;
      ids.add(s.id);
      if (s.status !== undefined && !["live", "reserved"].includes(s.status))
        return `subsystem ${s.id} status 必須是 live/reserved`;
      if (s.designNotes !== undefined && !isStrArr(s.designNotes, 40, 4000))
        return `subsystem ${s.id} designNotes 格式不正確`;
      if (s.sources !== undefined) {
        if (!Array.isArray(s.sources) || s.sources.length > 20) return `subsystem ${s.id} sources 太多`;
        for (const src of s.sources)
          if (!isObj(src) || !isStr(src.label, 300) || !isStr(src.url, 1000) ||
            !/^https:\/\//.test(src.url))
            return `subsystem ${s.id} 來源連結必須是 https`;
      }
      if (s.lessonIds !== undefined &&
        (!Array.isArray(s.lessonIds) || !s.lessonIds.every((x) => ID_RE.test(x || ""))))
        return `subsystem ${s.id} lessonIds 格式不正確`;
      if (s.acceptance !== undefined && !isStr(s.acceptance, 4000))
        return `subsystem ${s.id} acceptance 太長`;
      if (s.exportFiles !== undefined && !isStrArr(s.exportFiles, 40, 500))
        return `subsystem ${s.id} exportFiles 格式不正確`;
      if (s.variants !== undefined) {
        if (!Array.isArray(s.variants) || s.variants.length > 10)
          return `subsystem ${s.id} variants 太多`;
        const vids = new Set();
        for (const v of s.variants) {
          if (!isObj(v) || !ID_RE.test(v.id || "") || !isStr(v.label, 200) || !v.label.trim())
            return `subsystem ${s.id} variant id/名稱格式不正確`;
          if (vids.has(v.id)) return `subsystem ${s.id} variant id 重複：${v.id}`;
          vids.add(v.id);
          if (v.status !== undefined && !["live", "reserved"].includes(v.status))
            return `subsystem ${s.id} variant ${v.id} status 必須是 live/reserved`;
          if (v.lessonIds !== undefined &&
            (!Array.isArray(v.lessonIds) || !v.lessonIds.every((x) => ID_RE.test(x || ""))))
            return `subsystem ${s.id} variant ${v.id} lessonIds 格式不正確`;
          if (v.exportFiles !== undefined && !isStrArr(v.exportFiles, 40, 500))
            return `subsystem ${s.id} variant ${v.id} exportFiles 格式不正確`;
          if (v.note !== undefined && !isStr(v.note, 4000))
            return `subsystem ${s.id} variant ${v.id} note 太長`;
        }
      }
    }
  }
  if (c.exportAssembly !== undefined) {
    const ea = c.exportAssembly;
    if (!isObj(ea) || ea.mode !== "block-selection" ||
      !["reserved", "live"].includes(ea.status) ||
      typeof ea.compileVerify !== "boolean" || !isStr(ea.note, 4000))
      return "exportAssembly 格式不正確";
  }
  return null;
}

/** 引擎設定驗證；回傳 {error} 或 {warnings:[…]}。 */
export function validateEngineConfig(cfg, edition) {
  const warnings = [];
  if (!isObj(cfg)) return { error: "引擎設定格式不正確" };
  if (JSON.stringify(cfg).length > MAX_ENGINE_BYTES) return { error: "引擎設定太大" };
  if (cfg.schemaVersion !== 1) return { error: "schemaVersion 必須是 1" };
  if (!COURSE_EDITIONS.includes(cfg.edition)) return { error: "edition 必須是 2026 或 2027" };
  if (edition && cfg.edition !== edition)
    return { error: `設定 edition（${cfg.edition}）與目標版本（${edition}）不一致` };
  if (!isStr(cfg.wpilibVersion, 40) || !cfg.wpilibVersion.trim())
    return { error: "wpilibVersion 不可空白" };
  const prefixes = cfg.allowedImportPrefixes;
  if (!Array.isArray(prefixes) || prefixes.length === 0 || prefixes.length > 30 ||
    !prefixes.every((p) => typeof p === "string" && /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*\.$/.test(p)))
    return { error: "allowedImportPrefixes 格式不正確（小寫套件前綴、以 . 結尾）" };
  if (cfg.packages !== undefined) {
    if (!isObj(cfg.packages)) return { error: "packages 格式不正確" };
    for (const [cls, pkg] of Object.entries(cfg.packages)) {
      if (!/^[A-Z][A-Za-z0-9_]*$/.test(cls) || typeof pkg !== "string" ||
        !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(pkg))
        return { error: `packages.${cls} 格式不正確` };
      if (!prefixes.some((p) => (pkg + ".").startsWith(p)))
        return { error: `packages.${cls}（${pkg}）不在 allowedImportPrefixes 內，學員 import 會被擋` };
      if (!ENGINE_KNOWN_CLASSES.includes(cls) &&
        !(isObj(cfg.classAliases) && cfg.classAliases[cls]))
        warnings.push(`packages.${cls} 不是引擎已知類別，需 classAliases 映射才能在備援執行`);
    }
  }
  if (cfg.classAliases !== undefined) {
    if (!isObj(cfg.classAliases)) return { error: "classAliases 格式不正確" };
    for (const [from, to] of Object.entries(cfg.classAliases)) {
      if (!/^[A-Z][A-Za-z0-9_]*$/.test(from)) return { error: `classAliases 鍵格式不正確：${from}` };
      if (!ENGINE_KNOWN_CLASSES.includes(to))
        return { error: `classAliases.${from} 指向未知引擎類別：${to}` };
      if (ENGINE_KNOWN_CLASSES.includes(from) && from !== to)
        return { error: `classAliases 不可覆寫引擎已知類別：${from}` };
    }
  }
  if (cfg.methodAliases !== undefined) {
    if (!isObj(cfg.methodAliases)) return { error: "methodAliases 格式不正確" };
    for (const [from, to] of Object.entries(cfg.methodAliases)) {
      if (!/^[a-z][A-Za-z0-9_]*$/.test(from)) return { error: `methodAliases 鍵格式不正確：${from}` };
      if (!ENGINE_KNOWN_METHODS.includes(to))
        return { error: `methodAliases.${from} 指向未知引擎方法：${to}` };
    }
  }
  const params = cfg.parameters;
  if (!isObj(params)) return { error: "缺少 parameters" };
  const ranges = {
    tickSec: [0.005, 0.05], encoderTicksPerRev: [1, 100000],
    wheelDiameterM: [0.01, 1], gearRatio: [0.1, 100],
    flywheelRpmPerVolt: [50, 2000], flywheelLoadRpm: [0, 1000],
  };
  for (const [k, [lo, hi]] of Object.entries(ranges)) {
    const v = params[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi)
      return { error: `parameters.${k} 需在 ${lo}–${hi} 之間` };
  }
  if (params.tickSec !== 0.02)
    warnings.push("tickSec 不是 WPILib 標準 0.02 秒，模擬物理與參考解可能受影響");
  if (cfg.motorCanIds !== undefined) {
    if (!isObj(cfg.motorCanIds)) return { error: "motorCanIds 格式不正確" };
    const seen = new Map();
    for (const [name, id] of Object.entries(cfg.motorCanIds)) {
      if (!Number.isInteger(id) || id < 0 || id > 62)
        return { error: `motorCanIds.${name} 需是 0–62 的整數` };
      if (seen.has(id)) return { error: `motorCanIds 重複：${name} 與 ${seen.get(id)} 都是 ${id}` };
      seen.set(id, name);
    }
    for (const req of ["leftDrive", "rightDrive", "intake", "indexer", "flywheel"])
      if (!(req in cfg.motorCanIds)) return { error: `motorCanIds 缺少 ${req}` };
  }
  if (cfg.dashboardKeys !== undefined) {
    if (!isObj(cfg.dashboardKeys)) return { error: "dashboardKeys 格式不正確" };
    for (const [k, v] of Object.entries(cfg.dashboardKeys))
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(k) || typeof v !== "string" ||
        !/^[A-Za-z][A-Za-z0-9_]*$/.test(v))
        return { error: `dashboardKeys.${k} 格式不正確` };
  }
  if (cfg.networkTables !== undefined) {
    if (!isObj(cfg.networkTables)) return { error: "networkTables 格式不正確" };
    for (const [k, v] of Object.entries(cfg.networkTables))
      if (typeof v !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(v))
        return { error: `networkTables.${k} 格式不正確` };
  }
  if (cfg.judge !== undefined) {
    if (!isObj(cfg.judge)) return { error: "judge 格式不正確" };
    const id = cfg.judge.judge0LanguageId;
    if (id !== undefined && (!Number.isInteger(id) || id < 1 || id > 100000))
      return { error: "judge.judge0LanguageId 需是正整數" };
    if (id !== undefined && id !== 91)
      warnings.push(`judge0LanguageId=${id} 不是 Java (JDK 17) 的 91，判題可能全部編譯失敗`);
  }
  if (cfg.sensors !== undefined && !isObj(cfg.sensors))
    return { error: "sensors 格式不正確" };
  if (cfg.sensors && cfg.sensors.climberCurrentLimitAmps !== undefined) {
    const v = cfg.sensors.climberCurrentLimitAmps;
    if (typeof v !== "number" || v < 1 || v > 120)
      return { error: "sensors.climberCurrentLimitAmps 需在 1–120 之間" };
  }
  return { warnings };
}

/**
 * 版本切換前完整性驗證：目標版課程+引擎都已發布且結構合法、
 * 程式課齊全（模擬課有 starter、每課有題庫）才准切換，
 * 避免學員切過去看到半套課程。2026 有程式碼種子備援，永遠可切回。
 * 回傳 { ok, checks: [{name, ok, detail}] }。
 */
export function checkEditionCompleteness(content, engine, edition) {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail: detail || "" });
  if (edition === "2026") {
    add("2026 程式碼種子備援", true, "無 D1 發布內容時網站自動用種子，可隨時切回");
    return { ok: true, checks };
  }
  add("課程內容已發布", Boolean(content),
    content ? `已發布：${content.label || edition}` : "尚無已發布課程內容，先在該版本匯入種子或編輯後發布");
  if (content) {
    const err = validateCourseContent(content, edition);
    add("課程內容結構驗證", !err, err || "通過");
    const lessons = content.programming?.lessons || [];
    add("程式主線課數", lessons.length >= 24, `目前 ${lessons.length} 課（需 24 課含部件進階）`);
    const noStarter = lessons.filter((l) =>
      l.kind !== "concept" &&
      (!l.judgeProblemIds || l.judgeProblemIds.length === 0) && !l.starter)
      .map((l) => l.id);
    add("模擬課 starter 齊全", noStarter.length === 0,
      noStarter.length ? `缺少 starter：${noStarter.join("、")}` : "課 6–24 皆有 starter");
    const noQuiz = lessons.filter((l) => !l.quiz || l.quiz.length === 0)
      .map((l) => l.id);
    add("每課題庫齊全", noQuiz.length === 0,
      noQuiz.length ? `缺少題庫：${noQuiz.join("、")}` : "24 課皆有題庫");
    const trackMissing = COURSE_TRACK_IDS.filter((t) =>
      !Array.isArray(content.tracks?.[t]) || content.tracks[t].length === 0);
    add("其他五主線齊全", trackMissing.length === 0,
      trackMissing.length ? `缺少：${trackMissing.join("、")}` : "六主線齊全");
    if (edition === "2027") {
      const alphaOk = /alpha/i.test(content.label || "") ||
        /alpha/i.test(content.alphaNotice || "") ||
        lessons.every((l) => (l.content || []).some((p) => /alpha/i.test(p)));
      add("2027 alpha 標示", alphaOk,
        alphaOk ? "課文/標籤含 alpha 標示" : "2027 內容必須標示 alpha、以正式版為準");
    }
  }
  add("引擎設定已發布", Boolean(engine),
    engine ? `WPILib ${engine.wpilibVersion}` : "尚無已發布引擎設定，先驗證並發布（管理員）");
  if (engine) {
    const result = validateEngineConfig(engine, edition);
    add("引擎設定結構驗證", !result.error,
      result.error || (result.warnings?.length
        ? `通過（警告：${result.warnings.join("；")}）` : "通過"));
  }
  return { ok: checks.every((c) => c.ok), checks };
}

// ---- D1 存取（表不存在的舊測試 DB 一律回 null，走種子備援） ----

async function rowByStatus(env, table, edition, status) {
  try {
    return await env.DB.prepare(
      `SELECT * FROM ${table} WHERE edition=? AND status=? ORDER BY created_at DESC LIMIT 1`
    ).bind(edition, status).first();
  } catch { return null; }
}

export async function getActiveEdition(env) {
  try {
    const row = await env.DB.prepare(
      "SELECT value FROM app_settings WHERE key='course_active_edition'"
    ).first();
    return COURSE_EDITIONS.includes(row && row.value) ? row.value : "2026";
  } catch { return "2026"; }
}

// isolate 快取：判題/模擬課 id 與 judge 語言不必每次打 D1。
let cache = null; // {at, edition, content, engine}
const CACHE_TTL_MS = 30_000;
export function invalidateCourseCache() { cache = null; }

export async function getActiveCourse(env, parseJsonText, force = false) {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache;
  const edition = await getActiveEdition(env);
  const [contentRow, engineRow] = await Promise.all([
    rowByStatus(env, "course_content_versions", edition, "published"),
    rowByStatus(env, "engine_config_versions", edition, "published"),
  ]);
  cache = {
    at: Date.now(), edition,
    content: contentRow ? parseJsonText(contentRow.content_json, null) : null,
    engine: engineRow ? parseJsonText(engineRow.config_json, null) : null,
  };
  return cache;
}

/** 啟用版程式課 id（依課號）；無發布內容回 null（呼叫端用種子清單）。 */
export function programmingLessonIdsFrom(content) {
  if (!content || !content.programming || !Array.isArray(content.programming.lessons))
    return null;
  const ids = [...content.programming.lessons]
    .sort((a, b) => a.number - b.number).map((l) => l.id);
  return ids.length ? ids : null;
}

/** 啟用版模擬課 id（無判題題目且非觀念課的程式課）。 */
export function simLessonIdsFrom(content) {
  if (!content || !content.programming || !Array.isArray(content.programming.lessons))
    return null;
  return content.programming.lessons
    .filter((l) => l.kind !== "concept" && (!l.judgeProblemIds || l.judgeProblemIds.length === 0))
    .map((l) => l.id);
}

async function saveVersion(env, deps, table, jsonColumn, edition, doc, status, note, caller) {
  const id = deps.newId();
  const now = new Date().toISOString();
  if (status === "published")
    await env.DB.prepare(
      `UPDATE ${table} SET status='archived' WHERE edition=? AND status='published'`
    ).bind(edition).run();
  if (status === "draft")
    await env.DB.prepare(
      `UPDATE ${table} SET status='archived' WHERE edition=? AND status='draft'`
    ).bind(edition).run();
  await env.DB.prepare(
    `INSERT INTO ${table} (id, edition, ${jsonColumn}, status, note, created_by, created_at, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, edition, JSON.stringify(doc), status, note || "",
    caller ? caller.id : null, now, status === "published" ? now : null).run();
  invalidateCourseCache();
  return id;
}

function summarizeVersions(rows, jsonColumn, parseJsonText) {
  return (rows || []).map((r) => {
    const doc = parseJsonText(r[jsonColumn], null);
    let summary = "";
    if (doc && doc.programming) {
      const tracks = doc.tracks || {};
      const trackTotal = COURSE_TRACK_IDS.reduce(
        (n, t) => n + (Array.isArray(tracks[t]) ? tracks[t].length : 0), 0);
      summary = `程式 ${doc.programming.lessons?.length ?? 0} 課＋其他主線 ${trackTotal} 課`;
    } else if (doc) {
      summary = `WPILib ${doc.wpilibVersion ?? "?"}・別名 ${Object.keys(doc.classAliases || {}).length} 類別/${Object.keys(doc.methodAliases || {}).length} 方法`;
    }
    const { [jsonColumn]: _omit, ...rest } = r;
    return { ...rest, summary };
  });
}

/**
 * 課程內容管理路由。回傳 Response 或 null（非本模組路徑）。
 * deps: {jsonResponse,errorResponse,readJson,requireModerator,requireAdmin,
 *        auditLog,newId,parseJsonText}
 */
export async function handleCourseRoutes(request, env, path, url, deps) {
  const { jsonResponse, errorResponse, readJson, parseJsonText } = deps;

  // 學員端：只回啟用版本的已發布內容/引擎設定（無發布版回 null，前端用種子）。
  if (request.method === "GET" && path === "/api/course/content") {
    const active = await getActiveCourse(env, parseJsonText);
    return jsonResponse({
      ok: true, edition: active.edition,
      content: active.content, engineConfig: active.engine,
      source: active.content ? "d1" : "seed",
    }, 200, request);
  }

  if (!path.startsWith("/api/admin/course")) return null;

  const adminOnly =
    path.endsWith("/edition") || path.endsWith("/export") ||
    path.endsWith("/import") || path.endsWith("/reset-seed") ||
    path === "/api/admin/course/engine/publish" ||
    path === "/api/admin/course/engine/restore";
  const { caller, error } = adminOnly
    ? await deps.requireAdmin(request, env)
    : await deps.requireModerator(request, env);
  if (error) return error;
  const isAdmin = caller.role === "admin";

  if (request.method === "GET" && path === "/api/admin/course") {
    const edition = COURSE_EDITIONS.includes(url.searchParams.get("edition"))
      ? url.searchParams.get("edition") : await getActiveEdition(env);
    const [pub, draft, versions, ePub, eDraft, eVersions, activeEdition] =
      await Promise.all([
        rowByStatus(env, "course_content_versions", edition, "published"),
        rowByStatus(env, "course_content_versions", edition, "draft"),
        Promise.resolve(env.DB.prepare(
          `SELECT v.id,v.edition,v.status,v.note,v.created_by,v.created_at,v.published_at,
                  v.content_json,p.name AS created_by_name
           FROM course_content_versions v LEFT JOIN profiles p ON p.id=v.created_by
           WHERE v.edition=? ORDER BY v.created_at DESC LIMIT 30`).bind(edition).all())
          .catch(() => ({ results: [] })),
        rowByStatus(env, "engine_config_versions", edition, "published"),
        rowByStatus(env, "engine_config_versions", edition, "draft"),
        Promise.resolve(env.DB.prepare(
          `SELECT v.id,v.edition,v.status,v.note,v.created_by,v.created_at,v.published_at,
                  v.config_json,p.name AS created_by_name
           FROM engine_config_versions v LEFT JOIN profiles p ON p.id=v.created_by
           WHERE v.edition=? ORDER BY v.created_at DESC LIMIT 30`).bind(edition).all())
          .catch(() => ({ results: [] })),
        getActiveEdition(env),
      ]);
    return jsonResponse({
      ok: true, edition, activeEdition, isAdmin,
      published: pub ? parseJsonText(pub.content_json, null) : null,
      draft: draft ? parseJsonText(draft.content_json, null) : null,
      versions: summarizeVersions(versions.results, "content_json", parseJsonText),
      enginePublished: ePub ? parseJsonText(ePub.config_json, null) : null,
      engineDraft: eDraft ? parseJsonText(eDraft.config_json, null) : null,
      engineVersions: summarizeVersions(eVersions.results, "config_json", parseJsonText),
    }, 200, request);
  }

  // ---- 課程內容：草稿 / 發布 / 回復（幹部可） ----
  if (request.method === "POST" &&
    ["/api/admin/course/draft", "/api/admin/course/publish"].includes(path)) {
    const body = await readJson(request);
    const edition = body && body.edition;
    if (!COURSE_EDITIONS.includes(edition))
      return errorResponse("edition 必須是 2026 或 2027", 400, request);
    let content = body.content;
    if (!content && path.endsWith("/publish")) {
      const draft = await rowByStatus(env, "course_content_versions", edition, "draft");
      if (!draft) return errorResponse("目前沒有草稿可發布。", 400, request);
      content = parseJsonText(draft.content_json, null);
    }
    const err = validateCourseContent(content, edition);
    if (err) return errorResponse(err, 400, request);
    const status = path.endsWith("/publish") ? "published" : "draft";
    const id = await saveVersion(env, deps, "course_content_versions", "content_json",
      edition, content, status, body.note || (status === "published" ? "發布" : "手動草稿"), caller);
    if (status === "published")
      await env.DB.prepare(
        "UPDATE course_content_versions SET status='archived' WHERE edition=? AND status='draft'"
      ).bind(edition).run();
    await deps.auditLog(env, caller, `course_content.${status === "published" ? "publish" : "draft"}`,
      "course_content", id, { edition });
    return jsonResponse({ ok: true, id }, 200, request);
  }
  if (request.method === "POST" && path === "/api/admin/course/restore") {
    const body = await readJson(request);
    const row = body && body.versionId
      ? await Promise.resolve(env.DB.prepare("SELECT * FROM course_content_versions WHERE id=?")
          .bind(body.versionId).first()).catch(() => null) : null;
    if (!row) return errorResponse("找不到這個版本。", 404, request);
    const content = parseJsonText(row.content_json, null);
    const err = validateCourseContent(content, row.edition);
    if (err) return errorResponse(err, 400, request);
    const id = await saveVersion(env, deps, "course_content_versions", "content_json",
      row.edition, content, "published", `回復版本 ${row.id.slice(0, 8)}`, caller);
    await deps.auditLog(env, caller, "course_content.restore", "course_content", id,
      { edition: row.edition, from: row.id });
    return jsonResponse({ ok: true, id }, 200, request);
  }

  // ---- 引擎設定：草稿/驗證（幹部）、發布/回復（管理員） ----
  if (request.method === "POST" && path === "/api/admin/course/engine/validate") {
    const body = await readJson(request);
    const result = validateEngineConfig(body && body.config, body && body.edition);
    return jsonResponse({
      ok: !result.error, error: result.error || null,
      warnings: result.warnings || [],
    }, result.error ? 400 : 200, request);
  }
  if (request.method === "POST" &&
    ["/api/admin/course/engine/draft", "/api/admin/course/engine/publish"].includes(path)) {
    const body = await readJson(request);
    const edition = body && body.edition;
    if (!COURSE_EDITIONS.includes(edition))
      return errorResponse("edition 必須是 2026 或 2027", 400, request);
    let config = body.config;
    if (!config && path.endsWith("/publish")) {
      const draft = await rowByStatus(env, "engine_config_versions", edition, "draft");
      if (!draft) return errorResponse("目前沒有引擎設定草稿可發布。", 400, request);
      config = parseJsonText(draft.config_json, null);
    }
    const result = validateEngineConfig(config, edition);
    if (result.error) return errorResponse(result.error, 400, request);
    const status = path.endsWith("/publish") ? "published" : "draft";
    const id = await saveVersion(env, deps, "engine_config_versions", "config_json",
      edition, config, status,
      body.note || (status === "published" ? "發布引擎設定" : "引擎設定草稿"), caller);
    if (status === "published")
      await env.DB.prepare(
        "UPDATE engine_config_versions SET status='archived' WHERE edition=? AND status='draft'"
      ).bind(edition).run();
    await deps.auditLog(env, caller,
      `engine_config.${status === "published" ? "publish" : "draft"}`,
      "engine_config", id, { edition, warnings: (result.warnings || []).length });
    return jsonResponse({ ok: true, id, warnings: result.warnings || [] }, 200, request);
  }
  if (request.method === "POST" && path === "/api/admin/course/engine/restore") {
    const body = await readJson(request);
    const row = body && body.versionId
      ? await Promise.resolve(env.DB.prepare("SELECT * FROM engine_config_versions WHERE id=?")
          .bind(body.versionId).first()).catch(() => null) : null;
    if (!row) return errorResponse("找不到這個版本。", 404, request);
    const config = parseJsonText(row.config_json, null);
    const result = validateEngineConfig(config, row.edition);
    if (result.error) return errorResponse(result.error, 400, request);
    const id = await saveVersion(env, deps, "engine_config_versions", "config_json",
      row.edition, config, "published", `回復版本 ${row.id.slice(0, 8)}`, caller);
    await deps.auditLog(env, caller, "engine_config.restore", "engine_config", id,
      { edition: row.edition, from: row.id });
    return jsonResponse({ ok: true, id }, 200, request);
  }

  // ---- AI 改課程助理（幹部自備金鑰；只產建議/草稿，永不直接發布） ----
  if (request.method === "POST" && path === "/api/admin/course/ai/propose") {
    const body = await readJson(request);
    const edition = body && body.edition;
    if (!COURSE_EDITIONS.includes(edition))
      return errorResponse("edition 必須是 2026 或 2027", 400, request);
    const instruction = body && typeof body.instruction === "string"
      ? body.instruction.trim() : "";
    if (!instruction || instruction.length > 1000)
      return errorResponse("請輸入 1000 字內的中文指令。", 400, request);
    if (!deps.aiGenerate)
      return errorResponse("AI 助理尚未啟用。", 503, request);
    // 每日上限以台北日計算（deps.aiDayRange 由 index.js 注入；created_at
    // 為 UTC ISO，須用區間查詢，UTC 日期前綴在台北凌晨會計到前一天）。
    const dayRange = deps.aiDayRange ? deps.aiDayRange() : (() => {
      const startMs = Date.parse(
        `${new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)}T00:00:00+08:00`);
      return { start: new Date(startMs).toISOString(),
        end: new Date(startMs + 24 * 3600 * 1000).toISOString() };
    })();
    let usedToday = 0;
    try {
      const used = await env.DB.prepare(
        `SELECT COUNT(*) AS n FROM audit_logs
         WHERE action IN ('site_ai.request','course_ai.request')
           AND actor_id=? AND created_at >= ? AND created_at < ?`)
        .bind(caller.id, dayRange.start, dayRange.end).first();
      usedToday = used ? used.n : 0;
    } catch { usedToday = 0; }
    if (usedToday >= (deps.aiDailyLimit || 30))
      return errorResponse("今天 AI 使用次數已達上限，明天再試。", 429, request);
    // 基底：D1 草稿/已發布優先；尚無時可用前端傳入的種子（幹部本來
    // 就能編輯草稿，權限等價），仍做結構驗證。
    const [cDraft, cPub, eDraft, ePub] = await Promise.all([
      rowByStatus(env, "course_content_versions", edition, "draft"),
      rowByStatus(env, "course_content_versions", edition, "published"),
      rowByStatus(env, "engine_config_versions", edition, "draft"),
      rowByStatus(env, "engine_config_versions", edition, "published"),
    ]);
    let baseContent = cDraft ? parseJsonText(cDraft.content_json, null)
      : cPub ? parseJsonText(cPub.content_json, null) : null;
    let baseEngine = eDraft ? parseJsonText(eDraft.config_json, null)
      : ePub ? parseJsonText(ePub.config_json, null) : null;
    if (!baseContent && body.baseContent &&
        !validateCourseContent(body.baseContent, edition))
      baseContent = body.baseContent;
    if (!baseEngine && body.baseEngine &&
        !validateEngineConfig(body.baseEngine, edition).error)
      baseEngine = body.baseEngine;
    if (!baseContent)
      return errorResponse("尚無課程基底，請先匯入程式碼種子或儲存一版草稿。", 400, request);
    // 官方來源抓取（白名單網域，附來源給 AI 與幹部核對）。
    const sourceUrls = Array.isArray(body.sourceUrls)
      ? body.sourceUrls.slice(0, 3) : [];
    const sources = [];
    for (const raw of sourceUrls) {
      const url = validateSourceUrl(raw);
      if (!url)
        return errorResponse(
          "來源網址不在官方白名單（docs.wpilib.org / github.com/wpilibsuite / docs.limelightvision.io / wpilib.org）。",
          400, request);
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        const res = await fetch(url, { signal: ctrl.signal,
          headers: { "User-Agent": "FRC7526-course-ai/1.0" } });
        clearTimeout(timer);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const text = (await res.text())
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ").trim().slice(0, 8000);
        sources.push({ url, text });
      } catch {
        return errorResponse(`官方來源抓取失敗：${url}，請確認網址後再試（未產生建議）。`, 502, request);
      }
    }
    await deps.auditLog(env, caller, "course_ai.request", "course_content", null,
      { edition, instruction: instruction.slice(0, 200),
        sources: sources.map((x) => x.url) });
    const prompt = buildCourseAiPrompt({
      edition, instruction, content: baseContent, engine: baseEngine, sources });
    const ai = await deps.aiGenerate(env, caller,
      { prompt, temperature: 0.2, timeoutMs: 60000, json: true });
    if (ai.error)
      return jsonResponse({ ok: false, error: ai.error, code: ai.code || "ai_error" },
        ai.code === "no_key" ? 503 : 502, request);
    let parsed;
    try { parsed = JSON.parse(ai.text); }
    catch { return errorResponse("AI 回傳格式錯誤，未產生建議。", 502, request); }
    const { ops, excluded } = classifyCourseAiOps(parsed.ops, baseContent, baseEngine);
    await deps.auditLog(env, caller, "course_ai.propose", "course_content", null,
      { edition, ops: ops.length, logic: ops.filter((o) => o.logic).length,
        excluded: excluded.length });
    return jsonResponse({
      ok: true, edition, ops, excluded,
      notes: Array.isArray(parsed.notes) ? parsed.notes.slice(0, 20) : [],
      sources: sources.map((x) => x.url),
    }, 200, request);
  }
  if (request.method === "POST" && path === "/api/admin/course/ai/apply") {
    const body = await readJson(request);
    const edition = body && body.edition;
    if (!COURSE_EDITIONS.includes(edition))
      return errorResponse("edition 必須是 2026 或 2027", 400, request);
    const [cDraft, cPub, eDraft, ePub] = await Promise.all([
      rowByStatus(env, "course_content_versions", edition, "draft"),
      rowByStatus(env, "course_content_versions", edition, "published"),
      rowByStatus(env, "engine_config_versions", edition, "draft"),
      rowByStatus(env, "engine_config_versions", edition, "published"),
    ]);
    let baseContent = cDraft ? parseJsonText(cDraft.content_json, null)
      : cPub ? parseJsonText(cPub.content_json, null) : null;
    let baseEngine = eDraft ? parseJsonText(eDraft.config_json, null)
      : ePub ? parseJsonText(ePub.config_json, null) : null;
    if (!baseContent && body.baseContent &&
        !validateCourseContent(body.baseContent, edition))
      baseContent = body.baseContent;
    if (!baseEngine && body.baseEngine &&
        !validateEngineConfig(body.baseEngine, edition).error)
      baseEngine = body.baseEngine;
    if (!baseContent)
      return errorResponse("尚無課程基底，請先匯入程式碼種子或儲存一版草稿。", 400, request);
    const applied = applyCourseAiOps(body.ops, baseContent, baseEngine, edition);
    if (applied.error) return errorResponse(applied.error, 400, request);
    // 邏輯類：行為測試全過（管理員瀏覽器執行參考解/錯誤解驗證）＋
    // 管理員核准，缺一不可；AI 與一般幹部都不能直接上線邏輯變更。
    if (applied.logicCount > 0) {
      if (!isAdmin)
        return errorResponse(
          "勾選含邏輯類變更（引擎設定/starter/驗收/正解），需管理員核准後才能存草稿。",
          403, request);
      if (body.validationPassed !== true)
        return errorResponse(
          "邏輯類變更需先通過行為驗證（參考解通過/錯誤解失敗）才能存草稿。",
          400, request);
    }
    let contentId = null, engineId = null;
    if (applied.content)
      contentId = await saveVersion(env, deps, "course_content_versions",
        "content_json", edition, applied.content, "draft",
        `AI 草稿（幹部勾選核准）：${applied.summary.join("；").slice(0, 120)}`, caller);
    if (applied.engine)
      engineId = await saveVersion(env, deps, "engine_config_versions",
        "config_json", edition, applied.engine, "draft",
        `AI 引擎草稿（管理員核准）：${applied.summary.join("；").slice(0, 120)}`, caller);
    await deps.auditLog(env, caller, "course_ai.apply", "course_content",
      contentId || engineId,
      { edition, ops: applied.ops.length, logic: applied.logicCount,
        summary: applied.summary, validationPassed: body.validationPassed === true });
    return jsonResponse({
      ok: true, contentId, engineId, summary: applied.summary,
      logicCount: applied.logicCount,
      draft: applied.content, engineDraft: applied.engine,
    }, 200, request);
  }

  // ---- 版本切換前完整性檢查（幹部可看，管理員切換） ----
  if (request.method === "GET" && path === "/api/admin/course/edition-check") {
    const edition = COURSE_EDITIONS.includes(url.searchParams.get("edition"))
      ? url.searchParams.get("edition") : "2027";
    const [pub, ePub] = await Promise.all([
      rowByStatus(env, "course_content_versions", edition, "published"),
      rowByStatus(env, "engine_config_versions", edition, "published"),
    ]);
    const result = checkEditionCompleteness(
      pub ? parseJsonText(pub.content_json, null) : null,
      ePub ? parseJsonText(ePub.config_json, null) : null, edition);
    return jsonResponse({ ok: true, edition, ...result }, 200, request);
  }

  // ---- 版本切換（管理員）：切換前完整性驗證全過才准切 ----
  if (request.method === "POST" && path === "/api/admin/course/edition") {
    const body = await readJson(request);
    const edition = body && body.edition;
    if (!COURSE_EDITIONS.includes(edition))
      return errorResponse("edition 必須是 2026 或 2027", 400, request);
    const [pub, ePub] = await Promise.all([
      rowByStatus(env, "course_content_versions", edition, "published"),
      rowByStatus(env, "engine_config_versions", edition, "published"),
    ]);
    const completeness = checkEditionCompleteness(
      pub ? parseJsonText(pub.content_json, null) : null,
      ePub ? parseJsonText(ePub.config_json, null) : null, edition);
    if (!completeness.ok) {
      const failed = completeness.checks.filter((c) => !c.ok)
        .map((c) => `${c.name}：${c.detail}`).join("；");
      return errorResponse(
        `${edition} 版完整性驗證未通過，已擋下切換。${failed}（學員進度會對應保留）`,
        400, request);
    }
    const from = await getActiveEdition(env);
    await env.DB.prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ('course_active_edition', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`
    ).bind(edition, new Date().toISOString()).run();
    invalidateCourseCache();
    await deps.auditLog(env, caller, "course_edition.switch", "course_edition", null,
      { from, to: edition });
    return jsonResponse({ ok: true, activeEdition: edition }, 200, request);
  }

  // ---- 匯出 / 匯入 / 回復程式碼種子（管理員） ----
  if (request.method === "GET" && path === "/api/admin/course/export") {
    const edition = COURSE_EDITIONS.includes(url.searchParams.get("edition"))
      ? url.searchParams.get("edition") : await getActiveEdition(env);
    const [pub, ePub] = await Promise.all([
      rowByStatus(env, "course_content_versions", edition, "published"),
      rowByStatus(env, "engine_config_versions", edition, "published"),
    ]);
    await deps.auditLog(env, caller, "course_content.export", "course_content",
      pub ? pub.id : null, { edition });
    return jsonResponse({
      ok: true, edition,
      content: pub ? parseJsonText(pub.content_json, null) : null,
      engineConfig: ePub ? parseJsonText(ePub.config_json, null) : null,
    }, 200, request);
  }
  if (request.method === "POST" && path === "/api/admin/course/import") {
    const body = await readJson(request);
    const edition = body && body.edition;
    if (!COURSE_EDITIONS.includes(edition))
      return errorResponse("edition 必須是 2026 或 2027", 400, request);
    const err = validateCourseContent(body.content, edition);
    if (err) return errorResponse(`匯入內容驗證失敗：${err}`, 400, request);
    let engineResult = null;
    if (body.engineConfig) {
      engineResult = validateEngineConfig(body.engineConfig, edition);
      if (engineResult.error)
        return errorResponse(`匯入引擎設定驗證失敗：${engineResult.error}`, 400, request);
    }
    const publish = body.publish === true;
    const id = await saveVersion(env, deps, "course_content_versions", "content_json",
      edition, body.content, publish ? "published" : "draft",
      body.note || (publish ? "匯入程式碼種子（發布）" : "匯入內容（待預覽確認後發布）"), caller);
    let engineId = null;
    if (body.engineConfig)
      engineId = await saveVersion(env, deps, "engine_config_versions", "config_json",
        edition, body.engineConfig, publish ? "published" : "draft",
        body.note || (publish ? "匯入程式碼種子引擎設定（發布）" : "匯入引擎設定草稿"), caller);
    await deps.auditLog(env, caller, "course_content.import", "course_content", id,
      { edition, publish, engine: Boolean(engineId) });
    return jsonResponse({ ok: true, id, engineId }, 200, request);
  }
  if (request.method === "POST" && path === "/api/admin/course/reset-seed") {
    const body = await readJson(request);
    const edition = body && COURSE_EDITIONS.includes(body.edition) ? body.edition : "2026";
    // 封存 D1 發布版/草稿，網站自動退回程式碼種子（歷史版本保留可回復）。
    await env.DB.prepare(
      "UPDATE course_content_versions SET status='archived' WHERE edition=? AND status IN ('published','draft')"
    ).bind(edition).run();
    await env.DB.prepare(
      "UPDATE engine_config_versions SET status='archived' WHERE edition=? AND status IN ('published','draft')"
    ).bind(edition).run();
    invalidateCourseCache();
    await deps.auditLog(env, caller, "course_content.reset_seed", "course_content", null,
      { edition });
    return jsonResponse({ ok: true }, 200, request);
  }

  return errorResponse("找不到這個課程管理端點。", 404, request);
}
