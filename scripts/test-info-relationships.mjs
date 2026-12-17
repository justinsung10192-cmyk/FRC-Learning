// 資訊與關係測試（2026-12-16 持續優化，WCAG 1.3.1）。
// 用法：node scripts/test-info-relationships.mjs
// 盤點結論：多數表格已有 caption/scope、fieldset 皆有 legend、清單多用
// ul/ol/li、錯誤訊息多已 aria-describedby/aria-invalid 關聯、必填多用
// native required。本輪補：Pick List 與課程詳情表 scope/caption、
// TeachingAdmin 五表與會員清單 sr-only caption、課程詳情標題 h4→h2
// （h1 後跳級）、CMS 相鄰 Label 未關聯的 23 欄位 aria-label、會議待辦
// 欄位標籤與群組、分組/社群 role=group、賽季必填 aria-required。
// 刻意未改：CardTitle 全站 h3（改全域元件層級屬版面結構調整）、
// OfficialSite 靜態掃描 h1→h3 實為 SectionHeading h2 元件、導覽連結
// 未包 ul（nav landmark 已標示，非清單語意必要條件）。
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
const srcOf = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));
const rel = (f) => f.slice(root.length + 1);

console.log("\n== 本輪接線 ==");
const gap = read("src/components/track-sims/gap-sims.tsx");
check("Pick List 表 caption＋th scope col/row",
  gap.includes("候選隊伍得分、可靠性、互補性與防守比較") &&
  (gap.match(/scope="col"/g) || []).length >= 6 && gap.includes('scope="row"'));
