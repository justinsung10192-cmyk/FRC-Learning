-- 文件辨識（2026-12-15）：僅幹部上傳；預設辨識後刪除（不落表），
-- 幹部選擇保留時才存此表，僅幹部可列/刪，永不公開下載連結。
CREATE TABLE IF NOT EXISTS doc_uploads (
  id TEXT PRIMARY KEY,
  file_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data_b64 TEXT,
  uploaded_by TEXT,
  created_at TEXT NOT NULL
);
