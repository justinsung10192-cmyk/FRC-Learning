package edu.wpi.first.wpilibj;
/** WPILib TimedRobot 子集（供匯出/完整程式參考；harness 判題以子系統 periodic 為主）。 */
public class TimedRobot {
  public static final double kDefaultPeriod=0.02;
  public void robotInit(){}
  public void robotPeriodic(){}
  public void autonomousInit(){}
  public void autonomousPeriodic(){}
  public void teleopInit(){}
  public void teleopPeriodic(){}
  public void disabledInit(){}
  public void disabledPeriodic(){}
  public void testInit(){}
  public void testPeriodic(){}
  public void simulationInit(){}
  public void simulationPeriodic(){}
}
