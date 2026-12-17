package frc.robot.subsystems;

// 課 7：搖桿與 Arcade Drive——模擬駕駛推搖桿依序前往 3 個路徑點，你寫混控。
// 真 WPILib 慣例（與舊版不同，務必注意）：
//   controller.getLeftY() 上推為「負值」，前進量 = -getLeftY()
//   controller.getRightX() 右推為正值
//   drive.arcadeDrive(xSpeed, zRotation, squareInputs)：zRotation 正值 = 逆時針（向左轉），
//     所以想向右轉要給負值。兩參數版本預設 squareInputs=true。
// 搖桿有約 ±0.04 小抖動，記得死區（MathUtil.applyDeadband）。限時 25 秒。
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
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
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    // TODO 1：讀搖桿：前進量 = -controller.getLeftY()，右轉量 = controller.getRightX()
    // TODO 2：死區——絕對值小於約 0.05 視為 0（MathUtil.applyDeadband）
    // TODO 3：呼叫 drive.arcadeDrive(前進量, zRotation, false)，想清楚 zRotation 符號
  }
}
