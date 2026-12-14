package frc.robot.subsystems;

// 課 13：機構協調——連續進 5 顆球不卡球（限時 40 秒）。
// API：hasBallAtIntakeSensor.get() 球已吸到 intake 定位等待輸送；
//      sensorA.get() 儲存槽入口光電門（球被 indexer 送入時短暫為 true）；
//      SmartDashboard.getNumber("BallsStored", 0) 已存球數。
// 流程：intake 開約 0.4 秒球到定位；indexer 開約 0.8 秒球通過 sensorA 進儲存槽。
// 卡球判定：球在 intake 定位停超過 2 秒且 indexer 未開啟，球卡死失敗。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.DigitalInput;

public class IntakeSubsystem extends SubsystemBase {
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final DigitalInput sensorA = new DigitalInput(0);
  private final DigitalInput hasBallAtIntakeSensor = new DigitalInput(1);

  @Override
  public void periodic() {
    // TODO 1：hasBallAtIntake 為 true 時，哪個機構要動、哪個要停？
    // TODO 2：intake 沒球且未存滿時，開 intake 吸下一顆
    // TODO 3：注意卡球判定——等 sensorA 亮才開 indexer 會永遠等不到
  }
}
