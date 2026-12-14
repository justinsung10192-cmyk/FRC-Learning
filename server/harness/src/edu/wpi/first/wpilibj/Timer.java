package edu.wpi.first.wpilibj;
import harness.SimWorld;
/** WPILib Timer 子集：時間為模擬時間（tick*0.02），delay 不真的睡眠。 */
public class Timer {
  private double startTime=0, accumulated=0; private boolean running=false;
  public Timer(){}
  public static double getFPGATimestamp(){ return SimWorld.timeSec; }
  public static double getMatchTime(){ return -1; }
  public void start(){ if(!running){ running=true; startTime=SimWorld.timeSec; } }
  public void stop(){ if(running){ accumulated+=SimWorld.timeSec-startTime; running=false; } }
  public void reset(){ accumulated=0; startTime=SimWorld.timeSec; }
  public void restart(){ reset(); start(); }
  public double get(){ return accumulated+(running?SimWorld.timeSec-startTime:0); }
  public boolean hasElapsed(double seconds){ return get()>=seconds; }
  public boolean advanceIfElapsed(double seconds){
    if(get()>=seconds){ startTime+=seconds; return true; } return false;
  }
  public static void delay(double seconds){ /* harness: 不阻塞模擬 */ }
}
