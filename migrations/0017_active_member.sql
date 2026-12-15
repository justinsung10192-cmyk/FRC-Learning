-- 在隊狀態（2026-12-15 使用者定案）：官網首頁統計「目前在隊成員」自動計算，
-- 在隊狀態由幹部/管理員在後台設定（畢業/離隊改為不在隊）。
-- additive：既有已加入帳號預設在隊（DEFAULT 1），新註冊加入者亦預設在隊；
-- 不動學員其他資料。公開 API 只回傳在隊人數數字，不洩漏名單。

ALTER TABLE profiles ADD COLUMN is_active_member INTEGER NOT NULL DEFAULT 1
  CHECK (is_active_member IN (0, 1));

CREATE INDEX IF NOT EXISTS idx_profiles_active_member
  ON profiles(approval_status, is_active_member);
