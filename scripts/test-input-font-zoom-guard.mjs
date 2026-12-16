// 表單控制項字級防 iOS 聚焦放大守衛測試（2026-12-17 持續優化，夜間本機輪）。
// 用法：node scripts/test-input-font-zoom-guard.mjs
// 問題：iOS Safari 聚焦 font-size <16px 的 input/textarea/select 會自動
// 放大整頁、版面跳動。ui Input/Textarea 與 simInputClass 已是
// text-base（md:text-sm）慣例，但約 50 個裸寫控制項仍 text-sm/text-xs
// （搜尋欄、AI 除錯、簽核、後台表單、白板便條、JSON 編輯器等）。
// 本輪統一改 text-base md:text-sm（JSON 為 md:text-xs）；
// type=file/checkbox/radio/range 不觸發放大，不在此列。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(root + p, "utf8");

// 掃描全部 tsx：裸寫 input/textarea/select/CodeEditor 的 className
// 不得只有 text-xs/text-sm（<16px）而缺 text-base。
const SKIP = new Set(["file", "checkbox", "radio", "range", "hidden", "submit", "button", "color"]);
function tagEnd(s, i) {
  let depth = 0, q = null;
  for (let j = i; j < s.length; j += 1) {
    const c = s[j];
    if (q) { if (c === "\\") j += 1; else if (c === q) q = null; }
    else if (c === '"' || c === "'" || c === "`") q = c;
    else if (c === "{") depth += 1;
    else if (c === "}") depth -= 1;
    else if (c === ">" && depth === 0) return j + 1;
  }
  return s.length;
}
const offenders = [];
let scanned = 0;
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".tsx")) {
      const s = readFileSync(p, "utf8");
      for (const m of s.matchAll(/<(input|textarea|select|CodeEditor)\b/g)) {
        const tag = s.slice(m.index, tagEnd(s, m.index));
        const type = tag.match(/type="([^"]+)"/)?.[1];
        if (type && SKIP.has(type)) continue;
        const cls = tag.match(/className="([^"]*)"/)?.[1];
        if (!cls) continue;
        scanned += 1;
        if (/(?<![:\w-])text-(xs|sm)\b/.test(cls) && !cls.includes("text-base")) {
          offenders.push(`${p.slice(root.length)}:${s.slice(0, m.index).split("\n").length}`);
        }
      }
    }
  }
}
walk(join(root, "src"));
check("全站裸寫控制項無 <16px 字級漏網", offenders.length === 0,
  offenders.length ? offenders.join(", ") : `掃描 ${scanned} 個帶 className 控制項`);

// 既有慣例保留（不得被改回去）。
check("ui Input 維持 text-base md:text-sm",
  read("src/components/ui/input.tsx").includes("text-base") &&
  read("src/components/ui/input.tsx").includes("md:text-sm"));
check("ui Textarea 維持 text-base md:text-sm",
  read("src/components/ui/textarea.tsx").includes("text-base") &&
  read("src/components/ui/textarea.tsx").includes("md:text-sm"));
check("simInputClass 維持 text-base",
  /simInputClass =\s*\n?\s*"[^"]*text-base/.test(read("src/components/track-sims/shared.tsx")));
check("SearchField 搜尋欄已 text-base md:text-sm",
  read("src/components/page-header.tsx").includes("pr-12 text-base md:text-sm"));
check("CodeEditor 預設字級已 text-base md:text-sm",
  read("src/components/code-editor.tsx").includes("font-mono text-base text-slate-100 md:text-sm"));
check("課程 JSON 編輯器手機 16px、桌機維持 text-xs",
  (read("src/pages/admin/CourseContentAdmin.tsx").match(/font-mono text-base md:text-xs/g) || []).length >= 4);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
