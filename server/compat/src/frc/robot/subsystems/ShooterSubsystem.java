package frc.robot.subsystems;

import com.revrobotics.RelativeEncoder;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import com.revrobotics.spark.SparkMax;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.networktables.NetworkTableEntry;
import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.wpilibj.DigitalInput;
import edu.wpi.first.wpilibj.Timer;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

/**
 * 相容驗證代表程式 2（任務 C）：射手子系統。
 * SparkMax setVoltage + 內建編碼器 RPM + Limelight NetworkTables（tx/ty/tv）
 * + DigitalInput 球感測 + Timer，皆以 SPEC 契約寫法對真 jar 編譯。
 * 注意：NetworkTableEntry.getDouble 必須帶預設值；getNumber 同理。
 */
public class ShooterSubsystem extends SubsystemBase {
  private final SparkMax flywheel = new SparkMax(5, MotorType.kBrushless);
  private final SparkMax indexer = new SparkMax(4, MotorType.kBrushless);
  private final RelativeEncoder flywheelEncoder = flywheel.getEncoder();
  private final DigitalInput ballSensor = new DigitalInput(2);
  private final PIDController rpmPid = new PIDController(0.002, 0.0, 0.0);
  private final Timer spinUpTimer = new Timer();

  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");
  private final NetworkTableEntry txEntry = limelight.getEntry("tx");
  private final NetworkTableEntry tyEntry = limelight.getEntry("ty");
  private final NetworkTableEntry tvEntry = limelight.getEntry("tv");

  private double targetRpm = 0.0;

  public ShooterSubsystem() {
    rpmPid.setTolerance(75.0);
  }

  public void setTargetRpm(double rpm) {
    targetRpm = rpm;
    spinUpTimer.restart();
  }

  /** 飛輪目前轉速（RPM，REVLib RelativeEncoder.getVelocity 單位）。 */
  public double getRpm() {
    return flywheelEncoder.getVelocity();
  }

  public boolean atSpeed() {
    return targetRpm > 0.0 && Math.abs(getRpm() - targetRpm) <= 75.0;
  }

  public boolean hasBall() {
    // 真機注意：多數光電感測器遮斷時 get() 為 false，極性依感測器型號確認。
    return !ballSensor.get();
  }

  public boolean hasTarget() {
    return tvEntry.getDouble(0.0) > 0.5;
  }

  public double getTxDeg() {
    return txEntry.getDouble(0.0);
  }

  public double getTyDeg() {
    return tyEntry.getDouble(0.0);
  }

  public void feed() {
    indexer.set(0.8);
  }

  public void stopAll() {
    flywheel.setVoltage(0.0);
    indexer.stopMotor();
    targetRpm = 0.0;
  }

  @Override
  public void periodic() {
    // 情境/儀表板注入的目標轉速（真機由 SmartDashboard/Elastic 設定）。
    double dashboardRpm = SmartDashboard.getNumber("TargetRpm", 0.0);
    if (dashboardRpm > 0.0) {
      targetRpm = dashboardRpm;
    }
    if (targetRpm > 0.0) {
      double feedforwardVolts = targetRpm / 473.0; // 實機依馬達 Kv 校準
      double volts = feedforwardVolts + rpmPid.calculate(getRpm(), targetRpm);
      flywheel.setVoltage(MathUtil.clamp(volts, 0.0, 12.0));
    } else {
      flywheel.setVoltage(0.0);
    }
    SmartDashboard.putNumber("ShooterRpm", getRpm());
    SmartDashboard.putNumber("LimelightTx", getTxDeg());
    SmartDashboard.putBoolean("HasBall", hasBall());
    SmartDashboard.putBoolean("AtSpeed", atSpeed());
    SmartDashboard.putNumber("SpinUpSeconds", spinUpTimer.get());
    SmartDashboard.putNumber("FPGATimestamp", Timer.getFPGATimestamp());
  }
}
