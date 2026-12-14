package edu.wpi.first.wpilibj2.command.button;
import edu.wpi.first.wpilibj2.command.Command;
import edu.wpi.first.wpilibj2.command.CommandScheduler;
import java.util.*;
import java.util.function.BooleanSupplier;
/** WPILib Trigger 子集：onTrue/onFalse/whileTrue/toggleOnTrue，由 scheduler 每 tick 輪詢邊緣。 */
public class Trigger implements BooleanSupplier {
  private final BooleanSupplier condition;
  private boolean prev=false;
  private final List<Command> onTrueCmds=new ArrayList<>();
  private final List<Command> onFalseCmds=new ArrayList<>();
  private final List<Command> whileTrueCmds=new ArrayList<>();
  private final List<Command> toggleCmds=new ArrayList<>();
  public Trigger(BooleanSupplier condition){
    this.condition=condition;
    CommandScheduler.getInstance().registerTrigger(this);
  }
  @Override public boolean getAsBoolean(){ return condition.getAsBoolean(); }
  public Trigger onTrue(Command command){ onTrueCmds.add(command); return this; }
  public Trigger onFalse(Command command){ onFalseCmds.add(command); return this; }
  public Trigger whileTrue(Command command){ whileTrueCmds.add(command); return this; }
  public Trigger toggleOnTrue(Command command){ toggleCmds.add(command); return this; }
  public Trigger and(BooleanSupplier other){ return new Trigger(()->getAsBoolean()&&other.getAsBoolean()); }
  public Trigger or(BooleanSupplier other){ return new Trigger(()->getAsBoolean()||other.getAsBoolean()); }
  public Trigger negate(){ return new Trigger(()->!getAsBoolean()); }
  /** scheduler 內部輪詢（學員勿直接呼叫）。 */
  public void poll(){
    boolean now=getAsBoolean();
    if(now&&!prev){
      for(Command c:onTrueCmds) c.schedule();
      for(Command c:whileTrueCmds) c.schedule();
      for(Command c:toggleCmds){ if(c.isScheduled()) c.cancel(); else c.schedule(); }
    }
    if(!now&&prev){
      for(Command c:onFalseCmds) c.schedule();
      for(Command c:whileTrueCmds) c.cancel();
    }
    prev=now;
  }
}
