// 程式編輯 Ctrl+Z 復原/重做回歸測試（2026-12-16 使用者指示）。
// 用法：node scripts/test-code-undo.mjs
import { readFileSync } from "node:fs";
import {
  UNDO_HISTORY_LIMIT,
  UndoHistory,
  classifyEdit,
  isRedoShortcut,
  isUndoShortcut,
} from "../src/lib/code-undo.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else {
    failed += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}
const snap = (value, sel = value.length) => ({ value, selStart: sel, selEnd: sel });

// 連續打字合併成一步
{
  const h = new UndoHistory(snap(""));
  h.push(snap("a"), "typing", 1000);
  h.push(snap("ab"), "typing", 1100);
  h.push(snap("abc"), "typing", 1200);
  check("連續打字合併一步", h.depth === 1, `depth=${h.depth}`);
  check("undo 回到打字前", h.undo()?.value === "");
  check("redo 回到打字後", h.redo()?.value === "abc");
}
// 停頓超過 1 秒分段
{
  const h = new UndoHistory(snap(""));
  h.push(snap("a"), "typing", 1000);
  h.push(snap("ab"), "typing", 2500);
  check("停頓後新的一步", h.depth === 2);
  check("undo 只退一段", h.undo()?.value === "a");
}
// 貼上/刪除大段各自一步；打字後刪除不合併
{
  const h = new UndoHistory(snap("hello"));
  h.push(snap("hello world pasted"), "discrete", 1000);
  h.push(snap("hello"), "discrete", 1100);
  check("貼上與大段刪除各一步", h.depth === 2);
  check("undo 救回被刪內容", h.undo()?.value === "hello world pasted");
  const h2 = new UndoHistory(snap(""));
  h2.push(snap("a"), "typing", 1000);
  h2.push(snap(""), "deleting", 1100);
  check("打字與刪除不合併", h2.depth === 2);
}
// 新編輯清掉 redo
{
  const h = new UndoHistory(snap(""));
  h.push(snap("a"), "discrete", 1000);
  h.undo();
  check("undo 後可 redo", h.canRedo);
  h.push(snap("b"), "discrete", 2000);
  check("新編輯後 redo 清空", !h.canRedo && h.redo() === null);
}
// 游標位置復原
{
  const h = new UndoHistory({ value: "abc", selStart: 1, selEnd: 2 });
  h.push({ value: "aXbc", selStart: 2, selEnd: 2 }, "discrete", 1000);
  const back = h.undo();
  check("undo 復原游標/選取", back?.selStart === 1 && back?.selEnd === 2);
}
// 上限 100 步
{
  const h = new UndoHistory(snap("0"));
  for (let i = 1; i <= 150; i++) h.push(snap(String(i)), "discrete", i * 2000);
  check("歷史上限 100", h.depth === UNDO_HISTORY_LIMIT, `depth=${h.depth}`);
}
// reset 清空（換課不復原到上一題）
{
  const h = new UndoHistory(snap("old lesson code"));
  h.push(snap("edited"), "discrete", 1000);
  h.reset(snap("new lesson starter"));
  check("reset 後不可 undo", !h.canUndo && h.undo() === null);
}
// classifyEdit
check("單字插入=typing", classifyEdit("a", "ab") === "typing");
check("單字刪除=deleting", classifyEdit("ab", "a") === "deleting");
check("貼上=discrete", classifyEdit("a", "a long paste") === "discrete");
// 快捷鍵
check("Ctrl+Z", isUndoShortcut({ key: "z", ctrlKey: true }));
check("Cmd+Z", isUndoShortcut({ key: "z", metaKey: true }));
check("Ctrl+Shift+Z 不是 undo", !isUndoShortcut({ key: "Z", ctrlKey: true, shiftKey: true }));
check("Ctrl+Shift+Z 是 redo", isRedoShortcut({ key: "Z", ctrlKey: true, shiftKey: true }));
check("Ctrl+Y 是 redo", isRedoShortcut({ key: "y", ctrlKey: true }));
check("IME 組字中不攔截", !isUndoShortcut({ key: "z", ctrlKey: true, isComposing: true }));
check("Alt+Ctrl+Z 不攔截", !isUndoShortcut({ key: "z", ctrlKey: true, altKey: true }));

// UI 接線：各編輯區都用共用 CodeEditor（含復原/重做按鈕與提示）
const editor = readFileSync(new URL("../src/components/code-editor.tsx", import.meta.url), "utf8");
// 按鈕箭頭為 aria-hidden 裝飾 span、可見文字與 aria-label 分開（label-in-name）
check("編輯器有復原/重做按鈕",
  editor.includes('<span aria-hidden="true">↩</span> 復原')
  && editor.includes('<span aria-hidden="true">↪</span> 重做')
  && editor.includes("aria-label={`復原（${label}）`}")
  && editor.includes("aria-label={`重做（${label}）`}"));
check("編輯器有快捷鍵提示", editor.includes("UNDO_SHORTCUT_HINT"));
for (const [name, path] of [
  ["程式主線課程", "../src/pages/learn/LessonPage.tsx"],
  ["AI 除錯", "../src/pages/AiDebug.tsx"],
  ["模擬面板", "../src/components/sim-code-panel.tsx"],
  ["後台課程編輯", "../src/pages/admin/CourseContentAdmin.tsx"],
]) {
  const src = readFileSync(new URL(path, import.meta.url), "utf8");
  check(`${name}使用共用 CodeEditor`, src.includes("components/code-editor") || src.includes("./code-editor"));
}
const lesson = readFileSync(new URL("../src/pages/learn/LessonPage.tsx", import.meta.url), "utf8");
check("判題編輯器換題清空歷史", lesson.includes("resetKey={problemId}"));
check("子系統編輯器換課清空歷史", lesson.includes("resetKey={lesson.id}"));

console.log(`\ntest-code-undo: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
