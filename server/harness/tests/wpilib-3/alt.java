package frc.robot.subsystems;

// wpilib-3 alt 測試程式（harness 行為判題）
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.XboxController;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final XboxController controller = new XboxController(0);

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （setInverted 在 REVLib 2026 已 deprecated 但可編譯；真機建議改用 SparkMaxConfig.inverted(true)）
    rightMotor.setInverted(true);
  }

  @Override
  public void periodic() {
    double y = -controller.getLeftY();
    double x = controller.getRightX();
    if (Math.abs(y) < 0.08) y = 0;
    if (Math.abs(x) < 0.08) x = 0;
    double left = (y + x) * 0.9;
    double right = (y - x) * 0.9;
    double max = Math.max(Math.abs(left), Math.abs(right));
    if (max > 1) { left /= max; right /= max; }
    drive.tankDrive(left, right, false);
  }
}
