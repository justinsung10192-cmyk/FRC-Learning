package frc.robot.subsystems;

// command-2 reference 測試程式（harness 行為判題）
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.DigitalInput;

public class IntakeSubsystem extends SubsystemBase {
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final DigitalInput sensorA = new DigitalInput(0);
  private final DigitalInput hasBallAtIntakeSensor = new DigitalInput(1);

  @Override
  public void periodic() {
    double ballsStored = SmartDashboard.getNumber("BallsStored", 0);
    if (hasBallAtIntakeSensor.get()) {
      intakeMotor.set(0);
      indexerMotor.set(0.8);
    } else if (ballsStored < 5) {
      intakeMotor.set(0.8);
      indexerMotor.set(0);
    } else {
      intakeMotor.set(0);
      indexerMotor.set(0);
    }
  }
}
