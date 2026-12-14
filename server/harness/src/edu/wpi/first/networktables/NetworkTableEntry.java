package edu.wpi.first.networktables;
import harness.SimWorld;
import java.util.*;
/** WPILib NetworkTableEntry 子集（Limelight tx/ty/tv 等）。 */
public class NetworkTableEntry {
  private final String table, key;
  NetworkTableEntry(String table,String key){ this.table=table; this.key=key; }
  private Map<String,Object> map(){
    return SimWorld.networkTables.computeIfAbsent(table,k->new LinkedHashMap<>());
  }
  public double getDouble(double defaultValue){
    Object v=map().get(key);
    return v instanceof Number ? ((Number)v).doubleValue() : defaultValue;
  }
  public boolean setDouble(double value){ map().put(key,value); return true; }
  public boolean setNumber(Number value){ map().put(key,value.doubleValue()); return true; }
  public boolean getBoolean(boolean defaultValue){
    Object v=map().get(key);
    return v instanceof Boolean ? (Boolean)v : defaultValue;
  }
  public boolean setBoolean(boolean value){ map().put(key,value); return true; }
  public String getString(String defaultValue){
    Object v=map().get(key);
    return v instanceof String ? (String)v : defaultValue;
  }
  public boolean setString(String value){ map().put(key,value); return true; }
  public boolean exists(){ return map().containsKey(key); }
}
