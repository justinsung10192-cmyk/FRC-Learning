package frc.robot.subsystems;

// ir-1 alt 測試程式（harness 行為判題）
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ShooterSubsystem extends SubsystemBase {
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private double integral = 0;
  private final edu.wpi.first.math.controller.PIDController pid =
      new edu.wpi.first.math.controller.PIDController(0.0025, 0.0004, 0);

  public ShooterSubsystem() {
    pid.setIntegratorRange(-3, 3);
  }

  @Override
  public void periodic() {
    double targetRpm = SmartDashboard.getNumber("TargetRpm", 3500);
    double voltage = targetRpm / 473
        + pid.calculate(flywheelMotor.getEncoder().getVelocity(), targetRpm);
    flywheelMotor.set(MathUtil.clamp(voltage, 0, 12) / 12.0);
  }
}
