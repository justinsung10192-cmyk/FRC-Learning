// 互動改版階段 3 驗證（2026-12-19）：新序 19-23 進球與輸送
// ir-3 / command-1a（觀念）/ command-1 / command-2a（觀念）/ command-2。
// 驗證：registry、每課關卡數與版型、教考對齊（驗收門檻/常數/符號、
// Command vs periodic 關係）、答案邏輯（邊緣計數/狀態機轉移/
// 三課參考解模擬通過、錯誤寫法失敗）、2027 分版、螺旋標示、
// 觀念課注入順序、匯出順序不動。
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
  ["ir-3", "Ir3Lesson", 6],
  ["command-1a", "Command1aLesson", 6],
  ["command-1", "Command1Lesson", 6],
  ["command-2a", "Command2aLesson", 6],
  ["command-2", "Command2Lesson", 6],
];

check("registry 階段3 五課登記且 lazy（總 23 課）", () => {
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
  for (const f of ["Ir3Lesson", "Command1Lesson", "Command2Lesson"])
    assert.ok(read(`src/pages/learn/interactive/${f}.tsx`).includes("FinalChallengeSection"), f);
  for (const f of ["Command1aLesson", "Command2aLesson"]) {
    const src = read(`src/pages/learn/interactive/${f}.tsx`);
    assert.ok(src.includes("isConcept"), `${f} isConcept`);
    assert.ok(!src.includes("FinalChallengeSection"), `${f} 觀念課無模擬驗收`);
  }
});

check("互動試玩：邊緣波形＋狀態機轉移圖並被使用", () => {
  const pg = read("src/pages/learn/interactive/playgrounds.tsx");
  for (const s of ["EdgeDetectPlayground", "StateMachinePlayground",
    "上升邊緣計數", "STATE_INFO"])
    assert.ok(pg.includes(s), s);
  assert.ok(read("src/pages/learn/interactive/Command1aLesson.tsx").includes("<EdgeDetectPlayground"));
  assert.ok(read("src/pages/learn/interactive/Command2aLesson.tsx").includes("<StateMachinePlayground"));
});

