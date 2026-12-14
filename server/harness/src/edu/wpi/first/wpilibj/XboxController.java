package edu.wpi.first.wpilibj;
import harness.SimWorld;
/** WPILib XboxController 子集。慣例照真機：左搖桿上推 getLeftY() 為負值。 */
public class XboxController {
  private final int port;
  public XboxController(int port){ this.port=port; SimWorld.xboxAxes(port); SimWorld.xboxButtons(port); }
  public int getPort(){ return port; }
  public double getLeftX(){ return SimWorld.xboxAxes(port)[0]; }
  public double getLeftY(){ return SimWorld.xboxAxes(port)[1]; }
  public double getRightX(){ return SimWorld.xboxAxes(port)[4]; }
  public double getRightY(){ return SimWorld.xboxAxes(port)[5]; }
  public double getLeftTriggerAxis(){ return SimWorld.xboxAxes(port)[2]; }
  public double getRightTriggerAxis(){ return SimWorld.xboxAxes(port)[3]; }
  public double getRawAxis(int axis){
    double[] a=SimWorld.xboxAxes(port); return axis>=0&&axis<a.length?a[axis]:0;
  }
  public boolean getRawButton(int button){
    boolean[] b=SimWorld.xboxButtons(port); return button>=1&&button<b.length&&b[button];
  }
  public boolean getAButton(){ return getRawButton(1); }
  public boolean getBButton(){ return getRawButton(2); }
  public boolean getXButton(){ return getRawButton(3); }
  public boolean getYButton(){ return getRawButton(4); }
  public boolean getLeftBumper(){ return getRawButton(5); }
  public boolean getRightBumper(){ return getRawButton(6); }
  public boolean getBackButton(){ return getRawButton(7); }
  public boolean getStartButton(){ return getRawButton(8); }
  public boolean getLeftStickButton(){ return getRawButton(9); }
  public boolean getRightStickButton(){ return getRawButton(10); }
  public int getPOV(){ return -1; }
  public void setRumble(Object type,double value){ /* harness: 無震動 */ }
}
