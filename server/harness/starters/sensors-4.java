package frc.robot.subsystems;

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
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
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
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    // TODO 1：讀 tx，zRotation 依 tx 比例計算（注意符號！），夾在 -1~1 後 arcadeDrive
    // TODO 2：voltage 用課 14 的前饋 + 回授把飛輪控制到 TargetRpm
    // TODO 3：indexer（feed）只在 |tx| 夠小且轉速誤差夠小時開啟
  }
}
