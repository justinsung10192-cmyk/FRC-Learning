package frc.robot.subsystems;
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
  private double lastTargetRpm = 3200;

  public RobotProgram() {
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    double tx = limelight.getEntry("tx").getDouble(0);
    double ty = limelight.getEntry("ty").getDouble(0);
    double tv = limelight.getEntry("tv").getDouble(0);
    if (tv > 0.5) {
      double distance = 2.0 / Math.tan(Math.toRadians(25 + ty));
      lastTargetRpm = 2200 + 400 * distance;
    }
    double rpm = flywheelMotor.getEncoder().getVelocity();
    double voltage = lastTargetRpm / 473 + (lastTargetRpm - rpm) * 0.003;
    flywheelMotor.setVoltage(MathUtil.clamp(voltage, 0, 12));
    drive.arcadeDrive(0, MathUtil.clamp(-tx * 0.045, -0.7, 0.7), false);
    boolean ready = tv > 0.5 && Math.abs(tx) < 0.6 && Math.abs(rpm - lastTargetRpm) < 70;
    indexerMotor.set(ready ? 0.7 : 0);
  }
}
