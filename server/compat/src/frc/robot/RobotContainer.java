package frc.robot;

import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.Command;
import edu.wpi.first.wpilibj2.command.Commands;
import edu.wpi.first.wpilibj2.command.button.CommandXboxController;
import edu.wpi.first.wpilibj2.command.button.Trigger;
import frc.robot.subsystems.DriveSubsystem;
import frc.robot.subsystems.ShooterSubsystem;

/**
 * 相容驗證代表程式 3（任務 C）：RobotContainer 按鈕綁定。
 * CommandXboxController 的 a()/rightBumper() 回傳 Trigger（whileTrue/onTrue），
 * 軸值直接 getLeftY()/getRightX()（上推 getLeftY 為負，照真機）；
 * 另涵蓋 XboxController、Trigger(BooleanSupplier)、Commands 工廠與
 * Subsystem.setDefaultCommand 的真簽名。
 */
public class RobotContainer {
  private final DriveSubsystem drive = new DriveSubsystem();
  private final ShooterSubsystem shooter = new ShooterSubsystem();
  private final CommandXboxController controller = new CommandXboxController(0);
  private final XboxController rawController = new XboxController(1);

  public RobotContainer() {
    configureBindings();
  }

  private void configureBindings() {
    // 預設指令：搖桿 arcade 駕駛（左搖桿上推 getLeftY 為負，故取負號前進）。
    drive.setDefaultCommand(
        Commands.run(
            () -> drive.arcadeDrive(-controller.getLeftY(), -controller.getRightX()),
            drive));

    // 按住 A：飛輪加速到目標轉速；放開停止。
    controller
        .a()
        .whileTrue(
            Commands.startEnd(
                () -> shooter.setTargetRpm(3500.0), shooter::stopAll, shooter));

    // 按一下右肩鈕：到速且有球才 feed，序列跑完自動停。
    controller
        .rightBumper()
        .onTrue(
            Commands.sequence(
                Commands.waitUntil(shooter::atSpeed),
                Commands.runOnce(shooter::feed, shooter),
                Commands.waitSeconds(0.5),
                Commands.runOnce(shooter::stopAll, shooter)));

    // 自訂 Trigger：球感測到球時在儀表板提示（此處以 Commands.print 示範）。
    Trigger hasBall = new Trigger(shooter::hasBall);
    hasBall.onTrue(Commands.print("Ball detected"));

    // XboxController 原始讀值（periodic 輪詢寫法亦相容）。
    if (rawController.getAButton()) {
      shooter.feed();
    }
    double rawLeftY = rawController.getLeftY();
    double rawRightX = rawController.getRightX();
    if (Math.abs(rawLeftY) > 0.9 && Math.abs(rawRightX) > 0.9) {
      drive.stop();
    }
  }

  public Command getAutonomousCommand() {
    return Commands.sequence(
        Commands.runOnce(() -> shooter.setTargetRpm(3000.0), shooter),
        Commands.waitUntil(shooter::atSpeed),
        Commands.runOnce(shooter::feed, shooter),
        Commands.waitSeconds(1.0),
        Commands.runOnce(shooter::stopAll, shooter),
        Commands.run(() -> drive.arcadeDrive(0.4, 0.0), drive).withTimeout(2.0),
        Commands.runOnce(drive::stop, drive));
  }
}
