package frc.robot.subsystems;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ClimberSubsystem extends SubsystemBase {
  private final SparkMax armMotor = new SparkMax(10, MotorType.kBrushless);
  private final SparkMax leftWinchMotor = new SparkMax(7, MotorType.kBrushless);
  private final SparkMax rightWinchMotor = new SparkMax(8, MotorType.kBrushless);
  @Override
  public void periodic() {
    armMotor.set(0.7);
    leftWinchMotor.set(1);
    rightWinchMotor.set(1);
  }
}
