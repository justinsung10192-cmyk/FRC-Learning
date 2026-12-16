package frc.robot.subsystems;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ClimberSubsystem extends SubsystemBase {
  private final SparkMax armMotor = new SparkMax(10, MotorType.kBrushless);
  private final SparkMax leftWinchMotor = new SparkMax(7, MotorType.kBrushless);
  private final SparkMax rightWinchMotor = new SparkMax(8, MotorType.kBrushless);
  private int ticks = 0;

  @Override
  public void periodic() {
    ticks++;
    double height = SmartDashboard.getNumber("ClimberHeight", 0);
    if (ticks < 85) {
      armMotor.set(0.7);
      leftWinchMotor.set(0);
      rightWinchMotor.set(0);
    } else {
      armMotor.set(0);
      double power = height < 1.0 ? 0.55 : height < 1.18 ? 0.35 : 0.22;
      leftWinchMotor.set(power);
      rightWinchMotor.set(power);
    }
  }
}
