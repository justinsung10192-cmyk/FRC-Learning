package edu.wpi.first.wpilibj;
import harness.SimWorld;
/** WPILib DigitalInput 子集：情境以通道寫入感測狀態。 */
public class DigitalInput implements AutoCloseable {
  private final int channel;
  public DigitalInput(int channel){ this.channel=channel; SimWorld.digitalInputs.putIfAbsent(channel,false); }
  public boolean get(){ return SimWorld.digitalInputs.getOrDefault(channel,false); }
  public int getChannel(){ return channel; }
  @Override public void close(){}
}
