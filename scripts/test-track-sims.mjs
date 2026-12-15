// 繪圖/加工主線前端純邏輯測試（2026-12-14）：模擬器判定函式、測驗判定、
// 安全課鎖定、進度/簽核/總覽回應正規化（camelCase 與 snake_case 兩種形狀）。
// 用法：node scripts/test-track-sims.mjs
import {
  caliperReading,
  caliperClamped,
  caliperReadingCorrect,
  micrometerReading,
  micrometerReadingCorrect,
  spindleRpm,
  feedRateMmMin,
  tapDrillDiameterMm,
  withinPct,
  hazardResult,
  matchingResult,
  sketchDof,
  sketchTaskPassed,
  extrudeVolumeMm3,
  revolveVolumeMm3,
  depthSettingCorrect,
  interferenceCheck,
  isSimId,
  SIM_IDS,
} from "../src/components/track-sims/sim-logic.ts";
import {
  gradeQuiz,
  isLessonLocked,
  isSafetyLesson,
  normalizeProgress,
  normalizeSignoffs,
  normalizeOverview,
  passedLessonIds,
  trackCompletion,
  latestSignoffFor,
  lessonSimIds,
} from "../src/lib/track-model.ts";
import {
  scenarioResult, sequenceResult, breakerChoiceSafe, canChainValid,
  pneumaticPressuresSafe, cylinderForceLbf, cylinderMeetsLoad,
  bestPick, criticalPathDays, GAP_SIM_IDS,
} from "../src/components/track-sims/gap-sim-logic.ts";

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

console.log("\n== 游標卡尺 ==");
{
  const r = caliperReading(23.65);
  check("23.65 → 主尺 23 + 游標第 13 線", r.mainMm === 23 && r.vernierIndex === 13 && near(r.readingMm, 23.65));
  check("整數 40.00 → 游標第 0 線", caliperReading(40).vernierIndex === 0);
  check("夾緊容差 ±0.1", caliperClamped(23.7, 23.65) && !caliperClamped(23.9, 23.65));
  check("讀值容差 ±0.05", caliperReadingCorrect(23.65, 23.65) && caliperReadingCorrect(23.6, 23.65) && !caliperReadingCorrect(23.5, 23.65));
  check("讀值 NaN 不通過", !caliperReadingCorrect(NaN, 23.65));
}

console.log("\n== 千分尺 ==");
{
  check("12 + 0.5 + 37 格 = 12.87", near(micrometerReading(12, true, 37), 12.87));
  check("8 + 0 + 5 格 = 8.05", near(micrometerReading(8, false, 5), 8.05));
  check("讀值容差 ±0.01", micrometerReadingCorrect(12.88, 12.87) && !micrometerReadingCorrect(12.9, 12.87));
}

console.log("\n== 鑽孔攻牙/轉速進給 ==");
{
  // Vc=60 m/min, D=6mm → n = 60000/(π·6) ≈ 3183 rpm
  check("rpm 公式", near(spindleRpm(60, 6), 3183.1, 0.5), `got ${spindleRpm(60, 6)}`);
  check("Vc=25, D=10 → ≈796 rpm", near(spindleRpm(25, 10), 795.8, 0.5));
  check("進給 vf = f·n", near(feedRateMmMin(1000, 0.15), 150));
  check("M6×1.0 底孔 5.0", near(tapDrillDiameterMm(6, 1.0), 5.0));
  check("M5×0.8 底孔 4.2", near(tapDrillDiameterMm(5, 0.8), 4.2));
  check("M4×0.7 底孔 3.3", near(tapDrillDiameterMm(4, 0.7), 3.3));
  check("M3×0.5 底孔 2.5", near(tapDrillDiameterMm(3, 0.5), 2.5));
  check("計算容差 5%", withinPct(3200, 3183.1) && !withinPct(2800, 3183.1));
}

