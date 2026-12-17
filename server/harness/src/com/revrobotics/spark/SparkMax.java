package com.revrobotics.spark;
import com.revrobotics.PersistMode;
import com.revrobotics.REVLibError;
import com.revrobotics.RelativeEncoder;
import com.revrobotics.ResetMode;
import com.revrobotics.spark.config.SparkBaseConfig;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.wpilibj.motorcontrol.MotorController;
import harness.SimWorld;
/** REV SparkMax 子集（CAN ID 註冊到 SimWorld）。
 *  set(speed) -1..1；setVoltage(volts) -12..12。情境讀物理輸出步進。
 *  方向約定照真機：intake/indexer/飛輪正輸出 = 機構正向；底盤右側齒輪箱鏡像安裝，
 *  右馬達電氣正輸出 = 右輪向後，DifferentialDrive 不自動反轉——必須
 *  SparkMaxConfig.inverted(true) + configure() 反轉右馬達，沒反轉車會原地轉。
 *  舊寫法 setInverted(true) 仍相容（REVLib 2026 已 deprecated）。 */
public class SparkMax implements MotorController {
  private final int canId; private final MotorType type;
  private final RelativeEncoder encoder;
  public SparkMax(int canId,MotorType type){
    this.canId=canId; this.type=type; SimWorld.motor(canId);
    this.encoder=new RelativeEncoder(canId);
  }
  /** 2027 alpha：Systemcore 多 CAN 匯流排，建構子指明 CANPort（示意埠名）。 */
  public SparkMax(org.wpilib.hardware.CANPort port,int canId,MotorType type){
    this(canId,type);
  }
  /** 2027 alpha：set() 改名 setThrottle()。 */
  public void setThrottle(double speed){ set(speed); }
  public int getDeviceId(){ return canId; }
  public MotorType getMotorType(){ return type; }
  @Override public void set(double speed){
    double[] m=SimWorld.motor(canId);
    m[0]=Double.isFinite(speed)?Math.max(-1,Math.min(1,speed)):0; m[1]=0;
  }
  @Override public double get(){
    double[] m=SimWorld.motor(canId);
    return m[1]>0.5 ? m[0]/12.0 : m[0];
  }
  public void setVoltage(double volts){
    double[] m=SimWorld.motor(canId);
    m[0]=Double.isFinite(volts)?Math.max(-12,Math.min(12,volts)):0; m[1]=1;
  }
  public double getAppliedOutput(){ return get(); }
  public double getBusVoltage(){ return 12.0; }
  /** REVLib 2026 寫法：套用 SparkMaxConfig（inverted/電流限制/idle mode）。
   *  教學 stub 只套用 inverted，其餘記錄不影響物理。 */
  public REVLibError configure(SparkBaseConfig config, ResetMode resetMode, PersistMode persistMode){
    // config 欄位為 package-private，經反射讀取避免 stub 間公開內部狀態
    try {
      java.lang.reflect.Field fld = SparkBaseConfig.class.getDeclaredField("invertedValue");
      fld.setAccessible(true);
      Object v = fld.get(config);
      if (v instanceof Boolean b) SimWorld.motor(canId)[2] = b ? 1 : 0;
    } catch (Exception ignored) {}
    return REVLibError.kOk;
  }
  /** REVLib 2026 已 deprecated（仍可編譯）；新程式改用 SparkMaxConfig。 */
  @Deprecated
  @Override public void setInverted(boolean inverted){ SimWorld.motor(canId)[2]=inverted?1:0; }
  @Override public boolean getInverted(){ return SimWorld.motor(canId)[2]>0.5; }
  @Override public void stopMotor(){ set(0); }
  @Override public void disable(){ set(0); }
  public RelativeEncoder getEncoder(){ return encoder; }
}
