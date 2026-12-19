// 題庫隨機抽題測試：抽題數、隨機性、避開剛答錯的題、關鍵安全題必出、
// 選項洗牌後正解對應、安全課全對邏輯、答錯不公布答案的 UI 文案。
// 用法：node scripts/test-quiz-bank.mjs
import { readFileSync } from "node:fs";
import {
  QUIZ_DRAW_COUNT,
  SAFETY_QUIZ_DRAW_COUNT,
  drawQuiz,
  redrawQuiz,
  shuffleOptions,
  wrongAnswerHint,
} from "../src/lib/quiz-bank.ts";
import { gradeQuiz } from "../src/lib/track-model.ts";
import { FUSION_LESSONS } from "../src/data/fusion-course.ts";
import { MACHINING_LESSONS } from "../src/data/machining-course.ts";
import { ELECTRICAL_LESSONS } from "../src/data/electrical-course.ts";
import { COMPETITION_LESSONS } from "../src/data/competition-course.ts";
import { OUTREACH_LESSONS } from "../src/data/outreach-course.ts";
import { LESSONS } from "../src/data/robot-course.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else {
    failed += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}

// 可重現的偽隨機
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

const pool = Array.from({ length: 10 }, (_, i) => ({
  question: `Q${i}`,
  options: [`a${i}`, `b${i}`, `c${i}`, `d${i}`],
  answer: i % 4,
  explanation: `解析${i}`,
  hint: `提示${i}`,
}));

// 抽題數
check("一般課抽 5 題", drawQuiz(pool, { rng: seeded(1) }).length === QUIZ_DRAW_COUNT && QUIZ_DRAW_COUNT === 5);
check("安全課抽 6 題", drawQuiz(pool, { count: SAFETY_QUIZ_DRAW_COUNT, rng: seeded(2) }).length === 6);
check("題庫小於抽題數時全出", drawQuiz(pool.slice(0, 3), { rng: seeded(3) }).length === 3);

// 隨機性：不同種子抽到不同組合（多次嘗試至少出現兩種）
const combos = new Set();
for (let seed = 1; seed <= 30; seed++) {
  combos.add(drawQuiz(pool, { rng: seeded(seed) }).map((q) => q.question).sort().join(","));
}
check("抽題具隨機性（30 次出現多種組合）", combos.size >= 10, `組合數 ${combos.size}`);

// 避開剛答錯的題
const avoid = new Set(["Q0", "Q1", "Q2", "Q3", "Q4"]);
let avoidOk = true;
for (let seed = 1; seed <= 50; seed++) {
  const drawn = drawQuiz(pool, { avoidQuestions: avoid, rng: seeded(seed) });
  if (drawn.some((q) => avoid.has(q.question))) avoidOk = false;
}
check("重抽避開剛答錯的題", avoidOk);
const avoidAll = new Set(pool.map((q) => q.question));
check("全避開時仍回填足夠題數", drawQuiz(pool, { avoidQuestions: avoidAll, rng: seeded(4) }).length === 5);

// 關鍵題必出（即使在避開清單裡）
const keyPool = pool.map((q, i) => (i < 4 ? { ...q, key: true } : q));
let keyOk = true;
for (let seed = 1; seed <= 50; seed++) {
  const drawn = drawQuiz(keyPool, {
    count: SAFETY_QUIZ_DRAW_COUNT,
    avoidQuestions: new Set(["Q0", "Q1"]),
    rng: seeded(seed),
  });
  const names = new Set(drawn.map((q) => q.question));
  if (!["Q0", "Q1", "Q2", "Q3"].every((n) => names.has(n)) || drawn.length !== 6) keyOk = false;
}
check("關鍵安全題必出且總數 6", keyOk);

// 選項洗牌後正解文字不變、選項集合不變
let shuffleOk = true;
const positions = [0, 0, 0, 0];
for (let seed = 1; seed <= 200; seed++) {
  for (const q of pool) {
    const d = shuffleOptions(q, seeded(seed * 7 + q.answer));
    if (d.options[d.answer] !== q.options[q.answer]) shuffleOk = false;
    if ([...d.options].sort().join() !== [...q.options].sort().join()) shuffleOk = false;
    positions[d.answer] += 1;
  }
}
check("選項洗牌後正解對應正確", shuffleOk);
check(
  "洗牌後正解位置大致均勻",
  positions.every((n) => n / 2000 >= 0.15 && n / 2000 <= 0.35),
  positions.join("/"),
);

