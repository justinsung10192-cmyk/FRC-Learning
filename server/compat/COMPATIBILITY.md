# WPILib 2026 真編譯相容驗證報告（任務 C，2026-12-14）

結論：SPEC 的 stub API 套件路徑與類別全部存在於真 WPILib 2026 / REVLib 2026，
5 支代表程式以真 jar `javac` 編譯通過（僅 1 個 deprecation 警告，見下）。
但有 **3 個簽名若 stub 做成簡化版、學員程式匯出真專案會編不過**，harness
stub 必須比照真 API 強制正確寫法（見「差異與修正建議」）。

## Jar 取得結果

下載到 `~/workspace/tools/wpilib-jars/`（不進 repo）。版本由各
`maven-metadata.xml` 查得 2026 最新版：

| Jar | 版本 | 來源 |
|---|---|---|
| wpilibj-java | 2026.2.2 | https://frcmaven.wpi.edu/artifactory/release/edu/wpi/first/wpilibj/wpilibj-java/ |
| wpimath-java | 2026.2.2 | …/edu/wpi/first/wpimath/wpimath-java/ |
| hal-java | 2026.2.2 | …/edu/wpi/first/hal/hal-java/ |
| ntcore-java | 2026.2.2 | …/edu/wpi/first/ntcore/ntcore-java/ |
| wpiutil-java | 2026.2.2 | …/edu/wpi/first/wpiutil/wpiutil-java/ |
| wpilibNewCommands-java | 2026.2.2 | …/edu/wpi/first/wpilibNewCommands/wpilibNewCommands-java/ |
| wpiunits-java | 2026.2.2 | …/edu/wpi/first/wpiunits/wpiunits-java/（任務清單外，編譯必需，見下） |
| REVLib-java | 2026.0.5 | https://maven.revrobotics.com/com/revrobotics/frc/REVLib-java/2026.0.5/ |

備註：

- REVLib 版本不是查 `maven-metadata.xml`（該路徑只回 2027 alpha），而是查
  官方 vendordep `https://software-metadata.revrobotics.com/REVLib-2026.json`，
  得 2026.0.5，再依座標下載成功。匯出的 `vendordeps/REVLib.json` 即此檔原文。
- **wpiunits 是隱藏必需依賴**：少了它，`SparkMax.setVoltage(double)` 與
  `Command.withTimeout(double)` 編譯會報 `cannot access Voltage/Time`
  （`edu.wpi.first.units.measure.*` 在 wpiunits jar）。GradleRIO 專案會自動
  帶入，手動 javac / harness 若要對真 jar 編譯必須一併放上 classpath。
- GradleRIO plugin 最新 2026 版為 **2026.2.1**（plugins.gradle.org 查證；
  WPILib 函式庫 jar 已到 2026.2.2，plugin 落後一個 patch，屬正常）。
  匯出 `build.gradle` 使用 2026.2.1。

## 真編譯驗證

代表程式在 `server/compat/src/`，以 SPEC 契約寫法（硬體 ID、package、
方向慣例）撰寫，驗證腳本 `server/compat/check-compat.sh`（JDK 21）：

| 程式 | 涵蓋 API | 結果 |
|---|---|---|
| `frc/robot/subsystems/DriveSubsystem.java` | SparkMax、DifferentialDrive、Encoder、ADIS16470_IMU、PIDController、SmartDashboard、MathUtil、RelativeEncoder | ✅ 通過（1 deprecation 警告） |
| `frc/robot/subsystems/ShooterSubsystem.java` | SparkMax.setVoltage、NetworkTable Limelight tx/ty/tv、DigitalInput、Timer、PIDController | ✅ 通過 |
| `frc/robot/RobotContainer.java` | CommandXboxController 綁定（a/rightBumper→Trigger whileTrue/onTrue）、XboxController、Trigger(BooleanSupplier)、Commands 工廠、setDefaultCommand | ✅ 通過 |
| `frc/robot/Robot.java` | TimedRobot、CommandScheduler | ✅ 通過 |
| `frc/robot/Main.java` | RobotBase.startRobot | ✅ 通過 |

另外，匯出功能產生的**無學員程式骨架**與**嵌入上述代表程式的專案**，
也都以同一組真 jar 編譯通過（手動驗證，zip 另以 Python `zipfile.testzip()`
驗證無損）。

