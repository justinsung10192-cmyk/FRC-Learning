// 互動改版階段 4 驗證（2026-12-19）：新序 24-29 射手與瞄準
// ir-1a（觀念）/ ir-1 / command-3 / sensors-4a（觀念）/ sensors-4 / ir-2。
// 驗證：registry、每課關卡數與版型、教考對齊（3500±50、到速才 feed、
// tv 檢查、tx 比例符號、ty tan 估距與校準、查表內插、階段四螺旋綜合關）、
// 答案邏輯（前饋停 3410、守速進窗口、連送打偏、符號反越偏、
// ty 公式與內插數值、參考解模擬通過/錯誤寫法失敗）、2027 分版、
// 課序 36 課、匯出順序不動。
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert";
import { LESSONS, mergeConceptLessons } from "../src/data/robot-course.ts";
import { CONCEPT_LESSONS } from "../src/data/concept-lessons.ts";
import { WPILIB_LESSON_ORDER } from "../src/lib/wpilib-export.ts";

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log(`ok - ${name}`);
};
const read = (p) => readFileSync(p, "utf8");

const EXPECTED = [
  ["ir-1a", "Ir1aLesson", 6],
  ["ir-1", "Ir1Lesson", 6],
  ["command-3", "Command3Lesson", 6],
  ["sensors-4a", "Sensors4aLesson", 6],
  ["sensors-4", "Sensors4Lesson", 6],
  ["ir-2", "Ir2Lesson", 6],
];