// 安全全對邏輯：抽出的 6 題全對才過，錯 1 題不過
const safetyDrawn = drawQuiz(keyPool, { count: SAFETY_QUIZ_DRAW_COUNT, rng: seeded(9) });
const allRight = safetyDrawn.map((q) => q.answer);
check("安全課全對通過", gradeQuiz(safetyDrawn, allRight, { requireAll: true }).passed);
const oneWrong = [...allRight];
oneWrong[0] = (oneWrong[0] + 1) % 4;
check("安全課錯 1 題不通過", !gradeQuiz(safetyDrawn, oneWrong, { requireAll: true }).passed);
const generalDrawn = drawQuiz(pool, { rng: seeded(10) });
const fourRight = generalDrawn.map((q, i) => (i === 0 ? (q.answer + 1) % 4 : q.answer));
check("一般課 5 題對 4 題達 80% 通過", gradeQuiz(generalDrawn, fourRight).passed);

// 提示不揭露正解（有 hint 用 hint，否則通用方向）
check("wrongAnswerHint 用題目 hint", wrongAnswerHint(pool[0]) === "提示0");
check("wrongAnswerHint 無 hint 給通用方向", wrongAnswerHint({ ...pool[0], hint: undefined }).includes("回想"));

// 六主線題庫規模與 hint 覆蓋
const tracks = [
  // 程式觀念課題庫 6 題、綜合課 8 題（互動改版階段 1 起觀念課設計）
  ["程式", LESSONS.map((l) => ({ id: l.id, kind: l.kind, quiz: (l.quiz ?? []).map((q) => ({ ...q, answer: q.answerIndex })) })), 8],
  ["繪圖", FUSION_LESSONS, 10],
  ["加工", MACHINING_LESSONS, 10],
  ["配電與氣動", ELECTRICAL_LESSONS, 10],
  ["比賽實務", COMPETITION_LESSONS, 10],
  ["公關行政", OUTREACH_LESSONS, 10],
];
for (const [name, lessons, target] of tracks) {
  const total = lessons.reduce((n, l) => n + (l.quiz?.length ?? 0), 0);
  check(
    `${name} 每課題庫 >= ${target} 題`,
    lessons.every((l) => (l.quiz?.length ?? 0) >= (l.kind === "concept" ? 6 : target)),
    lessons.map((l) => `${l.id}:${l.quiz?.length ?? 0}`).join(" "),
  );
  check(
    `${name} 每題有 hint`,
    lessons.every((l) => (l.quiz ?? []).every((q) => typeof q.hint === "string" && q.hint.trim().length >= 4)),
  );
  console.log(`${name}：${lessons.length} 課，題庫共 ${total} 題`);
}

// 安全必過課關鍵題
for (const lesson of [...MACHINING_LESSONS, ...ELECTRICAL_LESSONS].filter((l) => l.mustPassAll)) {
  const keys = (lesson.quiz ?? []).filter((q) => q.key).length;
  check(`${lesson.id} 安全課關鍵題 >= 4`, keys >= 4, `key=${keys}`);
  const drawn = drawQuiz(lesson.quiz, { count: SAFETY_QUIZ_DRAW_COUNT, rng: seeded(11) });
  check(`${lesson.id} 抽 6 題含全部關鍵題`, drawn.length === 6 && drawn.filter((q) => q.key).length === keys);
}

