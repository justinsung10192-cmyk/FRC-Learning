package harness;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
/** 情境與 stub 裝置之間的共享狀態。每次 run 前 reset()。學員程式不應直接使用本類別。 */
public final class SimWorld {
  private SimWorld(){}
  public static double timeSec = 0;
  public static final double TICK = 0.02;
  // CAN id -> [rawSetValue, voltageMode?1:0, inverted?1:0, encoderPositionRot, encoderVelocityRpm]
  public static final Map<Integer,double[]> motors = new ConcurrentHashMap<>();
  public static final Map<Integer,Boolean> digitalInputs = new ConcurrentHashMap<>();
  public static final Map<Integer,double[]> encoders = new ConcurrentHashMap<>(); // channelA -> [ticks, rateTicksPerSec]
  public static double gyroAngleDeg = 0; // 逆時針正，正規化 -180..180（見 README 與真機差異）
  public static double gyroRateDegPerSec = 0;
  // Xbox port -> axes[6] (LX,LY,LT,RT,RX,RY), buttons[16] (1-indexed raw)
  public static final Map<Integer,double[]> xboxAxes = new ConcurrentHashMap<>();
  public static final Map<Integer,boolean[]> xboxButtons = new ConcurrentHashMap<>();
  public static final Map<String,Object> dashboard = new LinkedHashMap<>();
  public static final Map<String,Map<String,Object>> networkTables = new LinkedHashMap<>();
  public static final List<String> log = Collections.synchronizedList(new ArrayList<>());
  public static final List<Object> subsystems = Collections.synchronizedList(new ArrayList<>());
  public static void reset(){
    timeSec=0; motors.clear(); digitalInputs.clear(); encoders.clear();
    gyroAngleDeg=0; gyroRateDegPerSec=0; xboxAxes.clear(); xboxButtons.clear();
    dashboard.clear(); networkTables.clear(); log.clear(); subsystems.clear();
  }
  public static double[] motor(int canId){ return motors.computeIfAbsent(canId,k->new double[5]); }
  /** 馬達物理輸出 -1..1（套用 inverted；setVoltage 模式以 /12 換算）。 */
  public static double motorPower(int canId){
    double[] m=motors.get(canId); if(m==null) return 0;
    double p = m[1]>0.5 ? m[0]/12.0 : m[0];
    if(m[2]>0.5) p=-p;
    if(!Double.isFinite(p)) return 0;
    return Math.max(-1,Math.min(1,p));
  }
  /** 馬達電壓輸出（set 模式以 power*12 換算，套用 inverted）。 */
  public static double motorVoltage(int canId){
    double[] m=motors.get(canId); if(m==null) return 0;
    double v = m[1]>0.5 ? m[0] : m[0]*12.0;
    if(m[2]>0.5) v=-v;
    if(!Double.isFinite(v)) return 0;
    return Math.max(-12,Math.min(12,v));
  }
  public static void setMotorEncoder(int canId,double posRot,double velRpm){
    double[] m=motor(canId); m[3]=posRot; m[4]=velRpm;
  }
  public static void setDigital(int ch,boolean v){ digitalInputs.put(ch,v); }
  public static void setEncoder(int chA,double ticks,double rateTicks){ encoders.put(chA,new double[]{ticks,rateTicks}); }
  public static double[] xboxAxes(int port){ return xboxAxes.computeIfAbsent(port,k->new double[6]); }
  public static boolean[] xboxButtons(int port){ return xboxButtons.computeIfAbsent(port,k->new boolean[16]); }
  public static void addLog(String s){
    synchronized(log){ if(log.size()<200) log.add(s.length()>500?s.substring(0,500):s); }
  }
  public static double normalizeDeg(double d){
    double r=d%360.0; if(r>180)r-=360; if(r<=-180)r+=360; return r;
  }
  public static double clamp(double v,double lo,double hi){
    if(!Double.isFinite(v)) return 0; return Math.max(lo,Math.min(hi,v));
  }
}
