package frc.robot;

import edu.wpi.first.wpilibj.RobotBase;

/** 相容驗證代表程式 5（任務 C）：Main 入口（RobotBase.startRobot）。 */
public final class Main {
  private Main() {}

  public static void main(String... args) {
    RobotBase.startRobot(Robot::new);
  }
}
