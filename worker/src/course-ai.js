// AI 改課程助理（2026-12-16 階段三）：幹部自備 AI 金鑰下指令，
// AI 可查官方新資料（來源 URL 白名單、伺服器抓取附來源），產生
// 課程/引擎設定修改「建議逐項對照」，人工勾選核准才存成草稿，
// AI 不能直接發布/上線。邏輯類（引擎設定、starter、驗收 task、
// 判題 id）另需行為測試全過＋管理員核准（路由層把關）。
// 金鑰處理複用官網 CMS：各幹部自備、加密保存、永不回傳、
// 管理員看不到也用不了別人的金鑰（見 worker/src/index.js AI 區）。
import {
  validateCourseContent, validateEngineConfig,
} from "./course-content.js";

// 與 course-content.js COURSE_TRACK_IDS 相同（寫死避免循環 import TDZ）。
const COURSE_TRACK_IDS = ["fusion", "machining", "electrical", "competition", "outreach"];

function isObj(v) { return v && typeof v === "object" &&!Array.isArray(v);}

// AI 可改的課程路徑白名單：課文/題庫/starter/驗收定義/部件註冊表。
// 不可改 lesson id/課號/stageId（進度對應鍵）、不可碰帳號/權限/學員資料。
const COURSE_PATH_RE = new RegExp(
"^(label|alphaNotice|gameTheme" +
"|programming\\.stages\\[\\d+\\]\\.(title|description|subsystem)" +
"|programming\\.lessons\\[\\d+\\]\\.(title|summary|content|details|quiz|taskIntro|starter|task|judgeHints|subsystem)" +
"|tracks\\.(" + COURSE_TRACK_IDS.join("|") + ")\\[\\d+\\]\\.(title|summary|content|task|quiz|checklist)" +
"|subsystems\\[\\d+\\]\\.(label|designNotes|sources|acceptance|exportFiles|status)" +
"|exportAssembly\\.note)$",
);
// 引擎設定可改欄位（邏輯類）：API 對照與參數。
const ENGINE_PATH_RE =
/^(wpilibVersion|vendorVersions|allowedImportPrefixes|packages|classAliases|methodAliases|parameters|motorCanIds|dashboardKeys|networkTables|sensors|judge)(\.[A-Za-z][A-Za-z0-9_]*)?$/;

const PII_RE = /([A-Z][12]\d{8})|(09\d{2}[-]?\d{3}[-]?\d{3})|([\w.+-]+@[\w-]+\.[\w.]+)/;

/** 邏輯類判定：改了會影響判題/模擬行為，需測試全過＋管理員核准。 */
export function isLogicOp(op) {
if (!isObj(op)) return true;
if (op.target === "engine") return true;
return /\.(starter|task|judgeHints|subsystem)$/.test(op.path || "") ||
/\.quiz$/.test(op.path || "") && quizAnswerChanged(op);
}
function quizAnswerChanged(op) {
// 題庫整包替換時無法在單 op 內判斷正解是否變動，保守視為邏輯類
// 由呼叫端以 before/after 比對覆寫 op.logic；此處預設 false，
// classifyOps 會用實際 before/after 重新判定。
return op._answerChanged === true;
}

function parsePath(path) {
return path.replace(/\[(\d+)\]/g, ".$1").split(".")
.map((p) => (/^\d+$/.test(p)? Number(p): p));
}
function getAt(root, parts) {
let cur = root;
for (const p of parts) {
if (cur === null || typeof cur!== "object") return undefined;
cur = cur[p];
}
return cur;
}
function setAt(root, parts, value) {
let cur = root;
for (let i = 0; i < parts.length - 1; i++) {
const k = parts[i];
if (cur[k] === undefined) return false;
cur = cur[k];
if (typeof cur!== "object" || cur === null) return false;
}
const last = parts[parts.length - 1];
// 陣列只允許既有索引或尾端追加一格，避免跳號造假資料。
if (Array.isArray(cur) && typeof last === "number" && last > cur.length)
return false;
cur[last] = value;
return true;
}

function preview(v) {
if (v === undefined) return "（無）";
const s = typeof v === "string"? v: JSON.stringify(v);
return s.length > 600? s.slice(0, 600) + "…": s;
}

