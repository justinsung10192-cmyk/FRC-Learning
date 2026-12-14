package harness;

import java.util.*;

/**
 * 課 6-20 情境：物理參數/流程/驗收門檻移植自 src/lib/robot-sim.ts，
 * 判定改為行為斷言清單。方向慣例照真 WPILib：
 * gyro 逆時針正、arcadeDrive zRotation 正值向左、Xbox getLeftY 上推負值、
 * Limelight tx 正值目標在右邊、Dashboard HeadingError 正值目標在左邊（逆時針）。
 * 內部座標：x 向東、y 向北、heading 逆時針正（舊版 y 向南/順時針正，y 與角度取負換算）。
 * 馬達 CAN：1 左底盤、2 右底盤、3 intake、4 indexer（射球時兼 feed 送球）、5 flywheel。
 */
public final class Scenarios {
  private Scenarios() {}

  public static final double TICK = 0.02;
  static final double DRIVE_MAX_SPEED = 3.0, DRIVE_TAU = 0.25, DRIVE_TRACK = 0.6, DRIVE_MAX_OMEGA = 2.5;
  static final double METERS_PER_TICK = Math.PI * 0.1524 / (2048 * 8.45);
  static final double FLYWHEEL_RPM_PER_VOLT = 473, FLYWHEEL_LOAD_RPM = 90, FLYWHEEL_TARGET_RPM = 3500;

  public static final class Assertion {
    public final String name; public final boolean passed; public final String detail;
    Assertion(String n, boolean p, String d) { name = n; passed = p; detail = d; }
  }
  public static final class Frame {
    public double t, x, y, headingDeg, ballsStored, rpm, tx, score, phase;
    public final Map<String, Double> extra = new LinkedHashMap<>();
  }
  public static final class Result {
    public boolean passed; public String message = "";
    public final Map<String, Double> metrics = new LinkedHashMap<>();
    public final List<Assertion> assertions = new ArrayList<>();
  }
  public interface Lesson {
    void init();
    void sense();
    void step();
    boolean isDone();
    Frame frame();
    Result result();
  }

  public static final List<String> LESSON_IDS = List.of(
      "wpilib-2", "wpilib-3", "sensors-1", "sensors-3", "sensors-2",
      "ir-3", "command-1", "command-2", "ir-1", "command-3",
      "sensors-4", "ir-2", "wpilib-1", "git-2", "ir-4");

  public static Lesson create(String lessonId) {
    switch (lessonId) {
      case "wpilib-2": return new L6();
      case "wpilib-3": return new L7();
      case "sensors-1": return new L8();
      case "sensors-3": return new L9();
      case "sensors-2": return new L10();
      case "ir-3": return new L11();
      case "command-1": return new L12();
      case "command-2": return new L13();
      case "ir-1": return new L14();
      case "command-3": return new L15();
      case "sensors-4": return new L16();
      case "ir-2": return new L17();
      case "wpilib-1": return new L18();
      case "git-2": return new L19();
      case "ir-4": return new L20();
      default: return null;
    }
  }

  // ---------- 共用工具 ----------
  static double clamp(double v, double lo, double hi) { return SimWorld.clamp(v, lo, hi); }
  static double norm(double d) { return SimWorld.normalizeDeg(d); }
  static String f(double v, int digits) { return String.format(Locale.ROOT, "%." + digits + "f", v); }
  static double leftPower() { return SimWorld.motorPower(1); }
  /** 右側齒輪箱鏡像安裝：電氣正輸出 = 右輪向後。DifferentialDrive 不自動反轉，
   *  學員必須 rightMotor.setInverted(true)（或 config），沒反轉就真的會原地轉。 */
  static double rightPower() { return -SimWorld.motorPower(2); }
  static double drivePowerAvg() { return (leftPower() + rightPower()) / 2; }
  /** 由左右輪輸出反推轉向 z（逆時針正）：arcadeDrive(0,z) 時 left=-z、right=+z。 */
  static double turnZ() { return clamp((rightPower() - leftPower()) / 2, -1, 1); }
  static boolean intakeOn() { return SimWorld.motorPower(3) > 0.3; }
  static boolean indexerOn() { return SimWorld.motorPower(4) > 0.3; }
  static double flywheelVoltage() { return SimWorld.motorVoltage(5); }
  static void dash(String k, double v) { SimWorld.dashboard.put(k, v); }
  static void limelight(double tx, double ty) {
    Map<String, Object> t = SimWorld.networkTables.computeIfAbsent("limelight", k -> new LinkedHashMap<>());
    t.put("tx", tx); t.put("ty", ty); t.put("tv", 1.0);
  }
  static void senseEncoder(double xMeters, double vMps) {
    SimWorld.setEncoder(0, xMeters / METERS_PER_TICK, vMps / METERS_PER_TICK);
    double rot = xMeters / (Math.PI * 0.1524) * 8.45;
    double rpm = vMps / (Math.PI * 0.1524) * 8.45 * 60;
    SimWorld.setMotorEncoder(1, rot, rpm);
    SimWorld.setMotorEncoder(2, rot, rpm);
  }
  static void senseFlywheel(double rpm, double posRot) { SimWorld.setMotorEncoder(5, posRot, rpm); }
  static double stepFlywheel(double rpm, double voltage) {
    double steady = Math.max(0, voltage * FLYWHEEL_RPM_PER_VOLT - FLYWHEEL_LOAD_RPM);
    double k = 1 - Math.exp(-TICK / 0.35);
    return clamp(rpm + (steady - rpm) * k, 0, 6000);
  }

  static final class Drive {
    double x, y, headingRad, vLeft, vRight, speed, omega;
    Drive(double x, double y) { this.x = x; this.y = y; }
    void step(double left, double right, double leftBias, double rightBias) {
      double k = 1 - Math.exp(-TICK / DRIVE_TAU);
      vLeft += (left * DRIVE_MAX_SPEED * leftBias - vLeft) * k;
      vRight += (right * DRIVE_MAX_SPEED * rightBias - vRight) * k;
      speed = (vLeft + vRight) / 2;
      omega = clamp((vRight - vLeft) / DRIVE_TRACK, -DRIVE_MAX_OMEGA, DRIVE_MAX_OMEGA); // 逆時針正
      headingRad += omega * TICK;
      x += Math.cos(headingRad) * speed * TICK;
      y += Math.sin(headingRad) * speed * TICK;
    }
    double headingDeg() { return norm(Math.toDegrees(headingRad)); }
  }

