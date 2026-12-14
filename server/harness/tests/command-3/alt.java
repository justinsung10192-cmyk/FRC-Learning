package frc.robot.subsystems;

// command-3 alt 測試程式（harness 行為判題）
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ShooterSubsystem extends SubsystemBase {
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private double integral = 0;

  @Override
  public void periodic() {
    double targetRpm = SmartDashboard.getNumber("TargetRpm", 3500);
    double error = targetRpm - flywheelMotor.getEncoder().getVelocity();
    integral = MathUtil.clamp(integral + error * 0.02, -1500, 1500);
    flywheelMotor.setVoltage(MathUtil.clamp(
        targetRpm / 473 + error * 0.003 + integral * 0.00002, 0, 12));
    indexerMotor.set(Math.abs(error) <= 80 ? 0.6 : 0);
  }
}
