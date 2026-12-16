// 繪圖組（Fusion）與加工組課程內容驗證。
// 用法：node scripts/test-track-content.mjs
//
// Node >= 22.12 內建型別剝離可直接 import .ts（與 test-robot-course.mjs 相同方法）；
// 前提是課程檔只用可剝離的型別語法（interface、type、型別註記、import type）。
//
// 驗證範圍：
// - 課數（各 10 課）、id 唯一且前綴／編號連續
// - 每課欄位完整：title/summary/task 非空、content >= 6 段實質講解、checklist >= 3 項
// - quiz 每課 3-5 題、選項不重複、answer 索引合法、explanation 非空
// - acceptance 合法值；sim 課 simId/simIds 合法；geometry 課 geometrySpec 合理
// - 安全課（machining-1）quiz 標記 mustPassAll 且含 safety-hazard 模擬
// - 規格要求的 sim 覆蓋與 geometry 課數（>= 2）

import { FUSION_LESSONS } from "../src/data/fusion-course.ts";
import { MACHINING_LESSONS } from "../src/data/machining-course.ts";
import { ELECTRICAL_LESSONS } from "../src/data/electrical-course.ts";
import { COMPETITION_LESSONS } from "../src/data/competition-course.ts";
import { OUTREACH_LESSONS } from "../src/data/outreach-course.ts";

const LEGAL_ACCEPTANCE = new Set(["quiz", "sim", "geometry", "signoff"]);
import { SIM_IDS } from "../src/components/track-sims/sim-logic.ts";
const LEGAL_SIM_IDS = new Set(SIM_IDS);

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log("  ✓ " + name + (detail ? " — " + detail : ""));
  } else {
    failed += 1;
    failures.push(name);
    console.log("  ✗ " + name + (detail ? " — " + detail : ""));
  }
}

const tracks = [
  { name: "fusion", lessons: FUSION_LESSONS, prefix: "fusion-", count: 10 },
  { name: "machining", lessons: MACHINING_LESSONS, prefix: "machining-", count: 9 },
  { name: "electrical", lessons: ELECTRICAL_LESSONS, prefix: "electrical-", count: 8 },
  { name: "competition", lessons: COMPETITION_LESSONS, prefix: "competition-", count: 8 },
  { name: "outreach", lessons: OUTREACH_LESSONS, prefix: "outreach-", count: 6 },
];
const allLessons = tracks.flatMap((t) => t.lessons);

console.log("\n== 課數與 id ==");
for (const { name, lessons, prefix, count } of tracks) {
  check(`${name} 課數為 ${count}`, lessons.length === count, `實際 ${lessons.length}`);
  lessons.forEach((lesson, i) => {
    check(
      `${name} 第 ${i + 1} 課 id/number`,
      lesson.id === `${prefix}${i + 1}` && lesson.number === i + 1,
      `${lesson.id} / ${lesson.number}`,
    );
  });
}
const ids = allLessons.map((l) => l.id);
check("全部 id 唯一", new Set(ids).size === ids.length, ids.join(", "));

console.log("\n== 每課欄位完整性 ==");
for (const lesson of allLessons) {
  const tag = lesson.id;
  check(
    `${tag} title/summary/task 非空`,
    [lesson.title, lesson.summary, lesson.task].every(
      (s) => typeof s === "string" && s.trim().length >= 4,
    ),
  );
  check(
    `${tag} content >= 6 段實質講解`,
    Array.isArray(lesson.content) &&
      lesson.content.length >= 6 &&
      lesson.content.every((p) => typeof p === "string" && p.trim().length >= 40),
    `段數 ${lesson.content?.length}，總字數 ${lesson.content?.join("").length}`,
  );
  check(
    `${tag} checklist >= 3 項`,
    Array.isArray(lesson.checklist) &&
      lesson.checklist.length >= 3 &&
      lesson.checklist.every((c) => typeof c === "string" && c.trim().length >= 4),
    `項數 ${lesson.checklist?.length}`,
  );
  check(`${tag} acceptance 合法`, LEGAL_ACCEPTANCE.has(lesson.acceptance), lesson.acceptance);
}

