-- 課程雙版本架構（2026-12-16 階段一）：六主線課程內容與引擎介面設定
-- 搬入 D1，幹部後台編輯（草稿/預覽/發布/版本回復），比照官網 CMS
-- site_content_versions 模式。2026/2027 兩版本並存，學員只看啟用版。
-- 純新增表與設定列，不動任何學員資料表。

CREATE TABLE IF NOT EXISTS course_content_versions (
  id TEXT PRIMARY KEY,
  edition TEXT NOT NULL CHECK (edition IN ('2026', '2027')),
  content_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL,
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_course_content_edition_status
  ON course_content_versions(edition, status, created_at);

CREATE TABLE IF NOT EXISTS engine_config_versions (
  id TEXT PRIMARY KEY,
  edition TEXT NOT NULL CHECK (edition IN ('2026', '2027')),
  config_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL,
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_engine_config_edition_status
  ON engine_config_versions(edition, status, created_at);

-- 學員目前看到的課程版本（全站一種，幹部後台切換；預設 2026）。
INSERT OR IGNORE INTO app_settings (key, value, updated_at)
VALUES ('course_active_edition', '2026', '2026-12-16T00:00:00.000Z');
