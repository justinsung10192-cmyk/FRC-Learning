package edu.wpi.first.math.controller;
import edu.wpi.first.math.MathUtil;
import harness.SimWorld;
/** WPILib PIDController 子集。時間以模擬 tick 計（每 20ms），非真機 FPGA 時鐘。 */
public class PIDController {
  private double kp,ki,kd; private final double period;
  private double setpoint=0, prevError=0, totalError=0, positionError=0, velocityError=0;
  private boolean first=true, continuous=false; private double minInput,maxInput;
  private double integratorMin=-1, integratorMax=1, posTol=0.05, velTol=Double.POSITIVE_INFINITY;
  public PIDController(double kp,double ki,double kd){ this(kp,ki,kd,0.02); }
  public PIDController(double kp,double ki,double kd,double period){
    this.kp=kp; this.ki=ki; this.kd=kd; this.period=period;
  }
  public void setPID(double kp,double ki,double kd){ this.kp=kp; this.ki=ki; this.kd=kd; }
  public void setP(double p){kp=p;} public void setI(double i){ki=i;} public void setD(double d){kd=d;}
  public double getP(){return kp;} public double getI(){return ki;} public double getD(){return kd;}
  public void setSetpoint(double s){setpoint=s;} public double getSetpoint(){return setpoint;}
  public void setTolerance(double positionTolerance){posTol=positionTolerance;}
  public void setTolerance(double positionTolerance,double velocityTolerance){
    posTol=positionTolerance; velTol=velocityTolerance;
  }
  public void setIntegratorRange(double min,double max){integratorMin=min;integratorMax=max;}
  public void enableContinuousInput(double min,double max){continuous=true;minInput=min;maxInput=max;}
  public void disableContinuousInput(){continuous=false;}
  public void reset(){ totalError=0; prevError=0; first=true; }
  public double getPositionError(){return positionError;}
  public double getVelocityError(){return velocityError;}
  public double getAccumulatedError(){return totalError;}
  public boolean atSetpoint(){
    return Math.abs(positionError)<=posTol && Math.abs(velocityError)<=velTol;
  }
  public double calculate(double measurement){ return calculate(measurement,setpoint); }
  public double calculate(double measurement,double setpoint){
    this.setpoint=setpoint;
    double error=setpoint-measurement;
    if(continuous) error=MathUtil.inputModulus(error,(minInput-maxInput)/2,(maxInput-minInput)/2);
    positionError=error;
    if(ki!=0){
      totalError=MathUtil.clamp(totalError+error*period,integratorMin,integratorMax);
    }
    velocityError=first?0:(error-prevError)/period;
    double out=kp*error+ki*totalError+kd*velocityError;
    prevError=error; first=false;
    return out;
  }
}
