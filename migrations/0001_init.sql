-- FRC 程式教學網站：D1 資料庫建表
-- 執行方式：wrangler d1 migrations apply frc-learning-db --remote

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('admin', 'student')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  due_date TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES assignments(id),
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  content TEXT NOT NULL,
  score INTEGER CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  comment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lesson_progress (
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  lesson_id TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  quiz_score INTEGER CHECK (quiz_score IS NULL OR (quiz_score >= 0 AND quiz_score <= 100)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS code_attempts (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  profile_id TEXT,
  passed INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

-- 預設環境設定
INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES
  ('wpilibVersion', '2026.1.1', datetime('now')),
  ('javaVersion', '17', datetime('now')),
  ('wheelDiameterMeters', '0.1524', datetime('now')),
  ('gearRatio', '8.45', datetime('now')),
  ('maxRpm', '5000', datetime('now'));

CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_profile ON submissions(profile_id);
CREATE INDEX IF NOT EXISTS idx_progress_profile ON lesson_progress(profile_id);
CREATE INDEX IF NOT EXISTS idx_attempts_lesson ON code_attempts(lesson_id);
