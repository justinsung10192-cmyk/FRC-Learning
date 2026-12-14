package edu.wpi.first.math;
/** WPILib MathUtil 子集（harness stub，非真 WPILib）。 */
public final class MathUtil {
  private MathUtil(){}
  public static double clamp(double value,double low,double high){
    return Math.max(low,Math.min(value,high));
  }
  public static int clamp(int value,int low,int high){ return Math.max(low,Math.min(value,high)); }
  public static double applyDeadband(double value,double deadband){
    if(Math.abs(value)<deadband) return 0;
    return value>0 ? (value-deadband)/(1-deadband) : (value+deadband)/(1-deadband);
  }
  public static double applyDeadband(double value,double deadband,double maxMagnitude){
    double v=applyDeadband(value/maxMagnitude,deadband); return v*maxMagnitude;
  }
  public static double inputModulus(double input,double minimumInput,double maximumInput){
    double modulus=maximumInput-minimumInput;
    int numMax=(int)((input-minimumInput)/modulus);
    input-=numMax*modulus;
    int numMin=(int)((input-maximumInput)/modulus);
    input-=numMin*modulus;
    return input;
  }
  public static double angleModulus(double angleRadians){
    return inputModulus(angleRadians,-Math.PI,Math.PI);
  }
  public static boolean isNear(double expected,double actual,double tolerance){
    return Math.abs(expected-actual)<=tolerance;
  }
  public static double interpolate(double startValue,double endValue,double t){
    return startValue+(endValue-startValue)*t;
  }
}
