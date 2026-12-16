// groups[].skills 雙語化測試（2026-12-17 持續優化）。
// 用法：node scripts/test-group-skills-bilingual.mjs
// 缺口：組別卡其他欄位皆 Bi 雙語，唯 skills 是 string[]（預設中文），
// 英文官網顯示中文技能標籤、後台也只能編一串。已修：skills 改 Bi[]，
// mergeSiteContent 把舊 string[] 正規化（舊字串=中文、英文 fallback），
// 後台中英兩欄依順序配對，官網以 pick(lang) 呈現。
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sc = read("src/lib/site-content.ts");
const admin = read("src/pages/admin/SiteContentAdmin.tsx");
const official = read("src/pages/public/OfficialSite.tsx");

check("GroupItem.skills 型別為 Bi[]（非 string[]）",
  sc.includes("skills: Bi[]") && !sc.includes("skills: string[]"));
check("預設三組技能皆有英文（與官網 fallback 譯名一致）",
  sc.includes('bi("電路配置", "Wiring")') &&
  sc.includes('bi("機械加工", "Machining")') &&
  sc.includes('bi("溝通協調", "Communication")') &&
  sc.includes('bi("活動企劃", "Event planning")'));
check("mergeSiteContent 正規化舊 string[]（舊字串視為中文）",
  sc.includes('typeof x === "string" ? bi(x)'));
check("正規化防護異常項目（非陣列/型別不對/全空丟棄，不白畫面）",
  sc.includes("Array.isArray(g?.skills) ? g.skills : []") &&
  sc.includes('typeof x?.zh === "string"') &&
  sc.includes("x.zh.trim() || x.en.trim()"));
check("官網以 pick(lang) 呈現技能（英文版不再顯示中文標籤）",
  official.includes('typeof x === "string" ? x : pick(x, lang)'));
check("官網未經 merge 的舊 string 項目仍呈現（不消失）",
  official.includes('typeof x === "string" ? x'));
check("後台技能標籤中英兩欄（aria-label 可區分）",
  admin.includes("技能標籤中文（逗號分隔）") &&
  admin.includes("技能標籤英文（逗號分隔）"));
check("後台編中文保留配對英文、編英文保留中文（依順序配對）",
  admin.includes('.map((zh, j) => ({ zh, en: prev[j]?.en || "" }))') &&
  admin.includes('prev.map((x, j) => ({ zh: x.zh, en: ens[j] || "" }))'));
check("後台說明英文留空 fallback 中文",
  admin.includes("英文留空顯示中文"));
check("無殘留舊單欄 skills join 編輯",
  !admin.includes("g.skills.join"));

console.log(`\n${passed}/${passed + failed} 通過`);
process.exit(failed ? 1 : 0);
