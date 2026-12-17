-- 全站門鎖（2026-12-17 使用者核准）：開啟時全站（含官網/遊戲/教學/隊伍平台/後台）
-- 先輸入門鎖密碼才可進入；關閉與改密碼僅管理員（後台 /admin）。
-- 預設「關閉」上線，避免管理員自己被鎖在外面；由管理員在後台開啟。
-- 密碼只存 PBKDF2-HMAC-SHA256 雜湊（100,000 iterations，與帳號密碼同規格）+ 隨機鹽，
-- 明文不進程式碼/repo。site_lock_version 於改密碼/開關切換時遞增，
-- 使既有解鎖 token 立即失效。
INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES
  ('site_lock_enabled', '0', '2026-12-17T00:00:00.000Z'),
  ('site_lock_password_hash', 'pbkdf2$100000$kQi34gThguAncdaHzR21rB7FvcBWQyfJoGL6HSQFMOg=', '2026-12-17T00:00:00.000Z'),
  ('site_lock_password_salt', 'BxQUtF+UNHXYzNASxKwajg==', '2026-12-17T00:00:00.000Z'),
  ('site_lock_version', '1', '2026-12-17T00:00:00.000Z');