console.log("\n== quiz 完整性 ==");
for (const lesson of allLessons) {
  const quiz = lesson.quiz ?? [];
  check(`${lesson.id} 題庫 8-12 題`, quiz.length >= 8 && quiz.length <= 12, `題數 ${quiz.length}`);
  quiz.forEach((q, i) => {
    const ok =
      typeof q.question === "string" &&
      q.question.trim().length >= 4 &&
      Array.isArray(q.options) &&
      q.options.length >= 3 &&
      q.options.every((o) => typeof o === "string" && o.trim().length > 0) &&
      new Set(q.options).size === q.options.length &&
      Number.isInteger(q.answer) &&
      q.answer >= 0 &&
      q.answer < q.options.length &&
      typeof q.explanation === "string" &&
      q.explanation.trim().length >= 4 &&
      typeof q.hint === "string" &&
      q.hint.trim().length >= 4;
    check(`${lesson.id} quiz[${i}] 題目/選項不重複/answer 索引/explanation/hint`, ok);
  });
  const questions = quiz.map((q) => q.question);
  check(`${lesson.id} quiz 題目不重複`, new Set(questions).size === questions.length);
}

console.log("\n== acceptance 與 simId / geometrySpec 對應 ==");
for (const lesson of allLessons) {
  const simIds = lesson.simIds ?? (lesson.simId ? [lesson.simId] : []);
  if (lesson.acceptance === "sim") {
    check(
      `${lesson.id} sim 課有合法 simId`,
      typeof lesson.simId === "string" && LEGAL_SIM_IDS.has(lesson.simId),
      String(lesson.simId),
    );
  }
  if (simIds.length > 0) {
    check(
      `${lesson.id} simIds 全部合法`,
      simIds.every((s) => LEGAL_SIM_IDS.has(s)),
      simIds.join(", "),
    );
    check(
      `${lesson.id} simIds[0] 與 simId 一致`,
      simIds[0] === lesson.simId,
      `${simIds[0]} vs ${lesson.simId}`,
    );
    check(
      `${lesson.id} simIds 不重複`,
      new Set(simIds).size === simIds.length,
    );
  }
  if (lesson.acceptance === "geometry") {
    const spec = lesson.geometrySpec;
    const bboxOk =
      spec &&
      Array.isArray(spec.bboxMm) &&
      spec.bboxMm.length === 3 &&
      spec.bboxMm.every((v) => typeof v === "number" && v > 0);
    const bboxVolume = bboxOk ? spec.bboxMm[0] * spec.bboxMm[1] * spec.bboxMm[2] : 0;
    check(
      `${lesson.id} geometrySpec 合理`,
      Boolean(
        spec &&
          typeof spec.name === "string" &&
          spec.name.trim().length > 0 &&
          bboxOk &&
          typeof spec.bboxTolMm === "number" &&
          spec.bboxTolMm > 0 &&
          spec.bboxTolMm < Math.min(...spec.bboxMm) &&
          typeof spec.volumeTolPct === "number" &&
          spec.volumeTolPct > 0 &&
          spec.volumeTolPct <= 10 &&
          (spec.volumeMm3 === undefined ||
            (typeof spec.volumeMm3 === "number" &&
              spec.volumeMm3 > 0 &&
              spec.volumeMm3 < bboxVolume)) &&
          typeof spec.note === "string" &&
          spec.note.trim().length >= 4,
      ),
      spec
        ? `${spec.name} bbox=${spec.bboxMm.join("×")} tol=${spec.bboxTolMm} vol=${spec.volumeMm3}±${spec.volumeTolPct}%`
        : "缺 geometrySpec",
    );
  }
  if (lesson.acceptance === "signoff") {
    check(
      `${lesson.id} signoff 課附 checklist`,
      Array.isArray(lesson.checklist) && lesson.checklist.length >= 3,
    );
  }
}

