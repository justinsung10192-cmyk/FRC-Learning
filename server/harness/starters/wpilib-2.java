package frc.robot.subsystems;

// 課 6：馬達控制器——直行到 SmartDashboard 的 TargetDistance（3 公尺），
// 停在 ±0.15 公尺內並穩定停下（限時 10 秒）。衝出練習區（>5m 或倒退 >1m）失敗。
// API：encoder.getDistance() 已走公尺、encoder.getRate() 速度 m/s、
//      SmartDashboard.getNumber("TargetDistance", 3) 目標距離、
//      leftMotor.set(power) / rightMotor.set(power)（-1~1，正值向前，1 約穩態 3 m/s）
// 馬達有慣性：power 歸零後還會滑行；左右馬達有約 ±0.5% 小偏差。
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.Encoder;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final Encoder encoder = new Encoder(0, 1);

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
    // 編碼器已換算成公尺：getDistance() = 前進距離(m)，getRate() = 速度(m/s)
    encoder.setDistancePerPulse(Math.PI * 0.1524 / (2048 * 8.45));
  }

  @Override
  public void periodic() {
    // TODO 1：誤差 = 目標距離 - encoder.getDistance()
    // TODO 2：依誤差決定 power（越接近目標越小），並考慮 encoder.getRate() 與慣性滑行
    // TODO 3：power 夾在 -1~1（MathUtil.clamp），左右馬達給相同輸出
  }
}
