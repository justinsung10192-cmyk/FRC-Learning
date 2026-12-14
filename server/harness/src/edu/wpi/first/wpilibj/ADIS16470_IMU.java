package edu.wpi.first.wpilibj;
import harness.SimWorld;
/** WPILib ADIS16470_IMU 子集。getAngle() 逆時針為正。
 *  注意：harness 將角度正規化到 -180..180（教學情境需要）；真機 ADIS16470
 *  getAngle() 為累計角度、不自動正規化，實機程式應自行處理（見 README）。 */
public class ADIS16470_IMU {
  public ADIS16470_IMU(){}
  public double getAngle(){ return SimWorld.normalizeDeg(SimWorld.gyroAngleDeg); }
  public double getRate(){ return SimWorld.gyroRateDegPerSec; }
  public void reset(){ SimWorld.gyroAngleDeg=0; }
  public void calibrate(){}
  public double getGyroAngleZ(){ return getAngle(); }
  public double getGyroAngleX(){ return 0; }
  public double getGyroAngleY(){ return 0; }
}