/**
* 驗證並分類 AI 建議 ops（不套用）。回傳 {ops, excluded}：
* ops 含 before/after 預覽、logic 標記、來源與信心；
* excluded 為被擋下的建議與原因（白名單外/個資/路徑不存在）。
*/
export function classifyCourseAiOps(rawOps, baseContent, baseEngine) {
const ops = [];
const excluded = [];
if (!Array.isArray(rawOps)) return { ops, excluded: [{ reason: "AI 回傳格式錯誤"}]};
for (const raw of rawOps.slice(0, 40)) {
if (!isObj(raw) || typeof raw.path!== "string" ||!("value" in raw)) {
excluded.push({ path: String(raw && raw.path), reason: "格式不正確"});
continue;
}
const target = raw.target === "engine"? "engine": "course";
const path = raw.path.trim();
if (/(__proto__|constructor|prototype|password|token|secret|apiKey|role|permission|account|profile|join)/i.test(path)) {
excluded.push({ path, reason: "欄位不在允許範圍"});
continue;
}
const re = target === "engine"? ENGINE_PATH_RE: COURSE_PATH_RE;
if (!re.test(path)) {
excluded.push({ path, reason: "欄位不在 AI 允許範圍（課 id/課號/進度鍵不可改）"});
continue;
}
if (JSON.stringify(raw.value).length > 60000) {
excluded.push({ path, reason: "單項變更太大"});
continue;
}
if (PII_RE.test(JSON.stringify(raw.value).replace(/frc7526@gmail\.com/g, ""))) {
excluded.push({ path, reason: "疑似含個人資料，預設不帶入"});
continue;
}
const root = target === "engine"? baseEngine: baseContent;
if (!root) {
excluded.push({ path, reason: target === "engine"? "尚無引擎設定基底": "尚無課程內容基底"});
continue;
}
const parts = parsePath(path);
const before = getAt(root, parts);
// 課程路徑必須指向既有課/主線（陣列索引不可越界造新課）。
let pathOk = true;
let cur = root;
for (const p of parts.slice(0, -1)) {
if (cur === null || typeof cur!== "object" || cur[p] === undefined) {
pathOk = false; break;
}
cur = cur[p];
}
if (!pathOk) {
excluded.push({ path, reason: "路徑不存在（AI 不可新增課程/階段）"});
continue;
}
let logic = target === "engine" ||
/\.(starter|task|judgeHints|subsystem)$/.test(path);
if (!logic && /\.quiz$/.test(path) && Array.isArray(before) &&
Array.isArray(raw.value)) {
// 正解索引有變動才算邏輯類；純文字修訂是內容類。
const beforeAns = before.map((q) => q && (q.answerIndex?? q.answer));
const afterAns = raw.value.map((q) => q && (q.answerIndex?? q.answer));
logic = JSON.stringify(beforeAns)!== JSON.stringify(afterAns);
}
ops.push({
target, path, value: raw.value,
summary: typeof raw.summary === "string" && raw.summary
? raw.summary.slice(0, 200): path,
source: typeof raw.source === "string" && raw.source
? raw.source.slice(0, 300): "（AI 未附來源，請人工核對）",
confidence: raw.confidence === "low"? "low": "high",
logic,
before: preview(before),
after: preview(raw.value),
});
}
return { ops, excluded};
}

/**
* 套用人工勾選的 ops 到基底文件（深拷貝），整份驗證後回傳。
* 只產生草稿文件，不發布；驗證失敗回 {error}，基底不受影響。
*/
export function applyCourseAiOps(selectedOps, baseContent, baseEngine, edition) {
if (!Array.isArray(selectedOps) || selectedOps.length === 0)
return { error: "沒有勾選任何變更"};
if (selectedOps.length > 40) return { error: "一次勾選太多變更（最多 40 項）"};
const { ops, excluded} = classifyCourseAiOps(selectedOps, baseContent, baseEngine);
if (excluded.length > 0)
return { error: `勾選的變更被擋下：${excluded.map((e) => `${e.path}（${e.reason}）`).join("；")}`};
let content = baseContent? JSON.parse(JSON.stringify(baseContent)): null;
let engine = baseEngine? JSON.parse(JSON.stringify(baseEngine)): null;
for (const op of ops) {
const root = op.target === "engine"? engine: content;
if (!root ||!setAt(root, parsePath(op.path), op.value))
return { error: `套用失敗：${op.path}`};
}
if (ops.some((o) => o.target === "course")) {
const err = validateCourseContent(content, edition);
if (err) return { error: `課程內容驗證失敗：${err}`};
} else content = null;
if (ops.some((o) => o.target === "engine")) {
const result = validateEngineConfig(engine, edition);
if (result.error) return { error: `引擎設定驗證失敗：${result.error}`};
} else engine = null;
return {
content, engine, ops,
logicCount: ops.filter((o) => o.logic).length,
summary: ops.map((o) => o.summary),
};
}

