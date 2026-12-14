// 機器人程式匯出：把學員各課通過驗收的 passed_code 組裝成一份完整 Java 程式。
//
// 輸入 codes 以 lesson id 為 key（例如 "wpilib-2"、"ir-4"），值為該課通過驗收的
// 程式碼原文（passed_code）。亦接受以課號字串（"6"–"20"）為 key 作為相容寫法。
// 學員程式是課程用的 Java 子集（欄位宣告 + calculate 方法），匯出時原文保留、
// 不改寫，並以註解標明來自哪一課；缺課或空白的段落放 TODO 註解。
//
// 誠實說明：匯出結果是「邏輯骨架」，不是可直接上傳比賽的成品。真實 WPILib 2026
// 專案仍需依實際硬體調整 import、建立馬達控制器物件、設定 CAN ID 與方向，
// 並把感測器讀值接進 calculate 參數、把 calculate 輸出接到馬達 set 方法。
// 此說明同時寫進匯出檔檔頭，讓拿到檔案的人不會誤會。

interface ExportLesson {
  /** lesson id（沿用舊 id 對應進度） */
  id: string;
  /** 課號 6–20 */
  number: number;
  /** 課名 */
  title: string;
  /** 缺課 TODO 時提示的 calculate 介面（感測器 → 輸出） */
  signatureHint: string;
}

interface ExportSection {
  /** Java 類別名稱 */
  className: string;
  /** 類別用途說明（寫進註解） */
  description: string;
  /** 類別宣告行（不含大括號） */
  declaration: string;
  /** 類別內額外的骨架程式碼（periodic、綁定等），可為空字串 */
  scaffold: string;
  lessons: ExportLesson[];
}

/** 匯出涵蓋的課次（第 6–20 課模擬驗收課），供 UI 顯示完成度或測試檢查。 */
export const ROBOT_EXPORT_LESSONS: ExportLesson[] = [
  {
    id: "wpilib-2",
    number: 6,
    title: "馬達控制器",
    signatureHint: "calculate(distanceToTarget, speed) → leftPower, rightPower",
  },
  {
    id: "wpilib-3",
    number: 7,
    title: "搖桿與 Arcade Drive",
    signatureHint:
      "calculate(joyY, joyX, distance, headingError) → leftPower, rightPower",
  },
  {
    id: "sensors-1",
    number: 8,
    title: "編碼器",
    signatureHint: "calculate(encoderTicks, targetMeters) → power",
  },
  {
    id: "sensors-3",
    number: 9,
    title: "陀螺儀",
    signatureHint: "calculate(gyroDeg, targetDeg) → turn",
  },
  {
    id: "sensors-2",
    number: 10,
    title: "PID 入門",
    signatureHint: "calculate(position, target, velocity) → power",
  },
  {
    id: "ir-3",
    number: 11,
    title: "進球機構",
    signatureHint: "calculate(ballDistance, hasBall) → intakePower, drivePower",
  },
  {
    id: "command-1",
    number: 12,
    title: "輸送帶與計數",
    signatureHint:
      "calculate(sensorA, ballsStored, incoming) → indexerPower, intakePower",
  },
  {
    id: "command-2",
    number: 13,
    title: "機構協調",
    signatureHint:
      "calculate(hasBallAtIntake, ballsStored, sensorA) → intakePower, indexerPower",
  },
  {
    id: "ir-1",
    number: 14,
    title: "飛輪 PID＋前饋",
    signatureHint: "calculate(targetRpm, currentRpm) → voltage",
  },
  {
    id: "command-3",
    number: 15,
    title: "射球序列",
    signatureHint:
      "calculate(targetRpm, currentRpm, ballsRemaining) → voltage, feed",
  },
  {
    id: "sensors-4",
    number: 16,
    title: "Limelight 瞄準",
    signatureHint: "calculate(tx, ty, currentRpm) → turn, voltage, feed",
  },
  {
    id: "ir-2",
    number: 17,
    title: "距離與角度計算",
    signatureHint: "calculate(distanceM, currentRpm, tx) → turn, voltage, feed",
  },
  {
    id: "wpilib-1",
    number: 18,
    title: "自動模式",
    signatureHint:
      "calculate(distance, headingError, waypointIndex, ballsStored, currentRpm) → throttle, turn, intakePower, voltage, feed",
  },
  {
    id: "git-2",
    number: 19,
    title: "按鈕綁定與指令組合",
    signatureHint:
      "calculate(buttonIntake, buttonShoot, hasBall, currentRpm, tx) → intakePower, indexerPower, voltage, feed, turn",
  },
  {
    id: "ir-4",
    number: 20,
    title: "完整比賽與匯出",
    signatureHint:
      "calculate(phase, distance, headingError, waypointIndex, ballsStored, currentRpm, tx, buttonShoot) → throttle, turn, intakePower, indexerPower, voltage, feed",
  },
];

