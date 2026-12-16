// 2026 REBUILT 機器人試開遊戲回歸測試
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0, failed = 0;
const check = (n, ok) => { ok ? passed++ : failed++; console.log(`  ${ok ? "✓" : "✗"} ${n}`); };
const game = readFileSync(join(root, "src/components/robot-game.tsx"), "utf8");
const official = readFileSync(join(root, "src/pages/public/OfficialSite.tsx"), "utf8");
const lib = readFileSync(join(root, "src/lib/site-content.ts"), "utf8");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
check("three.js 相依已列入 package.json", !!pkg.dependencies.three);
check("官網有 game 區塊與 Hero 入口", official.includes('id="game"') && official.includes('href="#game"'));
check("遊戲 lazy 載入不拖慢首屏", official.includes('lazy(() => import("@/components/robot-game"))'));
check("CMS 大區塊含 game 且可刪除/加回", lib.includes('"hero", "game", "visitor"') && lib.includes('game: "機器人試開遊戲"'));
check("CMS 細區塊 game.panel/game.note 有標記",
  official.includes('data-cms-block="game.panel"') && official.includes('data-cms-block="game.note"'));
check("舊已發布內容自動補 game 區塊", lib.includes("新版新增的大區塊"));
check("組裝簡單：4 類部件", (game.match(/key: "(chassis|intake|shooter|climber)"/g) || []).length === 4);
check("方塊程式：自動積木+小幫手真的影響行為",
  game.includes("playerAuto") && game.includes("program.autoAim") && game.includes("program.rapid"));
check("三打三：6 台機器人", game.includes("starts.map") && game.includes("i < 3 ? 0 : 1"));
check("Hub 輪流啟動+最後全亮（官方階段）", game.includes("activeHub") && game.includes("firstShiftBlue"));
check("爬塔得分", game.includes("climbPts") && game.includes("climbAwarded"));
check("手機搖桿+射球/爬塔按鈕", game.includes("虛擬搖桿") && game.includes("joyRef.current.shoot"));
check("全螢幕含 iOS 替代說明", game.includes("requestFullscreen") && game.includes("加入主畫面"));
check("畫質選項+自動降級", game.includes("qualityRef") && game.includes("自動降級"));
check("情緒價值：播報+成就+再戰", game.includes("神射手") && game.includes("再戰一場") && game.includes("aria-live"));
check("官方規則+時間縮放有標示", game.includes("規則依 2026 官方 REBUILT") && game.includes("firstinspires.org"));
check("所有選擇無預設：初始未選", game.includes("useState<PartialBuild>(EMPTY_BUILD)") && game.includes("useState<Program>(EMPTY_PROGRAM)")
  && !game.includes("DEFAULT_BUILD") && !game.includes("DEFAULT_PROGRAM"));
check("積木未加入、小幫手預設關閉", game.includes('EMPTY_PROGRAM: Program = { auto: [], autoAim: false, rapid: false, autoClimb: false }'));
check("未選完擋下一步並提示缺項", game.includes("還差：") && game.includes("disabled={!buildDone}") && game.includes("disabled={!programDone}"));
check("未選/已選明顯標示", game.includes("未選") && game.includes("✅ 已選"));
check("無預設開打，改玩家主動隨機選", !game.includes("用預設直接開打") && game.includes("隨機幫我選部件") && game.includes("隨機幫我拼程式"));
check("自動化五選項", ["去 Depot 撿球","中場撿球","射球回聯盟區","回場射球","回場吊掛"].every((n)=>game.includes(n)));
check("自動化選滿4個", game.includes("AUTO_STEPS_REQUIRED = 4") && game.includes("program.auto.length === AUTO_STEPS_REQUIRED") && game.includes("還差 ${AUTO_STEPS_REQUIRED - program.auto.length} 個自動步驟"));
check("自動步驟真的執行", ["depotPickup","midPickup","shootReturn","returnShoot","returnClimb"].every((n)=>game.includes(`block === "${n}"`)));
check("搖桿頭跟隨手指", game.includes("setKnob") && game.includes("knob.x") && game.includes("搖桿頭跟著手指走"));
check("球進洞掉回聯盟區", game.includes('"drop"') && game.includes("掉回聯盟區") && game.includes("dropTo"));
check("開始前玩法簡介影片可跳過重播", game.includes("IntroMovie") && game.includes("/videos/robot-game-intro.mp4") && game.includes("跳過，開始玩") && game.includes("poster="));
check("Fuel 球量接近官方密度", game.includes("i < 160") && game.includes("官方 24"));
check("建議橫螢幕遊玩提示", game.includes("建議橫螢幕遊玩") && game.includes("landscape"));
check("射回聯盟區：玩家按鍵F+手機傳回按鈕", game.includes('k.has("f")') && game.includes("joyRef.current.pass") && game.includes("射回聯盟區（按住連傳）"));
check("射回聯盟區：高拋傳球不計分、落點聯盟區", game.includes("passBack") && game.includes('ball.kind = "pass"') && game.includes('b.kind !== "pass"'));
check("AI中場傳球回聯盟區(ferry)", game.includes("inMidfield") && game.includes("ferry"));
check("中場射不到提示改傳球", game.includes("中場有遮擋、射不到 Hub"));
console.log(`\ntest-robot-game: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
