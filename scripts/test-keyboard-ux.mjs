// 鍵盤焦點可見性＋教學測驗鍵盤操作測試（2026-12-15 持續優化）。
// 用法：node scripts/test-keyboard-ux.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { nextRadioIndex, radioTabIndex, QUIZ_KEYBOARD_HINT } from "../src/lib/quiz-keyboard.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== radiogroup 方向鍵邏輯 ==");
check("ArrowDown 下一個", nextRadioIndex("ArrowDown", 0, 4) === 1);
check("ArrowRight 下一個", nextRadioIndex("ArrowRight", 1, 4) === 2);
check("ArrowDown 尾端循環回首", nextRadioIndex("ArrowDown", 3, 4) === 0);
check("ArrowUp 上一個", nextRadioIndex("ArrowUp", 2, 4) === 1);
check("ArrowLeft 首端循環到尾", nextRadioIndex("ArrowLeft", 0, 4) === 3);
check("Home 跳第一個", nextRadioIndex("Home", 2, 4) === 0);
check("End 跳最後一個", nextRadioIndex("End", 1, 4) === 3);
check("一般鍵不攔截", nextRadioIndex("a", 1, 4) === null && nextRadioIndex("Enter", 1, 4) === null && nextRadioIndex(" ", 1, 4) === null);
check("選項數 0 不攔截", nextRadioIndex("ArrowDown", 0, 0) === null);
check("單選項方向鍵停在原地", nextRadioIndex("ArrowDown", 0, 1) === 0 && nextRadioIndex("ArrowUp", 0, 1) === 0);
check("提示文案含方向鍵與 Home/End", QUIZ_KEYBOARD_HINT.includes("方向鍵") && QUIZ_KEYBOARD_HINT.includes("Home"));

console.log("\n== roving tabindex ==");
check("未選時第一個可 Tab", radioTabIndex(0, undefined) === 0 && radioTabIndex(1, undefined) === -1);
check("未選（null）時第一個可 Tab", radioTabIndex(0, null) === 0 && radioTabIndex(2, null) === -1);
check("已選時已選者可 Tab", radioTabIndex(2, 2) === 0 && radioTabIndex(0, 2) === -1);

console.log("\n== LessonPage 測驗接線（button 型選項）==");
const lesson = read("src/pages/learn/LessonPage.tsx");
for (const needle of [
  'role="radiogroup"',
  'role="radio"',
  "aria-checked={chosen === oi}",
  "tabIndex={radioTabIndex(oi, chosen)}",
  "nextRadioIndex(e.key, oi, q.options.length)",
  "optionRefs.current.get(`${qi}-${next}`)?.focus()",
  "QUIZ_KEYBOARD_HINT",
  // 作答/判分邏輯不變
  "onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}",
  "{ quiz: quiz.map((q) => ({ ...q, answerIndex: q.answer, explanation: q.explanation ?? \"\" })) }",
]) check(`LessonPage 含 ${needle.slice(0, 44)}`, lesson.includes(needle));
check("LessonPage 送出後方向鍵不改答案（submitted 守衛）", lesson.includes("if (next == null || submitted) return;"));

console.log("\n== TrackLessonPage 測驗接線（原生 radio）==");
const track = read("src/pages/learn/TrackLessonPage.tsx");
for (const needle of [
  'type="radio"',
  "name={`quiz-${lesson.id}-${qi}`}",
  "has-[:focus-visible]:ring-2",
  'e.key !== "Home" && e.key !== "End"',
  "nextRadioIndex(e.key, oi, question.options.length)",
  "QUIZ_KEYBOARD_HINT",
  // 判分邏輯不變
  "const result = gradeQuiz(drawnQuiz, quizAnswers, { requireAll: requireAllQuiz });",
]) check(`TrackLessonPage 含 ${needle.slice(0, 44)}`, track.includes(needle));

console.log("\n== 全域焦點環 ==");
const css = read("src/globals.css");
check("全域 :focus-visible 焦點環存在", /:focus-visible\s*\{\s*outline: 2px solid hsl\(var\(--ring\)\);/.test(css));
check("不用 :focus 全域環（滑鼠點擊不顯示）", !/^\s*:focus\s*\{/m.test(css));
check("高對比模式焦點環", css.includes("@media (forced-colors: active)") && css.includes("outline: 2px solid Highlight !important;"));
check("淺色 --ring 對比加強（60%）", css.includes("--ring: 221 100% 60%;"));
check("白板便條 textarea 有焦點環（原 outline-none 無替代）",
  read("src/pages/Whiteboards.tsx").includes("focus-visible:ring-inset"));

// outline-none 盤點：每個 outline-none 都要有替代焦點指示，
// 或是 tabIndex=-1 的主內容跳轉目標（刻意不畫環）。
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith(".tsx") ? [p] : [];
  });
}
const offenders = [];
for (const file of walk(new URL("../src", import.meta.url).pathname)) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (!line.includes("outline-none")) return;
    const hasAlt = /focus(-visible)?:(ring|bg)-/.test(line) || line.includes("tabIndex={-1}");
    if (!hasAlt) offenders.push(`${file.split("/src/")[1]}:${i + 1}`);
  });
}
check("所有 outline-none 都有替代焦點指示", offenders.length === 0, offenders.join(", "));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
