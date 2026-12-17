// 課程內容文件與載入層（2026-12-16 雙版本架構階段一）：
// 六主線內容存 D1（course_content_versions），網站登入後即時讀取
// 啟用版本（2026/2027 全站一種）覆蓋程式碼種子註冊表；
// D1 無發布內容或讀取失敗時自動用種子，畫面與功能不變。
// 進度以 lesson id 對應保留，切換版本不重置、不刪學員資料。
// 架構說明見 docs/課程雙版本架構.md。
import { LESSONS, STAGES, type Lesson, type Stage } from "../data/robot-course.ts";
import { HARNESS_STARTERS } from "../data/harness-starters.ts";
import { ROBOT_TASKS } from "./robot-sim.ts";
import { TRACK_LESSONS } from "./track-courses.ts";
import type { TrackId, TrackLesson } from "./track-model.ts";
import { build2027CourseContent } from "./course-2027.ts";
import { legacyLessonToMarkdown } from "./lesson-markdown.ts";

export interface SubsystemVariant {
  id: string;
  label: string;
  status: "live" | "reserved";
  /** 學員通過對應課程後才可勾選進最終匯出 */
  lessonIds: string[];
  exportFiles: string[];
  note?: string;
}

export interface SubsystemEntry {
  id: string;
  label: string;
  status: "live" | "reserved";
  /** 部件版本（例 shooter 固定版/旋轉砲塔版）；匯出組裝時學員擇一 */
  variants?: SubsystemVariant[];
  designNotes: string[];
  sources: { label: string; url: string }[];
  lessonIds: string[];
  acceptance: string;
  exportFiles: string[];
}

export interface CourseContent {
  schemaVersion: 1;
  edition: "2026" | "2027";
  label: string;
  wpilibVersion: string;
  gameTheme: string;
  /** 2027 alpha 標示（2026 版無此欄位） */
  alphaNotice?: string;
  /** 官方來源連結（2027 版） */
  sources?: { label: string; url: string }[];
  programming: { stages: Stage[]; lessons: Lesson[] };
  tracks: Record<TrackId, TrackLesson[]>;
  subsystems: SubsystemEntry[];
  /**
   * 最終匯出組裝積木式（架構預留，匯出階段實作）：學員勾選各部件
   * 自己通過的版本，系統組裝完整程式、編譯驗證後下載；
   * 未選部件不產生硬體衝突（CAN/接線/指令綁定只含已選部件）。
   */
  exportAssembly?: {
    mode: "block-selection";
    status: "reserved" | "live";
    compileVerify: boolean;
    note: string;
  };
}

const LESSON_SUBSYSTEM: Record<string, string> = {
  "wpilib-2": "drivetrain", "wpilib-3": "drivetrain", "sensors-1": "drivetrain",
  "sensors-3": "drivetrain", "sensors-2": "drivetrain",
  "ir-3": "intake-indexer", "command-1": "intake-indexer", "command-2": "intake-indexer",
  "ir-1": "shooter", "command-3": "shooter",
  "sensors-4": "vision", "ir-2": "vision",
  "wpilib-1": "autonomous-integration", "git-2": "autonomous-integration",
  "ir-4": "autonomous-integration",
  "router-1": "router",
  "climber-1": "climber",
  "vision-2": "vision",
  "turret-1": "shooter",
};

