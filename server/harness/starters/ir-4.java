package frc.robot.subsystems;

// 課 20：完整比賽——自動 15 秒（開出起始區 +5、射 3 球每球 +4、撿 2 球不計分）接手動
// （按 B 射球鈕一鍵瞄準射 2 球、再撿 2 球、再射 2 球，手動每球 +2），總分達標 21 / 25（限時 45 秒）。
// SmartDashboard：Phase（0 自動/1 手動）、WaypointIndex 階段、Distance/HeadingError（正值目標在左邊）、
// BallsStored、TargetRpm。limelight tx 正值目標在右邊；arcadeDrive zRotation 正值向左。
// 階段：0 開出起始區 → 1 自動射 3 球（tx 起始 +7）→ 2 撿 2 球（intake+indexer 都開）
//       → 3 手動射球（等 B 鈕觸發，tx -11）→ 4 再撿 2 球 → 5 手動再射（tx +10）→ 6 完成。
// 自動 15 秒一到未做完直接跳階段 3，沒拿到的分數補不回來。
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
import edu.wpi.first.wpilibj.XboxController;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final XboxController controller = new XboxController(0);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");
  private boolean shootLatch = false;
  private double lastWaypoint = -1;

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    // TODO 1：開車段（階段 0、2、4）：throttle 依 Distance、zRotation 依 HeadingError，
    //         撿球段同時開 intake 與 indexer
    // TODO 2：射球段（1、3、5）：瞄準 tx、控制飛輪，|tx| 小且到速才開 indexer feed
    // TODO 3：手動射球段要等 B 鈕觸發後才射（shootLatch，換段時重置）
  }
}
