package edu.wpi.first.wpilibj.motorcontrol;
/** WPILib MotorController 介面子集。 */
public interface MotorController {
  void set(double speed);
  double get();
  void setInverted(boolean isInverted);
  boolean getInverted();
  default void disable(){ set(0); }
  default void stopMotor(){ set(0); }
}
