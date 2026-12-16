package frc.robot.subsystems;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ControlPanelSubsystem extends SubsystemBase {
  private final SparkMax routerMotor = new SparkMax(6, MotorType.kBrushless);
  @Override
  public void periodic() { routerMotor.set(1); }
}
