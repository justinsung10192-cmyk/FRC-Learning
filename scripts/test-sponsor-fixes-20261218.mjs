// 2026-12-18 使用者截圖回報六點修正驗收（靜態斷言）：
// 1 感謝呈現重寫 2 贊助 logo 3 物資詳細清單 4 導師文案 5 移除機構演進 6 時間軸手機版面
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
const check = (name, ok) => { ok ? passed++ : failed++; console.log(`  ${ok ? "✓" : "✗"} ${name}`); };
const site = readFileSync(join(root, "src/pages/public/OfficialSite.tsx"), "utf8");
const legacy = readFileSync(join(root, "src/pages/public/legacy-sections.tsx"), "utf8");
const content = readFileSync(join(root, "src/lib/site-content.ts"), "utf8");

check("1 感謝呈現拿掉空泛分級", !legacy.includes("特別感謝") && !legacy.includes("感謝的呈現方式") && legacy.includes("我們如何表達感謝"));
check("1 具體致謝方式四項", ["感謝牆列名", "感謝狀與捐款證明", "賽季成果回報", "邀請參訪交流"].every((x) => legacy.includes(x)));
check("2 JONNESWAY 官方 logo 檔存在且為預設", existsSync(join(root, "public/sponsors/jonnesway.png")) && content.includes("/sponsors/jonnesway.png"));
check("2 青年局官方 logo 檔存在且為預設", existsSync(join(root, "public/sponsors/youth-bureau-kaohsiung.png")) && content.includes("/sponsors/youth-bureau-kaohsiung.png"));
check("2 logo 來源文件存在", existsSync(join(root, "docs/sponsor-logo-sources.md")));
check("2 舊內容自動補 logo（merge 升級）", content.includes("d?.logoData ? { ...s, logoData: d.logoData }"));
check("3 物資五分類皆有詳細品項", (content.match(/points: \[/g) || []).length >= 5 && content.includes("鋁擠型 2020") && content.includes("機器人運輸（貨車"));
check("3 分類可點開展開", site.includes("<details") && site.includes("點選分類，展開查看詳細品項清單"));
check("3 後台可編輯詳細清單", content.includes('points: "詳細品項（一行一項，含規格與用途）"'));
check("4 陪伴與指導改導師與技術諮詢", !content.includes('title: bi("陪伴與指導"') && content.includes("導師與技術諮詢") && site.includes("導師與技術諮詢"));
check("4 舊已發布文案自動升級", content.includes('w?.title?.zh === "陪伴與指導"'));
check("5 機構演進區塊已移除渲染", !site.includes('block="seasons.robot"') && !content.includes('id: "seasons.robot"'));
check("5 機構演進資料保留未刪", content.includes("robotSteps: ["));
check("6 時間軸不再 min-w 裁切", !site.includes("min-w-[30rem]") && site.includes("min-w-0 flex-1"));
check("6 背景大字手機縮小", site.includes("small className=\"right-0 top-2"));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
