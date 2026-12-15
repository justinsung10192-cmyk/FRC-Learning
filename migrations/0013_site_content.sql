-- 後台內容管理（2026-12-15）：官網內容版本化（草稿/發布/回復）。
-- content_json 為結構化內容（純文字欄位，禁止任意 HTML/JS）；
-- 公開 API 只回 status='published' 的最新一版。
CREATE TABLE IF NOT EXISTS site_content_versions (
  id TEXT PRIMARY KEY,
  content_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL,
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_site_content_status ON site_content_versions(status, created_at);
