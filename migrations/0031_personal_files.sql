-- 個人檔案區（2026-12-23）：server_files 新增 scope 區分隊伍檔與私人檔。
-- 全部 additive，不刪改既有資料；既有列一律視為隊伍檔（scope='team'），
-- 行為與套用前相同。私人檔（scope='personal'）僅本人與管理者可
-- 下載/刪除/改名，幹部不可存取，且不可被課程/繳交/簽核引用。
-- - folder：私人檔的分類標籤（單層，NULL=未分類）；隊伍檔不使用。
-- - updated_at：改名/改分類時間（NULL=建立後未修改過）。
-- - personal_file_quotas：個別配額覆寫；無列者用 app_settings
--   personal_files_default_quota_bytes（未設定時 Worker 預設 2 GB）。
-- 部署順序：先套用本 migration 再部署 Worker。未套用環境的私人檔
-- 上傳由 Worker fail-closed 回 503，不會降級寫成隊伍檔。

ALTER TABLE server_files ADD COLUMN scope TEXT NOT NULL DEFAULT 'team'
  CHECK (scope IN ('team', 'personal'));
ALTER TABLE server_files ADD COLUMN folder TEXT;
ALTER TABLE server_files ADD COLUMN updated_at TEXT;

CREATE TABLE IF NOT EXISTS personal_file_quotas (
  profile_id TEXT PRIMARY KEY,
  quota_bytes INTEGER NOT NULL CHECK (quota_bytes >= 0),
  updated_by TEXT,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_server_files_owner_scope_status
  ON server_files(owner_id, scope, status);
