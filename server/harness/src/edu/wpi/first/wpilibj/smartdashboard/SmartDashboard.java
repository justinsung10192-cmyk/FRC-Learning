package edu.wpi.first.wpilibj.smartdashboard;
import harness.SimWorld;
/** WPILib SmartDashboard 子集：數值存在 SimWorld，情境預先注入目標值，學員可讀寫。 */
public final class SmartDashboard {
  private SmartDashboard(){}
  public static void putNumber(String key,double value){ SimWorld.dashboard.put(key,value); }
  public static double getNumber(String key,double defaultValue){
    Object v=SimWorld.dashboard.get(key);
    return v instanceof Number ? ((Number)v).doubleValue() : defaultValue;
  }
  public static void putBoolean(String key,boolean value){ SimWorld.dashboard.put(key,value); }
  public static boolean getBoolean(String key,boolean defaultValue){
    Object v=SimWorld.dashboard.get(key);
    return v instanceof Boolean ? (Boolean)v : defaultValue;
  }
  public static void putString(String key,String value){ SimWorld.dashboard.put(key,value); }
  public static String getString(String key,String defaultValue){
    Object v=SimWorld.dashboard.get(key);
    return v instanceof String ? (String)v : defaultValue;
  }
}
