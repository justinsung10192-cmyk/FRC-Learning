-- 效能索引（部署批次以 wrangler d1 migrations apply 執行；本批僅寫檔）。
-- 皆為 additive CREATE INDEX IF NOT EXISTS，不動既有表與資料。
-- 注意：idx_profiles_lower_email 為函數索引，若正式庫存在僅大小寫不同的
-- 重複 email，建索引會失敗，部署時需先檢查（註冊流程已 normalize 小寫）。

CREATE INDEX IF NOT EXISTS idx_idea_comments_idea_created
  ON idea_comments(idea_id, created_at);
CREATE INDEX IF NOT EXISTS idx_discussion_comments_thread_created
  ON discussion_comments(thread_id, created_at);
CREATE INDEX IF NOT EXISTS idx_team_submissions_profile_submitted
  ON team_submissions(profile_id, submitted_at);
CREATE INDEX IF NOT EXISTS idx_team_submissions_assignment_profile
  ON team_submissions(assignment_id, profile_id);
CREATE INDEX IF NOT EXISTS idx_profiles_lower_email
  ON profiles(lower(email));
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_endpoint
  ON push_subscriptions(endpoint);
