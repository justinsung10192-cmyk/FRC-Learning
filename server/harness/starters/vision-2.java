package frc.robot.subsystems;

// 課 23：視覺辨識擴充——ty 估距、tx 自動瞄準、tv 確認後射球，兩距離各 1 球。
// API：limelight tx（正=目標在右）、ty（垂直偏移）、tv（看到目標 1/0）；
//      距離 = (2.6-0.6) / tan(25°+ty)，目標轉速 = 2200 + 400×距離；
//      drive.arcadeDrive(0, zRotation, false) 瞄準（z 正向左，tx 正給負）；
//      flywheelMotor.setVoltage(v)；indexerMotor >0.3 送球。
// 光線干擾 tv 會閃斷：tv=0 時 tx/ty 不可信，禁止射球。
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

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");

  public RobotProgram() {
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    // TODO 1：讀 tx/ty/tv；tv=1 才用 ty 公式算距離與目標轉速
    // TODO 2：zRotation 依 tx 比例瞄準；voltage 前饋+回授控制飛輪
    // TODO 3：indexer 只在 tv=1、|tx| 夠小、轉速到速時開啟
  }
}
