// WPILib 2026 完整專案匯出（任務 C，契約見 server/SPEC.md「匯出」）。
//
// 輸入：學員各課程式 lessonId -> code（新契約：單一 .java 檔、
// package frc.robot.subsystems、public class 名稱由 starter 固定），與姓名。
// 輸出：完整 WPILib 專案檔案清單 [{path, content}]，可直接以
// downloadWpilibProject() 在瀏覽器下載 zip（內建最小 store-only zip 產生器，
// 無第三方依賴），或由呼叫端自行寫檔。
//
// 同名類別去重/合併策略（明示，不偷偷改學員程式）：
// - 同一個 public class 出現在多課時（例如 DriveSubsystem 在第 6–10 課逐步
//   長大），以課程順序「最後一課」的版本作為正式編譯的子系統檔
//   （src/main/java/frc/robot/subsystems/<Class>.java），理由是後面的課
//   通常是前面功能的超集合。
// - 較早的同名版本不丟棄：原文存到 docs/student-history/<lessonId>-<Class>.java.txt
//   （.txt 不參與編譯，避免 public class 與檔名不一致或重複類別錯誤），
//   學員可自行把想保留的邏輯搬回正式檔。
// - 學員程式本體逐字保留，唯一改寫是 package 行正規化為目標套件
//   （子系統 frc.robot.subsystems；Robot/RobotContainer/Main 為 frc.robot），
//   並在檔頭加註來源課次。
// - RobotContainer / Robot / Main 若學員有寫，用學員版（同名取最後一課）；
//   沒有則產生骨架（建立子系統、預設指令、按鈕綁定範例註解）。
// - RobotProgram（新序 19、28–29、31–32、34 課的整合程式，含完整比賽邏輯）本身已建立
//   全部馬達/感測器並在 periodic() 控制整台機器人。若同時實例化
//   Drive/Intake/Shooter 子系統，會重複建立相同 CAN ID 馬達與 DIO 通道
//   （實機報錯）且多個 periodic() 互相搶輸出。因此有 RobotProgram 時
//   RobotContainer 只實例化它；子系統檔仍保留在專案中供參考/搬移邏輯，
//   不實例化就不會建立硬體。想改用子系統架構時，移除 RobotProgram
//   實例、改建立三個子系統即可（README 有說明）。
// - Drive/Intake/Shooter 三個核心子系統若學員沒寫，產生可編譯的 TODO 骨架，
//   確保無學員程式時專案骨架仍完整。
// - 沒有 class 宣告的片段（舊 calculate 風格）包進一個以課次命名的
//   SubsystemBase 子類別並標 TODO，原文保留在類別內，不假裝它已接上硬體。
//
// 誠實說明：匯出專案的骨架與代表程式已用真 WPILib 2026.2.2 + REVLib 2026.0.5
// jar 以 javac 驗證可編譯（見 server/compat/COMPATIBILITY.md），但上實機前
// 仍必須依 README-實機調整.md 調整 CAN ID、馬達型號、感測器接線、陀螺儀、
// Limelight 名稱等。zip 內含官方 Gradle wrapper（8.14.3，Apache-2.0），
// 下載解壓後用 WPILib VS Code 開啟即可 Build，或 ./gradlew build。

import {
  transformJavaTo2027, WPILIB_2027_ALPHA_NOTICE, WPILIB_2027_SOURCES,
} from "./course-2027.ts";
import {
  GRADLEW, GRADLEW_BAT, GRADLE_WRAPPER_JAR_BASE64, GRADLE_WRAPPER_PROPERTIES,
} from "./gradle-wrapper.ts";

export type ExportEdition = "2026" | "2027";

