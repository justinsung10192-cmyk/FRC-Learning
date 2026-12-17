package frc.robot.subsystems;

// 課 17：距離與角度計算——三個距離依序出現（2.0、3.5、5.0 公尺），各射 1 球全進（限時 40 秒）。
// SmartDashboard.getNumber("DistanceM", 0) 目前距離；目標轉速公式 targetRpm = 2200 + 400 * distanceM
// （2.0m→3000、3.5m→3600、5.0m→4200 RPM）。射進一球後距離與 tx 會重置到下一段。
// limelight tx 正值目標在右邊；arcadeDrive 的 zRotation 正值向左，瞄準符號想清楚。
// 命中：射出瞬間 |tx| < 1 度且轉速誤差 ≤ 100 RPM；每距離只有 1 球，打偏直接失敗。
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
    // TODO 1：每 tick 由 DistanceM 重算 targetRpm（距離會變！）
    // TODO 2：zRotation 依 tx 比例瞄準；voltage 前饋 + 回授控制到 targetRpm
    // TODO 3：indexer（feed）只在 |tx| 夠小且轉速接近 targetRpm 時開啟
  }
}