console.log("\n== 安全找危險 / 材料配對 ==");
{
  check("找齊 6 個危險點且誤判 ≤1 通過", hazardResult(6, 6, 1).passed);
  check("誤判 >1 不通過", !hazardResult(6, 6, 2).passed && hazardResult(6, 6, 2).complete);
  check("未找齊 6 個不通過", !hazardResult(5, 6, 0).passed);
  const key = { alu: "a", steel: "b", acrylic: "c" };
  check("配對全對通過", matchingResult({ alu: "a", steel: "b", acrylic: "c" }, key).passed);
  const partial = matchingResult({ alu: "a", steel: "x" }, key);
  check("配對部分對不通過且計數正確", !partial.passed && partial.correct === 1 && partial.total === 3);
}

console.log("\n== 草圖約束 ==");
{
  const none = { horizontal: false, vertical: false, symmetricAboutOrigin: false, widthDimension: false, heightDimension: false, tangent: false };
  check("無約束 DOF=6", sketchDof(none) === 6);
  check("相切對矩形無作用", sketchDof({ ...none, tangent: true }) === 6);
  const full = { horizontal: true, vertical: true, symmetricAboutOrigin: true, widthDimension: true, heightDimension: true, tangent: false };
  check("全約束 DOF=0", sketchDof(full) === 0);
  check("全約束+目標尺寸通過", sketchTaskPassed(full, 60, 40, 60, 40));
  check("尺寸不符不通過", !sketchTaskPassed(full, 55, 40, 60, 40));
  check("缺對稱不通過", !sketchTaskPassed({ ...full, symmetricAboutOrigin: false }, 60, 40, 60, 40));
}

console.log("\n== 拉伸/旋轉/干涉 ==");
{
  check("拉伸體積 = 面積×深度", near(extrudeVolumeMm3(1200, 25), 30000));
  check("旋轉 360° 體積（Pappus）", near(revolveVolumeMm3(100, 20, 360), 100 * 2 * Math.PI * 20, 0.01));
  check("旋轉 180° 為一半", near(revolveVolumeMm3(100, 20, 180), revolveVolumeMm3(100, 20, 360) / 2, 0.01));
  check("深度容差 ±0.5", depthSettingCorrect(25.4, 25) && !depthSettingCorrect(26, 25));
  // 孔 20.4 / 軸 20.0 → 徑向間隙 0.2mm
  const hit = interferenceCheck(0.5, 0, 20.4, 20.0);
  check("偏移 0.5 > 間隙 0.2 → 干涉", hit.interfering && !hit.passed);
  const okCase = interferenceCheck(0.1, 0.1, 20.4, 20.0);
  check("偏移 0.14 無干涉且對中 → 通過", !okCase.interfering && okCase.passed);
  // 孔 22 / 軸 20 → 間隙 1.0，無干涉但偏移 0.8 未對中
  const loose = interferenceCheck(0.8, 0, 22, 20);
  check("無干涉但未對中不通過", !loose.interfering && !loose.passed && !loose.centered);
  check("simId 白名單", SIM_IDS.length === 50 && isSimId("caliper") && isSimId("unit-conversion") && isSimId("forming-process") && !isSimId("nope"));
}

console.log("\n== 測驗判定與安全鎖定 ==");
{
  const quiz = [
    { question: "q1", options: ["a", "b"], answer: 0 },
    { question: "q2", options: ["a", "b"], answer: 1 },
    { question: "q3", options: ["a", "b"], answer: 1 },
    { question: "q4", options: ["a", "b"], answer: 0 },
    { question: "q5", options: ["a", "b"], answer: 0 },
  ];
  check("全對通過（requireAll）", gradeQuiz(quiz, [0, 1, 1, 0, 0], { requireAll: true }).passed);
  check("錯一題 requireAll 不通過", !gradeQuiz(quiz, [0, 1, 1, 0, 1], { requireAll: true }).passed);
  check("4/5=80% 一般測驗通過", gradeQuiz(quiz, [0, 1, 1, 0, 1]).passed);
  check("3/5=60% 一般測驗不通過", !gradeQuiz(quiz, [0, 1, 0, 1, 0]).passed);
  check("未作答視為錯", gradeQuiz(quiz, [0, null, undefined, 0, 0]).correct === 3);

  const lessons = [
    { id: "machining-1", number: 1 }, { id: "machining-2", number: 2 }, { id: "machining-3", number: 3 },
  ];
  check("安全課辨識", isSafetyLesson("machining", lessons[0], lessons) && !isSafetyLesson("fusion", lessons[0], lessons));
  check("安全未過 → 後續課鎖定", isLessonLocked("machining", lessons[1], lessons, new Set()));
  check("安全課本身不鎖", !isLessonLocked("machining", lessons[0], lessons, new Set()));
  check("安全通過 → 解鎖", !isLessonLocked("machining", lessons[2], lessons, new Set(["machining-1"])));
  check("fusion 不鎖", !isLessonLocked("fusion", lessons[1], lessons, new Set()));
  const elec = [{ id: "electrical-1", number: 1 }, { id: "electrical-2", number: 2 }];
  check("配電安全課辨識與鎖定", isSafetyLesson("electrical", elec[0], elec) && isLessonLocked("electrical", elec[1], elec, new Set()));
  check("配電安全通過解鎖", !isLessonLocked("electrical", elec[1], elec, new Set(["electrical-1"])));
}

