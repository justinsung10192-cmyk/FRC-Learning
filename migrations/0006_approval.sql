-- 註冊核准政策：新註冊驗證完成後 pending，管理者/幹部核准後才能進入教學/隊務。
-- 舊帳號預設 approved（強制更新後不受影響）；首位註冊的管理者直接 approved。

ALTER TABLE profiles ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'approved'
  CHECK (approval_status IN ('pending', 'approved', 'rejected'));
ALTER TABLE profiles ADD COLUMN approved_by TEXT;
ALTER TABLE profiles ADD COLUMN approved_at TEXT;
