package edu.wpi.first.wpilibj2.command;
import java.util.*;
import java.util.function.BooleanSupplier;
/** WPILib Command 子集。生命週期：initialize -> execute/isFinished -> end(interrupted)。 */
public abstract class Command {
  private final Set<Subsystem> requirements=new HashSet<>();
  private String name=getClass().getSimpleName();
  public void initialize(){}
  public void execute(){}
  public void end(boolean interrupted){}
  public boolean isFinished(){ return false; }
  public final void addRequirements(Subsystem... subsystems){
    requirements.addAll(Arrays.asList(subsystems));
  }
  public Set<Subsystem> getRequirements(){ return Collections.unmodifiableSet(requirements); }
  public String getName(){ return name; }
  public Command withName(String name){ this.name=name; return this; }
  public void schedule(){ CommandScheduler.getInstance().schedule(this); }
  public void cancel(){ CommandScheduler.getInstance().cancel(this); }
  public boolean isScheduled(){ return CommandScheduler.getInstance().isScheduled(this); }
  /** 回傳一個在條件成立時結束的包裝指令（簡化版 until）。 */
  public Command until(BooleanSupplier condition){
    Command inner=this;
    Command wrapper=new Command(){
      @Override public void initialize(){ inner.initialize(); }
      @Override public void execute(){ inner.execute(); }
      @Override public boolean isFinished(){ return condition.getAsBoolean()||inner.isFinished(); }
      @Override public void end(boolean interrupted){ inner.end(interrupted); }
    };
    wrapper.addRequirements(requirements.toArray(new Subsystem[0]));
    return wrapper;
  }
  public Command withTimeout(double seconds){
    double[] start={0}; Command inner=this;
    Command wrapper=new Command(){
      @Override public void initialize(){ start[0]=harness.SimWorld.timeSec; inner.initialize(); }
      @Override public void execute(){ inner.execute(); }
      @Override public boolean isFinished(){
        return inner.isFinished()||harness.SimWorld.timeSec-start[0]>=seconds;
      }
      @Override public void end(boolean interrupted){ inner.end(interrupted); }
    };
    wrapper.addRequirements(requirements.toArray(new Subsystem[0]));
    return wrapper;
  }
  public Command andThen(Command next){ return Commands.sequence(this,next); }
}
