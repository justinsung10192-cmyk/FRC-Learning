// 引擎介面設定檔（2026-12-16 課程雙版本架構）：
// 判題/模擬 API 對照（套件名、類別/方法映射、版本參數）存 D1，
// 幹部後台可改、版本回復、發布前驗證。程式碼種子是備援：
// D1 無發布設定時用 seed，行為與搬移前完全相同。
// 實際被消費的欄位見 docs/課程雙版本架構.md。

export interface EngineConfig {
  schemaVersion: 1;
  edition: "2026" | "2027";
  wpilibVersion: string;
  vendorVersions?: Record<string, string>;
  allowedImportPrefixes: string[];
  packages?: Record<string, string>;
  classAliases?: Record<string, string>;
  methodAliases?: Record<string, string>;
  parameters: {
    tickSec: number;
    encoderTicksPerRev: number;
    wheelDiameterM: number;
    gearRatio: number;
    flywheelRpmPerVolt: number;
    flywheelLoadRpm: number;
  };
  motorCanIds?: Record<string, number>;
  dashboardKeys?: Record<string, string>;
  networkTables?: Record<string, string>;
  sensors?: {
    colorSensor?: { type: string; bus: string; note?: string };
    climberCurrentLimitAmps?: number;
    [key: string]: unknown;
  };
  judge?: { language?: string; judge0LanguageId?: number };
}

/** 程式碼種子引擎設定（2026 現行 WPILib 2026 + REVLib 介面）。 */
export function buildSeedEngineConfig(edition: "2026" | "2027" = "2026"): EngineConfig {
  return {
    schemaVersion: 1,
    edition,
    wpilibVersion: edition,
    vendorVersions: {
      revlib: edition,
      // 2027 視覺辨識對應 LimelightLib 2（下一階段填入實際版本與 API 對照）
      limelightLib: edition === "2027" ? "2" : "NetworkTables (tx/ty/tv)",
    },
    allowedImportPrefixes: [
      "com.revrobotics.",
      "edu.wpi.first.math.",
      "edu.wpi.first.networktables.",
      "edu.wpi.first.wpilibj.",
      "edu.wpi.first.wpilibj2.",
    ],
    packages: {
      SparkMax: "com.revrobotics.spark",
      SparkLowLevel: "com.revrobotics.spark",
      DifferentialDrive: "edu.wpi.first.wpilibj.drive",
      XboxController: "edu.wpi.first.wpilibj",
      CommandXboxController: "edu.wpi.first.wpilibj2.command.button",
      DigitalInput: "edu.wpi.first.wpilibj",
      Encoder: "edu.wpi.first.wpilibj",
      ADIS16470_IMU: "edu.wpi.first.wpilibj",
      SmartDashboard: "edu.wpi.first.wpilibj.smartdashboard",
      NetworkTable: "edu.wpi.first.networktables",
      NetworkTableInstance: "edu.wpi.first.networktables",
      PIDController: "edu.wpi.first.math.controller",
      MathUtil: "edu.wpi.first.math",
      Timer: "edu.wpi.first.wpilibj",
      Command: "edu.wpi.first.wpilibj2.command",
      Commands: "edu.wpi.first.wpilibj2.command",
      Trigger: "edu.wpi.first.wpilibj2.command.button",
      SubsystemBase: "edu.wpi.first.wpilibj2.command",
      CommandScheduler: "edu.wpi.first.wpilibj2.command",
    },
    classAliases: {},
    methodAliases: {},
    parameters: {
      tickSec: 0.02,
      encoderTicksPerRev: 2048,
      wheelDiameterM: 0.1524,
      gearRatio: 8.45,
      flywheelRpmPerVolt: 473,
      flywheelLoadRpm: 90,
    },
    motorCanIds: {
      leftDrive: 1, rightDrive: 2, intake: 3, indexer: 4, flywheel: 5,
      // 部件預留（router/climber 後續階段課程與模擬啟用）
      router: 6, climber: 7, winch: 8, turret: 9,
    },
    dashboardKeys: {
      TargetDistance: "TargetDistance", TargetAngle: "TargetAngle",
      TargetRpm: "TargetRpm", BallDistance: "BallDistance",
      BallsStored: "BallsStored", BallsRemaining: "BallsRemaining",
      Distance: "Distance", DistanceM: "DistanceM",
      HeadingError: "HeadingError", WaypointIndex: "WaypointIndex",
      Phase: "Phase",
      // router 預留：FMS 指定顏色與目前感測顏色
      ControlPanelTargetColor: "ControlPanelTargetColor",
      ControlPanelCurrentColor: "ControlPanelCurrentColor",
      ControlPanelRotations: "ControlPanelRotations",
      // climber 預留：吊掛高度與電流
      ClimberHeight: "ClimberHeight", ClimberCurrent: "ClimberCurrent",
      // turret 預留：砲塔角度與目標角
      TurretAngle: "TurretAngle", TurretTargetAngle: "TurretTargetAngle",
    },
    networkTables: { limelight: "limelight" },
    sensors: {
      colorSensor: {
        type: "REV Color Sensor V3", bus: "I2C",
        note: "router 顏色感測預留；近距離（約 2cm 內）判色最可靠，需現場校正",
      },
      climberCurrentLimitAmps: 40,
    },
    judge: { language: "Java", judge0LanguageId: 91 },
  };
}

let activeEngineConfig: EngineConfig = buildSeedEngineConfig("2026");

export function getActiveEngineConfig(): EngineConfig {
  return activeEngineConfig;
}

/** D1 發布設定覆蓋；null/不合法時退回種子（改壞可回復的最後防線）。 */
export function setActiveEngineConfig(cfg: EngineConfig | null | undefined): void {
  if (cfg && cfg.schemaVersion === 1 && cfg.parameters &&
    Array.isArray(cfg.allowedImportPrefixes) && cfg.allowedImportPrefixes.length > 0) {
    activeEngineConfig = cfg;
  } else {
    activeEngineConfig = buildSeedEngineConfig(
      cfg && cfg.edition === "2027" ? "2027" : "2026");
  }
}

/** dashboard 鍵名映射（設定改名時學員 starter 同步改，引擎跟著改）。 */
export function dashboardKey(name: string): string {
  return activeEngineConfig.dashboardKeys?.[name] ?? name;
}

export function motorCanId(name: string, fallback: number): number {
  const id = activeEngineConfig.motorCanIds?.[name];
  return Number.isInteger(id) ? id : fallback;
}
