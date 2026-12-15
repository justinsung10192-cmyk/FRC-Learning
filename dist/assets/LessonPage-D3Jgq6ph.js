import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{Ct as t,Dt as n,_t as r,bt as i,ht as a,rn as o,sn as s,yt as c}from"./index-0nqlohb5.js";import{a as l,r as u,t as d}from"./robot-course-BCKwSF7O.js";import{n as f,r as p,t as m}from"./wpilib-export-OrlBfO7I.js";import{a as h,i as g,r as _,t as v}from"./robot-code-api-CTsOIY03.js";import{a as y,i as b,n as x,o as S,r as C,s as w,t as T}from"./code-draft-NjQkYNXo.js";var E=e(s(),1),D={"wpilib-2":`package frc.robot.subsystems;

// 課 6：馬達控制器——直行到 SmartDashboard 的 TargetDistance（3 公尺），
// 停在 ±0.15 公尺內並穩定停下（限時 10 秒）。衝出練習區（>5m 或倒退 >1m）失敗。
// API：encoder.getDistance() 已走公尺、encoder.getRate() 速度 m/s、
//      SmartDashboard.getNumber("TargetDistance", 3) 目標距離、
//      leftMotor.set(power) / rightMotor.set(power)（-1~1，正值向前，1 約穩態 3 m/s）
// 馬達有慣性：power 歸零後還會滑行；左右馬達有約 ±0.5% 小偏差。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.Encoder;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final Encoder encoder = new Encoder(0, 1);

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
    // 編碼器已換算成公尺：getDistance() = 前進距離(m)，getRate() = 速度(m/s)
    encoder.setDistancePerPulse(Math.PI * 0.1524 / (2048 * 8.45));
  }

  @Override
  public void periodic() {
    // TODO 1：誤差 = 目標距離 - encoder.getDistance()
    // TODO 2：依誤差決定 power（越接近目標越小），並考慮 encoder.getRate() 與慣性滑行
    // TODO 3：power 夾在 -1~1（MathUtil.clamp），左右馬達給相同輸出
  }
}
`,"wpilib-3":`package frc.robot.subsystems;

// 課 7：搖桿與 Arcade Drive——模擬駕駛推搖桿依序前往 3 個路徑點，你寫混控。
// 真 WPILib 慣例（與舊版不同，務必注意）：
//   controller.getLeftY() 上推為「負值」，前進量 = -getLeftY()
//   controller.getRightX() 右推為正值
//   drive.arcadeDrive(xSpeed, zRotation, squareInputs)：zRotation 正值 = 逆時針（向左轉），
//     所以想向右轉要給負值。兩參數版本預設 squareInputs=true。
// 搖桿有約 ±0.04 小抖動，記得死區（MathUtil.applyDeadband）。限時 25 秒。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.XboxController;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final XboxController controller = new XboxController(0);

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：讀搖桿：前進量 = -controller.getLeftY()，右轉量 = controller.getRightX()
    // TODO 2：死區——絕對值小於約 0.05 視為 0（MathUtil.applyDeadband）
    // TODO 3：呼叫 drive.arcadeDrive(前進量, zRotation, false)，想清楚 zRotation 符號
  }
}
`,"sensors-1":`package frc.robot.subsystems;

// 課 8：編碼器——只用 encoder tick 數控制，開到 TargetDistance（2.5 公尺），
// 停在 ±0.05 公尺內並穩定停下（限時 12 秒）。
// API：encoder.get() 累計 tick（向前為正）；常數：2048 tick/馬達轉、
//      輪徑 0.1524 m（6 吋）、齒輪比 8.45（馬達轉 8.45 圈輪子轉 1 圈）。
//      輪子一圈走 Math.PI * 0.1524 公尺。
// 輸出：leftMotor.set(power) / rightMotor.set(power)（正值向前，有慣性滑行）。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.Encoder;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final Encoder encoder = new Encoder(0, 1);

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：把 encoder.get() 的 tick 換算成已走公尺數（注意齒輪比！）
    // TODO 2：誤差 = SmartDashboard.getNumber("TargetDistance", 2.5) - 已走距離
    // TODO 3：依誤差給 power（越接近越小），夾在 -1~1 後輸出到左右馬達
  }
}
`,"sensors-3":`package frc.robot.subsystems;

// 課 9：陀螺儀——起始角度 170 度，轉到 TargetAngle（-170 度）±2 度並穩定 0.5 秒（限時 10 秒）。
// 真 WPILib 慣例：gyro.getAngle() 逆時針為正，範圍 -180~180（轉過 180 會跳到 -180）。
// drive.arcadeDrive(0, zRotation, false)：zRotation 正值逆時針（向左轉），1 約 120 度/秒，有慣性。
// 關鍵：誤差 = 目標 - 目前角度 可能算出 -340 度，但最短路徑其實是逆時針 20 度；
//       誤差要先正規化到 -180~180。總轉角超過 60 度（繞遠路）直接失敗。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.ADIS16470_IMU;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final ADIS16470_IMU gyro = new ADIS16470_IMU();

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：誤差 error = SmartDashboard.getNumber("TargetAngle", -170) - gyro.getAngle()
    // TODO 2：把 error 正規化到 -180~180（while 迴圈加減 360，或 MathUtil.inputModulus）
    // TODO 3：zRotation 依 error 比例計算（error 正值 = 要逆時針轉），夾在 -1~1 後 arcadeDrive
  }
}
`,"sensors-2":`package frc.robot.subsystems;

// 課 10：PID 入門——開到 TargetDistance（4 公尺），停在 ±0.03 公尺內穩定 0.5 秒，
// 過衝不得超過 0.3 公尺（限時 12 秒）。地面是斜坡：power=0 時會以約 0.25 m/s 向後滑，
// 純 P 會有約 0.1m 穩態誤差，必須用 I 項消除；D 項（用速度）抑制過衝。
// API：encoder.getDistance() 位置 m、encoder.getRate() 速度 m/s；
//      也可用 edu.wpi.first.math.controller.PIDController。periodic 每 20ms 呼叫一次。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.wpilibj.Encoder;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final Encoder encoder = new Encoder(0, 1);
  private double integral = 0;

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
    encoder.setDistancePerPulse(Math.PI * 0.1524 / (2048 * 8.45));
  }

  @Override
  public void periodic() {
    // TODO 1：誤差 error = 目標 - encoder.getDistance()；integral 累加 error * 0.02 並夾住防 windup
    // TODO 2：power = Kp*error + Ki*integral - Kd*encoder.getRate()
    // TODO 3：power 夾在 -1~1 後輸出到左右馬達（或 drive.arcadeDrive(power, 0, false)）
  }
}
`,"ir-3":`package frc.robot.subsystems;

// 課 11：進球機構——開向場上的球並用 intake 吸入 1 顆（hasBallSensor 變 true），限時 15 秒。
// API：SmartDashboard.getNumber("BallDistance", 0) 球在車頭前方幾公尺（起始 2.2）；
//      hasBallSensor.get() 是否已吸到球；intakeMotor.set(power) > 0.3 視為開啟吸入；
//      drive.arcadeDrive(xSpeed, 0, false) 前進（1 約穩態 3 m/s，有慣性）。
// intake 沒開就撞上球，球會被車頭推著走；把球推出 5.5m 直接失敗。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.DigitalInput;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final DigitalInput hasBallSensor = new DigitalInput(1);

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：drive 依 BallDistance 決定（越接近球越慢，避免推走球）
    // TODO 2：intake 要在接近球之前就開啟（> 0.3 才吸得進去，吸入範圍球距 0.65m 內）
    // TODO 3：輸出都夾在 -1~1
  }
}
`,"command-1":`package frc.robot.subsystems;

// 課 12：輸送帶與計數——球陸續到進球口排隊：intake 吸入、indexer 把球推進儲存槽，
// 存滿 5 顆後自動停下 intake 並維持 4 秒（限時 30 秒）。存滿還吸入造成溢出直接失敗。
// API：sensorA.get() 輸送帶入口有球等待推進；incomingSensor.get() 進球口有球排隊；
//      SmartDashboard.getNumber("BallsStored", 0) 已存球數（0~5）；
//      intakeMotor/indexerMotor.set(power)，> 0.3 視為開啟。
// 流程：intake 開約 0.4 秒球進 sensorA 位置；indexer 開約 0.6 秒球進儲存槽。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.DigitalInput;

public class IntakeSubsystem extends SubsystemBase {
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final DigitalInput sensorA = new DigitalInput(0);
  private final DigitalInput incomingSensor = new DigitalInput(2);

  @Override
  public void periodic() {
    // TODO 1：sensorA 有球時，indexer 開啟把球推進儲存槽
    // TODO 2：未存滿（BallsStored < 5）時 intake 開啟吸球
    // TODO 3：存滿 5 顆後 intake 必須停下，否則下一顆進來就溢出
  }
}
`,"command-2":`package frc.robot.subsystems;

// 課 13：機構協調——連續進 5 顆球不卡球（限時 40 秒）。
// API：hasBallAtIntakeSensor.get() 球已吸到 intake 定位等待輸送；
//      sensorA.get() 儲存槽入口光電門（球被 indexer 送入時短暫為 true）；
//      SmartDashboard.getNumber("BallsStored", 0) 已存球數。
// 流程：intake 開約 0.4 秒球到定位；indexer 開約 0.8 秒球通過 sensorA 進儲存槽。
// 卡球判定：球在 intake 定位停超過 2 秒且 indexer 未開啟，球卡死失敗。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.DigitalInput;

public class IntakeSubsystem extends SubsystemBase {
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final DigitalInput sensorA = new DigitalInput(0);
  private final DigitalInput hasBallAtIntakeSensor = new DigitalInput(1);

  @Override
  public void periodic() {
    // TODO 1：hasBallAtIntake 為 true 時，哪個機構要動、哪個要停？
    // TODO 2：intake 沒球且未存滿時，開 intake 吸下一顆
    // TODO 3：注意卡球判定——等 sensorA 亮才開 indexer 會永遠等不到
  }
}
`,"ir-1":`package frc.robot.subsystems;

// 課 14：飛輪 PID + 前饋——把飛輪控制到 TargetRpm（3500 RPM），停在 ±50 內穩定 1 秒（限時 15 秒）。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ShooterSubsystem extends SubsystemBase {
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private double integral = 0;

  @Override
  public void periodic() {
    // TODO 1：讀 targetRpm = SmartDashboard.getNumber("TargetRpm", 3500) 與目前轉速
    // TODO 2：前饋項 targetRpm / 473 + 回授項（誤差乘小係數，可再加 integral）
    // TODO 3：電壓夾在 0~12 後 flywheelMotor.setVoltage(v)
  }
}
`,"command-3":`package frc.robot.subsystems;

// 課 15：射球序列——飛輪到速（TargetRpm 3500 附近）才送球，3 球全進（限時 25 秒）。
// indexerMotor.set(power) > 0.3 視為 feed 送球（保持開啟會每 0.5 秒連續送一球）；
// 射出瞬間轉速誤差超過 ±100 RPM 就打偏；每射一球飛輪掉速約 450 RPM，要等重新到速。
// SmartDashboard.getNumber("BallsRemaining", 0) 剩球數。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ShooterSubsystem extends SubsystemBase {
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);

  @Override
  public void periodic() {
    // TODO 1：voltage 用課 14 的前饋 + 回授控制飛輪到 TargetRpm
    // TODO 2：indexer（feed）只在轉速誤差夠小時開啟，否則停下等轉速回復
    // TODO 3：射完一球轉速會掉約 450 RPM，不要連續 feed
  }
}
`,"sensors-4":`package frc.robot.subsystems;

// 課 16：Limelight 瞄準——把 tx 對準到 |tx| < 1 度、飛輪到速 TargetRpm（3500）後才 feed，
// 2 球全進（限時 25 秒）。沒對準或沒到速就射會打偏。
// API：limelight.getEntry("tx").getDouble(0) 水平偏移角（正值目標在右邊，起始 +14）；
//      getEntry("ty") 垂直角（本課固定 6.2）、getEntry("tv") 是否看到目標。
// 真 WPILib 慣例：drive.arcadeDrive(0, zRotation, false) 的 zRotation 正值逆時針（向左），
//      tx 正值（目標在右邊）要向右轉，所以 zRotation 要給負值。1 約 90 度/秒，有慣性。
// indexerMotor > 0.3 為 feed；每射一球飛輪掉速約 450 RPM。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.networktables.NetworkTableInstance;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：讀 tx，zRotation 依 tx 比例計算（注意符號！），夾在 -1~1 後 arcadeDrive
    // TODO 2：voltage 用課 14 的前饋 + 回授把飛輪控制到 TargetRpm
    // TODO 3：indexer（feed）只在 |tx| 夠小且轉速誤差夠小時開啟
  }
}
`,"ir-2":`package frc.robot.subsystems;

// 課 17：距離與角度計算——三個距離依序出現（2.0、3.5、5.0 公尺），各射 1 球全進（限時 40 秒）。
// SmartDashboard.getNumber("DistanceM", 0) 目前距離；目標轉速公式 targetRpm = 2200 + 400 * distanceM
// （2.0m→3000、3.5m→3600、5.0m→4200 RPM）。射進一球後距離與 tx 會重置到下一段。
// limelight tx 正值目標在右邊；arcadeDrive 的 zRotation 正值向左，瞄準符號想清楚。
// 命中：射出瞬間 |tx| < 1 度且轉速誤差 ≤ 100 RPM；每距離只有 1 球，打偏直接失敗。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.networktables.NetworkTableInstance;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：每 tick 由 DistanceM 重算 targetRpm（距離會變！）
    // TODO 2：zRotation 依 tx 比例瞄準；voltage 前饋 + 回授控制到 targetRpm
    // TODO 3：indexer（feed）只在 |tx| 夠小且轉速接近 targetRpm 時開啟
  }
}
`,"wpilib-1":`package frc.robot.subsystems;

// 課 18：自動模式 15 秒——開出起始區（+5）→ 射 3 球（每球 +4）→ 開到球堆撿 2 球（每球 +2 練習計分），
// 總分達標 19 / 21。SmartDashboard：WaypointIndex 目前階段（模擬自動推進）、
// Distance 到目標點距離 m、HeadingError 夾角（正值目標在左邊/逆時針，與 arcadeDrive zRotation 同號）、
// BallsStored 車上球數、TargetRpm 飛輪目標 3500。
// 階段：0 開向路徑點（進 0.35m 內 +5）；1 原地射球（到速才 feed，indexer > 0.3 送球）；
//       2 開向球堆撿球（0.65m 內且 intake > 0.3，每 0.5 秒撿 1 球）；3 完成。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：階段 0/2 開車：throttle 依 Distance、zRotation 依 HeadingError（夾角大先減速轉向）
    // TODO 2：階段 1 停車射球：voltage 控制飛輪、到速才開 indexer feed
    // TODO 3：階段 2 記得開 intake；飛輪可以全程預轉省時間
  }
}
`,"git-2":`package frc.robot.subsystems;

// 課 19：按鈕綁定一鍵序列——駕駛按一下 A 鈕（吸球）機器人自動吸球；再按一下 B 鈕（射球）
// 自動瞄準（|tx| < 1 度）+ 飛輪到速後射進 1 球（限時 40 秒）。按鈕只按 0.5 秒，序列要自己 latch。
// API：controller.getAButton() / getBButton()（也可改用 CommandXboxController 的 Trigger 綁定，
//      見 import）；hasBallSensor.get() 是否吸到球；limelight tx 正值目標在右邊（起始 +13）；
//      arcadeDrive zRotation 正值向左，瞄準符號想清楚。
// 吸球：intake 與 indexer 同時開啟累計 1 秒吸到球（只開一個吸不到）。
// 注意：indexer 在射球時兼 feed 送球——吸到球後要停下 indexer，等瞄準到速再開，否則會立刻射偏。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.wpilibj.DigitalInput;
import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.Commands;
import edu.wpi.first.wpilibj2.command.button.CommandXboxController;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final XboxController controller = new XboxController(0);
  private final DigitalInput hasBallSensor = new DigitalInput(1);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");
  private int state = 0;

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：A 鈕被按時把 state 切到吸球序列；吸球中 intake 與 indexer 都要開
    // TODO 2：hasBall 後等 B 鈕，再把 state 切到射球序列（期間所有機構停下）
    // TODO 3：射球序列瞄準 tx、控制飛輪，|tx| 小且到速才開 indexer feed
  }
}
`,"ir-4":`package frc.robot.subsystems;

// 課 20：完整比賽——自動 15 秒（開出起始區 +5、射 3 球每球 +4、撿 2 球不計分）接手動
// （按 B 射球鈕一鍵瞄準射 2 球、再撿 2 球、再射 2 球，手動每球 +2），總分達標 21 / 25（限時 45 秒）。
// SmartDashboard：Phase（0 自動/1 手動）、WaypointIndex 階段、Distance/HeadingError（正值目標在左邊）、
// BallsStored、TargetRpm。limelight tx 正值目標在右邊；arcadeDrive zRotation 正值向左。
// 階段：0 開出起始區 → 1 自動射 3 球（tx 起始 +7）→ 2 撿 2 球（intake+indexer 都開）
//       → 3 手動射球（等 B 鈕觸發，tx -11）→ 4 再撿 2 球 → 5 手動再射（tx +10）→ 6 完成。
// 自動 15 秒一到未做完直接跳階段 3，沒拿到的分數補不回來。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.wpilibj.XboxController;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final XboxController controller = new XboxController(0);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");
  private boolean shootLatch = false;
  private double lastWaypoint = -1;

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    // TODO 1：開車段（階段 0、2、4）：throttle 依 Distance、zRotation 依 HeadingError，
    //         撿球段同時開 intake 與 indexer
    // TODO 2：射球段（1、3、5）：瞄準 tx、控制飛輪，|tx| 小且到速才開 indexer feed
    // TODO 3：手動射球段要等 B 鈕觸發後才射（shootLatch，換段時重置）
  }
}
`},O=.02,k=Math.PI*.1524/17305.6;function A(e,t){return Error((t?`第 `+t+` 行：`:``)+e+`。伺服器模式（真編譯）可執行完整 Java；備援模式只支援 starter 形狀的子集。`)}function j(e,t){return e.slice(0,Math.max(0,t)).split(`
`).length}var M=[`com.revrobotics.`,`edu.wpi.first.math.`,`edu.wpi.first.networktables.`,`edu.wpi.first.wpilibj.`,`edu.wpi.first.wpilibj2.`],N=new Set(`window.document.fetch.eval.Function.constructor.prototype.__proto__.globalThis.localStorage.sessionStorage.XMLHttpRequest.WebSocket.Worker.postMessage.importScripts.navigator.alert.prompt.require.process.setTimeout.setInterval.Reflect.Proxy.Object.Array.Promise.Symbol.BigInt.JSON.console.delete.yield.async.await.debugger.arguments.caller.callee.harness.SimWorld.Scenarios`.split(`.`)),P=[`double`,`float`,`int`,`long`,`short`,`byte`,`boolean`,`char`,`var`],F=[`SparkMax`,`DifferentialDrive`,`XboxController`,`CommandXboxController`,`DigitalInput`,`Encoder`,`ADIS16470_IMU`,`Timer`,`PIDController`,`NetworkTable`,`NetworkTableEntry`,`NetworkTableInstance`,`Trigger`,`Command`,`SubsystemBase`,`MotorType`,`String`],I=new Set([...F,`SmartDashboard`,`MathUtil`,`Commands`,`CommandScheduler`,`SparkLowLevel`,`Math`,`System`,`Double`,`Integer`,`Boolean`,`Long`,`Float`,`Character`,`Number`,`RuntimeException`,`IllegalArgumentException`,`IllegalStateException`,`Exception`,`Throwable`,`Override`,`Deprecated`,`SuppressWarnings`]),L=new Set(`set.setVoltage.get.getEncoder.getVelocity.getPosition.setPosition.setPositionConversionFactor.setVelocityConversionFactor.getPositionConversionFactor.getVelocityConversionFactor.getDeviceId.getMotorType.getAppliedOutput.getBusVoltage.setInverted.getInverted.stopMotor.disable.kBrushless.kBrushed.MotorType.arcadeDrive.tankDrive.curvatureDrive.setDeadband.setMaxOutput.feed.getPort.getLeftX.getLeftY.getRightX.getRightY.getLeftTriggerAxis.getRightTriggerAxis.getRawAxis.getRawButton.getAButton.getBButton.getXButton.getYButton.getLeftBumper.getRightBumper.getBackButton.getStartButton.getLeftStickButton.getRightStickButton.getPOV.setRumble.getHID.a.b.x.y.leftBumper.rightBumper.back.start.leftStick.rightStick.getChannel.getDistance.getRate.getRaw.setDistancePerPulse.getDistancePerPulse.setReverseDirection.getDirection.reset.close.getAngle.getGyroAngleX.getGyroAngleY.getGyroAngleZ.calibrate.putNumber.getNumber.putBoolean.getBoolean.putString.getString.getDefault.getTable.getEntry.getDouble.setDouble.setNumber.setBoolean.setString.exists.getPath.clamp.applyDeadband.inputModulus.angleModulus.isNear.interpolate.calculate.setPID.setP.setI.setD.getP.getI.getD.setSetpoint.getSetpoint.setTolerance.setIntegratorRange.enableContinuousInput.disableContinuousInput.getPositionError.getVelocityError.getAccumulatedError.atSetpoint.getFPGATimestamp.getMatchTime.restart.hasElapsed.advanceIfElapsed.delay.periodic.simulationPeriodic.initialize.execute.end.isFinished.addRequirements.getRequirements.getName.withName.schedule.cancel.isScheduled.until.withTimeout.andThen.onTrue.onFalse.whileTrue.toggleOnTrue.and.or.negate.getAsBoolean.run.runOnce.startEnd.waitSeconds.waitUntil.sequence.parallel.print.none.getInstance.registerSubsystem.registerTrigger.setDefaultCommand.getDefaultCommand.cancelAll.enable.out.err.println.printf.format.valueOf.parseDouble.parseInt.parseBoolean.POSITIVE_INFINITY.NEGATIVE_INFINITY.MAX_VALUE.MIN_VALUE.NaN.PI.E.abs.pow.sqrt.min.max.sin.cos.tan.asin.acos.atan.atan2.floor.ceil.round.signum.sign.exp.log.log10.hypot.random.toRadians.toDegrees.length.isEmpty.isBlank.equals.equalsIgnoreCase.contains.startsWith.endsWith.indexOf.lastIndexOf.charAt.substring.trim.strip.toUpperCase.toLowerCase.toString.replace.split.concat.join`.split(`.`));function R(e){let t=``,n=0;for(;n<e.length;){let r=e[n],i=e[n+1]||``;if(r===`"`||r===`'`){let i=n+1;for(;i<e.length;)if(e[i]===`\\`)i+=2;else if(e[i]===r){i+=1;break}else i+=1;t+=e.slice(n,i),n=i}else if(r===`/`&&i===`/`)for(;n<e.length&&e[n]!==`
`;)t+=` `,n+=1;else if(r===`/`&&i===`*`){for(t+=`  `,n+=2;n<e.length&&(e[n]!==`*`||e[n+1]!==`/`);)t+=e[n]===`
`?`
`:` `,n+=1;n<e.length&&(t+=`  `,n+=2)}else t+=r,n+=1}return t}function z(e){let t=[],n=``,r=0;for(;r<e.length;){let i=e[r];if(i===`"`||i===`'`){let a=r+1;for(;a<e.length;)if(e[a]===`\\`)a+=2;else if(e[a]===i){a+=1;break}else if(e[a]===`
`)break;else a+=1;t.push(e.slice(r,a)),n+=`__STR`+(t.length-1)+`__`,r=a}else n+=i,r+=1}return[n,t]}function B(e,t){let n=0;for(let r=t;r<e.length;r++)if(e[r]===`{`)n+=1;else if(e[r]===`}`&&(--n,n===0))return r;return-1}function V(e,t){let n=[],r=0,i=0,a=0;for(let o=0;o<e.length;o++){let s=e[o];s===`(`?r+=1:s===`)`?--r:s===`{`?i+=1:s===`}`?--i:s===t&&r===0&&i===0&&(n.push(e.slice(a,o)),a=o+1)}return n.push(e.slice(a)),n}var H=new Set([`public`,`private`,`protected`,`static`,`final`,`abstract`,`volatile`,`transient`,`synchronized`,`native`,`strictfp`]);function U(e){return e.replace(/@\w+(?:\s*\([^()]*\))?/g,` `)}function ee(e,t){let n=e.trim();return n?V(n,`,`).map(e=>{let n=U(e).trim();if(n.includes(`<`)||n.includes(`[`))throw A(`參數型別「`+n+`」含泛型或陣列，備援不支援`,t);let r=n.split(/\s+/).filter(e=>e&&e!==`final`);if(r.length<2)throw A(`參數寫法看不懂：「`+n+`」`,t);let i=r[r.length-1];return r.slice(0,-1).join(` `).endsWith(`...`)?`...`+i:i}):[]}function W(e,t,n,r){let i=[],a=0;for(;a<t.length;){for(;a<t.length&&/[\s;]/.test(t[a]);)a+=1;if(t[a]===`@`){let e=t.slice(a).match(/^@\w+(?:\s*\([^()]*\))?/);if(e){a+=e[0].length;continue}}if(a>=t.length)break;let o=a,s=j(r,n+o);if(/^(class|interface|enum|record)\b/.test(t.slice(a)))throw A(`備援不支援巢狀類別/介面/enum，請把輔助類別寫在最外層`,s);let c=a,l=0,u=0,d=-1,f,p=-1;for(;c<t.length;){let e=t[c];if(e===`(`)l+=1;else if(e===`)`)--l;else if(e===`{`&&l===0){let e=t.slice(o,c),n=e.indexOf(`=`),r=e.indexOf(`(`);if(!(n>=0&&(r<0||n<r))&&u===0){d=c;let e=B(t,c);if(e<0)throw A(`大括號沒有配對，少了結尾的 }`,s);f=t.slice(c+1,e),p=e+1;break}u+=1}else if(e===`}`&&l===0){if(--u,u<0)throw A(`多了一個 }，檢查括號配對`,s)}else if(e===`;`&&l===0&&u===0){d=c,p=c+1;break}c+=1}if(d<0)throw A(`類別成員寫法看不懂，檢查分號與大括號`,s);let m=U(t.slice(o,d)).trim();if(a=p,!m)continue;if(m===`static`&&f!==void 0)throw A(`備援不支援 static 初始化區塊`,s);let h=m.indexOf(`(`),g=m.indexOf(`=`);if(h>=0&&(g<0||h<g)&&f!==void 0){let t=m.slice(0,h).trim().split(/\s+/).filter(Boolean),n=t[t.length-1],r=t.filter(e=>H.has(e)),a=t.filter(e=>!H.has(e)),o=`method`,c=`void`;if(a.length===1&&n===e)o=`constructor`,c=e;else if(a.length===2)c=a[0];else throw A(`方法宣告看不懂：「`+m.slice(0,60)+`」`,s);if(c.includes(`<`)||c.includes(`[`))throw A(`回傳型別含泛型或陣列，備援不支援`,s);let l=m.lastIndexOf(`)`),u=ee(m.slice(h+1,l),s);i.push({name:n,kind:o,type:c,params:u,body:f,isStatic:r.includes(`static`)})}else if(f===void 0){if(h>=0&&(g<0||h<g))throw A(`備援不支援 abstract 方法宣告`,s);let e=V(m,`,`),t=``,n=!1;e.forEach((e,r)=>{let a=e.trim(),o=a.indexOf(`=`),c=(o>=0?a.slice(0,o):a).trim(),l=o>=0?a.slice(o+1).trim():void 0,u=c.split(/\s+/).filter(Boolean),d;if(r===0){n=u.filter(e=>H.has(e)).includes(`static`);let e=u.filter(e=>!H.has(e));if(e.length!==2)throw A(`欄位宣告看不懂：「`+m.slice(0,60)+`」`,s);t=e[0].split(`.`).pop()||e[0],d=e[1]}else{if(u.length!==1)throw A(`欄位宣告看不懂：「`+m.slice(0,60)+`」`,s);d=u[0]}if(t.includes(`<`)||t.includes(`[`))throw A(`欄位型別含泛型或陣列，備援不支援`,s);i.push({name:d,kind:`field`,type:t,init:l,params:[],isStatic:n})})}else throw A(`類別成員寫法看不懂：「`+m.slice(0,60)+`」`,s)}return i}function G(e,t){let n=e,r=t.allClasses.map(e=>e.name),i=[...P,...F,...r].sort((e,t)=>t.length-e.length).join(`|`),a=new Set(t.params.map(e=>e.replace(/^\.\.\./,``)));for(let e of n.matchAll(/\(([^()]*)\)\s*->/g))for(let t of V(e[1],`,`)){let e=t.trim().split(/\s+/).filter(Boolean);e.length&&a.add(e[e.length-1])}for(let e of n.matchAll(/(?:^|[=(:,;{]\s*)([A-Za-z_$][\w$]*)\s*->/g))a.add(e[1]);let o=RegExp(`(^|[;{}(,\\n]\\s*)(?:final\\s+)?(?:`+i+`)\\s+([A-Za-z_$][\\w$]*)\\s*(?=[=;,:\\))])`,`g`);for(let e of n.matchAll(o)){a.add(e[2]);let t=n.slice((e.index||0)+e[0].length),r=t.indexOf(`;`);if(r>0)for(let e of V(t.slice(0,r),`,`).slice(1)){let t=e.trim().match(/^([A-Za-z_$][\w$]*)\s*(?==|$)/);t&&a.add(t[1])}}for(let e of n.matchAll(/\bcatch\s*\((?:[^()]*?\s)?([A-Za-z_$][\w$]*)\)/g))a.add(e[1]);if(n=n.replace(/([A-Za-z_$][\w$]*)\s*::\s*([A-Za-z_$][\w$]*)/g,`((...__args) => $1.$2(...__args))`),n=n.replace(/\(([^()]*)\)\s*->/g,(e,t)=>`(`+V(t,`,`).map(e=>{let t=e.trim().split(/\s+/).filter(e=>e&&e!==`final`);return t.length?t[t.length-1]:``}).filter(Boolean).join(`, `)+`) =>`),n=n.replace(/->/g,`=>`),n=n.replace(/\bcatch\s*\([^()]*?\s([A-Za-z_$][\w$]*)\)/g,`catch ($1)`),n=n.replace(o,`$1let $2`),n=n.replace(/\bfor\s*\(\s*let\s+([A-Za-z_$][\w$]*)\s*:/g,`for (let $1 of`),/\bsynchronized\b/.test(n))throw A(`備援不支援 synchronized`,t.line);n=n.replace(RegExp(`\\(\\s*(?:`+i+`)\\s*\\)\\s*(?=[\\w$(\\-!])`,`g`),``),n=n.replace(/\b(\d[\d_]*(?:\.\d[\d_]*)?)[fFdDlL]\b/g,(e,t)=>t.replace(/_/g,``)),n=n.replace(/\b\d[\d_]*\b/g,e=>e.replace(/_/g,``)),n=n.replace(/\bSystem\s*\.\s*(?:out|err)\s*\.\s*println\b/g,`__logLine`),n=n.replace(/\bSystem\s*\.\s*(?:out|err)\s*\.\s*printf\b/g,`__logPrintf`),n=n.replace(/\bSystem\s*\.\s*(?:out|err)\s*\.\s*print\b/g,`__logPrint`),n=n.replace(/\bString\s*\.\s*format\b/g,`__format`),n=n.replace(/\bMath\s*\.\s*signum\b/g,`Math.sign`),n=n.replace(/\.length\s*\(\s*\)/g,`.length`),n=n.replace(/([\w$]+(?:\.[\w$]+)*)\.isEmpty\s*\(\s*\)/g,`($1.length === 0)`),n=n.replace(/([\w$]+(?:\.[\w$]+)*)\.equals\s*\(([^()]*)\)/g,`($1 === $2)`);let s=t.cls.memberMap;n=n.replace(/\b[A-Za-z_$][\w$]*\b/g,(e,r)=>{let i=r-1;for(;i>=0&&/\s/.test(n[i]);)--i;if(i>=0&&n[i]===`.`||a.has(e))return e;let o=s.get(e);if(!o||o.kind===`constructor`)return e;if(o.isStatic)return t.cls.name+`.`+e;if(t.isStatic)throw A(`static 方法裡不能直接用實例欄位/方法「`+e+`」`,t.line);return`this.`+e});let c=new Set;for(let e of t.allClasses){c.add(e.name);for(let t of e.members)c.add(t.name)}for(let e of n.matchAll(/\.([A-Za-z_$][\w$]*)/g))if(!L.has(e[1])&&!c.has(e[1]))throw A(`不支援的 API 或屬性「.`+e[1]+`」——備援只支援 starter 用到的 WPILib/REV 裝置 API 子集`,t.line);for(let e of n.matchAll(/\b[A-Z][\w$]*\b/g)){let i=e[0],o=(e.index||0)-1;for(;o>=0&&/\s/.test(n[o]);)--o;if(!(o>=0&&n[o]===`.`)&&!(a.has(i)||s.has(i))&&!I.has(i)&&!r.includes(i))throw A(`不支援的類別「`+i+`」——備援只支援 starter 用到的 WPILib/REV API 子集`,t.line)}return n}function te(e){if(!e||!e.trim())throw Error(`程式是空的，請照 starter 骨架寫子系統程式。`);if(e.length>3e4)throw Error(`程式太長（上限 30000 字），請精簡。`);if(e.includes(`"""`))throw A(`備援不支援 Java text block（"""）`);let[t,n]=z(R(e)),r=t.replace(/^[ \t]*package\s+[\w.]+\s*;/m,e=>` `.repeat(e.length));r=r.replace(/^[ \t]*import\s+(static\s+)?([\w.*]+)\s*;/gm,(e,n,r,i)=>{if(n)throw A(`備援不支援 static import`,j(t,i));if(!M.some(e=>String(r).startsWith(e)))throw A(`不支援的 import「`+r+`」——備援只支援 WPILib/REV stub API`,j(t,i));return` `.repeat(e.length)}),r=r.replace(/\b(?:edu\.wpi\.first(?:\.[\w]+)*|com\.revrobotics(?:\.[\w]+)*)\.([A-Z][\w$]*)\b/g,`$1`);for(let e of r.matchAll(/\b[A-Za-z_$][\w$]*\b/g))if(N.has(e[0]))throw A(`不允許使用「`+e[0]+`」——備援程式只能用 WPILib/REV 裝置 API 做控制計算`,j(r,e.index||0));let i=r.indexOf(`[`);if(i>=0)throw A(`備援不支援陣列與索引存取 [ ]，請改用欄位/變數`,j(r,i));if(r.includes("`"))throw A(`備援不支援字串模板（反引號）`);let a=r.search(/\binstanceof\b/);if(a>=0)throw A(`備援不支援 instanceof`,j(r,a));let o=r.search(/\bnew\s+[A-Za-z_$][\w$]*\s*\([^()]*\)\s*\{/);if(o>=0)throw A(`備援不支援匿名類別（new X() { ... }），請改用 lambda 或具名輔助類別`,j(r,o));let s=r.search(/\b(?:ArrayList|HashMap|HashSet|List|Map|Set|Optional|Supplier|BooleanSupplier|Runnable)\b/);if(s>=0)throw A(`備援不支援集合/泛型型別，請改用欄位/變數`,j(r,s));if(/\bcase\b[^:;{]*->/.test(r))throw A(`備援不支援 switch 箭頭寫法，請改用一般 switch 或 if/else`);if(/=\s*\{/.test(r.replace(/=>\s*\{/g,``)))throw A(`備援不支援陣列初始化 { ... }`);{let e=[],t={"}":`{`,")":`(`};for(let n=0;n<r.length;n++){let i=r[n];if(i===`{`||i===`(`)e.push({ch:i,index:n});else if(i===`}`||i===`)`){let a=e.pop();if(!a||a.ch!==t[i])throw Error(`第 `+j(r,n)+` 行：多了一個「`+i+`」，沒有對應的「`+t[i]+`」——檢查括號配對。`)}}if(e.length){let t=e[e.length-1];throw Error(`第 `+j(r,t.index)+` 行的「`+t.ch+`」沒有對應的結尾——少了「`+(t.ch===`{`?`}`:`)`)+`」。`)}}if(/\b(interface|enum|record)\s+[A-Za-z_$]/.test(r))throw A(`備援不支援 interface/enum/record，請用一般 class`);let c=/(?:^|\n)[ \t]*(?:@\w+(?:\s*\([^()]*\))?\s*)*(public\s+)?(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][\w$]*)(?:\s+extends\s+([\w.]+))?(?:\s+implements\s+[\w.,\s]+?)?\s*\{/g,l=[],u=[];for(let e of r.matchAll(c)){let t=(e.index||0)+e[0].length-1,n=B(r,t);if(n<0)throw Error(`類別大括號沒有配對，少了結尾的 }。`);u.push([e.index||0,n+1]);let i=r.slice(t+1,n),a=W(e[2],i,t+1,r),o=new Map;for(let t of a){if(t.kind!==`constructor`&&o.has(t.name))throw A(`備援不支援同名 overload/重複成員「`+t.name+`」，請改名區分`,j(r,e.index||0));if(t.kind===`constructor`&&a.filter(e=>e.kind===`constructor`).length>1)throw A(`備援不支援多個建構子（overload），請保留一個`,j(r,e.index||0));o.set(t.name,t)}l.push({name:e[2],isPublic:!!e[1],extendsName:e[3]&&e[3].split(`.`).pop()||null,members:a,memberMap:o})}if(l.length===0)throw Error(`找不到 class 宣告——請照 starter 骨架寫 public class XxxSubsystem extends SubsystemBase { ... }，控制邏輯寫在 periodic()。伺服器模式（真編譯）可執行完整 Java；備援模式只支援 starter 形狀的子集。`);let d=r;for(let[e,t]of[...u].reverse())d=d.slice(0,e)+` `.repeat(t-e)+d.slice(t);let f=d.search(/\S/);if(f>=0)throw A(`類別外有看不懂的程式——所有邏輯都要寫在子系統類別裡（欄位、建構子、periodic）`,j(r,f));let p=l.filter(e=>e.isPublic);if(p.length!==1)throw Error(`需要恰好一個 public class（照 starter 的類別名稱），目前有 `+p.length+` 個。`);let m=p[0];if(m.extendsName!==`SubsystemBase`)throw Error(`public class `+m.name+` 必須 extends SubsystemBase（照 starter 骨架），控制邏輯寫在 periodic()。`);let h=l.map(e=>e.name);for(let e of l)if(e.extendsName&&![`SubsystemBase`,`Command`,`Object`].includes(e.extendsName)&&!h.includes(e.extendsName))throw A(`不支援繼承「`+e.extendsName+`」——備援只支援 SubsystemBase/Command 與自己定義的輔助類別`);let g=e=>[`double`,`float`,`int`,`long`,`short`,`byte`,`char`].includes(e)?`0`:e===`boolean`?`false`:`null`,_=`"use strict";
`+[...l.filter(e=>e!==m),m].map(e=>{let t=[],n=e.extendsName&&e.extendsName!==`Object`?` extends `+e.extendsName:``;t.push(`class `+e.name+n+` {`);for(let n of e.members){if(n.kind!==`field`)continue;let r=n.init===void 0?g(n.type):G(n.init,{cls:e,allClasses:l,params:[],isStatic:n.isStatic,line:1});t.push(`  `+(n.isStatic?`static `:``)+n.name+` = `+r+`;`)}let r=e.members.find(e=>e.kind===`constructor`);if(r){let i=G(r.body||``,{cls:e,allClasses:l,params:r.params,isStatic:!1,line:1});if(/\bthis\s*\(/.test(i))throw A(`備援不支援建構子 this(...) 委派`);n&&!/^\s*super\s*\(/.test(i)&&(i=`
    super();`+i),t.push(`  constructor(`+r.params.join(`, `)+`) {`+i+`
  }`)}for(let n of e.members){if(n.kind!==`method`)continue;let r=G(n.body||``,{cls:e,allClasses:l,params:n.params,isStatic:n.isStatic,line:1});t.push(`  `+(n.isStatic?`static `:``)+n.name+`(`+n.params.join(`, `)+`) {`+r+`
  }`)}return t.push(`}`),t.join(`
`)}).join(`
`)+`
return { StudentClass: `+m.name+` };`;return _=_.replace(/__STR(\d+)__/g,(e,t)=>n[Number(t)]??`""`),{js:_,className:m.name}}function ne(e){let t=String(e||``),n=t.match(/([A-Za-z_$][\w$]*) is not defined/);if(n)return`變數「`+n[1]+`」尚未宣告——檢查拼字，或先宣告欄位/區域變數（型別 名稱 = 值;）。`;let r=t.match(/([\w$.]+) is not a function/);if(r)return`「`+r[1]+`」不是可呼叫的方法——檢查裝置 API 名稱拼字（如 set、setVoltage、getNumber、arcadeDrive）。`;let i=t.match(/Cannot read properties of (?:null|undefined) \(reading '([\w$]+)'\)/);if(i)return`讀取「`+i[1]+`」時物件是空的（null）——檢查該裝置/物件是否已在欄位宣告並建立（new ...）。`;if(/Unexpected end of input/.test(t))return`程式突然結束——多半少了結尾的 } 或 )，逐一檢查每個 { 是否都有對應的 }。`;let a=t.match(/Unexpected token '?([^'\s]+)'?/);if(a)return`語法錯誤：這裡不該出現「`+a[1]+`」——常見原因：上一行少了分號 ;、運算子後面少了數字/變數、括號沒有配對，或用了備援不支援的 Java 寫法。伺服器模式（真編譯）可執行完整 Java；備援模式只支援 starter 形狀的子集。`;let o=t.match(/Unexpected identifier '?([^'\s]+)'?/);return o?`語法錯誤：「`+o[1]+`」出現在不該出現的位置——常見原因：上一行少了分號 ;，或宣告寫法不對（型別 名稱 = 值;）。`:/Maximum call stack/.test(t)?`呼叫層數過深——檢查迴圈或重複呼叫是否停不下來。`:/is not a constructor/.test(t)?`new 後面不是可建立的類別——檢查裝置類別名稱（如 new SparkMax(1, MotorType.kBrushless)）。`:t}function re(){var e={timeSec:0,dashboard:{},networkTables:{},digital:{},encoders:{},gyro:{angle:0,rate:0},axes:{},buttons:{},motorEncoders:{}},t={},n=[];function r(e,t,n){return isFinite(e)?Math.max(t,Math.min(n,e)):0}function i(e){var t=e%360;return t>180&&(t-=360),t<=-180&&(t+=360),t}function a(e){return t[e]||(t[e]={value:0,voltageMode:!1,inverted:!1,pos:0,vel:0}),t[e]}function o(e){for(var t of String(e).split(`
`))n.length<200&&n.push(t.slice(0,500))}function s(e){var t=Array.prototype.slice.call(arguments,1),n=0;return String(e).replace(/%(-?\d+)?(?:\.(\d+))?([dfs%n%])/g,function(e,r,i,a){if(a===`%`)return`%`;if(a===`n`)return`
`;var o=t[n++],s=a===`d`?String(Math.trunc(Number(o)||0)):a===`f`?(Number(o)||0).toFixed(i?Number(i):6):String(o);if(r)for(var c=Math.abs(Number(r));s.length<c;)s=Number(r)<0?s+` `:` `+s;return s})}var c={out:{println:function(e){o(e===void 0?``:e)},print:function(e){o(e===void 0?``:e)},printf:function(){o(s.apply(null,arguments))}}};c.err=c.out;var l={subsystems:[],scheduled:[],defaults:new Map,triggers:[],disabled:!1,registerSubsystem:function(e){this.subsystems.includes(e)||this.subsystems.push(e)},registerTrigger:function(e){this.triggers.includes(e)||this.triggers.push(e)},setDefaultCommand:function(e,t){if(t&&!t.getRequirements().has(e))throw Error(`Default command must require its subsystem`);t?this.defaults.set(e,t):this.defaults.delete(e)},getDefaultCommand:function(e){return this.defaults.get(e)||null},isScheduled:function(e){return this.scheduled.includes(e)},schedule:function(e){if(e&&!this.scheduled.includes(e)){for(var t of this.scheduled.filter(function(t){for(var n of e.getRequirements())if(t.getRequirements().has(n))return!0;return!1}))this.cancel(t);this.scheduled.push(e),e.initialize()}},cancel:function(e){var t=this.scheduled.indexOf(e);t>=0&&(this.scheduled.splice(t,1),e.end(!0))},cancelAll:function(){var e=this.scheduled.slice();this.scheduled=[];for(var t of e)t.end(!0)},disable:function(){this.disabled=!0},enable:function(){this.disabled=!1},run:function(){if(!this.disabled){for(var e of this.triggers.slice())e.poll();for(var t of this.subsystems.slice())t.periodic(),t.simulationPeriodic&&t.simulationPeriodic();for(var n of this.scheduled.slice())if(this.scheduled.includes(n)&&(n.execute(),n.isFinished())){var r=this.scheduled.indexOf(n);r>=0&&this.scheduled.splice(r,1),n.end(!1)}var i=this;this.defaults.forEach(function(e,t){i.scheduled.includes(e)||i.scheduled.some(function(e){return e.getRequirements().has(t)})||i.schedule(e)})}}};class u{constructor(){this.requirements=new Set,this.name=this.constructor.name}initialize(){}execute(){}end(e){}isFinished(){return!1}addRequirements(){for(var e of arguments)if(Array.isArray(e))for(var t of e)this.requirements.add(t);else e&&this.requirements.add(e)}getRequirements(){return this.requirements}getName(){return this.name}withName(e){return this.name=e,this}schedule(){l.schedule(this)}cancel(){l.cancel(this)}isScheduled(){return l.isScheduled(this)}until(e){var t=this,n=new u;return n.initialize=function(){t.initialize()},n.execute=function(){t.execute()},n.isFinished=function(){return e()||t.isFinished()},n.end=function(e){t.end(e)},n.addRequirements(Array.from(this.requirements)),n}withTimeout(t){var n=this,r=0,i=new u;return i.initialize=function(){r=e.timeSec,n.initialize()},i.execute=function(){n.execute()},i.isFinished=function(){return n.isFinished()||e.timeSec-r>=t},i.end=function(e){n.end(e)},i.addRequirements(Array.from(this.requirements)),i}andThen(e){return d.sequence(this,e)}}var d={none:function(){var e=new u;return e.isFinished=function(){return!0},e},run:function(e){var t=new u;return t.execute=function(){e()},t.addRequirements(Array.prototype.slice.call(arguments,1)),t},runOnce:function(e){var t=new u;return t.initialize=function(){e()},t.isFinished=function(){return!0},t.addRequirements(Array.prototype.slice.call(arguments,1)),t},startEnd:function(e,t){var n=new u;return n.initialize=function(){e()},n.end=function(){t()},n.addRequirements(Array.prototype.slice.call(arguments,2)),n},waitSeconds:function(t){var n=0,r=new u;return r.initialize=function(){n=e.timeSec},r.isFinished=function(){return e.timeSec-n>=t},r},waitUntil:function(e){var t=new u;return t.isFinished=function(){return e()},t},sequence:function(){var e=Array.prototype.slice.call(arguments),t=0,n=new u;n.initialize=function(){t=0,e.length&&e[0].initialize()},n.execute=function(){t>=e.length||(e[t].execute(),e[t].isFinished()&&(e[t].end(!1),t+=1,t<e.length&&e[t].initialize()))},n.isFinished=function(){return t>=e.length},n.end=function(n){n&&t<e.length&&e[t].end(!0)};for(var r of e)n.addRequirements(Array.from(r.getRequirements()));return n},parallel:function(){var e=Array.prototype.slice.call(arguments),t=[],n=new u;n.initialize=function(){t=e.map(function(){return!1});for(var n of e)n.initialize()},n.execute=function(){e.forEach(function(e,n){t[n]||(e.execute(),e.isFinished()&&(e.end(!1),t[n]=!0))})},n.isFinished=function(){return t.length>0&&t.every(function(e){return e})},n.end=function(n){n&&e.forEach(function(e,n){t[n]||e.end(!0)})};for(var r of e)n.addRequirements(Array.from(r.getRequirements()));return n},print:function(e){return d.runOnce(function(){o(e)})}};class f{constructor(e){this.condition=e,this.prev=!1,this.onTrueCmds=[],this.onFalseCmds=[],this.whileTrueCmds=[],this.toggleCmds=[],l.registerTrigger(this)}getAsBoolean(){return!!this.condition()}get(){return this.getAsBoolean()}onTrue(e){return this.onTrueCmds.push(e),this}onFalse(e){return this.onFalseCmds.push(e),this}whileTrue(e){return this.whileTrueCmds.push(e),this}toggleOnTrue(e){return this.toggleCmds.push(e),this}and(e){var t=this;return new f(function(){return t.getAsBoolean()&&e()})}or(e){var t=this;return new f(function(){return t.getAsBoolean()||e()})}negate(){var e=this;return new f(function(){return!e.getAsBoolean()})}poll(){var e=this.getAsBoolean();if(e&&!this.prev){for(var t of this.onTrueCmds)t.schedule();for(var n of this.whileTrueCmds)n.schedule();for(var r of this.toggleCmds)r.isScheduled()?r.cancel():r.schedule()}if(!e&&this.prev){for(var i of this.onFalseCmds)i.schedule();for(var a of this.whileTrueCmds)a.cancel()}this.prev=e}}class p{constructor(){l.registerSubsystem(this)}periodic(){}simulationPeriodic(){}getName(){return this.constructor.name}setDefaultCommand(e){l.setDefaultCommand(this,e)}getDefaultCommand(){return l.getDefaultCommand(this)}}var m={getInstance:function(){return l}},h={kBrushless:`kBrushless`,kBrushed:`kBrushed`},g={MotorType:h};class _{constructor(e){this.canId=e,this.posFactor=1,this.velFactor=1,this.posOffset=0}getPosition(){return(a(this.canId).pos-this.posOffset)*this.posFactor}getVelocity(){return a(this.canId).vel*this.velFactor}setPosition(e){return this.posOffset=a(this.canId).pos-e/this.posFactor,!0}setPositionConversionFactor(e){return this.posFactor=e,!0}setVelocityConversionFactor(e){return this.velFactor=e,!0}getPositionConversionFactor(){return this.posFactor}getVelocityConversionFactor(){return this.velFactor}}class v{constructor(e,t){this.canId=e,this.type=t,a(e),this.encoder=new _(e)}getDeviceId(){return this.canId}getMotorType(){return this.type}set(e){var t=a(this.canId);t.value=r(e,-1,1),t.voltageMode=!1}get(){var e=a(this.canId);return e.voltageMode?e.value/12:e.value}setVoltage(e){var t=a(this.canId);t.value=r(e,-12,12),t.voltageMode=!0}getAppliedOutput(){return this.get()}getBusVoltage(){return 12}setInverted(e){a(this.canId).inverted=!!e}getInverted(){return a(this.canId).inverted}stopMotor(){this.set(0)}disable(){this.set(0)}getEncoder(){return this.encoder}}var y={clamp:function(e,t,n){return Math.max(t,Math.min(e,n))},applyDeadband:function(e,t,n){return n===void 0?Math.abs(e)<t?0:e>0?(e-t)/(1-t):(e+t)/(1-t):y.applyDeadband(e/n,t)*n},inputModulus:function(e,t,n){var r=n-t,i=Math.trunc((e-t)/r);e-=i*r;var a=Math.trunc((e-n)/r);return e-=a*r},angleModulus:function(e){return y.inputModulus(e,-Math.PI,Math.PI)},isNear:function(e,t,n){return Math.abs(e-t)<=n},interpolate:function(e,t,n){return e+(t-e)*n}};class b{constructor(e,t){this.left=e,this.right=t,this.deadband=.02,this.maxOutput=1}arcadeDrive(e,t,n){n===void 0&&(n=!0),e=y.applyDeadband(r(e,-1,1),this.deadband),t=y.applyDeadband(r(t,-1,1),this.deadband),n&&(e=Math.sign(e)*e*e,t=Math.sign(t)*t*t);var i=e-t,a=e+t,o=Math.max(Math.abs(i),Math.abs(a));o>1&&(i/=o,a/=o),this.left.set(i*this.maxOutput),this.right.set(a*this.maxOutput)}tankDrive(e,t,n){n===void 0&&(n=!0),e=y.applyDeadband(r(e,-1,1),this.deadband),t=y.applyDeadband(r(t,-1,1),this.deadband),n&&(e=Math.sign(e)*e*e,t=Math.sign(t)*t*t),this.left.set(e*this.maxOutput),this.right.set(t*this.maxOutput)}curvatureDrive(e,t,n){this.arcadeDrive(e,n?t:t*Math.abs(e),!1)}setDeadband(e){this.deadband=e}setMaxOutput(e){this.maxOutput=e}stopMotor(){this.left.stopMotor(),this.right.stopMotor()}feed(){}}function x(t){return e.axes[t]||[0,0,0,0,0,0]}function S(t){return e.buttons[t]||[]}class C{constructor(e){this.port=e}getPort(){return this.port}getLeftX(){return x(this.port)[0]||0}getLeftY(){return x(this.port)[1]||0}getRightX(){return x(this.port)[4]||0}getRightY(){return x(this.port)[5]||0}getLeftTriggerAxis(){return x(this.port)[2]||0}getRightTriggerAxis(){return x(this.port)[3]||0}getRawAxis(e){return x(this.port)[e]||0}getRawButton(e){return!!S(this.port)[e]}getAButton(){return this.getRawButton(1)}getBButton(){return this.getRawButton(2)}getXButton(){return this.getRawButton(3)}getYButton(){return this.getRawButton(4)}getLeftBumper(){return this.getRawButton(5)}getRightBumper(){return this.getRawButton(6)}getBackButton(){return this.getRawButton(7)}getStartButton(){return this.getRawButton(8)}getLeftStickButton(){return this.getRawButton(9)}getRightStickButton(){return this.getRawButton(10)}getPOV(){return-1}setRumble(){}}class w{constructor(e){this.controller=new C(e)}getHID(){return this.controller}getLeftX(){return this.controller.getLeftX()}getLeftY(){return this.controller.getLeftY()}getRightX(){return this.controller.getRightX()}getRightY(){return this.controller.getRightY()}getLeftTriggerAxis(){return this.controller.getLeftTriggerAxis()}getRightTriggerAxis(){return this.controller.getRightTriggerAxis()}a(){var e=this.controller;return new f(function(){return e.getAButton()})}b(){var e=this.controller;return new f(function(){return e.getBButton()})}x(){var e=this.controller;return new f(function(){return e.getXButton()})}y(){var e=this.controller;return new f(function(){return e.getYButton()})}leftBumper(){var e=this.controller;return new f(function(){return e.getLeftBumper()})}rightBumper(){var e=this.controller;return new f(function(){return e.getRightBumper()})}back(){var e=this.controller;return new f(function(){return e.getBackButton()})}start(){var e=this.controller;return new f(function(){return e.getStartButton()})}leftStick(){var e=this.controller;return new f(function(){return e.getLeftStickButton()})}rightStick(){var e=this.controller;return new f(function(){return e.getRightStickButton()})}}class T{constructor(e){this.channel=e}get(){return!!e.digital[this.channel]}getChannel(){return this.channel}close(){}}class E{constructor(e,t,n){this.channelA=e,this.channelB=t,this.reverse=!!n,this.distancePerPulse=1,this.offsetTicks=0}rawTicks(){var t=e.encoders[this.channelA]||{ticks:0,rateTicks:0};return(this.reverse?-t.ticks:t.ticks)-this.offsetTicks}get(){return Math.round(this.rawTicks())}getRaw(){return this.get()}getDistance(){return this.rawTicks()*this.distancePerPulse}getRate(){var t=e.encoders[this.channelA]||{ticks:0,rateTicks:0};return(this.reverse?-t.rateTicks:t.rateTicks)*this.distancePerPulse}setDistancePerPulse(e){this.distancePerPulse=e}getDistancePerPulse(){return this.distancePerPulse}setReverseDirection(e){this.reverse=!!e}getDirection(){return this.getRate()>=0}reset(){var t=e.encoders[this.channelA]||{ticks:0,rateTicks:0};this.offsetTicks=(this.reverse?-1:1)*t.ticks}close(){}}class D{getAngle(){return i(e.gyro.angle)}getRate(){return e.gyro.rate}reset(){e.gyro.angle=0}calibrate(){}getGyroAngleZ(){return this.getAngle()}getGyroAngleX(){return 0}getGyroAngleY(){return 0}}var O={putNumber:function(t,n){e.dashboard[t]=n},getNumber:function(t,n){return typeof e.dashboard[t]==`number`?e.dashboard[t]:n},putBoolean:function(t,n){e.dashboard[t]=!!n},getBoolean:function(t,n){return typeof e.dashboard[t]==`boolean`?e.dashboard[t]:n},putString:function(t,n){e.dashboard[t]=String(n)},getString:function(t,n){return typeof e.dashboard[t]==`string`?e.dashboard[t]:n}};function k(t){return e.networkTables[t]||(e.networkTables[t]={}),e.networkTables[t]}class A{constructor(e,t){this.table=e,this.key=t}getDouble(e){var t=k(this.table)[this.key];return typeof t==`number`?t:e}setDouble(e){return k(this.table)[this.key]=e,!0}setNumber(e){return k(this.table)[this.key]=Number(e),!0}getBoolean(e){var t=k(this.table)[this.key];return typeof t==`boolean`?t:e}setBoolean(e){return k(this.table)[this.key]=!!e,!0}getString(e){var t=k(this.table)[this.key];return typeof t==`string`?t:e}setString(e){return k(this.table)[this.key]=String(e),!0}exists(){return this.key in k(this.table)}}class j{constructor(e){this.name=e}getEntry(e){return new A(this.name,e)}getPath(){return`/`+this.name}}var M={getTable:function(e){return new j(e)}},N={getDefault:function(){return M}};class P{constructor(e,t,n,r){this.kp=e,this.ki=t,this.kd=n,this.period=r||.02,this.setpoint=0,this.prevError=0,this.totalError=0,this.positionError=0,this.velocityError=0,this.first=!0,this.continuous=!1,this.minInput=0,this.maxInput=0,this.integratorMin=-1,this.integratorMax=1,this.posTol=.05,this.velTol=1/0}setPID(e,t,n){this.kp=e,this.ki=t,this.kd=n}setP(e){this.kp=e}setI(e){this.ki=e}setD(e){this.kd=e}getP(){return this.kp}getI(){return this.ki}getD(){return this.kd}setSetpoint(e){this.setpoint=e}getSetpoint(){return this.setpoint}setTolerance(e,t){this.posTol=e,t!==void 0&&(this.velTol=t)}setIntegratorRange(e,t){this.integratorMin=e,this.integratorMax=t}enableContinuousInput(e,t){this.continuous=!0,this.minInput=e,this.maxInput=t}disableContinuousInput(){this.continuous=!1}reset(){this.totalError=0,this.prevError=0,this.first=!0}getPositionError(){return this.positionError}getVelocityError(){return this.velocityError}getAccumulatedError(){return this.totalError}atSetpoint(){return Math.abs(this.positionError)<=this.posTol&&Math.abs(this.velocityError)<=this.velTol}calculate(e,t){t===void 0&&(t=this.setpoint),this.setpoint=t;var n=t-e;this.continuous&&(n=y.inputModulus(n,(this.minInput-this.maxInput)/2,(this.maxInput-this.minInput)/2)),this.positionError=n,this.ki!==0&&(this.totalError=y.clamp(this.totalError+n*this.period,this.integratorMin,this.integratorMax)),this.velocityError=this.first?0:(n-this.prevError)/this.period;var r=this.kp*n+this.ki*this.totalError+this.kd*this.velocityError;return this.prevError=n,this.first=!1,r}}class F{constructor(){this.startTime=0,this.accumulated=0,this.running=!1}static getFPGATimestamp(){return e.timeSec}static getMatchTime(){return-1}static delay(){}start(){this.running||(this.running=!0,this.startTime=e.timeSec)}stop(){this.running&&=(this.accumulated+=e.timeSec-this.startTime,!1)}reset(){this.accumulated=0,this.startTime=e.timeSec}restart(){this.reset(),this.start()}get(){return this.accumulated+(this.running?e.timeSec-this.startTime:0)}hasElapsed(e){return this.get()>=e}advanceIfElapsed(e){return this.get()>=e&&(this.startTime+=e,!0)}}function I(e){return String(e)}I.format=s,I.valueOf=function(e){return String(e)},I.join=function(e){return Array.prototype.slice.call(arguments,1).join(e)};var L={parseDouble:function(e){return Number(e)},valueOf:function(e){return Number(e)},POSITIVE_INFINITY:1/0,NEGATIVE_INFINITY:-1/0,MAX_VALUE:Number.MAX_VALUE,MIN_VALUE:Number.MIN_VALUE,NaN:NaN},R={parseInt:function(e){return parseInt(e,10)},valueOf:function(e){return Math.trunc(Number(e))},MAX_VALUE:0x7fffffff,MIN_VALUE:-0x80000000},z={parseBoolean:function(e){return String(e).toLowerCase()===`true`},valueOf:function(e){return!!e}};function B(t){if(t){if(e.timeSec=t.timeSec||0,t.dashboard)for(var n in t.dashboard)e.dashboard[n]=t.dashboard[n];if(t.networkTables)for(var r in t.networkTables){var i=k(r);for(var o in t.networkTables[r])i[o]=t.networkTables[r][o]}if(t.digital&&(e.digital=t.digital),t.encoders&&(e.encoders=t.encoders),t.gyro&&(e.gyro=t.gyro),t.axes&&(e.axes=t.axes),t.buttons&&(e.buttons=t.buttons),t.motorEncoders)for(var s in t.motorEncoders){var c=a(Number(s));c.pos=t.motorEncoders[s].position||0,c.vel=t.motorEncoders[s].velocity||0}}}function V(){var r={};for(var i in t){var a=t[i];r[i]={value:a.value,voltageMode:a.voltageMode,inverted:a.inverted}}var o={};for(var s in e.dashboard)o[s]=e.dashboard[s];for(var c in e.networkTables)for(var l in e.networkTables[c])o[c+`.`+l]=e.networkTables[c][l];return{motors:r,dashboard:o,log:n.slice()}}var H=null;return{init:function(e,t){B(t);for(var n=`SparkMax.MotorType.SparkLowLevel.DifferentialDrive.XboxController.CommandXboxController.DigitalInput.Encoder.ADIS16470_IMU.Timer.SmartDashboard.MathUtil.PIDController.NetworkTableInstance.NetworkTable.NetworkTableEntry.SubsystemBase.Command.Commands.CommandScheduler.Trigger.System.String.Double.Integer.Long.Float.Boolean.Character.RuntimeException.IllegalArgumentException.IllegalStateException.Exception.Throwable.__logLine.__logPrint.__logPrintf.__format.window.document.fetch.globalThis.self.postMessage.importScripts.XMLHttpRequest.WebSocket.Worker.location.navigator.localStorage.sessionStorage.alert.prompt.require.process.setTimeout.setInterval.console.Reflect.Proxy.JSON.Promise.Symbol`.split(`.`),r=[v,h,g,b,C,w,T,E,D,F,O,y,P,N,j,A,p,u,d,m,f,c,I,L,R,R,L,z,I,Error,Error,Error,Error,Error,function(e){o(e===void 0?``:e)},function(e){o(e===void 0?``:e)},function(){o(s.apply(null,arguments))},s];r.length<n.length;)r.push(void 0);return H=new(Function(n.join(`,`),e).apply(null,r)).StudentClass,V()},tick:function(e){if(!H)throw Error(`程式尚未初始化`);return B(e),l.run(),V()},snapshot:V}}var ie=`"use strict";
var __post = self.postMessage.bind(self);
['fetch','importScripts','XMLHttpRequest','WebSocket','Worker'].forEach(function(k){try{Object.defineProperty(self,k,{value:undefined,writable:true,configurable:true});}catch(e){}});
var __createRuntime = `+re.toString()+`;
var __runtime = null;
self.onmessage = function(e) {
  var msg = e.data || {};
  try {
    if (msg.type === 'init') {
      __runtime = __createRuntime();
      __post({ type: 'ready', snapshot: __runtime.init(msg.js, msg.world) });
    } else if (msg.type === 'tick') {
      __post({ type: 'output', id: msg.id, snapshot: __runtime.tick(msg.world) });
    }
  } catch (err) {
    __post({ type: 'error', id: msg.id, message: err && err.message ? String(err.message) : String(err) });
  }
};
`;function K(e,t,n){return isFinite(e)?Math.min(n,Math.max(t,e)):0}function q(e){let t=e%360;return t>180&&(t-=360),t<=-180&&(t+=360),t}function J(e,t){return(isFinite(e)?e:0).toFixed(t)}function Y(e,t){let n=e.motors[String(t)];if(!n)return 0;let r=n.voltageMode?n.value/12:n.value;return n.inverted&&(r=-r),K(r,-1,1)}function ae(e,t){let n=e.motors[String(t)];if(!n)return 0;let r=n.voltageMode?n.value:n.value*12;return n.inverted&&(r=-r),K(r,-12,12)}function oe(e){return e?/\bcalculate\s*\(/.test(e)&&!/\bclass\b/.test(e)&&!e.includes(`SubsystemBase`):!1}function se(e){let t=e.lessonId,n={x:0,y:0,headingCw:0,vLeft:0,vRight:0,speed:0,omegaCw:0},r=0,i=0,a=0,o=null,s=null,c=-1,l=null,u={},d=0,f=-100,p=0,m=0,h=!1,g={minX:0,maxX:0,maxBallX:0};function _(e,t,r,i){let a=1-Math.exp(-.08);n.vLeft+=(e*3*r-n.vLeft)*a,n.vRight+=(t*3*i-n.vRight)*a,n.speed=(n.vLeft+n.vRight)/2,n.omegaCw=K((n.vLeft-n.vRight)/.6,-2.5,2.5),n.headingCw+=n.omegaCw*O,n.x+=Math.cos(n.headingCw)*n.speed*O,n.y+=Math.sin(n.headingCw)*n.speed*O}function v(e,t){let n=e/(Math.PI*.1524)*8.45,r=t/(Math.PI*.1524)*8.45*60;return{1:{position:n,velocity:r},2:{position:n,velocity:r}}}function y(e,d){if(d===c&&l)return l;c=d;let f=e,p={},m={},h={},g={0:[0,0,0,0,0,0]},_={0:Array(16).fill(!1)},y=0,b=0,x=q(-n.headingCw*180/Math.PI),S=-n.omegaCw*180/Math.PI,C={},w=(e,t)=>{m.limelight={tx:e,ty:t,tv:1}},T=e=>{C[5]={position:a,velocity:e}};switch(t){case`wpilib-2`:{let e=3-(f.distanceToTarget||0);p.TargetDistance=3,y=e/k,b=(f.speed||0)/k,C=v(e,f.speed||0);break}case`wpilib-3`:g[0][1]=-(f.joyY||0),g[0][4]=f.joyX||0,p.WaypointIndex=u.waypointsReached||0,p.Distance=f.distance||0,p.HeadingError=-(f.headingError||0),y=n.x/k,b=n.speed/k,C=v(n.x,n.speed);break;case`sensors-1`:p.TargetDistance=f.targetMeters??2.5,y=f.encoderTicks||0,b=o==null||d===0?0:(y-o)/O,o=y,C=v(y*k,b*k);break;case`sensors-3`:p.TargetAngle=-(f.targetDeg??170),x=-(f.gyroDeg||0),S=s==null||d===0?0:q(x-s)/O,s=x;break;case`sensors-2`:p.TargetDistance=f.target??4,y=(f.position||0)/k,b=(f.velocity||0)/k,C=v(f.position||0,f.velocity||0);break;case`ir-3`:p.BallDistance=f.ballDistance||0,h[1]=!!f.hasBall,y=r/k,b=i/k,C=v(r,i);break;case`command-1`:h[0]=!!f.sensorA,h[2]=!!f.incoming,p.BallsStored=f.ballsStored||0;break;case`command-2`:h[1]=!!f.hasBallAtIntake,h[0]=!!f.sensorA,p.BallsStored=f.ballsStored||0;break;case`ir-1`:p.TargetRpm=f.targetRpm??3500,T(f.currentRpm||0);break;case`command-3`:p.TargetRpm=f.targetRpm??3500,p.BallsRemaining=f.ballsRemaining??3,T(f.currentRpm||0);break;case`sensors-4`:p.TargetRpm=3500,p.BallsRemaining=u.ballsRemaining??2,w(f.tx||0,f.ty??6.2),T(f.currentRpm||0);break;case`ir-2`:p.DistanceM=f.distanceM||0,w(f.tx||0,6.2),T(f.currentRpm||0);break;case`wpilib-1`:p.Distance=f.distance||0,p.HeadingError=-(f.headingError||0),p.WaypointIndex=f.waypointIndex||0,p.BallsStored=f.ballsStored||0,p.TargetRpm=3500,y=n.x/k,b=n.speed/k,C=v(n.x,n.speed),T(f.currentRpm||0);break;case`git-2`:_[0][1]=!!f.buttonIntake,_[0][2]=!!f.buttonShoot,h[1]=!!f.hasBall,p.TargetRpm=3500,w(f.tx||0,6.2),T(f.currentRpm||0);break;case`ir-4`:p.Phase=f.phase||0,p.Distance=f.distance||0,p.HeadingError=-(f.headingError||0),p.WaypointIndex=f.waypointIndex||0,p.BallsStored=f.ballsStored||0,p.TargetRpm=3500,_[0][2]=!!f.buttonShoot,w(f.tx||0,6.2),y=n.x/k,b=n.speed/k,C=v(n.x,n.speed),T(f.currentRpm||0)}return l={timeSec:d*O,dashboard:p,networkTables:m,digital:h,encoders:{0:{ticks:y,rateTicks:b}},gyro:{angle:x,rate:S},axes:g,buttons:_,motorEncoders:C}}function b(e,t,n){t-f<25||(f=t,h=!0,p=Math.max(p,Math.abs(e.tx||0)),m=Math.max(m,Math.abs(n-(e.currentRpm||0))))}function x(e,n,a){let o=n,s=Y(e,1),c=-Y(e,2),l=(s+c)/2,u=K((c-s)/2,-1,1),f=Y(e,3),p=Y(e,4),m=p>.3,h=ae(e,5),g={throttle:K((s+c)/2,-1,1),turn:K((s-c)/2,-1,1)};switch(t){case`wpilib-2`:return _(s,c,.995,1.005),{leftPower:s,rightPower:c};case`wpilib-3`:return _(s,c,.99,1.01),{leftPower:s,rightPower:c};case`sensors-1`:case`sensors-2`:return{power:l};case`sensors-3`:return{turn:-u};case`ir-3`:{let e=1-Math.exp(-.08);return i+=(l*3-i)*e,r+=i*O,{intakePower:f,drivePower:l}}case`command-1`:return(o.ballsStored||0)>=5&&(d=f>.3?0:d+1),{indexerPower:p,intakePower:f};case`command-2`:return{intakePower:f,indexerPower:p};case`ir-1`:return{voltage:h};case`command-3`:return m&&b(o,a,o.targetRpm??3500),{voltage:h,feed:+!!m};case`sensors-4`:return m&&b(o,a,3500),{turn:-u,voltage:h,feed:+!!m};case`ir-2`:return m&&b(o,a,2200+400*(o.distanceM||0)),{turn:-u,voltage:h,feed:+!!m};case`wpilib-1`:return _(s,c,.99,1.01),m&&b(o,a,3500),{...g,intakePower:f,voltage:h,feed:+!!m};case`git-2`:return m&&o.hasBall&&b(o,a,3500),{intakePower:f,indexerPower:p,voltage:h,feed:m&&o.hasBall?1:0,turn:-u};case`ir-4`:return _(s,c,.99,1.01),m&&b(o,a,3500),{...g,intakePower:f,indexerPower:p,voltage:h,feed:+!!m};default:return{}}}function S(e,i,o){let s=i,c=o;u={...u,...c};let l=0,d=0,f=q(-n.headingCw*180/Math.PI),p=0,m=s.currentRpm??c.rpm??0,h=s.tx??c.tx??0,_=c.score||0,v=s.phase??c.phase??0,y={};switch(t){case`wpilib-2`:l=c.position??3-(s.distanceToTarget||0),d=-n.y;break;case`wpilib-3`:l=n.x,d=-n.y,y.waypointIndex=c.waypointsReached||0;break;case`sensors-1`:l=c.position??(s.encoderTicks||0)*k,f=0;break;case`sensors-3`:f=-(s.gyroDeg||0);break;case`sensors-2`:l=c.position??s.position??0,f=0;break;case`ir-3`:l=r,f=0,p=+!!s.hasBall,y.ballX=r+(s.ballDistance||0),g.maxBallX=Math.max(g.maxBallX,y.ballX);break;case`command-1`:case`command-2`:p=s.ballsStored??c.ballsStored??0,l=p,f=0;break;case`ir-1`:f=0;break;case`command-3`:f=0,p=s.ballsRemaining??c.ballsRemaining??0,y.hits=c.hits||0;break;case`sensors-4`:f=-h,p=c.ballsRemaining??2,y.hits=c.hits||0;break;case`ir-2`:f=-h,y.distanceM=s.distanceM||0,y.targetRpm=2200+400*(s.distanceM||0),y.hits=c.hits||0;break;case`wpilib-1`:l=n.x,d=-n.y,p=s.ballsStored??c.ballsStored??0,_=c.score||0,y.waypointIndex=s.waypointIndex??c.waypointIndex??0;break;case`git-2`:f=-h,p=+!!s.hasBall,y.buttonIntake=s.buttonIntake||0,y.buttonShoot=s.buttonShoot||0;break;case`ir-4`:l=n.x,d=-n.y,p=s.ballsStored??c.ballsStored??0,_=c.score||0,v=s.phase??c.phase??0,y.waypointIndex=s.waypointIndex??c.waypointIndex??0,y.buttonShoot=s.buttonShoot||0}return g.minX=Math.min(g.minX,l),g.maxX=Math.max(g.maxX,l),m&&(a+=m/60*O),{t:e*O,x:l,y:d,headingDeg:f,ballsStored:p,rpm:m,tx:h,score:_,phase:v,...y}}function C(e,n,r){let i=e,a=n,o=[],s=(e,t,n)=>o.push({name:e,passed:t,detail:n});switch(t){case`wpilib-2`:{let e=a.error??i.distanceToTarget??0;s(`停在目標 3m ±0.15m 內`,Math.abs(e)<=.15,`最終位置 `+J(a.position??3-e,2)+` m，誤差 `+J(e,2)+` m（容差 ±0.15）`),s(`穩定停下（速度 < 0.08 m/s 持續 0.5 秒）`,r,`最終速度 `+J(i.speed||0,2)+` m/s`),s(`未衝出練習區`,g.maxX<=5&&g.minX>=-1,`位置範圍 `+J(g.minX,2)+` .. `+J(g.maxX,2)+` m（允許 -1..5）`);break}case`wpilib-3`:{let e=a.waypointsReached||0;for(let t=0;t<3;t++)s(`到達路徑點 `+(t+1)+`（0.35m 內）`,e>t,e>t?`已到達`:`未到達（共到達 `+e+` / 3）`);break}case`sensors-1`:{let e=a.error??0;s(`停在 2.5m ±0.05m 內`,Math.abs(e)<=.05,`最終位置 `+J(a.position||0,3)+` m，誤差 `+J(e,3)+` m（容差 ±0.05），編碼器 `+Math.round(a.encoderTicks||i.encoderTicks||0)+` tick`),s(`穩定停下（速度 < 0.05 m/s 持續 0.5 秒）`,r,`驗收判定以模擬結果為準`),s(`未衝出練習區`,g.maxX<=4&&g.minX>=-.5,`位置範圍 `+J(g.minX,2)+` .. `+J(g.maxX,2)+` m（允許 -0.5..4）`);break}case`sensors-3`:{let e=-(i.gyroDeg||0),t=q(-170-e);s(`轉到目標 -170° ±2°`,Math.abs(t)<=2,`最終角度 `+J(e,1)+`°，正規化誤差 `+J(t,1)+`°（容差 ±2）`),s(`走最短路徑（總轉角 ≤ 60°）`,(a.totalRotationDeg||0)<=60,`總轉角 `+J(a.totalRotationDeg||0,0)+`°（上限 60°，最短約 20°）`),s(`穩定停下（持續 0.5 秒）`,r,`驗收判定以模擬結果為準`);break}case`sensors-2`:{let e=a.error??0;s(`停在 4m ±0.03m 內`,Math.abs(e)<=.03,`最終位置 `+J(a.position||0,3)+` m，誤差 `+J(e,3)+` m（容差 ±0.03）`),s(`過衝 ≤ 0.3m`,(a.overshoot||0)<=.3,`過衝 `+J(a.overshoot||0,2)+` m（上限 0.3）`),s(`穩定停下（速度 < 0.08 m/s 持續 0.5 秒）`,r,`最終速度 `+J(i.velocity||0,3)+` m/s`),s(`未倒退出界`,g.minX>=-1,`最小位置 `+J(g.minX,2)+` m`);break}case`ir-3`:s(`成功吸入 1 顆球`,!!i.hasBall||r,i.hasBall?`hasBallSensor = true`:`球距 `+J(i.ballDistance||0,2)+` m，尚未吸入`),s(`球未被推出練習區`,g.maxBallX<=5.5,`球最遠位置 `+J(g.maxBallX,2)+` m（上限 5.5）`);break;case`command-1`:s(`存滿 5 顆球`,(a.ballsStored||0)>=5,`已存 `+(a.ballsStored||0)+` / 5 顆`),s(`存滿後停下 intake 維持 4 秒`,d*O>=4||r,`停下確認約 `+J(d*O,1)+` / 4.0 秒`),s(`未溢出`,!a.overflow,a.overflow?`存滿後又吸入一顆造成溢出`:`未溢出`);break;case`command-2`:s(`連續存滿 5 顆球`,(a.ballsStored||0)>=5,`已存 `+(a.ballsStored||0)+` / 5 顆`),s(`未卡球（球在 intake 停滯 ≤ 2 秒）`,(a.maxJamSec||0)<=2,`最長停滯 `+J(a.maxJamSec||0,1)+` 秒（上限 2.0）`);break;case`ir-1`:{let e=a.error??3500-(a.rpm||0);s(`飛輪到速 3500 ±50 RPM`,Math.abs(e)<=50,`最終轉速 `+Math.round(a.rpm||0)+` RPM，誤差 `+Math.round(e)+`（容差 ±50）`),s(`穩定維持 1 秒`,r,`驗收判定以模擬結果為準`);break}case`command-3`:s(`3 球全部命中`,(a.hits||0)>=3,`命中 `+(a.hits||0)+` / 3 球（射出 `+(a.shots||0)+` 球）`),s(`無打偏（射出時轉速誤差 ≤ 100 RPM）`,(a.shots||0)>0&&a.shots===a.hits,(a.shots||0)===0?`尚未射出任何球`:`射出 `+a.shots+` 球、命中 `+(a.hits||0)+` 球`);break;case`sensors-4`:s(`2 球全部命中`,(a.hits||0)>=2,`命中 `+(a.hits||0)+` / 2 球（射出 `+(a.shots||0)+` 球）`),s(`射出時已對準（|tx| < 1°）`,h&&p<1,h?`射出時最大 |tx| 約 `+J(p,2)+`°（上限 1）`:`尚未射出任何球，目前 tx = `+J(i.tx||0,1)+`°`),s(`射出時飛輪到速（誤差 ≤ 100 RPM）`,h&&m<=100,h?`射出時最大轉速誤差約 `+Math.round(m)+` RPM（上限 100）`:`尚未射出任何球`);break;case`ir-2`:{let e=[`2.0m（目標 3000 RPM）`,`3.5m（目標 3600 RPM）`,`5.0m（目標 4200 RPM）`];for(let t=0;t<3;t++)s(`命中 `+e[t],(a.hits||0)>t,(a.hits||0)>t?`已命中`:`未命中（共命中 `+(a.hits||0)+` / 3）`);s(`未打偏（每距離只有 1 球）`,(a.shots||0)===(a.hits||0),(a.shots||0)===(a.hits||0)?`無打偏`:`有一球打偏`);break}case`wpilib-1`:s(`離開起始區（+5 分）`,(a.waypointIndex||0)>=1,(a.waypointIndex||0)>=1?`已到達路徑點`:`距路徑點 `+J(i.distance||0,2)+` m`),s(`射進 3 球（每球 +4 分）`,(a.hits||0)>=3,`射進 `+(a.hits||0)+` / 3 球`),s(`撿到 2 球（每球 +2 分練習計分）`,(a.collected||0)>=2,`撿到 `+(a.collected||0)+` / 2 球`),s(`總分達標 19 / 21`,(a.score||0)>=19,`得分 `+(a.score||0)+` / 21（達標 19）`);break;case`git-2`:s(`一鍵吸球成功（hasBall 曾為 true）`,!!i.hasBall||(a.shots||0)>0,i.hasBall||(a.shots||0)>0?`已吸到球`:`尚未吸到球`),s(`一鍵瞄準射進 1 球`,(a.hits||0)>=1,`命中 `+(a.hits||0)+` / 1 球，tx = `+J(i.tx||0,1)+`°`),s(`未打偏`,(a.shots||0)===(a.hits||0),(a.shots||0)===(a.hits||0)?`無打偏`:`射偏（對準或到速條件未滿足就 feed）`);break;case`ir-4`:s(`完成全部比賽階段（自動 + 手動兩輪）`,(a.waypointIndex||0)>=6,`目前階段 `+(a.waypointIndex||0)+` / 6`),s(`總分達標 21 / 25`,(a.score||0)>=21,`得分 `+(a.score||0)+` / 25（達標 21；自動進 `+(a.autoHits||0)+` 球、手動進 `+(a.teleopHits||0)+` 球）`);break;default:s(`驗收判定`,r,r?`通過`:`未通過`)}return o}return{assemble:y,mapOutput:x,frame:S,assertions:C}}function X(){let e=Error(`已停止執行。`);return e.name=`AbortError`,e}async function ce(e,t,n,r){let i=Date.now(),a={ok:!1,passed:!1,message:``,metrics:{},assertions:[],trajectory:[],dashboard:{},log:[],mode:`fallback`,...r?{reason:r}:{}},o;try{o=te(t)}catch(e){return{...a,message:`程式編譯失敗（備援模式）`,compileError:e instanceof Error?e.message:String(e)}}let s=e.create(),c=se(e),l=[],u={motors:{},dashboard:{},log:[]};try{let t=s.sensors();l.push(c.frame(0,t,{})),u=await n.init(o.js,c.assemble(t,0));let r=Math.ceil(e.timeoutSec/O)+50;for(let e=0;e<r;e++){if(Date.now()-i>3e4)return{...a,message:`備援執行逾時（>30 秒），可能有無窮迴圈；periodic() 每次呼叫應快速返回。`,trajectory:l,dashboard:u.dashboard,log:u.log};let t=s.sensors();u=await n.tick(c.assemble(t,e));let r=c.mapOutput(u,t,e),o=s.step(r),d=s.sensors();if(l.push(c.frame(e+1,d,o.metrics||{})),o.done)return{...a,ok:!0,passed:o.passed,message:o.message,metrics:{...o.metrics||{},wallTimeMs:Date.now()-i},assertions:c.assertions(d,o.metrics||{},o.passed),trajectory:l,dashboard:u.dashboard,log:u.log}}return{...a,message:`備援執行超過情境時間上限仍未結束。`,trajectory:l,dashboard:u.dashboard,log:u.log}}catch(e){if(e instanceof Error&&e.name===`AbortError`)throw e;let t=e instanceof Error?e.message:String(e),n=l.length<=1;return{...a,message:n?`程式編譯/初始化失敗（備援模式）`:`學員程式執行例外`,...n?{compileError:ne(t)}:{},trajectory:l,dashboard:u.dashboard,log:[...u.log,ne(t)]}}finally{n.terminate()}}var le=class{worker;seq=0;pending=new Map;initWaiter=null;blobUrl;signal;onAbort;constructor(e){this.signal=e;let t=new Blob([ie],{type:`text/javascript`});this.blobUrl=URL.createObjectURL(t),this.worker=new Worker(this.blobUrl),this.onAbort=()=>{let e=X();this.initWaiter&&this.initWaiter.reject(e),this.pending.forEach(t=>t.reject(e)),this.pending.clear(),this.terminate()},e&&(e.aborted?this.onAbort():e.addEventListener(`abort`,this.onAbort,{once:!0})),this.worker.onmessage=e=>{let t=e.data||{};if(t.type===`ready`&&this.initWaiter)this.initWaiter.resolve(t.snapshot),this.initWaiter=null;else if(t.type===`output`){let e=this.pending.get(t.id);e&&(this.pending.delete(t.id),e.resolve(t.snapshot))}else if(t.type===`error`){let e=Error(t.message||`程式執行錯誤`);if(this.initWaiter)this.initWaiter.reject(e),this.initWaiter=null;else if(t.id!=null){let n=this.pending.get(t.id);n&&(this.pending.delete(t.id),n.reject(e))}}},this.worker.onerror=()=>{let e=Error(`程式執行環境錯誤，已停止。`);this.initWaiter&&this.initWaiter.reject(e),this.pending.forEach(t=>t.reject(e)),this.pending.clear()}}init(e,t){return this.signal?.aborted?Promise.reject(X()):new Promise((n,r)=>{let i=setTimeout(()=>{this.terminate(),r(Error(`程式初始化逾時（欄位初始值或建構子可能有無限迴圈），已停止。`))},2e3);this.initWaiter={resolve:e=>{clearTimeout(i),n(e)},reject:e=>{clearTimeout(i),r(e)}},this.worker.postMessage({type:`init`,js:e,world:t})})}tick(e){if(this.signal?.aborted)return Promise.reject(X());let t=++this.seq;return new Promise((n,r)=>{let i=setTimeout(()=>{this.pending.delete(t),this.terminate(),r(Error(`程式執行逾時，已強制停止——檢查 periodic() 裡是不是有無限迴圈（while 條件永遠成立）。`))},500);this.pending.set(t,{resolve:e=>{clearTimeout(i),n(e)},reject:e=>{clearTimeout(i),r(e)}}),this.worker.postMessage({type:`tick`,id:t,world:e})})}terminate(){try{this.worker.terminate()}catch{}try{URL.revokeObjectURL(this.blobUrl)}catch{}this.signal&&this.signal.removeEventListener(`abort`,this.onAbort)}};async function Z(e,t,n){if(typeof Worker>`u`||typeof Blob>`u`)throw Error(`備援執行需要瀏覽器 Web Worker 環境。`);return ce(e,t,new le(n?.signal),n?.reason)}function ue(e,t){let n=e.quiz||[];if(n.length===0)return 0;let r=0;return n.forEach((e,n)=>{t[n]===e.answerIndex&&(r+=1)}),Math.round(r/n.length*100)}var Q=o(),de={concept:`概念`,why:`為什麼這樣設計`,steps:`步驟拆解`,table:`對照表`,mistake:`常見錯誤`,tip:`小提醒`};function fe({value:e,onChange:t,rows:n=16,label:r,readOnly:i=!1}){return(0,Q.jsx)(`textarea`,{value:e,readOnly:i,onChange:e=>t?.(e.target.value),onKeyDown:n=>{if(n.key===`Tab`&&!i&&t){n.preventDefault();let r=n.currentTarget,{selectionStart:i,selectionEnd:a}=r;t(e.slice(0,i)+`  `+e.slice(a)),requestAnimationFrame(()=>{r.selectionStart=r.selectionEnd=i+2})}},spellCheck:!1,rows:n,"aria-label":r,className:`w-full rounded-lg border bg-slate-900 p-3 font-mono text-sm text-slate-100`})}function pe({lesson:e,profileId:t}){let[n,r]=(0,E.useState)({}),[a,o]=(0,E.useState)(!1),[s,l]=(0,E.useState)(null),[u,d]=(0,E.useState)(``),f=e.quiz||[];if((0,E.useEffect)(()=>{if(r({}),o(!1),l(null),d(``),!t)return;let n=!1;return c(`/api/progress?profileId=${encodeURIComponent(t)}`).then(t=>{if(n)return;let r=(t.progress||[]).find(t=>t.lesson_id===e.id);r&&r.quiz_score!=null&&l(r.quiz_score)}).catch(()=>{}),()=>{n=!0}},[e.id,t]),f.length===0)return null;let p=a?f.filter((e,t)=>n[t]===e.answerIndex).length:0;return(0,Q.jsxs)(`section`,{className:`space-y-3 rounded-2xl border p-4`,children:[(0,Q.jsxs)(`h3`,{className:`text-lg font-bold`,children:[`測驗（選做，不影響驗收完成）`,(0,Q.jsx)(`span`,{className:`ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600`,children:`選做`}),s!=null&&(0,Q.jsxs)(`span`,{className:`ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600`,children:[`測驗 `,s,`%`]})]}),f.map((e,t)=>{let i=n[t];return(0,Q.jsxs)(`div`,{className:`space-y-2 border-b pb-3 last:border-0`,children:[(0,Q.jsxs)(`p`,{className:`text-sm font-medium`,children:[`Q`,t+1,`. `,e.question]}),(0,Q.jsx)(`div`,{className:`flex flex-wrap gap-2`,children:e.options.map((n,o)=>{let s=a&&o===e.answerIndex,c=a&&o===i&&o!==e.answerIndex;return(0,Q.jsx)(`button`,{disabled:a,onClick:()=>r(e=>({...e,[t]:o})),className:`rounded-xl border px-3 py-1.5 text-sm ${s?`border-green-600 bg-green-100 text-green-800`:c?`border-red-600 bg-red-100 text-red-800`:!a&&i===o?`border-blue-600 bg-blue-100`:``}`,children:n},o)})}),a&&(0,Q.jsxs)(`p`,{className:`text-sm text-muted-foreground`,children:[i===e.answerIndex?`答對了！ `:`答錯了，正確答案是「${e.options[e.answerIndex]}」。`,e.explanation]})]},t)}),(0,Q.jsxs)(`div`,{className:`flex flex-wrap items-center gap-2`,children:[(0,Q.jsx)(`button`,{onClick:async()=>{let r=ue(e,n);if(l(r),o(!0),d(``),!t)d(`未登入，成績只存在本頁，不會記到帳號上。`);else try{await i(`/api/progress`,{lessonId:e.id,profileId:t,quizScore:r})}catch(e){d(`成績已算出，但寫入後端失敗：`+(e instanceof Error?e.message:`未知錯誤`))}},className:`rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white`,children:`送出測驗成績`}),a&&s!=null&&(0,Q.jsxs)(`span`,{className:`text-sm text-muted-foreground`,children:[`答對 `,p,` / `,f.length,` 題，得分 `,s,` 分`]}),a&&(0,Q.jsx)(`button`,{onClick:()=>{r({}),o(!1),d(``)},className:`rounded-xl border px-4 py-2 text-sm`,children:`重新作答`})]}),(0,Q.jsx)(`p`,{className:`text-xs text-muted-foreground`,children:`測驗是選做練習，不影響本課驗收完成；答錯可以按「重新作答」再試，成績以最後一次送出為準。`}),u&&(0,Q.jsx)(`p`,{className:`text-sm text-amber-700`,children:u})]})}var $=`import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // 讀輸入（依題目輸入說明，順序與型別要對）：
        //   int n = sc.nextInt();       // 讀一個整數
        //   double x = sc.nextDouble(); // 讀一個小數
        //   String word = sc.next();    // 讀一個字串
        // 計算後印出答案：
        //   System.out.println(n);            // 印整數/字串並換行
        //   System.out.printf("%.2f\\n", x);  // 印小數到第 2 位（位數照題目）
    }
}
`,me=`// ===== `;function he(e,t){return e.map(e=>`${me}${e} =====\n${t[e]||$}`).join(`

`)}function ge(e){let t={};if(!e)return t;let n=e.split(/^\/\/ ===== (\S+) =====$/m);for(let e=1;e+1<n.length;e+=2)t[n[e]]=n[e+1].replace(/^\n/,``).replace(/\n+$/,`
`);return t}function _e({problemId:e,index:t,code:n,hint:r,profileId:a,onCodeChange:o,onAcChange:s,onAttempt:l}){let[u,d]=(0,E.useState)(null),[f,p]=(0,E.useState)(!1),[m,h]=(0,E.useState)(``),[g,_]=(0,E.useState)(!1),[v,x]=(0,E.useState)(null),[C,D]=(0,E.useState)(``),[O,k]=(0,E.useState)(0),A=(0,E.useCallback)(()=>{c(`/api/oj/problems/${encodeURIComponent(e)}`).then(t=>{let n=t;d(n.problem),k((n.mySubmissions||[]).filter(e=>e.verdict!==`AC`).length);let r=(n.mySubmissions||[]).some(e=>e.verdict===`AC`);p(r),s(e,r)}).catch(e=>h(e.message||`判題題目載入失敗。`))},[e]);return(0,E.useEffect)(A,[A]),(0,Q.jsxs)(`div`,{className:`rounded-2xl border p-4`,children:[(0,Q.jsxs)(`div`,{className:`flex flex-wrap items-center gap-2`,children:[(0,Q.jsxs)(`h4`,{className:`font-bold`,children:[`題目 `,t+1,u?`：${u.title}`:``]}),u&&(0,Q.jsxs)(Q.Fragment,{children:[(0,Q.jsx)(`span`,{className:`rounded-full bg-slate-100 px-2 py-0.5 text-xs`,children:u.difficulty}),(0,Q.jsxs)(`span`,{className:`rounded-full bg-slate-100 px-2 py-0.5 text-xs`,children:[`共 `,u.testCount,` 組測資`]})]}),f&&(0,Q.jsx)(`span`,{className:`rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800`,children:`已 AC`})]}),m&&(0,Q.jsx)(`p`,{className:`mt-2 text-sm text-red-600`,children:m}),!u&&!m&&(0,Q.jsx)(`p`,{className:`mt-2 text-sm text-muted-foreground`,children:`判題題目載入中…`}),u&&(0,Q.jsxs)(Q.Fragment,{children:[(0,Q.jsx)(`p`,{className:`mt-2 whitespace-pre-wrap text-sm`,children:u.statement}),(0,Q.jsxs)(`p`,{className:`mt-2 text-sm`,children:[(0,Q.jsx)(`span`,{className:`font-medium`,children:`輸入：`}),u.inputSpec]}),(0,Q.jsxs)(`p`,{className:`mt-1 text-sm`,children:[(0,Q.jsx)(`span`,{className:`font-medium`,children:`輸出：`}),u.outputSpec]}),(0,Q.jsxs)(`p`,{className:`mt-1 text-sm text-muted-foreground`,children:[`限制：`,u.constraints]}),(0,Q.jsx)(`div`,{className:`mt-2 grid gap-3 sm:grid-cols-2`,children:u.samples.map((e,t)=>(0,Q.jsxs)(`div`,{children:[(0,Q.jsxs)(`p`,{className:`text-sm font-medium`,children:[`範例輸入 `,t+1]}),(0,Q.jsx)(`pre`,{className:`overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100`,children:e.input}),(0,Q.jsxs)(`p`,{className:`mt-1 text-sm font-medium`,children:[`範例輸出 `,t+1]}),(0,Q.jsx)(`pre`,{className:`overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100`,children:e.output})]},t))})]}),(0,Q.jsx)(`label`,{className:`mt-3 block text-sm font-medium`,children:`判題程式（Java，class 名稱固定 Main，讀 stdin 印 stdout）`}),(0,Q.jsx)(`div`,{className:`mt-1`,children:(0,Q.jsx)(fe,{value:n,onChange:o,rows:12,label:`判題程式 ${e}`})}),(0,Q.jsxs)(`div`,{className:`mt-2 flex flex-wrap items-center gap-2`,children:[(0,Q.jsx)(`button`,{onClick:async()=>{if(!g){_(!0),x(null),D(``);try{let t=await i(`/api/oj/submit`,{problemId:e,code:n});x(t),t.verdict!==`AC`&&k(e=>e+1);let r=t.verdict===`AC`||f;t.verdict===`AC`&&(p(!0),s(e,!0)),l(e,n,r)}catch(e){D(e instanceof Error?e.message:`判題失敗，請稍後再試。`)}finally{_(!1)}}},disabled:g||!u,className:`rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50`,children:g?`判題中（約 5–15 秒）…`:`送出判題`}),(0,Q.jsx)(`span`,{className:`text-xs text-muted-foreground`,children:`送出間隔至少 10 秒，每日上限 100 次。編輯會自動保存草稿。`}),(0,Q.jsx)(`button`,{onClick:()=>{window.confirm(`還原範本會清掉這題目前的程式（草稿也會清除），確定嗎？`)&&(T(`judge:${e}`,a),o($))},className:`rounded-xl border px-3 py-1 text-sm`,children:`還原範本`}),(0,Q.jsx)(b,{problemId:e,title:u?.title,code:n,verdict:v?.verdict})]}),(0,Q.jsx)(y,{hint:r}),C&&(0,Q.jsx)(`p`,{className:`mt-2 text-sm text-red-600`,children:C}),v&&(0,Q.jsx)(S,{result:v}),(0,Q.jsx)(w,{problemId:e,failedAttempts:O,ac:f})]})}function ve({lesson:e,profileId:n,record:r,onPassed:i}){let a=e.judgeProblemIds,[o,s]=(0,E.useState)(()=>{let e={};for(let t of a){let r=x(`judge:${t}`,n);r!=null&&(e[t]=r)}return e}),[c,l]=(0,E.useState)({}),[u,f]=(0,E.useState)(``),p=(0,E.useRef)(!1),m=(0,E.useRef)(!1),_=(0,E.useRef)({});_.current=o;let v=(0,E.useRef)({});v.current=c,(0,E.useEffect)(()=>{if(p.current||!r)return;p.current=!0;let e=ge(r.code);Object.keys(e).length>0&&s(t=>({...e,...t})),r.passed&&(m.current=!0)},[r]);let y=(0,E.useCallback)(async(t,r)=>{if(n)try{await h(e.id,he(a,t),r,{acProblems:a.filter(e=>v.current[e]).length,totalProblems:a.length}),f(``),r&&(await g(e.id,n),i())}catch(e){f(`判題結果已顯示，但保存進度失敗：`+(e instanceof Error?e.message:`未知錯誤`))}},[e.id,a,n,i]),b=(0,E.useCallback)((e,t)=>{l(r=>{if(r[e]===t)return r;let i={...r,[e]:t};return a.every(e=>i[e])&&!m.current&&n&&(m.current=!0,v.current=i,y(_.current,!0)),i})},[a,n,y]),S=(0,E.useCallback)((e,t,n)=>{let r={..._.current,[e]:t},i={...v.current,[e]:n};v.current=i;let o=a.every(e=>i[e]);o&&(m.current=!0),y(r,o)},[a,y]),w=a.filter(e=>c[e]).length,T=w===a.length;return(0,Q.jsxs)(`section`,{className:`space-y-3`,children:[(0,Q.jsxs)(`div`,{className:`rounded-2xl border p-4`,children:[(0,Q.jsx)(`h3`,{className:`text-lg font-bold`,children:`驗收任務：判題`}),(0,Q.jsx)(`p`,{className:`mt-1 text-sm`,children:e.taskIntro}),(0,Q.jsxs)(`p`,{className:`mt-2 text-sm font-medium`,children:[`驗收條件：本課 `,a.length,` 題全部 AC 即完成本課。目前已 AC `,w,` /`,` `,a.length,` 題。`,T&&(0,Q.jsx)(`span`,{className:`ml-2 font-bold text-green-700`,children:`全部通過，本課完成！`})]}),T&&e.number<20&&d[e.number]&&(0,Q.jsx)(`p`,{className:`mt-2`,children:(0,Q.jsxs)(t,{to:`/learn/${d[e.number].id}`,className:`font-medium text-blue-700 underline`,children:[`前往第 `,e.number+1,` 課：`,d[e.number].title,` →`]})}),!n&&(0,Q.jsx)(`p`,{className:`mt-2 text-sm text-amber-700`,children:`請先建立帳號，判題與完成進度才會記在你的帳號上。`}),u&&(0,Q.jsx)(`p`,{className:`mt-2 text-sm text-red-600`,children:u})]}),a.map((t,r)=>(0,Q.jsx)(_e,{problemId:t,index:r,code:o[t]??$,hint:e.judgeHints[t],profileId:n,onCodeChange:e=>{C(`judge:${t}`,n,e),s(n=>({...n,[t]:e}))},onAcChange:b,onAttempt:S},t))]})}var ye={not_configured:`伺服器未設定`,rate_limited:`伺服器限流（5 秒一次），等幾秒再送出可走伺服器真編譯`,unreachable:`伺服器連不上`,server_error:`伺服器回應錯誤`,bad_response:`伺服器回應格式異常`,not_logged_in:`未登入練習`};function be(e){if(e.mode===`server`)return`伺服器真編譯`;let t=e.reason?ye[e.reason]||e.reason:``;return`瀏覽器備援`+(t?`（`+t+`）`:``)}function xe(e,t,n){let r=e.getContext(`2d`);if(!r)return;let i=e.width,a=e.height;r.fillStyle=`#16261a`,r.fillRect(0,0,i,a),r.strokeStyle=`rgba(148, 163, 184, 0.10)`,r.lineWidth=1,r.beginPath();for(let e=40;e<i;e+=40)r.moveTo(e,0),r.lineTo(e,a);for(let e=40;e<a;e+=40)r.moveTo(0,e),r.lineTo(i,e);if(r.stroke(),r.strokeStyle=`rgba(226, 232, 240, 0.45)`,r.lineWidth=2,r.strokeRect(8,8,i-16,a-16),t.length===0){r.fillStyle=`#e2e8f0`,r.font=`14px sans-serif`,r.textAlign=`center`,r.fillText(`尚無軌跡（程式編譯失敗或未執行）`,i/2,a/2);return}let o=-.5,s=.5,c=-.5,l=.5;for(let e of t)o=Math.min(o,e.x),s=Math.max(s,e.x),c=Math.min(c,e.y),l=Math.max(l,e.y);let u=.4;o-=u,s+=u,c-=u,l+=u;let d=a-40,f=Math.min((i-60)/Math.max(.1,s-o),(d-24)/Math.max(.1,l-c)),p=30+(i-60-f*(s-o))/2,m=24+(d-24-f*(l-c))/2,h=e=>p+(e-o)*f,g=e=>m+(l-e)*f,_=(e,n,i)=>{r.strokeStyle=n,r.lineWidth=i,r.beginPath(),t.slice(0,e+1).forEach((e,t)=>{t===0?r.moveTo(h(e.x),g(e.y)):r.lineTo(h(e.x),g(e.y))}),r.stroke()};_(t.length-1,`rgba(245, 166, 35, 0.25)`,2),_(n,`rgba(245, 166, 35, 0.9)`,3);let v=t[Math.min(n,t.length-1)],y=h(v.x),b=g(v.y);r.save(),r.translate(y,b),r.fillStyle=`rgba(0, 0, 0, 0.4)`,r.beginPath(),r.ellipse(3,5,27.28,18.48,0,0,Math.PI*2),r.fill(),r.rotate(-v.headingDeg*Math.PI/180),r.fillStyle=`#2563eb`,r.fillRect(-22,-16.72,44,33.44),r.fillStyle=`#1f2937`,r.fillRect(-19,-16.72+3,38,33.44-6),r.fillStyle=`#0a0a0a`,r.fillRect(-18.2,-17.96,10,6),r.fillRect(8.2,-17.96,10,6),r.fillRect(-18.2,11.96,10,6),r.fillRect(8.2,11.96,10,6),r.fillStyle=`#f5a623`,r.beginPath(),r.moveTo(20,0),r.lineTo(10,-6),r.lineTo(10,6),r.closePath(),r.fill(),r.restore();let x=Math.max(0,Math.min(5,Math.round(v.ballsStored)));for(let e=0;e<x;e++)r.fillStyle=`#facc15`,r.strokeStyle=`#a16207`,r.lineWidth=2,r.beginPath(),r.arc(y-(x-1)*11+e*22,b+34,9,0,Math.PI*2),r.fill(),r.stroke();r.fillStyle=`rgba(2, 6, 23, 0.80)`,r.fillRect(0,a-26,i,26),r.fillStyle=`#e2e8f0`,r.font=`13px sans-serif`,r.textAlign=`left`,r.fillText(`t `+v.t.toFixed(1)+`s　位置 (`+v.x.toFixed(2)+`, `+v.y.toFixed(2)+`)　朝向 `+v.headingDeg.toFixed(0)+`°　球 `+Math.round(v.ballsStored)+`　轉速 `+Math.round(v.rpm)+` RPM　tx `+v.tx.toFixed(1)+`°　分數 `+Math.round(v.score)+(v.phase?`　手動`:``),12,a-8)}function Se({lesson:e,task:n,profileId:a,record:o,onPassed:s}){let c=D[e.id]??n.starter,[l,u]=(0,E.useState)(c),[f,p]=(0,E.useState)(!1),[m,v]=(0,E.useState)(``),[y,S]=(0,E.useState)(null),[w,O]=(0,E.useState)(``),[k,A]=(0,E.useState)(null),[j,M]=(0,E.useState)(!1),[N,P]=(0,E.useState)(0),[F,I]=(0,E.useState)(!1),L=(0,E.useRef)(null),R=(0,E.useRef)(null),z=(0,E.useRef)(!1),B=(0,E.useRef)(!1);(0,E.useEffect)(()=>{z.current=!1,B.current=!1;let t=x(`lesson:${e.id}:sim`,a);return t!=null&&oe(t)?(M(!0),u(c)):(M(!1),u(t??c)),v(``),S(null),O(``),A(null),P(0),I(!1),()=>{R.current?.abort(),R.current=null}},[n]),(0,E.useEffect)(()=>{o&&!z.current&&(z.current=!0,A(o.attempts),o.code&&!B.current&&x(`lesson:${e.id}:sim`,a)==null&&(oe(o.code)?M(!0):u(o.code)))},[o]),(0,E.useEffect)(()=>{let e=L.current;if(e){if(y)xe(e,y.trajectory||[],N);else{let t=n.create(),r=e.getContext(`2d`);r&&t.draw(r,e.width,e.height)}}},[n,y,N]),(0,E.useEffect)(()=>{if(!F||!y)return;let e=setInterval(()=>{P(e=>{let t=(y.trajectory||[]).length-1;return e>=t?(I(!1),e):Math.min(t,e+2)})},50);return()=>clearInterval(e)},[F,y]);let V=(0,E.useCallback)(()=>{R.current?.abort(),R.current=null,p(!1),I(!1)},[]),H=()=>{V(),v(``),S(null),P(0)},U=async(t,n,r)=>{if(a)try{let i=await h(e.id,t,n,r||null);i&&A(i.attempts),O(``),n&&(await g(e.id,a),s())}catch(e){O(`驗收結果已顯示，但保存進度失敗：`+(e instanceof Error?e.message:`未知錯誤`))}},ee=async()=>{if(f)return;let t=l;v(``),S(null),O(``),I(!1),P(0),p(!0);let o=new AbortController;R.current=o;try{let s=null;if(a)try{let r=await i(`/api/sim/run`,{lessonId:e.id,code:t});r.mode===`server`?s=r:r.mode===`fallback`&&(s=await Z(n,t,{signal:o.signal,reason:r.reason}))}catch(e){let i=e instanceof r?e.data:null;if(i&&i.mode===`server`)s=i;else if(i&&i.mode===`fallback`)s=await Z(n,t,{signal:o.signal,reason:i.reason});else throw e}else s=await Z(n,t,{signal:o.signal,reason:`not_logged_in`});if(!s)throw Error(`驗收回應格式異常，請稍後再試。`);if(o.signal.aborted)return;S(s),P(0),U(t,!!s.passed,s.metrics)}catch(e){if(e instanceof Error&&e.name===`AbortError`)return;let n=e instanceof Error?e.message:`驗收失敗，請稍後再試。`;v(n),U(t,!1)}finally{R.current===o&&(R.current=null),p(!1)}},W=y?.trajectory||[],G=y?Object.entries(y.dashboard||{}):[];return(0,Q.jsxs)(`section`,{className:`space-y-3 rounded-2xl border p-4`,children:[(0,Q.jsxs)(`div`,{className:`flex flex-wrap items-center gap-2`,children:[(0,Q.jsx)(`h3`,{className:`text-lg font-bold`,children:`驗收任務：寫子系統程式控制機器人`}),o?.passed&&(0,Q.jsx)(`span`,{className:`rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800`,children:`已通過驗收`}),k!=null&&k>0&&(0,Q.jsxs)(`span`,{className:`rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600`,children:[`已嘗試 `,k,` 次`]}),y&&(0,Q.jsx)(`span`,{className:`rounded-full px-2 py-0.5 text-xs font-bold ${y.mode===`server`?`bg-blue-100 text-blue-800`:`bg-amber-100 text-amber-800`}`,children:be(y)})]}),(0,Q.jsx)(`p`,{className:`text-sm`,children:e.taskIntro}),j&&(0,Q.jsx)(`p`,{className:`rounded-lg bg-amber-50 p-3 text-sm text-amber-800`,children:`驗收已改版：現在寫 WPILib 風格子系統程式（periodic()），方向慣例照真機。 你之前的 calculate 版程式未還原覆蓋新範本，請照下方 starter 重新完成； 舊版通過紀錄保留。`}),(0,Q.jsxs)(`div`,{className:`rounded-lg bg-slate-50 p-3 text-sm`,children:[(0,Q.jsx)(`p`,{className:`font-medium`,children:`驗收條件`}),(0,Q.jsx)(`p`,{className:`mt-1`,children:n.goal}),(0,Q.jsx)(`ul`,{className:`mt-2 list-disc space-y-0.5 pl-5 text-slate-600`,children:n.apiDoc.map((e,t)=>(0,Q.jsx)(`li`,{children:e},t))}),(0,Q.jsx)(`p`,{className:`mt-2 text-xs text-slate-500`,children:`誠實說明：驗收用的是 harness stub（教學用假 WPILib/REV API），不是真 WPILib；寫法與方向慣例照真機（gyro 逆時針正、arcadeDrive zRotation 正值向左、搖桿上推為負），程式可匯出真 WPILib 專案，上實機仍需調整 CAN ID、馬達與感測器接線。送出優先走伺服器真編譯；伺服器不可用時 改走瀏覽器備援（只支援 starter 形狀的子集，不支援陣列/泛型等寫法）， 模式會以徽章明示。`})]}),(0,Q.jsx)(`canvas`,{ref:L,width:640,height:360,className:`w-full rounded-lg border bg-slate-900`}),y&&W.length>1&&(0,Q.jsxs)(`div`,{className:`flex flex-wrap items-center gap-2`,children:[(0,Q.jsx)(`button`,{onClick:()=>{!F&&N>=W.length-1&&P(0),I(!F)},className:`rounded-xl border px-3 py-1 text-sm`,children:F?`暫停重播`:`播放重播`}),(0,Q.jsx)(`input`,{type:`range`,min:0,max:W.length-1,value:N,onChange:e=>{I(!1),P(Number(e.target.value))},"aria-label":`軌跡重播進度`,className:`min-w-40 flex-1`}),(0,Q.jsxs)(`span`,{className:`text-xs text-muted-foreground`,children:[`軌跡 `,N+1,` / `,W.length,` 幀`]})]}),(0,Q.jsx)(`label`,{className:`block text-sm font-medium`,children:`你的子系統程式（WPILib 風格 Java，邏輯寫在 periodic()）`}),(0,Q.jsx)(fe,{value:l,onChange:t=>{B.current=!0,C(`lesson:${e.id}:sim`,a,t),u(t)},rows:22,label:`子系統程式編輯器`}),(0,Q.jsxs)(`div`,{className:`flex flex-wrap items-center gap-2`,children:[(0,Q.jsx)(`button`,{onClick:ee,disabled:f,className:`rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50`,children:f?`驗收中…`:`送出驗收`}),(0,Q.jsx)(`button`,{onClick:V,disabled:!f,className:`rounded-xl border px-4 py-2 text-sm disabled:opacity-50`,children:`停止`}),(0,Q.jsx)(`button`,{onClick:H,className:`rounded-xl border px-4 py-2 text-sm`,children:`重置結果`}),(0,Q.jsx)(`button`,{onClick:()=>{window.confirm(`還原範本會清掉目前編輯的程式（草稿也會清除），確定嗎？`)&&(B.current=!0,T(`lesson:${e.id}:sim`,a),M(!1),u(c))},className:`rounded-xl border px-4 py-2 text-sm`,children:`還原範本`}),(0,Q.jsx)(`span`,{className:`text-xs text-muted-foreground`,children:`編輯會自動保存草稿，重新整理不會消失。`}),!a&&(0,Q.jsx)(`span`,{className:`text-xs text-amber-700`,children:`未登入可練習（瀏覽器備援），但驗收結果不會保存；請先建立帳號。`})]}),m&&(0,Q.jsx)(`p`,{className:`rounded-lg bg-red-50 p-3 text-sm text-red-700`,children:m}),w&&(0,Q.jsx)(`p`,{className:`text-sm text-red-600`,children:w}),y&&(0,Q.jsxs)(`div`,{className:`space-y-2 rounded-lg p-3 text-sm ${y.passed?`bg-green-50 text-green-800`:`bg-amber-50 text-amber-800`}`,children:[(0,Q.jsxs)(`p`,{className:`font-medium`,children:[y.passed?`通過驗收！`:`未通過。`,y.message,(0,Q.jsx)(`span`,{className:`ml-2 rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold`,children:be(y)})]}),y.metrics&&Object.keys(y.metrics).length>0&&(0,Q.jsxs)(`p`,{children:[`表現：`,_(y.metrics)]}),y.assertions&&y.assertions.length>0&&(0,Q.jsx)(`ul`,{className:`space-y-1`,children:y.assertions.map((e,t)=>(0,Q.jsxs)(`li`,{className:e.passed?``:`font-medium`,children:[e.passed?`✓`:`✗`,` `,e.name,(0,Q.jsxs)(`span`,{className:`text-slate-600`,children:[` — `,e.detail]})]},t))}),y.passed&&e.number<20&&(0,Q.jsx)(`p`,{children:(0,Q.jsxs)(t,{to:`/learn/${d[e.number]?.id}`,className:`font-medium text-blue-700 underline`,children:[`前往第 `,e.number+1,` 課 →`]})}),(0,Q.jsxs)(`details`,{className:`rounded-lg border bg-white/60 p-3 text-slate-700`,children:[(0,Q.jsx)(`summary`,{className:`cursor-pointer font-medium`,children:`除錯面板`}),y.compileError&&(0,Q.jsxs)(`div`,{className:`mt-2`,children:[(0,Q.jsx)(`p`,{className:`font-medium text-red-700`,children:`編譯錯誤`}),(0,Q.jsx)(`pre`,{className:`mt-1 overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100`,children:y.compileError})]}),G.length>0&&(0,Q.jsxs)(`div`,{className:`mt-2`,children:[(0,Q.jsx)(`p`,{className:`font-medium`,children:`Dashboard 數值`}),(0,Q.jsx)(`ul`,{className:`mt-1 grid gap-x-4 sm:grid-cols-2`,children:G.map(([e,t])=>(0,Q.jsxs)(`li`,{className:`font-mono text-xs`,children:[e,` = `,typeof t==`number`?Number(t.toFixed(4)):String(t)]},e))})]}),y.log&&y.log.length>0&&(0,Q.jsxs)(`div`,{className:`mt-2`,children:[(0,Q.jsx)(`p`,{className:`font-medium`,children:`程式輸出（log）`}),(0,Q.jsx)(`pre`,{className:`mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-2 font-mono text-xs text-slate-100`,children:y.log.join(`
`)})]}),!y.compileError&&G.length===0&&(!y.log||y.log.length===0)&&(0,Q.jsx)(`p`,{className:`mt-2 text-slate-500`,children:`無編譯錯誤、Dashboard 數值與程式輸出。用 SmartDashboard.putNumber 或 System.out.println 可以在這裡看到除錯資訊。`})]})]}),(0,Q.jsxs)(`details`,{className:`rounded-lg border p-3 text-sm`,children:[(0,Q.jsx)(`summary`,{className:`cursor-pointer font-medium`,children:`提示`}),(0,Q.jsx)(`p`,{className:`mt-2 text-slate-600`,children:n.hint})]}),(0,Q.jsx)(`div`,{children:(0,Q.jsx)(b,{problemId:`第 ${e.number} 課模擬驗收`,title:e.title,code:l})})]})}function Ce({profileId:e,studentName:t}){let[n,r]=(0,E.useState)(!1),[i,a]=(0,E.useState)(``),[o,s]=(0,E.useState)(null);return(0,E.useEffect)(()=>{if(!e)return;let t=!1;return v().then(e=>{t||s(m.filter(t=>e.byLesson[t]?.passedCode).length)}).catch(()=>{}),()=>{t=!0}},[e]),(0,Q.jsxs)(`section`,{className:`space-y-3 rounded-2xl border p-4`,children:[(0,Q.jsx)(`h3`,{className:`text-lg font-bold`,children:`匯出你的完整 WPILib 專案`}),(0,Q.jsxs)(`p`,{className:`text-sm`,children:[`把第 6–20 課通過驗收的子系統程式嵌入完整 WPILib 2026 專案 （build.gradle、settings.gradle、vendordeps、Main / Robot / RobotContainer / subsystems/*），下載成 zip。同名類別以最後一課版本為 正式檔、較早版本保存在 docs/student-history/；尚未通過的課以骨架標示， 完成後重新匯出即可補上。上實機前請依 zip 內的 README-實機調整.md 調整 CAN ID、馬達型號、感測器接線、陀螺儀與 Limelight 名稱。`,o!=null&&` 目前已通過 ${o} / ${m.length} 課模擬驗收。`]}),(0,Q.jsx)(`button`,{onClick:async()=>{if(!e)a(`請先建立帳號並登入，才能匯出你通過驗收的程式。`);else{r(!0),a(``);try{let e=await v(),n={};e.records.forEach(e=>{e.passedCode&&(n[e.lessonId]=e.passedCode)}),s(m.filter(e=>n[e]).length),f(n,t)}catch(e){a(`匯出失敗：`+(e instanceof Error?e.message:`未知錯誤`))}finally{r(!1)}}},disabled:n,className:`rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50`,children:n?`匯出中…`:`下載 WPILib 專案 (.zip)`}),i&&(0,Q.jsx)(`p`,{className:`text-sm text-red-600`,children:i})]})}function we(){let{lessonId:e}=n(),{profile:r}=a(),i=e?u(e):null,[o,s]=(0,E.useState)(null),[c,f]=(0,E.useState)(!1),[m,h]=(0,E.useState)(!1),g=(0,E.useCallback)(()=>{r&&i&&v().then(e=>{s(e.byLesson[i.id]||null),f(!0)}).catch(()=>{f(!0)})},[r,i?.id]);(0,E.useEffect)(()=>{s(null),f(!1),h(!1),g()},[g]);let _=(0,E.useCallback)(()=>{h(!0),g()},[g]);if(!i)return(0,Q.jsxs)(`div`,{className:`mx-auto max-w-6xl space-y-4 p-4`,children:[(0,Q.jsx)(`h1`,{className:`text-2xl font-bold`,children:`找不到這堂課`}),(0,Q.jsx)(t,{to:`/learn`,className:`text-blue-600 underline`,children:`← 回課程總覽`})]});let y=l(i.stageId),b=p[i.id],x=i.judgeProblemIds.length>0,S=m||!!o?.passed,C=d[i.number-2],w=d[i.number];return(0,Q.jsxs)(`div`,{className:`mx-auto max-w-6xl space-y-6 p-4`,children:[(0,Q.jsx)(t,{to:`/learn`,className:`text-sm text-blue-600 underline`,children:`← 回課程總覽`}),(0,Q.jsxs)(`div`,{children:[(0,Q.jsx)(`p`,{className:`text-sm text-muted-foreground`,children:y?.title}),(0,Q.jsxs)(`h1`,{className:`text-2xl font-bold`,children:[`第 `,i.number,` 課：`,i.title]}),(0,Q.jsx)(`p`,{className:`text-sm text-muted-foreground`,children:i.summary}),S&&(0,Q.jsx)(`span`,{className:`mt-2 inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800`,children:`已通過本課驗收`})]}),!r&&(0,Q.jsxs)(`div`,{className:`rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm`,children:[`請先建立帳號，驗收進度與程式才會記在你的帳號上。`,(0,Q.jsx)(t,{to:`/account`,className:`ml-2 font-medium text-blue-600 underline`,children:`前往建立帳號`})]}),(0,Q.jsx)(`section`,{className:`space-y-3 rounded-2xl border p-4`,children:i.content.map((e,t)=>(0,Q.jsx)(`p`,{className:`text-sm leading-relaxed`,children:e},t))}),i.details.length>0&&(0,Q.jsx)(`section`,{className:`space-y-3`,children:i.details.map((e,t)=>(0,Q.jsxs)(`div`,{className:`rounded-2xl border p-4`,children:[(0,Q.jsxs)(`h4`,{className:`font-bold`,children:[(0,Q.jsx)(`span`,{className:`mr-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-600`,children:de[e.kind]||e.kind}),e.title]}),e.body&&(0,Q.jsx)(`p`,{className:`mt-2 text-sm leading-relaxed`,children:e.body}),e.items&&e.items.length>0&&(e.kind===`steps`?(0,Q.jsx)(`ol`,{className:`mt-2 list-decimal space-y-1 pl-5 text-sm`,children:e.items.map((e,t)=>(0,Q.jsx)(`li`,{children:e},t))}):(0,Q.jsx)(`ul`,{className:`mt-2 list-disc space-y-1 pl-5 text-sm`,children:e.items.map((e,t)=>(0,Q.jsx)(`li`,{children:e},t))})),e.headers&&e.rows&&(0,Q.jsx)(`div`,{className:`mt-2 overflow-x-auto`,children:(0,Q.jsxs)(`table`,{className:`w-full border-collapse text-sm`,children:[(0,Q.jsx)(`thead`,{children:(0,Q.jsx)(`tr`,{children:e.headers.map((e,t)=>(0,Q.jsx)(`th`,{className:`border px-2 py-1 text-left`,children:e},t))})}),(0,Q.jsx)(`tbody`,{children:e.rows.map((e,t)=>(0,Q.jsx)(`tr`,{children:e.map((e,t)=>(0,Q.jsx)(`td`,{className:`border px-2 py-1`,children:e},t))},t))})]})})]},t))}),x?(0,Q.jsx)(ve,{lesson:i,profileId:r?.id||null,record:c?o:null,onPassed:_}):b?(0,Q.jsx)(Se,{lesson:i,task:b,profileId:r?.id||null,record:c?o:null,onPassed:_}):(0,Q.jsxs)(`section`,{className:`space-y-3 rounded-2xl border p-4`,children:[(0,Q.jsx)(`h3`,{className:`text-lg font-bold`,children:`驗收任務`}),(0,Q.jsx)(`p`,{className:`text-sm`,children:i.taskIntro}),(0,Q.jsx)(`p`,{className:`rounded-lg bg-amber-50 p-3 text-sm text-amber-800`,children:`本課模擬任務準備中，敬請期待。先讀完上面的概念與測驗，任務開放後再回來驗收。`})]}),i.number===20&&(0,Q.jsx)(Ce,{profileId:r?.id||null,studentName:r?.name}),(0,Q.jsx)(pe,{lesson:i,profileId:r?.id||null}),(0,Q.jsxs)(`nav`,{className:`flex flex-wrap items-center justify-between gap-2`,children:[C?(0,Q.jsxs)(t,{to:`/learn/${C.id}`,className:`rounded-xl border px-4 py-2 text-sm`,children:[`← 第 `,C.number,` 課：`,C.title]}):(0,Q.jsx)(`span`,{}),w&&(0,Q.jsxs)(t,{to:`/learn/${w.id}`,className:`rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white`,children:[`第 `,w.number,` 課：`,w.title,` →`]})]})]})}export{we as default};