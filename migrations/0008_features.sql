-- 五項功能（2026-12-14）：作業截止提醒防重複紀錄。
-- 排行榜/徽章/證書/出席率皆由既有資料即時計算，不新增學員資料表；
-- 賽季日曆隊伍專屬日期存 app_settings.season_calendar（JSON，管理員編輯）。
-- 本 migration 僅新增一張表與索引，不動既有表與資料。

CREATE TABLE IF NOT EXISTS assignment_reminders (
  assignment_kind TEXT NOT NULL CHECK (assignment_kind IN ('course', 'team')),
  assignment_id TEXT NOT NULL,
  threshold_hours INTEGER NOT NULL CHECK (threshold_hours IN (24, 1)),
  recipient_count INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (assignment_kind, assignment_id, threshold_hours)
);

CREATE INDEX IF NOT EXISTS idx_assignment_reminders_sent
  ON assignment_reminders(sent_at);
