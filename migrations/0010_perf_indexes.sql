-- 效能索引（2026-12-14 壓力測試，scripts/stress-local.mjs）：
-- 皆為 additive CREATE INDEX IF NOT EXISTS，不動既有表與資料。
-- 部署時以 wrangler d1 migrations apply 套用（本批不部署）。
--
-- 背景：排行榜/總覽/報表對 oj_submissions、attendance_logs、robot_code
-- 做全表聚合（EXPLAIN 皆為 SCAN）。下列 covering index 讓聚合只掃索引、
-- 出席報表的日期範圍查詢走索引而非全表掃描+排序。
-- 注意：D1 rows-read 計費以掃描列數計，索引主要省 D1 CPU/延遲；
-- 排行榜另有 Worker 端 30 秒快取省重複掃描（見 computeLeaderboard）。

-- 排行榜 OJ AC 題數：WHERE verdict='AC' GROUP BY profile_id COUNT(DISTINCT problem_id)
CREATE INDEX IF NOT EXISTS idx_oj_submissions_verdict_profile_problem
  ON oj_submissions(verdict, profile_id, problem_id);

-- 管理總覽 OJ 彙總：GROUP BY profile_id + MAX(created_at)
CREATE INDEX IF NOT EXISTS idx_oj_submissions_profile_verdict_created
  ON oj_submissions(profile_id, verdict, problem_id, created_at);

-- 排行榜出席天數：GROUP BY profile_id COUNT(DISTINCT date(check_in_at))
-- （既有 idx_attendance_profile 只有 profile_id，需回表讀 check_in_at）
CREATE INDEX IF NOT EXISTS idx_attendance_profile_checkin
  ON attendance_logs(profile_id, check_in_at);

-- 出席率報表：WHERE check_in_at 範圍 ORDER BY check_in_at（原全表掃描+排序）
CREATE INDEX IF NOT EXISTS idx_attendance_checkin_profile
  ON attendance_logs(check_in_at, profile_id, duration_minutes);

-- 排行榜已通過課程：WHERE passed=1（原 SCAN robot_code）
CREATE INDEX IF NOT EXISTS idx_robot_code_passed_profile_lesson
  ON robot_code(passed, profile_id, lesson_id);

-- 全表列表排序（管理端繳交總覽）：避免 TEMP B-TREE 排序
CREATE INDEX IF NOT EXISTS idx_submissions_created
  ON submissions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_team_submissions_submitted
  ON team_submissions(submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_ideas_created
  ON ideas(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discussion_threads_created
  ON discussion_threads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assignments_created
  ON assignments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_team_assignments_created
  ON team_assignments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_whiteboards_updated
  ON whiteboards(updated_at DESC);

-- 排行榜/報表名單：WHERE approval_status='approved' ORDER BY created_at
CREATE INDEX IF NOT EXISTS idx_profiles_approval_created
  ON profiles(approval_status, created_at);
