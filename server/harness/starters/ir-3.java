package frc.robot.subsystems;

// 課 11：進球機構——開向場上的球並用 intake 吸入 1 顆（hasBallSensor 變 true），限時 15 秒。
// API：SmartDashboard.getNumber("BallDistance", 0) 球在車頭前方幾公尺（起始 2.2）；
//      hasBallSensor.get() 是否已吸到球；intakeMotor.set(power) > 0.3 視為開啟吸入；
//      drive.arcadeDrive(xSpeed, 0, false) 前進（1 約穩態 3 m/s，有慣性）。
// intake 沒開就撞上球，球會被車頭推著走；把球推出 5.5m 直接失敗。
import com.revrobotics.PersistMode;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.DigitalInput;

public class RobotProgram extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final DigitalInput hasBallSensor = new DigitalInput(1);

  public RobotProgram() {
    // DifferentialDrive 不會自動反轉右側：右側齒輪箱鏡像安裝，必須反轉右馬達
    // （REVLib 2026 寫法：SparkMaxConfig.inverted(true) + configure()）
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
  }

  @Override
  public void periodic() {
    // TODO 1：drive 依 BallDistance 決定（越接近球越慢，避免推走球）
    // TODO 2：intake 要在接近球之前就開啟（> 0.3 才吸得進去，吸入範圍球距 0.65m 內）
    // TODO 3：輸出都夾在 -1~1
  }
}
