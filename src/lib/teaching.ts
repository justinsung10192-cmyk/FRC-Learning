// 教學純邏輯：從 A 的 frontend/app.js 抽出（stripJavaComments / runChecks / escapeHtml），
// 加上測驗計分 scoreQuiz（與 A 的 btn-submit-quiz 計分方式一致）。
// 內容與行為一字不動；本檔不碰 DOM、不碰 localStorage、不呼叫後端。
import type { CheckRule, QuizQuestion } from "../data/curriculum";

export function escapeHtml(text: unknown): string {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

// 檢查前先移除 Java 註解再比對，註解裡寫的程式碼不算數。
// 注意：字串裡的 // 也會被移除，教學用的簡易檢查可接受此限制。
export function stripJavaComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

export interface CheckResult {
  id: string;
  label: string;
  hint: string;
  /** 是否通過（與 passed 同值；ok 為本模組對外慣用名）。 */
  ok: boolean;
  passed: boolean;
}

export interface CheckReport {
  results: CheckResult[];
  passed: number;
  total: number;
}

export function runChecks(code: string, lesson: { checks?: CheckRule[] }): CheckReport {
  const clean = stripJavaComments(code);
  const results: CheckResult[] = (lesson.checks || []).map((check) => {
    let passed = false;
    try {
      passed = new RegExp(check.pattern).test(clean);
    } catch {
      passed = false;
    }
    return { id: check.id, label: check.label, hint: check.hint, ok: passed, passed };
  });
  return { results, passed: results.filter((r) => r.passed).length, total: results.length };
}

/** 測驗計分：答對題數 / 總題數，四捨五入成 0–100 分（與 A 的送出測驗一致）。 */
export function scoreQuiz(lesson: { quiz?: QuizQuestion[] }, answers: Record<number, number>): number {
  const quiz = lesson.quiz || [];
  if (quiz.length === 0) return 0;
  let correct = 0;
  quiz.forEach((q, qi) => {
    if (answers[qi] === q.answerIndex) correct += 1;
  });
  return Math.round((correct / quiz.length) * 100);
}
