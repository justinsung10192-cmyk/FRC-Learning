// 機器人課程參考解與典型錯誤程式（僅供測試，勿 import 進前端 bundle）。
// 每課：ROBOT_REFERENCE[lessonId] 必須通過驗收，ROBOT_WRONG[lessonId]
// 是典型錯誤（符號反、不停、漏常數、沒正規化、缺 I 項）必須不通過。
// 課 6-20 全部條目齊全。

export const ROBOT_REFERENCE = {
  // 課 6 馬達控制器：比例控制 + 速度煞車，左右同輸出。
  "wpilib-2": `
double leftPower = 0;
double rightPower = 0;

double calculate(double distanceToTarget, double speed) {
  double power = distanceToTarget * 0.55 - speed * 0.12;
  if (power > 0.85) power = 0.85;
  if (power < -0.85) power = -0.85;
  leftPower = power;
  rightPower = power;
  return 0;
}`,

  // 課 7 Arcade Drive：死區 + 混控 + 正規化。
  "wpilib-3": `
double leftPower = 0;
double rightPower = 0;

double calculate(double joyY, double joyX, double distance, double headingError) {
  double y = joyY;
  double x = joyX;
  if (Math.abs(y) < 0.05) y = 0;
  if (Math.abs(x) < 0.05) x = 0;
  double left = y + x;
  double right = y - x;
  double max = Math.max(Math.abs(left), Math.abs(right));
  if (max > 1) {
    left = left / max;
    right = right / max;
  }
  leftPower = left;
  rightPower = right;
  return 0;
}`,

  // 課 8 編碼器：tick 換算公尺（2048 tick/轉、輪徑 0.1524、齒輪比 8.45）+ 比例控制。
  "sensors-1": `
double power = 0;

double calculate(double encoderTicks, double targetMeters) {
  double metersPerTick = Math.PI * 0.1524 / (2048 * 8.45);
  double traveled = encoderTicks * metersPerTick;
  double error = targetMeters - traveled;
  double p = error * 0.6;
  if (p > 0.7) p = 0.7;
  if (p < -0.7) p = -0.7;
  power = p;
  return 0;
}`,

  // 課 9 陀螺儀：誤差正規化到 -180..180 後比例轉向（走最短路徑）。
  "sensors-3": `
double turn = 0;

double calculate(double gyroDeg, double targetDeg) {
  double error = targetDeg - gyroDeg;
  while (error > 180) error = error - 360;
  while (error < -180) error = error + 360;
  double t = error * 0.03;
  if (t > 0.7) t = 0.7;
  if (t < -0.7) t = -0.7;
  turn = t;
  return 0;
}`,

  // 課 10 PID：Kp + Ki（integral 夾住防 windup）- Kd*velocity。
  "sensors-2": `
double integral = 0;
double power = 0;

double calculate(double position, double target, double velocity) {
  double error = target - position;
  integral = integral + error * 0.02;
  if (integral > 1.0) integral = 1.0;
  if (integral < -1.0) integral = -1.0;
  double p = 0.6 * error + 0.15 * integral - 0.12 * velocity;
  if (p > 1) p = 1;
  if (p < -1) p = -1;
  power = p;
  return 0;
}`
,
  // 課 11 進球：intake 全程開啟，drive 依球距比例減速接近。
  "ir-3": `
double intakePower = 0;
double drivePower = 0;

double calculate(double ballDistance, double hasBall) {
  intakePower = 0.8;
  double d = ballDistance * 0.55;
  if (d > 0.65) d = 0.65;
  if (d < -0.4) d = -0.4;
  drivePower = d;
  return 0;
}`,

  // 課 12 輸送計數：sensorA 有球開 indexer，未存滿開 intake、存滿停。
  "command-1": `
double indexerPower = 0;
double intakePower = 0;

double calculate(double sensorA, double ballsStored, double incoming) {
  if (sensorA > 0.5) {
    indexerPower = 0.8;
  } else {
    indexerPower = 0;
  }
  if (ballsStored < 5) {
    intakePower = 0.8;
  } else {
    intakePower = 0;
  }
  return 0;
}`,

  // 課 13 機構協調狀態機：有球送走（indexer 開、intake 停），沒球吸入。
  "command-2": `
double intakePower = 0;
double indexerPower = 0;

double calculate(double hasBallAtIntake, double ballsStored, double sensorA) {
  if (hasBallAtIntake > 0.5) {
    intakePower = 0;
    indexerPower = 0.8;
  } else if (ballsStored < 5) {
    intakePower = 0.8;
    indexerPower = 0;
  } else {
    intakePower = 0;
    indexerPower = 0;
  }
  return 0;
}`,

  // 課 14 飛輪：前饋 targetRpm/473 + P 回授修正負載落差（加小 I 項消殘差）。
  "ir-1": `
double integral = 0;
double voltage = 0;

double calculate(double targetRpm, double currentRpm) {
  double error = targetRpm - currentRpm;
  integral = integral + error * 0.02;
  if (integral > 2000) integral = 2000;
  if (integral < -2000) integral = -2000;
  double v = targetRpm / 473 + error * 0.004 + integral * 0.00002;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  return 0;
}`,

  // 課 15 射球序列：課 14 飛輪控制 + |誤差| <= 50 才 feed。
  "command-3": `
double voltage = 0;
double feed = 0;

double calculate(double targetRpm, double currentRpm, double ballsRemaining) {
  double error = targetRpm - currentRpm;
  double v = targetRpm / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (Math.abs(error) <= 50 && ballsRemaining > 0) {
    feed = 1;
  } else {
    feed = 0;
  }
  return 0;
}`,
  // 課 16 Limelight：turn 比例瞄準 tx，飛輪前饋+回授，|tx| < 0.7 且到速才 feed。
  "sensors-4": `
double turn = 0;
double voltage = 0;
double feed = 0;

double calculate(double tx, double ty, double currentRpm) {
  double t = tx * 0.04;
  if (t > 0.6) t = 0.6;
  if (t < -0.6) t = -0.6;
  turn = t;
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50) {
    feed = 1;
  } else {
    feed = 0;
  }
  return 0;
}`,

  // 課 17 距離計算：targetRpm = 2200 + 400*distanceM，瞄準 + 到速才 feed。
  "ir-2": `
double turn = 0;
double voltage = 0;
double feed = 0;

double calculate(double distanceM, double currentRpm, double tx) {
  double targetRpm = 2200 + 400 * distanceM;
  double t = tx * 0.04;
  if (t > 0.6) t = 0.6;
  if (t < -0.6) t = -0.6;
  turn = t;
  double error = targetRpm - currentRpm;
  double v = targetRpm / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50) {
    feed = 1;
  } else {
    feed = 0;
  }
  return 0;
}`,

  // 課 18 自動：依 waypointIndex 分段開車/射球/撿球，飛輪全程預轉。
  "wpilib-1": `
double throttle = 0;
double turn = 0;
double intakePower = 0;
double voltage = 0;
double feed = 0;

double calculate(double distance, double headingError, double waypointIndex,
                 double ballsStored, double currentRpm) {
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  feed = 0;
  intakePower = 0;
  if (waypointIndex == 0 || waypointIndex == 2) {
    double th = distance * 0.45;
    if (th > 0.75) th = 0.75;
    if (th < 0) th = 0;
    if (Math.abs(headingError) > 25 && th > 0.15) th = 0.15;
    throttle = th;
    double t = headingError * 0.02;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    if (waypointIndex == 2) intakePower = 0.8;
  } else if (waypointIndex == 1) {
    throttle = 0;
    turn = 0;
    if (Math.abs(error) <= 50 && ballsStored > 0) feed = 1;
  } else {
    throttle = 0;
    turn = 0;
  }
  return 0;
}`,

  // 課 19 按鈕綁定：state 狀態機 latch 一鍵吸球與一鍵瞄準射球。
  "git-2": `
double state = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;
double turn = 0;

double calculate(double buttonIntake, double buttonShoot, double hasBall,
                 double currentRpm, double tx) {
  if (state == 0 && buttonIntake > 0.5) state = 1;
  if (state == 1 && hasBall > 0.5) state = 2;
  if (state == 2 && buttonShoot > 0.5) state = 3;
  intakePower = 0;
  indexerPower = 0;
  voltage = 0;
  feed = 0;
  turn = 0;
  if (state == 1) {
    intakePower = 0.8;
    indexerPower = 0.8;
  } else if (state == 3) {
    double t = tx * 0.04;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    double error = 3500 - currentRpm;
    double v = 3500 / 473 + error * 0.004;
    if (v > 12) v = 12;
    if (v < 0) v = 0;
    voltage = v;
    if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50 && hasBall > 0.5) feed = 1;
  }
  return 0;
}`,

  // 課 20 完整比賽：開車段/射球段分工，手動射球用 latch 等按鈕觸發。
  "ir-4": `
double shootLatch = 0;
double lastWaypoint = -1;
double throttle = 0;
double turn = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;

double calculate(double phase, double distance, double headingError,
                 double waypointIndex, double ballsStored, double currentRpm,
                 double tx, double buttonShoot) {
  if (waypointIndex != lastWaypoint) {
    shootLatch = 0;
    lastWaypoint = waypointIndex;
  }
  if (buttonShoot > 0.5) shootLatch = 1;
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  feed = 0;
  intakePower = 0;
  indexerPower = 0;
  if (waypointIndex == 0 || waypointIndex == 2 || waypointIndex == 4) {
    double th = distance * 0.45;
    if (th > 0.75) th = 0.75;
    if (th < 0) th = 0;
    if (Math.abs(headingError) > 25 && th > 0.15) th = 0.15;
    throttle = th;
    double t = headingError * 0.02;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    if (waypointIndex == 2 || waypointIndex == 4) {
      intakePower = 0.8;
      indexerPower = 0.8;
    }
  } else if (waypointIndex == 1 || waypointIndex == 3 || waypointIndex == 5) {
    throttle = 0;
    double t = tx * 0.04;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    if ((waypointIndex == 1 || shootLatch > 0.5) &&
        Math.abs(tx) < 0.7 && Math.abs(error) <= 50 && ballsStored > 0) {
      feed = 1;
    }
  } else {
    throttle = 0;
    turn = 0;
  }
  return 0;
}`
};

