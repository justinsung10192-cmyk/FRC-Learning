-- FRC 培訓缺口主線（2026-12-15）：放寬 track CHECK，新增
-- electrical（配電與氣動）/ competition（比賽實務）/ outreach（公關行政）。
-- SQLite 無法直接修改 CHECK，採建新表→複製既有資料→換名；不刪學員資料。

CREATE TABLE track_progress_new (
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  track TEXT NOT NULL CHECK (track IN ('fusion', 'machining', 'electrical', 'competition', 'outreach')),
  lesson_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'attempted' CHECK (status IN ('attempted', 'passed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  metrics TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, track, lesson_id)
);
INSERT INTO track_progress_new (profile_id, track, lesson_id, status, attempts, metrics, updated_at)
SELECT profile_id, track, lesson_id, status, attempts, metrics, updated_at FROM track_progress;
DROP TABLE track_progress;
ALTER TABLE track_progress_new RENAME TO track_progress;
CREATE INDEX IF NOT EXISTS idx_track_progress_track_status
  ON track_progress(track, status);

CREATE TABLE signoff_submissions_new (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  track TEXT NOT NULL CHECK (track IN ('fusion', 'machining', 'electrical', 'competition', 'outreach')),
  lesson_id TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  file_url TEXT,
  file_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_id TEXT REFERENCES profiles(id),
  comment TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);
INSERT INTO signoff_submissions_new
  (id, profile_id, track, lesson_id, content, file_url, file_name, status, reviewer_id, comment, created_at, reviewed_at)
SELECT id, profile_id, track, lesson_id, content, file_url, file_name, status, reviewer_id, comment, created_at, reviewed_at
FROM signoff_submissions;
DROP TABLE signoff_submissions;
ALTER TABLE signoff_submissions_new RENAME TO signoff_submissions;
CREATE INDEX IF NOT EXISTS idx_signoff_status_created
  ON signoff_submissions(status, created_at);
CREATE INDEX IF NOT EXISTS idx_signoff_profile_created
  ON signoff_submissions(profile_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_signoff_one_pending
  ON signoff_submissions(profile_id, track, lesson_id)
  WHERE status = 'pending';
