-- 整併版新增表：7526 隊務功能（對照 B 原本的資料表）
-- 只新增表，不 ALTER 既有表、不動 0001_init.sql 的內容。
-- 執行方式（本機）：以 SQLite 依序執行 0001_init.sql、0002_team.sql。
-- 注意：正式 D1 絕對不要用 --remote 執行；部署留給整合階段。

CREATE TABLE IF NOT EXISTS team_members (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id),
  student_id TEXT,
  avatar_url TEXT,
  team_role TEXT CHECK (team_role IS NULL OR team_role = 'officer'),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_status (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id),
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance_logs (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  check_in_at TEXT NOT NULL,
  check_out_at TEXT,
  duration_minutes INTEGER,
  note TEXT NOT NULL DEFAULT '',
  is_flagged INTEGER NOT NULL DEFAULT 0 CHECK (is_flagged IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  meeting_date TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  attendees TEXT NOT NULL DEFAULT '[]',
  content_markdown TEXT NOT NULL DEFAULT '',
  action_items TEXT NOT NULL DEFAULT '[]',
  created_by TEXT REFERENCES profiles(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS whiteboards (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  board_type TEXT NOT NULL DEFAULT 'personal' CHECK (board_type IN ('personal', 'shared')),
  event_tag TEXT NOT NULL DEFAULT '',
  owner_id TEXT REFERENCES profiles(id),
  scene_data TEXT NOT NULL DEFAULT '{"notes":[]}',
  is_public_view INTEGER NOT NULL DEFAULT 0 CHECK (is_public_view IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ideas (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'discussing', 'adopted', 'in_progress', 'done')),
  tags TEXT NOT NULL DEFAULT '[]',
  blocks TEXT NOT NULL DEFAULT '{}',
  author_id TEXT REFERENCES profiles(id),
  upvotes_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS idea_votes (
  idea_id TEXT NOT NULL REFERENCES ideas(id),
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  PRIMARY KEY (idea_id, profile_id)
);

CREATE TABLE IF NOT EXISTS idea_comments (
  id TEXT PRIMARY KEY,
  idea_id TEXT NOT NULL REFERENCES ideas(id),
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS discussion_threads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  author_id TEXT REFERENCES profiles(id),
  author_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS discussion_comments (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES discussion_threads(id),
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  author_name TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  drive_file_id TEXT,
  file_name TEXT,
  file_type TEXT,
  file_size INTEGER,
  duration_minutes INTEGER,
  created_by TEXT REFERENCES profiles(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS team_assignments (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  due_date TEXT,
  allow_github INTEGER NOT NULL DEFAULT 1 CHECK (allow_github IN (0, 1)),
  allow_image INTEGER NOT NULL DEFAULT 1 CHECK (allow_image IN (0, 1)),
  allow_text INTEGER NOT NULL DEFAULT 1 CHECK (allow_text IN (0, 1)),
  created_by TEXT REFERENCES profiles(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS team_submissions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES team_assignments(id),
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  github_url TEXT,
  github_branch TEXT,
  github_meta TEXT,
  drive_images TEXT,
  text_content TEXT,
  officer_feedback TEXT,
  submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, endpoint)
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attendance_profile ON attendance_logs(profile_id);
CREATE INDEX IF NOT EXISTS idx_meetings_date ON meetings(meeting_date);
CREATE INDEX IF NOT EXISTS idx_ideas_author ON ideas(author_id);
CREATE INDEX IF NOT EXISTS idx_idea_votes_idea ON idea_votes(idea_id);
CREATE INDEX IF NOT EXISTS idx_whiteboards_owner ON whiteboards(owner_id);
CREATE INDEX IF NOT EXISTS idx_team_submissions_assignment ON team_submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_courses_created ON courses(created_at);
