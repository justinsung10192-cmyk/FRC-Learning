// CMS 空標題卡片測試（2026-12-16，WCAG 1.3.1/2.4.6 空標題、4.1.2 名稱）。
// 用法：node scripts/test-empty-card-titles.mjs
// 盤點結論：CMS 清單項目以「標題或描述」保留（groups/outreach/lists
// cards/skillStages/joinSteps 皆 filter title||desc 等），僅描述的項目
// 原本渲染空 h3/h4（螢幕閱讀器標題導覽出現無文字標題），組別分頁鈕
// 標題空時只有圖示、無可及名稱。本輪改為標題非空才渲染標題、
// 分頁鈕加 aria-label 備援；有標題時視覺與內容不變。
// 已正確未動：news/season/sponsorWays/自訂區塊標題原本即條件渲染；
// mediaLinks 過濾要求 title 非空；FAQ 按鈕含 Q 編號、名稱非空。
import { readFileSync } from "node:fs";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const s = read("src/pages/public/OfficialSite.tsx");

// 前提：CMS 項目確實可能只有描述沒有標題（filter 條件）。
check("前提 groups/outreach 以 title||desc 保留",
  (s.match(/\.filter\(\(g\) => g\.title \|\| g\.desc\)/g) || []).length === 1 &&
  s.includes(".filter((x) => x.title || x.desc)"));
check("前提 lists cards/joinSteps 以 title||desc 保留、skillStages 以 title||points 保留",
  s.includes(".filter((x) => x.title || x.desc)") &&
  s.includes(".filter((x) => x.title || x.points.length)"));

// 修正：8 處卡片標題皆條件渲染，且無裸空標題殘留。
const guarded = [
  '{card.title && <h3 className="mt-3 font-black tracking-tight">{card.title}</h3>}', // visitor
  '{card.title && <h3 className="mt-4 text-lg font-bold">{card.title}</h3>}', // about
  '{card.title && <h3 className="mt-3 text-lg font-bold">{card.title}</h3>}', // culture
  '{group.title && <h3 className="break-words text-2xl font-black tracking-tight">{group.title}</h3>}',
  '{s.title && <h4 className="mt-4 text-lg font-black">{s.title}</h4>}', // skillStages
  '{item.title && <h3 className="mt-3 text-lg font-bold">{item.title}</h3>}', // outreach
  '{item.title && <h3 className="relative mt-2 text-lg font-bold">{item.title}</h3>}', // joinSteps
  '{item.title && <h4 className="mt-3 font-bold">{item.title}</h4>}', // joinRhythm
];
for (const g of guarded) check("條件渲染 " + g.slice(0, 42) + "…", s.includes(g));
// 行首裸標題（條件渲染以 {x.title && <h… 開頭，不在此列；media 卡
// 標題經 title 非空過濾保證、且含 ExternalLink，不符合此型）。
check("無行首裸 <h3/h4>{card|item|group|s.title}</h3/h4> 殘留",
  !/^\s*<h[34][^>]*>\{(card|item|group|s)\.title\}<\/h[34]>/m.test(s));
// outreach 空 tag 不渲染空 chip。
check("outreach 空 tag 不渲染空 chip", s.includes("{item.tag && <span className={chip}>{item.tag}</span>}"));
// 組別分頁鈕空標題仍有可及名稱。
check("組別分頁鈕 aria-label 備援",
  s.includes("aria-label={g.title || L(lang, `第 ${i + 1} 組`, `Group ${i + 1}`)}"));
// 既有正確條件渲染未被破壞。
check("既有 news/season/sponsorWays 條件標題保留",
  s.includes("{pick(n.title, lang) && <h3") &&
  s.includes("{season.title && <h3") &&
  s.includes("{way.title && <h3"));
check("mediaLinks 前提 title 非空過濾保留", s.includes("m?.title?.trim() && safeHref(m.url"));

console.log(`\n${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
