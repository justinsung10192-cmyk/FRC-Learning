// button type 盤點測試（2026-12-15 持續優化）。
// 原則：原生 <button> 預設 type="submit"，放進 <form> 會誤觸送出，因此
// 全站原生 button 一律明示 type；Button 元件預設 type="button"（asChild
// 渲染連結子元素時不傳 type），送出鈕須明示 type="submit"；表單內每顆
// 按鈕都明示 type、每個 form 恰一顆 submit；不使用 type="reset"
// （會清掉使用者已填內容且無確認）。
// 用法：node scripts/test-button-type.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
function tsxFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(join(root, p)).isDirectory()) return tsxFiles(p);
    return n.endsWith(".tsx") ? [p] : [];
  });
}
function scanTag(src, start) {
  let depth = 0, quote = null;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === quote) quote = null; }
    else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth === 0) return src.slice(start, i + 1);
  }
  return src.slice(start);
}
const all = tsxFiles("src").map((f) => [f, read(f)]);

// 收集每顆 button/Button：所在檔案、是否在 <form> 內、type 值、asChild
const buttons = [];
let formCount = 0;
const formSubmits = [];
for (const [file, src] of all) {
  const events = [...src.matchAll(/<form\b|<\/form>|<button\b|<Button\b/g)];
  let depth = 0, currentForm = -1;
  const stack = [];
  for (const m of events) {
    const tag = m[0];
    if (tag === "<form") { depth++; formCount++; stack.push(formSubmits.length); formSubmits.push(0); continue; }
    if (tag === "</form>") { depth = Math.max(0, depth - 1); stack.pop(); continue; }
    const text = scanTag(src, m.index);
    const tm = text.match(/\btype\s*=\s*(?:"([^"]*)"|\{([^}]*)\})/);
    const type = tm ? (tm[1] ?? `{${tm[2]}}`) : null;
    buttons.push({ file, kind: tag, inForm: depth > 0, type, asChild: /\basChild\b/.test(text) });
    if (depth > 0 && type === "submit") formSubmits[stack[stack.length - 1]]++;
  }
}
const native = buttons.filter((b) => b.kind === "<button");
const comp = buttons.filter((b) => b.kind === "<Button");

console.log("\n== Button 元件預設 type ==");
const btnSrc = read("src/components/ui/button.tsx");
check("Button 解構 type 並預設 button", btnSrc.includes('type={asChild ? undefined : (type ?? "button")}'));
check("asChild 不傳 type（避免落到連結子元素）", btnSrc.includes("asChild ? undefined"));
check("asChild 使用處皆未明示 type", comp.filter((b) => b.asChild).every((b) => b.type === null),
  `${comp.filter((b) => b.asChild).length} 處 asChild`);

console.log("\n== 原生 button ==");
check("原生 button 全數明示 type", native.every((b) => b.type !== null), `${native.length} 顆`);
check("原生 button type 僅 button（無 submit/reset 靠預設或誤用）",
  native.every((b) => b.type === "button"));
for (const [file, n] of [["src/pages/learn/LessonPage.tsx", 10], ["src/pages/AttendanceReport.tsx", 3],
  ["src/pages/learn/LearnAssignments.tsx", 2], ["src/components/certificate-card.tsx", 2],
  ["src/pages/Leaderboard.tsx", 1], ["src/pages/admin/TeachingAdmin.tsx", 1],
  ["src/components/judge-help.tsx", 1], ["src/components/ui/sidebar.tsx", 1]]) {
  const got = native.filter((b) => b.file === file && b.type === "button").length;
  check(`${file} 原生 button 皆 type=button`, got >= n, `${got} 顆`);
}

console.log("\n== 表單內按鈕 ==");
const inForm = buttons.filter((b) => b.inForm);
check("表單內每顆按鈕皆明示 type", inForm.every((b) => b.type !== null), `${inForm.length} 顆`);
check("表單內 type 僅 submit/button", inForm.every((b) => b.type === "submit" || b.type === "button"));
check("每個 form 恰一顆 submit", formSubmits.every((n) => n === 1),
  `${formCount} 個 form，submit 分布 ${formSubmits.join(",")}`);
check("submit 只出現在表單內", buttons.filter((b) => b.type === "submit").every((b) => b.inForm),
  `${buttons.filter((b) => b.type === "submit").length} 顆 submit`);
check("全站無 type=reset", buttons.every((b) => b.type !== "reset"));

console.log("\n== Button 元件使用一致性 ==");
check("Button 明示 type 時僅 submit/button",
  comp.filter((b) => b.type !== null).every((b) => b.type === "submit" || b.type === "button"));
check("Button 未明示 type 者皆在表單外（靠元件預設 button）",
  comp.filter((b) => b.type === null).every((b) => !b.inForm),
  `${comp.filter((b) => b.type === null).length} 處靠預設`);
check("無動態 type={...}（值皆為字面量可稽核）", buttons.every((b) => !b.type || !b.type.startsWith("{")));

console.log(`\n${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
