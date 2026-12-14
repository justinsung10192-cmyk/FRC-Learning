package edu.wpi.first.networktables;
/** WPILib NetworkTable 子集。 */
public class NetworkTable {
  private final String name;
  NetworkTable(String name){ this.name=name; }
  public NetworkTableEntry getEntry(String key){ return new NetworkTableEntry(name,key); }
  public String getPath(){ return "/"+name; }
}
