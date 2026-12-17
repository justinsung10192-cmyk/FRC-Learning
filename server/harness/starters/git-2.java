package frc.robot.subsystems;

// 課 19：按鈕綁定一鍵序列——駕駛按一下 A 鈕（吸球）機器人自動吸球；再按一下 B 鈕（射球）
// 自動瞄準（|tx| < 1 度）+ 飛輪到速後射進 1 球（限時 40 秒）。按鈕只按 0.5 秒，序列要自己 latch。
// API：controller.getAButton() / getBButton()（也可改用 CommandXboxController 的 Trigger 綁定，
//      見 import）；hasBallSensor.get() 是否吸到球；limelight tx 正值目標在右邊（起始 +13）；
//      arcadeDrive zRotation 正值向左，瞄準符號想清楚。
// 吸球：intake 與 indexer 同時開啟累計 1 秒吸到球（只開一個吸不到）。
// 注意：indexer 在射球時兼 feed 送球——吸到球後要停下 indexer，等瞄準到速再開，否則會立刻射偏。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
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
    // TODO 1：A 鈕被按時把 state 切到吸球序列；吸球中 intake 與 indexer 都要開
    // TODO 2：hasBall 後等 B 鈕，再把 state 切到射球序列（期間所有機構停下）
    // TODO 3：射球序列瞄準 tx、控制飛輪，|tx| 小且到速才開 indexer feed
  }
}