check("課序：41 課、階段3 為第 21-25 課、觀念課在綜合課前", () => {
  assert.strictEqual(LESSONS.length, 41);
  LESSONS.forEach((l, i) => assert.strictEqual(l.number, i + 1, l.id));
  assert.deepStrictEqual(LESSONS.slice(20, 25).map((l) => l.id),
    ["ir-3", "command-1a", "command-1", "command-2a", "command-2"]);
  for (const id of ["command-1a", "command-2a"]) {
    const concept = LESSONS.find((l) => l.id === id);
    assert.strictEqual(concept.kind, "concept", id);
    assert.strictEqual(concept.stageId, "intake", id);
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

check("教考對齊 ir-3：門檻/範圍/失敗條件寫進課文", () => {
  const s = read("src/pages/learn/interactive/Ir3Lesson.tsx");
  for (const t of ["2.2", "0.65", "5.5", "15 秒", "hasBallSensor", "BallDistance",
    "arcadeDrive", "> 0.3", "0.55", "DigitalInput(1)"])
    assert.ok(s.includes(t), `ir-3 ${t}`);
});

check("教考對齊 command-1a/1：邊緣/計數/存滿停機/Command vs periodic", () => {
  const a = read("src/pages/learn/interactive/Command1aLesson.tsx");
  for (const t of ["now && !prevSensor", "prevSensor = now", "DigitalInput(0)",
    "上升邊緣", "下降邊緣", "Trigger"])
    assert.ok(a.includes(t), `command-1a ${t}`);
  const s = read("src/pages/learn/interactive/Command1Lesson.tsx");
  for (const t of ["sensorA", "incomingSensor", "BallsStored", "0.4 秒", "0.6 秒",
    "維持 4 秒", "30 秒", "溢出", "addRequirements", "initialize", "execute",
    "isFinished", "end(", "periodic", "容器"])
    assert.ok(s.includes(t), `command-1 ${t}`);
});

check("教考對齊 command-2a/2：狀態機/防卡球/群組/螺旋綜合關", () => {
  const a = read("src/pages/learn/interactive/Command2aLesson.tsx");
  for (const t of ["enum State", "INTAKING", "INDEXING", "FULL", "switch (state)",
    "break", "轉移"])
    assert.ok(a.includes(t), `command-2a ${t}`);
  const s = read("src/pages/learn/interactive/Command2Lesson.tsx");
  for (const t of ["hasBallAtIntakeSensor", "sensorA", "2 秒", "40 秒", "0.4 秒",
    "0.8 秒", "卡球", "SequentialCommandGroup", "ParallelCommandGroup",
    "階段三螺旋綜合關", "反轉"])
    assert.ok(s.includes(t), `command-2 ${t}`);
});

check("2027 分版：alpha 差異標示、不編造規則", () => {
  assert.ok(read("src/pages/learn/interactive/Ir3Lesson.tsx").includes("setThrottle"));
  assert.ok(read("src/pages/learn/interactive/Command1aLesson.tsx").includes("org.wpilib.hardware"));
  assert.ok(read("src/pages/learn/interactive/Command1Lesson.tsx").includes("Commands v3"));
  assert.ok(read("src/pages/learn/interactive/Command2aLesson.tsx").includes("coroutine"));
  assert.ok(read("src/pages/learn/interactive/Command2Lesson.tsx").includes("coroutine"));
});

check("匯出順序不動（觀念課不進匯出）", () => {
  assert.strictEqual(WPILIB_LESSON_ORDER.length, 19);
  assert.ok(!WPILIB_LESSON_ORDER.includes("command-1a"));
  assert.ok(!WPILIB_LESSON_ORDER.includes("command-2a"));
  assert.deepStrictEqual(WPILIB_LESSON_ORDER.slice(5, 8),
    ["ir-3", "command-1", "command-2"]);
});

// ---- 答案邏輯驗證（與課文/模擬驗收同門檻的 JS 對照） ----
check("答案邏輯 command-1a：邊緣計數 vs 數狀態", () => {
  const seq = [0, 0, 1, 1, 1, 0, 1, 1, 0];
  let prev = 0, edges = 0;
  for (const now of seq) {
    if (now && !prev) edges++;
    prev = now;
  }
  assert.strictEqual(edges, 2, "上升邊緣 2 次");
  assert.strictEqual(seq.filter(Boolean).length, 5, "數狀態得 5（錯誤）");
  // 球擋 1 秒 = 50 圈：邊緣 1、數狀態 50
  let p2 = 0, e2 = 0;
  for (let i = 0; i < 50; i++) { if (1 && !p2) e2++; p2 = 1; }
  assert.strictEqual(e2, 1);
  // prev 宣告成區域變數：每圈重置 → 50 次
  let e3 = 0;
  for (let i = 0; i < 50; i++) { const prevLocal = 0; if (1 && !prevLocal) e3++; }
  assert.strictEqual(e3, 50, "prev 區域變數退化成數狀態");
});

check("答案邏輯 command-2a：狀態機轉移與非法轉移擋下", () => {
  let state = "IDLE", balls = 0;
  const fire = (ev) => {
    if (ev === "start" && state === "IDLE") state = "INTAKING";
    else if (ev === "ballAtIntake" && state === "INTAKING") state = "INDEXING";
    else if (ev === "ballStored" && state === "INDEXING") {
      balls++;
      state = balls >= 5 ? "FULL" : "INTAKING";
    } else if (ev === "shoot" && state === "FULL") {
      balls--; state = "INTAKING";
    }
    return state;
  };
  assert.strictEqual(fire("ballStored"), "IDLE", "非法轉移擋下");
  fire("start");
  for (let i = 0; i < 5; i++) { fire("ballAtIntake"); fire("ballStored"); }
  assert.strictEqual(state, "FULL");
  assert.strictEqual(balls, 5);
  assert.strictEqual(fire("start"), "FULL", "滿球不能開始取球");
  assert.strictEqual(fire("shoot"), "INTAKING", "射掉一顆恢復");
  assert.strictEqual(balls, 4);
});

check("答案邏輯 ir-3：參考解吸到球、沒開 intake 推走失敗", () => {
  const sim = (control) => {
    let robotX = 0, v = 0, ballX = 2.2, hasBall = 0;
    for (let tick = 0; tick < 15 / 0.02; tick++) {
      const { intake, drive } = control(ballX - robotX, hasBall);
      v += (drive * 3 - v) * (1 - Math.exp(-0.02 / 0.3));
      robotX += v * 0.02;
      const dist = ballX - robotX;
      if (!hasBall) {
        if (intake > 0.3 && dist <= 0.65 && dist >= -0.1) {
          const mouth = robotX + 0.32;
          ballX += Math.max(-1.4 * 0.02, Math.min(1.4 * 0.02, mouth - ballX));
          if (Math.abs(ballX - mouth) <= 0.1) hasBall = 1;
        } else if (dist < 0.38 && dist > -0.5 && v > 0.02) {
          ballX = robotX + 0.38;
        }
      }
      if (hasBall) return { passed: true, t: tick * 0.02 };
      if (ballX > 5.5) return { passed: false, why: "pushed" };
    }
    return { passed: false, why: "timeout" };
  };
  const ref = sim((d, h) => h
    ? { intake: 0, drive: 0 }
    : { intake: 0.8, drive: Math.max(-0.4, Math.min(0.65, d * 0.55)) });
  assert.ok(ref.passed && ref.t < 15, `參考解應通過 t=${ref.t}`);
  const noIntake = sim(() => ({ intake: 0, drive: 0.8 }));
  assert.ok(!noIntake.passed, "沒開 intake 應失敗");
});

check("答案邏輯 command-1：參考解存滿停機、滿球不停溢出", () => {
  const sim = (control) => {
    let stored = 0, staging = false, queue = 0, supplied = 0;
    let nextArrival = 50, enter = 0, index = 0, hold = 0;
    for (let tick = 0; tick < 30 / 0.02; tick++) {
      const { intake, indexer } = control(staging ? 1 : 0, stored, queue > 0 ? 1 : 0);
      if (tick >= nextArrival && supplied < 8) { queue++; supplied++; nextArrival += 150; }
      if (staging && indexer > 0.3 && ++index >= 30) { staging = false; stored++; index = 0; }
      let overflow = false;
      if (queue > 0 && !staging && intake > 0.3 && ++enter >= 20) {
        queue--; staging = true; enter = 0;
        if (stored >= 5) overflow = true;
      }
      if (stored >= 5) hold = intake > 0.3 ? 0 : hold + 1;
      if (overflow) return { passed: false, why: "overflow" };
      if (stored >= 5 && hold >= 200) return { passed: true, t: tick * 0.02 };
    }
    return { passed: false, why: "timeout", stored };
  };
  const ref = sim((sensorA, stored) => ({
    indexer: sensorA ? 0.8 : 0,
    intake: stored < 5 ? 0.8 : 0,
  }));
  assert.ok(ref.passed, `參考解應通過 t=${ref.t}`);
  const alwaysIntake = sim((sensorA) => ({ indexer: sensorA ? 0.8 : 0, intake: 0.8 }));
  assert.ok(!alwaysIntake.passed, "滿球不停 intake 應溢出/不過");
});

check("答案邏輯 command-2：參考解不卡、等 sensorA 卡球", () => {
  const sim = (control) => {
    let stored = 0, hasBall = false, queue = 0, supplied = 0;
    let nextArrival = 25, enter = 0, index = 0, jam = 0;
    const sensorNow = () => (hasBall && index >= 10 && index < 40 ? 1 : 0);
    for (let tick = 0; tick < 40 / 0.02; tick++) {
      const { intake, indexer } = control(hasBall ? 1 : 0, stored, sensorNow());
      if (tick >= nextArrival && supplied < 8) { queue++; supplied++; nextArrival += 100; }
      if (queue > 0 && !hasBall && intake > 0.3 && ++enter >= 20) {
        queue--; hasBall = true; enter = 0; index = 0; jam = 0;
      }
      if (hasBall && indexer > 0.3) {
        jam = 0;
        if (++index >= 40) { hasBall = false; stored++; index = 0; }
      } else if (hasBall) jam++;
      if (stored >= 5) return { passed: true, t: tick * 0.02 };
      if (jam > 100) return { passed: false, why: "jam" };
    }
    return { passed: false, why: "timeout", stored };
  };
  const ref = sim((hasBall, stored) => hasBall
    ? { intake: 0, indexer: 0.8 }
    : { intake: stored < 5 ? 0.8 : 0, indexer: 0 });
  assert.ok(ref.passed, `參考解應通過 t=${ref.t}`);
  const waitSensorA = sim((hasBall, stored, sensorA) => ({
    intake: stored < 5 ? 0.8 : 0,
    indexer: sensorA ? 0.8 : 0,
  }));
  assert.ok(!waitSensorA.passed && waitSensorA.why === "jam",
    "等 sensorA 亮才開 indexer 應卡球");
});

console.log(`\n${passed} passed`);
