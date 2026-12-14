package frc.robot.subsystems;

// 課 14：飛輪 PID + 前饋——把飛輪控制到 TargetRpm（3500 RPM），停在 ±50 內穩定 1 秒（限時 15 秒）。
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
  private double integral = 0;

  @Override
  public void periodic() {
    // TODO 1：讀 targetRpm = SmartDashboard.getNumber("TargetRpm", 3500) 與目前轉速
    // TODO 2：前饋項 targetRpm / 473 + 回授項（誤差乘小係數，可再加 integral）
    // TODO 3：電壓夾在 0~12 後 flywheelMotor.setVoltage(v)
  }
}
