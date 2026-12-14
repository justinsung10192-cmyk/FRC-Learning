// 繪圖組第二批模擬器判定函式測試（2026-12-14）
// 用法：node scripts/test-fusion-sims2.mjs
import {
  inchToMm,
  sketchBasicsPassed,
  featureFilletPassed,
  patternSpanMm,
  fitKind,
  slidingFitOk,
  spacerVolumeMm3,
  shaftFitPassed,
  minEdgeDistanceMm,
  edgeDistanceOk,
  holeSpacingMm,
  bracketHolePassed,
  bendAllowanceMm,
  flatLengthMm,
  sheetMetalBendPassed,
  gearPitchDiameterMm,
  gearCenterDistanceMm,
  gearTipDiameterMm,
  gearRatio,
  gearOutputRpm,
  gearMeshPassed,
  drawingViewsResult,
  exportFormatResult,
  unitErrorKind,
  pulleyPitchDiameterMm,
  beltLengthMm,
  beltTeethNeeded,
  onHoleGrid,
  frcDesignPassed,
  FUSION_SIM_IDS_2,
} from "../src/components/track-sims/fusion-sim-logic2.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

console.log("\n== sketch-basics（fusion-1）==");
check("0.5 inch = 12.7 mm", near(inchToMm(0.5), 12.7));
check("XY+原點+12.7 通過", sketchBasicsPassed("XY", 0, 0, 12.7, 0.5));
check("XZ 平面不通過", !sketchBasicsPassed("XZ", 0, 0, 12.7, 0.5));
check("中心偏移 10mm 不通過", !sketchBasicsPassed("XY", 10, 0, 12.7, 0.5));
check("把 0.5 當 mm 不通過", !sketchBasicsPassed("XY", 0, 0, 0.5, 0.5));

console.log("\n== feature-fillet（fusion-3）==");
check("陣列跨距 (5-1)*19=76", patternSpanMm(5, 19) === 76);
check(
  "R6/壁厚2/5孔間距19 通過",
  featureFilletPassed({ filletRadiusMm: 6, shellWallMm: 2, patternCount: 5, patternSpacingMm: 19 }),
);
check(
  "圓角 R1 太小不通過",
  !featureFilletPassed({ filletRadiusMm: 1, shellWallMm: 2, patternCount: 5, patternSpacingMm: 19 }),
);
check(
  "壁厚 3（=板厚一半）不通過",
  !featureFilletPassed({ filletRadiusMm: 6, shellWallMm: 3, patternCount: 5, patternSpacingMm: 19 }),
);
check(
  "陣列超出板長不通過",
  !featureFilletPassed({ filletRadiusMm: 6, shellWallMm: 2, patternCount: 6, patternSpacingMm: 20 }),
);
check(
  "孔數 3 不通過",
  !featureFilletPassed({ filletRadiusMm: 6, shellWallMm: 2, patternCount: 3, patternSpacingMm: 19 }),
);

console.log("\n== shaft-fit（fusion-4）==");
check("孔>軸 間隙配合", fitKind(12.8, 12.7) === "clearance");
check("孔<軸 干涉配合", fitKind(12.6, 12.7) === "interference");
check("孔≈軸 過渡配合", fitKind(12.705, 12.7) === "transition");
check("間隙 0.1 滑配 OK", slidingFitOk(12.8, 12.7));
check("間隙 0.5 太鬆不 OK", !slidingFitOk(13.2, 12.7));
check("軸套體積 Ø30/Ø12.7/40 ≈ 23207", near(spacerVolumeMm3(30, 12.7, 40), 23207, 2), spacerVolumeMm3(30, 12.7, 40).toFixed(1));
check(
  "內孔12.8+間隙配合+長40 通過",
  shaftFitPassed({ boreDiameterMm: 12.8, shaftDiameterMm: 12.7, chosenFit: "clearance", lengthMm: 40, targetLengthMm: 40 }),
);
check(
  "配合種類選錯不通過",
  !shaftFitPassed({ boreDiameterMm: 12.8, shaftDiameterMm: 12.7, chosenFit: "interference", lengthMm: 40, targetLengthMm: 40 }),
);
check(
  "干涉內孔不通過",
  !shaftFitPassed({ boreDiameterMm: 12.4, shaftDiameterMm: 12.7, chosenFit: "interference", lengthMm: 40, targetLengthMm: 40 }),
);

console.log("\n== bracket-hole-layout（fusion-5）==");
check("1.5D：Ø6.5 → 9.75", near(minEdgeDistanceMm(6.5), 9.75));
check("邊距 12 ≥ 1.5D", edgeDistanceOk(12, 6.5));
check("邊距 6 < 1.5D", !edgeDistanceOk(6, 6.5));
check("孔距 100-2*12=76", holeSpacingMm(100, 12) === 76);
const bracket = { plateWidthMm: 100, plateHeightMm: 60, holeDiameterMm: 6.5, targetSpacingXMm: 76, targetSpacingYMm: 36 };
check("邊距 12/12 通過", bracketHolePassed({ ...bracket, edgeXMm: 12, edgeYMm: 12 }));
check("邊距 6/12 不通過（撕裂風險）", !bracketHolePassed({ ...bracket, edgeXMm: 6, edgeYMm: 12 }));
check("邊距 20/12 孔距錯不通過", !bracketHolePassed({ ...bracket, edgeXMm: 20, edgeYMm: 12 }));