  /** 瞄準物理：tx 正值目標在右邊；向右轉（z 負）使 tx 減小；z=1 約 90 度/秒逆時針。 */
  static final class Aim {
    double tx, omegaDeg; // omegaDeg 逆時針正
    Aim(double tx) { this.tx = tx; }
    void step(double z) {
      double k = 1 - Math.exp(-TICK / 0.2);
      omegaDeg += (z * 90 - omegaDeg) * k;
      tx = clamp(tx + omegaDeg * TICK, -29.8, 29.8);
    }
  }

  static abstract class Base implements Lesson {
    int ticks = 0; boolean done = false; boolean passedFlag = false; String message = "";
    final double timeoutSec;
    Base(double timeoutSec) { this.timeoutSec = timeoutSec; }
    int timeoutTicks() { return (int) Math.round(timeoutSec / TICK); }
    public boolean isDone() { return done; }
    void finish(boolean passed, String msg) { done = true; passedFlag = passed; message = msg; }
    Result baseResult() {
      Result r = new Result();
      r.message = message;
      r.metrics.put("timeSec", ticks * TICK);
      return r;
    }
    void add(Result r, String name, boolean passed, String detail) {
      r.assertions.add(new Assertion(name, passed, detail));
    }
    Result complete(Result r) {
      r.passed = passedFlag && r.assertions.stream().allMatch(a -> a.passed);
      if (r.message == null || r.message.isEmpty())
        r.message = r.passed ? "驗收通過" : "驗收未通過";
      return r;
    }
    Frame frameBase(double x, double y, double headingDeg) {
      Frame fr = new Frame();
      fr.t = ticks * TICK; fr.x = x; fr.y = y; fr.headingDeg = headingDeg;
      return fr;
    }
  }

  // ---------- 課6 馬達控制器 wpilib-2 ----------
  static final class L6 extends Base {
    final Drive d = new Drive(0, 0); int settle = 0; boolean outOfBounds = false;
    L6() { super(10); }
    public void init() { dash("TargetDistance", 3.0); }
    public void sense() { dash("TargetDistance", 3.0); senseEncoder(d.x, d.speed); SimWorld.gyroAngleDeg = d.headingDeg(); }
    public void step() {
      d.step(leftPower(), rightPower(), 0.995, 1.005); ticks++;
      double err = 3 - d.x;
      settle = Math.abs(err) <= 0.15 && Math.abs(d.speed) < 0.08 ? settle + 1 : 0;
      if (settle >= 25) finish(true, "停在目標線 " + f(Math.abs(err), 2) + " 公尺內，馬達控制成功！");
      else if (d.x > 5 || d.x < -1) { outOfBounds = true; finish(false, "衝出練習區（位置 " + f(d.x, 2) + " m）——接近目標要減速並適時停下。"); }
      else if (ticks >= timeoutTicks()) finish(false, "10 秒到，離目標還有 " + f(err, 2) + " 公尺，未穩定停在 ±0.15 公尺內。");
    }
    public Frame frame() { return frameBase(d.x, d.y, d.headingDeg()); }
    public Result result() {
      Result r = baseResult(); double err = 3 - d.x;
      r.metrics.put("error", err); r.metrics.put("position", d.x);
      add(r, "停在目標 3m ±0.15m 內", Math.abs(err) <= 0.15, "最終位置 " + f(d.x, 2) + " m，誤差 " + f(err, 2) + " m（容差 ±0.15）");
      add(r, "穩定停下（速度 < 0.08 m/s 持續 0.5 秒）", settle >= 25, "最終速度 " + f(d.speed, 2) + " m/s，穩定計時 " + f(settle * TICK, 1) + " / 0.5 秒");
      add(r, "未衝出練習區", !outOfBounds, outOfBounds ? "位置 " + f(d.x, 2) + " m 超出 -1..5 m" : "全程在練習區內");
      return complete(r);
    }
  }

  // ---------- 課7 Arcade Drive wpilib-3 ----------
  static final class L7 extends Base {
    final Drive d = new Drive(0, 0); int wpIndex = 0;
    final double[][] wps = {{2.0, 0}, {3.5, -1.5}, {5.0, 0}}; // 舊版 y 取負（北為正）
    L7() { super(25); }
    public void init() {}
    public void sense() {
      double[] wp = wps[Math.min(wpIndex, 2)];
      double dx = wp[0] - d.x, dy = wp[1] - d.y;
      double distance = Math.hypot(dx, dy);
      double headingErrCcw = norm(Math.toDegrees(Math.atan2(dy, dx) - d.headingRad));
      double headingErrCw = -headingErrCcw; // 駕駛想右轉的量
      double joyY = clamp(distance / 2.0, 0, 0.8) * clamp(Math.cos(Math.toRadians(headingErrCw)), 0.1, 1);
      double joyX = clamp(headingErrCw * 0.015, -0.6, 0.6);
      joyY = clamp(joyY + Math.sin(ticks * 0.9) * 0.04, -1, 1);
      joyX = clamp(joyX + Math.cos(ticks * 1.1) * 0.04, -1, 1);
      double[] axes = SimWorld.xboxAxes(0);
      axes[1] = -joyY; // getLeftY 上推負值
      axes[4] = joyX;  // getRightX 右推正值
      dash("WaypointIndex", wpIndex); dash("Distance", distance); dash("HeadingError", headingErrCcw);
      senseEncoder(d.x, d.speed); SimWorld.gyroAngleDeg = d.headingDeg();
    }
    public void step() {
      d.step(leftPower(), rightPower(), 0.99, 1.01); ticks++;
      if (wpIndex < 3 && Math.hypot(wps[wpIndex][0] - d.x, wps[wpIndex][1] - d.y) <= 0.35) wpIndex++;
      if (wpIndex >= 3) finish(true, "3 個路徑點全部到達，Arcade Drive 混控正確！");
      else if (ticks >= timeoutTicks()) finish(false, "25 秒到，只到達 " + wpIndex + " / 3 個路徑點——檢查混控符號（arcadeDrive 的 zRotation 正值向左，右搖桿右推要取負）。");
    }
    public Frame frame() { Frame fr = frameBase(d.x, d.y, d.headingDeg()); fr.extra.put("waypointIndex", (double) wpIndex); return fr; }
    public Result result() {
      Result r = baseResult(); r.metrics.put("waypointsReached", (double) wpIndex);
      for (int i = 0; i < 3; i++)
        add(r, "到達路徑點 " + (i + 1) + "（0.35m 內）", wpIndex > i, wpIndex > i ? "已到達" : "未到達（共到達 " + wpIndex + " / 3）");
      return complete(r);
    }
  }

