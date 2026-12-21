// 互動改版階段 1 驗證（2026-12-19）：新課序 1-13（java-1a～wpilib-2）。
// 驗證：registry 完整、每課關卡數、參考解邏輯正確、觀念課注入/去重、
// 判題 id 與匯出順序不動、幹部編輯版切換、2027 分版、螺旋標示、
// Git 圖形操作關卡、課 6 正式化、匯出骨架與實機調整 README。
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert";
import { LESSONS, mergeConceptLessons, SEED_LESSON_BODIES } from "../src/data/robot-course.ts";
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
  ["java-1a", "Java1aLesson", 5], ["java-1", "Java1Lesson", 6],
  ["java-2a", "Java2aLesson", 5], ["java-2", "Java2Lesson", 6],
  ["java-3a", "Java3aLesson", 5], ["java-3", "Java3Lesson", 6],
  ["java-4a", "Java4aLesson", 5], ["java-4", "Java4Lesson", 6],
  ["git-1a", "Git1aLesson", 5], ["git-1b", "Git1bLesson", 5],
  ["git-1", "Git1Lesson", 6], ["resources-1", "Resources1Lesson", 6], ["wpilib-2a", "Wpilib2aLesson", 5],
  ["wpilib-2", "Wpilib2Lesson", 5],
];

check("registry 13 課完整且 lazy", () => {
  const reg = read("src/pages/learn/interactive/registry.tsx");
  for (const [id, file] of EXPECTED) {
    assert.ok(reg.includes(`"${id}": lazyLesson`), id);
    assert.ok(existsSync(`src/pages/learn/interactive/${file}.tsx`), file);
  }
});

for (const [id, file, total] of EXPECTED) {
  const src = read(`src/pages/learn/interactive/${file}.tsx`);
  check(`${id} 版型齊全（標頭/觀念/範例/關卡/解剖/回顧）`, () => {
    for (const s of ["LessonHeader", "ConceptCard", "LessonSection", "SyntaxTable", "ReviewSection"])
      assert.ok(src.includes(s), `${id} 缺 ${s}`);
    assert.ok(src.includes("spiral") || id === "java-1a", `${id} 缺螺旋標示`);
  });
  check(`${id} 關卡數 = ${total}（含前置小測）`, () => {
    assert.ok(src.includes(`const TOTAL = ${total};`), id);
    const shells = (src.match(/<ChallengeShell/g) || []).length;
    assert.strictEqual(shells, total, `${id} ChallengeShell=${shells}`);
  });
  check(`${id} 答錯點名迷思（feedback 非空泛）`, () => {
    assert.ok((src.match(/feedback:/g) || []).length >= 3, id);
  });
}

check("LESSONS 新課序：41 課（階段2-4 加觀念課至 ir-1a/sensors-4a）、課號連續、觀念課在綜合課前", () => {
  assert.strictEqual(LESSONS.length, 41);
  LESSONS.forEach((l, i) => assert.strictEqual(l.number, i + 1, l.id));
  assert.deepStrictEqual(
    LESSONS.slice(0, 14).map((l) => l.id),
    EXPECTED.map(([id]) => id),
  );
  assert.strictEqual(CONCEPT_LESSONS.length, 17);
  for (const c of CONCEPT_LESSONS) {
    const lesson = LESSONS.find((l) => l.id === c.id);
    assert.strictEqual(lesson.kind, "concept");
    assert.deepStrictEqual(lesson.judgeProblemIds, []);
    assert.ok(lesson.quiz.length >= 5, `${c.id} 題庫`);
  }
});

check("判題題目 id 與匯出順序不動", () => {
  const judge = Object.fromEntries(
    LESSONS.filter((l) => l.judgeProblemIds.length).map((l) => [l.id, l.judgeProblemIds]),
  );
  assert.deepStrictEqual(judge, {
    "java-1": ["rb-java-1-1", "rb-java-1-2", "rb-java-1-3"],
    "java-2": ["rb-java-2-1", "rb-java-2-2", "rb-java-2-3"],
    "java-3": ["rb-java-3-1", "rb-java-3-2", "rb-java-3-3"],
    "java-4": ["rb-java-4-1", "rb-java-4-2", "rb-java-4-3"],
    "git-1": ["rb-git-1-1", "rb-git-1-2"],
  });
  assert.strictEqual(WPILIB_LESSON_ORDER.length, 19);
  assert.strictEqual(WPILIB_LESSON_ORDER[0], "wpilib-2");
  assert.ok(!WPILIB_LESSON_ORDER.some((id) => id.endsWith("a") || id.endsWith("b")));
});

