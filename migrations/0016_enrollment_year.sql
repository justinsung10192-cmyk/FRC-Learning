-- 隊員屆次（2026-12-15 使用者定案）：以入學年份為主，例如 2024 入學顯示「2024 屆」。
-- additive：只新增 nullable 欄位，既有學員資料不動；未填為 NULL（不編造年份）。
-- 指導老師不適用屆次，mentor_profiles 不加此欄位。
-- 公開 API 只在 opt-in 公開（is_public=1）時回傳 enrollment_year。

ALTER TABLE public_profiles ADD COLUMN enrollment_year INTEGER
  CHECK (enrollment_year IS NULL OR (enrollment_year BETWEEN 2015 AND 2035));

CREATE INDEX IF NOT EXISTS idx_public_profiles_year
  ON public_profiles(is_public, enrollment_year);