console.log("\n== 安全課必過標記 ==");
const safety = MACHINING_LESSONS[0];
check("machining-1 為安全課且 acceptance=quiz", safety.id === "machining-1" && safety.acceptance === "quiz");
check("machining-1 mustPassAll=true（quiz 全對才通過）", safety.mustPassAll === true);
check(
  "machining-1 含 safety-hazard 危害辨識 sim",
  (safety.simIds ?? []).includes("safety-hazard"),
);
check(
  "mustPassAll 僅加工安全、配電安全、氣動安全三課",
  JSON.stringify(allLessons.filter((l) => l.mustPassAll === true).map((l) => l.id)) ===
    JSON.stringify(["machining-1", "electrical-1", "electrical-6"]),
  allLessons.filter((l) => l.mustPassAll === true).map((l) => l.id).join(","),
);

console.log("\n== 規格覆蓋 ==");
const usedSimIds = new Set(
  allLessons.flatMap((l) => l.simIds ?? (l.simId ? [l.simId] : [])),
);
for (const required of LEGAL_SIM_IDS) {
  check(`sim 覆蓋 ${required}`, usedSimIds.has(required));
}
const geometryLessons = allLessons.filter((l) => l.acceptance === "geometry");
check("geometry 課 >= 2", geometryLessons.length >= 2, geometryLessons.map((l) => l.id).join(", "));
for (const { name, lessons } of tracks) {
  const mix = {};
  for (const l of lessons) mix[l.acceptance] = (mix[l.acceptance] ?? 0) + 1;
  check(
    `${name} 驗收方式混合`,
    Object.keys(mix).length >= (name === "machining" ? 2 : 3), // 加工僅教原理：quiz+sim
    Object.entries(mix).map(([k, v]) => `${k}:${v}`).join(" "),
  );
}
const measurement = MACHINING_LESSONS.find((l) => l.id === "machining-3");
check(
  "machining-3 同時含 caliper 與 micrometer",
  (measurement?.simIds ?? []).includes("caliper") &&
    (measurement?.simIds ?? []).includes("micrometer"),
);

console.log("\n== 加工組題目品質（2026-12-15 重審防回歸） ==");
{
  const quiz = MACHINING_LESSONS.flatMap((l) => l.quiz ?? []);
  const positions = [0, 0, 0, 0];
  let uniquelyLongest = 0;
  for (const q of quiz) {
    positions[q.answer] += 1;
    const lens = q.options.map((o) => o.length);
    if (lens[q.answer] === Math.max(...lens) && lens.filter((x) => x === Math.max(...lens)).length === 1) {
      uniquelyLongest += 1;
    }
  }
  check(
    "加工 quiz 正解位置平衡（每位置 15%–40%）",
    positions.every((n) => n / quiz.length >= 0.15 && n / quiz.length <= 0.4),
    `題數 ${quiz.length}，位置分布 ${positions.join("/")}`,
  );
  check(
    "加工 quiz 正解非壓倒性最長（唯一最長 ≤ 60%）",
    uniquelyLongest / quiz.length <= 0.6,
    `唯一最長 ${uniquelyLongest}/${quiz.length}`,
  );
  const lesson2 = MACHINING_LESSONS.find((l) => l.id === "machining-3");
  check(
    "machining-3 量具選用與十分之一法則一致（±0.05→千分尺）",
    lesson2.content.join("").includes("十分之一法則") &&
      lesson2.quiz.some((q) => q.question.includes("±0.05") && q.options[q.answer].includes("千分尺（分辨力 0.01")),
  );
  const lesson4 = MACHINING_LESSONS.find((l) => l.id === "machining-8");
  check(
    "machining-8 課文有教沉孔沉頭（對應 counterbore-countersink 模擬）",
    lesson4.content.join("").includes("沉孔") && lesson4.content.join("").includes("90°"),
  );
  const lesson10 = MACHINING_LESSONS.find((l) => l.id === "machining-3");
  check(
    "machining-3 課文有教高度規（測量工具）",
    lesson10.content.join("").includes("高度規"),
  );
}