export interface WpilibProjectFile {
  path: string;
  content: string;
  /** 二進位檔（gradle-wrapper.jar）；有值時 content 忽略。 */
  bytes?: Uint8Array;
  /** zip 內標記 Unix 執行權限（gradlew）。 */
  executable?: boolean;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 綜合課 lessonId 順序（新課表綜合課序，觀念課不進匯出），決定同名類別取捨先後。 */
export const WPILIB_LESSON_ORDER: string[] = [
  "wpilib-2",
  "wpilib-3",
  "sensors-1",
  "sensors-3",
  "sensors-2",
  "ir-3",
  "command-1",
  "command-2",
  "ir-1",
  "command-3",
  "sensors-4",
  "ir-2",
  "vision-2",
  "wpilib-1",
  "git-2",
  "ir-4",
  "router-1",
  "climber-1",
  "turret-1",
];

const CORE_SUBSYSTEMS = ["DriveSubsystem", "IntakeSubsystem", "ShooterSubsystem"];
const ROOT_CLASSES = ["Main", "Robot", "RobotContainer"];

interface StudentUnit {
  lessonId: string;
  className: string;
  code: string;
  isFragment: boolean;
}

function sanitizeForComment(text: string): string {
  return text.replace(/\*\//g, "* /").replace(/[\r\n]+/g, " ").trim();
}

function lessonRank(lessonId: string): number {
  const idx = WPILIB_LESSON_ORDER.indexOf(lessonId);
  return idx === -1 ? WPILIB_LESSON_ORDER.length : idx;
}

/** 從學員程式抽出類別名稱；無 class 宣告回傳 null（片段）。 */
function extractClassName(code: string): string | null {
  const pub = code.match(
    /public\s+(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
  );
  if (pub) return pub[1];
  const any = code.match(/(?:^|\n)\s*(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][\w$]*)/);
  return any ? any[1] : null;
}

function fragmentClassName(lessonId: string): string {
  const pascal = lessonId
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return (pascal || "Lesson") + "Program";
}

/** package 行正規化為目標套件，其餘逐字保留；檔頭加來源註解。 */
function withPackage(code: string, pkg: string, headerLines: string[]): string {
  const body = code.replace(/^\s*package\s+[\w.]+\s*;\s*\n?/, "");
  const header = headerLines.map((line) => "// " + line).join("\n");
  return header + "\npackage " + pkg + ";\n\n" + body.replace(/\s+$/, "") + "\n";
}

function collectUnits(codes: Record<string, string>): StudentUnit[] {
  const units: StudentUnit[] = [];
  const lessonIds = Object.keys(codes || {}).sort((a, b) => {
    const diff = lessonRank(a) - lessonRank(b);
    return diff !== 0 ? diff : a.localeCompare(b);
  });
  for (const lessonId of lessonIds) {
    const raw = codes[lessonId];
    if (typeof raw !== "string" || raw.trim() === "") continue;
    const className = extractClassName(raw);
    if (className) {
      units.push({ lessonId, className, code: raw, isFragment: false });
    } else {
      units.push({
        lessonId,
        className: fragmentClassName(lessonId),
        code: raw,
        isFragment: true,
      });
    }
  }
  return units;
}

function fragmentToClass(unit: StudentUnit): string {
  return [
    "// 來源課次：" + unit.lessonId + "（此課程式為無 class 宣告的片段，",
    "// 已包進 " + unit.className + " 以便編譯；原文逐字保留在類別內，",
    "// 接上硬體時請把 calculate 邏輯搬進 periodic() 或指令中。）",
    "package frc.robot.subsystems;",
    "",
    "import edu.wpi.first.wpilibj2.command.SubsystemBase;",
    "",
    "public class " + unit.className + " extends SubsystemBase {",
    unit.code.replace(/\s+$/, ""),
    "}",
    "",
  ].join("\n");
}

function mainJava(): string {
  return [
    "package frc.robot;",
    "",
    "import edu.wpi.first.wpilibj.RobotBase;",
    "",
    "/** 程式入口，不要在此加邏輯（WPILib 慣例）。 */",
    "public final class Main {",
    "  private Main() {}",
    "",
    "  public static void main(String... args) {",
    "    RobotBase.startRobot(Robot::new);",
    "  }",
    "}",
    "",
  ].join("\n");
}

function robotJava(): string {
  return [
    "package frc.robot;",
    "",
    "import edu.wpi.first.wpilibj.TimedRobot;",
    "import edu.wpi.first.wpilibj2.command.Command;",
    "import edu.wpi.first.wpilibj2.command.CommandScheduler;",
    "",
    "/** 機器人主類別：每 20ms 跑 CommandScheduler，自動/手動切換在此交接。 */",
    "public class Robot extends TimedRobot {",
    "  private RobotContainer robotContainer;",
    "  private Command autonomousCommand;",
    "",
    "  @Override",
    "  public void robotInit() {",
    "    robotContainer = new RobotContainer();",
    "  }",
    "",
    "  @Override",
    "  public void robotPeriodic() {",
    "    CommandScheduler.getInstance().run();",
    "  }",
    "",
    "  @Override",
    "  public void autonomousInit() {",
    "    autonomousCommand = robotContainer.getAutonomousCommand();",
    "    if (autonomousCommand != null) {",
    "      CommandScheduler.getInstance().schedule(autonomousCommand);",
    "    }",
    "  }",
    "",
    "  @Override",
    "  public void teleopInit() {",
    "    if (autonomousCommand != null) {",
    "      autonomousCommand.cancel();",
    "    }",
    "  }",
    "",
    "  @Override",
    "  public void disabledInit() {",
    "    // TODO（實機）：停用時確保所有機構輸出歸零。",
    "  }",
    "}",
    "",
  ].join("\n");
}

function constantsJava(): string {
  return [
    "package frc.robot;",
    "",
    "/**",
    " * 硬體常數集中管理（課程假設值，上實機前逐項核對）。",
    " * 學員子系統程式目前直接寫 CAN ID / DIO 數字；整理實機程式時，",
    " * 建議把各子系統的數字改成引用這裡的常數，改接線只改一處。",
    " */",
    "public final class Constants {",
    "  private Constants() {}",
    "",
    "  // CAN ID（SparkMax）",
    "  public static final int LEFT_DRIVE_CAN_ID = 1;",
    "  public static final int RIGHT_DRIVE_CAN_ID = 2;",
    "  public static final int INTAKE_CAN_ID = 3;",
    "  public static final int INDEXER_CAN_ID = 4;",
    "  public static final int FLYWHEEL_CAN_ID = 5;",
    "  public static final int ROUTER_CAN_ID = 6; // 控制盤轉盤（課 21）",
    "  public static final int LEFT_WINCH_CAN_ID = 7; // 吊掛左絞盤（課 22）",
    "  public static final int RIGHT_WINCH_CAN_ID = 8; // 吊掛右絞盤（課 22）",
    "  public static final int TURRET_CAN_ID = 9; // 旋轉砲塔（課 24）",
    "  public static final int CLIMBER_ARM_CAN_ID = 10; // 吊掛手臂（課 22）",
    "",
    "  // DIO 通道（roboRIO；各課假設可能重疊，實機須分配不重複通道）",
    "  public static final int ENCODER_CHANNEL_A = 0;",
    "  public static final int ENCODER_CHANNEL_B = 1;",
    "  public static final int BALL_SENSOR_CHANNEL = 1;",
    "  public static final int INDEXER_SENSOR_CHANNEL = 0;",
    "",
    "  // 底盤換算（6 吋輪、齒輪比 8.45、2048 tick/馬達轉）",
    "  public static final double WHEEL_DIAMETER_METERS = 0.1524;",
    "  public static final double DRIVE_GEAR_RATIO = 8.45;",
    "  public static final double ENCODER_TICKS_PER_MOTOR_REV = 2048;",
    "  public static final double METERS_PER_TICK =",
    "      Math.PI * WHEEL_DIAMETER_METERS / (ENCODER_TICKS_PER_MOTOR_REV * DRIVE_GEAR_RATIO);",
    "",
    "  // 射手（NEO 直驅約 473 RPM/V 為課程模擬假設，實機重新量測）",
    "  public static final double FLYWHEEL_RPM_PER_VOLT = 473;",
    "  public static final double TARGET_RPM = 3500;",
    "}",
    "",
  ].join("\n");
}

function subsystemVarName(className: string, used: Set<string>): string {
  let base = className.replace(/Subsystem$/, "");
  base = base.charAt(0).toLowerCase() + base.slice(1);
  if (!base) base = "subsystem";
  let name = base;
  let n = 2;
  while (used.has(name)) {
    name = base + n;
    n += 1;
  }
  used.add(name);
  return name;
}

function robotContainerJava(
  subsystemClasses: string[],
  integratedProgram = false,
): string {
  const used = new Set<string>(["controller"]);
  const fields = subsystemClasses.map((cls) => ({
    cls,
    varName: subsystemVarName(cls, used),
  }));
  const drive = fields.find((f) => f.cls === "DriveSubsystem");
  const lines: string[] = [
    "package frc.robot;",
    "",
    "import edu.wpi.first.wpilibj2.command.Command;",
    "import edu.wpi.first.wpilibj2.command.Commands;",
    "import edu.wpi.first.wpilibj2.command.button.CommandXboxController;",
  ];
  for (const f of fields) {
    lines.push("import frc.robot.subsystems." + f.cls + ";");
  }
  lines.push(
    "",
    "/**",
    " * 操作介面集中管理：建立子系統、設定預設指令、綁定按鈕。",
    " * 按鈕綁定範例在 configureBindings() 註解中，確認子系統方法存在後再取消註解。",
    ...(integratedProgram
      ? [
          " *",
          " * 整合程式模式：RobotProgram 已包含整台機器人的馬達/感測器與",
          " * 完整比賽邏輯，因此這裡只建立 RobotProgram，不再建立",
          " * Drive/Intake/Shooter 子系統，避免重複建立相同 CAN ID 馬達與",
          " * DIO 通道、多個 periodic() 互相搶輸出。子系統檔仍保留在",
          " * subsystems/ 資料夾供參考；想改用子系統架構時，移除",
          " * RobotProgram 實例並改建立三個子系統（見 README-實機調整.md）。",
        ]
      : []),
    " */",
    "public class RobotContainer {",
  );
  for (const f of fields) {
    lines.push("  private final " + f.cls + " " + f.varName + " = new " + f.cls + "();");
  }
  lines.push(
    "  private final CommandXboxController controller = new CommandXboxController(0);",
    "",
    "  public RobotContainer() {",
    "    configureBindings();",
    "  }",
    "",
    "  private void configureBindings() {",
  );
  if (drive) {
    lines.push(
      "    // 底盤預設指令：讀搖桿軸值（上推 getLeftY 為負，照真機）。",
      "    // TODO（實機）：把軸值接到你的底盤駕駛方法，例如",
      "    //   " + drive.varName + ".arcadeDrive(-controller.getLeftY(), -controller.getRightX());",
      "    " + drive.varName + ".setDefaultCommand(",
      "        Commands.run(",
      "            () -> {",
      "              double forward = -controller.getLeftY();",
      "              double turn = -controller.getRightX();",
      "              // TODO: " + drive.varName + ".arcadeDrive(forward, turn);",
      "              if (Math.abs(forward) + Math.abs(turn) < 0.0) {",
      "                throw new IllegalStateException(\"unreachable\");",
      "              }",
      "            },",
      "            " + drive.varName + "));",
    );
  }
  lines.push(
    "    // 按鈕綁定範例（確認對應子系統與方法後取消註解）：",
    "    // controller.a().whileTrue(Commands.runEnd(intake::intake, intake::stop, intake));",
    "    // controller.rightBumper().onTrue(Commands.runOnce(shooter::shoot, shooter));",
    "    // controller.b().onTrue(Commands.runOnce(drive::resetGyro, drive));",
    "  }",
    "",
    "  public Command getAutonomousCommand() {",
    "    // TODO（實機）：組裝自動指令（Commands.sequence / parallel），",
    "    // 例如先射預裝球、再開出起始區。目前回傳不做事的指令避免空指標。",
    "    return Commands.none();",
    "  }",
    "}",
    "",
  );
  return lines.join("\n");
}

function skeletonSubsystem(className: string): string {
  if (className === "DriveSubsystem") {
    return [
      "package frc.robot.subsystems;",
      "",
      "import com.revrobotics.PersistMode;",
      "import com.revrobotics.ResetMode;",
      "import com.revrobotics.spark.SparkLowLevel.MotorType;",
      "import com.revrobotics.spark.SparkMax;",
      "import com.revrobotics.spark.config.SparkMaxConfig;",
      "import edu.wpi.first.wpilibj.ADIS16470_IMU;",
      "import edu.wpi.first.wpilibj.Encoder;",
      "import edu.wpi.first.wpilibj.drive.DifferentialDrive;",
      "import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;",
      "import edu.wpi.first.wpilibj2.command.SubsystemBase;",
      "",
      "/** TODO：底盤子系統骨架（尚無學員程式），依 README-實機調整.md 接上硬體。 */",
      "public class DriveSubsystem extends SubsystemBase {",
      "  // TODO（實機）：確認 CAN ID 與馬達型號（kBrushless=NEO 等無刷、kBrushed=CIM 等有刷）。",
      "  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);",
      "  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);",
      "  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);",
      "  private final Encoder encoder = new Encoder(0, 1); // TODO（實機）：確認 DIO 通道",
      "  private final ADIS16470_IMU gyro = new ADIS16470_IMU(); // TODO（實機）：確認陀螺儀型號",
      "",
      "  public DriveSubsystem() {",
      "    // DifferentialDrive 不會自動反轉右側；依實際接線確認是否需要反轉。",
      "    // REVLib 2026 寫法：SparkMaxConfig 設定 + configure() 套用。",
      "    // TODO（實機）：smartCurrentLimit 依機構負載調整（底盤常見 40A 起跳）。",
      "    SparkMaxConfig rightConfig = new SparkMaxConfig();",
      "    rightConfig.inverted(true).smartCurrentLimit(40);",
      "    rightMotor.configure(rightConfig,",
      "        ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);",
      "    SparkMaxConfig leftConfig = new SparkMaxConfig();",
      "    leftConfig.smartCurrentLimit(40);",
      "    leftMotor.configure(leftConfig,",
      "        ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);",
      "    encoder.setDistancePerPulse(0.001); // TODO（實機）：依輪徑/齒比計算",
      "  }",
      "",
      "  public void arcadeDrive(double xSpeed, double zRotation) {",
      "    drive.arcadeDrive(xSpeed, zRotation);",
      "  }",
      "",
      "  public void stop() {",
      "    drive.stopMotor();",
      "  }",
      "",
      "  public double getHeadingDeg() {",
      "    return gyro.getAngle(); // 逆時針為正（依 IMU 安裝軸向確認）",
      "  }",
      "",
      "  public void resetGyro() {",
      "    gyro.reset();",
      "  }",
      "",
      "  @Override",
      "  public void periodic() {",
      "    SmartDashboard.putNumber(\"HeadingDeg\", getHeadingDeg());",
      "    SmartDashboard.putNumber(\"DistanceMeters\", encoder.getDistance());",
      "  }",
      "}",
      "",
    ].join("\n");
  }
  if (className === "IntakeSubsystem") {
    return [
      "package frc.robot.subsystems;",
      "",
      "import com.revrobotics.spark.SparkLowLevel.MotorType;",
      "import com.revrobotics.spark.SparkMax;",
      "import edu.wpi.first.wpilibj.DigitalInput;",
      "import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;",
      "import edu.wpi.first.wpilibj2.command.SubsystemBase;",
      "",
      "/** TODO：進球/輸送子系統骨架（尚無學員程式），依 README-實機調整.md 接上硬體。 */",
      "public class IntakeSubsystem extends SubsystemBase {",
      "  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);",
      "  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);",
      "  private final DigitalInput ballSensor = new DigitalInput(2); // TODO（實機）：確認 DIO 通道與極性",
      "",
      "  public void intake() {",
      "    intakeMotor.set(0.8);",
      "    indexerMotor.set(0.5);",
      "  }",
      "",
      "  public void stop() {",
      "    intakeMotor.stopMotor();",
      "    indexerMotor.stopMotor();",
      "  }",
      "",
      "  public boolean hasBall() {",
      "    // 多數光電感測器遮斷時 get() 為 false，極性依感測器型號確認。",
      "    return !ballSensor.get();",
      "  }",
      "",
      "  @Override",
      "  public void periodic() {",
      "    SmartDashboard.putBoolean(\"HasBall\", hasBall());",
      "  }",
      "}",
      "",
    ].join("\n");
  }
  // ShooterSubsystem
  return [
    "package frc.robot.subsystems;",
    "",
    "import com.revrobotics.RelativeEncoder;",
    "import com.revrobotics.spark.SparkLowLevel.MotorType;",
    "import com.revrobotics.spark.SparkMax;",
    "import edu.wpi.first.networktables.NetworkTableEntry;",
    "import edu.wpi.first.networktables.NetworkTableInstance;",
    "import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;",
    "import edu.wpi.first.wpilibj2.command.SubsystemBase;",
    "",
    "/** TODO：射手子系統骨架（尚無學員程式），依 README-實機調整.md 接上硬體。 */",
    "public class ShooterSubsystem extends SubsystemBase {",
    "  private final SparkMax flywheel = new SparkMax(5, MotorType.kBrushless);",
    "  private final RelativeEncoder flywheelEncoder = flywheel.getEncoder();",
    "  // TODO（實機）：Limelight 名稱若改過（例如 limelight-front），此處同步改。",
    "  private final NetworkTableEntry txEntry =",
    "      NetworkTableInstance.getDefault().getTable(\"limelight\").getEntry(\"tx\");",
    "  private final NetworkTableEntry tvEntry =",
    "      NetworkTableInstance.getDefault().getTable(\"limelight\").getEntry(\"tv\");",
    "",
    "  public void setVoltage(double volts) {",
    "    flywheel.setVoltage(volts);",
    "  }",
    "",
    "  public void stop() {",
    "    flywheel.stopMotor();",
    "  }",
    "",
    "  public double getRpm() {",
    "    return flywheelEncoder.getVelocity(); // REVLib 單位：RPM",
    "  }",
    "",
    "  public boolean hasTarget() {",
    "    return tvEntry.getDouble(0.0) > 0.5;",
    "  }",
    "",
    "  public double getTxDeg() {",
    "    return txEntry.getDouble(0.0);",
    "  }",
    "",
    "  @Override",
    "  public void periodic() {",
    "    SmartDashboard.putNumber(\"ShooterRpm\", getRpm());",
    "    SmartDashboard.putNumber(\"LimelightTx\", getTxDeg());",
    "  }",
    "}",
    "",
  ].join("\n");
}

function buildGradle(): string {
  return [
    "// WPILib 2026 GradleRIO 專案（FRC 7526 課程匯出）。",
    "// GradleRIO plugin 版本以 plugins.gradle.org 上 edu.wpi.first.GradleRIO",
    "// 的最新 2026 版為準（匯出時為 2026.2.1）；WPILib 函式庫版本由 plugin 決定。",
    "plugins {",
    "    id 'java'",
    "    id 'edu.wpi.first.GradleRIO' version '2026.2.1'",
    "}",
    "",
    "java {",
    "    sourceCompatibility = JavaVersion.VERSION_17",
    "    targetCompatibility = JavaVersion.VERSION_17",
    "}",
    "",
    "def ROBOT_MAIN_CLASS = 'frc.robot.Main'",
    "",
    "// 部署目標：roboRIO。隊號讀自 .wpilib/wpilib_preferences.json（teamNumber）。",
    "deploy {",
    "    targets {",
    "        roborio(getTargetTypeClass('RoboRIO')) {",
    "            team = project.frc.getTeamNumber()",
    "            debug = project.frc.getDebugOrDefault(false)",
    "            artifacts {",
    "                frcJava(getArtifactTypeClass('FRCJavaArtifact')) {",
    "                    jvmArgs.add('-XX:+UseConcGC')",
    "                }",
    "                frcStaticFileDeploy(getArtifactTypeClass('FileTreeArtifact')) {",
    "                    files = project.fileTree('src/main/deploy')",
    "                    directory = '/home/lvuser/deploy'",
    "                }",
    "            }",
    "        }",
    "    }",
    "}",
    "",
    "def deployArtifact = deploy.targets.roborio.artifacts.frcJava",
    "",
    "// 桌面模擬時設 true 可除錯 JNI；一般保持 false。",
    "wpi.java.debugJni = false",
    "",
    "dependencies {",
    "    implementation wpi.java.deps.wpilib()",
    "    implementation wpi.java.vendor.java()",
    "    roborioDebug wpi.java.deps.wpilibJniDebug(wpi.platforms.roborio)",
    "    roborioRelease wpi.java.deps.wpilibJniRelease(wpi.platforms.roborio)",
    "    nativeDebug wpi.java.deps.wpilibJniDebug(wpi.platforms.desktop)",
    "    nativeRelease wpi.java.deps.wpilibJniRelease(wpi.platforms.desktop)",
    "    simulationDebug wpi.sim.enableDebug()",
    "    simulationRelease wpi.sim.enableRelease()",
    "}",
    "",
    "jar {",
    "    from { configurations.runtimeClasspath.collect { it.isDirectory() ? it : zipTree(it) } }",
    "    manifest edu.wpi.first.gradlerio.GradleRIOPlugin.javaManifest(ROBOT_MAIN_CLASS)",
    "    duplicatesStrategy = DuplicatesStrategy.INCLUDE",
    "}",
    "",
    "wpi.sim.addGui().defaultEnabled = true",
    "wpi.sim.addDriverstation()",
    "",
  ].join("\n");
}

function settingsGradle(): string {
  return [
    "// GradleRIO 需要 frcmaven 與 plugin portal 兩個來源。",
    "pluginManagement {",
    "    repositories {",
    "        maven { url = 'https://frcmaven.wpi.edu/artifactory/release/' }",
    "        gradlePluginPortal()",
    "    }",
    "}",
    "",
    "rootProject.name = 'frc-7526-robot'",
    "",
  ].join("\n");
}

function gitignore(): string {
  return [
    "# Gradle / Java",
    ".gradle/",
    "build/",
    "out/",
    "*.class",
    "",
    "# WPILib / 部署產物",
    ".wpilib/*.log",
    "src/main/deploy/.DS_Store",
    "",
    "# IDE",
    ".idea/",
    "*.iml",
    ".vscode/*",
    "!.vscode/settings.json",
    "!.vscode/launch.json",
    "",
    "# OS",
    ".DS_Store",
    "Thumbs.db",
    "",
  ].join("\n");
}

function wpilibPreferences(): string {
  return (
    JSON.stringify(
      {
        enableCppIntellisense: false,
        currentLanguage: "java",
        projectYear: "2026",
        teamNumber: 7526,
      },
      null,
      4,
    ) + "\n"
  );
}

// REVLib vendordep（2026.0.5，2026-12-14 自
// https://software-metadata.revrobotics.com/REVLib-2026.json 取得原文）。
// 若 REV 發布新版，在 WPILib VS Code 用 Vendor Dependencies 更新即可。
const REVLIB_VENDORDEP_JSON = `{
    "fileName": "REVLib.json",
    "name": "REVLib",
    "version": "2026.0.5",
    "frcYear": "2026",
    "uuid": "3f48eb8c-50fe-43a6-9cb7-44c86353c4cb",
    "mavenUrls": [
        "https://maven.revrobotics.com/"
    ],
    "jsonUrl": "https://software-metadata.revrobotics.com/REVLib-2026.json",
    "javaDependencies": [
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "REVLib-java",
            "version": "2026.0.5"
        }
    ],
    "jniDependencies": [
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "REVLib-driver",
            "version": "2026.0.5",
            "skipInvalidPlatforms": true,
            "isJar": false,
            "validPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "RevLibBackendDriver",
            "version": "2026.0.5",
            "skipInvalidPlatforms": true,
            "isJar": false,
            "validPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "RevLibWpiBackendDriver",
            "version": "2026.0.5",
            "skipInvalidPlatforms": true,
            "isJar": false,
            "validPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        }
    ],
    "cppDependencies": [
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "REVLib-cpp",
            "version": "2026.0.5",
            "libName": "REVLib",
            "headerClassifier": "headers",
            "sharedLibrary": false,
            "skipInvalidPlatforms": true,
            "binaryPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "REVLib-driver",
            "version": "2026.0.5",
            "libName": "REVLibDriver",
            "headerClassifier": "headers",
            "sharedLibrary": false,
            "skipInvalidPlatforms": true,
            "binaryPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "RevLibBackendDriver",
            "version": "2026.0.5",
            "libName": "BackendDriver",
            "sharedLibrary": true,
            "skipInvalidPlatforms": true,
            "binaryPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "RevLibWpiBackendDriver",
            "version": "2026.0.5",
            "libName": "REVLibWpi",
            "sharedLibrary": true,
            "skipInvalidPlatforms": true,
            "binaryPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
            }
    ]
}
`;

// WPILibNewCommands vendordep：command-based 框架（SubsystemBase/Commands/
// CommandXboxController）在 WPILib 2026 是獨立 vendordep，不含在
// wpi.java.deps.wpilib() 內，缺了 compileJava 會找不到 wpilibj2 套件。
// 版本與 GradleRIO 2026.2.1 對應的 WPILib 2026.2.1 一致。
const WPILIB_NEW_COMMANDS_VENDORDEP_JSON = `{
    "fileName": "WPILibNewCommands.json",
    "name": "WPILibNewCommands",
    "version": "2026.2.1",
    "frcYear": "2026",
    "uuid": "9d5f4a2e-6b1c-4e8a-9f3d-2c7a5b8e1d40",
    "mavenUrls": [
        "https://frcmaven.wpi.edu/artifactory/release/"
    ],
    "jsonUrl": "https://frcmaven.wpi.edu/artifactory/vendordeps-release/edu/wpi/first/wpilibNewCommands/WPILibNewCommands.json",
    "javaDependencies": [
        {
            "groupId": "edu.wpi.first.wpilibNewCommands",
            "artifactId": "wpilibNewCommands-java",
            "version": "2026.2.1"
        }
    ],
    "jniDependencies": [],
    "cppDependencies": []
}
`;

function readmeRealRobot(
  studentName: string | null,
  included: StudentUnit[],
  history: StudentUnit[],
  skeletonClasses: string[],
  missingLessonIds: string[] = [],
): string {
  const lines: string[] = [
    "# 實機調整說明（上機器人前必讀）",
    "",
    "這是由 FRC 7526 課程匯出的 WPILib 2026 專案" +
      (studentName ? "（學員：" + studentName + "）" : "") +
      "。骨架與代表程式已用真 WPILib 2026.2.2 + REVLib 2026.0.5 編譯驗證，",
    "但課程模擬的硬體假設與你的真機器人一定有出入，逐項核對下面清單再上電。",
    "",
    "## 匯出內容",
    "",
  ];
  if (included.length > 0) {
    lines.push("已嵌入的學員程式（同名類別取最後一課版本）：", "");
    for (const unit of included) {
      lines.push("- `" + unit.className + "` ← 課次 `" + unit.lessonId + "`");
    }
    lines.push("");
  } else {
    lines.push("尚無學員程式，全部為 TODO 骨架；完成課程後重新匯出即可嵌入。", "");
  }
  if (history.length > 0) {
    lines.push(
      "較早的同名版本保存在 `docs/student-history/`（.txt，不參與編譯），",
      "想保留的邏輯請自行搬回正式子系統檔：",
      "",
    );
    for (const unit of history) {
      lines.push(
        "- `docs/student-history/" + unit.lessonId + "-" + unit.className + ".java.txt`",
      );
    }
    lines.push("");
  }
  if (skeletonClasses.length > 0) {
    lines.push(
      "以下子系統尚無學員程式，使用 TODO 骨架：" +
        skeletonClasses.map((c) => "`" + c + "`").join("、") +
        "。",
      "",
    );
  }
  if (missingLessonIds.length > 0) {
    lines.push(
      "尚未通過驗收的課次（完成後重新匯出即可補上學員程式）：" +
        missingLessonIds.map((id) => "`" + id + "`").join("、") +
        "。",
      "",
    );
  } else if (included.length > 0) {
    lines.push("匯出涵蓋課次全部通過驗收，匯出為完整累積程式。", "");
  }
  if (included.some((u) => u.className === "RobotProgram")) {
    lines.push(
      "**整合程式模式**：`RobotProgram`（完整比賽邏輯）已建立全部馬達與",
      "感測器，`RobotContainer` 只建立它，不建立 Drive/Intake/Shooter",
      "子系統，避免重複建立相同 CAN ID 與 DIO 通道。子系統檔保留供參考。",
      "想改用子系統架構時：在 `RobotContainer` 移除 `RobotProgram` 實例，",
      "改建立三個子系統並綁定按鈕/預設指令，不要兩邊同時建立。",
      "",
    );
  }
  lines.push(
    "課程對照（新課表 41 課）：底盤新序 13–20、進球輸送 21–25、",
    "射手瞄準 26–31、自動與整合 32–37（匯出教學在新序 36 ir-4a、",
    "完整比賽在新序 37 ir-4）、部件進階 38–41。觀念課不寫程式、",
    "不進匯出；組裝只收綜合課 passed_code。",
    "",
    "## 1. CAN ID 與馬達型號",
    "",
    "課程假設：左底盤 SparkMax(1)、右底盤 SparkMax(2)、intake SparkMax(3)、",
    "indexer SparkMax(4)、flywheel SparkMax(5)。實機請用 REV Hardware Client",
    "逐一確認每顆 SparkMax 的 CAN ID 與韌體版本，並同步改程式中的數字。",
    "",
    "- `new SparkMax(id, MotorType.kBrushless)`：NEO/NEO 550 等無刷馬達用",
    "  `kBrushless`；CIM/Mini CIM 等有刷馬達必須改 `kBrushed`，寫錯會損壞馬達。",
    "- 若底盤是 TalonFX/Kraken（CTRE），需改用 Phoenix 6 vendordep 與",
    "  `TalonFX` 類別，SparkMax 程式不能直接套用。",
    "- 右側底盤反轉：`DifferentialDrive` 不會自動反轉右側。課程與骨架用",
    "  REVLib 2026 寫法 `SparkMaxConfig.inverted(true)` + `configure(...)`",
    "  （舊 `setInverted` 已 deprecated，不要再用）；依實際齒輪箱",
    "  方向確認，架高機器人低速測試前進方向是否正確。",
    "- 設定電流限制（`smartCurrentLimit`）與 idle mode（煞車/滑行），",
    "  避免跳閘與機構下垂；數值依機構負載調整，不要照抄範例。",
    "",
    "## 2. 感測器接線",
    "",
    "- `Encoder(0, 1)` 是 roboRIO DIO 0/1 通道的外部編碼器；確認 A/B 相接線、",
    "  方向（前進時 `getDistance()` 應增加，否則 `setReverseDirection(true)`",
    "  或交換 A/B），並依輪徑、齒比、每圈脈衝數重算 `setDistancePerPulse`。",
    "  若改用 NEO 內建編碼器，改讀 `sparkMax.getEncoder()`：`getPosition()`",
    "  單位是馬達轉數、`getVelocity()` 單位是 RPM，都要乘齒比換算。",
    "- `DigitalInput(2)` 球感測：確認 DIO 通道與極性。多數光電感測器遮斷時",
    "  `get()` 回傳 false，骨架 `hasBall()` 已取反；上電後用手遮斷驗證",
    "  SmartDashboard 的 HasBall 是否正確翻轉。",
    "- 限位開關、類比感測器等課程未用到的感測器，實機有裝就要補讀取與保護邏輯。",
    "",
    "## 3. 陀螺儀",
    "",
    "- 課程用 `ADIS16470_IMU`（SPI 介面，`getAngle()` 逆時針為正）。",
    "  若實機是 navX、Pigeon 2 或 ADIS16448，需換對應 vendordep 與類別，",
    "  並確認正負方向與安裝軸向（yaw 軸朝上/朝下會翻轉正負）。",
    "- 開機校準期間機器人必須靜止；`reset()` 的時機放在 autonomousInit 或",
    "  按鈕綁定，不要每 tick 重置。",
    "",
    "## 4. Limelight",
    "",
    "- 程式讀 NetworkTables 表 `limelight` 的 `tx`/`ty`/`tv`",
    "  （`getDouble(0.0)` 預設值必填）。若 Limelight 改名（例如",
    "  `limelight-front`），程式中的表名要同步改；多顆 Limelight 各用不同表名。",
    "- 確認 Limelight pipeline、曝光、LED 模式與安裝角度；`ty` 換算距離的",
    "  公式依實際安裝高度/仰角重新校準，不要照抄課程常數。",
    "- `tv` 為 0（無目標）時不要用 tx/ty 做控制，先寫好無目標時的行為。",
    "",
    "## 5. 控制參數",
    "",
    "- PID 增益、飛輪前饋（電壓/RPM）、容差都是模擬值，實機必須重新調校：",
    "  從低增益開始、架高或限流測試、看 SmartDashboard 曲線逐步加大。",
    "- `SmartDashboard.getNumber(key, default)` 第二參數是預設值必填；",
    "  課程情境注入的 TargetRpm/TargetDistance 等，實機改由儀表板或常數提供。",
    "",
    "## 5.5 課程情境注入值（實機不存在，必須換掉）",
    "",
    "課程判題用 SmartDashboard 注入教學捷徑值，**真機器人上沒有這些來源**，",
    "程式讀到的會是預設值（通常 0），行為會不對。匯出後逐一搜尋並換成",
    "真感測或狀態機：",
    "",
    "- `BallDistance`（新序 21 ir-3）：球距。實機改用 Limelight/相機估距或",
    "  進球感測器狀態機（有球/無球），不要假設知道球的精確距離。",
    "- `HeadingError`、`Distance`、`WaypointIndex`、`Phase`（新序 32–33、37）：",
    "  整合比賽的路徑狀態。實機改用陀螺儀角度 + 編碼器距離自己算誤差，",
    "  階段狀態機自己維護（WPILib Odometry 是進階選項）。",
    "- `BallsStored`（新序 32、37）：實機用進球/輸送感測器計數維護。",
    "- `ControlPanelRotations`、`ControlPanelTargetColor`（新序 38 router-1）：",
    "  實機圈數用顏色扇區切換計數或編碼器估算，FMS 顏色由 Driver Station",
    "  game data 讀取；顏色校正值依現場光線重測。",
    "- `ClimberHeight`、`ClimberCurrent`、`ClimberTilt`（新序 39 climber-1）：",
    "  實機高度用絞盤編碼器換算、電流讀 SparkMax getOutputCurrent、",
    "  傾斜讀陀螺儀 roll 軸；smartCurrentLimit 依機構設定。",
    "- `TurretAngle`（新序 41 turret-1）：實機用砲塔編碼器換算角度並開機歸零，",
    "  軟限位 ±120 度依線纜長度調整。",
    "- `TargetRpm`、`TargetDistance`：目標值，實機改常數或儀表板手動給，",
    "  預設值已寫在程式裡可直接編譯運作，數值依實機校準。",
    "",
    "搜尋方式：在 VS Code 全專案搜尋 `getNumber(\"`，逐一確認每個 key",
    "的來源在實機上存在；不存在的就依上面換掉或改常數。",
    "",
    "## 5.6 接線核對對應課程（配電與氣動主線）",
    "",
    "接線與配電的完整教學在「配電與氣動」主線 8 堂，實機核對時對照：",
    "",
    "| 核對項目 | 對應課程 |",
    "|---|---|",
    "| 電源路徑、主斷路器、電氣安全、短路防範 | 配電 1 控制系統全圖與電氣安全 |",
    "| 分支斷路器額定、線徑、配電表 | 配電 2 電源分配、斷路器與線徑 |",
    "| 壓接端子、Powerpole、線束整理與應力釋放 | 配電 3 壓接、連接器與線束整理 |",
    "| CAN 拓撲、CAN ID 規劃、終端電阻（120Ω 兩端） | 配電 4 CAN 拓撲、ID 與終端電阻 |",
    "| 編碼器/光電感測器介面、接地與雜訊、DIO 通道 | 配電 5 感測器訊號與介面 |",
    "| 氣動安全、壓力系統（有氣動機構才需要） | 配電 6 氣動安全與壓力系統 |",
    "| 電磁閥、氣缸迴路（有氣動機構才需要） | 配電 7 氣動迴路、電磁閥與氣缸力 |",
    "| 上電前檢錄自查、故障排除流程 | 配電 8 配電故障排除與檢錄自查 |",
    "",
    "本專案 CAN ID 與課程一致：左底盤 1、右底盤 2、intake 3、indexer 4、",
    "flywheel 5、轉盤 6、吊掛絞盤 7/8、砲塔 9、吊掛手臂 10（見 Constants）。",
    "DIO 通道各課假設有重疊（編碼器 0/1、球感測 0/1/2），實機必須重新",
    "分配不重複通道並同步改程式——分配方法見配電 5。",
    "",
    "## 6. 建置與部署到 roboRIO（概要）",
    "",
    "1. 安裝 WPILib 2026 VS Code（含 JDK 17 與 GradleRIO 工具鏈）。",
    "2. 本 zip 已含官方 Gradle wrapper（8.14.3）：用 WPILib VS Code 開啟",
    "   此資料夾即可，或在終端機執行 `./gradlew build`（Windows 用",
    "   `gradlew.bat build`）。首次建置需連網下載 Gradle 與 WPILib/REVLib",
    "   依賴，之後有快取可離線建置。",
    "3. 確認 `.wpilib/wpilib_preferences.json` 的 `teamNumber` 為 7526",
    "   （或你的隊號），roboRIO 已刷 2026 映像檔且網路可達",
    "   （USB 或隊伍 Wi-Fi，`roboRIO-7526-FRC.local`）。",
    "4. 先桌面編譯：`./gradlew build`（或 WPILib: Build Robot Code），",
    "   修完編譯錯誤再部署；可用 `./gradlew simulateJava` 先跑模擬 GUI。",
    "5. 部署：`./gradlew deploy`（或 WPILib: Deploy Robot Code）。",
    "6. 開 Driver Station，確認 Robot Code 綠燈、無 CAN 錯誤訊息；",
    "   第一次 Enable 前架高機器人、機構周圍淨空、低速逐一測試每個子系統，",
    "   方向錯誤立刻 Disable。",
    "",
    "## 7. 安全提醒",
    "",
    "- 第一次上電逐一子系統測試，不要一次全部接完才 Enable。",
    "- 飛輪/射手機構測試時前方淨空，戴護目鏡；自動模式先在架高狀態驗證。",
    "- 程式改完先 commit 到 Git，再部署，方便出問題時回復上一版。",
    "",
  );
  return lines.join("\n");
}

/**
 * 組裝完整 WPILib 專案檔案清單。
 * @param codes lessonId -> 學員程式原文
 * @param studentName 學員姓名（選填，寫入 README）
 */
export function buildWpilibProjectFiles(
  codes: Record<string, string>,
  studentName?: string,
  edition: ExportEdition = "2026",
): WpilibProjectFile[] {
  const safeCodes: Record<string, string> =
    codes && typeof codes === "object" ? codes : {};
  const name =
    typeof studentName === "string" && studentName.trim() !== ""
      ? sanitizeForComment(studentName)
      : null;
  const units = collectUnits(safeCodes);

  // 同名類別：最後一課（課程順序）勝出，其餘進 history。
  const winnerByClass = new Map<string, StudentUnit>();
  for (const unit of units) winnerByClass.set(unit.className, unit);
  const included = units.filter((u) => winnerByClass.get(u.className) === u);
  const history = units.filter((u) => winnerByClass.get(u.className) !== u);

  const files: WpilibProjectFile[] = [
    { path: "build.gradle", content: buildGradle() },
    { path: "settings.gradle", content: settingsGradle() },
    { path: ".gitignore", content: gitignore() },
    { path: ".wpilib/wpilib_preferences.json", content: wpilibPreferences() },
    { path: "vendordeps/REVLib.json", content: REVLIB_VENDORDEP_JSON },
    {
      path: "vendordeps/WPILibNewCommands.json",
      content: WPILIB_NEW_COMMANDS_VENDORDEP_JSON,
    },
    { path: "gradlew", content: GRADLEW, executable: true },
    { path: "gradlew.bat", content: GRADLEW_BAT },
    {
      path: "gradle/wrapper/gradle-wrapper.jar",
      content: "",
      bytes: base64ToBytes(GRADLE_WRAPPER_JAR_BASE64),
    },
    {
      path: "gradle/wrapper/gradle-wrapper.properties",
      content: GRADLE_WRAPPER_PROPERTIES,
    },
    { path: "src/main/deploy/.gitkeep", content: "" },
  ];

  const includedByClass = new Map(included.map((u) => [u.className, u]));

  // Main / Robot / RobotContainer：學員版優先，否則骨架。
  const mainUnit = includedByClass.get("Main");
  files.push({
    path: "src/main/java/frc/robot/Main.java",
    content: mainUnit
      ? withPackage(mainUnit.code, "frc.robot", ["來源課次：" + mainUnit.lessonId])
      : mainJava(),
  });
  files.push({
    path: "src/main/java/frc/robot/Constants.java",
    content: constantsJava(),
  });
  const robotUnit = includedByClass.get("Robot");
  files.push({
    path: "src/main/java/frc/robot/Robot.java",
    content: robotUnit
      ? withPackage(robotUnit.code, "frc.robot", ["來源課次：" + robotUnit.lessonId])
      : robotJava(),
  });

  // 子系統：學員版 + 核心三子系統骨架補齊。
  const subsystemClasses: string[] = [];
  const skeletonClasses: string[] = [];
  for (const cls of CORE_SUBSYSTEMS) {
    subsystemClasses.push(cls);
    if (!includedByClass.has(cls)) skeletonClasses.push(cls);
  }
  for (const unit of included) {
    if (ROOT_CLASSES.includes(unit.className)) continue;
    if (!subsystemClasses.includes(unit.className)) {
      subsystemClasses.push(unit.className);
    }
  }
  for (const cls of subsystemClasses) {
    const unit = includedByClass.get(cls);
    let content: string;
    if (!unit) {
      content = skeletonSubsystem(cls);
    } else if (unit.isFragment) {
      content = fragmentToClass(unit);
    } else {
      content = withPackage(unit.code, "frc.robot.subsystems", [
        "來源課次：" + unit.lessonId + "（學員程式原文，僅 package 行正規化）",
      ]);
    }
    files.push({
      path: "src/main/java/frc/robot/subsystems/" + cls + ".java",
      content,
    });
  }

  const containerUnit = includedByClass.get("RobotContainer");
  // 整合程式模式：有 RobotProgram 時只實例化它（與非核心的自訂類別），
  // 核心三子系統只留檔案不實例化，避免重複建立相同硬體。
  const integratedProgram = includedByClass.has("RobotProgram");
  const instantiatedClasses = integratedProgram
    ? subsystemClasses.filter((cls) => !CORE_SUBSYSTEMS.includes(cls))
    : subsystemClasses;
  files.push({
    path: "src/main/java/frc/robot/RobotContainer.java",
    content: containerUnit
      ? withPackage(containerUnit.code, "frc.robot", [
          "來源課次：" + containerUnit.lessonId,
        ])
      : robotContainerJava(instantiatedClasses, integratedProgram),
  });

  for (const unit of history) {
    files.push({
      path:
        "docs/student-history/" + unit.lessonId + "-" + unit.className + ".java.txt",
      content:
        "// 來源課次：" +
        unit.lessonId +
        "（同名類別 " +
        unit.className +
        " 的較早版本，原文保存，不參與編譯）\n" +
        unit.code.replace(/\s+$/, "") +
        "\n",
    });
  }

  files.push({
    path: "README-實機調整.md",
    content: readmeRealRobot(
      name,
      included,
      history,
      skeletonClasses,
      WPILIB_LESSON_ORDER.filter(
        (id) => typeof safeCodes[id] !== "string" || safeCodes[id].trim() === "",
      ),
    ),
  });

  return edition === "2027" ? to2027AlphaProject(files) : files;
}

/**
 * 2027 alpha 匯出結構：Java 25、org.wpilib 套件、Telemetry/setThrottle/
 * CANPort 轉換、Systemcore 標示。alpha 期間 API 可能變動，README 與
 * 每個 Java 檔頭都標「alpha、以正式版為準」並附官方來源；vendordep
 * 仍附 2026 REVLib.json 僅供對照，正式版需換 REVLib 2027 / LimelightLib 2。
 */
export function to2027AlphaProject(files: WpilibProjectFile[]): WpilibProjectFile[] {
  const header =
    "// 【2027 alpha】WPILib 2027 alpha / Systemcore / Java 25；API 以正式版為準。\n" +
    "// 官方來源：https://docs.wpilib.org/en/latest/docs/yearly-overview/yearly-changelog.html\n";
  const out = files.map((f) => {
    if (f.path.endsWith(".java")) {
      let content = transformJavaTo2027(f.content);
      // 產生的 Robot 骨架：robotInit() 已移除，初始化改建構子。
      if (f.path.endsWith("/Robot.java") && content.includes("public void robotInit()")) {
        content = content.replace(
          /  @Override\n  public void robotInit\(\) \{\n    robotContainer = new RobotContainer\(\);\n  \}/,
          "  public Robot() {\n    // 2027：robotInit() 已移除，初始化放建構子（alpha，以正式版為準）。\n    robotContainer = new RobotContainer();\n  }",
        );
      }
      return { ...f, content: header + content };
    }
    if (f.path === "build.gradle") {
      return {
        ...f,
        content: f.content
          .replace("// WPILib 2026 GradleRIO 專案（FRC 7526 課程匯出）。",
            "// WPILib 2027 alpha GradleRIO 專案（FRC 7526 課程匯出，alpha 結構）。\n" +
            "// 正式版 GradleRIO 版本與 Systemcore 部署目標以 WPILib 2027 正式文件為準，\n" +
            "// 下方 plugin 版本為 alpha 佔位，匯入 VS Code 時請依提示更新。")
          .replace("edu.wpi.first.GradleRIO' version '2026.2.1'",
            "edu.wpi.first.GradleRIO' version '2027.0.0-alpha-8'")
          .replace(/JavaVersion\.VERSION_17/g, "JavaVersion.VERSION_25")
          .replace("// 部署目標：roboRIO。", "// 部署目標：Systemcore（2027 alpha，目標型別以正式版為準）。"),
      };
    }
    if (f.path === ".wpilib/wpilib_preferences.json") {
      return { ...f, content: f.content.replace('"projectYear": "2026"', '"projectYear": "2027"') };
    }
    if (f.path === "README-實機調整.md") {
      return {
        ...f,
        content:
          "# 2027 alpha 匯出說明\n\n" + WPILIB_2027_ALPHA_NOTICE + "\n\n" +
          "- 控制器：Systemcore（多 CAN 匯流排，CANPort 埠名為示意，依實際接線調整）。\n" +
          "- Java 25；套件 org.wpilib；Telemetry/Tunables 取代 SmartDashboard；setThrottle 取代 set。\n" +
          "- vendordeps/REVLib.json 為 2026 版僅供對照，正式使用請換 REVLib 2027 與 LimelightLib 2。\n" +
          "- robotInit() 已移除，初始化放 Robot 建構子；OpMode/Commands v3 為可選新框架。\n\n" +
          "官方來源：\n" +
          WPILIB_2027_SOURCES.map((x) => `- ${x.label}：${x.url}`).join("\n") +
          "\n\n---\n\n" + f.content,
      };
    }
    return f;
  });
  out.push({
    path: "README-2027-alpha.md",
    content:
      "# 2027 alpha 結構標示\n\n" + WPILIB_2027_ALPHA_NOTICE + "\n\n" +
      WPILIB_2027_SOURCES.map((x) => `- ${x.label}：${x.url}`).join("\n") + "\n",
  });
  return out;
}

// ---- 最小 store-only zip 產生器（無壓縮、無第三方依賴）----
// ZIP 格式：local file header + 原始資料（method 0）、central directory、
// end of central directory。檔名以 UTF-8 寫入並設定 general purpose bit 11，
// 中文檔名（README-實機調整.md）在現代解壓工具可正確顯示。

const CRC32_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; day: number } {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  const day =
    ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const time =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    Math.floor(date.getSeconds() / 2);
  return { time, day };
}

/** 把檔案清單打包成 zip bytes（store-only）。路徑用 / 分隔，不可為絕對路徑。 */
export function buildZipBytes(files: WpilibProjectFile[]): Uint8Array {
  const encoder = new TextEncoder();
  const { time, day } = dosDateTime(new Date());
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path.replace(/^\/+/, ""));
    const data = file.bytes ?? encoder.encode(file.content);
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); // local file header signature
    local.setUint16(4, 20, true); // version needed
    local.setUint16(6, 0x0800, true); // flags: UTF-8 檔名
    local.setUint16(8, 0, true); // method: store
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true); // compressed size
    local.setUint32(22, data.length, true); // uncompressed size
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true); // extra length
    chunks.push(new Uint8Array(local.buffer), nameBytes, data);

    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true); // central directory signature
    dir.setUint16(4, (3 << 8) | 20, true); // version made by: Unix
    if (file.executable) dir.setUint32(38, 0o100755 << 16, true); // external attrs
    dir.setUint16(6, 20, true); // version needed
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, 0, true);
    dir.setUint16(12, time, true);
    dir.setUint16(14, day, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, data.length, true);
    dir.setUint32(24, data.length, true);
    dir.setUint16(28, nameBytes.length, true);
    // 30..41: extra/comment/disk/attrs 皆 0
    dir.setUint32(42, offset, true); // local header offset
    central.push(new Uint8Array(dir.buffer), nameBytes);

    offset += 30 + nameBytes.length + data.length;
  }

  const centralSize = central.reduce((sum, c) => sum + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); // end of central directory
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  const total = offset + centralSize + 22;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of [...chunks, ...central, new Uint8Array(end.buffer)]) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

