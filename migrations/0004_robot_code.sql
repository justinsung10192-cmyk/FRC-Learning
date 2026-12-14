-- 實戰主線課程：學員每課的程式碼與驗收紀錄（階段一判題與階段二至五模擬驗收共用）。
-- code = 最新一次嘗試送出的程式；passed_code = 最近一次通過驗收的程式（匯出完整機器人程式用）。
-- passed 一旦為 1 不倒退（由 Worker 端 upsert 邏輯保證）；metrics 為 JSON 字串（驗收指標，可為 NULL）。
-- 正式 D1 以 API 執行本檔建表（additive，不動既有表）；部署批次執行，本檔僅為建表定義。
CREATE TABLE IF NOT EXISTS robot_code (
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  lesson_id TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  passed_code TEXT,
  passed INTEGER NOT NULL DEFAULT 0 CHECK (passed IN (0, 1)),
  attempts INTEGER NOT NULL DEFAULT 0,
  metrics TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS idx_robot_code_profile ON robot_code(profile_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_robot_code_lesson ON robot_code(lesson_id, passed);