console.log("\n== 回應正規化 ==");
{
  const camel = normalizeProgress({
    ok: true,
    progress: [
      { track: "fusion", lessonId: "fusion-1", status: "passed", attempts: 2, metrics: { score: 100 }, updatedAt: "2026-12-14T00:00:00Z" },
      { track: "machining", lessonId: "machining-1", status: "attempted", attempts: 1 },
    ],
  });
  check("camelCase 進度", camel.length === 2 && camel[0].status === "passed" && camel[0].attempts === 2);

  const snake = normalizeProgress([
    { track: "fusion", lesson_id: "fusion-2", status: "passed", attempts: 1, metrics: "{\"a\":1}", updated_at: "2026-12-14" },
    { track: "programming", lesson_id: "ir-1", status: "passed" },
  ]);
  check("snake_case 進度 + metrics JSON 字串", snake.length === 1 && snake[0].metrics?.a === 1);
  check("passedLessonIds", passedLessonIds(camel, "fusion").has("fusion-1"));

  const signoffs = normalizeSignoffs({
    signoffs: [
      { id: "s1", profile_id: "p1", profile_name: "小明", track: "machining", lesson_id: "machining-4", content: "完成", file_url: "https://x", file_name: "a.jpg", status: "pending", created_at: "2026-12-14T01:00:00Z" },
      { id: "s2", track: "machining", lessonId: "machining-4", content: "重交", status: "approved", comment: "很好", createdAt: "2026-12-14T02:00:00Z" },
    ],
  });
  check("簽核正規化（兩種命名）", signoffs.length === 2 && signoffs[0].profileName === "小明" && signoffs[1].comment === "很好");
  check("latestSignoffFor 取最新", latestSignoffFor(signoffs, "machining", "machining-4")?.id === "s2");

  const overviewA = normalizeOverview({
    members: [
      { name: "小華", fusionPassed: 3, fusionTotal: 10, machining: { passed: 1, total: 10 }, programmingPassed: 20, programmingTotal: 20, pendingSignoffs: 1 },
    ],
  });
  check("總覽形狀 A（每人一列）",
    overviewA.length === 1 && overviewA[0].fusionPassed === 3 && overviewA[0].machiningPassed === 1 && overviewA[0].programmingPassed === 20);

  const overviewB = normalizeOverview({
    overview: [
      { profile_id: "p1", name: "小明", track: "fusion", lesson_id: "fusion-1", status: "passed" },
      { profile_id: "p1", name: "小明", track: "fusion", lesson_id: "fusion-2", status: "attempted" },
      { profile_id: "p1", name: "小明", track: "machining", lesson_id: "machining-1", status: "passed" },
      { profile_id: "p2", name: "小美", track: "fusion", lesson_id: "fusion-1", status: "passed" },
    ],
  });
  const ming = overviewB.find((m) => m.name === "小明");
  check("總覽形狀 B（扁平列彙總）", overviewB.length === 2 && ming?.fusionPassed === 1 && ming?.machiningPassed === 1);

  // Worker 實際形狀：progress {records:[...]}、overview {students:[{programming:{...},fusion:{passed}}]}
  const records = normalizeProgress({
    ok: true,
    records: [{ track: "machining", lessonId: "machining-1", status: "passed", passed: true, attempts: 3, metrics: { quizScorePct: 100 }, updatedAt: "2026-12-14T00:00:00Z" }],
    programming: { completedLessons: 5, totalLessons: 20 },
  });
  check("Worker records 形狀", records.length === 1 && records[0].status === "passed" && records[0].attempts === 3);
  const students = normalizeOverview({
    ok: true,
    students: [{
      profileId: "p1", name: "幹部甲", role: "student", teamRole: "officer",
      programming: { completedLessons: 20, totalLessons: 20 },
      fusion: { passed: 4, attempted: 1, passedLessonIds: [] },
      machining: { passed: 2, attempted: 0, passedLessonIds: [] },
      pendingSignoffs: 2,
    }],
    pendingSignoffs: 2,
  });
  check("Worker students 形狀 + 幹部角色合併",
    students.length === 1 && students[0].role === "officer" &&
    students[0].programmingPassed === 20 && students[0].fusionPassed === 4 &&
    students[0].machiningPassed === 2 && students[0].pendingSignoffs === 2);
  check("lessonSimIds 多模擬優先",
    JSON.stringify(lessonSimIds({ simId: "caliper", simIds: ["caliper", "micrometer"] })) === '["caliper","micrometer"]' &&
    JSON.stringify(lessonSimIds({ simId: "drill-tap" })) === '["drill-tap"]' &&
    lessonSimIds({}).length === 0);

  const completion = trackCompletion(
    [{ id: "a" }, { id: "b" }, { id: "c" }],
    new Set(["a", "c", "zzz"]),
  );
  check("完成度只算課程內", completion.passed === 2 && completion.total === 3 && !completion.complete);
}

