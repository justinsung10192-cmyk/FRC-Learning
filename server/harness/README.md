# FRC 行為模擬 harness

學員寫 WPILib 2026 風格真 Java（`SubsystemBase` 子系統，單一 `.java` 檔，
`package frc.robot.subsystems;`），伺服器端真編譯（`javax.tools`）執行，
以行為斷言（容差）判題，不比對程式碼。契約見 `../SPEC.md`。

> 誠實標示：這裡的 WPILib/REV 類別是 **harness stub**，不是真 WPILib。
> 簽名與方向慣例貼近 WPILib 2026，目的是讓學員程式能匯出進真專案微調，
> 不是讓 stub 與真函式庫完全等價。差異清單見下方。

## 快速開始

```bash
./build.sh            # javac 打包 harness.jar（JAVA_HOME 可覆寫 JDK 路徑）
java -jar harness.jar run --lesson wpilib-2 --code starters/wpilib-2.java
./run-tests.sh        # 15 課 × reference/alt/wrong + starter 編譯檢查
```

CLI 輸出 stdout 單行 JSON：
`{ok, passed, message, metrics, assertions:[{name,passed,detail}], trajectory, dashboard, log, compileError?}`。
編譯錯誤 `ok=false` + `compileError`（含行號）；學員程式例外 `ok=false` + `log` 堆疊摘要；
軌跡每 tick（20ms）一幀，上限 2500 幀（最長課 45 秒 = 2250 幀）。
學員 `System.out.println` 會進 `log`（上限 200 行）。

## 架構

```
src/
  harness/
    Main.java        CLI：編譯學員程式、執行情境、輸出 JSON（逾時/輸出上限保護）
    Scenarios.java   課 6-20 情境：物理、流程、行為斷言（移植自 src/lib/robot-sim.ts）
    SimWorld.java    stub 裝置與情境之間的共享狀態（馬達/感測/搖桿/dashboard/NT）
  edu/wpi/first/...  WPILib stub（wpilibj、wpilibj2.command、math、networktables）
  com/revrobotics/   REV SparkMax / RelativeEncoder stub
starters/<lessonId>.java        每課骨架（單一來源，前端由腳本產生 TS）
tests/<lessonId>/{reference,wrong,alt}.java
build.sh / run-tests.sh
```

執行流程：情境 `init()` 注入目標值 → 實例化學員子系統（建構子註冊到
CommandScheduler）→ 每 tick：情境 `sense()` 寫感測狀態 → `CommandScheduler.run()`
（Trigger 輪詢 → 子系統 `periodic()` → 已排程指令 execute/isFinished/end →
default command）→ 情境 `step()` 讀馬達輸出步進物理 → 記錄軌跡幀。
判定 = 斷言清單全過才 `passed`；斷言門檻等效舊 calculate 版驗收。

### 硬體約定（starter 固定，實機可改）

| 裝置 | ID | 說明 |
|---|---|---|
| 左底盤 SparkMax | CAN 1 | 正輸出向前 |
| 右底盤 SparkMax | CAN 2 | 右側齒輪箱鏡像：電氣正輸出 = 右輪向後。DifferentialDrive 不自動反轉，starter 建構子已 `rightMotor.setInverted(true)`（REVLib 2026 deprecated 但可編譯，真機建議 SparkMaxConfig）；學員若拿掉反轉，車真的會原地轉、判定不通過 |
| intake SparkMax | CAN 3 | > 0.3 視為開啟吸入 |
| indexer SparkMax | CAN 4 | > 0.3 視為推進；射球課兼 feed 送球 |
| flywheel SparkMax | CAN 5 | `setVoltage` 或 `set`（×12V）；編碼器 `getVelocity()` = RPM |
| XboxController | port 0 | A=吸球鈕、B=射球鈕（課 19/20） |
| Encoder | DIO 0,1 | 底盤編碼器，2048 tick/轉、輪徑 0.1524m、齒輪比 8.45 |
| DigitalInput | 0/1/2 | 0=sensorA、1=hasBall/hasBallAtIntake、2=incoming（依課） |

