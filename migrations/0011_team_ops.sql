-- 隊務補齊（2026-12-14）：站內公告、站內通知中心（訊息匣）、操作審計紀錄。
-- 皆為 additive 新表與索引，不 ALTER 既有表、不動既有資料。
-- announcements：幹部/管理員發佈的內部公告（未登入不可讀，後端把關）；
--   status='archived' 為下架（學員不可見，幹部仍可查），pinned 為置頂。
-- notifications：每位收件人一列；dedupe_key 供 cron 提醒/重跑防重複
--   （同收件人同 dedupe_key 只留一列，NULL 不受限）。
-- audit_logs：管理員/幹部關鍵操作紀錄，僅管理員可查；actor_name 為
--   操作當下姓名快照（帳號刪除後仍可追溯），detail 不存密碼/金鑰/密鑰。

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'archived')),
  author_id TEXT REFERENCES profiles(id),
  author_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_announcements_status_pinned_created
  ON announcements(status, pinned DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  kind TEXT NOT NULL DEFAULT 'system',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '/',
  dedupe_key TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_profile_created
  ON notifications(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_profile_unread
  ON notifications(profile_id, read_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe
  ON notifications(profile_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT,
  detail TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created
  ON audit_logs(action, created_at DESC);
