// 互動改版階段 5 驗證（2026-12-19）：新序 30-34 自動與整合
// wpilib-1a（觀念）/ wpilib-1 / git-2 / ir-4a（觀念）/ ir-4。
// 驗證：registry、每課關卡數與版型、教考對齊（自動時間管理、
// Trigger 綁定 latch、Gradle/vendordeps/匯出清單、完整比賽分段）、
// 答案邏輯（計分 21/19 與 25/21、符號對照、latch 序列、換段重置、
// 參考解邏輯模擬）、2027 分版、課序 41 課、匯出順序與 README 新課序。
// 匯出真編譯另見 scripts/verify-export-compile.mjs（javac 真 jar）。
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert";
import { LESSONS, mergeConceptLessons } from "../src/data/robot-course.ts";
import { CONCEPT_LESSONS } from "../src/data/concept-lessons.ts";
import { WPILIB_LESSON_ORDER, buildWpilibProjectFiles } from "../src/lib/wpilib-export.ts";

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log(`ok - ${name}`);
};
const read = (p) => readFileSync(p, "utf8");

const EXPECTED = [
  ["wpilib-1a", "Wpilib1aLesson", 6],
  ["wpilib-1", "Wpilib1Lesson", 6],
  ["git-2", "Git2Lesson", 6],
  ["ir-4a", "Ir4aLesson", 6],
  ["ir-4", "Ir4Lesson", 6],
];

check("registry 階段5 五課登記且 lazy（總 41 課）", () => {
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
  for (const f of ["Wpilib1Lesson", "Git2Lesson", "Ir4Lesson"])
    assert.ok(read(`src/pages/learn/interactive/${f}.tsx`).includes("FinalChallengeSection"), f);
  for (const f of ["Wpilib1aLesson", "Ir4aLesson"]) {
    const src = read(`src/pages/learn/interactive/${f}.tsx`);
    assert.ok(src.includes("isConcept"), `${f} isConcept`);
    assert.ok(!src.includes("FinalChallengeSection"), `${f} 觀念課無模擬驗收`);
  }
});

check("互動試玩：自動時間軸/按鈕綁定模擬並被使用", () => {
  const pg = read("src/pages/learn/interactive/playgrounds.tsx");
  for (const s of ["AutoTimelinePlayground", "ButtonBindingPlayground",
    "預轉省", "latch 住序列", "tx 起始 +13"])
    assert.ok(pg.includes(s), s);
  assert.ok(read("src/pages/learn/interactive/Wpilib1aLesson.tsx").includes("<AutoTimelinePlayground"));
  assert.ok(read("src/pages/learn/interactive/Git2Lesson.tsx").includes("<ButtonBindingPlayground"));
});

