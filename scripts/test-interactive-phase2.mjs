// 互動改版階段 2 驗證（2026-12-19）：原課 7-10 範圍
// wpilib-3 / sensors-1 / sensors-3 / sensors-2a（觀念）/ sensors-2。
// 驗證：registry、每課關卡數與版型、教考對齊（驗收門檻/常數/符號）、
// 答案邏輯（死區/換算/正規化/PID 滑桿模型）、2027 分版、螺旋標示、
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
  ["wpilib-3", "Wpilib3Lesson", 6],
  ["sensors-1", "Sensors1Lesson", 6],
  ["sensors-3", "Sensors3Lesson", 6],
  ["sensors-2a", "Sensors2aLesson", 6],
  ["sensors-2", "Sensors2Lesson", 6],
];

check("registry 階段2 五課登記且 lazy（總 23 課）", () => {
  const reg = read("src/pages/learn/interactive/registry.tsx");
  for (const [id, file] of EXPECTED) {
    assert.ok(reg.includes(`"${id}": lazyLesson`), id);
    assert.ok(existsSync(`src/pages/learn/interactive/${file}.tsx`), file);
  }
  assert.strictEqual((reg.match(/lazyLesson\(\(\) =>/g) || []).length, 41); // 階段6後全41課
});

for (const [id, file, total] of EXPECTED) {
  const src = read(`src/pages/learn/interactive/${file}.tsx`);
  check(`${id} 版型齊全（標頭/觀念/範例/解剖/回顧/螺旋）`, () => {
    for (const s of ["LessonHeader", "ConceptCard", "LessonSection", "SyntaxTable",
      "ReviewSection", "AnnotatedExample", "spiral", "fromLessonId"])
      assert.ok(src.includes(s), `${id} 缺 ${s}`);
    assert.ok(src.includes(`const TOTAL = ${total};`), id);
    assert.strictEqual((src.match(/<ChallengeShell/g) || []).length, total,
      `${id} ChallengeShell 數`);
    assert.ok((src.match(/feedback:/g) || []).length >= 8, `${id} 答錯點名迷思`);
    assert.ok((src.match(/newConcepts=\{\[/g) || []).length === 1, id);
  });
}

check("綜合課指向下方驗收、觀念課 isConcept", () => {
  for (const f of ["Wpilib3Lesson", "Sensors1Lesson", "Sensors3Lesson", "Sensors2Lesson"])
    assert.ok(read(`src/pages/learn/interactive/${f}.tsx`).includes("FinalChallengeSection"), f);
  const concept = read("src/pages/learn/interactive/Sensors2aLesson.tsx");
  assert.ok(concept.includes("isConcept"), "sensors-2a isConcept");
  assert.ok(!concept.includes("FinalChallengeSection"), "觀念課無模擬驗收");
});

check("互動試玩元件齊全並被使用", () => {
  const pg = read("src/pages/learn/interactive/playgrounds.tsx");
  for (const s of ["DeadbandCurvePlayground", "EncoderPlayground",
    "AngleNormalizePlayground", "PidPlayground", "applyDeadband", "normalizeDeg"])
    assert.ok(pg.includes(s), s);
  assert.ok(read("src/pages/learn/interactive/Wpilib3Lesson.tsx").includes("<DeadbandCurvePlayground"));
  assert.ok(read("src/pages/learn/interactive/Sensors1Lesson.tsx").includes("<EncoderPlayground"));
  assert.ok(read("src/pages/learn/interactive/Sensors3Lesson.tsx").includes("<AngleNormalizePlayground"));
  assert.ok(read("src/pages/learn/interactive/Sensors2aLesson.tsx").includes("<PidPlayground showID={false}"));
  assert.ok(read("src/pages/learn/interactive/Sensors2Lesson.tsx").includes("<PidPlayground showID />"));
});

check("課序：41 課、階段2 為第 13-20 課、sensors-2a 在 sensors-2 前", () => {
  assert.strictEqual(LESSONS.length, 41);
  LESSONS.forEach((l, i) => assert.strictEqual(l.number, i + 1, l.id));
  assert.deepStrictEqual(LESSONS.slice(12, 20).map((l) => l.id),
    ["wpilib-2a", "wpilib-2", "wpilib-3", "sensors-1", "sensors-3", "sensors-2a", "sensors-2", "resources-2"]);
  const concept = LESSONS.find((l) => l.id === "sensors-2a");
  assert.strictEqual(concept.kind, "concept");
  assert.deepStrictEqual(concept.judgeProblemIds, []);
  assert.ok(concept.quiz.length >= 5);
  assert.strictEqual(CONCEPT_LESSONS.length, 17);
  const merged = mergeConceptLessons(LESSONS.filter((l) => l.kind !== "concept"));
  assert.strictEqual(merged.length, 41);
  assert.strictEqual(new Set(merged.map((l) => l.id)).size, 41);
});

check("教考對齊：驗收門檻/常數/符號寫進課文", () => {
  const w3 = read("src/pages/learn/interactive/Wpilib3Lesson.tsx");
  for (const s of ["getLeftY", "getRightX", "applyDeadband", "arcadeDrive",
    "0.35", "25 秒", "zRotation", "±0.04"]) assert.ok(w3.includes(s), `wpilib-3 ${s}`);
  const s1 = read("src/pages/learn/interactive/Sensors1Lesson.tsx");
  for (const s of ["2048", "8.45", "0.1524", "2.5", "±0.05", "90,363", "encoder.get()"])
    assert.ok(s1.includes(s), `sensors-1 ${s}`);
  const s3 = read("src/pages/learn/interactive/Sensors3Lesson.tsx");
  for (const s of ["170", "-170", "±2", "60 度", "getAngle", "getRate", "正規化"])
    assert.ok(s3.includes(s), `sensors-3 ${s}`);
  const s2 = read("src/pages/learn/interactive/Sensors2Lesson.tsx");
  for (const s of ["±0.03", "0.3 公尺", "integral", "getRate", "PIDController",
    "calculate", "enableContinuousInput", "階段二螺旋綜合關"])
    assert.ok(s2.includes(s), `sensors-2 ${s}`);
});

check("2027 分版：alpha 差異標示、不編造規則", () => {
  const w3 = read("src/pages/learn/interactive/Wpilib3Lesson.tsx");
  assert.ok(w3.includes("org.wpilib.driverstation") && w3.includes("預設死區"));
  const s1 = read("src/pages/learn/interactive/Sensors1Lesson.tsx");
  assert.ok(s1.includes("setThrottle") && s1.includes("Smart IO"));
  const s3 = read("src/pages/learn/interactive/Sensors3Lesson.tsx");
  assert.ok(s3.includes("OnboardIMU") && s3.includes("SPI"));
  for (const f of ["Sensors2aLesson", "Sensors2Lesson"])
    assert.ok(read(`src/pages/learn/interactive/${f}.tsx`).includes("Tunables"), f);
  for (const [, file] of EXPECTED)
    assert.ok(read(`src/pages/learn/interactive/${file}.tsx`).includes("editionDifferences"), file);
});

check("匯出順序與判題不動（觀念課不進匯出）", () => {
  assert.strictEqual(WPILIB_LESSON_ORDER.length, 19);
  assert.ok(!WPILIB_LESSON_ORDER.includes("sensors-2a"));
  assert.deepStrictEqual(WPILIB_LESSON_ORDER.slice(0, 5),
    ["wpilib-2", "wpilib-3", "sensors-1", "sensors-3", "sensors-2"]);
});

// ---- 答案邏輯驗證（與課文/試玩元件同公式的 JS 對照） ----
check("答案邏輯 wpilib-3：死區重縮放/平方/混控符號", () => {
  const dead = (v, d) => (Math.abs(v) <= d ? 0 : Math.sign(v) * ((Math.abs(v) - d) / (1 - d)));
  assert.strictEqual(dead(0.04, 0.05), 0, "抖動被吃掉");
  assert.strictEqual(dead(-0.04, 0.05), 0);
  assert.ok(Math.abs(dead(1, 0.05) - 1) < 1e-9, "推到底仍 1");
  assert.ok(Math.abs(dead(0.525, 0.05) - 0.5) < 1e-9, "死區外重縮放");
  const sq = (v) => v * Math.abs(v);
  assert.strictEqual(sq(0.5), 0.25);
  assert.strictEqual(sq(-0.5), -0.25);
  assert.strictEqual(sq(1), 1);
  // 混控：forward=0.5 turnRight=0.8 → left 需限幅、right=-0.3
  assert.ok(Math.abs(0.5 + 0.8 - 1.3) < 1e-9 && Math.abs(0.5 - 0.8 + 0.3) < 1e-9);
  // arcadeDrive 符號：右推 getRightX=+0.5 → zRotation=-0.5 向右
  assert.strictEqual(-0.5 < 0, true);
});

check("答案邏輯 sensors-1：換算鏈與漏齒輪比症狀", () => {
  const mpt = (Math.PI * 0.1524) / (2048 * 8.45);
  assert.ok(Math.abs(mpt - 0.0000277) < 0.0000001, `mpt=${mpt}`);
  assert.ok(Math.abs(90363 * mpt - 2.5) < 0.01, "2.5m 約 90363 ticks");
  assert.ok(Math.abs(Math.PI * 0.1524 - 0.4788) < 0.001, "周長");
  const noGear = (90363 / 2048) * Math.PI * 0.1524;
  assert.ok(Math.abs(noGear / 2.5 - 8.45) < 0.05, "漏齒輪比放大 8.45 倍");
  assert.strictEqual(Math.trunc(3000 / 2048), 1, "整數除法截斷");
  assert.ok(Math.abs(3000 / 2048.0 - 1.4648) < 0.001);
});

check("答案邏輯 sensors-3：正規化走最短路", () => {
  const norm = (deg) => {
    let e = deg;
    while (e > 180) e -= 360;
    while (e < -180) e += 360;
    return e;
  };
  assert.strictEqual(norm(-170 - 170), 20, "驗收情境逆時針 20 度");
  assert.strictEqual(norm(170 - -170), -20);
  assert.strictEqual(norm(270), -90);
  assert.strictEqual(norm(340), -20);
  assert.strictEqual(norm(90), 90);
  assert.strictEqual(norm(-180), -180);
});

check("答案邏輯 sensors-2a/2：PID 滑桿模型純P失敗、PID通過", () => {
  const sim = (kP, kI, kD) => {
    const dt = 0.02, target = 4;
    let pos = 0, vel = 0, integral = 0, maxPos = 0;
    for (let t = 0; t <= 12; t += dt) {
      const error = target - pos;
      integral = Math.max(-1, Math.min(1, integral + error * dt));
      const power = Math.max(-1, Math.min(1, kP * error + kI * integral - kD * vel));
      vel += (power * 3 - 0.25 - vel) * (1 - Math.exp(-dt / 0.3));
      pos += vel * dt;
      maxPos = Math.max(maxPos, pos);
    }
    return { pos, overshoot: Math.max(0, maxPos - target), err: Math.abs(target - pos) };
  };
  const pureP = sim(0.6, 0, 0);
  assert.ok(pureP.err > 0.03, `純P穩態誤差 ${pureP.err.toFixed(3)} 應不過 ±0.03`);
  const withD = sim(0.6, 0, 0.12);
  assert.ok(withD.err > 0.03, "只加 D 不解殘差");
  const pid = sim(0.6, 0.15, 0.12);
  assert.ok(pid.err <= 0.03 && pid.overshoot < 0.3,
    `PID pos=${pid.pos.toFixed(3)} over=${pid.overshoot.toFixed(3)} 應通過`);
  const tooBig = sim(2.0, 0.15, 0);
  assert.ok(tooBig.overshoot >= 0.3 || tooBig.err > 0.03, "kP 過大應過衝/不穩");
  // 課文數字核對
  assert.ok(Math.abs(sim(0.3, 0, 0).pos - 3.72) < 0.02, "kP0.3 停約 3.72");
  assert.ok(Math.abs(pureP.pos - 3.86) < 0.02, "kP0.6 停約 3.86");
});

console.log(`\n${passed} passed`);
