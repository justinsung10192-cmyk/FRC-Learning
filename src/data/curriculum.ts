// 相容層：課程資料已改版為實戰主線（src/data/robot-course.ts）。
// 既有 import（scripts/validate.mjs、test-fixes.mjs 等）由此 re-export，
// 新程式碼請直接 import robot-course。
export * from "./robot-course";

/** 舊課程「程式檢查」規則型別（lib/teaching.ts 的 runChecks 沿用）。 */
export interface CheckRule {
  id: string;
  label: string;
  pattern: string;
  hint: string;
}
