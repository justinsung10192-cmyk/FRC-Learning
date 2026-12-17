package com.revrobotics.spark.config;
/** REVLib 2026 SparkBaseConfig 子集（教學 stub，簽名照真 API）。
 *  inverted/smartCurrentLimit/idleMode 皆回傳 config 本身可串接；
 *  真正生效要呼叫 SparkMax.configure(config, ResetMode, PersistMode)。 */
public class SparkBaseConfig {
  public enum IdleMode { kCoast, kBrake }
  Boolean invertedValue;
  Integer currentLimitValue;
  IdleMode idleModeValue;
  public SparkBaseConfig inverted(boolean inverted) { this.invertedValue = inverted; return this; }
  public SparkBaseConfig smartCurrentLimit(int limit) { this.currentLimitValue = limit; return this; }
  public SparkBaseConfig smartCurrentLimit(int stallLimit, int freeLimit) { this.currentLimitValue = stallLimit; return this; }
  public SparkBaseConfig idleMode(IdleMode mode) { this.idleModeValue = mode; return this; }
}
