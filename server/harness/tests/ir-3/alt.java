package frc.robot.subsystems;

// ir-3 alt 測試程式（harness 行為判題）
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.DigitalInput;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final DigitalInput hasBallSensor = new DigitalInput(1);

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    double ballDistance = SmartDashboard.getNumber("BallDistance", 0);
    intakeMotor.set(ballDistance < 1.2 ? 0.65 : 0);
    double power = MathUtil.clamp(ballDistance * 0.4, -0.3, 0.5);
    drive.tankDrive(power, power, false);
  }
}
