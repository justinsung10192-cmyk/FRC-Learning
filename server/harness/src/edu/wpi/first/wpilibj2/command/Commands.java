package edu.wpi.first.wpilibj2.command;
import java.util.function.BooleanSupplier;
/** WPILib Commands 工廠子集。 */
public final class Commands {
  private Commands(){}
  public static Command none(){ return new Command(){ @Override public boolean isFinished(){return true;} }; }
  public static Command run(Runnable toRun,Subsystem... requirements){
    Command c=new Command(){ @Override public void execute(){ toRun.run(); } };
    c.addRequirements(requirements); return c;
  }
  public static Command runOnce(Runnable toRun,Subsystem... requirements){
    Command c=new Command(){
      @Override public void initialize(){ toRun.run(); }
      @Override public boolean isFinished(){ return true; }
    };
    c.addRequirements(requirements); return c;
  }
  public static Command startEnd(Runnable start,Runnable end,Subsystem... requirements){
    Command c=new Command(){
      @Override public void initialize(){ start.run(); }
      @Override public void end(boolean interrupted){ end.run(); }
    };
    c.addRequirements(requirements); return c;
  }
  public static Command waitSeconds(double seconds){
    double[] start={0};
    return new Command(){
      @Override public void initialize(){ start[0]=harness.SimWorld.timeSec; }
      @Override public boolean isFinished(){ return harness.SimWorld.timeSec-start[0]>=seconds; }
    };
  }
  public static Command waitUntil(BooleanSupplier condition){
    return new Command(){ @Override public boolean isFinished(){ return condition.getAsBoolean(); } };
  }
  public static Command sequence(Command... commands){
    Command c=new Command(){
      private int index=0;
      @Override public void initialize(){
        index=0;
        if(commands.length>0) commands[0].initialize();
      }
      @Override public void execute(){
        if(index>=commands.length) return;
        commands[index].execute();
        if(commands[index].isFinished()){
          commands[index].end(false); index++;
          if(index<commands.length) commands[index].initialize();
        }
      }
      @Override public boolean isFinished(){ return index>=commands.length; }
      @Override public void end(boolean interrupted){
        if(interrupted&&index<commands.length) commands[index].end(true);
      }
    };
    for(Command sub:commands) c.addRequirements(sub.getRequirements().toArray(new Subsystem[0]));
    return c;
  }
  public static Command parallel(Command... commands){
    Command c=new Command(){
      private boolean[] done;
      @Override public void initialize(){
        done=new boolean[commands.length];
        for(Command sub:commands) sub.initialize();
      }
      @Override public void execute(){
        for(int i=0;i<commands.length;i++){
          if(done[i]) continue;
          commands[i].execute();
          if(commands[i].isFinished()){ commands[i].end(false); done[i]=true; }
        }
      }
      @Override public boolean isFinished(){
        if(done==null) return false;
        for(boolean d:done) if(!d) return false;
        return true;
      }
      @Override public void end(boolean interrupted){
        if(interrupted) for(int i=0;i<commands.length;i++) if(done==null||!done[i]) commands[i].end(true);
      }
    };
    for(Command sub:commands) c.addRequirements(sub.getRequirements().toArray(new Subsystem[0]));
    return c;
  }
  public static Command print(String message){
    return runOnce(()->System.out.println(message));
  }
}