情境注入：目標值走 `SmartDashboard.getNumber("TargetDistance"/"TargetRpm"/...)`，
Limelight 走 `NetworkTableInstance.getDefault().getTable("limelight").getEntry("tx"/"ty"/"tv")`，
球感測走 `DigitalInput.get()`，搖桿/按鈕走 XboxController stub。
情境每 tick 覆寫注入值，學員改寫 dashboard 目標值不會影響判題。

### 方向慣例（照真 WPILib，與舊 calculate 版不同處）

- `ADIS16470_IMU.getAngle()`：逆時針為正。課 9 起始 170°、目標 -170°，最短逆時針 20°
  （舊版順時針正：起始 -170、目標 170）。
- `DifferentialDrive.arcadeDrive(xSpeed, zRotation)`：zRotation 正值逆時針（向左）。
  兩參數版本照真 WPILib 預設 `squareInputs=true`；三參數可傳 `false`。
- Xbox `getLeftY()` 上推為負值；`getRightX()` 右推正值。
  課 7 混控：`arcadeDrive(-getLeftY(), -getRightX(), false)`。
- Limelight `tx` 正值目標在右邊（與真 Limelight 相同）；瞄準向右轉 zRotation 給負值。
- Dashboard `HeadingError`（課 18/20）：正值目標在左邊（逆時針），與 zRotation 同號
  （舊版正值在右邊）。
- 內部座標 x 向東、y 向北、heading 逆時針正（舊版 y 向南/順時針正，情境內取負換算，
  路徑點 y 座標因此與舊版反號）。

### 15 課對照

| 課 | lessonId | 類別 | 主題 |
|---|---|---|---|
| 6 | wpilib-2 | DriveSubsystem | 馬達控制器直行 3m |
| 7 | wpilib-3 | DriveSubsystem | 搖桿 Arcade Drive 路徑點 |
| 8 | sensors-1 | DriveSubsystem | 編碼器 tick 換算 2.5m |
| 9 | sensors-3 | DriveSubsystem | 陀螺儀最短路徑轉向 |
| 10 | sensors-2 | DriveSubsystem | 位置 PID + 斜坡擾動 |
| 11 | ir-3 | RobotProgram | intake 吸球 |
| 12 | command-1 | IntakeSubsystem | 輸送計數存滿停 |
| 13 | command-2 | IntakeSubsystem | 機構協調不卡球 |
| 14 | ir-1 | ShooterSubsystem | 飛輪前饋+回授 |
| 15 | command-3 | ShooterSubsystem | 到速 feed 射 3 球 |
| 16 | sensors-4 | RobotProgram | Limelight 瞄準射球 |
| 17 | ir-2 | RobotProgram | 依距離算轉速 |
| 18 | wpilib-1 | RobotProgram | 15 秒自動 |
| 19 | git-2 | RobotProgram | 按鈕一鍵序列 |
| 20 | ir-4 | RobotProgram | 完整比賽 |

每課 `tests/` 三份：reference（通過）、wrong（典型錯誤，不通過）、
alt（不同增益/結構的正確寫法，通過；含 PIDController、tankDrive、
Trigger 綁定、set() 代替 setVoltage 等變化），證明不要求跟答案一樣。

## 與真 WPILib / REV 的差異（誠實標示）

1. **stub 非真函式庫**：只有課程用到的 API 子集。沒有 HAL、CAN 匯流排、
   馬達控制器設定（`SparkMaxConfig`/`configure`、電流限制、idle mode）、
   閉迴路控制（`SparkClosedLoopController`）、跟隨模式、SmartDashboard 的
   Sendable/Chooser、NetworkTables 的訂閱/型別系統等。用到未實作 API 會編譯失敗。
2. **陀螺儀角度正規化**：harness `getAngle()` 正規化到 -180..180（教學情境需要）；
   真機 ADIS16470 `getAngle()` 是累計角度、不自動正規化，實機程式應自行
   `MathUtil.inputModulus` 處理。`reset()` 在 harness 直接歸零情境角度。
3. **Timer 時間**：模擬時間（tick × 0.02），`Timer.delay()` 不真的睡眠；
   `getMatchTime()` 回 -1。PIDController 以固定 period 計算，不讀 FPGA 時鐘。
