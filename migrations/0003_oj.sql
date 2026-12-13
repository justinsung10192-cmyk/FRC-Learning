-- 線上判題（OJ）送出紀錄：ZeroJudge 式判題，題目與測資在 worker/src/oj-problems.js，
-- 判題由外部免費服務（Judge0 CE）執行，這裡只存送出結果與程式碼。
CREATE TABLE IF NOT EXISTS oj_submissions (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  profile_name TEXT NOT NULL,
  problem_id TEXT NOT NULL,
  verdict TEXT NOT NULL,
  passed INTEGER NOT NULL,
  total INTEGER NOT NULL,
  code TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_oj_submissions_profile ON oj_submissions(profile_id, created_at);
CREATE INDEX IF NOT EXISTS idx_oj_submissions_problem ON oj_submissions(problem_id, verdict);
