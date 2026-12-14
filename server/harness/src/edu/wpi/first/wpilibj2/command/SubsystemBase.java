package edu.wpi.first.wpilibj2.command;
import harness.SimWorld;
/** WPILib SubsystemBase 子集：建構時自動註冊到 CommandScheduler，每 tick 呼叫 periodic()。 */
public abstract class SubsystemBase implements Subsystem {
  protected SubsystemBase(){
    CommandScheduler.getInstance().registerSubsystem(this);
    SimWorld.subsystems.add(this);
  }
  @Override public void periodic(){}
  @Override public void simulationPeriodic(){}
  @Override public String getName(){ return getClass().getSimpleName(); }
  public void setDefaultCommand(Command command){
    CommandScheduler.getInstance().setDefaultCommand(this,command);
  }
  public Command getDefaultCommand(){
    return CommandScheduler.getInstance().getDefaultCommand(this);
  }
}