4. **DifferentialDrive**：deadband/平方/正規化照 WPILib 行為簡化實作；
   `curvatureDrive` 為簡化版（非真 WPILib 的曲率公式）；無 watchdog（`feed()` 空操作）。
   與真 WPILib 相同：不自動反轉右側，物理模型右輪鏡像，沒 `setInverted(true)` 就原地轉。
   簽名強制真 API 寫法（WPILib 2026.2.2 真 jar 驗證，見 `../compat/COMPATIBILITY.md`）：
   `SmartDashboard.getNumber(String, double)`、`NetworkTableEntry.getDouble(double)`
   （getBoolean/getString 同理）都必須帶預設值，`SparkMax` 只有 `(int, MotorType)`
   建構子——stub 不提供簡化版，避免學員程式匯出真專案編不過。
5. **Command 框架簡化**：scheduler 每 tick 輪詢 Trigger、periodic、指令
   execute/isFinished/end、需求衝突取消、default command，行為要點正確；
   但沒有 `Command` 的 composition 裝飾器全集（`onlyWhile`、`raceWith` 等）、
   `Subsystem` 的 `register()`/週期偏移、按鈕的 `debounce`、指令中斷行為
   （`InterruptionBehavior`）等。`Commands.sequence/parallel` 為簡化實作。
6. **馬達物理是教學模型**：一階慣性、固定偏差、飛輪穩態 `voltage*473-90` 等，
   沿用舊版課程參數，不是真 NEO/SparkMax 電氣模型；電池電壓固定 12V，
   無電流/溫度/ brownout。`getAppliedOutput()`/`getBusVoltage()` 為近似值。
7. **編碼器**：底盤 Encoder 的 tick 由情境位置換算（無量化噪聲/方向接線錯誤）；
   SparkMax RelativeEncoder 位置/速度由情境寫入。`setPosition` 以 offset 模擬。
8. **感測注入是模擬捷徑**：`BallDistance`、`Distance`、`HeadingError`、
   `WaypointIndex`、`BallsStored` 等 SmartDashboard 值在真機器人上不存在
   （或需自己算），是情境為了教學流程注入的狀態；匯出實機時要換成真感測/狀態機。
9. **indexer 兼 feed**：射球課以 indexer 馬達（CAN 4）> 0.3 代表送球，
   真機器人通常是獨立 feed 機構或同一 indexer，依隊伍設計調整。
10. **執行保護非沙箱**：CLI 有牆鐘逾時（15 秒）、code 長度與 log 上限、
    禁止 import harness 內部類別，但學員程式仍在同 JVM 執行
    （可存取檔案系統/網路）。伺服器端必須以容器隔離 + 資源上限執行（見 SPEC），
    不可直接把 CLI 暴露給不可信輸入。

## 如何新增情境

1. 在 `Scenarios.java` 新增 `Base` 子類別：`init()` 注入 dashboard 目標、
   `sense()` 每 tick 寫感測（`SimWorld.setDigital/setEncoder`、xbox 軸/按鈕、
   `limelight(tx,ty)`、`senseEncoder/senseFlywheel`）、`step()` 讀馬達
   （`leftPower()/intakeOn()/indexerOn()/flywheelVoltage()/turnZ()`）步進物理，
   以 `finish(passed, message)` 結束；`frame()` 回軌跡幀；
   `result()` 組斷言清單（門檻帶容差、detail 繁中附實際數值）。
2. 在 `Scenarios.create()` 與 `LESSON_IDS` 註冊 lessonId。
3. 新增 `starters/<lessonId>.java`（骨架+TODO+繁中 API 說明，不給答案）與
   `tests/<lessonId>/{reference,wrong,alt}.java`。
4. 把 lessonId 加進 `run-tests.sh` 的 `LESSONS`，跑 `./run-tests.sh`
   確認 reference/alt 通過、wrong 不通過、starter 可編譯。
5. 斷言要與驗收等效：不要加比通過門檻更嚴的斷言（例如總分達標制不要再要求
   每一子項滿分），否則行為正確但未滿分的程式會被誤判。