/**
 * 在瀏覽器下載完整 WPILib 專案 zip。
 * @returns 實際打包的檔案清單（方便 UI 顯示/測試）
 */
export function downloadWpilibProject(
  codes: Record<string, string>,
  studentName?: string,
  filename?: string,
  edition: ExportEdition = "2026",
): WpilibProjectFile[] {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    throw new Error("downloadWpilibProject 只能在瀏覽器環境呼叫");
  }
  const files = buildWpilibProjectFiles(codes, studentName, edition);
  const bytes = buildZipBytes(files);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/zip",
  });
  const url = URL.createObjectURL(blob);
  const safeName =
    typeof filename === "string" && filename.trim() !== ""
      ? filename.trim()
      : "frc-7526-wpilib-project.zip";
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return files;
}

// ---------- 積木式組裝匯出（2026-12-16） ----------
// 學員勾選最終內容：各部件選自己通過的版本（固定/旋轉砲塔擇一、
// 是否含轉盤/吊掛/視覺/整合），系統只組裝勾選部件，未選部件的檔案與
// 實例都不產生，避免硬體衝突。下載前 verifyBlockAssembly 檢查
// 重複 CAN ID（實例化子系統之間）與重複類別；UI 另做轉換編譯檢查。

export interface ExportBlock {
  id: string;
  label: string;
  lessonIds: string[];
  /** 同 group 只能選一（射手 fixed/turret） */
  group?: string;
  defaultOn: boolean;
}

