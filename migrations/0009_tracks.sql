-- 繪圖（Fusion）/ 加工主線（2026-12-14，TRACKS_SPEC.md）：additive 新增兩表，
-- 不動既有表與資料。正式環境由整合者部署時以 wrangler d1 migrations apply 套用。
--
-- track_progress：學員在 fusion / machining 主線的逐課進度。
--   status: attempted（嘗試過未通過）/ passed（通過，不倒退，由 API upsert 保證）；
--   metrics 為 JSON 字串（測驗分數、模擬判定、幾何驗證結果等，前端自訂形狀，API 限長）。
--   程式主線進度仍存 robot_code，不進此表。
-- signoff_submissions：幹部簽核提交（上傳作品/照片連結 + 說明，幹部核准/退回）。
--   status: pending / approved / rejected；核准時 API 同步寫 track_progress passed。
--   同一學員同一課同時只允許一筆 pending（partial unique index 保證），
--   重複提交由 API 更新該筆而非新增。

CREATE TABLE IF NOT EXISTS track_progress (
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  track TEXT NOT NULL CHECK (track IN ('fusion', 'machining')),
  lesson_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'attempted' CHECK (status IN ('attempted', 'passed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  metrics TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, track, lesson_id)
);

-- 管理總覽/排行榜依 track+status 聚合；個人查詢走 PK 前綴。
CREATE INDEX IF NOT EXISTS idx_track_progress_track_status
  ON track_progress(track, status);

CREATE TABLE IF NOT EXISTS signoff_submissions (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  track TEXT NOT NULL CHECK (track IN ('fusion', 'machining')),
  lesson_id TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  file_url TEXT,
  file_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_id TEXT REFERENCES profiles(id),
  comment TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);

-- 待簽核清單（status 過濾 + 時間排序）與「我的提交」。
CREATE INDEX IF NOT EXISTS idx_signoff_status_created
  ON signoff_submissions(status, created_at);
CREATE INDEX IF NOT EXISTS idx_signoff_profile_created
  ON signoff_submissions(profile_id, created_at);

-- 同課同時只允許一筆 pending：重複提交更新既有 pending（API 處理），
-- 併發下第二筆 INSERT 會撞此索引，API 捕捉後改走更新路徑。
CREATE UNIQUE INDEX IF NOT EXISTS idx_signoff_one_pending
  ON signoff_submissions(profile_id, track, lesson_id)
  WHERE status = 'pending';
