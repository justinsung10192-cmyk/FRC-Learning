// 法律文件彈窗守衛（2026-12-16）：三份文件齊全、版本記憶、
// /legal 固定頁與頁尾連結、官網與遊戲都涵蓋彈窗。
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
for (const kw of ["加入金鑰", "Google Drive", "Discord", "Judge0", "localStorage",
  "非 FIRST", "官方手冊", "加工課程僅教原理", "frc7526@gmail.com"]) {
  check(`內容涵蓋「${kw}」`, allText.includes(kw));
}

const notice = read("src/components/LegalNotice.tsx");
check("每次進入都彈、不記住同意跳過", !notice.includes("localStorage") && notice.includes("每次進入都彈"));
check("同次瀏覽切頁不重複彈", notice.includes("shownRef"));
check("法律頁本身不彈", notice.includes('pathname === "/legal"'));
check("彈窗有同意按鈕與文件切換（radiogroup 單選群）", notice.includes("我已閱讀並同意") && notice.includes('role="radiogroup" aria-label="法律文件"'));

const app = read("src/App.tsx");
check("App 全站掛彈窗（官網+遊戲+登入區）", app.includes("<LegalNotice />"));
check("/legal 路由存在", app.includes('path="/legal"'));

const official = read("src/pages/public/OfficialSite.tsx");
for (const anchor of ["/legal#terms", "/legal#privacy", "/legal#disclaimer"]) {
  check(`官網頁尾連結 ${anchor}`, official.includes(anchor));
}
const game = read("src/pages/public/GamePage.tsx");
check("遊戲頁尾法律連結", game.includes("/legal#terms") && game.includes("/legal#disclaimer"));
check("隱私靜態頁已更新版本", read("public/privacy.html").includes(LEGAL_VERSION));
check("sitemap 含 /legal", read("public/sitemap.xml").includes("/legal</loc>"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