check("D1 舊內容（無觀念課）注入後不重複、幹部課文保留", () => {
  const oldD1 = LESSONS.filter((l) => l.kind !== "concept").map((l) => ({
    ...l,
    number: l.number, // 舊課號任意，合併後重編
    bodyMarkdown: l.id === "java-1" ? "幹部改過的課文" : l.bodyMarkdown,
  }));
  const merged = mergeConceptLessons(oldD1);
  assert.strictEqual(merged.length, 41);
  assert.strictEqual(new Set(merged.map((l) => l.id)).size, 41);
  assert.strictEqual(
    merged.find((l) => l.id === "java-1").bodyMarkdown,
    "幹部改過的課文",
  );
  const again = mergeConceptLessons(merged);
  assert.strictEqual(again.length, 41, "已含觀念課時不重複注入");
});

check("幹部編輯版切換邏輯在 LessonPage", () => {
  const page = read("src/pages/learn/LessonPage.tsx");
  for (const s of ["officerEdited", "幹部編輯版", "互動版", "SEED_LESSON_BODIES",
    "handleConceptDone", "getInteractiveLesson"])
    assert.ok(page.includes(s), s);
  assert.ok(SEED_LESSON_BODIES["java-1"].content.length > 0);
});

check("課 6 正式化：預覽路由 redirect、無樣板橫幅、綜合挑戰指下方", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes('path="/learn-preview/wpilib-2"'));
  assert.ok(app.includes('<Navigate to="/learn/wpilib-2" replace />'));
  assert.ok(!existsSync("src/pages/learn/Lesson6Preview.tsx"));
  const lesson6 = read("src/pages/learn/interactive/Wpilib2Lesson.tsx");
  assert.ok(!lesson6.includes("樣板預覽"));
  assert.ok(lesson6.includes("FinalChallengeSection"));
  const scaffold = read("src/pages/learn/interactive/scaffold.tsx");
  assert.ok(scaffold.includes("本頁下方"));
});

check("2027 分版：alpha 標示與差異處分版", () => {
  const engine = read("src/components/interactive-lesson.tsx");
  assert.ok(engine.includes("EditionNote") && engine.includes("alpha"));
  const bridge = read("src/pages/learn/interactive/Wpilib2aLesson.tsx");
  assert.ok(bridge.includes("org.wpilib") && bridge.includes("CANPort"));
  const motor = read("src/pages/learn/interactive/Wpilib2Lesson.tsx");
  assert.ok(motor.includes("setThrottle") && motor.includes("Telemetry"));
});

check("零基礎：java-1a 不未教先用 Scanner/new/import/printf", () => {
  const src = read("src/pages/learn/interactive/Java1aLesson.tsx");
  const body = src.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
  for (const s of ["Scanner sc", "import java", "System.out.printf", "new Scanner"])
    assert.ok(!body.includes(s), s);
  const java1 = read("src/pages/learn/interactive/Java1Lesson.tsx");
  assert.ok(java1.includes("先照抄"), "java-1 範本標示");
});

check("Git 圖形操作關卡：三課合計 >= 8 個 VS Code 模擬", () => {
  let total = 0;
  for (const f of ["Git1aLesson", "Git1bLesson", "Git1Lesson"]) {
    const src = read(`src/pages/learn/interactive/${f}.tsx`);
    const n = (src.match(/<VsCodeSimChallenge/g) || []).length;
    assert.ok(n >= 2, `${f}=${n}`);
    total += n;
    for (const s of ["stage", "commit"]) assert.ok(src.toLowerCase().includes(s), f);
  }
  assert.ok(total >= 8, `total=${total}`);
  const git1b = read("src/pages/learn/interactive/Git1bLesson.tsx");
  for (const s of ["Create new branch", "Sync Changes", "Accept Incoming", "diff"])
    assert.ok(git1b.includes(s), s);
});

// ---- 參考解邏輯驗證（與判題題目同規格的 JS 對照實作） ----
check("參考解 java-1：百分比/英吋/平均商餘數", () => {
  const power = 50 / 100.0;
  assert.strictEqual(power.toFixed(2), "0.50");
  assert.strictEqual((power * 12.0).toFixed(2), "6.00");
  const cm = 6 * 2.54;
  assert.strictEqual(cm.toFixed(2), "15.24");
  assert.strictEqual((cm / 100).toFixed(4), "0.1524");
  assert.strictEqual((17 / 5).toFixed(2), "3.40");
  assert.strictEqual(Math.trunc(17 / 5), 3);
  assert.strictEqual(17 % 5, 2);
  assert.strictEqual(Math.trunc(5 / 2), 2, "整數除法陷阱");
});

check("參考解 java-2：電池分級邊界/統計/死區限幅", () => {
  const grade = (v) => (v >= 12.4 ? "READY" : v >= 11.8 ? "OK" : v >= 11.0 ? "LOW" : "CHARGE");
  assert.deepStrictEqual([12.4, 11.8, 11.0, 10.9].map(grade),
    ["READY", "OK", "LOW", "CHARGE"]);
  let total = 0, made = 0, missed = 0;
  for (const s of [2, 0, 3, 0, 6]) { total += s; if (s > 0) made++; else missed++; }
  assert.deepStrictEqual([total, made, missed], [11, 3, 2]);
  const dead = (x) => {
    if (Math.abs(x) < 0.08) x = 0;
    return Math.max(-1, Math.min(1, x));
  };
  assert.strictEqual(dead(0.08), 0.08, "剛好等於不歸零");
  assert.strictEqual(dead(0.05), 0);
  assert.strictEqual(dead(1.4), 1);
  assert.strictEqual(dead(-0.05).toFixed(2), "0.00", "不印 -0.00");
});

