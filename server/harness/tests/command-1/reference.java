package frc.robot.subsystems;

// command-1 reference 測試程式（harness 行為判題）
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
  private final DigitalInput incomingSensor = new DigitalInput(2);

  @Override
  public void periodic() {
    indexerMotor.set(sensorA.get() ? 0.8 : 0);
    double ballsStored = SmartDashboard.getNumber("BallsStored", 0);
    intakeMotor.set(ballsStored < 5 ? 0.8 : 0);
  }
}