  // ---------- 課8 編碼器 sensors-1 ----------
  static final class L8 extends Base {
    double x = 0, v = 0; int settle = 0; boolean outOfBounds = false;
    L8() { super(12); }
    public void init() { dash("TargetDistance", 2.5); }
    public void sense() { dash("TargetDistance", 2.5); senseEncoder(x, v); }
    public void step() {
      double k = 1 - Math.exp(-TICK / 0.3);
      v += (drivePowerAvg() * DRIVE_MAX_SPEED - v) * k; x += v * TICK; ticks++;
      double err = 2.5 - x;
      settle = Math.abs(err) <= 0.05 && Math.abs(v) < 0.05 ? settle + 1 : 0;
      if (settle >= 25) finish(true, "停在 " + f(x, 2) + " 公尺（誤差 " + f(Math.abs(err), 3) + " m），編碼器換算正確！");
      else if (x > 4 || x < -0.5) { outOfBounds = true; finish(false, "衝出練習區（位置 " + f(x, 2) + " m）——檢查換算與減速。"); }
      else if (ticks >= timeoutTicks()) finish(false, "12 秒到，停在 " + f(x, 2) + " 公尺，離目標 " + f(err, 2) + " 公尺——常見原因是換算漏了齒輪比 8.45。");
    }
    public Frame frame() { return frameBase(x, 0, 0); }
    public Result result() {
      Result r = baseResult(); double err = 2.5 - x;
      r.metrics.put("error", err); r.metrics.put("position", x);
      r.metrics.put("encoderTicks", (double) Math.round(x / METERS_PER_TICK));
      add(r, "停在 2.5m ±0.05m 內", Math.abs(err) <= 0.05, "最終位置 " + f(x, 3) + " m，誤差 " + f(err, 3) + " m（容差 ±0.05），編碼器 " + Math.round(x / METERS_PER_TICK) + " tick");
      add(r, "穩定停下（速度 < 0.05 m/s 持續 0.5 秒）", settle >= 25, "最終速度 " + f(v, 3) + " m/s，穩定計時 " + f(settle * TICK, 1) + " / 0.5 秒");
      add(r, "未衝出練習區", !outOfBounds, outOfBounds ? "位置 " + f(x, 2) + " m 超出 -0.5..4 m" : "全程在練習區內");
      return complete(r);
    }
  }

  // ---------- 課9 陀螺儀 sensors-3（起始 170° 逆時針正，目標 -170°，最短逆時針 20°） ----------
  static final class L9 extends Base {
    double gyro = 170, omega = 0, totalRot = 0; int settle = 0;
    L9() { super(10); }
    public void init() { dash("TargetAngle", -170); }
    public void sense() {
      dash("TargetAngle", -170);
      SimWorld.gyroAngleDeg = gyro; SimWorld.gyroRateDegPerSec = omega;
    }
    public void step() {
      double k = 1 - Math.exp(-TICK / 0.2);
      omega += (turnZ() * 120 - omega) * k;
      double delta = omega * TICK;
      gyro = norm(gyro + delta); totalRot += Math.abs(delta); ticks++;
      double err = norm(-170 - gyro);
      settle = Math.abs(err) <= 2 && Math.abs(omega) < 5 ? settle + 1 : 0;
      if (totalRot > 60) finish(false, "總轉角已超過 60 度（繞遠路）——誤差要先正規化到 -180～180，最短只要逆時針轉 20 度。");
      else if (settle >= 25) finish(true, "轉到 " + f(gyro, 1) + " 度並穩定，總轉角 " + f(totalRot, 0) + " 度，角度正規化正確！");
      else if (ticks >= timeoutTicks()) finish(false, "10 秒到，目前 " + f(gyro, 1) + " 度，誤差 " + f(err, 1) + " 度，未穩定在 ±2 度內。");
    }
    public Frame frame() { return frameBase(0, 0, gyro); }
    public Result result() {
      Result r = baseResult(); double err = norm(-170 - gyro);
      r.metrics.put("error", err); r.metrics.put("totalRotationDeg", totalRot);
      add(r, "轉到目標 -170° ±2°", Math.abs(err) <= 2, "最終角度 " + f(gyro, 1) + "°，正規化誤差 " + f(err, 1) + "°（容差 ±2）");
      add(r, "走最短路徑（總轉角 ≤ 60°）", totalRot <= 60, "總轉角 " + f(totalRot, 0) + "°（上限 60°，最短約 20°）");
      add(r, "穩定停下（角速度 < 5°/s 持續 0.5 秒）", settle >= 25, "最終角速度 " + f(omega, 1) + "°/s，穩定計時 " + f(settle * TICK, 1) + " / 0.5 秒");
      return complete(r);
    }
  }

  // ---------- 課10 PID sensors-2 ----------
  static final class L10 extends Base {
    double x = 0, v = 0, maxX = 0; int settle = 0; boolean overshootFail = false, outBack = false;
    L10() { super(12); }
    public void init() { dash("TargetDistance", 4.0); }
    public void sense() { dash("TargetDistance", 4.0); senseEncoder(x, v); }
    public void step() {
      double k = 1 - Math.exp(-TICK / 0.35);
      v += (drivePowerAvg() * 3.2 - 0.25 - v) * k; x += v * TICK;
      if (x > maxX) maxX = x;
      ticks++;
      double err = 4 - x;
      settle = Math.abs(err) <= 0.03 && Math.abs(v) < 0.08 ? settle + 1 : 0;
      if (x > 4.3) { overshootFail = true; finish(false, "過衝超過 0.3 公尺（位置 " + f(x, 2) + " m）——降低 Kp 或加大 Kd 用速度煞車。"); }
      else if (x < -1) { outBack = true; finish(false, "倒退衝出練習區——檢查 PID 符號。"); }
      else if (settle >= 25) finish(true, "停在 " + f(x, 3) + " 公尺，過衝 " + f(Math.max(0, maxX - 4), 2) + " 公尺，PID 調整成功！");
      else if (ticks >= timeoutTicks()) finish(false, "12 秒到，位置 " + f(x, 2) + " 公尺（誤差 " + f(err, 2) + " m）——斜坡上純 P 會有穩態誤差，需要 I 項消除。");
    }
    public Frame frame() { return frameBase(x, 0, 0); }
    public Result result() {
      Result r = baseResult(); double err = 4 - x, over = Math.max(0, maxX - 4);
      r.metrics.put("error", err); r.metrics.put("position", x); r.metrics.put("overshoot", over);
      add(r, "停在 4m ±0.03m 內", Math.abs(err) <= 0.03, "最終位置 " + f(x, 3) + " m，誤差 " + f(err, 3) + " m（容差 ±0.03）");
      add(r, "過衝 ≤ 0.3m", !overshootFail && over <= 0.3, "最大位置 " + f(maxX, 2) + " m，過衝 " + f(over, 2) + " m（上限 0.3）");
      add(r, "穩定停下（速度 < 0.08 m/s 持續 0.5 秒）", settle >= 25, "最終速度 " + f(v, 3) + " m/s，穩定計時 " + f(settle * TICK, 1) + " / 0.5 秒");
      add(r, "未倒退出界", !outBack, outBack ? "位置 " + f(x, 2) + " m" : "全程未倒退出界");
      return complete(r);
    }
  }

