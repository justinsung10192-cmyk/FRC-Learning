package frc.robot.subsystems;

// ir-1 wrong 測試程式（harness 行為判題）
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
    flywheelMotor.setVoltage(targetRpm / 473);
  }
}
