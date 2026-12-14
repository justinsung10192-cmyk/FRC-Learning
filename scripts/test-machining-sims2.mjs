// 加工模擬器第二批判定邏輯測試（2026-12-14）：machining-sim-logic2.ts 純函式。
// 用法：node scripts/test-machining-sims2.mjs
import {
  MACHINING_SIM2_IDS,
  actualCuttingSpeed,
  blankAllowanceOk,
  choiceQuizResult,
  counterboreFit,
  countersinkFit,
  gaugeAdequate,
  heightGaugeAligned,
  heightGaugeReading,
  inspectionResult,
  latheCutResult,
  millingFeedRate,
  millingResult,
  nestingLayout,
  precedenceResult,
  sawHandDistanceOk,
  sequenceResult,
  setSelectionResult,
  theoreticalRaUm,
  toleranceJudge,
  wrenchFitResult,
} from "../src/components/track-sims/machining-sim-logic2.ts";

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

console.log("\n== simId 清單 ==");
{
  check("新增 9 個 simId 且不重複", MACHINING_SIM2_IDS.length === 9 && new Set(MACHINING_SIM2_IDS).size === 9);
}

console.log("\n== 通用判定（選擇/集合/順序/先後約束） ==");
{
  const quiz = choiceQuizResult({ a: "1", b: "2" }, { a: "1", b: "3" });
  check("選擇題一對一錯不過", !quiz.passed && quiz.correct === 1 && quiz.perItem.a && !quiz.perItem.b);
  check("選擇題全對通過", choiceQuizResult({ a: "1" }, { a: "1" }).passed);
  check("未作答不過", !choiceQuizResult({}, { a: "1" }).passed);

  const ppe = setSelectionResult(["goggles", "gloves"], ["goggles", "clamp"]);
  check("PPE 多選少選都不過", !ppe.passed && ppe.missing.includes("clamp") && ppe.extra.includes("gloves"));
  check("PPE 集合完全相同通過（順序無關）", setSelectionResult(["clamp", "goggles"], ["goggles", "clamp"]).passed);

  const seq = sequenceResult(["estop", "call", "wait-stop"], ["estop", "wait-stop", "call"]);
  check("緊急順序錯位不過", !seq.passed && seq.correctPositions === 1);
  check("緊急順序正確通過", sequenceResult(["a", "b"], ["a", "b"]).passed);

  const steps = ["read", "plan", "cut", "datum", "drill"];
  const constraints = [["read", "plan"], ["plan", "cut"], ["cut", "datum"], ["datum", "drill"]];
  check("工序先後正確通過", precedenceResult(steps, constraints, steps).passed);
  const bad = precedenceResult(["read", "cut", "plan", "datum", "drill"], constraints, steps);
  check("工序先後錯誤被抓", !bad.passed && bad.violations.length >= 1);
  check("工序缺步驟被抓", !precedenceResult(["read", "plan"], constraints, steps).passed);
}

console.log("\n== 手工具扳手配對 ==");
{
  check("M6 對邊 10 用 10mm 扳手完全咬合", wrenchFitResult(10, 10).passed);
  check("8mm 扳手套不進 M6", wrenchFitResult(10, 8).status === "too-small");
  check("13mm 扳手太鬆會滑牙", wrenchFitResult(10, 13).status === "too-loose");
}

