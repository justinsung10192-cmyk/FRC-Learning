-- 小關卡部分進度（2026-12-20）：lesson_progress 加 mini_done/mini_total。
-- 全部 additive、nullable：舊資料兩欄皆 NULL，幹部畫面顯示「—/未記錄」，
-- 不編造歷史部分進度。前端小關卡進度變化時經 POST /api/progress 回報；
-- 完成判定不變（觀念課 completed=1、綜合課 robot_code.passed=1），
-- 本欄位不影響 passed_code 與匯出。
-- 部署順序：先套用本 migration 再部署 Worker（Worker 另有缺欄 fallback）。

ALTER TABLE lesson_progress ADD COLUMN mini_done INTEGER
  CHECK (mini_done IS NULL OR (mini_done >= 0 AND mini_done <= 100));
ALTER TABLE lesson_progress ADD COLUMN mini_total INTEGER
  CHECK (mini_total IS NULL OR (mini_total >= 1 AND mini_total <= 100));
