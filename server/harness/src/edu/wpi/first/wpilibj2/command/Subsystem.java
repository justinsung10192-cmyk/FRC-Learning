package edu.wpi.first.wpilibj2.command;
/** WPILib Subsystem 介面子集。 */
public interface Subsystem {
  default void periodic(){}
  default void simulationPeriodic(){}
  default void setDefaultCommand(Command command){
    CommandScheduler.getInstance().setDefaultCommand(this,command);
  }
  default Command getDefaultCommand(){
    return CommandScheduler.getInstance().getDefaultCommand(this);
  }
  default String getName(){ return getClass().getSimpleName(); }
}