  // ---------- 課11 進球 ir-3 ----------
  static final class L11 extends Base {
    double robotX = 0, v = 0, ballX = 2.2; boolean hasBall = false, outOfBounds = false;
    L11() { super(15); }
    public void init() {}
    public void sense() {
      dash("BallDistance", ballX - robotX);
      SimWorld.setDigital(1, hasBall);
      senseEncoder(robotX, v);
    }
    public void step() {
      boolean intake = intakeOn();
      double k = 1 - Math.exp(-TICK / DRIVE_TAU);
      v += (drivePowerAvg() * DRIVE_MAX_SPEED - v) * k;
      robotX += v * TICK; ticks++;
      double dist = ballX - robotX;
      if (!hasBall) {
        if (intake && dist <= 0.65 && dist >= -0.1) {
          double mouth = robotX + 0.32, pull = 1.4 * TICK;
          ballX += clamp(mouth - ballX, -pull, pull);
          if (Math.abs(ballX - mouth) <= 0.1) hasBall = true;
        } else if (dist < 0.38 && dist > -0.5 && v > 0.02) {
          ballX = robotX + 0.38;
        }
      }
      if (hasBall) finish(true, "成功吸入 1 顆球，進球機構運作正確！");
      else if (ballX > 5.5 || robotX > 5.5 || robotX < -1) { outOfBounds = true; finish(false, "球被推出練習區——接近球前要先開啟 intake（> 0.3），不然只會把球推走。"); }
      else if (ticks >= timeoutTicks()) finish(false, "15 秒到還沒吸到球（球距 " + f(ballX - robotX, 2) + " m）——檢查 drive 方向與 intake 是否開啟。");
    }
    public Frame frame() {
      Frame fr = frameBase(robotX, 0, 0);
      fr.ballsStored = hasBall ? 1 : 0; fr.extra.put("ballX", ballX);
      return fr;
    }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("ballDistance", ballX - robotX); r.metrics.put("hasBall", hasBall ? 1.0 : 0.0);
      add(r, "成功吸入 1 顆球", hasBall, hasBall ? "hasBall = 1" : "球距 " + f(ballX - robotX, 2) + " m，尚未吸入");
      add(r, "球未被推出練習區", !outOfBounds, "球位置 " + f(ballX, 2) + " m（上限 5.5）");
      return complete(r);
    }
  }

  // ---------- 課12 輸送計數 command-1 ----------
  static final class L12 extends Base {
    int stored = 0, queue = 0, supplied = 0, nextArrival = 50;
    int enterTicks = 0, indexTicks = 0, fullHold = 0;
    boolean staging = false, overflow = false;
    L12() { super(30); }
    public void init() { dash("BallsStored", 0); }
    public void sense() {
      SimWorld.setDigital(0, staging);
      SimWorld.setDigital(2, queue > 0);
      dash("BallsStored", stored);
    }
    public void step() {
      boolean indexer = indexerOn(), intake = intakeOn();
      ticks++;
      if (ticks >= nextArrival && supplied < 8) { queue++; supplied++; nextArrival += 150; }
      if (staging && indexer) {
        if (++indexTicks >= 30) { staging = false; stored++; indexTicks = 0; }
      }
      if (queue > 0 && !staging && intake) {
        if (++enterTicks >= 20) {
          queue--; staging = true; enterTicks = 0;
          if (stored >= 5) overflow = true;
        }
      }
      if (stored >= 5) fullHold = intake ? 0 : fullHold + 1;
      if (overflow) finish(false, "溢出！已存滿 5 顆還繼續吸入——ballsStored 到 5 就要停下 intake。");
      else if (stored >= 5 && fullHold >= 200) finish(true, "存滿 5 顆並正確停下 intake，輸送計數成功！");
      else if (ticks >= timeoutTicks()) finish(false, "30 秒到，只存了 " + stored + " / 5 顆——檢查 intake/indexer 是否依 sensorA 與 ballsStored 控制。");
    }
    public Frame frame() { Frame fr = frameBase(stored, 0, 0); fr.ballsStored = stored; return fr; }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("ballsStored", (double) stored); r.metrics.put("overflow", overflow ? 1.0 : 0.0);
      add(r, "存滿 5 顆球", stored >= 5, "已存 " + stored + " / 5 顆");
      add(r, "存滿後停下 intake 維持 4 秒", fullHold >= 200, "停下確認 " + f(fullHold * TICK, 1) + " / 4.0 秒");
      add(r, "未溢出", !overflow, overflow ? "存滿後又吸入一顆造成溢出" : "未溢出");
      return complete(r);
    }
  }

  // ---------- 課13 機構協調 command-2 ----------
  static final class L13 extends Base {
    int stored = 0, queue = 0, supplied = 0, nextArrival = 25;
    int enterTicks = 0, indexTicks = 0, jamTicks = 0, maxJam = 0, sensorEdges = 0, prevSensor = 0;
    boolean hasBall = false, jammed = false;
    L13() { super(40); }
    int sensorNow() { return hasBall && indexTicks >= 10 && indexTicks < 40 ? 1 : 0; }
    public void init() { dash("BallsStored", 0); }
    public void sense() {
      SimWorld.setDigital(1, hasBall);
      SimWorld.setDigital(0, sensorNow() == 1);
      dash("BallsStored", stored);
    }
    public void step() {
      boolean intake = intakeOn(), indexer = indexerOn();
      ticks++;
      if (ticks >= nextArrival && supplied < 8) { queue++; supplied++; nextArrival += 100; }
      if (queue > 0 && !hasBall && intake) {
        if (++enterTicks >= 20) { queue--; hasBall = true; enterTicks = 0; indexTicks = 0; jamTicks = 0; }
      }
      if (hasBall && indexer) {
        indexTicks++; jamTicks = 0;
        if (indexTicks >= 40) { hasBall = false; stored++; indexTicks = 0; }
      } else if (hasBall) {
        jamTicks++; if (jamTicks > maxJam) maxJam = jamTicks;
      }
      int s = sensorNow();
      if (s == 1 && prevSensor == 0) sensorEdges++;
      prevSensor = s;
      if (stored >= 5) finish(true, "連續進 5 顆不卡球，機構協調狀態機正確！");
      else if (jamTicks > 100) { jammed = true; finish(false, "卡球！球在 intake 停超過 2 秒且 indexer 沒動——有球時要及時開 indexer 把球送走。"); }
      else if (ticks >= timeoutTicks()) finish(false, "40 秒到，只存了 " + stored + " / 5 顆——檢查 intake/indexer 的協調邏輯。");
    }
    public Frame frame() { Frame fr = frameBase(stored, 0, 0); fr.ballsStored = stored; return fr; }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("ballsStored", (double) stored);
      r.metrics.put("sensorEdges", (double) sensorEdges);
      r.metrics.put("maxJamSec", maxJam * TICK);
      add(r, "連續存滿 5 顆球", stored >= 5, "已存 " + stored + " / 5 顆");
      add(r, "未卡球（球在 intake 停滯 ≤ 2 秒）", !jammed, "最長停滯 " + f(maxJam * TICK, 1) + " 秒（上限 2.0）");
      return complete(r);
    }
  }

  // ---------- 課14 飛輪 ir-1 ----------
  static final class L14 extends Base {
    double rpm = 0, posRot = 0; int settle = 0;
    L14() { super(15); }
    public void init() { dash("TargetRpm", FLYWHEEL_TARGET_RPM); }
    public void sense() { dash("TargetRpm", FLYWHEEL_TARGET_RPM); senseFlywheel(rpm, posRot); }
    public void step() {
      rpm = stepFlywheel(rpm, flywheelVoltage());
      posRot += rpm / 60 * TICK; ticks++;
      double err = FLYWHEEL_TARGET_RPM - rpm;
      settle = Math.abs(err) <= 50 ? settle + 1 : 0;
      if (settle >= 50) finish(true, "飛輪穩定在 " + Math.round(rpm) + " RPM（誤差 " + Math.abs(Math.round(err)) + "），前饋 + 回授正確！");
      else if (ticks >= timeoutTicks()) finish(false, "15 秒到，轉速 " + Math.round(rpm) + " RPM（誤差 " + Math.round(err) + "）——純前饋會因負載停在目標下方約 90 RPM，要加回授修正。");
    }
    public Frame frame() { Frame fr = frameBase(0, 0, 0); fr.rpm = rpm; return fr; }
    public Result result() {
      Result r = baseResult(); double err = FLYWHEEL_TARGET_RPM - rpm;
      r.metrics.put("error", err); r.metrics.put("rpm", rpm);
      add(r, "飛輪到速 3500 ±50 RPM", Math.abs(err) <= 50, "最終轉速 " + Math.round(rpm) + " RPM，誤差 " + Math.round(err) + "（容差 ±50）");
      add(r, "穩定維持 1 秒", settle >= 50, "穩定計時 " + f(settle * TICK, 1) + " / 1.0 秒");
      return complete(r);
    }
  }

  // ---------- 課15 射球序列 command-3 ----------
  static final class L15 extends Base {
    double rpm = 0, posRot = 0, lastShotError = 0;
    int balls = 3, hits = 0, shots = 0, cooldown = 0;
    L15() { super(25); }
    public void init() { dash("TargetRpm", FLYWHEEL_TARGET_RPM); dash("BallsRemaining", balls); }
    public void sense() {
      dash("TargetRpm", FLYWHEEL_TARGET_RPM); dash("BallsRemaining", balls);
      senseFlywheel(rpm, posRot);
    }
    public void step() {
      rpm = stepFlywheel(rpm, flywheelVoltage());
      posRot += rpm / 60 * TICK; ticks++;
      if (cooldown > 0) cooldown--;
      boolean shotNow = false;
      if (indexerOn() && balls > 0 && cooldown <= 0) {
        lastShotError = FLYWHEEL_TARGET_RPM - rpm;
        if (Math.abs(lastShotError) <= 100) hits++;
        shots++; balls--;
        rpm = Math.max(0, rpm - 450);
        cooldown = 25; shotNow = true;
      }
      if (hits >= 3) finish(true, "3 球全進！到速才 feed、掉速後等回復，射球序列正確。");
      else if (shotNow && balls <= 0) finish(false, "球用完了，只進 " + hits + " / 3 球（最後一球射出誤差 " + Math.round(lastShotError) + " RPM）——要等 |誤差| ≤ 100 才 feed。");
      else if (ticks >= timeoutTicks()) finish(false, "25 秒到，命中 " + hits + " / 3 球——檢查飛輪控制與 feed 時機。");
    }
    public Frame frame() {
      Frame fr = frameBase(0, 0, 0); fr.rpm = rpm; fr.ballsStored = balls;
      fr.extra.put("hits", (double) hits); return fr;
    }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("hits", (double) hits); r.metrics.put("shots", (double) shots);
      r.metrics.put("ballsRemaining", (double) balls); r.metrics.put("lastShotError", lastShotError);
      r.metrics.put("rpm", rpm);
      add(r, "3 球全部命中", hits >= 3, "命中 " + hits + " / 3 球（射出 " + shots + " 球）");
      add(r, "無打偏（射出時轉速誤差 ≤ 100 RPM）", shots == hits && shots > 0,
          shots == 0 ? "尚未射出任何球" : "射出 " + shots + " 球、命中 " + hits + " 球，最後一球誤差 " + Math.round(lastShotError) + " RPM");
      return complete(r);
    }
  }

  // ---------- 課16 Limelight sensors-4 ----------
  static final class L16 extends Base {
    final Aim aim = new Aim(14);
    double rpm = 0, posRot = 0, lastShotTx = 0, maxShotTx = 0, maxShotErr = 0;
    int balls = 2, hits = 0, shots = 0, cooldown = 0;
    L16() { super(25); }
    public void init() { dash("TargetRpm", FLYWHEEL_TARGET_RPM); }
    public void sense() {
      dash("TargetRpm", FLYWHEEL_TARGET_RPM); dash("BallsRemaining", balls);
      limelight(aim.tx, 6.2); senseFlywheel(rpm, posRot);
    }
    public void step() {
      aim.step(turnZ());
      rpm = stepFlywheel(rpm, flywheelVoltage());
      posRot += rpm / 60 * TICK; ticks++;
      if (cooldown > 0) cooldown--;
      boolean shotNow = false;
      if (indexerOn() && balls > 0 && cooldown <= 0) {
        lastShotTx = aim.tx;
        maxShotTx = Math.max(maxShotTx, Math.abs(aim.tx));
        maxShotErr = Math.max(maxShotErr, Math.abs(FLYWHEEL_TARGET_RPM - rpm));
        if (Math.abs(aim.tx) < 1 && Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= 100) hits++;
        shots++; balls--;
        rpm = Math.max(0, rpm - 450);
        cooldown = 25; shotNow = true;
      }
      if (hits >= 2) finish(true, "2 球全進！Limelight 瞄準與到速 feed 都正確。");
      else if (shotNow && balls <= 0) finish(false, "球用完了，只進 " + hits + " / 2 球（最後一球射出時 tx = " + f(lastShotTx, 1) + " 度）——要等 |tx| < 1 度且飛輪到速才 feed。");
      else if (ticks >= timeoutTicks()) finish(false, "25 秒到，命中 " + hits + " / 2 球，tx = " + f(aim.tx, 1) + " 度——檢查 turn 符號（tx 正值目標在右邊，要向右轉，zRotation 給負值）與 feed 條件。");
    }
    public Frame frame() {
      Frame fr = frameBase(0, 0, -aim.tx); fr.rpm = rpm; fr.tx = aim.tx; fr.ballsStored = balls;
      fr.extra.put("hits", (double) hits); return fr;
    }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("hits", (double) hits); r.metrics.put("shots", (double) shots);
      r.metrics.put("tx", aim.tx); r.metrics.put("rpm", rpm);
      add(r, "2 球全部命中", hits >= 2, "命中 " + hits + " / 2 球（射出 " + shots + " 球）");
      add(r, "射出時已對準（|tx| < 1°）", shots > 0 && maxShotTx < 1,
          shots == 0 ? "尚未射出任何球，目前 tx = " + f(aim.tx, 1) + "°" : "射出時最大 |tx| = " + f(maxShotTx, 2) + "°（上限 1）");
      add(r, "射出時飛輪到速（誤差 ≤ 100 RPM）", shots > 0 && maxShotErr <= 100,
          shots == 0 ? "尚未射出任何球" : "射出時最大轉速誤差 " + Math.round(maxShotErr) + " RPM（上限 100）");
      return complete(r);
    }
  }

  // ---------- 課17 距離計算 ir-2 ----------
  static final class L17 extends Base {
    final double[] distances = {2.0, 3.5, 5.0};
    final double[] txStarts = {10, -12, 8};
    final Aim aim = new Aim(10);
    double rpm = 0, posRot = 0, lastShotError = 0;
    int stage = 0, hits = 0, shots = 0, cooldown = 0;
    boolean missed = false;
    L17() { super(40); }
    double distanceNow() { return distances[Math.min(stage, 2)]; }
    double targetNow() { return 2200 + 400 * distanceNow(); }
    public void init() { dash("DistanceM", distanceNow()); }
    public void sense() {
      dash("DistanceM", distanceNow());
      limelight(aim.tx, 6.2); senseFlywheel(rpm, posRot);
    }
    public void step() {
      aim.step(turnZ());
      rpm = stepFlywheel(rpm, flywheelVoltage());
      posRot += rpm / 60 * TICK; ticks++;
      if (cooldown > 0) cooldown--;
      if (indexerOn() && stage < 3 && cooldown <= 0) {
        double target = targetNow();
        lastShotError = target - rpm;
        boolean hit = Math.abs(aim.tx) < 1 && Math.abs(lastShotError) <= 100;
        shots++;
        rpm = Math.max(0, rpm - 450);
        cooldown = 25;
        if (!hit) {
          missed = true;
          finish(false, f(distanceNow(), 1) + " 公尺這一球打偏（目標 " + Math.round(target) + " RPM、射出誤差 "
              + Math.round(lastShotError) + " RPM、tx " + f(aim.tx, 1) + " 度）——每個距離只有 1 球，要依距離算轉速並對準才射。");
          return;
        }
        hits++; stage++;
        if (stage >= 3) { finish(true, "三個距離全部命中！依距離計算轉速與瞄準都正確。"); return; }
        aim.tx = txStarts[stage]; aim.omegaDeg = 0;
      }
      if (ticks >= timeoutTicks())
        finish(false, "40 秒到，命中 " + hits + " / 3 球（目前距離 " + f(distanceNow(), 1) + " m、目標 "
            + Math.round(targetNow()) + " RPM、目前 " + Math.round(rpm) + " RPM、tx " + f(aim.tx, 1) + " 度）。");
    }
    public Frame frame() {
      Frame fr = frameBase(0, 0, -aim.tx); fr.rpm = rpm; fr.tx = aim.tx;
      fr.extra.put("distanceM", distanceNow()); fr.extra.put("targetRpm", targetNow());
      fr.extra.put("stage", (double) stage); fr.extra.put("hits", (double) hits);
      return fr;
    }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("hits", (double) hits); r.metrics.put("shots", (double) shots);
      r.metrics.put("distanceM", distanceNow()); r.metrics.put("targetRpm", targetNow());
      r.metrics.put("tx", aim.tx); r.metrics.put("rpm", rpm);
      String[] labels = {"2.0m（目標 3000 RPM）", "3.5m（目標 3600 RPM）", "5.0m（目標 4200 RPM）"};
      for (int i = 0; i < 3; i++)
        add(r, "命中 " + labels[i], hits > i, hits > i ? "已命中" : "未命中（共命中 " + hits + " / 3）");
      add(r, "未打偏（每距離只有 1 球）", !missed, missed ? "有一球打偏" : "無打偏");
      return complete(r);
    }
  }

  // ---------- 課18 自動 wpilib-1 ----------
  static final class L18 extends Base {
    final Drive d = new Drive(0, 0);
    final double[] wp0 = {2.5, 0}, cluster = {4.3, -1.3};
    int waypoint = 0, ballsStored = 3, hits = 0, shots = 0, collected = 0;
    int collectTicks = 0, cooldown = 0, score = 0;
    double rpm = 0, posRot = 0;
    L18() { super(15); }
    double[] targetPoint() { return waypoint == 0 ? wp0 : waypoint == 2 ? cluster : null; }
    double[] nav() {
      double[] p = targetPoint();
      if (p == null) return new double[]{0, 0};
      double dx = p[0] - d.x, dy = p[1] - d.y;
      return new double[]{Math.hypot(dx, dy), norm(Math.toDegrees(Math.atan2(dy, dx) - d.headingRad))};
    }
    public void init() { dash("TargetRpm", FLYWHEEL_TARGET_RPM); }
    public void sense() {
      double[] n = nav();
      dash("Distance", n[0]); dash("HeadingError", n[1]); // 正值目標在左邊（逆時針）
      dash("WaypointIndex", waypoint); dash("BallsStored", ballsStored);
      dash("TargetRpm", FLYWHEEL_TARGET_RPM);
      senseEncoder(d.x, d.speed); senseFlywheel(rpm, posRot);
      SimWorld.gyroAngleDeg = d.headingDeg();
    }
    public void step() {
      d.step(leftPower(), rightPower(), 0.99, 1.01);
      rpm = stepFlywheel(rpm, flywheelVoltage());
      posRot += rpm / 60 * TICK; ticks++;
      if (cooldown > 0) cooldown--;
      if (waypoint == 0 && nav()[0] <= 0.35) {
        score += 5; waypoint = 1;
      } else if (waypoint == 1) {
        if (indexerOn() && ballsStored > 0 && cooldown <= 0) {
          if (Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= 100) { hits++; score += 4; }
          shots++; ballsStored--;
          rpm = Math.max(0, rpm - 450); cooldown = 25;
          if (ballsStored <= 0) waypoint = 2;
        }
      } else if (waypoint == 2) {
        if (nav()[0] <= 0.65 && intakeOn() && collected < 2) {
          if (++collectTicks >= 25) {
            collectTicks = 0; collected++; ballsStored++; score += 2;
            if (collected >= 2) waypoint = 3;
          }
        } else collectTicks = 0;
      }
      if (waypoint >= 3) {
        boolean ok = score >= 19;
        finish(ok, ok ? "自動流程完成，得分 " + score + " / 21，達標！"
            : "自動流程完成但得分 " + score + " / 21，未達標 19（射進 " + hits + " / 3 球）——到速才 feed。");
      } else if (ticks >= timeoutTicks()) {
        List<String> unmet = new ArrayList<>();
        if (waypoint == 0) unmet.add("未開出起始區（距路徑點還 " + f(nav()[0], 2) + " m，要進 0.35 m 內）");
        if (waypoint <= 1) unmet.add("射球未完成（射進 " + hits + " / 3 球）");
        if (waypoint <= 2) unmet.add("撿球未完成（撿到 " + collected + " / 2 球）");
        finish(false, "15 秒自動時間到，停在階段 " + waypoint + "，得分 " + score + " / 21。未達成：" + String.join("；", unmet) + "。");
      }
    }
    public Frame frame() {
      Frame fr = frameBase(d.x, d.y, d.headingDeg());
      fr.ballsStored = ballsStored; fr.rpm = rpm; fr.score = score;
      fr.extra.put("waypointIndex", (double) waypoint);
      return fr;
    }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("score", (double) score); r.metrics.put("hits", (double) hits);
      r.metrics.put("shots", (double) shots); r.metrics.put("collected", (double) collected);
      r.metrics.put("ballsStored", (double) ballsStored); r.metrics.put("waypointIndex", (double) waypoint);
      r.metrics.put("rpm", rpm);
      add(r, "離開起始區（+5 分）", waypoint >= 1, waypoint >= 1 ? "已到達路徑點" : "距路徑點 " + f(nav()[0], 2) + " m");
      add(r, "射進 3 球（每球 +4 分）", hits >= 3, "射進 " + hits + " / 3 球");
      add(r, "撿到 2 球（每球 +2 分練習計分）", collected >= 2, "撿到 " + collected + " / 2 球");
      add(r, "總分達標 19 / 21", score >= 19, "得分 " + score + " / 21（達標 19）");
      return complete(r);
    }
  }

  // ---------- 課19 按鈕綁定 git-2（A 吸球、B 射球） ----------
  static final class L19 extends Base {
    final Aim aim = new Aim(13);
    double rpm = 0, posRot = 0;
    boolean hasBall = false, missed = false;
    int collectTicks = 0, shootButtonTick = -1, hits = 0, shots = 0;
    L19() { super(40); }
    boolean buttonIntakeNow() { return ticks >= 50 && ticks < 75; }
    boolean buttonShootNow() { return shootButtonTick >= 0 && ticks >= shootButtonTick && ticks < shootButtonTick + 25; }
    public void init() { dash("TargetRpm", FLYWHEEL_TARGET_RPM); }
    public void sense() {
      boolean[] b = SimWorld.xboxButtons(0);
      b[1] = buttonIntakeNow(); // A
      b[2] = buttonShootNow();  // B
      SimWorld.setDigital(1, hasBall);
      dash("TargetRpm", FLYWHEEL_TARGET_RPM);
      limelight(aim.tx, 6.2); senseFlywheel(rpm, posRot);
    }
    public void step() {
      aim.step(turnZ());
      rpm = stepFlywheel(rpm, flywheelVoltage());
      posRot += rpm / 60 * TICK; ticks++;
      boolean hadBallAtTickStart = hasBall;
      if (!hasBall && intakeOn() && indexerOn()) {
        if (++collectTicks >= 50) { hasBall = true; shootButtonTick = ticks + 50; }
      }
      boolean shotNow = false;
      // indexer 兼 feed：吸球完成當下 indexer 還開著，不算射球；
      // 下一 tick 學員看到 hasBall 後若仍開著 indexer，才判定 feed。
      if (indexerOn() && hasBall && hadBallAtTickStart) {
        boolean hit = Math.abs(aim.tx) < 1 && Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= 100;
        if (hit) hits++; else missed = true;
        shots++; hasBall = false;
        rpm = Math.max(0, rpm - 450);
        shotNow = true;
      }
      if (hits >= 1) finish(true, "一鍵吸球 + 一鍵瞄準射球完成，按鈕綁定序列正確！");
      else if (shotNow) finish(false, "射偏了（射出時 tx = " + f(aim.tx, 1) + " 度），只有 1 球——射球序列要等對準且到速才 feed。");
      else if (ticks >= timeoutTicks()) finish(false, "40 秒到，序列未完成（hasBall = " + (hasBall ? 1 : 0) + "）——按鈕只按 0.5 秒，要用欄位 latch 住序列；吸球需 intake 與 indexer 同時開啟。");
    }
    public Frame frame() {
      Frame fr = frameBase(0, 0, -aim.tx); fr.rpm = rpm; fr.tx = aim.tx;
      fr.ballsStored = hasBall ? 1 : 0;
      fr.extra.put("buttonIntake", buttonIntakeNow() ? 1.0 : 0.0);
      fr.extra.put("buttonShoot", buttonShootNow() ? 1.0 : 0.0);
      return fr;
    }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("hits", (double) hits); r.metrics.put("shots", (double) shots);
      r.metrics.put("hasBall", hasBall ? 1.0 : 0.0); r.metrics.put("tx", aim.tx); r.metrics.put("rpm", rpm);
      add(r, "一鍵吸球成功（hasBall 曾為 1）", hasBall || shots > 0, (hasBall || shots > 0) ? "已吸到球" : "尚未吸到球");
      add(r, "一鍵瞄準射進 1 球", hits >= 1, "命中 " + hits + " / 1 球，tx = " + f(aim.tx, 1) + "°");
      add(r, "未打偏", !missed, missed ? "射偏（對準或到速條件未滿足就 feed）" : "無打偏");
      return complete(r);
    }
  }

  // ---------- 課20 完整比賽 ir-4 ----------
  static final class L20 extends Base {
    final Drive d = new Drive(0, 0);
    final Aim aim = new Aim(0);
    final double[] wp0 = {2.5, 0}, clusterAuto = {4.3, -1.3}, clusterTeleop = {5.6, 1.1};
    int waypoint = 0, ballsStored = 3, score = 0, hits = 0, autoHits = 0, teleopHits = 0, shots = 0;
    int collectedStage = 0, collectTicks = 0, cooldown = 0, shootButtonTick = -1;
    boolean shootEnabled = false;
    double rpm = 0, posRot = 0;
    L20() { super(45); }
    int phaseNow() { return ticks < 750 ? 0 : 1; }
    boolean isShootStage() { return waypoint == 1 || waypoint == 3 || waypoint == 5; }
    double[] targetPoint() {
      return waypoint == 0 ? wp0 : waypoint == 2 ? clusterAuto : waypoint == 4 ? clusterTeleop : null;
    }
    double[] nav() {
      double[] p = targetPoint();
      if (p == null) return new double[]{0, 0};
      double dx = p[0] - d.x, dy = p[1] - d.y;
      return new double[]{Math.hypot(dx, dy), norm(Math.toDegrees(Math.atan2(dy, dx) - d.headingRad))};
    }
    boolean buttonShootNow() {
      return shootButtonTick >= 0 && ticks >= shootButtonTick && ticks < shootButtonTick + 25;
    }
    void enterShootStage(int stage, double txStart, int buttonDelay) {
      waypoint = stage; aim.tx = txStart; aim.omegaDeg = 0;
      shootEnabled = stage == 1;
      shootButtonTick = buttonDelay >= 0 ? ticks + buttonDelay : -1;
    }
    public void init() { dash("TargetRpm", FLYWHEEL_TARGET_RPM); }
    public void sense() {
      double[] n = nav();
      dash("Phase", phaseNow()); dash("Distance", n[0]); dash("HeadingError", n[1]);
      dash("WaypointIndex", waypoint); dash("BallsStored", ballsStored);
      dash("TargetRpm", FLYWHEEL_TARGET_RPM);
      boolean[] b = SimWorld.xboxButtons(0);
      b[2] = buttonShootNow(); // B 射球鈕
      limelight(aim.tx, 6.2);
      senseEncoder(d.x, d.speed); senseFlywheel(rpm, posRot);
      SimWorld.gyroAngleDeg = d.headingDeg();
    }
    public void step() {
      if (isShootStage()) aim.step(turnZ());
      d.step(leftPower(), rightPower(), 0.99, 1.01);
      rpm = stepFlywheel(rpm, flywheelVoltage());
      posRot += rpm / 60 * TICK; ticks++;
      if (cooldown > 0) cooldown--;
      if (buttonShootNow()) shootEnabled = true;
      if (ticks == 750 && waypoint < 3) enterShootStage(3, -11, 50);
      if (waypoint == 0 && nav()[0] <= 0.35) {
        score += 5; enterShootStage(1, 7, -1);
      } else if (isShootStage()) {
        if (indexerOn() && shootEnabled && ballsStored > 0 && cooldown <= 0) {
          boolean hit = Math.abs(aim.tx) < 1 && Math.abs(FLYWHEEL_TARGET_RPM - rpm) <= 100;
          if (hit) {
            hits++;
            if (waypoint == 1) { autoHits++; score += 4; }
            else { teleopHits++; score += 2; }
          }
          shots++; ballsStored--;
          rpm = Math.max(0, rpm - 450); cooldown = 25;
        }
        if (ballsStored <= 0) {
          if (waypoint == 1) { waypoint = 2; collectedStage = 0; collectTicks = 0; }
          else if (waypoint == 3 && phaseNow() == 1) { waypoint = 4; collectedStage = 0; collectTicks = 0; }
          else if (waypoint == 5) waypoint = 6;
        }
      } else if (waypoint == 2 || waypoint == 4) {
        if (nav()[0] <= 0.65 && intakeOn() && indexerOn() && collectedStage < 2) {
          if (++collectTicks >= 25) {
            collectTicks = 0; collectedStage++; ballsStored++;
            if (collectedStage >= 2) {
              if (waypoint == 2) enterShootStage(3, -11, Math.max(0, 750 - ticks) + 50);
              else enterShootStage(5, 10, 50);
            }
          }
        } else collectTicks = 0;
      }
      if (waypoint >= 6) {
        boolean ok = score >= 21;
        finish(ok, ok ? "完整比賽打完，總分 " + score + " / 25，達標！可以匯出你的機器人程式了。"
            : "比賽打完但總分 " + score + " / 25，未達標 21（自動進 " + autoHits + " 球、手動進 " + teleopHits + " 球）——瞄準對齊且到速才 feed。");
      } else if (ticks >= timeoutTicks()) {
        finish(false, "45 秒到，比賽未打完（階段 " + waypoint + "，得分 " + score + " / 25，達標 21；自動進 "
            + autoHits + " 球、手動進 " + teleopHits + " 球，車上剩 " + ballsStored + " 球）。");
      }
    }
    public Frame frame() {
      Frame fr = frameBase(d.x, d.y, d.headingDeg());
      fr.ballsStored = ballsStored; fr.rpm = rpm; fr.tx = aim.tx;
      fr.score = score; fr.phase = phaseNow();
      fr.extra.put("waypointIndex", (double) waypoint);
      fr.extra.put("buttonShoot", buttonShootNow() ? 1.0 : 0.0);
      return fr;
    }
    public Result result() {
      Result r = baseResult();
      r.metrics.put("score", (double) score); r.metrics.put("hits", (double) hits);
      r.metrics.put("autoHits", (double) autoHits); r.metrics.put("teleopHits", (double) teleopHits);
      r.metrics.put("shots", (double) shots); r.metrics.put("ballsStored", (double) ballsStored);
      r.metrics.put("waypointIndex", (double) waypoint); r.metrics.put("phase", (double) phaseNow());
      r.metrics.put("tx", aim.tx); r.metrics.put("rpm", rpm);
      add(r, "完成全部比賽階段（自動 + 手動兩輪）", waypoint >= 6, "目前階段 " + waypoint + " / 6");
      add(r, "總分達標 21 / 25", score >= 21,
          "得分 " + score + " / 25（達標 21；離開起始區 5 + 自動每球 4 + 手動每球 2，自動進 "
              + autoHits + " 球、手動進 " + teleopHits + " 球）");
      return complete(r);
    }
  }
}
