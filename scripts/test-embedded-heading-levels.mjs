// 嵌入元件標題巢狀層級＋CMS 空標題防跳級測試（2026-12-16，WCAG 1.3.1/2.4.6）。
// 用法：node scripts/test-embedded-heading-levels.mjs
// 盤點結論：
// - certificate-card h2：LearnIndex 兩處巢狀於 h2 區段（主線區段/「我的
//   機器人」）同層巢狀為真缺口，改 headingLevel={3}；TrackIndex/
//   Leaderboard 為頁面同層區段，預設 h2 正確不動。
// - SimShell h3：TrackLessonPage 兩處巢狀於 h3「配套模擬器」之下為真
//   缺口，經 SimHeadingLevelContext 指定 h4；sim 驗收直屬 h2「驗收」
//   預設 h3 正確不動。SIM_COMPONENTS 唯一宿主即 TrackLessonPage。
// - OfficialSite CMS 自訂區塊：標題空時 SectionHeading 不渲染 h2，
//   卡片/FAQ h3 造成資料相依跳級（如其他區段隱藏時 h1→h3）；改空
//   標題時卡片/FAQ 升 h2、有標題維持 h3，className 不變。
// - 已正確未動：AdminExtras h2（TeachingAdmin PageHeader h1 下同層
//   分頁區段）；OfficialSite 其他 SectionHeading 標題皆有預設值或僅在
//   CMS 值非空時覆寫（t.*），不會被清空；news/photos 有 || 預設標題。
import { readFileSync } from "node:fs";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const cert = read("src/components/certificate-card.tsx");
const learn = read("src/pages/learn/LearnIndex.tsx");
const trackIdx = read("src/pages/learn/TrackIndex.tsx");
const leader = read("src/pages/Leaderboard.tsx");
const shared = read("src/components/track-sims/shared.tsx");
const lesson = read("src/pages/learn/TrackLessonPage.tsx");
const official = read("src/pages/public/OfficialSite.tsx");

console.log("\n== certificate-card 參數化（預設 h2、巢狀處 h3） ==");
check("CertificateCard headingLevel 預設 2", cert.includes("CertificateCard({ headingLevel = 2 }"));
check("TrackCertificateCard headingLevel 預設 2", cert.includes("headingLevel = 2 }: { track: TrackId; headingLevel?: 2 | 3 }"));
check("證書標題用 Heading 且 className 不變", (cert.match(/<Heading className="text-lg font-bold">/g) || []).length === 2);
check("證書卡無裸 h2 標題", !/<h2[\s>]/.test(cert));
check("LearnIndex 主線證書 h3", learn.includes("<TrackCertificateCard track={track} headingLevel={3} />"));
check("LearnIndex 課程證書 h3", learn.includes("<CertificateCard headingLevel={3} />"));
check("TrackIndex 維持預設 h2", trackIdx.includes("<TrackCertificateCard track={track} />"));
check("Leaderboard 維持預設 h2", leader.includes("<CertificateCard />") && !leader.includes("headingLevel"));

console.log("\n== SimShell 宿主層級（預設 h3、h3 宿主下 h4） ==");
check("SimHeadingLevelContext 預設 3", shared.includes("createContext<3 | 4>(3)"));
check("SimShell 依 context 選 h3/h4 且 className 不變", shared.includes('useContext(SimHeadingLevelContext) === 4 ? "h4" : "h3"') && shared.includes('<Heading className="text-base font-bold">'));
check("SimShell 無裸 h3 標題", !/<h3[\s>]/.test(shared));
check("renderSims 以 Provider 傳層級", lesson.includes("<SimHeadingLevelContext.Provider value={headingLevel}>"));
check("quiz 配套模擬器（h3 宿主）指定 h4", lesson.includes("配套模擬器（也要通過）</h3>") && lesson.includes("{renderSims(true, 4)}"));
check("非 gating 配套模擬器（h3 宿主）指定 h4", lesson.includes("配套模擬器（通過記錄進度）</h3>") && lesson.includes("{renderSims(false, 4)}"));
check("sim 驗收直屬 h2 維持預設 h3", lesson.includes('{lesson.acceptance === "sim" && renderSims(true)}'));
check("無其他 renderSims 呼叫漏指定層級", (lesson.match(/renderSims\(/g) || []).length === 3); // 3 處呼叫（定義為 renderSims =）

console.log("\n== OfficialSite CMS 空標題防跳級 ==");
check("空標題卡片/FAQ 升 h2、有標題 h3", official.includes('const CardHeading = pick(c.title, lang)?.trim() ? "h3" : "h2";'));
check("卡片標題用 CardHeading 且 className 不變", official.includes('<CardHeading className="mt-2 break-words font-black">{pick(card.title, lang)}</CardHeading>'));
check("FAQ 標題用 CardHeading 且 className 不變", official.includes('<CardHeading className="break-words font-black">{pick(f.q, lang)}</CardHeading>'));
check("自訂區塊無裸 h3 卡片/FAQ 標題", !official.includes('<h3 className="mt-2 break-words font-black">{pick(card.title') && !official.includes('<h3 className="break-words font-black">{pick(f.q'));
check("SectionHeading 空標題不渲染 h2（前提）", official.includes("{title?.trim() && <h2"));
check("news/photos 標題有預設值不會空", official.includes('pick(cms.texts.newsTitle, lang) || "最新消息"') && official.includes('pick(cms.texts.photosTitle, lang) || "照片牆"'));
check("t.* 標題僅 CMS 非空時覆寫", official.includes("if (v && pick(v, lang))"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