// UI 文案：答錯不公布答案、通過才顯示解析、換一組重試
const trackPage = readFileSync("src/pages/learn/TrackLessonPage.tsx", "utf8");
const lessonPage = readFileSync("src/pages/learn/LessonPage.tsx", "utf8");
for (const [name, src] of [["TrackLessonPage", trackPage], ["LessonPage", lessonPage]]) {
  check(`${name} 答錯不公布答案`, src.includes("答錯了，先不公布答案") && !src.includes("正確答案是"));
  check(`${name} 有換一組題目重試`, src.includes("換一組題目重試"));
  check(`${name} 用 drawQuiz 抽題`, src.includes("drawQuiz("));
}
check("TrackLessonPage 解析僅通過後顯示", trackPage.includes("quizResult.passed ? ("));
check("LessonPage 解析僅通過後顯示", lessonPage.includes("quizPassed ? ("));
// 未作答完不給送出（避免空白送出覆蓋先前通過成績）
check("LessonPage 未作答防呆", lessonPage.includes("unansweredCount") && lessonPage.includes("disabled={unansweredCount > 0 || (submitted && !saveFailed)}") && lessonPage.includes("題未作答，全部作答後才能送出"));
check("TrackLessonPage 未作答防呆", trackPage.includes("unansweredQuizCount") && trackPage.includes("disabled={unansweredQuizCount > 0 || Boolean(quizResult)}") && trackPage.includes("題未作答，全部作答後才能送出"));
// 送出後重新作答必須隨機換一組新題目（使用者 2026-12-16）：
// 重試避開上一整組（不只答錯題）；送出後答案鎖定、不能同組改答重送。
{
  let redrawOk = true;
  for (let seed = 1; seed <= 50; seed++) {
    const first = drawQuiz(pool, { rng: seeded(seed) });
    const second = redrawQuiz(pool, first, { rng: seeded(seed + 1000) });
    const firstNames = new Set(first.map((q) => q.question));
    if (second.length !== 5 || second.some((q) => firstNames.has(q.question))) redrawOk = false;
  }
  check("重試換一組全新題目（題庫足夠時零重疊）", redrawOk);
  // 程式主線題庫 8 題抽 5：至少換掉 3 題（避不開才回填 2 題）
  const pool8 = pool.slice(0, 8);
  let partialOk = true;
  for (let seed = 1; seed <= 50; seed++) {
    const first = drawQuiz(pool8, { rng: seeded(seed) });
    const second = redrawQuiz(pool8, first, { rng: seeded(seed + 2000) });
    const firstNames = new Set(first.map((q) => q.question));
    const overlap = second.filter((q) => firstNames.has(q.question)).length;
    if (second.length !== 5 || overlap > 2) partialOk = false;
  }
  check("題庫 8 題重試至少換 3 題", partialOk);
  // 安全課：關鍵題必出、其餘避開上一組
  let safetyRedrawOk = true;
  for (let seed = 1; seed <= 50; seed++) {
    const first = drawQuiz(keyPool, { count: SAFETY_QUIZ_DRAW_COUNT, rng: seeded(seed) });
    const second = redrawQuiz(keyPool, first, { count: SAFETY_QUIZ_DRAW_COUNT, rng: seeded(seed + 3000) });
    const firstNonKey = new Set(first.filter((q) => !q.key).map((q) => q.question));
    if (second.length !== 6 || second.filter((q) => q.key).length !== 4) safetyRedrawOk = false;
    if (second.some((q) => !q.key && firstNonKey.has(q.question))) safetyRedrawOk = false;
  }
  check("安全課重試關鍵題必出、其餘換新題", safetyRedrawOk);
}
check("LessonPage 重試用 redrawQuiz 換整組", lessonPage.includes("redrawQuiz(") && !lessonPage.includes("avoidQuestions: wrong"));
check("TrackLessonPage 重試用 redrawQuizSet 換整組", trackPage.includes("redrawQuizSet(lesson.quiz, drawnQuiz") && !trackPage.includes("avoidQuestions: wrong"));
check("LessonPage 送出後鎖定不能同組重答", lessonPage.includes("disabled={submitted}") && lessonPage.includes("(submitted && !saveFailed)"));
check("TrackLessonPage 送出後鎖定不能同組重答", trackPage.includes("disabled={Boolean(quizResult)}") && trackPage.includes("|| quizResult) return"));
// 保留最高分：重試低分不覆寫先前通過成績（前端不送出＋Worker MAX 雙層）
check("LessonPage 保留最高分", lessonPage.includes("保留先前最高分") && lessonPage.includes("s <= score") && lessonPage.includes("成績保留最高分"));
const workerSrc = readFileSync("worker/src/index.js", "utf8");
check("Worker quiz_score 保留最高分", workerSrc.includes("MAX(COALESCE(quiz_score, 0), ?)"));

console.log(`\ntest-quiz-bank: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