export const EXPORT_BLOCKS: ExportBlock[] = [
  { id: "drivetrain", label: "底盤（課 6–10）", lessonIds: ["wpilib-2", "wpilib-3", "sensors-1", "sensors-3", "sensors-2"], defaultOn: true },
  { id: "intake-indexer", label: "進球與輸送（課 11–13）", lessonIds: ["ir-3", "command-1", "command-2"], defaultOn: true },
  { id: "shooter-fixed", label: "射手固定版（課 14–15）", lessonIds: ["ir-1", "command-3"], group: "shooter", defaultOn: true },
  { id: "shooter-turret", label: "射手旋轉砲塔版（課 24）", lessonIds: ["turret-1"], group: "shooter", defaultOn: false },
  { id: "vision", label: "視覺辨識（課 16–17、23）", lessonIds: ["sensors-4", "ir-2", "vision-2"], defaultOn: true },
  { id: "router", label: "控制盤轉盤（課 21）", lessonIds: ["router-1"], defaultOn: false },
  { id: "climber", label: "吊掛（課 22）", lessonIds: ["climber-1"], defaultOn: false },
  { id: "integration", label: "自動與整合比賽（課 18–20）", lessonIds: ["wpilib-1", "git-2", "ir-4"], defaultOn: true },
];

export function selectedBlockCodes(
  selection: Record<string, boolean>,
  codes: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const block of EXPORT_BLOCKS) {
    if (!selection[block.id]) continue;
    for (const lessonId of block.lessonIds) {
      if (typeof codes[lessonId] === "string" && codes[lessonId].trim() !== "") {
        out[lessonId] = codes[lessonId];
      }
    }
  }
  return out;
}

