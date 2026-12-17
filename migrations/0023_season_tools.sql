-- 賽季工具組（2026-12-17）：偵查系統、賽程表、對手資料庫、檢錄清單。
-- 全部 additive 新表，不動既有學員資料；資料僅登入成員可見（隊內記錄）。
CREATE TABLE IF NOT EXISTS scout_records (
  id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL DEFAULT '',
  match_label TEXT NOT NULL DEFAULT '',
  team_number INTEGER NOT NULL,
  alliance_color TEXT NOT NULL DEFAULT 'red' CHECK (alliance_color IN ('red', 'blue')),
  auto_score REAL NOT NULL DEFAULT 0,
  teleop_score REAL NOT NULL DEFAULT 0,
  endgame_score REAL NOT NULL DEFAULT 0,
  defense_rating INTEGER NOT NULL DEFAULT 0 CHECK (defense_rating BETWEEN 0 AND 5),
  breakdown INTEGER NOT NULL DEFAULT 0 CHECK (breakdown IN (0, 1)),
  breakdown_note TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scout_event_team ON scout_records(event_name, team_number);
CREATE INDEX IF NOT EXISTS idx_scout_created ON scout_records(created_at DESC);

CREATE TABLE IF NOT EXISTS match_schedule (
  id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL DEFAULT '',
  match_label TEXT NOT NULL DEFAULT '',
  scheduled_at TEXT NOT NULL DEFAULT '',
  red1 INTEGER, red2 INTEGER, red3 INTEGER,
  blue1 INTEGER, blue2 INTEGER, blue3 INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_schedule_event ON match_schedule(event_name, scheduled_at);

-- 對手資料庫：幹部手動建檔；公開資料僅標示來源（source_label/source_url），不爬取。
-- result_type：official=官方成績、simulated=模擬/練習賽成績，顯示時必須標示。
CREATE TABLE IF NOT EXISTS opponent_teams (
  id TEXT PRIMARY KEY,
  team_number INTEGER NOT NULL,
  year INTEGER NOT NULL,
  team_name TEXT NOT NULL DEFAULT '',
  robot_name TEXT NOT NULL DEFAULT '',
  specs TEXT NOT NULL DEFAULT '',
  abilities TEXT NOT NULL DEFAULT '',
  event_results TEXT NOT NULL DEFAULT '',
  result_type TEXT NOT NULL DEFAULT 'official' CHECK (result_type IN ('official', 'simulated')),
  source_label TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_opponent_team_year ON opponent_teams(team_number, year DESC);

CREATE TABLE IF NOT EXISTS inspection_rounds (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '檢錄清單',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed')),
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  completed_by TEXT,
  completed_by_name TEXT NOT NULL DEFAULT '',
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS inspection_items (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES inspection_rounds(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
  note TEXT NOT NULL DEFAULT '',
  checked_by TEXT,
  checked_by_name TEXT NOT NULL DEFAULT '',
  checked_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (round_id, item_key)
);
CREATE INDEX IF NOT EXISTS idx_inspection_items_round ON inspection_items(round_id, sort_order);
