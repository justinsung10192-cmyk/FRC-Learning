package frc.robot.subsystems;

// 課 10：PID 入門——開到 TargetDistance（4 公尺），停在 ±0.03 公尺內穩定 0.5 秒，
// 過衝不得超過 0.3 公尺（限時 12 秒）。地面是斜坡：power=0 時會以約 0.25 m/s 向後滑，
// 純 P 會有約 0.1m 穩態誤差，必須用 I 項消除；D 項（用速度）抑制過衝。
// API：encoder.getDistance() 位置 m、encoder.getRate() 速度 m/s；
//      也可用 edu.wpi.first.math.controller.PIDController。periodic 每 20ms 呼叫一次。
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.wpilibj.Encoder;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final Encoder encoder = new Encoder(0, 1);
  private double integral = 0;

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
    encoder.setDistancePerPulse(Math.PI * 0.1524 / (2048 * 8.45));
  }

  @Override
  public void periodic() {
    // TODO 1：誤差 error = 目標 - encoder.getDistance()；integral 累加 error * 0.02 並夾住防 windup
    // TODO 2：power = Kp*error + Ki*integral - Kd*encoder.getRate()
    // TODO 3：power 夾在 -1~1 後輸出到左右馬達（或 drive.arcadeDrive(power, 0, false)）
  }
}
