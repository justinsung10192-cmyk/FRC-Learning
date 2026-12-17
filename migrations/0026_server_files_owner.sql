-- 校內伺服器檔案授權強化（2026-12-17）：
-- server_files.owner_id 已於 0022 建立，本檔只新增欄位與索引，不刪改既有資料。
-- - status：pending=上傳 session 已預留（owner 已綁定、尚未 finalize）、
--   ready=可簽發下載/刪除。既有列（遷移/bot/舊 finalize）預設 ready。
-- - expires_at：pending 預留到期時間（與上傳 token 同效期）；ready 後清空。
-- - finalized_at：finalize 完成時間（審計/清理判斷）。
-- 部署順序：先套用本 migration 再部署 Worker（Worker 對未套用環境有
-- fail-closed 降級，但 pending 預留需新欄位才完整）。
ALTER TABLE server_files ADD COLUMN status TEXT NOT NULL DEFAULT 'ready'
  CHECK (status IN ('pending', 'ready'));
ALTER TABLE server_files ADD COLUMN expires_at TEXT;
ALTER TABLE server_files ADD COLUMN finalized_at TEXT;
CREATE INDEX IF NOT EXISTS idx_server_files_owner_created
  ON server_files(owner_id, created_at);
CREATE INDEX IF NOT EXISTS idx_server_files_status_expires
  ON server_files(status, expires_at);
