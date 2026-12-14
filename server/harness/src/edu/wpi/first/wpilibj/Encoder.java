package edu.wpi.first.wpilibj;
import harness.SimWorld;
/** WPILib Encoder 子集（DIO 通道）。get() 回傳累計 tick；getDistance() 套用 distancePerPulse。 */
public class Encoder implements AutoCloseable {
  private final int channelA, channelB;
  private double distancePerPulse=1.0; private boolean reverse=false; private double offsetTicks=0;
  public Encoder(int channelA,int channelB){ this(channelA,channelB,false); }
  public Encoder(int channelA,int channelB,boolean reverseDirection){
    this.channelA=channelA; this.channelB=channelB; this.reverse=reverseDirection;
    SimWorld.encoders.putIfAbsent(channelA,new double[2]);
  }
  private double rawTicks(){
    double[] e=SimWorld.encoders.get(channelA); double t=e==null?0:e[0];
    return (reverse?-t:t)-offsetTicks;
  }
  public int get(){ return (int)Math.round(rawTicks()); }
  public int getRaw(){ return get(); }
  public double getDistance(){ return rawTicks()*distancePerPulse; }
  public double getRate(){
    double[] e=SimWorld.encoders.get(channelA); double r=e==null?0:e[1];
    return (reverse?-r:r)*distancePerPulse;
  }
  public void setDistancePerPulse(double d){ distancePerPulse=d; }
  public double getDistancePerPulse(){ return distancePerPulse; }
  public void setReverseDirection(boolean r){ reverse=r; }
  public boolean getDirection(){ return getRate()>=0; }
  public void reset(){ double[] e=SimWorld.encoders.get(channelA); offsetTicks=(reverse?-1:1)*(e==null?0:e[0]); }
  @Override public void close(){}
}
