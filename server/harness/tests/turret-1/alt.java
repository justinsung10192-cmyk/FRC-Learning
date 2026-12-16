package frc.robot.subsystems;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.networktables.NetworkTableInstance;

public class TurretSubsystem extends SubsystemBase {
  private final SparkMax turretMotor = new SparkMax(9, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");

  @Override
  public void periodic() {
    double tx = limelight.getEntry("tx").getDouble(0);
    double angle = SmartDashboard.getNumber("TurretAngle", 0);
    double targetRpm = SmartDashboard.getNumber("TargetRpm", 3500);
    double rpm = flywheelMotor.getEncoder().getVelocity();
    double power = MathUtil.clamp(tx * 0.04, -0.7, 0.7);
    if (angle > 112 && power > 0) power = 0;
    if (angle < -112 && power < 0) power = 0;
    turretMotor.set(power);
    double voltage = targetRpm / 473 + (targetRpm - rpm) * 0.003;
    flywheelMotor.setVoltage(MathUtil.clamp(voltage, 0, 12));
    boolean ready = Math.abs(tx) < 1.0 && Math.abs(rpm - targetRpm) < 70;
    indexerMotor.set(ready ? 0.7 : 0);
  }
}