console.log("\n== 公差判定與量具選用 ==");
{
  check("40±0.1 量得 40.12 不合格", !toleranceJudge(40.12, 40, 0.1, 0.1).passed);
  check("邊界值 40.10 合格（含邊界）", toleranceJudge(40.1, 40, 0.1, 0.1).passed);
  check("雙負偏差 Ø12 −0.01/−0.03 量得 11.98 合格", toleranceJudge(11.98, 12, -0.01, 0.03).passed);
  check("雙負偏差量得 12.00 不合格（超上限 11.99）", !toleranceJudge(12.0, 12, -0.01, 0.03).passed);
  check("+0.02/0 量得 22.02 邊界合格", toleranceJudge(22.02, 22, 0.02, 0).passed);
  check("NaN 不合格", !toleranceJudge(NaN, 40, 0.1, 0.1).passed);

  check("帶寬 1.0 卡尺 0.02 足夠", gaugeAdequate(0.02, 1.0));
  check("帶寬 1.0 鋼尺 0.5 不足", !gaugeAdequate(0.5, 1.0));
  check("帶寬 0.1 千分尺 0.01 剛好足夠", gaugeAdequate(0.01, 0.1));
  check("帶寬 0.04 千分尺 0.01 不足、數位千分尺 0.001 足夠",
    !gaugeAdequate(0.01, 0.04) && gaugeAdequate(0.001, 0.04));

  const items = [
    { id: "a", measuredMm: 80.06, nominalMm: 80, plusMm: 0.1, minusMm: 0.1 },
    { id: "b", measuredMm: 56.14, nominalMm: 56, plusMm: 0.1, minusMm: 0.1 },
  ];
  check("品檢判定全對通過", inspectionResult(items, { a: true, b: false }).passed);
  check("品檢判定錯一項不過", !inspectionResult(items, { a: true, b: true }).passed);
  check("品檢未判定不過", !inspectionResult(items, { a: true }).passed);

  check("高度規 38＋32格×0.02 = 38.64", near(heightGaugeReading(38, 32), 38.64));
  check("高度規 0.05 分度 20＋7格 = 20.35", near(heightGaugeReading(20, 7, 0.05), 20.35));
  check("劃線爪對齊容差 ±0.04", heightGaugeAligned(38.66, 38.64) && !heightGaugeAligned(38.75, 38.64));
}

console.log("\n== 沉孔沉頭（ISO 4762/DIN 974/ISO 10642） ==");
{
  // M5 圓柱頭 Ø8.5×5.0，DIN 974 沉孔 Ø10×5.4
  const ok = counterboreFit(8.5, 5.0, 10, 5.4);
  check("M5 沉孔 Ø10×5.4 齊平通過", ok.passed && ok.status === "flush-ok");
  check("沉孔 Ø8 頭放不進", counterboreFit(8.5, 5.0, 8, 5.4).status === "head-wont-fit");
  check("沉孔深 4.0 頭凸出", counterboreFit(8.5, 5.0, 10, 4.0).status === "head-proud");
  check("沉孔深 7.0 沉太深", counterboreFit(8.5, 5.0, 10, 7.0).status === "too-deep");
  check("沉孔深剛好 5.0 齊平通過", counterboreFit(8.5, 5.0, 9.5, 5.0).passed);

  // M5 沉頭 90° 理論頭徑 Ø11.2
  check("90° 沉頭 Ø11.2 齊平通過", countersinkFit(90, 11.2, 90, 11.2).passed);
  check("82° 英制刀角度不符", countersinkFit(90, 11.2, 82, 11.2).status === "angle-mismatch");
  check("沉頭 Ø10 頭凸出", countersinkFit(90, 11.2, 90, 10).status === "head-proud");
  check("沉頭 Ø13 過大沉陷", countersinkFit(90, 11.2, 90, 13).status === "too-large");
}

console.log("\n== 板材排版與下料 ==");
{
  // 300×200 切毛坯 120×80、切縫 1.5：橫式 2×2=4 件，直式 3×1=3 件
  const landscape = nestingLayout(300, 200, 120, 80, 1.5, false);
  const portrait = nestingLayout(300, 200, 120, 80, 1.5, true);
  check("橫式排版 4 件", landscape.count === 4 && landscape.cols === 2 && landscape.rows === 2);
  check("直式排版 3 件（較差）", portrait.count === 3);
  check("利用率 64%", near(landscape.utilizationPct, 64, 1e-9));
  check("餘料面積正確", near(landscape.wasteAreaMm2, 300 * 200 - 4 * 120 * 80));
  check("毛坯比板大 0 件", nestingLayout(100, 100, 120, 80, 1.5, false).count === 0);
  check("切縫吃掉一件的邊界", nestingLayout(241, 80, 120, 80, 1.5, false).count === 1);

  check("餘量 0 太少", blankAllowanceOk(0).status === "too-little");
  check("餘量 0.5–1 正確", blankAllowanceOk(0.5).passed && blankAllowanceOk(1).passed);
  check("餘量 2 太多", blankAllowanceOk(2).status === "too-much");
  check("手距鋸齒 50mm 剛好、30mm 太近", sawHandDistanceOk(50) && !sawHandDistanceOk(30));
}

