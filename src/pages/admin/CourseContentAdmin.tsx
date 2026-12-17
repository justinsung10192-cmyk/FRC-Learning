// 課程內容管理（2026-12-16 雙版本架構）：幹部編輯六主線課程與
// 引擎介面設定，草稿/預覽/發布/版本回復；引擎發布、版本切換、
// 匯入匯出限管理員。學員只看啟用版本，進度以 lesson id 對應保留。
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { apiGet, apiPost } from "@/lib/api";
import {
  applyCourseContent, pristineSeedCourseContent, type CourseContent,
} from "@/lib/course-content";
import { buildSeedEngineConfig, type EngineConfig } from "@/lib/engine-config";
import { ROBOT_TASKS } from "@/lib/robot-sim";
import { runHarnessFallback, transpileHarnessJava } from "@/lib/harness-fallback";
import type { TrackId } from "@/lib/track-model";
import { PageHeader, LoadError } from "@/components/page-header";
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { CodeEditor } from "@/components/code-editor";
import { DateTime } from "@/components/date-time";
import { parseJsonInput } from "@/lib/json-input";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { courseCompletenessIssues, courseDiffSummary, searchCourseLessons } from "@/lib/course-checklist";
import { useProfile } from "@/context/ProfileContext";
import { MarkdownEditor } from "@/components/markdown-editor";
import { LessonMarkdownView } from "@/components/lesson-markdown-view";
import { lessonMarkdown, hasBodyMarkdown } from "@/lib/lesson-markdown";

type Edition = "2026" | "2027";
type TrackKey = "programming" | TrackId;

interface VersionRow {
  id: string; edition: string; status: string; note: string;
  created_at: string; published_at: string | null;
  created_by_name: string | null; summary: string;
}
interface AdminData {
  ok: boolean; edition: Edition; activeEdition: Edition; isAdmin: boolean;
  published: CourseContent | null; draft: CourseContent | null;
  versions: VersionRow[];
  enginePublished: EngineConfig | null; engineDraft: EngineConfig | null;
  engineVersions: VersionRow[];
}

const TRACK_LABELS: Record<TrackKey, string> = {
  programming: "程式主線", fusion: "繪圖（Fusion）", machining: "加工",
  electrical: "配電與氣動", competition: "比賽實務", outreach: "公關行政",
};

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
function clone<T>(v: T): T { return JSON.parse(JSON.stringify(v)) as T; }

/** 以候選引擎設定組裝驗證夾具（CAN/dashboard 鍵/套件跟著設定走）。
 * 2027 版夾具用 Telemetry/setThrottle/CANPort 寫法，驗證別名映射
 * 讓參考解通過、錯誤解失敗（與學員 starter 同一表面）。 */
function validationFixture(cfg: EngineConfig, wrong: boolean): string {
  const can = cfg.motorCanIds || {};
  const dk = cfg.dashboardKeys?.TargetDistance || "TargetDistance";
  const pkg = (cls: string, fallback: string) => cfg.packages?.[cls] || fallback;
  const is2027 = cfg.edition === "2027";
  const dashCls = is2027 ? "Telemetry" : "SmartDashboard";
  const dashPkg = is2027
    ? pkg("Telemetry", "org.wpilib.telemetry")
    : pkg("SmartDashboard", "edu.wpi.first.wpilibj.smartdashboard");
  const set = is2027 ? "setThrottle" : "set";
  const ctor = (id: number) => is2027
    ? `new SparkMax(CANPort.CAN_S0, ${id}, MotorType.kBrushless)`
    : `new SparkMax(${id}, MotorType.kBrushless)`;
  return `package frc.robot.subsystems;
import ${pkg("SparkMax", "com.revrobotics.spark")}.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import ${pkg("MathUtil", "edu.wpi.first.math")}.MathUtil;
import ${pkg("DifferentialDrive", "edu.wpi.first.wpilibj.drive")}.DifferentialDrive;
import ${dashPkg}.${dashCls};
import ${pkg("SubsystemBase", "edu.wpi.first.wpilibj2.command")}.SubsystemBase;
import ${pkg("Encoder", "edu.wpi.first.wpilibj")}.Encoder;
${is2027 ? `import ${pkg("CANPort", "org.wpilib.hardware")}.CANPort;` : ""}

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = ${ctor(can.leftDrive ?? 1)};
  private final SparkMax rightMotor = ${ctor(can.rightDrive ?? 2)};
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final Encoder encoder = new Encoder(0, 1);

  public DriveSubsystem() {
    rightMotor.setInverted(true);
    encoder.setDistancePerPulse(Math.PI * ${cfg.parameters.wheelDiameterM} / (${cfg.parameters.encoderTicksPerRev} * ${cfg.parameters.gearRatio}));
  }

  @Override
  public void periodic() {
    ${wrong
      ? `leftMotor.${set}(0.8);\n    rightMotor.${set}(0.8);`
      : `double error = ${dashCls}.getNumber("${dk}", 3) - encoder.getDistance();
    double power = MathUtil.clamp(error * 0.55 - encoder.getRate() * 0.12, -0.85, 0.85);
    leftMotor.${set}(power);
    rightMotor.${set}(power);`}
  }
}
`;
}

