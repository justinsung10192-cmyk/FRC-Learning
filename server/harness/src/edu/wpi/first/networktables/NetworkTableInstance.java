package edu.wpi.first.networktables;
/** WPILib NetworkTableInstance 子集。 */
public class NetworkTableInstance {
  private static final NetworkTableInstance DEFAULT=new NetworkTableInstance();
  public static NetworkTableInstance getDefault(){ return DEFAULT; }
  public NetworkTable getTable(String name){ return new NetworkTable(name); }
}