const SECTIONS: ExportSection[] = [
  {
    className: "DriveSubsystem",
    description:
      "底盤子系統：馬達、Arcade Drive、編碼器、陀螺儀與 PID（第 6–10 課）",
    declaration: "class DriveSubsystem extends SubsystemBase",
    scaffold: [
      " // TODO（接上硬體）：在此宣告底盤馬達控制器物件（例如 SparkMax / TalonFX），",
      " // 設定 CAN ID、馬達方向與煞車模式；編碼器與陀螺儀物件也建立在這裡。",
      "",
      " @Override",
      " public void periodic() {",
      " // TODO（接上硬體）：讀取編碼器距離與陀螺儀角度，",
      " // 呼叫下方各課的 calculate 後，把 leftPower / rightPower 寫入馬達 set()。",
      "}",
    ].join("\n"),
    lessons: ROBOT_EXPORT_LESSONS.slice(0, 5),
  },
  {
    className: "IntakeSubsystem",
    description:
      "進球與輸送子系統：進球機構、輸送計數與機構協調（第 11–13 課）",
    declaration: "class IntakeSubsystem extends SubsystemBase",
    scaffold: [
      " // TODO（接上硬體）：在此宣告進球滾輪與輸送帶馬達控制器物件，",
      " // 以及球路感測器（例如光電感測器）的讀取方式。",
      "",
      " @Override",
      " public void periodic() {",
      " // TODO（接上硬體）：讀取球路感測器，呼叫下方各課的 calculate 後，",
      " // 把 intakePower / indexerPower 寫入對應馬達 set()。",
      "}",
    ].join("\n"),
    lessons: ROBOT_EXPORT_LESSONS.slice(5, 8),
  },
  {
    className: "ShooterSubsystem",
    description:
      "射手子系統：飛輪穩速、射球序列、Limelight 瞄準與距離算轉速（第 14–17 課）",
    declaration: "class ShooterSubsystem extends SubsystemBase",
    scaffold: [
      " // TODO（接上硬體）：在此宣告飛輪與送球馬達控制器物件，",
      " // 並設定 Limelight 的讀取（NetworkTables 的 tx / ty / tv）。",
      "",
      " @Override",
      " public void periodic() {",
      " // TODO（接上硬體）：讀取飛輪轉速與 Limelight tx / ty，",
      " // 呼叫下方各課的 calculate 後，把 voltage 寫入飛輪馬達、feed 控制送球機構。",
      "}",
    ].join("\n"),
    lessons: ROBOT_EXPORT_LESSONS.slice(8, 12),
  },
  {
    className: "AutoRoutine",
    description: "自動模式流程（第 18 課）：15 秒內開出起始區、射預裝球、撿球",
    declaration: "class AutoRoutine",
    scaffold: [
      " // TODO（組裝指令）：把下方第 18 課的流程邏輯接上各子系統，",
      " // 用 Commands.sequence / Commands.parallel 組成自動指令，",
      " // 並在 Robot.autonomousInit() 中排程執行。",
      " public Command getCommand() {",
      " // TODO：回傳組裝好的自動指令（目前先回傳不做事的指令，避免空指標）。",
      " return Commands.none();",
      "}",
    ].join("\n"),
    lessons: ROBOT_EXPORT_LESSONS.slice(12, 13),
  },
  {
    className: "RobotContainer",
    description: "操作介面集中管理（第 19 課）：建立子系統、預設指令與按鈕綁定",
    declaration: "class RobotContainer",
    scaffold: [
      " // 子系統實例（真實專案中通常在此建立並傳給各指令使用）。",
      " final DriveSubsystem drive = new DriveSubsystem();",
      " final IntakeSubsystem intake = new IntakeSubsystem();",
      " final ShooterSubsystem shooter = new ShooterSubsystem();",
      " final AutoRoutine autoRoutine = new AutoRoutine();",
      "",
      " RobotContainer() {",
      " configureBindings();",
      "}",
      "",
      " private void configureBindings() {",
      " // TODO（接上硬體）：在此建立搖桿 / 手把物件（例如 CommandXboxController），",
      " // 設定底盤預設指令（搖桿駕駛），並把吸球鈕、射球鈕綁到對應指令：",
      " // 吸球適合 whileTrue（按住吸、放開停），",
      " // 射球序列適合 onTrue（按一下跑完整套瞄準→到速→feed）。",
      " // 下方第 19 課的 calculate 是你在課程中寫的一鍵序列邏輯，",
      " // 接上真實按鈕狀態與馬達輸出後即可運作。",
      "}",
      "",
      " public Command getAutonomousCommand() {",
      " return autoRoutine.getCommand();",
      "}",
    ].join("\n"),
    lessons: ROBOT_EXPORT_LESSONS.slice(13, 14),
  },
  {
    className: "Robot",
    description:
      "機器人主類別（第 20 課）：繼承 TimedRobot，整合自動與手動的比賽邏輯",
    declaration: "public class Robot extends TimedRobot",
    scaffold: [
      " private RobotContainer robotContainer;",
      " private Command autonomousCommand;",
      "",
      " @Override",
      " public void robotInit() {",
      " robotContainer = new RobotContainer();",
      "}",
      "",
      " @Override",
      " public void robotPeriodic() {",
      " // 每 20 毫秒跑一次指令排程器（按鈕綁定與指令執行都靠它）。",
      " CommandScheduler.getInstance().run();",
      "}",
      "",
      " @Override",
      " public void autonomousInit() {",
      " autonomousCommand = robotContainer.getAutonomousCommand();",
      " if (autonomousCommand!= null) {",
      " CommandScheduler.getInstance().schedule(autonomousCommand);",
      "}",
      "}",
      "",
      " @Override",
      " public void teleopInit() {",
      " // 交接給手動：取消自動指令，讓操作員接手（狀態連續性見第 20 課）。",
      " if (autonomousCommand!= null) {",
      " autonomousCommand.cancel();",
      "}",
      "}",
      "",
      " @Override",
      " public void disabledInit() {",
      " // TODO：停用時確保所有機構輸出歸零。",
      "}",
    ].join("\n"),
    lessons: ROBOT_EXPORT_LESSONS.slice(14, 15),
  },
];

