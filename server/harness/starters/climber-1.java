package frc.robot.subsystems;

// 課 22：吊掛 Climber——先伸出伸縮臂勾住橫桿，再雙絞盤同步拉升到 1.15m
// 以上保持平衡（傾斜 ≤3 度）維持 1 秒。電流超限持續失敗。
// API：armMotor.set(power) 伸縮臂（CAN 10，>0.3 伸出約 1.5 秒全伸）；
//      leftWinchMotor/rightWinchMotor.set(power) 雙絞盤（CAN 7/8）；
//      SmartDashboard: ClimberHeight（m）、ClimberCurrent（A）。
// 臂未勾好就拉升或全功率硬拉，電流都會暴增——安全電流限制約 40A。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ClimberSubsystem extends SubsystemBase {
  private final SparkMax armMotor = new SparkMax(10, MotorType.kBrushless);
  private final SparkMax leftWinchMotor = new SparkMax(7, MotorType.kBrushless);
  private final SparkMax rightWinchMotor = new SparkMax(8, MotorType.kBrushless);
  private int state = 0;

  @Override
  public void periodic() {
    // TODO 1：state 0 伸臂，勾好（等約 1.6 秒或看高度/電流反應）再進 state 1
    // TODO 2：state 1 雙絞盤同出力中速拉升，看 ClimberCurrent 不要超限
    // TODO 3：接近 1.15m 減速，小出力 holding 保持高度與平衡
  }
}
