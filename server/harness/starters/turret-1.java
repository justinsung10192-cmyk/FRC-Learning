package frc.robot.subsystems;

// 課 24：旋轉砲塔 Turret（進階）——車身不動，砲塔追蹤 tx 對準、
// 飛輪到速射球，+40 度與 -55 度兩方向各 1 球。軟限位 ±120 度。
// API：turretMotor.set(power)（CAN 9，1 約 90 度/秒，tx 正=目標在右給正 power）；
//      limelight tx；SmartDashboard TurretAngle、TargetRpm（3500）；
//      flywheelMotor.setVoltage(v)；indexerMotor >0.3 送球。
// 接近軟限位要減速停下，撞限位硬推會纏線失敗。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.networktables.NetworkTableInstance;

public class TurretSubsystem extends SubsystemBase {
  private final SparkMax turretMotor = new SparkMax(9, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final SparkMax flywheelMotor = new SparkMax(5, MotorType.kBrushless);
  private final NetworkTable limelight =
      NetworkTableInstance.getDefault().getTable("limelight");

  @Override
  public void periodic() {
    // TODO 1：turret power 依 tx 比例，接近對準減速；角度近 ±120 度停下
    // TODO 2：voltage 前饋+回授把飛輪控制到 TargetRpm
    // TODO 3：indexer 只在 |tx| 夠小且轉速到速時開啟
  }
}
