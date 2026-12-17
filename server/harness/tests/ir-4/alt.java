package frc.robot.subsystems;

// ir-4 alt 測試程式（harness 行為判題）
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
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    int waypoint = (int) SmartDashboard.getNumber("WaypointIndex", 0);
    double distance = SmartDashboard.getNumber("Distance", 0);
    double headingError = SmartDashboard.getNumber("HeadingError", 0);
    double tx = limelight.getEntry("tx").getDouble(0);
    if (waypoint != lastWaypoint) {
      shootLatch = false;
      lastWaypoint = waypoint;
    }
    if (controller.getBButton()) shootLatch = true;
    double error = 3500 - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473.0 + error * 0.003, 0, 12));
    intakeMotor.set(0);
    indexerMotor.set(0);
    boolean driveStage = waypoint == 0 || waypoint == 2 || waypoint == 4;
    boolean shootStage = waypoint == 1 || waypoint == 3 || waypoint == 5;
    if (driveStage) {
      double throttle = MathUtil.clamp(distance * 0.35, 0, 0.65);
      if (Math.abs(headingError) > 30) throttle = Math.min(throttle, 0.12);
      drive.arcadeDrive(throttle, MathUtil.clamp(headingError * 0.015, -0.5, 0.5), false);
      if (waypoint != 0) {
        intakeMotor.set(0.65);
        indexerMotor.set(0.65);
      }
    } else if (shootStage) {
      double z = MathUtil.clamp(-tx * 0.03, -0.5, 0.5);
      drive.tankDrive(-z, z, false);
      boolean allowed = waypoint == 1 || shootLatch;
      if (allowed && Math.abs(tx) < 0.6 && Math.abs(error) <= 70) indexerMotor.set(0.7);
    } else {
      drive.stopMotor();
    }
  }
}