check("參考解 java-3：Motor/BallCounter/Shooter", () => {
  const direction = (p) => (p > 0 ? "FORWARD" : p < 0 ? "REVERSE" : "STOP");
  assert.deepStrictEqual([50, -50, 0].map(direction), ["FORWARD", "REVERSE", "STOP"]);
  let count = 0; const cap = 5;
  for (const op of [1, 1, 1, 1, 1, 1, -1]) {
    if (op === 1 && count < cap) count++;
    if (op === -1 && count > 0) count--;
  }
  assert.strictEqual(count, 4);
  const error = 3500 - 3450;
  assert.strictEqual(error, 50);
  assert.ok(Math.abs(error) <= 50, "剛好等於 tolerance 算到速");
});

check("參考解 java-4：clamp/混控/角度正規化", () => {
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  assert.strictEqual(clamp(1.4, -1, 1), 1);
  assert.strictEqual(clamp(0.5 + 0.8, -1, 1), 1, "混控左輪限幅");
  assert.strictEqual(clamp(0.5 - 0.8, -1, 1), -0.30000000000000004);
  const norm = (d) => {
    let r = d % 360;
    if (r > 180) r -= 360;
    if (r <= -180) r += 360;
    return r;
  };
  assert.deepStrictEqual([721, 180, -180, -190, 270].map(norm), [1, 180, 180, 170, -90]);
});

check("參考解 git-1：commit 訊息與分支名稱格式", () => {
  const types = ["feat", "fix", "docs", "refactor", "test", "chore"];
  const checkMsg = (m) => {
    if (m.length < 10) return "TOO_SHORT";
    if (m.length > 50) return "TOO_LONG";
    const good = types.some((t) => m.startsWith(t + ": ") && m.length > t.length + 2 && m[t.length + 2] !== " ");
    const badFmt = types.some((t) => m.startsWith(t + ":") && !m.startsWith(t + ": "));
    if (badFmt && !good) return "BAD_FORMAT";
    if (!good) return "BAD_PREFIX";
    if (m.endsWith(".")) return "TRAILING_PERIOD";
    return "OK";
  };
  assert.strictEqual(checkMsg("feat: add intake control"), "OK");
  assert.strictEqual(checkMsg("feat:add intake"), "BAD_FORMAT");
  assert.strictEqual(checkMsg("update stuff here"), "BAD_PREFIX");
  assert.strictEqual(checkMsg("fix: short."), "TRAILING_PERIOD");
  const branchOk = (name) => {
    const m = name.match(/^(feature|fix|docs|chore)\/(.+)$/);
    if (!m) return false;
    const d = m[2];
    return d.length >= 3 && d.length <= 30 && /^[a-z0-9-]+$/.test(d) &&
      !d.startsWith("-") && !d.endsWith("-") && !d.includes("--");
  };
  assert.ok(branchOk("feature/intake") && branchOk("fix/drive-drift"));
  assert.ok(!branchOk("feature/Intake") && !branchOk("feat/intake") && !branchOk("fix/-bad"));
});

check("參考解 wpilib-2：比例控制停進 3±0.15m、錯誤解衝過頭", () => {
  const sim = (control) => {
    let pos = 0, speed = 0;
    for (let t = 0; t < 10; t += 0.02) {
      const power = control(pos);
      speed += (power * 3 - speed) * Math.min(1, 0.02 * 2.2);
      pos += speed * 0.02;
    }
    return pos;
  };
  const good = sim((pos) => Math.max(-0.85, Math.min(0.85, (3 - pos) * 0.5)));
  assert.ok(Math.abs(good - 3) <= 0.15, `pos=${good.toFixed(3)}`);
  const bad = sim((pos) => (pos < 3 ? 0.85 : 0));
  assert.ok(bad > 3.15, `pos=${bad.toFixed(3)} 應衝過頭`);
});

check("匯出骨架完整＋README 實機調整保留", () => {
  const files = buildWpilibProjectFiles({}, "測試學員");
  const map = new Map(files.map((f) => [f.path, f.content]));
  for (const p of ["build.gradle", "src/main/java/frc/robot/Main.java",
    "src/main/java/frc/robot/subsystems/DriveSubsystem.java", "README-實機調整.md"])
    assert.ok(map.has(p), p);
  const readme = map.get("README-實機調整.md");
  for (const s of ["CAN", "PID", "gradlew build"])
    assert.ok(readme.includes(s), `README 缺 ${s}`);
});

console.log(`\n${passed} passed`);