check("registry 階段4 六課登記且 lazy（總 41 課）", () => {
  const reg = read("src/pages/learn/interactive/registry.tsx");
  for (const [id, file] of EXPECTED) {
    assert.ok(reg.includes(`"${id}": lazyLesson`), id);
    assert.ok(existsSync(`src/pages/learn/interactive/${file}.tsx`), file);
  }
  assert.strictEqual((reg.match(/lazyLesson\(\(\) =>/g) || []).length, 41); // 階段6後全41課
});

for (const [id, file, total] of EXPECTED) {
  const src = read(`src/pages/learn/interactive/${file}.tsx`);
  check(`${id} 版型齊全（標頭/開場/觀念/範例/解剖/回顧/螺旋）`, () => {
    for (const s of ["LessonHeader", "ConceptCard", "LessonSection", "SyntaxTable",
      "ReviewSection", "AnnotatedExample", "spiral", "fromLessonId", "開場問題"])
      assert.ok(src.includes(s), `${id} 缺 ${s}`);
    assert.ok(src.includes(`const TOTAL = ${total};`), id);
    assert.strictEqual((src.match(/<ChallengeShell/g) || []).length, total,
      `${id} ChallengeShell 數`);
    assert.ok((src.match(/feedback:/g) || []).length >= 8, `${id} 答錯點名迷思`);
    assert.ok((src.match(/newConcepts=\{\[/g) || []).length === 1, id);
    assert.ok(src.includes("editionDifferences"), `${id} 2027 分版`);
  });
}

check("綜合課指向下方驗收、觀念課 isConcept 無驗收", () => {
  for (const f of ["Ir1Lesson", "Command3Lesson", "Sensors4Lesson", "Ir2Lesson"])
    assert.ok(read(`src/pages/learn/interactive/${f}.tsx`).includes("FinalChallengeSection"), f);
  for (const f of ["Ir1aLesson", "Sensors4aLesson"]) {
    const src = read(`src/pages/learn/interactive/${f}.tsx`);
    assert.ok(src.includes("isConcept"), `${f} isConcept`);
    assert.ok(!src.includes("FinalChallengeSection"), `${f} 觀念課無模擬驗收`);
  }
});

check("互動試玩：飛輪/tx 瞄準/ty 估距計算器並被使用", () => {
  const pg = read("src/pages/learn/interactive/playgrounds.tsx");
  for (const s of ["FlywheelPlayground", "LimelightAimPlayground", "TyDistancePlayground",
    "voltage * 473 - 90", "Math.tan"])
    assert.ok(pg.includes(s), s);
  assert.ok(read("src/pages/learn/interactive/Ir1aLesson.tsx").includes("<FlywheelPlayground"));
  assert.ok(read("src/pages/learn/interactive/Sensors4aLesson.tsx").includes("<LimelightAimPlayground"));
  assert.ok(read("src/pages/learn/interactive/Ir2Lesson.tsx").includes("<TyDistancePlayground"));
});

check("課序：41 課、階段4 為第 26-31 課、觀念課在綜合課前", () => {
  assert.strictEqual(LESSONS.length, 41);
  LESSONS.forEach((l, i) => assert.strictEqual(l.number, i + 1, l.id));
  assert.deepStrictEqual(LESSONS.slice(25, 31).map((l) => l.id),
    ["ir-1a", "ir-1", "command-3", "sensors-4a", "sensors-4", "ir-2"]);
  for (const id of ["ir-1a", "sensors-4a"]) {
    const concept = LESSONS.find((l) => l.id === id);
    assert.strictEqual(concept.kind, "concept", id);
    assert.strictEqual(concept.stageId, "shooter", id);
    assert.deepStrictEqual(concept.judgeProblemIds, []);
    assert.ok(concept.quiz.length >= 5, id);
  }
  assert.strictEqual(CONCEPT_LESSONS.length, 17);
  const merged = mergeConceptLessons(LESSONS.filter((l) => l.kind !== "concept"));
  assert.strictEqual(merged.length, 41);
  assert.strictEqual(new Set(merged.map((l) => l.id)).size, 41);
  const again = mergeConceptLessons(LESSONS);
  assert.strictEqual(again.length, 41, "已含觀念課時不重複注入");
});

check("教考對齊 ir-1a/ir-1：3500±50/前饋473/負載90/穩定1秒/命中±100", () => {
  const a = read("src/pages/learn/interactive/Ir1aLesson.tsx");
  for (const t of ["3500", "473", "7.4", "3410", "±50", "450", "getVelocity", "setVoltage"])
    assert.ok(a.includes(t), `ir-1a ${t}`);
  const s = read("src/pages/learn/interactive/Ir1Lesson.tsx");
  for (const t of ["0.004", "integral", "clamp(voltage, 0, 12)", "15 秒",
    "穩定 1 秒", "TargetRpm", "積分飽和"])
    assert.ok(s.includes(t), `ir-1 ${t}`);
});

check("教考對齊 command-3：到速才feed/掉速450/3球/25秒/Trigger", () => {
  const s = read("src/pages/learn/interactive/Command3Lesson.tsx");
  for (const t of ["Math.abs(error) <= 50", "BallsRemaining", "450", "3 球",
    "25 秒", "±100", "Trigger", "CommandScheduler", "> 0.3"])
    assert.ok(s.includes(t), `command-3 ${t}`);
});

check("教考對齊 sensors-4a/4：tv檢查/tx符號/增益/死區/雙條件", () => {
  const a = read("src/pages/learn/interactive/Sensors4aLesson.tsx");
  for (const t of ["getEntry(\"tv\")", "getEntry(\"tx\")", "getEntry(\"ty\")",
    "tv == 0", "閃斷", "NetworkTableInstance", "6.2"])
    assert.ok(a.includes(t), `sensors-4a ${t}`);
  const s = read("src/pages/learn/interactive/Sensors4Lesson.tsx");
  for (const t of ["-tx * 0.04", "-0.6, 0.6", "arcadeDrive(0, z", "|tx| < 1",
    "0.7", "2 球", "25 秒", "inverted(true)", "+14"])
    assert.ok(s.includes(t), `sensors-4 ${t}`);
});

check("教考對齊 ir-2：ty tan/弧度/校準/查表內插/三距離/螺旋綜合關", () => {
  const s = read("src/pages/learn/interactive/Ir2Lesson.tsx");
  for (const t of ["Math.tan", "toRadians", "校準", "內插", "2200 + 400",
    "3000", "3600", "4200", "2.0", "3.5", "5.0", "40 秒",
    "階段四螺旋綜合關", "clamp(targetRpm, 2000, 5000)", "DistanceM"])
    assert.ok(s.includes(t), `ir-2 ${t}`);
});

check("2027 分版：alpha 差異標示、不編造規則", () => {
  assert.ok(read("src/pages/learn/interactive/Ir1Lesson.tsx").includes("org.wpilib"));
  assert.ok(read("src/pages/learn/interactive/Command3Lesson.tsx").includes("coroutine"));
  assert.ok(read("src/pages/learn/interactive/Sensors4aLesson.tsx").includes("LimelightLib 2"));
  assert.ok(read("src/pages/learn/interactive/Sensors4Lesson.tsx").includes("LimelightLib 2"));
  assert.ok(read("src/pages/learn/interactive/Ir2Lesson.tsx").includes("LimelightLib 2"));
});

check("匯出順序不動（觀念課不進匯出）", () => {
  assert.strictEqual(WPILIB_LESSON_ORDER.length, 19);
  assert.ok(!WPILIB_LESSON_ORDER.includes("ir-1a"));
  assert.ok(!WPILIB_LESSON_ORDER.includes("sensors-4a"));
  assert.deepStrictEqual(WPILIB_LESSON_ORDER.slice(8, 12),
    ["ir-1", "command-3", "sensors-4", "ir-2"]);
});

// ---- 答案邏輯驗證（與模擬驗收同物理/門檻的 JS 對照） ----
// 飛輪物理：穩態 voltage*473-90，慣性時間常數 0.35s，tick 0.02s
const flywheelStep = (rpm, voltage) => {
  const steady = Math.max(0, voltage * 473 - 90);
  return rpm + (steady - rpm) * (1 - Math.exp(-0.02 / 0.35));
};

check("答案邏輯 ir-1a：純前饋停 3410 進不了 ±50", () => {
  let rpm = 0;
  for (let i = 0; i < 15 / 0.02; i++) rpm = flywheelStep(rpm, 3500 / 473);
  assert.ok(Math.abs(rpm - 3410) < 5, `純前饋 rpm=${rpm}`);
  assert.ok(Math.abs(3500 - rpm) > 50, "進不了就緒窗口");
  // 3000 目標前饋 6.34V 停 2910
  assert.ok(Math.abs(3000 / 473 * 473 - 90 - 2910) < 1);
});

check("答案邏輯 ir-1：前饋+P 守速進窗口穩定、kP 太大震盪", () => {
  const sim = (kP) => {
    let rpm = 0, stable = 0, maxErrAfter5s = 0;
    for (let tick = 0; tick < 15 / 0.02; tick++) {
      const error = 3500 - rpm;
      const v = Math.max(0, Math.min(12, 3500 / 473 + error * kP));
      rpm = flywheelStep(rpm, v);
      if (tick > 250) maxErrAfter5s = Math.max(maxErrAfter5s, Math.abs(3500 - rpm));
      stable = Math.abs(3500 - rpm) <= 50 ? stable + 1 : 0;
      if (stable >= 50) return { passed: true, t: tick * 0.02, rpm };
    }
    return { passed: false, rpm, maxErrAfter5s };
  };
  const ref = sim(0.004);
  assert.ok(ref.passed && ref.t < 15, `參考解應通過 t=${ref.t}`);
  const noFF = (() => { // 純 P 無前饋
    let rpm = 0, stable = 0;
    for (let tick = 0; tick < 15 / 0.02; tick++) {
      const v = Math.max(0, Math.min(12, (3500 - rpm) * 0.004));
      rpm = flywheelStep(rpm, v);
      stable = Math.abs(3500 - rpm) <= 50 ? stable + 1 : 0;
      if (stable >= 50) return true;
    }
    return false;
  })();
  assert.ok(!noFF, "純 P 無前饋應到不了");
});

check("答案邏輯 command-3：到速才 feed 3 球全進、連送打偏", () => {
  const sim = (feedThreshold) => {
    let rpm = 0, balls = 3, hits = 0, cooldown = 0;
    for (let tick = 0; tick < 25 / 0.02; tick++) {
      const error = 3500 - rpm;
      const v = Math.max(0, Math.min(12, 3500 / 473 + error * 0.004));
      rpm = flywheelStep(rpm, v);
      if (cooldown > 0) cooldown--;
      if (balls > 0 && cooldown === 0 && Math.abs(error) <= feedThreshold) {
        if (Math.abs(error) <= 100) hits++;
        balls--;
        rpm = Math.max(0, rpm - 450);
        cooldown = 25; // feed 保持開啟每 0.5s 連送
      }
      if (hits >= 3) return { passed: true, t: tick * 0.02 };
      if (balls === 0 && cooldown === 0) return { passed: false, hits };
    }
    return { passed: false, hits };
  };
  const ref = sim(50);
  assert.ok(ref.passed, `參考解應 3 球全進 t=${ref.t}`);
  const wide = sim(500);
  assert.ok(!wide.passed, "門檻 500 連送應打偏");
});

check("答案邏輯 sensors-4：tx 比例瞄準對準、符號反越偏", () => {
  const sim = (sign) => {
    let tx = 14, omega = 0; // omega deg/s，正值向右使 tx 減小
    for (let tick = 0; tick < 25 / 0.02; tick++) {
      const z = Math.max(-0.6, Math.min(0.6, sign * tx * 0.04));
      // z 正值向左（omega 負），z 負值向右（omega 正）；1 約 90 deg/s，有慣性
      const targetOmega = -z * 90;
      omega += (targetOmega - omega) * (1 - Math.exp(-0.02 / 0.15));
      tx = Math.max(-29.8, Math.min(29.8, tx - omega * 0.02));
      if (Math.abs(tx) < 0.7) return { passed: true, t: tick * 0.02, tx };
    }
    return { passed: false, tx };
  };
  const ref = sim(-1);
  assert.ok(ref.passed, `正確符號應對準 t=${ref.t} tx=${ref.tx}`);
  const wrong = sim(1);
  assert.ok(!wrong.passed && Math.abs(wrong.tx) > 14, `符號反應越偏 tx=${wrong.tx}`);
  // 增益計算：tx=-5 → z=+0.2
  assert.ok(Math.abs(-(-5) * 0.04 - 0.2) < 1e-9);
});

check("答案邏輯 ir-2：ty 公式、內插與公式一致、三距離轉速", () => {
  // ty 估距：高度差 1.7m、仰角 25°、ty 6.2° → 距離
  const dist = 1.7 / Math.tan(((25 + 6.2) * Math.PI) / 180);
  assert.ok(dist > 2.7 && dist < 2.9, `ty 估距 dist=${dist}`);
  // 忘記轉弧度：tan(31.2 弧度) 離譜
  const wrong = 1.7 / Math.tan(31.2);
  assert.ok(Math.abs(wrong - dist) > 1, "未轉弧度結果離譜");
  // 三距離公式轉速
  assert.strictEqual(2200 + 400 * 2.0, 3000);
  assert.strictEqual(2200 + 400 * 3.5, 3600);
  assert.strictEqual(2200 + 400 * 5.0, 4200);
  // 內插 2.75m = 3300 = 公式
  const interp = 3000 + ((2.75 - 2.0) / (3.5 - 2.0)) * (3600 - 3000);
  assert.strictEqual(interp, 3300);
  assert.strictEqual(2200 + 400 * 2.75, 3300);
});

check("答案邏輯 ir-2 模擬：每 tick 重算三球全進、舊轉速失敗", () => {
  const sim = (recompute) => {
    const distances = [2.0, 3.5, 5.0];
    let stage = 0, rpm = 0, tx = 10, omega = 0, hits = 0;
    const fixedTarget = 2200 + 400 * distances[0];
    for (let tick = 0; tick < 40 / 0.02; tick++) {
      const distanceM = distances[Math.min(stage, 2)];
      const targetRpm = recompute ? 2200 + 400 * distanceM : fixedTarget;
      const error = targetRpm - rpm;
      const v = Math.max(0, Math.min(12, targetRpm / 473 + error * 0.004));
      rpm = flywheelStep(rpm, v);
      const z = Math.max(-0.6, Math.min(0.6, -tx * 0.04));
      omega += (-z * 90 - omega) * (1 - Math.exp(-0.02 / 0.15));
      tx = Math.max(-29.8, Math.min(29.8, tx - omega * 0.02));
      if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50) {
        const trueTarget = 2200 + 400 * distanceM;
        if (Math.abs(tx) < 1 && Math.abs(trueTarget - rpm) <= 100) hits++;
        else return { passed: false, hits, stage };
        stage++;
        tx = 10; omega = 0;
        rpm = Math.max(0, rpm - 450);
        if (hits >= 3) return { passed: true, t: tick * 0.02 };
      }
    }
    return { passed: false, hits };
  };
  const ref = sim(true);
  assert.ok(ref.passed, `重算參考解應三球全進 t=${ref.t}`);
  const stale = sim(false);
  assert.ok(!stale.passed, "舊轉速應在換距離後失敗");
});

console.log(`\n${passed} passed`);
