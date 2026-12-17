// a 連結 rel/target 一致性測試（2026-12-15 持續優化）。
// 原則：target="_blank" 一律 rel="noopener noreferrer"（或 EXTERNAL_REL
// 常數）並附 NewWindowHint/extHint「另開新視窗」提示；站內錨點、mailto、
// 站內路徑不開新分頁；無 href="#" 假連結；連結內不巢狀 button/Button
// （互動元素巢狀，改 Button asChild）；Link 不指向外部網址、不帶 target；
// CMS 動態 href 經 extProps（與 extHint 同用 isExternalHref 判斷）；
// aria-current 站內錨點用 "location"、路由用 "page"。
// 用法：node scripts/test-link-consistency.mjs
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
const all = tsxFiles("src").map((f) => [f, read(f)]);

// 收集所有 <a ...> 開標籤（含多行）
const anchors = [];
for (const [f, s] of all) {
  for (const m of s.matchAll(/<a\s[^>]*?>/gs)) {
    const tag = m[0];
    const href = tag.match(/href=(?:"([^"]*)"|\{([^}]*)\})/);
    anchors.push({
      file: f, tag,
      href: href ? (href[1] ?? href[2]) : null,
      blank: tag.includes('target="_blank"'),
      rel: (tag.match(/rel="([^"]*)"/) || [])[1] ?? (tag.includes("rel={EXTERNAL_REL}") ? "EXTERNAL_REL" : null),
      extProps: tag.includes("{...extProps("),
    });
  }
}
const blanks = anchors.filter((a) => a.blank);
console.log("== target/rel 一致性 ==");
check("全站 <a> 數量可稽核", anchors.length >= 40, `${anchors.length} 個 <a>`);
check("target=_blank 者 rel 皆 noopener noreferrer 或 EXTERNAL_REL",
  blanks.every((a) => a.rel === "noopener noreferrer" || a.rel === "EXTERNAL_REL"),
  `${blanks.length} 個 _blank`);
check("rel 無單缺 noopener/noreferrer（不半套）",
  anchors.every((a) => !a.rel || a.rel === "EXTERNAL_REL" ||
    (a.rel.includes("noopener") && a.rel.includes("noreferrer"))));
check("站內錨點/mailto/站內路徑不開新分頁",
  anchors.filter((a) => a.href && (/^#/.test(a.href) || a.href.includes("mailto:") || a.href.startsWith("/")))
    .every((a) => !a.blank));
check("無 href=\"#\" 假連結與空 href",
  anchors.every((a) => a.href !== "#" && a.href !== ""));
check("錨點目標存在（#top/#main-content/#programming-track）",
  ["top", "main-content", "programming-track"].every((id) =>
    all.some(([, s]) => s.includes(`id="${id}"`))));

console.log("\n== 另開新視窗提示 ==");
const official = read("src/pages/public/OfficialSite.tsx");
check("extProps 與 extHint 同用 isExternalHref 判斷",
  /const extProps = \(href: string\) =>\s*\n?\s*isExternalHref\(href\)/.test(official) &&
  official.includes("rel: EXTERNAL_REL"));
check("CMS 動態 href 連結皆經 extProps",
  anchors.filter((a) => a.file.endsWith("OfficialSite.tsx") && a.href &&
    !/^#/.test(a.href) && !a.href.includes("mailto:") && !a.href.startsWith("/") && !a.blank)
    .every((a) => a.extProps));
// 全站通用（2026-12-17 擴大）：凡有 target="_blank" 或 window.open 另開
// 新視窗的檔案，NewWindowHint 數須 >= 另開入口數（_blank 數 + 含
// window.open 的行數；同按鈕多分支共用一個提示）。先前只查 5 檔，
// robot-game/server-file-link 的缺提示因此漏檢。
for (const [f, s] of all) {
  const nBlank = (s.match(/target="_blank"/g) || []).length;
  const nOpen = s.split("\n").filter((l) => l.includes("window.open(")).length;
  if (nBlank + nOpen === 0) continue;
  // 可見文字已明示「在新分頁開啟」者（如 LegalNotice）等效於 sr-only 提示。
  const nHint = (s.match(/<NewWindowHint/g) || []).length +
    (s.match(/在新分頁開啟/g) || []).length;
  check(`${f.split("/").pop()} 每個另開入口皆有 NewWindowHint`, nHint >= nBlank + nOpen,
    `_blank ${nBlank}、window.open 行 ${nOpen}、hint ${nHint}`);
}

console.log("\n== 巢狀互動與 Link 混用 ==");
let nested = 0;
for (const [, s] of all) {
  for (const m of s.matchAll(/<(a|Link|NavLink)\b[^>]*>(.*?)<\/\1>/gs)) {
    if (/<(button|Button)\b/.test(m[2])) nested += 1;
  }
}
check("連結內無巢狀 button/Button", nested === 0, `${nested} 處`);
const linkTags = all.flatMap(([, s]) => [...s.matchAll(/<(?:Link|NavLink)\s[^>]*?>/gs)].map((m) => m[0]));
check("Link 不指向外部網址", linkTags.every((t) => !/to=(?:"https?:|\{`https?:)/.test(t)),
  `${linkTags.length} 個 Link`);
// 例外：LegalNotice「在新分頁開啟完整文件」刻意另開分頁（彈窗內看完整
// 法律文件不離開目前頁），文字已明示新分頁且帶 rel；其餘 Link 不帶 target。
const legal = read("src/components/LegalNotice.tsx");
check("Link 不帶 target（LegalNotice 明示新分頁者除外）",
  linkTags.filter((t) => t.includes("target=")).length === 1 &&
  legal.includes('target="_blank" rel="noopener noreferrer"') &&
  legal.includes("在新分頁開啟完整文件"));
check("無「點此/按此」無意義連結文字",
  all.every(([, s]) => !/>\s*(點此|按此|click here)\s*</i.test(s)));
check("window.open 皆帶 noopener,noreferrer",
  all.every(([, s]) => s.split("\n").filter((l) => l.includes("window.open("))
    .every((l) => l.includes("noopener") && l.includes("noreferrer"))));

console.log("\n== aria-current 語意 ==");
check("OfficialSite 錨點導航 aria-current=location（非 true）",
  (official.match(/aria-current=\{activeNav === item\.href \? "location"/g) || []).length === 2 &&
  !official.includes('? "true"'));
check("EXTERNAL_REL 常數有實際使用（非死匯出）",
  all.some(([f, s]) => !f.endsWith("external-link.tsx") && s.includes("EXTERNAL_REL")));

console.log(`\n${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
