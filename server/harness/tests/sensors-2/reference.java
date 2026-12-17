package frc.robot.subsystems;

// sensors-2 reference 測試程式（harness 行為判題）
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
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
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
    encoder.setDistancePerPulse(Math.PI * 0.1524 / (2048 * 8.45));
  }

  @Override
  public void periodic() {
    double error = SmartDashboard.getNumber("TargetDistance", 4) - encoder.getDistance();
    integral = MathUtil.clamp(integral + error * 0.02, -1.0, 1.0);
    double power = MathUtil.clamp(0.6 * error + 0.15 * integral - 0.12 * encoder.getRate(), -1, 1);
    leftMotor.set(power);
    rightMotor.set(power);
  }
}
