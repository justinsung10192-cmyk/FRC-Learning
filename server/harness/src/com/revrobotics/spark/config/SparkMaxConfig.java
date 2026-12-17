package com.revrobotics.spark.config;
/** REVLib 2026 SparkMaxConfig（教學 stub）：new SparkMaxConfig() 後
 *  config.inverted(true) 等設定，再 motor.configure(config, ...) 生效。 */
public class SparkMaxConfig extends SparkBaseConfig {
  @Override public SparkMaxConfig inverted(boolean inverted) { super.inverted(inverted); return this; }
  @Override public SparkMaxConfig smartCurrentLimit(int limit) { super.smartCurrentLimit(limit); return this; }
  @Override public SparkMaxConfig idleMode(IdleMode mode) { super.idleMode(mode); return this; }
}
