package frc.robot.subsystems;

import com.revrobotics.PersistMode;
import com.revrobotics.RelativeEncoder;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.config.SparkMaxConfig;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.wpilibj.ADIS16470_IMU;
import edu.wpi.first.wpilibj.Encoder;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

/**
 * 相容驗證代表程式 1（任務 C）：底盤子系統。
 * 以 SPEC 契約的硬體 ID 與 stub API 寫法撰寫，直接用真 WPILib 2026.2.2 +
 * REVLib 2026.0.5 jar 以 javac 編譯，證明簽名相容（見 ../../COMPATIBILITY.md）。
 * 注意兩個真 API 強制寫法：SparkMax 建構子必須帶 MotorType；
 * SmartDashboard.getNumber 必須帶預設值（第二參數）。
 */
public class DriveSubsystem extends SubsystemBase {
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final Encoder encoder = new Encoder(0, 1);
  private final ADIS16470_IMU gyro = new ADIS16470_IMU();
  private final RelativeEncoder leftEncoder = leftMotor.getEncoder();
  private final PIDController turnPid = new PIDController(0.02, 0.0, 0.001);

  public DriveSubsystem() {
    // 真機：DifferentialDrive 不會自動反轉右側，右馬達需以 SparkMaxConfig.inverted(true) 反轉
    // （依實際接線/齒輪箱方向確認；harness 若自動反轉會與真機行為不一致）。
    SparkMaxConfig rightConfig = new SparkMaxConfig();
    rightConfig.inverted(true).smartCurrentLimit(40);
    rightMotor.configure(rightConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
    encoder.setDistancePerPulse(0.001); // 實機依輪徑/齒比/編碼器解析度計算
    turnPid.enableContinuousInput(-180.0, 180.0);
    turnPid.setTolerance(2.0);
  }

  /** arcade 駕駛：xSpeed 前進為正，zRotation 逆時針（向左）為正。 */
  public void arcadeDrive(double xSpeed, double zRotation) {
    drive.arcadeDrive(
        MathUtil.applyDeadband(xSpeed, 0.05),
        MathUtil.clamp(zRotation, -1.0, 1.0));
  }

  public void tankDrive(double leftSpeed, double rightSpeed) {
    drive.tankDrive(leftSpeed, rightSpeed);
  }

  public void stop() {
    drive.stopMotor();
  }

  /** 陀螺儀 yaw 角（度），逆時針為正（依 IMU 安裝軸向）。 */
  public double getHeadingDeg() {
    return gyro.getAngle();
  }

  public double getGyroRate() {
    return gyro.getRate();
  }

  public void resetGyro() {
    gyro.reset();
  }

  public double getDistanceMeters() {
    return encoder.getDistance();
  }

  public int getEncoderTicks() {
    return encoder.get();
  }

  public void resetEncoder() {
    encoder.reset();
  }

  /** 左馬達內建編碼器速度（REVLib：RPM）。 */
  public double getLeftVelocityRpm() {
    return leftEncoder.getVelocity();
  }

  /** 用 PID 轉向 SmartDashboard 上的目標角度，回傳是否已到達。 */
  public boolean turnToDashboardTarget() {
    double targetDeg = SmartDashboard.getNumber("TargetHeadingDeg", 0.0);
    double output = turnPid.calculate(getHeadingDeg(), targetDeg);
    drive.arcadeDrive(0.0, output);
    return turnPid.atSetpoint();
  }

  @Override
  public void periodic() {
    SmartDashboard.putNumber("HeadingDeg", getHeadingDeg());
    SmartDashboard.putNumber("DistanceMeters", getDistanceMeters());
    SmartDashboard.putBoolean("TurnAtSetpoint", turnPid.atSetpoint());
  }
}