反向探針（check-compat.sh 內建）：以下三種簡化寫法在真 API **編譯失敗**
（3 個 error，如預期），證明 stub 不可提供這些寫法：

```java
new SparkMax(1);                                   // 需 (int, MotorType)
SmartDashboard.getNumber("TargetRpm");             // 需 (String, double 預設值)
table.getEntry("tx").getDouble();                  // 需 (double 預設值)
```

## 逐項對照表（stub 契約 vs 真 API）

判定欄：**相同**＝簽名與真 API 一致；**差異**＝stub 若照 SPEC 字面實作會與
真 API 不符，須調整；**實機注意**＝簽名相同但語意/接線需調整。

### edu.wpi.first.wpilibj

| 類別/方法 | 真 API（2026.2.2 javap 查證） | 判定 |
|---|---|---|
| `TimedRobot` | `public class TimedRobot extends IterativeRobotBase`，建構子 protected；`robotInit/robotPeriodic/autonomousInit/teleopInit/disabledInit` 皆 public 可 override | 相同 |
| `XboxController(int)` | 存在；`getLeftY/getRightX/getLeftX/getRightY/getAButton/...` 皆存在，上推 getLeftY 為負 | 相同 |
| `DigitalInput(int)` / `get()` | 存在 | 相同；實機注意：光電感測器遮斷多為 false，極性需確認 |
| `Encoder(int,int)` | 存在（另有 reverse/encodingType 多載）；`get/getDistance/getRate/reset/setDistancePerPulse/setReverseDirection` 皆存在 | 相同；實機注意：未設 setDistancePerPulse 時 getDistance 單位不是公尺 |
| `ADIS16470_IMU()` / `getAngle()` / `getRate()` / `reset()` | 皆存在；getAngle 回傳 yaw | 相同；實機注意：正負依安裝軸向，校準需靜止 |
| `Timer` | `Timer()`、`start/stop/reset/restart/get/hasElapsed(double)`、靜態 `getFPGATimestamp()` 皆存在 | 相同 |
| `drive.DifferentialDrive(MotorController,MotorController)` | 存在；SparkMax 實作 MotorController 可直接傳入；`arcadeDrive(double,double)`、`tankDrive`、`stopMotor` 存在，zRotation 正值逆時針 | 相同；實機注意：**不自動反轉右側**，需自行 setInverted/config |
| `smartdashboard.SmartDashboard.putNumber/putBoolean` | 存在（回傳 boolean） | 相同 |
| `SmartDashboard.getNumber(key)` | **不存在**，真 API 只有 `getNumber(String, double)`；getBoolean/getString 同理需預設值 | **差異**（見下） |

### edu.wpi.first.wpilibj2.command

| 類別/方法 | 真 API | 判定 |
|---|---|---|
| `SubsystemBase` | abstract，`periodic()` 為 Subsystem 介面 default 方法可 override；建構子自動註冊 | 相同 |
| `Command` | abstract；`initialize/execute/end(boolean)/isFinished/addRequirements/schedule/cancel/withTimeout(double)` 存在 | 相同 |
| `CommandScheduler.getInstance().run()/schedule(cmd)` | 存在 | 相同 |
| `Commands` | `none/idle/run/runOnce/startEnd/runEnd/sequence/parallel/race/deadline/waitSeconds/waitUntil/print` 皆存在 | 相同 |
| `button.Trigger(BooleanSupplier)` | 存在；`onTrue/onFalse/whileTrue/whileFalse/toggleOnTrue/and/or/negate/debounce` 存在 | 相同 |
| `button.CommandXboxController(int)` | 存在；`a()/b()/x()/y()/leftBumper()/rightBumper()/leftTrigger()/rightTrigger()` 回傳 Trigger；`getLeftY/getRightX/...` 直接可讀 | 相同 |
| `Subsystem.setDefaultCommand(Command)` | 介面 default 方法，SubsystemBase 子類可直接呼叫 | 相同 |

### edu.wpi.first.math / networktables