/** 取出某課的 passed_code；缺課、空白或非字串回傳 null。 */
function passedCodeFor(
  codes: Record<string, string>,
  lesson: ExportLesson,
): string | null {
  const raw = codes[lesson.id] ?? codes[String(lesson.number)];
  if (typeof raw !== "string" || raw.trim() === "") return null;
  return raw;
}

/** 讓學員姓名能安全放進 Java 區塊註解（移除換行與註解結束符號）。 */
function sanitizeForComment(text: string): string {
  return text
    .replace(/\*\//g, "* /")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

/**
 * 組裝一課的匯出段落。
 *
 * 學員程式原文（欄位 + calculate）包在一個 static 巢狀類別裡，原因：
 * 不同課的欄位與 calculate 簽名可能重名（例如多課都有 voltage 欄位），
 * 直接攤平在同一子系統類別會造成重複宣告；巢狀類別讓原文一字不改也能共存，
 * 之後接上硬體時再把需要的邏輯搬到子系統本體即可。
 * 原文不做任何縮排加工，確保與 passed_code 逐字相同。
 */
function buildLessonBlock(
  codes: Record<string, string>,
  lesson: ExportLesson,
): string {
  const code = passedCodeFor(codes, lesson);
  const nestedName = `Lesson${String(lesson.number).padStart(2, "0")}`;
  const header = [
    " // ------------------------------------------------------------",
    ` // 第 ${lesson.number} 課：${lesson.title}（lesson id: ${lesson.id}）`,
  ];
  if (code === null) {
    return [
      ...header,
      " // TODO：尚未通過本課驗收，這裡還沒有你的程式碼。",
      ` // 完成本課後重新匯出，此處會嵌入你的 calculate 邏輯（${lesson.signatureHint}）。`,
      ` public static class ${nestedName} {`,
      " // TODO: 在此補上本課的欄位宣告與 calculate 方法。",
      "}",
      " // ------------------------------------------------------------",
    ].join("\n");
  }
  return [
    ...header,
    " // 以下為你通過本課驗收的程式碼原文（欄位 + calculate），未做任何改寫。",
    ` public static class ${nestedName} {`,
    code.replace(/\s+$/, ""),
    "}",
    " // ------------------------------------------------------------",
  ].join("\n");
}

function buildSection(
  codes: Record<string, string>,
  section: ExportSection,
): string {
  const parts = [
    "// ================================================================",
    `// ${section.className} — ${section.description}`,
    "// ================================================================",
    `${section.declaration} {`,
  ];
  if (section.scaffold !== "") {
    parts.push(section.scaffold, "");
  }
  for (const lesson of section.lessons) {
    parts.push(buildLessonBlock(codes, lesson), "");
  }
  // 移除最後一個空行再關閉類別，讓格式乾淨。
  while (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  parts.push("}");
  return parts.join("\n");
}

/**
 * 把學員各課通過驗收的程式碼組裝成一份完整 Java 機器人程式（單檔、多類別）。
 *
 * @param codes lesson id → passed_code 原文（亦接受課號字串為 key）
 * @param studentName 學員姓名（選填，寫入檔頭註解）
 * @returns Java 原始碼字串，建議存成 Robot.java；拆成多檔時把各類別分開即可
 */
export function buildRobotExport(
  codes: Record<string, string>,
  studentName?: string,
): string {
  const safeCodes: Record<string, string> =
    codes && typeof codes === "object" ? codes : {};
  const completed = ROBOT_EXPORT_LESSONS.filter(
    (lesson) => passedCodeFor(safeCodes, lesson) !== null,
  );
  const missing = ROBOT_EXPORT_LESSONS.filter(
    (lesson) => passedCodeFor(safeCodes, lesson) === null,
  );
  const name =
    typeof studentName === "string" && studentName.trim() !== ""
      ? sanitizeForComment(studentName)
      : null;

  const header = [
    "/*",
    " * ================================================================",
    " * FRC 7526 實戰主線 — 完整機器人程式匯出",
    " * 賽季主題：2020 Infinite Recharge",
    " * 框架標準：WPILib 2026（TimedRobot + Command-Based）",
    ...(name ? [` * 學員：${name}`] : []),
    ` * 完成課次：第 6–20 課模擬驗收中已通過 ${completed.length} / ${ROBOT_EXPORT_LESSONS.length} 課` +
      (completed.length > 0
        ? `（第 ${completed.map((l) => l.number).join("、")} 課）`
        : ""),
    ...(missing.length > 0
      ? [
          ` * 尚未完成：第 ${missing.map((l) => l.number).join("、")} 課` +
            "（對應段落以 TODO 標示，完成後重新匯出即可補上）",
        ]
      : [" * 尚未完成：無，全部課次皆已通過驗收。"]),
    " *",
    " * 誠實說明：這是邏輯骨架，不是可直接上傳比賽的成品。",
    " * 課程中的 calculate 是 Java 子集（欄位宣告 + calculate 方法），",
    " * 只處理「感測器數值 → 馬達輸出」的計算邏輯。真實 WPILib 2026 專案",
    " * 上機器人前，必須依實際硬體完成以下調整：",
    " * 1. import：依使用的馬達控制器與感測器補上對應套件",
    " * （例如 REV / CTRE 廠商函式庫），並移除用不到的 import。",
    " * 2. 馬達物件：在各子系統建立馬達控制器物件，設定 CAN ID、",
    " * 馬達方向、煞車模式與電流限制。",
    " * 3. 感測器接線：把編碼器、陀螺儀、Limelight（NetworkTables）",
    " * 的實際讀值接進各課 calculate 的參數。",
    " * 4. 輸出接線：把 calculate 算出的欄位（leftPower、voltage、",
    " * feed 等）寫入對應馬達的 set() / setVoltage()。",
    " * 5. 逐一子系統接上、逐一測試，不要一次全部接完才上電。",
    " *",
    " * 結構說明：本檔為單一.java 檔含多個類別（Robot 為 public 類別，",
    " * 建議檔名 Robot.java）；各課程式碼原文包在子系統內的 static 巢狀",
    " * 類別（Lesson06、Lesson07…）中，避免不同課的同名欄位互相衝突，",
    " * 接上硬體時再把需要的邏輯搬到子系統本體。正式專案建議把每個",
    " * 子系統拆成獨立檔案（subsystems/ 資料夾）。",
    " * ================================================================",
    " */",
    "",
    "// TODO：依你的 WPILib 專案調整 package 名稱。",
    "package frc.robot;",
    "",
    "// WPILib 2026 基本 import；馬達控制器與感測器的廠商 import 請依硬體補上。",
    "import edu.wpi.first.wpilibj.TimedRobot;",
    "import edu.wpi.first.wpilibj2.command.Command;",
    "import edu.wpi.first.wpilibj2.command.CommandScheduler;",
    "import edu.wpi.first.wpilibj2.command.Commands;",
    "import edu.wpi.first.wpilibj2.command.SubsystemBase;",
    "",
  ].join("\n");

  const body = SECTIONS.map((section) => buildSection(safeCodes, section)).join(
    "\n\n",
  );

  return `${header}\n${body}\n`;
}
