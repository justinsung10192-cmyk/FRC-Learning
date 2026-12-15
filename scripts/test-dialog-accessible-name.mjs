// Dialog/AlertDialog/Sheet 可存取名稱與描述一致性測試
// （2026-12-16 持續優化，WCAG 4.1.2 / 1.3.1）。
// 用法：node scripts/test-dialog-accessible-name.mjs
// 盤點結論：全站 30 個 *Content（Dialog 25、AlertDialog 4、Sheet 1）；
// 28 個一般對話框原本即有 Title+Description 且無手寫 id/aria 覆寫，
// Radix 自動產生 id 並關聯 aria-labelledby/aria-describedby，無重複或
// 懸空 id 風險。真缺口兩處：(1) 行動版側邊欄 SheetContent 無
// SheetTitle/SheetDescription（無可存取名稱、Radix 警告）；
// (2) Courses 檔案預覽在課程無說明時不渲染 DialogDescription
// （aria-describedby 懸空、Radix 警告）。兩處皆以 sr-only 補齊，版面不變。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const root = new URL("../src", import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".tsx")) files.push(p);
  }
})(root);

console.log("\n== 本輪接線 ==");
const sidebar = read("src/components/ui/sidebar.tsx");
check("行動版側邊欄 Sheet 有 sr-only 標題與描述",
  sidebar.includes('<SheetTitle className="sr-only">側邊欄導覽</SheetTitle>') &&
  sidebar.includes('<SheetDescription className="sr-only">'));
const courses = read("src/pages/Courses.tsx");
check("Courses 預覽無說明時仍渲染 sr-only 描述（非條件式）",
  !courses.includes("{watching?.description && (") &&
  courses.includes('watching?.description || "課程檔案預覽"') &&
  courses.includes('watching?.description ? undefined : "sr-only"'));

console.log("\n== 全站動態掃描（新增對話框缺標題/描述會失敗） ==");
const kinds = ["Dialog", "AlertDialog", "Sheet"];
let total = 0;
const problems = [];
for (const f of files) {
  const rel = f.split("/src/")[1];
  if (/components\/ui\/(dialog|alert-dialog|sheet)\.tsx$/.test(rel)) continue;
  const t = readFileSync(f, "utf8");
  for (const kind of kinds) {
    const re = new RegExp(`<${kind}Content\\b`, "g");
    for (const m of t.matchAll(re)) {
      total += 1;
      const line = t.slice(0, m.index).split("\n").length;
      const end = t.indexOf(`</${kind}Content>`, m.index);
      if (end === -1) { problems.push(`${rel}:${line} 無結束標籤`); continue; }
      const seg = t.slice(m.index, end);
      const titles = [...seg.matchAll(new RegExp(`<${kind}Title\\b([^>]*)>([\\s\\S]*?)</${kind}Title>`, "g"))];
      const descs = [...seg.matchAll(new RegExp(`<${kind}Description\\b([^>]*)>([\\s\\S]*?)</${kind}Description>`, "g"))];
      if (titles.length !== 1) problems.push(`${rel}:${line} ${kind}Title 數量=${titles.length}`);
      if (descs.length !== 1) problems.push(`${rel}:${line} ${kind}Description 數量=${descs.length}`);
      for (const [label, found] of [["Title", titles[0]], ["Description", descs[0]]]) {
        if (!found) continue;
        // 手寫 id 會與 Radix 自動 id 衝突/造成重複或懸空關聯，禁止。
        if (/\bid\s*=/.test(found[1])) problems.push(`${rel}:${line} ${kind}${label} 手寫 id`);
        const body = found[2].replace(/\{[^}]*\}/g, "動態").trim();
        if (!body) problems.push(`${rel}:${line} ${kind}${label} 內容為空`);
        // 條件式渲染（&& 或 ? : 包住）會在某些狀態缺標題/描述，禁止；
        // 內容本身的條件文字（如 {editing ? ...}）不受影響。
        const before = seg.slice(Math.max(0, found.index - 80), found.index);
        if (/&&\s*\(\s*$/.test(before) || /\?\s*\(\s*$/.test(before)) {
          problems.push(`${rel}:${line} ${kind}${label} 為條件式渲染`);
        }
      }
      // Content 不得手寫 aria-labelledby/describedby 覆寫 Radix 關聯
      // （aria-describedby={undefined} 為 Radix 官方豁免寫法，允許）。
      const contentAttrs = seg.match(new RegExp(`^<${kind}Content\\b([^>]*)>`, "s"))?.[1] ?? "";
      if (/aria-labelledby\s*=/.test(contentAttrs)) {
        problems.push(`${rel}:${line} ${kind}Content 手寫 aria-labelledby`);
      }
      const describedBy = contentAttrs.match(/aria-describedby\s*=\s*(\{[^}]*\}|"[^"]*")/);
      if (describedBy && describedBy[1] !== "{undefined}") {
        problems.push(`${rel}:${line} ${kind}Content 手寫 aria-describedby=${describedBy[1]}`);
      }
    }
  }
}
check("掃描到全站對話框（防掃描失效）", total >= 30, `共 ${total} 個`);
check("每個對話框恰一標題一描述、無條件式/手寫 id/aria 覆寫",
  problems.length === 0, problems.join("; "));

// 自訂 role=dialog（非 Radix）須有可存取名稱。
const customDialogs = [];
for (const f of files) {
  const t = readFileSync(f, "utf8");
  for (const m of t.matchAll(/role="(?:dialog|alertdialog)"([^>]*)/g)) {
    if (!/aria-label(ledby)?\s*=/.test(m[0])) {
      customDialogs.push(f.split("/src/")[1]);
    }
  }
}
check("自訂 role=dialog 皆有 aria-label/labelledby",
  customDialogs.length === 0, customDialogs.join(", "));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
