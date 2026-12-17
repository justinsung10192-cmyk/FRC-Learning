package frc.robot.subsystems;

// sensors-4 alt 測試程式（harness 行為判題）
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
  private double integral = 0;

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    double tx = limelight.getEntry("tx").getDouble(0);
    double z = MathUtil.clamp(-tx * 0.025, -0.45, 0.45);
    drive.tankDrive(-z, z, false);
    double targetRpm = SmartDashboard.getNumber("TargetRpm", 3500);
    double error = targetRpm - flywheelMotor.getEncoder().getVelocity();
    integral = MathUtil.clamp(integral + error * 0.02, -1500, 1500);
    flywheelMotor.setVoltage(MathUtil.clamp(
        targetRpm / 473 + error * 0.003 + integral * 0.00002, 0, 12));
    indexerMotor.set(Math.abs(tx) < 0.5 && Math.abs(error) <= 80 ? 0.65 : 0);
  }
}