| 類別/方法 | 真 API | 判定 |
|---|---|---|
| `math.controller.PIDController(double,double,double)` | 存在；`calculate(measurement,setpoint)`、`calculate(measurement)`、`atSetpoint/setTolerance/enableContinuousInput/reset/setSetpoint` 皆存在 | 相同 |
| `math.MathUtil.clamp/applyDeadband` | 存在（double 版） | 相同 |
| `networktables.NetworkTableInstance.getDefault().getTable("limelight")` | 存在 | 相同；實機注意：Limelight 改名需同步 |
| `NetworkTable.getEntry("tx")` | 存在 | 相同 |
| `NetworkTableEntry.getDouble()` | **不存在**，只有 `getDouble(double 預設值)`；getBoolean/getString 同理 | **差異**（見下） |
| `NetworkTableEntry.setDouble(double)` | 存在 | 相同 |

### com.revrobotics（REVLib 2026.0.5）

| 類別/方法 | 真 API | 判定 |
|---|---|---|
| `spark.SparkMax(int)` | **不存在**，只有 `SparkMax(int, SparkLowLevel.MotorType)` | **差異**（見下） |
| `spark.SparkLowLevel.MotorType` | enum `kBrushed/kBrushless`，import 路徑 `com.revrobotics.spark.SparkLowLevel.MotorType` | 相同 |
| `SparkMax.set(double)/setVoltage(double)/get()/stopMotor()/disable()` | 存在（繼承 SparkBase） | 相同 |
| `SparkMax.setInverted(boolean)` | 存在但 **deprecated**（2026.0.5 編譯警告）；建議 `SparkMaxConfig.inverted(boolean)` + `configure(config, ResetMode, PersistMode)` | 差異（警告級，仍可編譯） |
| `SparkMax.getEncoder()` → `com.revrobotics.RelativeEncoder` | 存在；`getPosition()`（馬達轉數）、`getVelocity()`（**RPM**）、`setPosition(double)` | 相同；實機注意：單位需乘齒比換算 |
| `SparkMax.configure(...)` | 存在，參數為 `SparkBaseConfig` + ResetMode/PersistMode | stub 未涵蓋；實機設定電流限制/idle mode 需用，課程可不教但匯出 README 已提示 |

## 差異與修正建議（給 harness 實作，未自行改 harness）

1. **`SmartDashboard.getNumber` 必須兩參數**：SPEC 寫
   `SmartDashboard.getNumber("TargetDistance")`，真 API 無此多載。
   建議：stub 只提供 `getNumber(String, double)`（及 getBoolean/getString
   兩參數版），starters/課程文件一律寫 `getNumber("TargetRpm", 0.0)`；
   情境注入仍以 putNumber 預先寫入，學員讀到的值不變。
2. **`NetworkTableEntry.getDouble/getBoolean` 必須帶預設值**：Limelight
   讀法寫 `getEntry("tx").getDouble(0.0)`、`getEntry("tv").getDouble(0.0)`。
   stub 只提供帶預設值版本。
3. **`SparkMax` 建構子必須帶 MotorType**：SPEC 硬體 ID 簡寫 `SparkMax(1)`
   只是 ID 說明；starters 應寫 `new SparkMax(1, MotorType.kBrushless)`，
   stub 建構子簽名比照 `(int, MotorType)`，不要提供單參數版。
4. **`setInverted` 已 deprecated**（仍可編譯）：stub 可保留
   `setInverted(boolean)` 供課程使用（行為對應真機反轉），但課程文件/
   匯出 README 應註明實機建議改 SparkMaxConfig；或 stub 一併提供
   `configure` 的簡化版。至少不要讓學員以為 DifferentialDrive 會自動反轉右側。
5. **RelativeEncoder 單位**：stub 若模擬 `getVelocity()`，單位應比照真
   REVLib 用 RPM、`getPosition()` 用馬達轉數，否則學員換算邏輯上實機全錯。
6. **wpiunits 依賴**：任何對真 jar 的編譯（CI/相容檢查）classpath 需含
   wpiunits-java，否則 setVoltage/withTimeout 編不過（錯誤訊息不直觀）。

## 實機仍需調整項目（摘要，完整版在匯出 README-實機調整.md）

CAN ID 與馬達型號（kBrushless/kBrushed、是否 CTRE）、右側反轉與電流限制、
Encoder 通道/方向/distancePerPulse、DigitalInput 通道與極性、陀螺儀型號與
安裝軸向、Limelight 表名/pipeline/距離校準、PID 與前饋重新調校、
Gradle wrapper 產生、隊號與 roboRIO 映像、部署與首次 Enable 安全流程。
