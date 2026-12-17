package frc.robot.subsystems;

// 課 8：編碼器——只用 encoder tick 數控制，開到 TargetDistance（2.5 公尺），
// 停在 ±0.05 公尺內並穩定停下（限時 12 秒）。
// API：encoder.get() 累計 tick（向前為正）；常數：2048 tick/馬達轉、
//      輪徑 0.1524 m（6 吋）、齒輪比 8.45（馬達轉 8.45 圈輪子轉 1 圈）。
//      輪子一圈走 Math.PI * 0.1524 公尺。
// 輸出：leftMotor.set(power) / rightMotor.set(power)（正值向前，有慣性滑行）。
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
  }

  @Override
  public void periodic() {
    // TODO 1：把 encoder.get() 的 tick 換算成已走公尺數（注意齒輪比！）
    // TODO 2：誤差 = SmartDashboard.getNumber("TargetDistance", 2.5) - 已走距離
    // TODO 3：依誤差給 power（越接近越小），夾在 -1~1 後輸出到左右馬達
  }
}
