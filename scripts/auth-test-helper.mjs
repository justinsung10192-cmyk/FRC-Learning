// 既有 worker 測試共用：套用 0005 auth migration，並為直接 INSERT 的
// 測試帳號種入已驗證狀態 + session，讓測試以 Bearer token 呼叫。
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function applyAuthMigration(db, root) {
  db.exec(readFileSync(join(root, "migrations/0005_auth.sql"), "utf8"));
  db.exec(readFileSync(join(root, "migrations/0006_approval.sql"), "utf8"));
}

export function testToken(profileId) {
  return `test-token-${profileId}`;
}

export function authHeaders(profileId) {
  return { Authorization: `Bearer ${testToken(profileId)}` };
}

// 將既有測試帳號標記為已驗證並建立 session（token = test-token-<id>）。
export function seedSession(db, profileId) {
  db.prepare(
    "UPDATE profiles SET email_verified = 1, password_hash = 'pbkdf2$210000$dGVzdA==', password_salt = 'dGVzdA==' WHERE id = ?"
  ).run(profileId);
  const hash = createHash("sha256").update(testToken(profileId)).digest("hex");
  db.prepare(
    "INSERT OR REPLACE INTO sessions (token_hash, profile_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(hash, profileId, new Date(Date.now() + 86400000).toISOString(), new Date().toISOString());
}
