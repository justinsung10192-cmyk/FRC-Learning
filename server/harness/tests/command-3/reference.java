package frc.robot.subsystems;

// command-3 reference 測試程式（harness 行為判題）
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ShooterSubsystem extends SubsystemBase {
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);

  @Override
  public void periodic() {
    double targetRpm = SmartDashboard.getNumber("TargetRpm", 3500);
    double error = targetRpm - flywheelMotor.getEncoder().getVelocity();
    flywheelMotor.setVoltage(MathUtil.clamp(targetRpm / 473 + error * 0.004, 0, 12));
    double ballsRemaining = SmartDashboard.getNumber("BallsRemaining", 0);
    indexerMotor.set(Math.abs(error) <= 50 && ballsRemaining > 0 ? 0.8 : 0);
  }
}