console.log("\n== 繪圖組 quiz 答案分布與幾何規格（防可猜） ==");
{
  const fusionQuiz = FUSION_LESSONS.flatMap((l) => l.quiz ?? []);
  const dist = [0, 1, 2, 3].map(
    (i) => fusionQuiz.filter((q) => q.answer === i).length,
  );
  check(
    "fusion quiz 答案位置分布均衡（每位置 15–35%）",
    dist.every((n) => n >= fusionQuiz.length * 0.15 && n <= fusionQuiz.length * 0.35),
    `共 ${fusionQuiz.length} 題，分布 ${dist.join("/")}`,
  );
  const uniquelyLongest = fusionQuiz.filter((q) => {
    const lens = q.options.map((o) => [...o].length);
    const max = Math.max(...lens);
    return lens[q.answer] === max && lens.filter((n) => n === max).length === 1;
  }).length;
  check(
    "fusion quiz 正解不是多半最長選項（唯一最長 <= 40%）",
    uniquelyLongest <= fusionQuiz.length * 0.4,
    `唯一最長 ${uniquelyLongest}/${fusionQuiz.length}`,
  );
  const spacer = FUSION_LESSONS.find((l) => l.id === "fusion-4")?.geometrySpec;
  const spacerVol = Math.PI * (15 ** 2 - 6.4 ** 2) * 40; // Ø30/Ø12.8/長40
  check(
    "fusion-4 軸套體積規格與 Ø12.8 內孔公式一致",
    Math.abs((spacer?.volumeMm3 ?? 0) - spacerVol) <= 1,
    `規格 ${spacer?.volumeMm3}，公式 ${spacerVol.toFixed(1)}`,
  );
  const plate = FUSION_LESSONS.find((l) => l.id === "fusion-5")?.geometrySpec;
  const plateVol =
    100 * 60 * 6 -
    4 * Math.PI * 3.25 ** 2 * 6 -
    4 * (6 * 6 - (Math.PI * 6 ** 2) / 4) * 6;
  check(
    "fusion-5 支架體積規格與孔/R6 公式一致",
    Math.abs((plate?.volumeMm3 ?? 0) - plateVol) <= 1,
    `規格 ${plate?.volumeMm3}，公式 ${plateVol.toFixed(1)}`,
  );
}

console.log("\n== 新增主線題目品質（正解平衡/非最長） ==");
for (const { name, lessons } of tracks.slice(2)) {
  const quiz = lessons.flatMap((l) => l.quiz ?? []);
  const dist = [0, 1, 2, 3].map((i) => quiz.filter((q) => q.answer === i).length);
  check(`${name} quiz 正解位置平衡`, dist.every((n) => n / quiz.length >= 0.15 && n / quiz.length <= 0.35), `${quiz.length} 題 ${dist.join("/")}`);
  const uniquelyLongest = quiz.filter((q) => {
    const lens = q.options.map((o) => [...o].length);
    const max = Math.max(...lens);
    return lens[q.answer] === max && lens.filter((n) => n === max).length === 1;
  }).length;
  check(`${name} quiz 正解非壓倒性最長`, uniquelyLongest / quiz.length <= 0.6, `${uniquelyLongest}/${quiz.length}`);
  check(`${name} 每課都有模擬`, lessons.every((l) => (l.simIds ?? (l.simId ? [l.simId] : [])).length >= 1));
}

console.log(`\n結果：${passed} 通過，${failed} 失敗`);
if (failed > 0) {
  console.log("失敗項目：\n- " + failures.join("\n- "));
  process.exit(1);
}
