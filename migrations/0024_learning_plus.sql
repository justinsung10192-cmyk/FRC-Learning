-- 學習強化（2026-12-17）：錯題本（間隔複習）、程式碼審查留言、證書分享。
-- 全部 additive 新表，不動既有學員資料／課程 ID／通過門檻。
-- 個資邊界：錯題本僅本人可讀；程式碼審查學員僅看自己、幹部看全部；
-- 證書分享預設不公開（is_public=0），本人明確同意才公開姓名與完成資訊。

-- 錯題本：測驗答錯自動收集。題目快照（question/options/answer_index/
-- explanation）只存後端，列表 API 不回傳 answer_index 與 explanation，
-- 複習答對後才給詳解；答錯只給 hint（沿用題庫提示規則）。
-- question_key = SHA-256(正規化題目文字)，同課同題只留一列累計錯次。
-- review_level 0..3：間隔 10 分鐘 → 1 天 → 3 天 → 7 天，之後答對即精通
-- （mastered_at 有值，移出待複習）；複習答錯或測驗再錯重置 level 與間隔。
CREATE TABLE IF NOT EXISTS quiz_wrong_items (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  track TEXT NOT NULL CHECK (track IN
    ('programming', 'fusion', 'machining', 'electrical', 'competition', 'outreach')),
  lesson_id TEXT NOT NULL,
  lesson_title TEXT NOT NULL DEFAULT '',
  question_key TEXT NOT NULL,
  question TEXT NOT NULL,
  options_json TEXT NOT NULL,
  answer_index INTEGER NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  hint TEXT NOT NULL DEFAULT '',
  wrong_count INTEGER NOT NULL DEFAULT 1,
  correct_streak INTEGER NOT NULL DEFAULT 0,
  review_level INTEGER NOT NULL DEFAULT 0,
  last_wrong_at TEXT NOT NULL,
  last_reviewed_at TEXT,
  next_review_at TEXT NOT NULL,
  mastered_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (profile_id, track, lesson_id, question_key)
);
CREATE INDEX IF NOT EXISTS idx_wrong_profile_due
  ON quiz_wrong_items(profile_id, mastered_at, next_review_at);

-- 程式碼審查：幹部/管理員對學員 robot_code 程式留言批改（parent_id NULL
-- 為批改串，學員與幹部在其下回覆）。code_snapshot 存批改當下的程式快照，
-- 學員之後改程式不影響批改脈絡。author_id 可 NULL（帳號刪除時保留留言
-- 與 author_name 快照）；刪除由作者本人或管理員（留審計）。
CREATE TABLE IF NOT EXISTS code_reviews (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  author_id TEXT,
  author_name TEXT NOT NULL DEFAULT '',
  author_role TEXT NOT NULL DEFAULT 'student'
    CHECK (author_role IN ('admin', 'officer', 'student')),
  parent_id TEXT REFERENCES code_reviews(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  code_snapshot TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_code_reviews_student
  ON code_reviews(profile_id, lesson_id, created_at);
CREATE INDEX IF NOT EXISTS idx_code_reviews_parent
  ON code_reviews(parent_id, created_at);

-- 證書分享：每人每主線一列。token 為不可猜的分享能力連結（僅本人 API
-- 回傳，公開 API 以 token 查且 is_public=1 才回姓名/主線/完成日期；
-- 不含 email/學號/profile id）。預設不公開，本人同意才開啟，可關閉或
-- 重新產生 token 使舊連結失效。資格每次即時依通過紀錄重算，不存快照資格。
CREATE TABLE IF NOT EXISTS certificate_shares (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  track TEXT NOT NULL CHECK (track IN
    ('programming', 'fusion', 'machining', 'electrical', 'competition', 'outreach')),
  token TEXT NOT NULL UNIQUE,
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (profile_id, track)
);
CREATE INDEX IF NOT EXISTS idx_cert_shares_profile
  ON certificate_shares(profile_id);
