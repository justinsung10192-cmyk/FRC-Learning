package frc.robot.subsystems;

// wpilib-1 wrong 測試程式（harness 行為判題）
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
    double waypoint = SmartDashboard.getNumber("WaypointIndex", 0);
    double distance = SmartDashboard.getNumber("Distance", 0);
    double headingError = SmartDashboard.getNumber("HeadingError", 0);
    double error = 3500 - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473.0 + error * 0.004, 0, 12));
    indexerMotor.set(0);
    intakeMotor.set(0);
    if (waypoint == 0) {
      double throttle = MathUtil.clamp(distance * 0.45, 0, 0.75);
      if (Math.abs(headingError) > 25 && throttle > 0.15) throttle = 0.15;
      drive.arcadeDrive(throttle, MathUtil.clamp(headingError * 0.02, -0.6, 0.6), false);
    } else if (waypoint == 1) {
      drive.arcadeDrive(0, 0, false);
      if (Math.abs(error) <= 50) indexerMotor.set(0.8);
    } else {
      drive.arcadeDrive(0, 0, false);
    }
  }
}
