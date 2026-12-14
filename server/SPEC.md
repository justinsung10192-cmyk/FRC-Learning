# FRC 行為模擬 harness 契約規格（2026-12-14）

目標：學員寫 WPILib 2026 風格真 Java（SubsystemBase 子系統），行為判題（容差斷言，不比對程式碼）。
伺服器模式真編譯執行；無伺服器時瀏覽器備援執行同一套情境/判定。學員程式可匯出進真 WPILib 專案。

## 學員程式契約
- 單一 .java 檔，`package frc.robot.subsystems;`，public class 名稱由每課 starter 固定
  （DriveSubsystem / IntakeSubsystem / ShooterSubsystem / RobotProgram 等，見 starters）。
  可加非 public 輔助類別。控制邏輯寫在 periodic()（或 Command），每 20ms 一 tick。
- 硬體 ID（starter 固定，實機可改）：左底盤 SparkMax(1)、右底盤 SparkMax(2)、
  intake SparkMax(3)、indexer SparkMax(4)、flywheel SparkMax(5)；XboxController(0)；
  Encoder(0,1)；DigitalInput 通道依 starter。
- 情境輸入注入方式（皆真 WPILib 慣例）：
  - 搖桿/按鈕：XboxController stub，情境設定軸值/按鈕（getLeftY 上推為負，照真機）。
  - 目標值：SmartDashboard.getNumber("TargetDistance"/"TargetRpm"...)，情境預先 putNumber。
  - Limelight：NetworkTableInstance.getDefault().getTable("limelight").getEntry("tx"/"ty"/"tv")。
  - 球感測：DigitalInput.get()。
- 方向慣例照真 WPILib：陀螺儀 ADIS16470_IMU.getAngle() 逆時針為正；
  DifferentialDrive.arcadeDrive(xSpeed, zRotation) zRotation 正值逆時針（向左）。
  課程文件需同步說明（與舊 calculate 版慣例不同處明示）。

## Stub API（套件路徑與簽名貼近 WPILib 2026，誠實標示 harness 非真 WPILib）
- edu.wpi.first.wpilibj: TimedRobot, XboxController, DigitalInput, Encoder,
  ADIS16470_IMU, Timer, drive.DifferentialDrive, smartdashboard.SmartDashboard
- edu.wpi.first.wpilibj2.command: SubsystemBase, Command, CommandScheduler, Commands,
  button.Trigger, button.CommandXboxController
- edu.wpi.first.math.controller.PIDController, edu.wpi.first.math.MathUtil
- edu.wpi.first.networktables: NetworkTableInstance, NetworkTable, NetworkTableEntry
- com.revrobotics.spark.SparkMax, com.revrobotics.spark.SparkLowLevel.MotorType,
  com.revrobotics.RelativeEncoder
裝置以 CAN ID/通道註冊到 SimWorld；情境寫感測狀態、讀馬達輸出步進物理。

## 物理與情境
- 沿用 src/lib/robot-sim.ts 的物理參數、情境流程與驗收門檻（課 6-20，lessonId 同現有：
  wpilib-2, wpilib-3, sensors-1, sensors-3, sensors-2, ir-3, command-1, command-2,
  ir-1, command-3, sensors-4, ir-2, wpilib-1, git-2, ir-4）。階段一（課1-5）維持判題。
- 判定 = 行為斷言清單（每項 name/passed/detail，帶容差），全過才 passed。
- 每課附 reference（通過）、wrong 典型錯誤（不通過）、alt 另一種正確寫法（不同增益/結構，通過），
  證明不要求跟答案一樣。

## Harness CLI
`java -jar harness.jar run --lesson <lessonId> --code <file.java>`，stdout 單行 JSON：
{ ok, passed, message, metrics:{}, assertions:[{name,passed,detail}],
  trajectory:[{t,x,y,headingDeg,ballsStored,rpm,tx,score,phase}], dashboard:{},
  log:[], compileError?: string }
編譯錯誤 ok=false + compileError（含行號）；執行例外 ok=false + message/log。
軌跡每 tick 或每 2 tick 一幀，上限約 2500 幀。

## 伺服器 API（server/）
- GET /health -> {ok:true}
- POST /api/sim/run，header X-Sim-Secret，body {lessonId, code}
  -> 上述 JSON + mode:"server"。容器隔離、CPU/記憶體/時間上限、code 長度上限。
- docker-compose 附 Judge0 自架選項（profile judge0）。

## 網站整合
- Worker POST /api/sim/run（登入+核准）：有 SIM_SERVER_URL/SIM_SERVER_SECRET 且連得上
  -> 代理回傳 mode:"server"；未設定/逾時/連不上 -> {ok:false, mode:"fallback", reason}
  前端改走瀏覽器備援（同一情境/判定，Java 子集 runner 擴充支援 harness API 子集）。
- 前端課程驗收：starter 為子系統程式；送出後顯示判定、斷言清單、軌跡重播 canvas、
  除錯面板（log、Dashboard 數值、編譯錯誤），模式徽章（伺服器/備援）明示。
- starters 單一來源：server/harness/starters/<lessonId>.java，腳本產生
  src/data/harness-starters.ts 供前端，避免漂移。

## 匯出
完整 WPILib 專案結構（build.gradle、settings.gradle、vendordeps 說明、
src/main/java/frc/robot/{Main,Robot,RobotContainer,subsystems/*}），學員各課程式嵌入，
註明實機需調整：CAN ID、馬達型號、感測器接線、陀螺儀型號、Limelight 名稱。