console.log("\n== 車床（Vc 公式與理論 Ra） ==");
{
  // Ra = f²/(32r)：f=0.2、r=0.8 → 1.5625 µm
  check("理論 Ra f=0.2 r=0.8 ≈ 1.56 µm", near(theoreticalRaUm(0.2, 0.8), 1.5625, 1e-9));
  check("進給減半 Ra 變 1/4", near(theoreticalRaUm(0.1, 0.4), theoreticalRaUm(0.2, 0.4) / 4, 1e-9));
  // Vc = πDn/1000：D=30、n=2122 → ≈200 m/min
  check("實際 Vc 反算", near(actualCuttingSpeed(30, 2122), 200, 0.5));

  const good = latheCutResult({
    diameterMm: 30, rpm: 2100, feedMmRev: 0.1, depthMm: 1,
    noseRadiusMm: 0.4, refVcMMin: 200, targetRaUm: 1.6,
  });
  check("鋁 Ø30 2100rpm f0.1 ap1 通過", good.passed, `Vc=${good.vcMMin.toFixed(0)} Ra=${good.raUm.toFixed(2)}`);
  check("建議轉速 ≈2122 rpm", near(good.recommendedRpm, 2122, 1));

  const hot = latheCutResult({
    diameterMm: 30, rpm: 4000, feedMmRev: 0.1, depthMm: 1,
    noseRadiusMm: 0.4, refVcMMin: 200, targetRaUm: 1.6,
  });
  check("轉速過高燒刀旗標", hot.overheated && !hot.passed);

  const slow = latheCutResult({
    diameterMm: 30, rpm: 500, feedMmRev: 0.1, depthMm: 1,
    noseRadiusMm: 0.4, refVcMMin: 200, targetRaUm: 1.6,
  });
  check("轉速過低摩擦旗標", slow.rubbing && !slow.passed);

  const rough = latheCutResult({
    diameterMm: 30, rpm: 2100, feedMmRev: 0.3, depthMm: 1,
    noseRadiusMm: 0.4, refVcMMin: 200, targetRaUm: 1.6,
  });
  check("進給過大 Ra 不達標", !rough.finishOk && !rough.passed, `Ra=${rough.raUm.toFixed(2)}`);

  const deep = latheCutResult({
    diameterMm: 30, rpm: 2100, feedMmRev: 0.1, depthMm: 3.5,
    noseRadiusMm: 0.4, refVcMMin: 200, targetRaUm: 1.6,
  });
  check("切深過大震刀旗標", deep.chatterRisk && !deep.passed);

  const steel = latheCutResult({
    diameterMm: 30, rpm: 2100, feedMmRev: 0.1, depthMm: 1,
    noseRadiusMm: 0.4, refVcMMin: 120, targetRaUm: 1.6,
  });
  check("同轉速換鋼材 Vc 超標（換材料必換參數）", !steel.speedOk && !steel.passed);
}

console.log("\n== 銑床（順逆銑與每齒進給） ==");
{
  check("vf = fz·z·n = 0.05×4×1800 = 360", millingFeedRate(0.05, 4, 1800) === 360);

  const good = millingResult({
    mode: "conventional", machineHasBacklash: true,
    chipLoadMm: 0.05, teeth: 4, rpm: 1800, clamping: "vise-parallels",
  });
  check("手動機逆銑＋虎鉗通過", good.passed && good.feedRateMmMin === 360);

  const climb = millingResult({
    mode: "climb", machineHasBacklash: true,
    chipLoadMm: 0.05, teeth: 4, rpm: 1800, clamping: "vise-parallels",
  });
  check("手動機順銑拉台風險", climb.tablePullRisk && !climb.passed);

  const cncClimb = millingResult({
    mode: "climb", machineHasBacklash: false,
    chipLoadMm: 0.05, teeth: 4, rpm: 1800, clamping: "vise-parallels",
  });
  check("CNC 無背隙順銑可通過", cncClimb.passed);

  check("每齒進給 0.12 過重", millingResult({
    mode: "conventional", machineHasBacklash: true,
    chipLoadMm: 0.12, teeth: 4, rpm: 1800, clamping: "vise-parallels",
  }).chipLoadStatus === "too-heavy");
  check("每齒進給 0.01 過輕摩擦", millingResult({
    mode: "conventional", machineHasBacklash: true,
    chipLoadMm: 0.01, teeth: 4, rpm: 1800, clamping: "vise-parallels",
  }).chipLoadStatus === "too-light");
  check("磁鐵吸鋁件夾持不合格", !millingResult({
    mode: "conventional", machineHasBacklash: true,
    chipLoadMm: 0.05, teeth: 4, rpm: 1800, clamping: "magnet",
  }).passed);
}

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) {
  console.log(`失敗項目：${failures.join("、")}`);
  process.exit(1);
}
