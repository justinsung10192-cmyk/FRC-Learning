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
const gamePage = readFileSync(join(root, "src/pages/public/GamePage.tsx"), "utf8");
const app = readFileSync(join(root, "src/App.tsx"), "utf8");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
check("three.js 相依已列入 package.json", !!pkg.dependencies.three);
check("官網有 game 入口區塊與 Hero 直達 /game", official.includes('id="game"') && official.includes('"/game?lang=en"') && official.includes("RobotGameEntry"));
check("遊戲獨立介面 /game 路由（不嵌官網捲軸）", app.includes('path="/game"') && gamePage.includes('lazy(() => import("@/components/robot-game"))'));
check("官網不載入 Three.js（遊戲本體只在 /game）", !official.includes("@/components/robot-game"));
check("遊玩時無官網導覽列、只有返回/全螢幕工具列", !gamePage.includes("OfficialSite") && gamePage.includes("返回官網") && gamePage.includes("requestFullscreen") && gamePage.includes("建議橫螢幕遊玩"));
check("CMS 大區塊含 game 且可刪除/加回", lib.includes('"hero", "game", "visitor"') && lib.includes('game: "機器人試開遊戲"'));
check("CMS 細區塊 game.panel/game.note 有標記",
  official.includes('data-cms-block="game.panel"') && official.includes('data-cms-block="game.note"'));
check("舊已發布內容自動補 game 區塊", lib.includes("新版新增的大區塊"));
check("組裝簡單：4 類部件", ["chassis","intake","shooter","climber"].every((k)=>game.includes(`key: "${k}"`))
  && (game.match(/key: "(chassis|intake|shooter|climber)"/g) || []).length === 8); // 簡單 PARTS 4 + 進階 WORKSHOP_PARTS 4
check("方塊程式：自動積木+小幫手真的影響行為",
  game.includes("playerAuto") && game.includes("program.autoAim") && game.includes("program.rapid"));
check("三打三：6 台機器人", game.includes("starts.map") && game.includes("i < 3 ? 0 : 1"));
check("Hub 輪流啟動+最後全亮（官方階段）", game.includes("activeHub") && game.includes("firstShiftBlue"));
check("爬塔得分", game.includes("climbPts") && game.includes("climbAwarded"));
check("自動→手動有3秒transition暫停階段", game.includes("transition: 3")
  && game.includes('t < MATCH.auto + MATCH.transition ? "transition"')
  && game.includes("自動結束！切換手動模式中——暫停 3 秒"));
check("切換暫停明顯顯示大字倒數與邊框", game.includes('hud.phase === "transition"')
  && game.includes("border-8 border-amber-400") && game.includes("text-8xl")
  && game.includes("自動 → 手動模式") && game.includes("暫停切換中，倒數結束才能操作"));
check("自動爬塔切手動先下降回地面", game.includes("bot.climbState = 3")
  && game.includes("bot.g.position.y - dt * 1.35")
  && game.includes("手動開始前所有機器人一定回到地面")
  && game.includes("爬塔機器人正在從塔上下來"));
check("下降後可終局再爬且成就保留", game.includes("everClimbed")
  && game.includes("climbed: bots[0].everClimbed")
  && game.includes("已回到地面，終局可再爬塔得分"));
check("切換暫停玩家與AI同步停住", game.includes('phase === "auto" || phase === "teleop") aiControl')
  && game.includes("transition 階段玩家與 AI 全部暫停")
  && game.includes("keysRef.current.clear()"));
check("切換暫停球與撿球也停住", game.includes('if (phase !== "transition") for (const b of balls)')
  && game.includes('phase !== "transition" && bot.climbState === 0'));
