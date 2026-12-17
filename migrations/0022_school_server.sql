-- 校內伺服器（Windows、無公網 IP）並行整合：佇列、狀態、檔案目錄、Drive 遷移對照。
-- 全部 additive，不動既有學員資料；伺服器未上線時網站維持現況降級。
CREATE TABLE IF NOT EXISTS server_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  tunnel_url TEXT,
  capabilities_json TEXT,
  storage_json TEXT,
  version TEXT,
  last_seen_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS server_jobs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  result_json TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  claimed_at TEXT,
  completed_at TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_server_jobs_status_created ON server_jobs(status, created_at);
CREATE TABLE IF NOT EXISTS server_files (
  id TEXT PRIMARY KEY,
  name TEXT,
  type TEXT,
  size INTEGER,
  owner_id TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS drive_migration_map (
  drive_file_id TEXT PRIMARY KEY,
  server_file_id TEXT NOT NULL,
  file_name TEXT,
  size INTEGER,
  migrated_at TEXT NOT NULL
);
