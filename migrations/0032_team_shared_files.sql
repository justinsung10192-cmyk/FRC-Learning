-- 隊伍共用檔案區（2026-12-23 使用者改決定：不要個人檔案區，改隊伍共用）。
-- server_files.scope 新增 'shared'（隊伍共用區：全體登入隊員可瀏覽/下載/
-- 上傳，刪除/改名限上傳者本人或幹部/admin）；既有 'personal' 列一律
-- 轉為 'shared'（不刪檔、不遺失，folder 分類保留）。
-- 'team' 仍為課程/繳交等附件檔，不進共用區清單，避免繳交檔被全隊瀏覽。
-- SQLite 無法直接改 CHECK，重建表（欄位與 0022+0026+0031 累積一致）。
-- personal_file_quotas 表保留不刪（歷史資料），新配額改隊伍總量
-- app_settings.team_files_quota_bytes（未設定時 Worker 預設 50 GB）。
-- 部署順序：先套用本 migration 再部署 Worker。

CREATE TABLE server_files_new (
  id TEXT PRIMARY KEY,
  name TEXT,
  type TEXT,
  size INTEGER,
  owner_id TEXT,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ready'
    CHECK (status IN ('pending', 'ready')),
  expires_at TEXT,
  finalized_at TEXT,
  scope TEXT NOT NULL DEFAULT 'team'
    CHECK (scope IN ('team', 'personal', 'shared')),
  folder TEXT,
  updated_at TEXT
);
INSERT INTO server_files_new
  (id, name, type, size, owner_id, created_at, status, expires_at,
   finalized_at, scope, folder, updated_at)
SELECT id, name, type, size, owner_id, created_at, status, expires_at,
       finalized_at,
       CASE WHEN scope = 'personal' THEN 'shared' ELSE scope END,
       folder, updated_at
FROM server_files;
DROP TABLE server_files;
ALTER TABLE server_files_new RENAME TO server_files;
CREATE INDEX IF NOT EXISTS idx_server_files_owner_created
  ON server_files(owner_id, created_at);
CREATE INDEX IF NOT EXISTS idx_server_files_status_expires
  ON server_files(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_server_files_owner_scope_status
  ON server_files(owner_id, scope, status);
CREATE INDEX IF NOT EXISTS idx_server_files_scope_status_created
  ON server_files(scope, status, created_at);
