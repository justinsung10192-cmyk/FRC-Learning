package frc.robot.subsystems;

// wpilib-2 reference 測試程式（harness 行為判題）
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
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
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
    // 編碼器已換算成公尺：getDistance() = 前進距離(m)，getRate() = 速度(m/s)
    encoder.setDistancePerPulse(Math.PI * 0.1524 / (2048 * 8.45));
  }

  @Override
  public void periodic() {
    double error = SmartDashboard.getNumber("TargetDistance", 3) - encoder.getDistance();
    double power = MathUtil.clamp(error * 0.55 - encoder.getRate() * 0.12, -0.85, 0.85);
    leftMotor.set(power);
    rightMotor.set(power);
  }
}