export default function CourseContentAdmin() {
  const { profile } = useProfile();
  const [edition, setEdition] = useState<Edition>("2026");
  // 自動暫存綁帳號＋版本（比照官網編輯器）：共用電腦換幹部不會救回
  // 前一人的修改，2026/2027 暫存互不串版。僅存本機瀏覽器，不上傳。
  const autosaveKey = `frc.courseAutosave.${profile?.id || "anon"}.${edition}`;
  const [autosaveRestore, setAutosaveRestore] = useState<
    { content: CourseContent; engineText: string; at?: string } | null>(null);
  const [data, setData] = useState<AdminData | null>(null);
  const [content, setContent] = useState<CourseContent | null>(null);
  const [savedContent, setSavedContent] = useState<CourseContent | null>(null);
  const [savedEngineText, setSavedEngineText] = useState("");
  const [engineText, setEngineText] = useState("");
  const [track, setTrack] = useState<TrackKey>("programming");
  const [lessonId, setLessonId] = useState("");
  const [lessonQuery, setLessonQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [validation, setValidation] = useState<string[]>([]);
  const [showJson, setShowJson] = useState(false);
  const [editionCheck, setEditionCheck] = useState<
    { ok: boolean; checks: { name: string; ok: boolean; detail: string }[] } | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiSources, setAiSources] = useState(
    "https://docs.wpilib.org/en/latest/docs/yearly-overview/yearly-changelog.html");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [aiOps, setAiOps] = useState<any[]>([]);
  const [aiSelected, setAiSelected] = useState<Record<number, boolean>>({});
  const [aiExpanded, setAiExpanded] = useState<Record<number, boolean>>({});
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [aiExcluded, setAiExcluded] = useState<any[]>([]);
  const [aiNotes, setAiNotes] = useState<string[]>([]);
  // 版本切換/操作後重載可能交錯完成：只接受目前版本且序號最新的回應，
  // 避免舊版內容被配上新版 edition 後儲存或發布。
  const editionRef = useRef<Edition>(edition);
  const profileIdRef = useRef(profile?.id);
  profileIdRef.current = profile?.id;
  // 載入當下的帳號：跨分頁換帳號後，在重新載入前不把前一人的
  // 未儲存修改寫進新帳號的暫存、也不刪新帳號的暫存。
  const loadedProfileRef = useRef<string | undefined>(undefined);
  const loadSeqRef = useRef(0);

  const load = useCallback(async (ed: Edition) => {
    if (ed !== editionRef.current) return;
    const seq = ++loadSeqRef.current;
    const isLatest = () => seq === loadSeqRef.current && ed === editionRef.current;
    setLoadError("");
    try {
      const d = await apiGet<AdminData>(`/api/admin/course?edition=${ed}`);
      if (!isLatest()) return;
      if (d.edition !== ed) throw new Error("課程版本回應不一致，請重新載入。");
      loadedProfileRef.current = profileIdRef.current;
      setData(d);
      const initial = d.draft || d.published || pristineSeedCourseContent(ed);
      setContent(clone(initial));
      setSavedContent(clone(initial));
      setLessonId(initial.programming.lessons[0]?.id || "");
      const engineInit = JSON.stringify(
        d.engineDraft || d.enginePublished || buildSeedEngineConfig(ed), null, 2);
      setEngineText(engineInit);
      setSavedEngineText(engineInit);
      // 偵測上次未儲存的自動暫存（與目前草稿/已發布不同才提示救回；
      // 損壞或版本不符直接忽略，不擋編輯）。
      try {
        const rawAuto = localStorage.getItem(
          `frc.courseAutosave.${profileIdRef.current || "anon"}.${ed}`);
        const auto = rawAuto ? JSON.parse(rawAuto) : null;
        if (auto?.content?.edition === ed
          && Array.isArray(auto.content.programming?.lessons)
          && auto.content.tracks && typeof auto.engineText === "string"
          && (JSON.stringify(auto.content) !== JSON.stringify(initial)
            || auto.engineText !== engineInit)) {
          setAutosaveRestore({ content: clone(auto.content),
            engineText: auto.engineText, at: auto.at });
        } else setAutosaveRestore(null);
      } catch { setAutosaveRestore(null); }
      setValidation([]);
      setAiOps([]); setAiExcluded([]); setAiNotes([]);
      try {
        const chk = await apiGet<{ ok: boolean; checks: { name: string; ok: boolean; detail: string }[] }>(
          `/api/admin/course/edition-check?edition=${ed}`);
        if (isLatest()) setEditionCheck(chk);
      } catch { if (isLatest()) setEditionCheck(null); }
      try {
        const ai = await apiGet<{ aiSettings: { configured: boolean } }>(
          "/api/admin/site-content/ai-settings");
        if (isLatest()) setAiConfigured(ai.aiSettings.configured);
      } catch { if (isLatest()) setAiConfigured(null); }
    } catch (e) {
      if (isLatest()) setLoadError(errMsg(e));
    }
  }, []);

  useEffect(() => { void load(edition); }, [edition, load]);

  const lessons = useMemo(() => {
    if (!content) return [];
    return track === "programming"
      ? content.programming.lessons
      : content.tracks[track];
  }, [content, track]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lesson: any = lessons.find((l) => l.id === lessonId) || lessons[0] || null;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(errMsg(e)); }
    finally { setBusy(false); }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function patchLesson(patch: Record<string, any>) {
    if (!content || !lesson) return;
    const next = clone(content);
    const arr = track === "programming"
      ? next.programming.lessons : next.tracks[track];
    const target = arr.find((l) => l.id === lesson.id);
    if (target) Object.assign(target, patch);
    setContent(next);
  }

  function parseEngine(): EngineConfig {
    return parseJsonInput<EngineConfig>(engineText, "引擎設定 JSON",
      "請檢查逗號、引號與大括號是否配對（最後一項後不要多加逗號），修正後再驗證或儲存。");
  }

  /** 發布前行為驗證：參考解應通過、錯誤解應失敗（用候選設定跑備援引擎）。 */
  async function validateEngineBehavior(cfg: EngineConfig): Promise<string[]> {
    const report: string[] = [];
    const structural = await apiPost<{ ok: boolean; warnings: string[] }>(
      "/api/admin/course/engine/validate", { edition, config: cfg });
    report.push("結構驗證通過");
    for (const w of structural.warnings || []) report.push(`警告：${w}`);
    const task = ROBOT_TASKS["wpilib-2"];
    const ref = await runHarnessFallback(task, validationFixture(cfg, false), { config: cfg });
    report.push(ref.passed
      ? "參考解通過（課 6 定距停車）"
      : `參考解未通過：${ref.compileError || ref.message}`);
    const wrong = await runHarnessFallback(task, validationFixture(cfg, true), { config: cfg });
    report.push(!wrong.passed
      ? "錯誤解正確失敗（固定 power 不停車）"
      : "錯誤解竟然通過，設定可能改壞了判定");
    if (!ref.passed || wrong.passed)
      throw new Error(`行為驗證未通過，已擋下發布。${report.join("；")}`);
    return report;
  }

  const courseDirty = !!savedContent && !!content &&
    (JSON.stringify(savedContent) !== JSON.stringify(content) || savedEngineText !== engineText);
  // 發布前完整性清單：即時列出空欄位/題庫問題，點擊跳到該課修正。
  const completenessIssues = useMemo(
    () => (content && content.edition === edition
      ? courseCompletenessIssues(content) : []),
    [content, edition]);
  // 草稿與已發布差異摘要：發布前一覽改了哪幾課（無已發布版比種子）。
  const diffEntries = useMemo(
    () => (content && content.edition === edition && data?.edition === edition
      ? courseDiffSummary(content,
          data.published || pristineSeedCourseContent(edition)) : []),
    [content, edition, data]);
  // 跨主線課程搜尋：找課不必逐主線翻下拉選單，點擊跳到該課。
  const searchHits = useMemo(
    () => (content && content.edition === edition
      ? searchCourseLessons(content, lessonQuery) : []),
    [content, edition, lessonQuery]);
  // 未儲存時關分頁/重整先提醒（與官網編輯器一致）。
  // hook 必須在下方 early return 之前呼叫。
  useUnsavedWarning(courseDirty);
  // 自動暫存：改了還沒存草稿就先存在本機，重新整理/當機/誤換頁可救回。
  // 只在畫面內容確屬目前版本時寫入，避免切版載入期間把舊版內容
  // 寫進新版暫存；存草稿/發布/取消後 dirty 歸零即清除暫存。
  useEffect(() => {
    if (!savedContent || !content || data?.edition !== edition
      || content.edition !== edition || autosaveRestore
      || loadedProfileRef.current !== profile?.id) return;
    try {
      if (courseDirty) localStorage.setItem(autosaveKey, JSON.stringify(
        { content, engineText, at: new Date().toISOString() }));
      else localStorage.removeItem(autosaveKey);
    } catch { /* 暫存失敗（容量滿等）不擋編輯 */ }
  }, [content, engineText, courseDirty, savedContent, data, edition,
    autosaveKey, autosaveRestore, profile?.id]);
  // 取消編輯：捨棄未儲存變更，回到上次儲存的草稿/已發布狀態；課程不提供刪除
  // （lesson id 對應學員進度，刪除會破壞紀錄），要下架請走版本回復。
  const cancelCourseEdit = () => {
    if (!savedContent) return;
    if (!window.confirm("取消編輯？未儲存的課程/引擎修改會被捨棄，回到上次儲存的狀態。已發布內容與學員進度不受影響。")) return;
    setContent(clone(savedContent));
    setEngineText(savedEngineText);
    setValidation([]);
    void apiPost("/api/admin/site-content/editor-op",
      { op: "cancel", refId: `course-${edition}`, label: "課程內容編輯取消" }).catch(() => {});
    toast.success("已取消編輯，回到上次儲存的狀態");
  };
  if (loadError) return <LoadError message={loadError} onRetry={() => void load(edition)} />;
  // 切換版本載入期間不顯示舊版編輯器，避免把舊內容存進新版。
  if (!data || !content || data.edition !== edition)
    return <p role="status" className="text-sm text-slate-500">載入 {edition} 版課程內容中…</p>;

  const isActive = data.activeEdition === edition;

  return (
    <div className="space-y-6">
      <PageHeader
        title="課程內容管理"
        description="六主線課程與引擎介面設定存資料庫，幹部編輯、預覽、發布，不必寫程式。學員只看啟用版本；進度以課程 id 對應保留，切換版本不重置。"
      />

      {autosaveRestore && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <span className="flex-1 font-bold">
            偵測到上次未儲存的 {edition} 版課程/引擎自動暫存
            {autosaveRestore.at ? <>（<DateTime value={autosaveRestore.at} withTime />）</> : ""}，要救回嗎？
          </span>
          <button type="button" className="min-h-11 rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white"
            onClick={() => {
              setContent(clone(autosaveRestore.content));
              setEngineText(autosaveRestore.engineText);
              setLessonId(autosaveRestore.content.programming.lessons[0]?.id || "");
              setAutosaveRestore(null);
              toast.success("已救回自動暫存，請檢查後儲存草稿");
            }}>救回暫存</button>
          <button type="button" className="min-h-11 rounded-lg bg-slate-100 px-3 py-1.5"
            onClick={() => {
              setAutosaveRestore(null);
              try { localStorage.removeItem(autosaveKey); } catch { /* ignore */ }
            }}>不用了</button>
        </div>
      )}

      <section aria-label="版本切換" className="rounded-2xl border p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="編輯版本" onKeyDown={radioGroupKeyDown}>
          {(["2026", "2027"] as Edition[]).map((ed, edIdx, arr) => (
            <button key={ed} type="button" role="radio" aria-checked={edition === ed}
              tabIndex={radioTabIndex(edIdx, arr.indexOf(edition))}
              onClick={() => {
                if (ed === edition) return;
                if (courseDirty && !window.confirm(
                  `切換到 ${ed} 版會捨棄目前未儲存的課程/引擎修改（含本機自動暫存），確定切換？`)) return;
                try { localStorage.removeItem(autosaveKey); } catch { /* ignore */ }
                setAutosaveRestore(null);
                editionRef.current = ed;
                setEdition(ed);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${edition === ed ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900" : "bg-slate-100"}`}>
              {ed} 版{data.activeEdition === ed ? "（學員目前看到）" : ""}
            </button>
          ))}
          </div>
          {!isActive && (
            <button type="button" disabled={busy || !data.isAdmin}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              onClick={() => void run(async () => {
                if (!window.confirm(`切換學員看到的版本為 ${edition}？進度對應保留，不會刪除。`)) return;
                await apiPost("/api/admin/course/edition", { edition });
                toast.success(`學員版本已切換為 ${edition}`);
                await load(edition);
              })}>
              切換學員到 {edition} 版{data.isAdmin ? "" : "（限管理員）"}
            </button>
          )}
        </div>
        <p className="text-sm text-slate-600">
          {edition} 版狀態：{data.published ? "已有已發布內容（網站即時讀取）" : "尚無已發布內容（網站用程式碼種子）"}
          {data.draft ? "；有未發布草稿" : ""}。引擎設定：
          {data.enginePublished ? "已發布" : "用程式碼種子"}
          {data.engineDraft ? "；有草稿" : ""}。
        </p>
        {editionCheck && !isActive && (
          <div className="rounded-lg bg-slate-50 p-3 text-sm" aria-label="切換前完整性驗證">
            <p className="font-medium">
              切換前完整性驗證：{editionCheck.ok ? "全部通過，可切換" : "尚未通過，切換會被擋下"}
            </p>
            <ul className="mt-1 space-y-0.5">
              {editionCheck.checks.map((c) => (
                <li key={c.name}>{c.ok ? "✓" : "✗"} {c.name}：{c.detail}</li>
              ))}
            </ul>
          </div>
        )}
        {data.isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm"
              onClick={() => void run(async () => {
                if (!window.confirm(`把程式碼種子匯入 ${edition} 版並發布？會覆蓋目前已發布內容（歷史版本保留可回復）。`)) return;
                await apiPost("/api/admin/course/import", {
                  edition, publish: true,
                  content: pristineSeedCourseContent(edition),
                  engineConfig: buildSeedEngineConfig(edition),
                  note: "匯入程式碼種子（發布）",
                });
                toast.success("種子已匯入並發布");
                await load(edition);
              })}>匯入程式碼種子並發布</button>
            <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm"
              onClick={() => void run(async () => {
                if (!window.confirm(`封存 ${edition} 版資料庫內容，網站退回程式碼種子？歷史版本保留可回復。`)) return;
                await apiPost("/api/admin/course/reset-seed", { edition });
                toast.success("已回復程式碼種子");
                await load(edition);
              })}>回復程式碼種子</button>
            <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm"
              onClick={() => void run(async () => {
                const exp = await apiGet(`/api/admin/course/export?edition=${edition}`);
                const blob = new Blob([JSON.stringify(exp, null, 2)], { type: "application/json" });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = `course-${edition}-export.json`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              })}>匯出備份 JSON</button>
          </div>
        )}
      </section>

      <section aria-label="課程編輯" className="rounded-2xl border p-4 space-y-4">
        <h2 className="font-bold">課程編輯（{edition} 版）</h2>
        <div>
          <label className="block text-sm">搜尋課程（跨六主線，標題／摘要／課文／題目／id，多關鍵字以空白分隔）
            <input type="search" autoComplete="off" enterKeyHint="search"
              className="mt-1 min-h-11 w-full rounded-lg border p-2 text-base md:text-sm"
              value={lessonQuery} placeholder="例如：吊掛、PID、machining"
              onChange={(e) => setLessonQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && lessonQuery) setLessonQuery("");
                // 即時篩選已完成搜尋，Enter 只收鍵盤露出結果（與全站搜尋欄一致）
                if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
              }} />
          </label>
          {/* aria-live 只放在筆數/無結果訊息：包住整份結果清單會在每個按鍵把全部課程唸一遍 */}
          {lessonQuery.trim() && (
            <div className="mt-2 text-sm">
              {searchHits.length === 0
                ? <p aria-live="polite" className="text-slate-500">找不到符合「{lessonQuery.trim()}」的課程。</p>
                : (
                  <>
                    <p aria-live="polite" className="text-slate-500">找到 {searchHits.length} 課{searchHits.length >= 30 ? "（僅顯示前 30 課，請加關鍵字縮小範圍）" : ""}，點擊跳到該課：</p>
                    <ul className="mt-1 space-y-1">
                      {searchHits.map((h) => (
                        <li key={`${h.track}:${h.lessonId}`}>
                          <button type="button" className="text-left underline"
                            onClick={() => { setTrack(h.track); setLessonId(h.lessonId); }}>
                            {h.label}：{h.title}
                          </button>
                          <span className="text-slate-500">（符合：{h.matchedIn}）</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="編輯主線" onKeyDown={radioGroupKeyDown}>
          {(Object.keys(TRACK_LABELS) as TrackKey[]).map((t, tIdx, arr) => (
            <button key={t} type="button" role="radio" aria-checked={track === t}
              tabIndex={radioTabIndex(tIdx, arr.indexOf(track))}
              className={`rounded-lg px-3 py-1.5 text-sm ${track === t ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900" : "bg-slate-100"}`}
              onClick={() => {
                setTrack(t);
                const arr = t === "programming" ? content.programming.lessons : content.tracks[t];
                setLessonId(arr[0]?.id || "");
              }}>{TRACK_LABELS[t]}</button>
          ))}
        </div>
        <label className="block text-sm">
          課程
          <select className="mt-1 w-full rounded-lg border p-2" value={lesson?.id || ""}
            onChange={(e) => setLessonId(e.target.value)}>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>第 {l.number} 課：{l.title}（{l.id}）</option>
            ))}
          </select>
        </label>
        {lesson && (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              <label className="block text-sm">標題
                <input className="mt-1 w-full rounded-lg border p-2" value={lesson.title}
                  onChange={(e) => patchLesson({ title: e.target.value })} />
              </label>
              <label className="block text-sm">摘要
                <textarea className="mt-1 w-full rounded-lg border p-2" rows={2} value={lesson.summary}
                  onChange={(e) => patchLesson({ summary: e.target.value })} />
              </label>
              <div className="block text-sm">
                <span className="font-medium">課文（Markdown）</span>
                {!hasBodyMarkdown(lesson) && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                    舊格式已自動轉換，編輯後發布即完成遷移
                  </span>
                )}
                <div className="mt-1">
                  <MarkdownEditor
                    label="Markdown 課文"
                    value={lessonMarkdown(lesson)}
                    onChange={(v) => patchLesson({
                      bodyMarkdown: v,
                      // 同步純文字段落供搜尋/完整性檢查（舊欄位保留可回復）
                      content: v.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).slice(0, 100),
                    })}
                  />
                </div>
              </div>
              {track === "programming" ? (
                <>
                  <label className="block text-sm">驗收任務說明
                    <textarea className="mt-1 w-full rounded-lg border p-2" rows={3}
                      value={lesson.taskIntro || ""}
                      onChange={(e) => patchLesson({ taskIntro: e.target.value })} />
                  </label>
                  {lesson.task && (
                    <>
                      <label className="block text-sm">模擬驗收條件（goal）
                        <textarea className="mt-1 w-full rounded-lg border p-2" rows={2}
                          value={lesson.task.goal}
                          onChange={(e) => patchLesson({ task: { ...lesson.task, goal: e.target.value } })} />
                      </label>
                      <label className="block text-sm">API 說明（每行一項）
                        <textarea className="mt-1 w-full rounded-lg border p-2" rows={4}
                          value={(lesson.task.apiDoc || []).join("\n")}
                          onChange={(e) => patchLesson({
                            task: { ...lesson.task, apiDoc: e.target.value.split("\n").filter(Boolean) },
                          })} />
                      </label>
                      <label className="block text-sm">模擬提示
                        <textarea className="mt-1 w-full rounded-lg border p-2" rows={2}
                          value={lesson.task.hint || ""}
                          onChange={(e) => patchLesson({ task: { ...lesson.task, hint: e.target.value } })} />
                      </label>
                    </>
                  )}
                  {lesson.starter !== undefined && (
                    <div className="block text-sm">Starter 範例程式
                      <CodeEditor className="mt-1 w-full rounded-lg border p-2 font-mono text-base md:text-xs" rows={10}
                        value={lesson.starter || ""}
                        label="Starter 範例程式"
                        resetKey={`${track}:${lesson.id}`}
                        onChange={(v) => patchLesson({ starter: v })} />
                    </div>
                  )}
                </>
              ) : (
                <label className="block text-sm">任務說明
                  <textarea className="mt-1 w-full rounded-lg border p-2" rows={3}
                    value={lesson.task || ""}
                    onChange={(e) => patchLesson({ task: e.target.value })} />
                </label>
              )}
              <QuizEditor
                quiz={lesson.quiz || []}
                answerKey={track === "programming" ? "answerIndex" : "answer"}
                onChange={(quiz) => patchLesson({ quiz })}
              />
            </div>
            <div aria-label="預覽" className="rounded-xl bg-slate-50 p-4 space-y-2">
              <p className="text-xs font-medium text-slate-500">預覽（未發布）</p>
              <h3 className="text-lg font-bold">第 {lesson.number} 課：{lesson.title}</h3>
              <p className="text-sm text-slate-600">{lesson.summary}</p>
              <LessonMarkdownView source={lessonMarkdown(lesson)} />
              <p className="text-sm text-slate-600">
                題庫 {(lesson.quiz || []).length} 題
                {track === "programming" && lesson.judgeProblemIds?.length
                  ? `；判題 ${lesson.judgeProblemIds.join("、")}` : ""}
                {lesson.task?.goal ? `；驗收：${lesson.task.goal}` : ""}
              </p>
              <button type="button" className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm"
                onClick={() => {
                  applyCourseContent(clone(content));
                  toast.success("草稿已套用到本機預覽，前往課程頁查看（重新整理後回復已發布版）");
                }}>套用到本機預覽</button>{" "}
              <Link className="text-sm underline" to="/learn">前往課程頁</Link>
            </div>
          </div>
        )}
        <div aria-label="發布前完整性檢查"
          className={`rounded-lg p-3 text-sm ${completenessIssues.length
            ? "bg-amber-50 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100"
            : "bg-emerald-50 text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100"}`}>
          <p className="font-medium">
            {completenessIssues.length
              ? `發布前完整性檢查：${completenessIssues.length} 項待補（點項目跳到該課修正；空白選項等硬性錯誤發布時會被擋下）`
              : "發布前完整性檢查：全部通過（六主線標題/摘要/課文/題庫齊全）"}
          </p>
          {completenessIssues.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {completenessIssues.slice(0, 30).map((issue, i) => (
                <li key={i}>
                  <button type="button" className="min-h-11 text-left underline"
                    onClick={() => {
                      setTrack(issue.track);
                      if (issue.lessonId) setLessonId(issue.lessonId);
                    }}>
                    {issue.label}：{issue.message}
                  </button>
                </li>
              ))}
              {completenessIssues.length > 30 && (
                <li>…另有 {completenessIssues.length - 30} 項，修正後清單會即時更新</li>
              )}
            </ul>
          )}
        </div>
        <div aria-label="與已發布版差異摘要"
          className="rounded-lg bg-sky-50 p-3 text-sm text-sky-950 dark:bg-sky-500/10 dark:text-sky-100">
          <p className="font-medium">
            {diffEntries.length
              ? `與${data.published ? "已發布版" : "程式碼種子"}差異：${diffEntries.length} 處（點項目跳到該課檢查；發布後學員看到這些變更）`
              : `與${data.published ? "已發布版" : "程式碼種子"}相同，尚無待發布變更`}
          </p>
          {diffEntries.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {diffEntries.slice(0, 30).map((d, i) => (
                <li key={i}>
                  {d.lessonId ? (
                    <button type="button" className="min-h-11 text-left underline"
                      onClick={() => { setTrack(d.track); setLessonId(d.lessonId); }}>
                      {d.label}：{d.message}
                    </button>
                  ) : <span>{d.label}：{d.message}</span>}
                </li>
              ))}
              {diffEntries.length > 30 && (
                <li>…另有 {diffEntries.length - 30} 處</li>
              )}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !courseDirty}
            className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm disabled:opacity-50"
            onClick={cancelCourseEdit}>取消編輯（捨棄未儲存修改）</button>
          <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm"
            onClick={() => void run(async () => {
              await apiPost("/api/admin/course/draft", { edition, content });
              toast.success("草稿已儲存");
              await load(edition);
            })}>儲存草稿</button>
          <button type="button" disabled={busy}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            onClick={() => void run(async () => {
              if (!window.confirm(`發布 ${edition} 版課程內容？學員重新整理後看到新版（與已發布版差異 ${diffEntries.length} 處，見上方摘要）。${
                completenessIssues.length
                  ? `\n注意：完整性檢查尚有 ${completenessIssues.length} 項待補（見上方清單），確定仍要發布？`
                  : ""}`)) return;
              await apiPost("/api/admin/course/publish", { edition, content });
              toast.success("課程內容已發布");
              await load(edition);
            })}>發布課程內容</button>
          <button type="button" className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm"
            onClick={() => setShowJson((v) => !v)}>
            {showJson ? "隱藏" : "進階：整份文件 JSON（含部件註冊表）"}
          </button>
        </div>
        {showJson && (
          <label className="block text-sm">課程文件 JSON（部件 router/climber/turret、匯出組裝預留都在 subsystems/exportAssembly）
            <textarea className="mt-1 w-full rounded-lg border p-2 font-mono text-base md:text-xs" rows={16} autoCapitalize="off" autoCorrect="off" spellCheck={false}
              value={JSON.stringify(content, null, 2)}
              onChange={(e) => {
                try { setContent(JSON.parse(e.target.value) as CourseContent); }
                catch { /* 輸入中暫不合法時不覆蓋 */ }
              }} />
          </label>
        )}
        <VersionList title="課程版本" versions={data.versions} busy={busy}
          onRestore={(id) => void run(async () => {
            if (!window.confirm("回復到這個版本並發布？")) return;
            await apiPost("/api/admin/course/restore", { versionId: id });
            toast.success("已回復版本");
            await load(edition);
          })} />
      </section>


      <section aria-label="AI 改課程助理" className="rounded-2xl border p-4 space-y-3">
        <h2 className="font-bold">AI 改課程助理（{edition} 版）</h2>
        <p className="text-sm text-slate-600">
          用你自己的 AI 金鑰下指令，AI 可查官方新資料（來源限官方白名單），
          產生逐項對照的修改建議；你勾選核准才存成草稿，AI 不能直接發布。
          邏輯類變更（引擎設定/starter/驗收/正解）需行為測試全過＋管理員核准，
          之後仍要人工發布。金鑰在「官網內容管理 → AI 助理與我的金鑰」設定，
          各幹部自備、加密保存、永不回傳，管理員看不到也用不了別人的金鑰。
        </p>
        {aiConfigured === false && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            你尚未設定自己的 AI 金鑰，AI 改課程助理停用中（人工編輯不受影響）。
            請先到官網內容管理的「AI 助理與我的金鑰」填入你自己的金鑰。
          </p>
        )}
        <label className="block text-sm">修改指令
          <textarea className="mt-1 w-full rounded-lg border p-2" rows={3}
            value={aiInstruction} onChange={(e) => setAiInstruction(e.target.value)}
            placeholder="例：依 WPILib 2027 alpha 最新變更，更新課 6 的 starter 與課文 API 名稱，並附來源" />
        </label>
        <label className="block text-sm">官方來源網址（每行一個，最多 3 個；限 docs.wpilib.org、github.com/wpilibsuite、docs.limelightvision.io、wpilib.org）
          <textarea className="mt-1 w-full rounded-lg border p-2 font-mono text-base md:text-xs" rows={2} autoCapitalize="off" autoCorrect="off" spellCheck={false}
            value={aiSources} onChange={(e) => setAiSources(e.target.value)} />
        </label>
        <button type="button" disabled={busy || aiConfigured === false}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          onClick={() => void run(async () => {
            const d = await apiPost<{
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ops: any[]; excluded: any[]; notes: string[];
            }>("/api/admin/course/ai/propose", {
              edition, instruction: aiInstruction,
              sourceUrls: aiSources.split("\n").map((x) => x.trim()).filter(Boolean),
              baseContent: content,
              baseEngine: (() => { try { return parseEngine(); } catch { return undefined; } })(),
            });
            setAiOps(d.ops);
            setAiSelected(Object.fromEntries(d.ops.map((_, i) => [i, true])));
            setAiExcluded(d.excluded || []);
            setAiNotes(d.notes || []);
            toast.success(d.ops.length
              ? `AI 提出 ${d.ops.length} 項建議，請逐項檢查後勾選核准`
              : "AI 未提出可用建議");
          })}>請 AI 產生修改建議</button>
        {aiNotes.length > 0 && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm">
            <p className="font-medium">待確認事項（AI 不確定處）</p>
            <ul className="list-disc pl-5">{aiNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </div>
        )}
        {aiExcluded.length > 0 && (
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="font-medium">被擋下的建議</p>
            <ul className="list-disc pl-5">
              {aiExcluded.map((e, i) => <li key={i}>{e.path}：{e.reason}</li>)}
            </ul>
          </div>
        )}
        {aiOps.length > 0 && (
          <div className="space-y-2">
            {aiOps.map((op, i) => (
              <div key={i} className="rounded-lg border p-3 text-sm space-y-1">
                <label className="flex min-h-11 items-start gap-2">
                  <input type="checkbox" className="mt-1 h-5 w-5"
                    checked={Boolean(aiSelected[i])}
                    onChange={(e) => setAiSelected({ ...aiSelected, [i]: e.target.checked })} />
                  <span>
                    <span className="font-medium">{op.summary}</span>
                    {op.logic && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800">邏輯類：需測試全過＋管理員核准</span>}
                    {op.confidence === "low" && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">信心低</span>}
                    <br />
                    <span className="text-slate-500">{op.target === "engine" ? "引擎設定" : "課程內容"}・{op.path}・來源：{op.source}</span>
                  </span>
                </label>
                <button type="button" aria-expanded={Boolean(aiExpanded[i])}
                  className="flex min-h-11 items-center text-sm text-slate-600 underline"
                  onClick={() => setAiExpanded({ ...aiExpanded, [i]: !aiExpanded[i] })}>
                  {aiExpanded[i] ? "收起逐項對照" : "逐項對照（修改前 → 修改後）"}
                </button>
                {aiExpanded[i] && (
                  <>
                    <p className="mt-1 whitespace-pre-wrap break-words rounded bg-slate-50 p-2 font-mono text-xs">修改前：{op.before}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words rounded bg-emerald-50 p-2 font-mono text-xs">修改後：{op.after}</p>
                  </>
                )}
              </div>
            ))}
            <button type="button" disabled={busy}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              onClick={() => void run(async () => {
                const selected = aiOps.filter((_, i) => aiSelected[i]);
                if (selected.length === 0) throw new Error("請至少勾選一項變更。");
                const logicOps = selected.filter((o) => o.logic);
                let validationPassed = false;
                if (logicOps.length > 0) {
                  if (!data.isAdmin)
                    throw new Error("勾選含邏輯類變更，需管理員核准；請取消勾選邏輯類，或請管理員操作。");
                  // 行為測試：候選引擎設定跑參考解/錯誤解；starter 變更做轉換編譯檢查。
                  let candidate: EngineConfig;
                  try { candidate = parseEngine(); } catch { candidate = buildSeedEngineConfig(edition); }
                  for (const op of selected.filter((o) => o.target === "engine")) {
                    const parts = op.path.split(".");
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    let cur: any = candidate;
                    for (let k = 0; k < parts.length - 1; k++) cur = cur[parts[k]] ??= {};
                    cur[parts[parts.length - 1]] = op.value;
                  }
                  setValidation(await validateEngineBehavior(candidate));
                  for (const op of selected.filter(
                    (o) => o.target === "course" && /\.starter$/.test(o.path))) {
                    transpileHarnessJava(String(op.value), candidate);
                  }
                  validationPassed = true;
                }
                if (!window.confirm(
                  `核准勾選的 ${selected.length} 項變更並存成草稿？（不會直接發布，發布仍需人工操作）`))
                  return;
                const d = await apiPost<{ summary: string[] }>(
                  "/api/admin/course/ai/apply", {
                    edition, ops: selected, validationPassed,
                    baseContent: content,
                    baseEngine: (() => { try { return parseEngine(); } catch { return undefined; } })(),
                  });
                toast.success(`AI 草稿已存（${d.summary.length} 項），請檢查後再發布`);
                setAiOps([]); setAiExcluded([]); setAiNotes([]);
                await load(edition);
              })}>勾選核准並存成草稿（不直接發布）</button>
          </div>
        )}
      </section>

      <section aria-label="引擎設定" className="rounded-2xl border p-4 space-y-3">
        <h2 className="font-bold">引擎介面設定（{edition} 版）</h2>
        <p className="text-sm text-slate-600">
          判題/模擬 API 對照：套件名、類別/方法別名、版本參數、CAN id、
          dashboard 鍵。發布前自動驗證（結構＋參考解通過/錯誤解失敗），
          發布與回復限管理員，改壞可退回歷史版本或種子。
        </p>
        <div className="block text-sm">引擎設定 JSON
          <CodeEditor className="mt-1 w-full rounded-lg border p-2 font-mono text-base md:text-xs" rows={18}
            value={engineText} onChange={setEngineText} label="引擎設定 JSON" resetKey={edition} />
        </div>
        {validation.length > 0 && (
          <ul className="rounded-lg bg-slate-50 p-3 text-sm space-y-1" aria-label="驗證報告">
            {validation.map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm"
            onClick={() => void run(async () => {
              setValidation(await validateEngineBehavior(parseEngine()));
              toast.success("引擎設定驗證通過");
            })}>驗證（結構＋行為）</button>
          <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm"
            onClick={() => void run(async () => {
              await apiPost("/api/admin/course/engine/draft",
                { edition, config: parseEngine() });
              toast.success("引擎設定草稿已儲存");
              await load(edition);
            })}>儲存草稿</button>
          <button type="button" disabled={busy || !data.isAdmin}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            onClick={() => void run(async () => {
              const cfg = parseEngine();
              setValidation(await validateEngineBehavior(cfg));
              if (!window.confirm(`發布 ${edition} 版引擎設定？`)) return;
              await apiPost("/api/admin/course/engine/publish", { edition, config: cfg });
              toast.success("引擎設定已發布");
              await load(edition);
            })}>驗證並發布{data.isAdmin ? "" : "（限管理員）"}</button>
        </div>
        <VersionList title="引擎設定版本" versions={data.engineVersions} busy={busy}
          onRestore={(id) => void run(async () => {
            if (!window.confirm("回復到這個引擎設定版本並發布？")) return;
            await apiPost("/api/admin/course/engine/restore", { versionId: id });
            toast.success("已回復引擎設定");
            await load(edition);
          })} />
      </section>
    </div>
  );
}

function VersionList({ title, versions, busy, onRestore }: {
  title: string; versions: VersionRow[]; busy: boolean;
  onRestore: (id: string) => void;
}) {
  if (versions.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-bold">{title}</h3>
      <ul className="mt-1 divide-y text-sm">
        {versions.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-2 py-1.5">
            <span className="font-medium">{v.status}</span>
            <span>{v.note || "（無備註）"}</span>
            <span className="text-slate-500">{v.summary}</span>
            <span className="text-slate-500">
              {v.created_by_name || "系統"}・<DateTime value={v.created_at} withTime />
            </span>
            {v.status !== "published" && (
              <button type="button" disabled={busy}
                className="rounded bg-slate-100 px-2 py-0.5 text-xs"
                onClick={() => onRestore(v.id)}>回復此版</button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function QuizEditor({ quiz, answerKey, onChange }: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  quiz: any[]; answerKey: string; onChange: (quiz: any[]) => void;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">題庫（{quiz.length} 題，隨機抽題）</legend>
      {quiz.map((q, i) => (
        <div key={i} className="rounded-lg border p-3 space-y-2">
          <label className="block text-sm">第 {i + 1} 題
            <textarea className="mt-1 w-full rounded-lg border p-2" rows={2} value={q.question}
              onChange={(e) => {
                const next = clone(quiz); next[i].question = e.target.value; onChange(next);
              }} />
          </label>
          {(q.options as string[]).map((opt, oi) => (
            <label key={oi} className="flex items-center gap-2 text-sm">
              <input type="radio" name={`quiz-${i}`} checked={q[answerKey] === oi}
                aria-label={`第 ${i + 1} 題選項 ${oi + 1} 為正解`}
                onChange={() => {
                  const next = clone(quiz); next[i][answerKey] = oi; onChange(next);
                }} />
              <input className="w-full rounded-lg border p-1.5" value={opt}
                aria-label={`第 ${i + 1} 題選項 ${oi + 1}`}
                onChange={(e) => {
                  const next = clone(quiz); next[i].options[oi] = e.target.value; onChange(next);
                }} />
            </label>
          ))}
          <label className="block text-sm">解析
            <textarea className="mt-1 w-full rounded-lg border p-2" rows={2}
              value={q.explanation || ""}
              onChange={(e) => {
                const next = clone(quiz); next[i].explanation = e.target.value; onChange(next);
              }} />
          </label>
          <label className="block text-sm">答錯提示（不揭露正解）
            <input className="mt-1 w-full rounded-lg border p-1.5" value={q.hint || ""}
              onChange={(e) => {
                const next = clone(quiz); next[i].hint = e.target.value; onChange(next);
              }} />
          </label>
          <button type="button" className="rounded bg-slate-100 px-2 py-0.5 text-xs"
            onClick={() => onChange(quiz.filter((_, x) => x !== i))}>
            刪除第 {i + 1} 題
          </button>
        </div>
      ))}
      <button type="button" className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm"
        onClick={() => onChange([...quiz, {
          question: "", options: ["", "", "", ""], [answerKey]: 0,
          explanation: "", hint: "",
        }])}>新增題目</button>
    </fieldset>
  );
}
