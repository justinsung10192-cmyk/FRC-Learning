package frc.robot.subsystems;

// 課 15：射球序列——飛輪到速（TargetRpm 3500 附近）才送球，3 球全進（限時 25 秒）。
// indexerMotor.set(power) > 0.3 視為 feed 送球（保持開啟會每 0.5 秒連續送一球）；
// 射出瞬間轉速誤差超過 ±100 RPM 就打偏；每射一球飛輪掉速約 450 RPM，要等重新到速。
// SmartDashboard.getNumber("BallsRemaining", 0) 剩球數。
// 飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），
// 加速有慣性（時間常數約 0.35 秒）。flywheelMotor.getEncoder().getVelocity() 目前 RPM；
// flywheelMotor.setVoltage(v) 給電壓（0~12）。前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ShooterSubsystem extends SubsystemBase {
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);

  @Override
  public void periodic() {
    // TODO 1：voltage 用課 14 的前饋 + 回授控制飛輪到 TargetRpm
    // TODO 2：indexer（feed）只在轉速誤差夠小時開啟，否則停下等轉速回復
    // TODO 3：射完一球轉速會掉約 450 RPM，不要連續 feed
  }
}
