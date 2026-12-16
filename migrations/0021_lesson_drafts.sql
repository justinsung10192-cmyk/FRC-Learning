-- 進度儲存（2026-12-16 使用者指示）：同一堂課不一定要一次完成。
-- 未完成作答（程式/測驗選擇/模擬與清單狀態）存 lesson_drafts，
-- 與 robot_code（passed_code）/lesson_progress（成績）/track_progress
-- 完全分開，儲存未完成進度不覆寫已通過紀錄。純新增表，不動既有資料。

CREATE TABLE IF NOT EXISTS lesson_drafts (
  profile_id TEXT NOT NULL,
  track TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, track, lesson_id)
);
