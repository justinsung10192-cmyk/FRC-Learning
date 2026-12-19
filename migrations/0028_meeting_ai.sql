-- 會議 AI 紀錄（2026-12-19）：Discord 語音錄音 → 逐字稿 → AI 摘要草稿 → 人工發布。
-- 全部 additive：meetings 只加欄位，不刪改既有手動會議資料。
-- 設計選擇：不另建 meeting_recordings 表。一場會議對應一份錄音（重錄另建會議），
-- 錄音參照/時長/時間直接放 meetings 欄位即可；逐字稿分段上傳以
-- transcript_last_seq 做冪等序號檢查，逐字稿全文存 transcript_text，
-- 不需分段表（分段原文不另存，避免同一份逐字稿存兩處、刪除時漏清）。
-- status 對手動會議為 NULL（前端以 status 是否存在區分 AI 會議）；
-- AI 會議狀態機：recording → recorded → transcribing → transcribed
--   → summarizing → draft → published；任一步失敗 → failed（error_message 說明）。
-- source：manual=手動建立、discord_ai=Discord 錄音 AI 流程。
-- recording_file_ref 為校內伺服器參照 srv:<32hex fileId>，檔案本體不在 D1。
-- retention_days/expires_at：錄音與逐字稿保存期限，到期由 cron 清除
-- （逐字稿直接清欄位、錄音經 tunnel 刪校內檔案，見 worker meeting-ai.js）；
-- 摘要/決議/待辦（已發布紀錄）不受保存期限影響。
-- 部署順序：先套用本 migration 再部署 Worker。

ALTER TABLE meetings ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'
  CHECK (source IN ('manual', 'discord_ai'));
ALTER TABLE meetings ADD COLUMN status TEXT
  CHECK (status IS NULL OR status IN (
    'recording', 'recorded', 'transcribing', 'transcribed',
    'summarizing', 'draft', 'published', 'failed'));
ALTER TABLE meetings ADD COLUMN transcript_text TEXT;
ALTER TABLE meetings ADD COLUMN ai_summary TEXT;
ALTER TABLE meetings ADD COLUMN decisions TEXT NOT NULL DEFAULT '[]';
ALTER TABLE meetings ADD COLUMN recording_file_ref TEXT;
-- 轉錄分段參照 JSON：[{index,startSec,durationSec,fileRef:"srv:<fileId>"}]
-- （bot 切 10 分鐘段上傳，completed 事件回報；轉錄時逐段 Whisper 合併，
-- 避免完整錄音超過 Whisper 25MB 上限。刪除錄音/保存期限清理一併刪分段檔。）
ALTER TABLE meetings ADD COLUMN segments_json TEXT;
ALTER TABLE meetings ADD COLUMN recording_duration_seconds INTEGER
  CHECK (recording_duration_seconds IS NULL
    OR (recording_duration_seconds >= 0 AND recording_duration_seconds <= 86400));
ALTER TABLE meetings ADD COLUMN recording_started_at TEXT;
ALTER TABLE meetings ADD COLUMN recording_ended_at TEXT;
ALTER TABLE meetings ADD COLUMN discord_channel_id TEXT;
ALTER TABLE meetings ADD COLUMN voice_channel_id TEXT;
-- 錄音同意公告時間（開始錄音前須在頻道公告並取得同意，幹部/bot 回報）。
ALTER TABLE meetings ADD COLUMN consent_announced_at TEXT;
ALTER TABLE meetings ADD COLUMN retention_days INTEGER
  CHECK (retention_days IS NULL OR (retention_days >= 1 AND retention_days <= 3650));
ALTER TABLE meetings ADD COLUMN expires_at TEXT;
ALTER TABLE meetings ADD COLUMN published_at TEXT;
ALTER TABLE meetings ADD COLUMN error_message TEXT;
-- 逐字稿分段上傳冪等序號（bot 以 seq=1,2,3… 上傳，Worker 只接受 last+1）。
ALTER TABLE meetings ADD COLUMN transcript_last_seq INTEGER NOT NULL DEFAULT 0;
-- 錄音/逐字稿實際刪除時間（手動刪除或保存期限清理時標記，審計用）。
ALTER TABLE meetings ADD COLUMN recording_deleted_at TEXT;
ALTER TABLE meetings ADD COLUMN transcript_deleted_at TEXT;
ALTER TABLE meetings ADD COLUMN updated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_meetings_status_date
  ON meetings(status, meeting_date DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_expires
  ON meetings(expires_at);

-- 附帶修復：officer_ai_settings.provider 的 CHECK（0018）未含後來加入的
-- groq/xai（worker AI_PROVIDERS 已支援），幹部存 Groq/Grok 金鑰會被 DB 擋下；
-- 會議轉錄依賴 Groq 金鑰，故一併重建表放寬 CHECK，資料完整保留。
CREATE TABLE IF NOT EXISTS officer_ai_settings_new (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id),
  provider TEXT NOT NULL CHECK (provider IN (
    'gemini', 'openai', 'claude', 'deepseek', 'openrouter', 'groq', 'xai', 'custom')),
  model TEXT NOT NULL,
  base_url TEXT,
  api_key_enc TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT OR IGNORE INTO officer_ai_settings_new
  (profile_id, provider, model, base_url, api_key_enc, updated_at)
  SELECT profile_id, provider, model, base_url, api_key_enc, updated_at
  FROM officer_ai_settings;
DROP TABLE officer_ai_settings;
ALTER TABLE officer_ai_settings_new RENAME TO officer_ai_settings;
