package frc.robot.subsystems;

// git-2 reference 測試程式（harness 行為判題）
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.wpilibj.DigitalInput;
import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.Commands;
import edu.wpi.first.wpilibj2.command.button.CommandXboxController;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final XboxController controller = new XboxController(0);
  private final DigitalInput hasBallSensor = new DigitalInput(1);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");
  private int state = 0;

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    if (state == 0 && controller.getAButton()) state = 1;
    if (state == 1 && hasBallSensor.get()) state = 2;
    if (state == 2 && controller.getBButton()) state = 3;
    intakeMotor.set(0);
    indexerMotor.set(0);
    flywheelMotor.setVoltage(0);
    drive.arcadeDrive(0, 0, false);
    if (state == 1) {
      intakeMotor.set(0.8);
      indexerMotor.set(0.8);
    } else if (state == 3) {
      double tx = limelight.getEntry("tx").getDouble(0);
      drive.arcadeDrive(0, MathUtil.clamp(-tx * 0.04, -0.6, 0.6), false);
      double error = 3500 - flywheelMotor.getEncoder().getVelocity();
      flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473.0 + error * 0.004, 0, 12));
      if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50 && hasBallSensor.get()) {
        indexerMotor.set(0.8);
      }
    }
  }
}
