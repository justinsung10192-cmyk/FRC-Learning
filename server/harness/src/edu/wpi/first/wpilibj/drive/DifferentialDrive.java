package edu.wpi.first.wpilibj.drive;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.motorcontrol.MotorController;
/** WPILib DifferentialDrive 子集。
 *  arcadeDrive(xSpeed, zRotation)：xSpeed 正值向前，zRotation 正值逆時針（向左轉），照真 WPILib。
 *  兩參數版本照真 WPILib 預設 squareInputs=true（輸入平方保留符號，低速更細膩）；
 *  不想要平方請用三參數版本傳 false。
 *  注意：DifferentialDrive 不自動反轉右側馬達，右側需自行 setInverted(true) 或 config。 */
public class DifferentialDrive {
  private final MotorController left, right;
  private double deadband=0.02, maxOutput=1.0;
  public DifferentialDrive(MotorController leftMotor,MotorController rightMotor){
    this.left=leftMotor; this.right=rightMotor;
  }
  public void arcadeDrive(double xSpeed,double zRotation){ arcadeDrive(xSpeed,zRotation,true); }
  public void arcadeDrive(double xSpeed,double zRotation,boolean squareInputs){
    xSpeed=MathUtil.clamp(xSpeed,-1,1); zRotation=MathUtil.clamp(zRotation,-1,1);
    xSpeed=MathUtil.applyDeadband(xSpeed,deadband);
    zRotation=MathUtil.applyDeadband(zRotation,deadband);
    if(squareInputs){
      xSpeed=Math.copySign(xSpeed*xSpeed,xSpeed);
      zRotation=Math.copySign(zRotation*zRotation,zRotation);
    }
    double leftSpeed=xSpeed-zRotation, rightSpeed=xSpeed+zRotation;
    double max=Math.max(Math.abs(leftSpeed),Math.abs(rightSpeed));
    if(max>1){ leftSpeed/=max; rightSpeed/=max; }
    left.set(leftSpeed*maxOutput); right.set(rightSpeed*maxOutput);
  }
  public void tankDrive(double leftSpeed,double rightSpeed){ tankDrive(leftSpeed,rightSpeed,true); }
  public void tankDrive(double leftSpeed,double rightSpeed,boolean squareInputs){
    leftSpeed=MathUtil.applyDeadband(MathUtil.clamp(leftSpeed,-1,1),deadband);
    rightSpeed=MathUtil.applyDeadband(MathUtil.clamp(rightSpeed,-1,1),deadband);
    if(squareInputs){
      leftSpeed=Math.copySign(leftSpeed*leftSpeed,leftSpeed);
      rightSpeed=Math.copySign(rightSpeed*rightSpeed,rightSpeed);
    }
    left.set(leftSpeed*maxOutput); right.set(rightSpeed*maxOutput);
  }
  public void curvatureDrive(double xSpeed,double zRotation,boolean allowTurnInPlace){
    // 簡化：allowTurnInPlace 時等同 arcade，否則轉向隨速度縮放。
    arcadeDrive(xSpeed, allowTurnInPlace?zRotation:zRotation*Math.abs(xSpeed), false);
  }
  public void setDeadband(double d){ deadband=d; }
  public void setMaxOutput(double m){ maxOutput=m; }
  public void stopMotor(){ left.stopMotor(); right.stopMotor(); }
  public void feed(){ /* harness: 無 watchdog */ }
}