/** 部件註冊表種子：現行部件 live；router/climber 預留（後續階段補課程/模擬/匯出）。 */
export function seedSubsystems(): SubsystemEntry[] {
  return [
    {
      id: "drivetrain", label: "底盤", status: "live",
      designNotes: ["差速底盤＋編碼器/陀螺儀閉迴路，課程階段二。"],
      sources: [], lessonIds: ["wpilib-2", "wpilib-3", "sensors-1", "sensors-3", "sensors-2"],
      acceptance: "模擬驗收：定距停車、路徑點、轉向與 PID 容差判定。",
      exportFiles: ["subsystems/DriveSubsystem.java"],
    },
    {
      id: "intake-indexer", label: "進球與輸送", status: "live",
      designNotes: ["intake 吸球＋indexer 計數輸送，狀態機協調防卡球，課程階段三。"],
      sources: [], lessonIds: ["ir-3", "command-1", "command-2"],
      acceptance: "模擬驗收：吸球、存滿停機、不卡球連續進球。",
      exportFiles: ["subsystems/IntakeSubsystem.java"],
    },
    {
      id: "shooter", label: "射手（飛輪）", status: "live",
      variants: [
        {
          id: "fixed", label: "固定版射手", status: "live",
          lessonIds: ["ir-1", "command-3"],
          exportFiles: ["subsystems/ShooterSubsystem.java"],
          note: "基礎：飛輪 PID＋前饋、到速送球，靠底盤轉向瞄準。",
        },
        {
          id: "turret", label: "旋轉砲塔（Turret）", status: "live",
          lessonIds: ["turret-1"],
          exportFiles: ["subsystems/TurretSubsystem.java"],
          note: "進階：砲塔角度閉迴路＋Limelight tx 追蹤、軟限位與線纜管理；學員做出可採用版本，匯出時與固定版擇一。",
        },
      ],
      designNotes: [
        "固定版基礎：飛輪 PID＋前饋，到速才送球，課程階段四。",
        "旋轉砲塔進階（預留）：turret 馬達角度控制、tx 追蹤不需轉車身；取捨是多一組馬達/編碼器與限位、線纜纏繞風險，換取瞄準速度與射擊角度自由度。",
      ],
      sources: [], lessonIds: ["ir-1", "command-3"],
      acceptance: "模擬驗收：轉速守恆、到速送球、連射回復。",
      exportFiles: ["subsystems/ShooterSubsystem.java"],
    },
    {
      id: "vision", label: "視覺辨識（Limelight）", status: "live",
      designNotes: [
        "現行：Limelight NetworkTables tx/ty/tv，tx 自動瞄準、距離換算目標轉速（課 16/17）。",
        "擴充預留：ty 三角距離估算（相機高度/仰角/目標高度）、校正流程、光線干擾對策（曝光/閾值/遮罩）、AprilTag 概念（tag id、36h11、姿態估計）。",
        "2027 對應 LimelightLib 2：API 對照放引擎設定 classAliases/methodAliases/packages，部件 id 與進度不變。",
        "取捨：tx 瞄準簡單可靠但只給相對角度；AprilTag 給場地絕對姿態但需標定相機位姿與 tag 地圖，教學先 tx/ty 再 AprilTag。",
      ],
      sources: [
        { label: "Limelight 官方文件（tx/ty/AprilTag）", url: "https://docs.limelightvision.io/docs/docs-limelight/apis/ftc-programming" },
      ],
      lessonIds: ["sensors-4", "ir-2", "vision-2"],
      acceptance: "現行模擬驗收：對準＋到速射球、多距離射球；擴充課驗收後續階段定義（距離估算誤差、校正後瞄準）。",
      exportFiles: ["subsystems/RobotProgram.java（瞄準段）"],
    },
    {
      id: "router", label: "控制盤轉盤（Router）", status: "live",
      designNotes: [
        "2020 Infinite Recharge 控制盤：旋轉控制需同方向轉 3–5 圈（超過 5 圈計數重置、轉速勿超 60 RPM），位置控制需把 FMS 指定顏色對齊感測器至少 5 秒。",
        "主流設計：摩擦輪/滾輪貼盤面由馬達帶轉（氣壓缸或彈簧下壓維持接觸）、REV Color Sensor V3（I2C）讀色計圈與判色；顏色感測近距離（約 2cm 內）最可靠，須現場校正四色門檻並處理邊界混色。",
        "取捨：編碼器計圈穩定但需盤面不打滑；顏色感測直接對應計分條件但受光線/距離影響——教學採顏色感測計圈＋位置控制，編碼器作對照。",
        "FMS 顏色經 Driver Station 傳入，程式讀取後計算需轉的扇區數（注意感測器位置與計分感測器位置的顏色偏移）。",
      ],
      sources: [
        { label: "2020 FRC Game and Season Manual（控制盤規則）", url: "https://firstfrc.blob.core.windows.net/frc2020/Manual/2020FRCGameSeasonManual.pdf" },
        { label: "REV Color Sensor V3 產品與文件", url: "https://www.revrobotics.com/rev-31-1557/" },
      ],
      lessonIds: ["router-1"],
      acceptance: "模擬驗收：旋轉控制 3–5 圈停下、位置控制對齊 FMS 顏色並維持；後續階段實作。",
      exportFiles: ["subsystems/ControlPanelSubsystem.java"],
    },
    {
      id: "climber", label: "吊掛（Climber）", status: "live",
      designNotes: [
        "2020 吊掛主流：伸縮臂/鉤爪勾住橫桿＋絞盤（winch）收繩拉升，或雙臂同步升降；重心與平衡決定是否傾斜，需雙側同步或機械連動。",
        "安全：絞盤馬達電流限制（引擎設定 sensors.climberCurrentLimitAmps）、軟限位/極限開關、防倒轉棘輪或煞車模式，吊掛過程禁止底盤大動作。",
        "取捨：單絞盤簡單但易傾斜；雙絞盤/雙臂平衡好但同步控制與重量成本高——教學採雙側同步＋電流限制的狀態機。",
      ],
      sources: [
        { label: "2020 FRC Game and Season Manual（吊掛計分與平衡）", url: "https://firstfrc.blob.core.windows.net/frc2020/Manual/2020FRCGameSeasonManual.pdf" },
      ],
      lessonIds: ["climber-1"],
      acceptance: "模擬驗收：伸臂勾桿、絞盤拉升至高度、平衡容差內、電流不超限；後續階段實作。",
      exportFiles: ["subsystems/ClimberSubsystem.java"],
    },
    {
      id: "autonomous-integration", label: "自動與整合", status: "live",
      designNotes: ["15 秒自動、一鍵序列、完整比賽整合，課程階段五。"],
      sources: [], lessonIds: ["wpilib-1", "git-2", "ir-4"],
      acceptance: "模擬驗收：自動計分、按鈕序列、完整比賽總分。",
      exportFiles: ["subsystems/RobotProgram.java"],
    },
  ];
}

