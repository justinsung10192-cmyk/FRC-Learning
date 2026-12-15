-- 公開個人資料頁（2026-12-15 使用者定案）：
-- 隊員 opt-in 公開（預設不公開），指導老師由幹部管理（不需帳號）。
-- 公開 API 只回傳 is_public=1 的欄位，絕不含 email/學號/登入資訊。
-- photo_data 為前端縮圖後的 data URL（jpeg/png/webp，Worker 驗證 magic bytes 與大小，擋 SVG/HTML）。

CREATE TABLE IF NOT EXISTS public_profiles (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id),
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  display_name TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  groups_json TEXT NOT NULL DEFAULT '[]',
  officer_title TEXT NOT NULL DEFAULT '',
  socials_json TEXT NOT NULL DEFAULT '[]',
  photo_data TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mentor_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  bio TEXT NOT NULL DEFAULT '',
  groups_json TEXT NOT NULL DEFAULT '[]',
  title TEXT NOT NULL DEFAULT '',
  socials_json TEXT NOT NULL DEFAULT '[]',
  photo_data TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_public_profiles_public ON public_profiles(is_public);
CREATE INDEX IF NOT EXISTS idx_mentor_profiles_public ON mentor_profiles(is_public, sort_order);
