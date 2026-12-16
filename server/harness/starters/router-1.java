package frc.robot.subsystems;

// 課 21：控制盤轉盤 Router——旋轉控制同方向轉 3–5 圈停下（超過 5 圈失敗），
// 之後 FMS 指定顏色，位置控制把該顏色對齊感測器並維持（模擬 1 秒、真實 5 秒）。
// API：routerMotor.set(power) 摩擦輪帶轉（1 約 0.75 圈/秒）；
//      colorSensor.getColor() 回傳 Color（red/green/blue 0–1，判色用校正值比對）；
//      SmartDashboard: ControlPanelCurrentColor（0紅1黃2藍3綠）、
//      ControlPanelRotations（已轉圈數）、ControlPanelTargetColor（FMS 顏色，未出現 -1）。
// 顏色感測器近距離判色最可靠、邊界會混色；停穩才算完成一段。
import com.revrobotics.spark.SparkMax;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import com.revrobotics.ColorSensorV3;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.I2C;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import edu.wpi.first.wpilibj.util.Color;

public class ControlPanelSubsystem extends SubsystemBase {
  private final SparkMax routerMotor = new SparkMax(6, MotorType.kBrushless);
  private final ColorSensorV3 colorSensor = new ColorSensorV3(I2C.Port.kOnboard);

  @Override
  public void periodic() {
    // TODO 1：讀 ControlPanelRotations 與 ControlPanelTargetColor 分段
    // TODO 2：旋轉控制中速轉、接近 3 圈減速停下（不要衝過 5 圈）
    // TODO 3：位置控制慢速轉，目前顏色 = FMS 顏色就停下維持
    // 判色範例：Color c = colorSensor.getColor(); 以 c.red/c.green/c.blue 最大者粗判，
    // 真機請用現場校正的四色 RGB 值做最近距離比對。
  }
}