const lesson = read("src/pages/learn/LessonPage.tsx");
check("課程詳情標題 h2（非 h1 後跳 h4）＋表 caption/scope",
  lesson.includes("{d.title}資料表") && lesson.includes('scope="col"') &&
  !/<h4 className="font-bold">\s*<span className="mr-2/.test(lesson));
const teach = read("src/pages/admin/TeachingAdmin.tsx");
check("TeachingAdmin 五表各有 sr-only caption",
  ["全班進度總覽表", "帳號管理表", "機器人課程全班總覽表", "逐課明細表", "權限總覽表"]
    .every((c) => teach.includes(c)) &&
  (teach.match(/<caption/g) || []).length === 5);
check("會員清單 TableCaption sr-only",
  read("src/pages/AdminAccounts.tsx").includes('<TableCaption className="sr-only">會員清單表</TableCaption>'));
const cms = read("src/pages/admin/SiteContentAdmin.tsx");
check("CMS 欄位 aria-label 對應相鄰 Label（含 range 動態標籤）",
  cms.includes('aria-label="主標題第一行"') && cms.includes('aria-label="我的 API 金鑰"') &&
  (cms.match(/<input aria-label=\{label\} type="range"/g) || []).length === 2);
const meet = read("src/pages/Meetings.tsx");
check("會議待辦欄位標籤帶序號＋群組標籤",
  meet.includes("第 ${itemIndex + 1} 項待辦內容") &&
  meet.includes("第 ${itemIndex + 1} 項待辦負責人") &&
  meet.includes('role="group" aria-label="待辦事項"'));
const prof = read("src/components/PublicProfileEditor.tsx");
check("分組/社群控制群 role=group 標籤",
  prof.includes('role="group" aria-label="分組（可多選）"') &&
  prof.includes('role="group" aria-label="社群媒體帳號"'));
check("賽季標題/開始日 aria-required（必填文字程式化）",
  (read("src/pages/admin/AdminExtras.tsx").match(/aria-required="true"/g) || []).length === 2);

console.log("\n== 全站動態掃描（新增不一致會失敗） ==");
// 表格：原生 table 須緊跟 caption 或有 aria-label；<Table> 須含 TableCaption。
const noCaption = [];
for (const [f, t] of srcOf) {
  if (rel(f) === "components/ui/table.tsx") continue;
  for (const m of t.matchAll(/<table\b[^>]*>/g)) {
    const after = t.slice(m.index, m.index + 400);
    if (!m[0].includes("aria-label") && !after.includes("<caption")) noCaption.push(rel(f));
  }
  for (const m of t.matchAll(/<Table>/g)) {
    if (!t.slice(m.index, m.index + 400).includes("<TableCaption")) noCaption.push(rel(f) + " <Table>");
  }
}
check("所有表格有 caption/aria-label", noCaption.length === 0, noCaption.join(", "));
// th 須有 scope（ui/table 原始元件由呼叫端傳入）。
const noScope = [];
for (const [f, t] of srcOf) {
  if (rel(f) === "components/ui/table.tsx") continue;
  for (const m of t.matchAll(/<th\b([^>]*)>/g)) if (!m[1].includes("scope")) noScope.push(rel(f));
  for (const m of t.matchAll(/<TableHead\b([^>]*)>/g)) if (!m[1].includes("scope")) noScope.push(rel(f) + " TableHead");
}
check("所有 th/TableHead 有 scope", noScope.length === 0, [...new Set(noScope)].join(", "));
// fieldset 須有 legend。
const noLegend = [];
for (const [f, t] of srcOf) {
  const fsCount = (t.match(/<fieldset\b/g) || []).length;
  const lgCount = (t.match(/<legend\b/g) || []).length;
  if (lgCount < fsCount) noLegend.push(rel(f));
}
check("所有 fieldset 有 legend", noLegend.length === 0, noLegend.join(", "));
// 表單控制須有程式化標籤：aria-label/aria-labelledby、htmlFor 對應 id、或包裹 label。
function tagsOf(t, name) {
  const out = [];
  const re = new RegExp("<" + name + "(?=[\\s/>])", "g");
  for (const m of t.matchAll(re)) {
    let i = m.index + name.length + 1, depth = 0, q = null;
    while (i < t.length) {
      const c = t[i];
      if (q) { if (c === q) q = null; }
      else if (c === '"' || c === "'" || c === "`") q = c;
      else if (c === "{") depth += 1;
      else if (c === "}") depth -= 1;
      else if (c === ">" && depth === 0) break;
      i += 1;
    }
    out.push([m.index, t.slice(m.index, i + 1)]);
  }
  return out;
}
const unlabelled = [];
for (const [f, t] of srcOf) {
  const r = rel(f);
  if (r.startsWith("components/ui/") || r === "components/page-header.tsx") continue;
  // PasswordInput 為包裝元件：內部 Input 的 id/aria-label 由呼叫端
  // 透傳（...props），靜態掃描看不到；下方另驗每個呼叫端皆有標籤。
  if (r === "components/password-input.tsx") continue;
  for (const name of ["input", "select", "textarea", "Input", "Textarea", "SelectTrigger"]) {
    for (const [pos, tag] of tagsOf(t, name)) {
      if (tag.includes('type="hidden"') || tag.includes('className="hidden"')) continue;
      if (tag.includes("aria-label") || tag.includes("aria-labelledby")) continue;
      const idm = tag.match(/\bid=(?:"([^"]+)"|\{`([^`]+)`\})/);
      if (idm) {
        const id = idm[1] || idm[2];
        if (t.includes(`htmlFor="${id}"`) || t.includes("htmlFor={`" + id + "`}")) continue;
      }
      const pre = t.slice(Math.max(0, pos - 800), pos);
      if (pre.lastIndexOf("<label") > pre.lastIndexOf("</label>")) continue;
      // <Field label=...> 包裝元件內部渲染 <label> 包住 children
      // （LegacyAdmin/SeasonTools），同屬包裹 label 關聯。
      if (pre.lastIndexOf("<Field ") > pre.lastIndexOf("</Field>")) continue;
      unlabelled.push(`${r}:${t.slice(0, pos).split("\n").length} <${name}>`);
    }
  }
}
check("所有表單控制有程式化標籤", unlabelled.length === 0, unlabelled.join(", "));
// PasswordInput 呼叫端：須有 aria-label，或 id 且同檔有對應 Label htmlFor。
const pwUnlabelled = [];
for (const [f, t] of srcOf) {
  for (const [, tag] of tagsOf(t, "PasswordInput")) {
    if (tag.includes("aria-label")) continue;
    const idm = tag.match(/\bid="([^"]+)"/);
    if (idm && t.includes(`htmlFor="${idm[1]}"`)) continue;
    pwUnlabelled.push(rel(f));
  }
}
check("PasswordInput 呼叫端皆有程式化標籤", pwUnlabelled.length === 0, pwUnlabelled.join(", "));
// 標題階層：同檔靜態 h 序列不跳級（OfficialSite 的 h2 在 SectionHeading 元件內，
// 靜態序列誤報，排除並另驗元件為 h2）。CardTitle 依 as 屬性計入層級
// （預設 h3、as="p" 非標題不計），否則 h2→CardTitle(h3)→h4 會誤報跳級。
const jumps = [];
for (const [f, t] of srcOf) {
  if (rel(f) === "pages/public/OfficialSite.tsx") continue;
  const hs = [
    ...[...t.matchAll(/<h([1-6])\b/g)].map((m) => [m.index, Number(m[1])]),
    ...[...t.matchAll(/<CardTitle\b([^>]*)>/g)]
      .map((m) => [m.index, /as="h([1-6])"/.exec(m[1])?.[1] ?? (/as="p"/.test(m[1]) ? null : 3)])
      .filter(([, level]) => level !== null)
      .map(([index, level]) => [index, Number(level)]),
  ].sort((a, b) => a[0] - b[0]).map(([, level]) => level);
  for (let i = 1; i < hs.length; i += 1) if (hs[i] > hs[i - 1] + 1) jumps.push(`${rel(f)} h${hs[i - 1]}→h${hs[i]}`);
}
check("靜態標題階層不跳級", jumps.length === 0, jumps.join(", "));
check("OfficialSite SectionHeading 為 h2（h1→h2→卡片 h3）",
  /function SectionHeading[\s\S]{0,600}<h2 /.test(read("src/pages/public/OfficialSite.tsx")));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