console.log("\n== 缺口主線模擬邏輯 ==");
{
  check("gap sim 共 22 個", GAP_SIM_IDS.length === 22);
  check("情境全對通過、錯一題不通過", scenarioResult({a:"1",b:"2"},{a:"1",b:"2"}).passed && !scenarioResult({a:"1",b:"0"},{a:"1",b:"2"}).passed);
  check("順序正確通過、顛倒不通過", sequenceResult(["a","b"],["a","b"]).passed && !sequenceResult(["b","a"],["a","b"]).passed);
  check("斷路器保護線徑", breakerChoiceSafe(30, 40, 40) && !breakerChoiceSafe(30, 50, 40) && !breakerChoiceSafe(45, 40, 60));
  check("CAN 唯一 ID/菊鏈/雙終端", canChainValid({deviceIds:[1,2,3],topology:"daisy-chain",terminations:2,yellowGreenSwapped:false}) && !canChainValid({deviceIds:[1,1],topology:"daisy-chain",terminations:2,yellowGreenSwapped:false}) && !canChainValid({deviceIds:[1,2],topology:"star",terminations:2,yellowGreenSwapped:false}) && !canChainValid({deviceIds:[1,2],topology:"daisy-chain",terminations:1,yellowGreenSwapped:false}));
  check("氣壓 120/60/125 安全邊界", pneumaticPressuresSafe(120,60,125) && !pneumaticPressuresSafe(121,60,125) && !pneumaticPressuresSafe(120,61,125) && !pneumaticPressuresSafe(120,60,130));
  check("氣缸力 F=PA", Math.abs(cylinderForceLbf(1.5,60)-106.03)<0.1, String(cylinderForceLbf(1.5,60)));
  check("氣缸安全係數", cylinderMeetsLoad(1.5,60,70,1.5) && !cylinderMeetsLoad(1.5,60,80,1.5));
  check("pick list 綜合最佳", bestPick([{id:"a",scoring:90,reliability:90,complement:90,defense:90},{id:"b",scoring:100,reliability:40,complement:40,defense:40}])?.id === "a");
  check("關鍵路徑取較長平行分支", criticalPathDays([{id:"a",days:2,dependsOn:[]},{id:"b",days:3,dependsOn:["a"]},{id:"c",days:5,dependsOn:["b"]},{id:"d",days:2,dependsOn:["a"]}]) === 10);
}

console.log(`\n結果：${passed} 通過，${failed} 失敗`);
if (failed > 0) {
  console.log("失敗項目：" + failures.join("、"));
  process.exit(1);
}