/** 由程式碼資料組裝種子課程文件（永遠與程式碼一致，作 D1 備援/回復）。 */
export function buildSeedCourseContent(edition: "2026" | "2027" = "2026"): CourseContent {
  const lessons: Lesson[] = LESSONS.map((lesson) => {
    const task = ROBOT_TASKS[lesson.id];
    return {
      ...lesson,
      bodyMarkdown: lesson.bodyMarkdown ?? legacyLessonToMarkdown(lesson),
      starter: HARNESS_STARTERS[lesson.id],
      task: task
        ? { goal: task.goal, apiDoc: task.apiDoc, hint: task.hint, timeoutSec: task.timeoutSec }
        : undefined,
      subsystem: LESSON_SUBSYSTEM[lesson.id],
    };
  });
  return {
    schemaVersion: 1,
    edition,
    label: edition === "2026"
      ? "2026 版（WPILib 2026・2020 Infinite Recharge）"
      : "2027 版（WPILib 2027 alpha・Systemcore）",
    wpilibVersion: edition,
    gameTheme: "2020 Infinite Recharge",
    programming: {
      stages: STAGES.map((s) => ({ ...s })),
      lessons,
    },
    tracks: {
      fusion: TRACK_LESSONS.fusion.map((l) => ({ ...l, bodyMarkdown: l.bodyMarkdown ?? legacyLessonToMarkdown(l) })),
      machining: TRACK_LESSONS.machining.map((l) => ({ ...l, bodyMarkdown: l.bodyMarkdown ?? legacyLessonToMarkdown(l) })),
      electrical: TRACK_LESSONS.electrical.map((l) => ({ ...l, bodyMarkdown: l.bodyMarkdown ?? legacyLessonToMarkdown(l) })),
      competition: TRACK_LESSONS.competition.map((l) => ({ ...l, bodyMarkdown: l.bodyMarkdown ?? legacyLessonToMarkdown(l) })),
      outreach: TRACK_LESSONS.outreach.map((l) => ({ ...l, bodyMarkdown: l.bodyMarkdown ?? legacyLessonToMarkdown(l) })),
    },
    subsystems: seedSubsystems(),
    exportAssembly: {
      mode: "block-selection",
      status: "live",
      compileVerify: true,
      note: "最終匯出改組裝積木式：學員勾選各部件自己通過的版本（固定/旋轉砲塔、是否含轉盤/吊掛/視覺等），系統組裝完整程式、編譯驗證後下載，未選部件不產生硬體衝突。已實作（課 20/24 匯出區）。",
    },
  };
}

// 模組載入當下（尚未套 D1 內容）擷取純種子快照，編輯器「回復程式碼種子」
// 才不會把已套用的 D1 內容誤當種子匯回。
const PRISTINE_SEED: CourseContent = JSON.parse(
  JSON.stringify(buildSeedCourseContent("2026"))) as CourseContent;

export function pristineSeedCourseContent(edition: "2026" | "2027" = "2026"): CourseContent {
  const seed = JSON.parse(JSON.stringify(PRISTINE_SEED)) as CourseContent;
  if (edition === "2027") {
    // 2027 版由 2026 種子依 WPILib 2027 alpha 資料改寫（同 lesson id，
    // 進度對應保留）；幹部可在後台編輯發布覆蓋這份種子。
    return build2027CourseContent(seed) as CourseContent;
  }
  return seed;
}

export { applyCourseContent } from "./course-apply.ts";
