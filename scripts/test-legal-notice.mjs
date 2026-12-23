// 法律文件守衛（2026-12-23 使用者指示：移除進站彈窗，法律文件
// 只放頁尾連結）：三份文件齊全、/legal 固定頁、官網與遊戲頁尾連結、
// App 不再掛彈窗、首頁建置中提示存在。
// 用法：node scripts/test-legal-notice.mjs
import { readFileSync } from "node:fs";
import {
  LEGAL_DOCUMENTS,
  LEGAL_VERSION,
} from "../src/lib/legal-documents.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

check("三份文件齊全", LEGAL_DOCUMENTS.map((d) => d.id).join(",") === "terms,privacy,disclaimer");
check("版本存在", !!LEGAL_VERSION);
for (const d of LEGAL_DOCUMENTS) {
  check(`${d.title} 有章節內容`, d.sections.length >= 5
    && d.sections.every((s) => s.heading && s.paragraphs.length > 0));
}
const allText = LEGAL_DOCUMENTS.flatMap((d) => d.sections.flatMap((s) => s.paragraphs)).join("\n");
for (const kw of ["加入金鑰", "校內伺服器", "Discord", "Judge0", "localStorage",
  "非 FIRST", "官方手冊", "加工課程僅教原理", "frc7526@gmail.com"]) {
  check(`內容涵蓋「${kw}」`, allText.includes(kw));
}

const notice = read("src/components/LegalNotice.tsx");
check("彈窗元件已移除，只剩文件內文元件",
  notice.includes("LegalDocumentBody") && !notice.includes("我已閱讀並同意")
  && !notice.includes('role="dialog"'));

const app = read("src/App.tsx");
check("App 不再掛進站彈窗", !app.includes("<LegalNotice />")
  && !app.includes('from "@/components/LegalNotice"'));
check("/legal 路由存在", app.includes('path="/legal"'));

const official = read("src/pages/public/OfficialSite.tsx");
for (const anchor of ["/legal#terms", "/legal#privacy", "/legal#disclaimer"]) {
  check(`官網頁尾連結 ${anchor}`, official.includes(anchor));
}
check("首頁建置中提示（雙語、CMS 可編輯）",
  official.includes("本站尚在建置中，部分資料尚不齊全請見諒")
  && official.includes("under construction")
  && official.includes("constructionNotice"));
const siteContent = read("src/lib/site-content.ts");
check("CMS 後台有建置中提示欄位與預設文案",
  siteContent.includes('key: "constructionNotice"')
  && siteContent.includes("本站尚在建置中，部分資料尚不齊全請見諒"));

const game = read("src/pages/public/GamePage.tsx");
check("遊戲頁尾法律連結", game.includes("/legal#terms") && game.includes("/legal#disclaimer"));
check("隱私靜態頁已更新版本", read("public/privacy.html").includes(LEGAL_VERSION));
check("sitemap 含 /legal", read("public/sitemap.xml").includes("/legal</loc>"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
