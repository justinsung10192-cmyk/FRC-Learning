package frc.robot.subsystems;

// 課 18：自動模式 15 秒——開出起始區（+5）→ 射 3 球（每球 +4）→ 開到球堆撿 2 球（每球 +2 練習計分），
// 總分達標 19 / 21。SmartDashboard：WaypointIndex 目前階段（模擬自動推進）、
// Distance 到目標點距離 m、HeadingError 夾角（正值目標在左邊/逆時針，與 arcadeDrive zRotation 同號）、
// BallsStored 車上球數、TargetRpm 飛輪目標 3500。
// 階段：0 開向路徑點（進 0.35m 內 +5）；1 原地射球（到速才 feed，indexer > 0.3 送球）；
//       2 開向球堆撿球（0.65m 內且 intake > 0.3，每 0.5 秒撿 1 球）；3 完成。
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

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    // TODO 1：階段 0/2 開車：throttle 依 Distance、zRotation 依 HeadingError（夾角大先減速轉向）
    // TODO 2：階段 1 停車射球：voltage 控制飛輪、到速才開 indexer feed
    // TODO 3：階段 2 記得開 intake；飛輪可以全程預轉省時間
  }
}
