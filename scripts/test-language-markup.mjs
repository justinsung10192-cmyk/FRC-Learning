// 語言標記測試（2026-12-16，WCAG 3.1.1 頁面語言／3.1.2 段落語言）。
// 用法：node scripts/test-language-markup.mjs
// 盤點結論：
// - 已正確：index.html <html lang="zh-Hant-TW">；官網切換語言時同步
//   documentElement.lang（zh-Hant-TW/en）；CMS BiField/要點英文欄
//   lang="en"（先前輪次）；隊員平台全中文、無英文段落需標記（專有名詞
//   /程式碼識別字屬 3.1.2 例外）。
// - 真缺口（本輪修）：(1) 官網 lang effect 無 cleanup，英文官網離頁到
//   中文平台後 <html lang="en"> 殘留；(2) CMS 嵌入預覽（previewLang）
//   英文內容在中文管理頁內、根元素無 lang；(3) 語言切換鈕可見文字與
//   aria-label 為另一種語言、未標 lang。
// - 殘留（資料相依、未硬改）：CMS 雙語欄英文缺值時 pick() 回退中文，
//   英文頁會出現未標記中文段落；需逐段包裝才能標記，留待評估。
import { readFileSync, readdirSync, statSync } from "node:fs";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const official = read("src/pages/public/OfficialSite.tsx");
const indexHtml = read("index.html");
const admin = read("src/pages/admin/SiteContentAdmin.tsx");

check("index.html 預設 lang=zh-Hant-TW", /<html lang="zh-Hant-TW">/.test(indexHtml));
check("官網同步 documentElement.lang（雙語）",
  official.includes('document.documentElement.lang = lang === "zh" ? "zh-Hant-TW" : "en"'));
check("官網卸載還原 zh-Hant-TW（cleanup）",
  /return \(\) => \{ document\.documentElement\.lang = "zh-Hant-TW"; \};/.test(official));
check("嵌入預覽不改 documentElement.lang（embedded 早退）",
  /useEffect\(\(\) => \{\s*if \(embedded\) return;\s*document\.documentElement\.lang/.test(official));
check("官網根元素標 lang（嵌入英文預覽段落語言）",
  /<div ref=\{rootRef\} lang=\{lang === "zh" \? "zh-Hant-TW" : "en"\}/.test(official));
check("語言切換鈕標另一語言 lang",
  official.includes('lang={lang === "zh" ? "en" : "zh-Hant-TW"}'));
check("CMS 英文欄 lang=en 至少 2 處（BiField/要點）",
  (admin.match(/lang="en"/g) || []).length >= 2,
  `${(admin.match(/lang="en"/g) || []).length} 處`);
// 全站 documentElement.lang 寫入只在官網一處，避免其他頁殘留/衝突。
function walk(dir) {
  return readdirSync(new URL("../" + dir, import.meta.url)).flatMap((f) => {
    const rel = dir + "/" + f;
    return statSync(new URL("../" + rel, import.meta.url)).isDirectory()
      ? walk(rel) : /\.(tsx?|html)$/.test(f) ? [rel] : [];
  });
}
const writers = walk("src").filter((f) => /documentElement\.lang\s*=/.test(read(f)));
// 雙語頁面僅官網與遊戲頁兩處可寫入，且都必須 cleanup 還原 zh-Hant-TW。
  const game = read("src/pages/public/GamePage.tsx");
  check("documentElement.lang 寫入僅 OfficialSite 與 GamePage（皆 cleanup 還原）",
    writers.length === 2 && writers.some((w) => w.endsWith("OfficialSite.tsx"))
    && writers.some((w) => w.endsWith("GamePage.tsx"))
    && /return \(\) => \{ document\.documentElement\.lang = "zh-Hant-TW"; \};/.test(game),
    writers.join(","));

console.log(`\n${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
