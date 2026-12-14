-- 登入系統改版：Email 驗證碼 + 密碼 + opaque session token。
-- profiles 只加欄位（舊帳號資料全保留，email_verified=0、password_hash=NULL
-- 表示舊帳號待強制更新）；email 欄位原本即 UNIQUE，正式庫盤點無重複/格式異常。

ALTER TABLE profiles ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN password_hash TEXT;
ALTER TABLE profiles ADD COLUMN password_salt TEXT;

-- 驗證碼：code_hash 為 SHA-256(email:purpose:code) 供驗證比對；
-- code_enc 為 AES-GCM 加密的碼（key 由 Worker secret 衍生），僅供管理者在
-- 尚未設定寄信服務時於管理頁查看並轉交學員；無 secret 時存 "plain:" 前綴明文
-- （僅 admin API 可讀且記錄存取）。碼 10 分鐘過期、單次使用、錯 5 次失效。
CREATE TABLE IF NOT EXISTS email_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  code_enc TEXT,
  purpose TEXT NOT NULL CHECK (purpose IN ('register', 'reset', 'upgrade')),
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_codes_email ON email_codes(email, purpose, created_at);

-- Session：只存 token 的 SHA-256 hash，原始 token 只回傳前端一次。
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_profile ON sessions(profile_id);

-- 登入失敗鎖定 / bootstrap 嘗試等速率限制狀態（kind: login / bootstrap）。
CREATE TABLE IF NOT EXISTS auth_rate (
  email TEXT NOT NULL,
  kind TEXT NOT NULL,
  fail_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_at TEXT NOT NULL,
  PRIMARY KEY (email, kind)
);

-- 管理者查看待驗證碼的存取紀錄。
CREATE TABLE IF NOT EXISTS admin_code_views (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  viewed_at TEXT NOT NULL
);