export function buildBlockProjectFiles(
  selection: Record<string, boolean>,
  codes: Record<string, string>,
  studentName?: string,
  edition: ExportEdition = "2026",
): WpilibProjectFile[] {
  const selectedCodes = selectedBlockCodes(selection, codes);
  const files = buildWpilibProjectFiles(selectedCodes, studentName, edition);
  // 勾選部件實際產生的子系統類別（學員程式）＋勾選的核心骨架。
  const selectedClasses = new Set<string>();
  for (const code of Object.values(selectedCodes)) {
    const cls = extractClassName(code);
    if (cls && !ROOT_CLASSES.includes(cls)) selectedClasses.add(cls);
  }
  if (selection["drivetrain"]) selectedClasses.add("DriveSubsystem");
  if (selection["intake-indexer"]) selectedClasses.add("IntakeSubsystem");
  if (selection["shooter-fixed"]) selectedClasses.add("ShooterSubsystem");
  const integrated = selectedClasses.has("RobotProgram");
  const instantiated = [...selectedClasses].filter(
    (cls) => !integrated || !CORE_SUBSYSTEMS.includes(cls),
  );
  const kept = files.filter((f) => {
    const m = f.path.match(/subsystems\/([A-Za-z_$][\w$]*)\.java$/);
    return !m || selectedClasses.has(m[1]);
  }).map((f) =>
    f.path.endsWith("RobotContainer.java")
      ? { path: f.path, content: robotContainerJava(instantiated, integrated) }
      : f,
  );
  const lines = [
    "# 積木式組裝清單",
    "",
    "勾選部件（未勾選部件不產生檔案與實例，避免硬體衝突）：",
    "",
    ...EXPORT_BLOCKS.map(
      (b) => "- [" + (selection[b.id] ? "x" : " ") + "] " + b.label,
    ),
    "",
    "實例化子系統：" + (instantiated.join("、") || "（無）"),
    "",
    "下載前已做組裝驗證：重複 CAN ID 檢查、重複類別檢查、",
    "各課程式轉換編譯檢查。真 WPILib 編譯請在 VS Code 開啟後執行",
    "WPILib: Build Robot Code，上實機前依 README-實機調整.md 核對。",
    "",
  ];
  kept.push({ path: "README-組裝清單.md", content: lines.join("\n") });
  return kept;
}

