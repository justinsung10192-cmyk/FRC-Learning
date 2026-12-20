-- 小關卡作答紀錄（2026-12-20）：幹部要看每個小關卡的通過、答錯內容與嘗試紀錄。
-- Additive 新表，不動既有資料；舊作答無紀錄，幹部畫面顯示「未記錄」，不編造。
-- 學員端每次作答經 POST /api/mini-attempts 回報（本人寫入）；
-- 讀取僅幹部/admin（robot-student 明細內含）。attempt_no 由 Worker 依
-- (profile_id, lesson_id, mini_index) 計數寫入。
-- 部署順序：先套用本 migration 再部署 Worker（Worker 另有缺表 fallback）。

CREATE TABLE IF NOT EXISTS mini_attempts (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  mini_index INTEGER NOT NULL CHECK (mini_index >= 0 AND mini_index <= 99),
  mini_title TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT '',
  answer TEXT NOT NULL DEFAULT '',
  correct INTEGER NOT NULL DEFAULT 0 CHECK (correct IN (0, 1)),
  attempt_no INTEGER NOT NULL DEFAULT 1 CHECK (attempt_no >= 1),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mini_attempts_profile_lesson
  ON mini_attempts (profile_id, lesson_id, mini_index, created_at);
