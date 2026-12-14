package com.revrobotics.spark;
import com.revrobotics.RelativeEncoder;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import edu.wpi.first.wpilibj.motorcontrol.MotorController;
import harness.SimWorld;
/** REV SparkMax 子集（CAN ID 註冊到 SimWorld）。
 *  set(speed) -1..1；setVoltage(volts) -12..12。情境讀物理輸出步進。
 *  方向約定照真機：intake/indexer/飛輪正輸出 = 機構正向；底盤右側齒輪箱鏡像安裝，
 *  右馬達電氣正輸出 = 右輪向後，DifferentialDrive 不自動反轉——必須
 *  rightMotor.setInverted(true)（REVLib 2026 已 deprecated 但可編譯，
 *  真機建議 SparkMaxConfig.inverted(true) + configure），沒反轉車會原地轉。 */
public class SparkMax implements MotorController {
  private final int canId; private final MotorType type;
  private final RelativeEncoder encoder;
  public SparkMax(int canId,MotorType type){
    this.canId=canId; this.type=type; SimWorld.motor(canId);
    this.encoder=new RelativeEncoder(canId);
  }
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
  /** REVLib 2026 已 deprecated（仍可編譯）；真機建議改用 SparkMaxConfig。 */
  @Deprecated
  @Override public void setInverted(boolean inverted){ SimWorld.motor(canId)[2]=inverted?1:0; }
  @Override public boolean getInverted(){ return SimWorld.motor(canId)[2]>0.5; }
  @Override public void stopMotor(){ set(0); }
  @Override public void disable(){ set(0); }
  public RelativeEncoder getEncoder(){ return encoder; }
}