export const ROBOT_WRONG = {
  // 課 6 典型錯誤：固定 power 一直開、不停車，衝出練習區。
  "wpilib-2": `
double leftPower = 0;
double rightPower = 0;

double calculate(double distanceToTarget, double speed) {
  leftPower = 0.8;
  rightPower = 0.8;
  return 0;
}`,

  // 課 7 典型錯誤：混控符號寫反（想右轉卻左輪慢），越轉越偏。
  "wpilib-3": `
double leftPower = 0;
double rightPower = 0;

double calculate(double joyY, double joyX, double distance, double headingError) {
  leftPower = joyY - joyX;
  rightPower = joyY + joyX;
  return 0;
}`,

  // 課 8 典型錯誤：換算漏了齒輪比 8.45，以為走很遠，提早停在約 0.3m。
  "sensors-1": `
double power = 0;

double calculate(double encoderTicks, double targetMeters) {
  double metersPerTick = Math.PI * 0.1524 / 2048;
  double traveled = encoderTicks * metersPerTick;
  double error = targetMeters - traveled;
  double p = error * 0.6;
  if (p > 0.7) p = 0.7;
  if (p < -0.7) p = -0.7;
  power = p;
  return 0;
}`,

  // 課 9 典型錯誤：誤差沒正規化，error = 340 向右繞遠路，總轉角超限。
  "sensors-3": `
double turn = 0;

double calculate(double gyroDeg, double targetDeg) {
  double error = targetDeg - gyroDeg;
  double t = error * 0.03;
  if (t > 0.7) t = 0.7;
  if (t < -0.7) t = -0.7;
  turn = t;
  return 0;
}`,

  // 課 10 典型錯誤：只有 P 項，斜坡擾動造成穩態誤差，停在目標前約 0.1m。
  "sensors-2": `
double power = 0;

double calculate(double position, double target, double velocity) {
  double error = target - position;
  double p = 0.6 * error - 0.12 * velocity;
  if (p > 1) p = 1;
  if (p < -1) p = -1;
  power = p;
  return 0;
}`
,
  // 課 11 典型錯誤：只開車不開 intake，球被車頭推到出界。
  "ir-3": `
double intakePower = 0;
double drivePower = 0;

double calculate(double ballDistance, double hasBall) {
  intakePower = 0;
  double d = ballDistance * 0.55;
  if (d > 0.65) d = 0.65;
  if (d < -0.4) d = -0.4;
  drivePower = d;
  return 0;
}`,

  // 課 12 典型錯誤：intake 一直開不停，存滿後下一顆進來溢出。
  "command-1": `
double indexerPower = 0;
double intakePower = 0;

double calculate(double sensorA, double ballsStored, double incoming) {
  if (sensorA > 0.5) {
    indexerPower = 0.8;
  } else {
    indexerPower = 0;
  }
  intakePower = 0.8;
  return 0;
}`,

  // 課 13 典型錯誤：只吸不送，indexer 從不開啟，球卡在 intake。
  "command-2": `
double intakePower = 0;
double indexerPower = 0;

double calculate(double hasBallAtIntake, double ballsStored, double sensorA) {
  intakePower = 0.8;
  indexerPower = 0;
  return 0;
}`,

  // 課 14 典型錯誤：只有前饋、沒有回授，負載讓轉速停在約 3410 RPM。
  "ir-1": `
double voltage = 0;

double calculate(double targetRpm, double currentRpm) {
  voltage = targetRpm / 473;
  return 0;
}`,

  // 課 15 典型錯誤：feed 一直開，飛輪還沒到速就把球送出去打偏。
  "command-3": `
double voltage = 0;
double feed = 0;

double calculate(double targetRpm, double currentRpm, double ballsRemaining) {
  double error = targetRpm - currentRpm;
  double v = targetRpm / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  feed = 1;
  return 0;
}`,
  // 課 16 典型錯誤：不瞄準（turn = 0）就射，tx = 14 度兩球全偏。
  "sensors-4": `
double turn = 0;
double voltage = 0;
double feed = 0;

double calculate(double tx, double ty, double currentRpm) {
  turn = 0;
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (Math.abs(error) <= 50) {
    feed = 1;
  } else {
    feed = 0;
  }
  return 0;
}`,

  // 課 17 典型錯誤：固定 3500 RPM 射所有距離，2.0m（目標 3000）就打偏。
  "ir-2": `
double turn = 0;
double voltage = 0;
double feed = 0;

double calculate(double distanceM, double currentRpm, double tx) {
  double t = tx * 0.04;
  if (t > 0.6) t = 0.6;
  if (t < -0.6) t = -0.6;
  turn = t;
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50) {
    feed = 1;
  } else {
    feed = 0;
  }
  return 0;
}`,

  // 課 18 典型錯誤：自動開車射球都對，但撿球段停著不動、不開 intake。
  "wpilib-1": `
double throttle = 0;
double turn = 0;
double intakePower = 0;
double voltage = 0;
double feed = 0;

double calculate(double distance, double headingError, double waypointIndex,
                 double ballsStored, double currentRpm) {
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  feed = 0;
  intakePower = 0;
  if (waypointIndex == 0) {
    double th = distance * 0.45;
    if (th > 0.75) th = 0.75;
    if (th < 0) th = 0;
    if (Math.abs(headingError) > 25 && th > 0.15) th = 0.15;
    throttle = th;
    double t = headingError * 0.02;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
  } else if (waypointIndex == 1) {
    throttle = 0;
    turn = 0;
    if (Math.abs(error) <= 50 && ballsStored > 0) feed = 1;
  } else {
    throttle = 0;
    turn = 0;
  }
  return 0;
}`,

  // 課 19 典型錯誤：按鈕邏輯寫反（吸球鈕觸發射球、射球鈕觸發吸球），永遠吸不到球。
  "git-2": `
double state = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;
double turn = 0;

double calculate(double buttonIntake, double buttonShoot, double hasBall,
                 double currentRpm, double tx) {
  if (state == 0 && buttonShoot > 0.5) state = 1;
  if (state == 1 && hasBall > 0.5) state = 2;
  if (state == 2 && buttonIntake > 0.5) state = 3;
  intakePower = 0;
  indexerPower = 0;
  voltage = 0;
  feed = 0;
  turn = 0;
  if (state == 1) {
    intakePower = 0.8;
    indexerPower = 0.8;
  } else if (state == 3) {
    double t = tx * 0.04;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    double error = 3500 - currentRpm;
    double v = 3500 / 473 + error * 0.004;
    if (v > 12) v = 12;
    if (v < 0) v = 0;
    voltage = v;
    if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50 && hasBall > 0.5) feed = 1;
  }
  return 0;
}`,

  // 課 20 典型錯誤：只寫自動段，手動段（phase = 1）全部輸出 0，比賽打不完。
  "ir-4": `
double throttle = 0;
double turn = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;

double calculate(double phase, double distance, double headingError,
                 double waypointIndex, double ballsStored, double currentRpm,
                 double tx, double buttonShoot) {
  throttle = 0;
  turn = 0;
  intakePower = 0;
  indexerPower = 0;
  voltage = 0;
  feed = 0;
  if (phase > 0.5) {
    return 0;
  }
  double error = 3500 - currentRpm;
  double v = 3500 / 473 + error * 0.004;
  if (v > 12) v = 12;
  if (v < 0) v = 0;
  voltage = v;
  if (waypointIndex == 0 || waypointIndex == 2) {
    double th = distance * 0.45;
    if (th > 0.75) th = 0.75;
    if (th < 0) th = 0;
    if (Math.abs(headingError) > 25 && th > 0.15) th = 0.15;
    throttle = th;
    double t = headingError * 0.02;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    if (waypointIndex == 2) {
      intakePower = 0.8;
      indexerPower = 0.8;
    }
  } else if (waypointIndex == 1) {
    double t = tx * 0.04;
    if (t > 0.6) t = 0.6;
    if (t < -0.6) t = -0.6;
    turn = t;
    if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50 && ballsStored > 0) feed = 1;
  }
  return 0;
}`
};

export const ROBOT_WRONG_DESCRIPTIONS = {
  "wpilib-2": "固定 power 不停車",
  "wpilib-3": "混控符號寫反",
  "sensors-1": "換算漏齒輪比 8.45",
  "sensors-3": "誤差沒正規化繞遠路",
  "sensors-2": "只有 P、缺 I 項穩態誤差",
  "ir-3": "只開車不開 intake 推走球",
  "command-1": "存滿不停 intake 溢出",
  "command-2": "只吸不送卡球",
  "ir-1": "只有前饋、無回授停在 3410 RPM",
  "command-3": "不到速就 feed 打偏",
  "sensors-4": "不瞄準就射",
  "ir-2": "固定轉速射所有距離",
  "wpilib-1": "自動不撿球",
  "git-2": "按鈕邏輯寫反",
  "ir-4": "只寫自動、手動全停"
};
