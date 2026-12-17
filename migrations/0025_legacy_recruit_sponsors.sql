-- 傳承與招募（2026-12-17）：校友牆、歷屆機器人檔案、招募報名、
-- 贊助商資料與官網曝光計數。全部 additive 新表，不動既有學員資料。
-- 個資邊界：
-- - 校友預設不公開（consent_public=0），本人同意公開才出現在官網。
-- - 招募報名僅幹部/管理員可讀，永不公開、不自動建帳號、不寄信。
-- - 贊助商預設不公開（is_public=0）；等級僅為感謝呈現分類，
--   不對應金額、不構成回饋承諾（沿用使用者指示：無金額級距/交易內容）。
-- - 曝光計數只存日期+指標+次數，不存 IP/裝置/任何個資。
-- 照片/logo 一律 https 連結（校內伺服器未上線，不假裝上傳可用）。

CREATE TABLE IF NOT EXISTS alumni_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  cohort_year INTEGER,
  group_label TEXT NOT NULL DEFAULT '',
  group_label_en TEXT NOT NULL DEFAULT '',
  destination TEXT NOT NULL DEFAULT '',
  destination_en TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  consent_public INTEGER NOT NULL DEFAULT 0 CHECK (consent_public IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_alumni_public
  ON alumni_profiles(consent_public, cohort_year DESC, sort_order);

-- result_type：official=FIRST 官方賽事成績、simulated=模擬/練習賽成績，
-- 官網顯示時必須標示，不得把模擬成績寫成官方獎項。
CREATE TABLE IF NOT EXISTS robot_archive (
  id TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  name TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  specs TEXT NOT NULL DEFAULT '',
  specs_en TEXT NOT NULL DEFAULT '',
  abilities TEXT NOT NULL DEFAULT '',
  abilities_en TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  results TEXT NOT NULL DEFAULT '',
  results_en TEXT NOT NULL DEFAULT '',
  result_type TEXT NOT NULL DEFAULT 'simulated'
    CHECK (result_type IN ('official', 'simulated')),
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_robot_archive_public
  ON robot_archive(is_public, year DESC, sort_order);

-- status：pending 待審 / contacting 聯繫中 / accepted 錄取 / rejected 婉拒。
CREATE TABLE IF NOT EXISTS recruit_applications (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  school TEXT NOT NULL,
  grade TEXT NOT NULL DEFAULT '',
  group_interest TEXT NOT NULL DEFAULT 'undecided'
    CHECK (group_interest IN ('programming-electrical', 'fabrication-design', 'pr-admin', 'undecided')),
  contact TEXT NOT NULL,
  intro TEXT NOT NULL DEFAULT '',
  consent_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'contacting', 'accepted', 'rejected')),
  officer_note TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT,
  reviewed_by_name TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recruit_status_created
  ON recruit_applications(status, created_at DESC);

-- tier 感謝呈現分類：special-thanks 特別感謝 / partner 合作夥伴 /
-- supporter 支持夥伴。僅供感謝牆分組呈現，不對應金額與權益。
CREATE TABLE IF NOT EXISTS sponsor_records (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL DEFAULT 'supporter'
    CHECK (tier IN ('special-thanks', 'partner', 'supporter')),
  year INTEGER,
  years_label TEXT NOT NULL DEFAULT '',
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  internal_note TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sponsor_public
  ON sponsor_records(is_public, tier, sort_order);

-- 官網曝光計數（給贊助商的統計）：day 為 Asia/Taipei 日期，
-- metric：page_view 官網瀏覽 / sponsor_view 贊助區塊曝光。
-- 前端每工作階段各計一次；可能含重複開啟與機器人，僅供參考。
CREATE TABLE IF NOT EXISTS page_view_stats (
  day TEXT NOT NULL,
  metric TEXT NOT NULL CHECK (metric IN ('page_view', 'sponsor_view')),
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric)
);