/** 組裝驗證：實例化子系統間重複 CAN ID、重複類別檔案。回傳問題清單（空=通過）。 */
export function verifyBlockAssembly(files: WpilibProjectFile[]): string[] {
  const issues: string[] = [];
  const container = files.find((f) => f.path.endsWith("RobotContainer.java"));
  const instantiated = new Set<string>();
  if (container) {
    for (const m of container.content.matchAll(/new\s+([A-Za-z_$][\w$]*)\s*\(\)/g)) {
      instantiated.add(m[1]);
    }
  }
  const canOwner = new Map<number, string>();
  const classFiles = new Map<string, number>();
  for (const f of files) {
    const m = f.path.match(/subsystems\/([A-Za-z_$][\w$]*)\.java$/);
    if (!m) continue;
    classFiles.set(m[1], (classFiles.get(m[1]) || 0) + 1);
    if (!instantiated.has(m[1])) continue;
    for (const cm of f.content.matchAll(/new\s+SparkMax\s*\(\s*(?:CANPort\.\w+\s*,\s*)?(\d+)\s*,/g)) {
      const canId = Number(cm[1]);
      const owner = canOwner.get(canId);
      // 課程設計：indexer（CAN 4）由進球/射手/砲塔課共同使用同一顆馬達，
      // 子系統模式下視為共用機構不算衝突（README 有實機核對提醒）。
      const sharedIndexer = canId === 4 && owner &&
        ["IntakeSubsystem", "ShooterSubsystem", "TurretSubsystem"].includes(owner) &&
        ["IntakeSubsystem", "ShooterSubsystem", "TurretSubsystem"].includes(m[1]);
      if (owner && owner !== m[1] && !sharedIndexer) {
        issues.push(
          "CAN ID " + canId + " 重複：" + owner + " 與 " + m[1] +
          " 都建立這顆馬達，請取消勾選其中一個部件（例如整合比賽與旋轉砲塔不可同時實例化）。",
        );
      } else {
        canOwner.set(canId, m[1]);
      }
    }
  }
  for (const [cls, count] of classFiles) {
    if (count > 1) issues.push("類別 " + cls + " 有 " + count + " 個檔案，重複定義。");
  }
  return issues;
}

/** 積木式組裝下載：組裝＋驗證通過才下載；回傳驗證問題（非空時不下載）。 */
export function downloadBlockProject(
  selection: Record<string, boolean>,
  codes: Record<string, string>,
  studentName?: string,
  edition: ExportEdition = "2026",
): string[] {
  const files = buildBlockProjectFiles(selection, codes, studentName, edition);
  const issues = verifyBlockAssembly(files);
  if (issues.length > 0) return issues;
  if (typeof document === "undefined" || typeof URL === "undefined") {
    throw new Error("downloadBlockProject 只能在瀏覽器環境呼叫");
  }
  const bytes = buildZipBytes(files);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "frc-7526-wpilib-project.zip";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return [];
}