check("課序：41 課、階段5 為第 32-37 課、觀念課在綜合課前", () => {
  assert.strictEqual(LESSONS.length, 41);
  LESSONS.forEach((l, i) => assert.strictEqual(l.number, i + 1, l.id));
  assert.deepStrictEqual(LESSONS.slice(31, 37).map((l) => l.id),
    ["wpilib-1a", "wpilib-1", "resources-3", "git-2", "ir-4a", "ir-4"]);
  for (const id of ["wpilib-1a", "ir-4a"]) {
    const concept = LESSONS.find((l) => l.id === id);
    assert.strictEqual(concept.kind, "concept", id);
    assert.strictEqual(concept.stageId, "integration", id);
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

check("教考對齊 wpilib-1a/1：15秒/計分21達標19/門檻/符號/預轉", () => {
  const a = read("src/pages/learn/interactive/Wpilib1aLesson.tsx");
  for (const t of ["15 秒", "逾時保險", "結束條件", "0.35", "0.65", "預轉", "開迴路"])
    assert.ok(a.includes(t), `wpilib-1a ${t}`);
  const s = read("src/pages/learn/interactive/Wpilib1Lesson.tsx");
  for (const t of ["WaypointIndex", "HeadingError", "同號", "19/21", "3500 / 473",
    "Math.abs(error) <= 50", "intake", "0.65"])
    assert.ok(s.includes(t), `wpilib-1 ${t}`);
});

check("教考對齊 git-2：Trigger/latch/indexer停/瞄準負號/組合仲裁", () => {
  const s = read("src/pages/learn/interactive/Git2Lesson.tsx");
  for (const t of ["onTrue", "whileTrue", "toggleOnTrue", "latch", "getAButton",
    "getBButton", "hasBallSensor", "-tx * 0.04", "0.5 秒", "40 秒",
    "Commands.sequence", "子系統需求", "RobotContainer"])
    assert.ok(s.includes(t), `git-2 ${t}`);
});

check("教考對齊 ir-4a/4：Gradle/vendordeps/組裝/清單/分段/換段重置/螺旋綜合關", () => {
  const a = read("src/pages/learn/interactive/Ir4aLesson.tsx");
  for (const t of ["build.gradle", "vendordeps", "REVLib.json", "gradlew",
    "student-history", "README-實機調整", "javac", "GradleRIO 完整 build",
    "匯出檢查清單關卡", "CAN ID"])
    assert.ok(a.includes(t), `ir-4a ${t}`);
  const s = read("src/pages/learn/interactive/Ir4Lesson.tsx");
  for (const t of ["Phase", "21/25", "45 秒", "shootLatch", "lastWaypoint",
    "換段重置", "tx −11", "階段五螺旋綜合關", "GradleRIO 完整 build/部署未在課程環境驗證"])
    assert.ok(s.includes(t), `ir-4 ${t}`);
});

check("2027 分版：alpha 差異標示、不編造規則", () => {
  assert.ok(read("src/pages/learn/interactive/Wpilib1Lesson.tsx").includes("Selectable"));
  assert.ok(read("src/pages/learn/interactive/Git2Lesson.tsx").includes("coroutine"));
  assert.ok(read("src/pages/learn/interactive/Ir4aLesson.tsx").includes("2027.0.0-alpha-8"));
  assert.ok(read("src/pages/learn/interactive/Ir4Lesson.tsx").includes("LimelightLib 2"));
});

check("匯出順序不動（觀念課不進匯出）、README 新課序", () => {
  assert.strictEqual(WPILIB_LESSON_ORDER.length, 19);
  assert.ok(!WPILIB_LESSON_ORDER.includes("wpilib-1a"));
  assert.ok(!WPILIB_LESSON_ORDER.includes("ir-4a"));
  assert.deepStrictEqual(WPILIB_LESSON_ORDER.slice(12, 16),
    ["vision-2", "wpilib-1", "git-2", "ir-4"]);
  const files = buildWpilibProjectFiles({}, "測試");
  const readme = files.find((f) => f.path === "README-實機調整.md").content;
  for (const kw of ["新序 36 ir-4a", "新序 37 ir-4", "新序 32–33、37", "41 課"])
    assert.ok(readme.includes(kw), `README ${kw}`);
});

// ---- 答案邏輯驗證（與模擬驗收同門檻的 JS 對照） ----
check("答案邏輯 計分：自動 21/19 漏一球不達標、完整比賽 25/21", () => {
  assert.strictEqual(5 + 3 * 4 + 2 * 2, 21);
  assert.ok(21 - 4 < 19, "漏進一球 17 < 19");
  assert.strictEqual(5 + 3 * 4 + 4 * 2, 25);
  assert.ok(25 - 4 >= 21, "完整比賽漏自動一球剛好 21");
  // 時間預算：4+6+5=15 無緩衝，預轉省 1.2 → 13.8
  assert.ok(Math.abs(4 + (6 - 1.2) + 5 - 13.8) < 1e-9);
});

check("答案邏輯 符號對照：HeadingError 同號、tx 反號", () => {
  // HeadingError +13（目標在左）→ z 正向左；tx +13（目標在右）→ z 負向右
  assert.ok(Math.max(-0.6, Math.min(0.6, 13 * 0.02)) > 0);
  assert.ok(Math.max(-0.6, Math.min(0.6, -13 * 0.04)) < 0);
});

const flywheelStep = (rpm, voltage) => {
  const steady = Math.max(0, voltage * 473 - 90);
  return rpm + (steady - rpm) * (1 - Math.exp(-0.02 / 0.35));
};

check("答案邏輯 git-2 latch 序列命中、無 latch/早 feed 失敗", () => {
  const sim = (useLatch, feedGate) => {
    let state = 0, hasBall = false, collect = 0, tx = 13, omega = 0, rpm = 0;
    for (let tick = 0; tick < 40 / 0.02; tick++) {
      const t = tick * 0.02;
      const btnA = t >= 1 && t < 1.5;
      const btnB = hasBall && t >= 3 && t < 3.5;
      if (useLatch) {
        if (state === 0 && btnA) state = 1;
        if (state === 1 && hasBall) state = 2;
        if (state === 2 && btnB) state = 3;
      } else {
        state = btnA ? 1 : btnB && hasBall ? 3 : 0;
      }
      const intake = state === 1 ? 0.8 : 0;
      let indexer = state === 1 ? 0.8 : 0;
      const error = 3500 - rpm;
      if (state === 3) {
        const z = Math.max(-0.6, Math.min(0.6, -tx * 0.04));
        omega += (-z * 90 - omega) * (1 - Math.exp(-0.02 / 0.2));
        tx = Math.max(-29.8, Math.min(29.8, tx - omega * 0.02));
        rpm = flywheelStep(rpm, Math.max(0, Math.min(12, 3500 / 473 + error * 0.004)));
        indexer = feedGate
          ? (Math.abs(tx) < 0.7 && Math.abs(error) <= 50 ? 0.8 : 0)
          : 0.8;
      }
      if (!hasBall && intake > 0.3 && indexer > 0.3) {
        if (++collect >= 50) hasBall = true;
      }
      if (indexer > 0.5 && hasBall && state === 3)
        return Math.abs(tx) < 1 && Math.abs(3500 - rpm) <= 100;
    }
    return false;
  };
  assert.ok(sim(true, true), "latch＋守門應命中");
  assert.ok(!sim(false, true), "無 latch 序列做不完");
  assert.ok(!sim(true, false), "早 feed 射偏");
});

check("答案邏輯 ir-4 latch 換段重置：每段重新等 B", () => {
  const run = (resetOnStage) => {
    let shootLatch = false, lastWaypoint = -1;
    const firedAt = [];
    // 階段 3 按 B、階段 5 未按 B；看階段 5 是否誤射
    for (const [waypoint, btnB] of [[3, true], [3, false], [4, false], [5, false]]) {
      if (waypoint !== lastWaypoint) {
        if (resetOnStage) shootLatch = false;
        lastWaypoint = waypoint;
      }
      if (btnB) shootLatch = true;
      const allowed = waypoint === 1 || shootLatch;
      if (waypoint === 5 && allowed) firedAt.push(waypoint);
    }
    return firedAt.length;
  };
  assert.strictEqual(run(true), 0, "換段重置後階段 5 未按 B 不射");
  assert.strictEqual(run(false), 1, "沒重置會誤射（診斷題情境）");
});

console.log(`\n${passed} passed`);
