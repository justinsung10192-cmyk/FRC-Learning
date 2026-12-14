package edu.wpi.first.wpilibj2.command;
import edu.wpi.first.wpilibj2.command.button.Trigger;
import java.util.*;
/** WPILib CommandScheduler 簡化版，行為要點：
 *  run() 每 tick：輪詢 Trigger 綁定 -> 子系統 periodic -> 已排程指令 execute，
 *  isFinished 為真則 end(false) 移除；需求衝突的新指令會先 end(true) 取消舊指令；
 *  子系統無指令佔用時自動排程 default command。 */
public class CommandScheduler {
  private static CommandScheduler instance;
  public static CommandScheduler getInstance(){
    if(instance==null) instance=new CommandScheduler();
    return instance;
  }
  /** harness 每次 run 前重置（學員勿用）。 */
  public static void resetInstance(){ instance=new CommandScheduler(); }

  private final List<Subsystem> subsystems=new ArrayList<>();
  private final List<Command> scheduled=new ArrayList<>();
  private final Map<Subsystem,Command> defaults=new HashMap<>();
  private final List<Trigger> triggers=new ArrayList<>();
  private boolean disabled=false;

  public void registerSubsystem(Subsystem subsystem){
    if(!subsystems.contains(subsystem)) subsystems.add(subsystem);
  }
  public void registerTrigger(Trigger trigger){
    if(!triggers.contains(trigger)) triggers.add(trigger);
  }
  public void setDefaultCommand(Subsystem subsystem,Command command){
    if(command!=null && !command.getRequirements().contains(subsystem)){
      throw new IllegalArgumentException("Default command must require its subsystem");
    }
    if(command==null) defaults.remove(subsystem); else defaults.put(subsystem,command);
  }
  public Command getDefaultCommand(Subsystem subsystem){ return defaults.get(subsystem); }
  public boolean isScheduled(Command command){ return scheduled.contains(command); }
  public void schedule(Command command){
    if(command==null||scheduled.contains(command)) return;
    // 需求衝突：取消佔用相同子系統的既有指令
    List<Command> conflicts=new ArrayList<>();
    for(Command c:scheduled){
      for(Subsystem s:command.getRequirements()){
        if(c.getRequirements().contains(s)){ conflicts.add(c); break; }
      }
    }
    for(Command c:conflicts) cancel(c);
    scheduled.add(command);
    command.initialize();
  }
  public void cancel(Command command){
    if(scheduled.remove(command)) command.end(true);
  }
  public void cancelAll(){
    List<Command> copy=new ArrayList<>(scheduled);
    scheduled.clear();
    for(Command c:copy) c.end(true);
  }
  public void disable(){ disabled=true; }
  public void enable(){ disabled=false; }
  public void run(){
    if(disabled) return;
    for(Trigger t:new ArrayList<>(triggers)) t.poll();
    for(Subsystem s:new ArrayList<>(subsystems)){ s.periodic(); s.simulationPeriodic(); }
    for(Command c:new ArrayList<>(scheduled)){
      if(!scheduled.contains(c)) continue;
      c.execute();
      if(c.isFinished() && scheduled.remove(c)) c.end(false);
    }
    // default commands：子系統未被佔用時排程
    for(Map.Entry<Subsystem,Command> e:new ArrayList<>(defaults.entrySet())){
      Command def=e.getValue();
      if(scheduled.contains(def)) continue;
      boolean occupied=false;
      for(Command c:scheduled) if(c.getRequirements().contains(e.getKey())){ occupied=true; break; }
      if(!occupied) schedule(def);
    }
  }
}