/** 官方來源 URL 白名單（AI 查新資料只准官方文件/變更日誌）。 */
const SOURCE_HOSTS = [
"docs.wpilib.org", "github.com", "raw.githubusercontent.com",
"docs.limelightvision.io", "wpilib.org", "github.wpilib.org",
];
export function validateSourceUrl(raw) {
if (typeof raw!== "string" || raw.length > 600) return null;
let u;
try { u = new URL(raw.trim());} catch { return null;}
if (u.protocol!== "https:" || u.username || u.password) return null;
if (!SOURCE_HOSTS.includes(u.hostname.toLowerCase())) return null;
// github 只准 wpilibsuite 官方組織，避免任意 repo 內容注入。
if (u.hostname === "github.com" &&
!/^\/wpilibsuite(\/|$)/.test(u.pathname)) return null;
if (u.hostname === "raw.githubusercontent.com" &&
!/^\/wpilibsuite(\/|$)/.test(u.pathname)) return null;
return u.toString();
}

/** 組 AI prompt：課程結構摘要＋引擎設定＋官方來源摘錄＋幹部指令。 */
export function buildCourseAiPrompt({ edition, instruction, content, engine, sources}) {
const lessons = (content?.programming?.lessons || []).map((l, i) => ({
index: i, id: l.id, number: l.number, title: l.title,
}));
const tracks = {};
for (const t of COURSE_TRACK_IDS)
tracks[t] = (content?.tracks?.[t] || []).map((l, i) => ({ index: i, id: l.id, title: l.title}));
return [
"你是 FRC 7526 課程修改助理。幹部指令如下，請只輸出 JSON：",
'{"ops":[{"target":"course|engine","path":"...","value":...,"summary":"中文變更摘要","source":"來源 URL 或文件段落","confidence":"high|low"}],"notes":["待確認事項"]}',
`目前版本：${edition} 版課程（${content?.label || ""}）。`,
"course path 白名單：label、alphaNotice、programming.stages[i].(title|description|subsystem)、programming.lessons[i].(title|summary|content|details|quiz|taskIntro|starter|task|judgeHints|subsystem)、tracks.<fusion|machining|electrical|competition|outreach>[i].(title|summary|content|task|quiz|checklist)、subsystems[i].(label|designNotes|sources|acceptance|exportFiles|status)。",
"engine path 白名單：wpilibVersion、vendorVersions、allowedImportPrefixes、packages、classAliases、methodAliases、parameters、motorCanIds、dashboardKeys、networkTables、sensors、judge（可加.子鍵）。",
"禁止改 lesson id/課號/stageId（進度對應鍵）、禁止新增課程、禁止 HTML/JS、禁止帳號/權限/金鑰/個資。",
"content 是段落字串陣列；quiz 是 [{question,options,answerIndex,explanation,hint}]（其他主線用 answer）；starter 是 Java 程式字串；task 是 {goal,apiDoc,hint,timeoutSec}。",
"2027 版文案必須標示 alpha、以正式版為準並附官方來源；不要編造未提供的 API 名稱，不確定標 confidence=low 並寫入 notes。",
"每項變更的 source 必須填依據（官方來源 URL 或幹部指令），沒有依據的不要提出。",
"程式課索引對照：" + JSON.stringify(lessons),
"其他主線索引對照：" + JSON.stringify(tracks),
"目前引擎設定：" + JSON.stringify(engine || {}).slice(0, 4000),
sources && sources.length
? "官方來源摘錄（幹部指定，伺服器抓取）：\n" +
sources.map((s) => `\n${s.text}`).join("\n\n").slice(0, 24000)
: "（幹部未指定來源網址；只能依指令與現有內容提出修訂，source 填幹部指令）",
"幹部指令：" + instruction,
].join("\n");
}
