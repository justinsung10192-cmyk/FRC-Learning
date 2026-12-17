package frc.robot.subsystems;

// 課 9：陀螺儀——起始角度 170 度，轉到 TargetAngle（-170 度）±2 度並穩定 0.5 秒（限時 10 秒）。
// 真 WPILib 慣例：gyro.getAngle() 逆時針為正，範圍 -180~180（轉過 180 會跳到 -180）。
// drive.arcadeDrive(0, zRotation, false)：zRotation 正值逆時針（向左轉），1 約 120 度/秒，有慣性。
// 關鍵：誤差 = 目標 - 目前角度 可能算出 -340 度，但最短路徑其實是逆時針 20 度；
//       誤差要先正規化到 -180~180。總轉角超過 60 度（繞遠路）直接失敗。
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.ADIS16470_IMU;

public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final ADIS16470_IMU gyro = new ADIS16470_IMU();

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    // TODO 1：誤差 error = SmartDashboard.getNumber("TargetAngle", -170) - gyro.getAngle()
    // TODO 2：把 error 正規化到 -180~180（while 迴圈加減 360，或 MathUtil.inputModulus）
    // TODO 3：zRotation 依 error 比例計算（error 正值 = 要逆時針轉），夾在 -1~1 後 arcadeDrive
  }
}
