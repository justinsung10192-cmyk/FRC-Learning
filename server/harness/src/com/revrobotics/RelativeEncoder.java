package com.revrobotics;
import harness.SimWorld;
/** REV RelativeEncoder 子集：getPosition() 馬達轉數、getVelocity() RPM（套用轉換係數）。 */
public class RelativeEncoder {
  private final int canId;
  private double posFactor=1.0, velFactor=1.0, posOffset=0;
  public RelativeEncoder(int canId){ this.canId=canId; }
  public double getPosition(){ return (SimWorld.motor(canId)[3]-posOffset)*posFactor; }
  public double getVelocity(){ return SimWorld.motor(canId)[4]*velFactor; }
  public boolean setPosition(double position){
    posOffset=SimWorld.motor(canId)[3]-position/posFactor; return true;
  }
  public boolean setPositionConversionFactor(double factor){ posFactor=factor; return true; }
  public boolean setVelocityConversionFactor(double factor){ velFactor=factor; return true; }
  public double getPositionConversionFactor(){ return posFactor; }
  public double getVelocityConversionFactor(){ return velFactor; }
}
