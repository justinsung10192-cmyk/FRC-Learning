-- 幹部個人 AI 設定（2026-12-15 使用者定案）：各幹部自備金鑰，管理員不提供永久金鑰。
-- 移除全站共用金鑰 ai_gemini_key（若曾設定，一併刪除不保留）。
-- 金鑰加密保存（api_key_enc），永不回傳；帳號移除/降權時刪除該列。

DELETE FROM app_settings WHERE key = 'ai_gemini_key';

CREATE TABLE IF NOT EXISTS officer_ai_settings (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id),
  provider TEXT NOT NULL CHECK (provider IN ('gemini', 'openai', 'claude', 'deepseek', 'openrouter', 'custom')),
  model TEXT NOT NULL,
  base_url TEXT,
  api_key_enc TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
