package frc.robot.subsystems;

// sensors-1 reference 測試程式（harness 行為判題）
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
    double metersPerTick = Math.PI * 0.1524 / (2048 * 8.45);
    double traveled = encoder.get() * metersPerTick;
    double error = SmartDashboard.getNumber("TargetDistance", 2.5) - traveled;
    double power = MathUtil.clamp(error * 0.6, -0.7, 0.7);
    leftMotor.set(power);
    rightMotor.set(power);
  }
}
