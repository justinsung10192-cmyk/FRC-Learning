package frc.robot.subsystems;

// 課 12：輸送帶與計數——球陸續到進球口排隊：intake 吸入、indexer 把球推進儲存槽，
// 存滿 5 顆後自動停下 intake 並維持 4 秒（限時 30 秒）。存滿還吸入造成溢出直接失敗。
// API：sensorA.get() 輸送帶入口有球等待推進；incomingSensor.get() 進球口有球排隊；
//      SmartDashboard.getNumber("BallsStored", 0) 已存球數（0~5）；
//      intakeMotor/indexerMotor.set(power)，> 0.3 視為開啟。
// 流程：intake 開約 0.4 秒球進 sensorA 位置；indexer 開約 0.6 秒球進儲存槽。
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
  private final DigitalInput incomingSensor = new DigitalInput(2);

  @Override
  public void periodic() {
    // TODO 1：sensorA 有球時，indexer 開啟把球推進儲存槽
    // TODO 2：未存滿（BallsStored < 5）時 intake 開啟吸球
    // TODO 3：存滿 5 顆後 intake 必須停下，否則下一顆進來就溢出
  }
}
