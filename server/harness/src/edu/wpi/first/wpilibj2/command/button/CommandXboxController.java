package edu.wpi.first.wpilibj2.command.button;
import edu.wpi.first.wpilibj.XboxController;
/** WPILib CommandXboxController 子集：按鈕回傳 Trigger，軸值照真機慣例（上推為負）。 */
public class CommandXboxController {
  private final XboxController controller;
  public CommandXboxController(int port){ controller=new XboxController(port); }
  public XboxController getHID(){ return controller; }
  public double getLeftX(){ return controller.getLeftX(); }
  public double getLeftY(){ return controller.getLeftY(); }
  public double getRightX(){ return controller.getRightX(); }
  public double getRightY(){ return controller.getRightY(); }
  public double getLeftTriggerAxis(){ return controller.getLeftTriggerAxis(); }
  public double getRightTriggerAxis(){ return controller.getRightTriggerAxis(); }
  public Trigger a(){ return new Trigger(controller::getAButton); }
  public Trigger b(){ return new Trigger(controller::getBButton); }
  public Trigger x(){ return new Trigger(controller::getXButton); }
  public Trigger y(){ return new Trigger(controller::getYButton); }
  public Trigger leftBumper(){ return new Trigger(controller::getLeftBumper); }
  public Trigger rightBumper(){ return new Trigger(controller::getRightBumper); }
  public Trigger back(){ return new Trigger(controller::getBackButton); }
  public Trigger start(){ return new Trigger(controller::getStartButton); }
  public Trigger leftStick(){ return new Trigger(controller::getLeftStickButton); }
  public Trigger rightStick(){ return new Trigger(controller::getRightStickButton); }
}
