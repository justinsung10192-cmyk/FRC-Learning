package frc.robot.subsystems;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import com.revrobotics.ColorSensorV3;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.I2C;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.util.Color;

public class ControlPanelSubsystem extends SubsystemBase {
  private final SparkMax routerMotor = new SparkMax(6, MotorType.kBrushless);
  private final ColorSensorV3 colorSensor = new ColorSensorV3(I2C.Port.kOnboard);

  @Override
  public void periodic() {
    double rotations = SmartDashboard.getNumber("ControlPanelRotations", 0);
    double target = SmartDashboard.getNumber("ControlPanelTargetColor", -1);
    double current = SmartDashboard.getNumber("ControlPanelCurrentColor", 0);
    Color seen = colorSensor.getColor();
    double power = 0;
    if (target < 0) {
      if (rotations < 2.6) power = 0.55;
      else if (rotations < 3.05) power = 0.18;
      else power = 0;
    } else {
      if (current != target) power = 0.16;
      else power = 0;
    }
    routerMotor.set(MathUtil.clamp(power, -1, 1));
  }
}