console.log("\n== sheet-metal-bend（fusion-5）==");
check("BA r=3,t=3,K=0.44 ≈ 6.79", near(bendAllowanceMm(90, 3, 3), 6.79, 0.01), bendAllowanceMm(90, 3, 3).toFixed(3));
check("展開 50+40,r=3,t=3 ≈ 84.79（≠90）", near(flatLengthMm(50, 40, 3, 3), 84.79, 0.01), flatLengthMm(50, 40, 3, 3).toFixed(3));
check("r=3 下料84.8 通過", sheetMetalBendPassed({ innerRadiusMm: 3, blankLengthMm: 84.8 }));
check("下料=90（腿長直接相加）不通過", !sheetMetalBendPassed({ innerRadiusMm: 3, blankLengthMm: 90 }));
check("r=1.5 < 板厚不通過", !sheetMetalBendPassed({ innerRadiusMm: 1.5, blankLengthMm: flatLengthMm(50, 40, 1.5, 3) }));
check("r=6 下料對齊通過", sheetMetalBendPassed({ innerRadiusMm: 6, blankLengthMm: flatLengthMm(50, 40, 6, 3) }));

console.log("\n== gear-mesh（fusion-6）==");
check("d=mz：2*20=40", gearPitchDiameterMm(2, 20) === 40);
check("a=m(z1+z2)/2：2*(20+60)/2=80", gearCenterDistanceMm(2, 20, 60) === 80);
check("齒頂 Ø=d+2m=44", gearTipDiameterMm(2, 20) === 44);
check("減速比 60/20=3", gearRatio(20, 60) === 3);
check("輸出轉速 3000/3=1000", gearOutputRpm(3000, 20, 60) === 1000);
const gear = { targetRatio: 3, targetCenterDistanceMm: 80 };
check("m2 z20/z60 通過", gearMeshPassed({ ...gear, moduleMm: 2, teeth1: 20, teeth2: 60 }));
check("m1.5 z20/z60 中心距60 不通過", !gearMeshPassed({ ...gear, moduleMm: 1.5, teeth1: 20, teeth2: 60 }));
check("m2 z16/z40 比例2.5 不通過", !gearMeshPassed({ ...gear, moduleMm: 2, teeth1: 16, teeth2: 40 }));

console.log("\n== drawing-views（fusion-8）==");
const dv = drawingViewsResult({ top: "top-view", front: "front-view", side: "side-view", holeNote: "four-holes-6.5-through" });
check("四題全對通過", dv.passed && dv.correct === 4);
const dv2 = drawingViewsResult({ top: "front-view", front: "top-view", side: "side-view", holeNote: "four-holes-6.5-through" });
check("主/上視圖對調不通過且 perItem 標示", !dv2.passed && !dv2.perItem.top && dv2.perItem.side);
check("未作答不通過", !drawingViewsResult({}).passed);

console.log("\n== export-format（fusion-9）==");
const ef = exportFormatResult({ "laser-cut": "DXF", "cnc-3d": "STEP", "print-3d": "STL", "unit-error": "inch-mm-mixup" });
check("四情境全對通過", ef.passed && ef.correct === 4);
check(
  "切割給 STL 不通過",
  !exportFormatResult({ "laser-cut": "STL", "cnc-3d": "STEP", "print-3d": "STL", "unit-error": "inch-mm-mixup" }).passed,
);
check("2540/100 → inch-mm-mixup", unitErrorKind(2540, 100) === "inch-mm-mixup");
check("100/100 → ok", unitErrorKind(100, 100) === "ok");

console.log("\n== frc-design-check（fusion-10）==");
check("24T HTD5 節圓 Ø≈38.20", near(pulleyPitchDiameterMm(24, 5), 38.2, 0.01), pulleyPitchDiameterMm(24, 5).toFixed(3));
check("等輪中心距150 皮帶長=420", near(beltLengthMm(150, 24, 24, 5), 420, 0.01), beltLengthMm(150, 24, 24, 5).toFixed(3));
check("需要齒數 420/5=84", near(beltTeethNeeded(150, 24, 24, 5), 84, 0.01));
check("不等輪皮帶長 > 等輪同中心距的下限檢查", beltLengthMm(150, 24, 48, 5) > 420);
check("38.1 在 12.7 格線", onHoleGrid(38.1));
check("30 不在格線", !onHoleGrid(30));
const frc = { centerDistanceMm: 150, beltTeeth: 84, holePositionMm: 38.1, plateThicknessMm: 6.35 };
check("中心距150/84齒/格線/6.35 通過", frcDesignPassed(frc));
check("皮帶 80 齒太短不通過", !frcDesignPassed({ ...frc, beltTeeth: 80 }));
check("孔位 30 不在格線不通過", !frcDesignPassed({ ...frc, holePositionMm: 30 }));
check("板厚 3.2 太薄不通過", !frcDesignPassed({ ...frc, plateThicknessMm: 3.2 }));
check("中心距 130 超出目標不通過", !frcDesignPassed({ ...frc, centerDistanceMm: 130, beltTeeth: 76 }));

console.log("\n== sim id 清單 ==");
check("共 9 個新 simId 且不重複", FUSION_SIM_IDS_2.length === 9 && new Set(FUSION_SIM_IDS_2).size === 9);

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
if (failed > 0) process.exit(1);