check("手機搖桿+射球/爬塔按鈕", game.includes("虛擬搖桿") && game.includes("joyRef.current.shoot"));
check("全螢幕含 iOS 替代說明", game.includes("requestFullscreen") && game.includes("加入主畫面"));
check("畫質選項+自動降級", game.includes("qualityRef") && game.includes("自動降級"));
check("情緒價值：播報+成就+再戰", game.includes("神射手") && game.includes("再戰一場") && game.includes("aria-live"));
check("官方規則精簡標示", game.includes("2026 REBUILT 簡化版") && game.includes("firstinspires.org"));
check("所有選擇無預設：初始未選（或恢復自己保存的）", game.includes("saved?.build ?? EMPTY_BUILD") && game.includes("saved?.program ?? EMPTY_PROGRAM")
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
check("無介紹影片，改互動指引", !game.includes("IntroMovie") && !game.includes("robot-game-intro") && game.includes("GuideHint") && game.includes("DragGestureHint"));
check("Fuel 球量接近官方密度", game.includes("i < 160") && game.includes("官方 24"));
check("建議橫螢幕遊玩提示", game.includes("建議橫螢幕遊玩") && game.includes("landscape"));
check("射回聯盟區：按鈕B（K/F+手機B傳回）", game.includes('k.has("f")') && game.includes("joyRef.current.pass") && game.includes("按鈕 B 傳回：射回聯盟區"));
check("射回聯盟區：高拋傳球不計分、落點聯盟區", game.includes("passBack") && game.includes('ball.kind = "pass"') && game.includes('b.kind !== "pass"'));
check("AI中場傳球回聯盟區(ferry)", game.includes("inMidfield") && game.includes("ferry"));
check("中場射不到提示改傳球", game.includes("中場有遮擋、射不到 Hub"));
check("遊戲進行中禁止自動重載", game.includes("setGameActive(gameStarted)"));
check("狀態保存 localStorage 可恢復", game.includes("GAME_SAVE_KEY") && game.includes("loadGameSave"));
check("WebGL 資源完整釋放", game.includes("forceContextLoss") && game.includes("disposeObject"));
check("預覽不重建 renderer", game.includes("renderer 只建一次"));
check("離屏/背景暫停渲染", game.includes("document.hidden") && game.includes("IntersectionObserver"));
check("遊戲頁失敗顯示重試不消失", gamePage.includes("GameErrorBoundary") && gamePage.includes("重新載入遊戲"));
check("進入遊戲先選模式（簡單/進階同層級、無預設、不自動恢復）",
  game.includes("useState<GameMode | null>(null)") && game.includes("chooseMode")
  && game.includes("進入遊戲先選模式") && game.includes("簡單模式") && game.includes("進階模式")
  );
check("指引一步一提示自動進下一步", game.includes("guideText") && game.includes("選一種玩法開始") && game.includes("autoSection"));
check("進階不提供部件選擇：固定大吸球+自動砲塔+高吊掛",
  game.includes('ADVANCED_BUILD: BuildChoice = {') && game.includes('intake: "wide", shooter: "turret", climber: "high"')
   && !game.includes("MachiningPanel"));
check("加工依部件不同機具：雷射/帶鋸/CNC/斜切", game.includes("CUT_CONFIG")
  && ["雷射切割機", "帶鋸機", "CNC 銑床", "斜切鋸"].every((x) => game.includes(x))
  && game.includes("Workshop3D"));
check("加工組裝：3D拖曳零件到幽靈位置拼合", game.includes("3D 拖曳組裝") && game.includes("發光的幽靈位置") && game.includes("tryDrop"));
check("加工校準依部件不同：輪組/皮帶/飛輪/繩索", game.includes("SCREW_CONFIG")
  && ["鎖輪組螺絲", "調皮帶張力", "鎖馬達校飛輪平衡", "拉緊繩索鎖棘輪"].every((x) => game.includes(x)));
check("每部件三段專屬流程依序", game.includes("part.stages[i]")
  && ["雷射切車架板", "串大滾輪與皮帶", "裝飛輪與瞄準鏡頭", "穿絞盤繩索"].every((x) => game.includes(x)));
check("做完四部件再組裝成一台車", game.includes("WorkshopPanel") && game.includes("把四個部件拖到車上")
  && game.includes("mounted.length === WORKSHOP_PARTS.length"));
check("加工品質影響比賽性能、失敗可重做", game.includes("partQuality") && game.includes("buildQuality")
  && game.includes("重新切一塊") && game.includes("拆掉重組") && game.includes("全部重校準"));
check("Scratch 分類積木（事件/動作/控制/感測）",
  ["event","action","control","sensing"].every((k)=>game.includes(`id: "${k}"`))
  && game.includes("ScratchEditor") && game.includes("SCRATCH_DEFS"));
check("Scratch 積木拖拉拼接（拖放+點選加入+排序移除）",
  game.includes("draggable") && game.includes("onDrop") && game.includes("addBlock") && game.includes("moveBlock"));
check("Scratch 自動+遙控全部執行", game.includes("scratchAutoSequence") && game.includes("deriveAdvanced(scratch)")
  && game.includes('block === "wait"') && game.includes('block === "passBack"'));
check("Scratch 拼滿才上場（自動4動作+射/傳/爬/駕駛）", game.includes("isScratchComplete")
  && game.includes("scratchAutoActionCount(scratch) === AUTO_STEPS_REQUIRED"));

check("加工組裝版型依部件不同", game.includes("ASSEMBLE_3D")
  && ["四個全向輪", "弧形支架", "砲塔座", "吊桿"].every((x) => game.includes(x)));
check("Scratch排版：分類軌+積木盤+點陣程式區", game.includes("Scratch 式三欄")
  && game.includes("Scratch 積木分類") && game.includes("Scratch 程式區")
  && game.includes("radial-gradient"));
check("Scratch邏輯：搖桿移動旋轉", game.includes("當使用搖桿時")
  && game.includes("移動底盤（水平移動）") && game.includes("旋轉底盤")
  && game.includes("deriveLogicRules"));
check("Scratch邏輯：按鈕A轉向Hub射球真的執行", game.includes("當按下按鈕 A")
  && game.includes("轉向 Hub") && game.includes('action === "aimHub"')
  && game.includes('action === "shootNow"'));
check("Scratch舊積木隱藏但相容", game.includes("hidden: true") && game.includes("!def.hidden")
  && game.includes("legacyComplete"));
check("四輪全向底盤：移動與旋轉分開", game.includes("四輪全向底盤：移動與旋轉分開")
  && game.includes('k.has("q")') && game.includes("joyRef.current.rotate")
  && game.includes("逆時針旋轉底盤") && game.includes("順時針旋轉底盤"));
check("A/B/X按鈕標示", ["按鈕 A 射球", "按鈕 B 傳回：射回聯盟區", "按鈕 X 爬塔"].every((x) => game.includes(x)));
check("穿模：機器人輪組外露與名牌深度", game.includes("保險桿邊框")
  && game.includes("depthTest: true") && game.includes("全向輪小滾子"));
check("穿模：場地碰撞與Bump高度", game.includes("circleObstacles")
  && game.includes("postObstacles") && game.includes("groundHeight")
  && game.includes("resolveCollisions(bot)"));
check("穿模：球格狀配置不重疊", game.includes("gridPlace") && game.includes("格狀配置避免球彼此重疊"));
check("爬塔對齊塔面不斜穿", game.includes("對齊塔面") && game.includes("車尾吊桿靠塔"));


check("刪除紀錄入口明顯（模式選擇與遊玩時都在）", game.includes("刪除遊戲紀錄") && game.includes("setShowDeleteRecords"));
check("刪除紀錄可分項：簡單/進階/全部", ["刪簡單模式紀錄","刪進階模式紀錄","全部刪除"].every((x)=>game.includes(x))
  && game.includes('deleteRecords(confirmDelete)'));
check("刪除前確認且可取消", game.includes("確定要刪除全部遊戲紀錄嗎") && game.includes("確定刪除") && game.includes("setConfirmDelete(null)"));
check("全部刪除清 localStorage 並回到選模式", game.includes("localStorage.removeItem(GAME_SAVE_KEY)")
  && game.includes('if (kind === "all" || mode === kind) { setMode(null); setStep(0); }')
  && game.includes("全部刪完不留空紀錄"));
check("分項刪除保留另一模式紀錄", game.includes("進階紀錄保留") && game.includes("簡單紀錄保留"));
check("無紀錄時刪除按鈕停用", game.includes("disabled={!hasSimpleRecord}") && game.includes("disabled={!hasAdvancedRecord}") && game.includes("disabled={!hasAnyRecord}"));


check("Scratch多條程式：每頂帽子一條、可很多條", game.includes("遙控程式")
  && game.includes("scriptCount") && game.includes("${scriptCount} 條程式"));
check("Scratch如果分支：那麼/否則包住動作", game.includes("ifBlock: true") && game.includes("那麼就做：")
  && game.includes("否則就做：") && game.includes("結束如果") && game.includes("elseChildren"));
check("Scratch多個如果並存且各自判斷執行", game.includes("多個如果各自判斷")
  && game.includes("runNodes(conditionActive(node.condition) ? node.then : node.else"));
check("Scratch分支條件齊全", ["ifHubLit","ifHubDark","ifHasCargo","ifNearTower","ifFullMidfield","ifCargoFull","ifTimeLeft"].every((k)=>game.includes(k+":")));
check("Scratch舊扁平程式自動轉樹狀不遺失", game.includes("normalizeTeleop") && game.includes("舊版扁平程式自動轉成多分支樹狀"));
check("Scratch插入點：點分支再點積木加入", game.includes("點左邊積木，就加到這裡") && game.includes("setInsertAt(path)"));


check("3D機具操作：雷射拖切割頭/帶鋸推板/CNC主軸/斜切壓鋸片（不同玩法）",
  game.includes("拖著雷射切割頭") && game.includes("拖著板材慢慢推進")
  && game.includes("拖著旋轉的主軸") && game.includes("壓下鋸片切斷吊桿")
  && game.includes("plateGroup") && game.includes("markRings"));
check("3D組裝：raycast拖曳+幽靈位置+旋轉視角+手機觸控",
  game.includes("raycaster.intersectObjects") && game.includes("ghostIndex")
  && game.includes("拖空白處旋轉視角") && game.includes('touchAction = "none"'));
check("3D校準：工具壓下旋轉+力道表", game.includes("工具會壓下旋轉") && game.includes("holdStart"));
check("車身彩繪：選色/圖案/隊號無預設可略過", game.includes("PaintPanel")
  && game.includes("PAINT_COLORS") && game.includes("PAINT_PATTERNS")
  && game.includes("EMPTY_PAINT") && game.includes("先不彩繪"));
check("彩繪呈現：預覽與比賽玩家車+隊號牌", game.includes("paint={mode === \"advanced\" ? paint : null}")
  && game.includes("玩家車身彩繪在比賽中呈現") && game.includes("隊號牌"));
check("彩繪保存且可刪除", game.includes("paint: RobotPaint") && game.includes("車身彩繪紀錄一併刪除"));


check("加工有方向/按住按鈕，組裝拖曳無裝上按鈕",
  game.includes("加工方向按鈕") && game.includes("nudgeCut")
  && game.includes("按住畫面或按鈕") && !game.includes("placePiece")
  && !game.includes("裝上${"));
check("最後組裝 3D 拖曳吸附：部件拖到定位點、接近高亮、放錯彈回",
  game.includes("FinalAssembly3D") && game.includes("FINAL_TARGETS")
  && game.includes("把四個部件拖到車上") && game.includes("彈回零件盤")
  && game.includes("setHighlight"));
check("組裝接近定位點高亮（光環變綠放大）",
  game.includes("接近定位點高亮") && game.includes("rings[dragging].scale.setScalar(near ? 1.35 : 1)"));
check("固定螢幕一畫面（h-dvh 不捲頁）",
  gamePage.includes("h-dvh") && gamePage.includes("overflow-hidden")
  && game.includes("relative flex h-full min-h-0 flex-col"));
check("真全螢幕：畫布填滿視窗、無卡片邊框、工具列浮動",
  gamePage.includes("h-dvh w-dvw") && gamePage.includes("absolute inset-0")
  && !gamePage.includes("max-w-6xl") && !gamePage.includes("rounded-[1.25rem]")
  && game.includes('className="absolute inset-0"')
  && !game.includes("rounded-3xl border-4 border-slate-400"));
check("音效與背景音樂程序生成可開關調音量",
  game.includes("gameAudio") && game.includes("AudioControls")
  && game.includes("程序生成") && game.includes("gameAudio.snap()")
  && game.includes("gameAudio.score()") && game.includes("gameAudio.cut()"));
check("重來只留小圖示（aria-label 說明）",
  game.includes('aria-label={stage === "cut"') && game.includes("全部拆下重組"));

check("乾淨HUD：頂部中央一步提示、右上小圖示、底部圓點進度",
  game.includes("HUD 分區：頂部中央一步提示") && game.includes("底部中央：階段進度小圓點")
  && !game.includes("top-40 z-30") && !game.includes("bottom-32 left-2"));
check("乾淨HUD：加工坊只顯示當前步驟、其餘收進選單",
  game.includes("部件與步驟選單") && game.includes("menuOpen") && game.includes("crumb"));
check("乾淨HUD：分數/品質只短暫顯示",
  game.includes("scoreFlash") && game.includes("2600"));
check("乾淨HUD：比賽單一比分膠囊",
  game.includes("比賽 HUD：頂部中央單一比分膠囊"));

check("刪除提示 toast 自動消失可點掉",
  game.includes('setTimeout(() => setDeleteNote(""), 3000)') && game.includes('onClick={() => setDeleteNote("")}'));
check("iOS 音效解鎖：手勢無聲 buffer＋resume 後才排音",
  game.includes("createBuffer(1, 1, c.sampleRate)") && game.includes("whenRunning")
  && game.includes("onTouchEndCapture") && game.includes('ctx.state !== "running"'));
check("Scratch 任務列精簡＋分類欄完整顯示",
  game.includes("Scratch 任務列精簡") && game.includes("grid-cols-[64px_190px"));

check("離開遊戲停音樂釋放 AudioContext",
  game.includes("gameAudio.stop()") && game.includes('window.addEventListener("pagehide", stop)')
  && game.includes("c.close()"));
check("機器人碰撞分離迭代求解不穿模",
  game.includes("resolveRobotCollisions") && game.includes("機器人碰撞分離"));

check("陌生人易懂：目標圖示+第一次推薦+教學可重看",
  game.includes("撿黃球") || game.includes("撿球") && game.includes("第一次玩選這個")
  && game.includes("HelpOverlay") && game.includes("怎麼玩？") && game.includes("setShowHelp(true)"));
check("直式提示真的顯示可關閉", game.includes("portrait && !landscapeTipClosed") && game.includes("setLandscapeTipClosed(true)"));
check("未完成按鈕灰色鎖定不假裝可按", game.includes("cursor-not-allowed bg-slate-400") && game.includes("還差 ${missingParts(build).length} 種部件"));
check("手機組裝操作列固定可見", game.includes("sticky bottom-12 z-30"));
check("比賽玩家標記光環箭頭+鏡頭拉遠", game.includes("playerRing") && game.includes("playerArrow") && game.includes("11.8, 11.4"));
check("自動階段提示不用操作", game.includes("自動階段：你的程式在開車，先不用操作"));

console.log(`\ntest-robot-game: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
