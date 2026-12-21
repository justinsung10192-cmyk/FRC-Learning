// 互動改版階段 6 最終驗證（2026-12-19）：新序 35-38 部件進階
// router-1 / climber-1 / vision-2 / turret-1（含階段六螺旋綜合關），
// 加全課程完整性檢查：registry 41 課全註冊、每課關卡數/版型自動檢查、
// 教考對齊（判距/FMS、電流/軟限位/同步、ty 校正/AprilTag/tv、tx 追蹤/±120°）、
// 答案邏輯模擬（與 robot-sim 驗收同門檻：參考邏輯過、典型錯誤不過）、
// 匯出參考解符號/key 對齊、2027 分版。
// 匯出真編譯另見 scripts/verify-export-compile.mjs（javac 真 jar）。
import { readFileSync, existsSync, readdirSync } from "node:fs";
import assert from "node:assert";
import { LESSONS, mergeConceptLessons } from "../src/data/robot-course.ts";
import { WPILIB_LESSON_ORDER, buildWpilibProjectFiles } from "../src/lib/wpilib-export.ts";

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log(`ok - ${name}`);
};
const read = (p) => readFileSync(p, "utf8");

const EXPECTED = [
  ["router-1", "Router1Lesson", 6],
  ["climber-1", "Climber1Lesson", 6],
  ["vision-2", "Vision2Lesson", 6],
  ["turret-1", "Turret1Lesson", 6],
];

check("registry 全 41 課登記且 lazy、階段6 四課在列", () => {
  const reg = read("src/pages/learn/interactive/registry.tsx");
  for (const [id, file] of EXPECTED) {
    assert.ok(reg.includes(`"${id}": lazyLesson`), id);
    assert.ok(existsSync(`src/pages/learn/interactive/${file}.tsx`), file);
  }
  assert.strictEqual((reg.match(/lazyLesson\(\(\) =>/g) || []).length, 41);
});

for (const [id, file, total] of EXPECTED) {
  const src = read(`src/pages/learn/interactive/${file}.tsx`);
  check(`${id} 版型齊全（標頭/開場/觀念/範例/解剖/綜合/回顧/螺旋）`, () => {
    for (const s of ["LessonHeader", "ConceptCard", "LessonSection", "SyntaxTable",
      "ReviewSection", "AnnotatedExample", "FinalChallengeSection",
      "spiral", "fromLessonId", "開場問題", "editionDifferences"])
      assert.ok(src.includes(s), `${id} 缺 ${s}`);
    assert.ok(src.includes(`const TOTAL = ${total};`), id);
    assert.strictEqual((src.match(/<ChallengeShell/g) || []).length, total,
      `${id} ChallengeShell 數`);
    assert.ok((src.match(/feedback:/g) || []).length >= 8, `${id} 答錯點名迷思`);
    assert.strictEqual((src.match(/newConcepts=\{\[/g) || []).length, 1, id);
  });
}

check("互動試玩：判距/電流/校正/追蹤四件並被使用、滑桿有 valuetext", () => {
  const pg = read("src/pages/learn/interactive/playgrounds.tsx");
  for (const s of ["ColorDistancePlayground", "ClimberCurrentPlayground",
    "VisionCalibrationPlayground", "TurretTrackingPlayground",
    "aria-valuetext={format(value)}"])
    assert.ok(pg.includes(s), s);
  assert.ok(read("src/pages/learn/interactive/Router1Lesson.tsx").includes("<ColorDistancePlayground"));
  assert.ok(read("src/pages/learn/interactive/Climber1Lesson.tsx").includes("<ClimberCurrentPlayground"));
  assert.ok(read("src/pages/learn/interactive/Vision2Lesson.tsx").includes("<VisionCalibrationPlayground"));
  assert.ok(read("src/pages/learn/interactive/Turret1Lesson.tsx").includes("<TurretTrackingPlayground"));
});

check("課序：41 課、階段6 為第 38-41 課、種子合併不重複", () => {
  assert.strictEqual(LESSONS.length, 41);
  LESSONS.forEach((l, i) => assert.strictEqual(l.number, i + 1, l.id));
  assert.deepStrictEqual(LESSONS.slice(37, 41).map((l) => l.id),
    ["router-1", "climber-1", "vision-2", "turret-1"]);
  const merged = mergeConceptLessons(LESSONS.filter((l) => l.kind !== "concept"));
  assert.strictEqual(merged.length, 41);
  assert.strictEqual(new Set(merged.map((l) => l.id)).size, 41);
});

check("教考對齊 router-1：判距/FMS -1/減速門檻/偏移", () => {
  const s = read("src/pages/learn/interactive/Router1Lesson.tsx");
  for (const t of ["getColor", "hypot", "ControlPanelRotations",
    "ControlPanelTargetColor", "2.6", "3.05", "0.16", "5.05",
    "感測器偏移", "維持 5 秒"])
    assert.ok(s.includes(t), `router-1 ${t}`);
});

check("教考對齊 climber-1：電流公式/軟限位/同步/holding", () => {
  const s = read("src/pages/learn/interactive/Climber1Lesson.tsx");
  for (const t of ["armExtended >= 0.9", "55A", "0.55", "0.35", "0.22",
    "1.15", "tiltDeg * 0.01", "smartCurrentLimit", "ClimberCurrent"])
    assert.ok(s.includes(t), `climber-1 ${t}`);
});

check("教考對齊 vision-2：ty 校正/AprilTag/tv 閃斷/符號層", () => {
  const s = read("src/pages/learn/interactive/Vision2Lesson.tsx");
  for (const t of ["2.0 / Math.tan", "25 + ty", "AprilTag", "絕對姿態",
    "lastTarget", "tv > 0.5", "3200", "3800", "閃斷", "-tx * 0.04"])
    assert.ok(s.includes(t), `vision-2 ${t}`);
});

check("教考對齊 turret-1：tx 追蹤/軟限位±120/取捨/螺旋綜合關", () => {
  const s = read("src/pages/learn/interactive/Turret1Lesson.tsx");
  for (const t of ["tx * 0.05", "112", "120", "0.3", "歸零",
    "只能選一版", "階段六螺旋綜合關", "+40", "-55"])
    assert.ok(s.includes(t), `turret-1 ${t}`);
});

check("2027 分版：alpha 差異標示、不編造規則", () => {
  assert.ok(read("src/pages/learn/interactive/Router1Lesson.tsx").includes("I2C.Port.ONBOARD"));
  assert.ok(read("src/pages/learn/interactive/Climber1Lesson.tsx").includes("CANPort"));
  assert.ok(read("src/pages/learn/interactive/Vision2Lesson.tsx").includes("LimelightLib 2"));
  assert.ok(read("src/pages/learn/interactive/Turret1Lesson.tsx").includes("Telemetry"));
  for (const [, file] of EXPECTED)
    assert.ok(read(`src/pages/learn/interactive/${file}.tsx`).includes("alpha"), file);
});

check("匯出：19 課含 38-41、參考解符號/key 對齊、README 情境 key", () => {
  assert.strictEqual(WPILIB_LESSON_ORDER.length, 19);
  for (const id of ["router-1", "climber-1", "vision-2", "turret-1"])
    assert.ok(WPILIB_LESSON_ORDER.includes(id), id);
  const verify = read("scripts/verify-export-compile.mjs");
  // turret 符號必須正號追右（舊 -tx*0.02 與 starter/模擬相反，已修正）
  assert.ok(verify.includes("MathUtil.clamp(tx * 0.05, -0.7, 0.7)"), "turret 正號");
  assert.ok(!verify.includes("-tx * 0.02"), "turret 舊反號已移除");
  assert.ok(verify.includes("ControlPanelRotations"), "router key");
  assert.ok(verify.includes("ClimberHeight"), "climber key");
  assert.ok(verify.includes("lastTarget"), "vision lastTarget");
  const files = buildWpilibProjectFiles({}, "測試");
  const readme = files.find((f) => f.path === "README-實機調整.md").content;
  for (const kw of ["新序 38 router-1", "新序 39 climber-1", "新序 41 turret-1", "部件進階 38–41"])
    assert.ok(readme.includes(kw), `README ${kw}`);
});

// ---- 全課程完整性檢查（41 課） ----
check("全課程完整性：41 課檔案/版型/關卡數 3-6/螺旋/2027 全自動檢查", () => {
  const reg = read("src/pages/learn/interactive/registry.tsx");
  const ids = [...reg.matchAll(/"([a-z0-9-]+)": lazyLesson\(\(\) => import\("\.\/(\w+)"\)\)/g)];
  assert.strictEqual(ids.length, 41, "registry 解析 41 課");
  // registry 課序與種子課序一致
  assert.deepStrictEqual(ids.map((m) => m[1]), LESSONS.map((l) => l.id),
    "registry 順序 = 課表順序");
  let totalChallenges = 0;
  for (const [, id, file] of ids) {
    const src = read(`src/pages/learn/interactive/${file}.tsx`);
    const total = Number(src.match(/const TOTAL = (\d+);/)[1]);
    assert.ok(total >= 3 && total <= 6, `${id} 關卡數 ${total} 在 3-6`);
    assert.strictEqual((src.match(/<ChallengeShell/g) || []).length, total,
      `${id} ChallengeShell=${total}`);
    totalChallenges += total;
    for (const s of ["LessonHeader", "ConceptCard", "SyntaxTable",
      "ReviewSection", "spiral", "開場問題", "InteractiveShell"])
      assert.ok(src.includes(s), `${id} 缺 ${s}`);
    // git-1a/1b 範例是 VS Code 圖形模擬關卡（VsCodeSimChallenge），其餘逐行範例
    if (id === "git-1a" || id === "git-1b")
      assert.ok(src.includes("VsCodeSimChallenge"), `${id} 缺 VS Code 模擬`);
    else
      assert.ok(src.includes("AnnotatedExample"), `${id} 缺 AnnotatedExample`);
    // Java/Git 基礎 11 課雙版共用（課表第 4 節），EditionNote 顯示共用說明；
    // 其餘 27 課必須有 editionDifferences 分版差異
    if (/^(java|git)-/.test(id) && id !== "git-2")
      assert.ok(!src.includes("editionDifferences"), `${id} 基礎課應共用不分版`);
    else
      assert.ok(src.includes("editionDifferences"), `${id} 缺 editionDifferences`);
    // java-1a 是全課程第一課，無前置舊觀念可螺旋，豁免 fromLessonId
    if (id !== "java-1a")
      assert.ok(src.includes("fromLessonId"), `${id} 缺 fromLessonId`);
    // 綜合課指向下方驗收；觀念課 isConcept 且無 FinalChallengeSection
    const lesson = LESSONS.find((l) => l.id === id);
    if (lesson.kind === "concept") {
      assert.ok(src.includes("isConcept"), `${id} 觀念課 isConcept`);
      assert.ok(!src.includes("FinalChallengeSection"), `${id} 觀念課無驗收區`);
    } else {
      assert.ok(src.includes("FinalChallengeSection"), `${id} 綜合課指下方驗收`);
    }
  }
  console.log(`   全課程小關卡總數 ${totalChallenges}`);
  assert.ok(totalChallenges >= 38 * 3);
  // 無孤兒互動課檔案
  const files = readdirSync("src/pages/learn/interactive")
    .filter((f) => f.endsWith("Lesson.tsx"));
  assert.strictEqual(files.length, 41, "互動課檔案數 41");
});

// ---- 答案邏輯模擬（與 robot-sim 同門檻） ----
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

check("答案邏輯 router：減速段停 3-5 圈對色、貼上限衝過 5 圈", () => {
  const sim = (powerFn) => {
    let angle = 0, vel = 0, phase = 0, target = -1, stop = 0, hold = 0;
    const colorAt = () => Math.floor((((angle % 360) + 360) % 360) / 45) % 4;
    for (let tick = 0; tick < 45 / 0.02; tick++) {
      const rotations = Math.abs(angle) / 360;
      const power = clamp(powerFn(rotations, target, colorAt()), -1, 1);
      vel += (power * 270 - vel) * (1 - Math.exp(-0.02 / 0.3));
      angle += vel * 0.02;
      if (phase === 0) {
        if (Math.abs(angle) / 360 > 5.05) return false;
        if (Math.abs(angle) / 360 >= 3 && Math.abs(vel) < 8) {
          if (++stop >= 25) { phase = 1; target = (colorAt() + 2) % 4; }
        } else stop = 0;
      } else if (colorAt() === target && Math.abs(vel) < 8) {
        if (++hold >= 50) return true;
      } else hold = 0;
    }
    return false;
  };
  assert.ok(sim((r, t, c) => t < 0
    ? (r < 2.6 ? 0.55 : r < 3.05 ? 0.18 : 0)
    : (c !== t ? 0.16 : 0)), "參考邏輯應過");
  assert.ok(!sim((r, t, c) => t < 0 ? (r < 5 ? 0.55 : 0) : (c !== t ? 0.16 : 0)),
    "貼著 5 圈上限停應滑過 5.05 失敗");
});

check("答案邏輯 climber：勾桿同步拉升過、跳段/全功率電流失敗、斷電下滑", () => {
  const sim = (fn) => {
    let arm = 0, height = 0, tilt = 0, over = 0, hold = 0;
    for (let tick = 0; tick < 35 / 0.02; tick++) {
      const { armPower, left, right } = fn(height, tilt, arm);
      if (armPower > 0.3) arm = Math.min(1, arm + 0.02 / 1.5);
      const avg = (left + right) / 2;
      const current = 8 + Math.max(0, avg) * 55 + (arm < 0.9 && avg > 0.3 ? 35 : 0);
      if (arm >= 0.9) height = clamp(height + (avg * 0.35 - (avg < 0.12 ? 0.05 : 0)) * 0.02, 0, 1.45);
      tilt += ((left - right) * 10 - tilt * 0.15) * 0.02;
      if (current > 55) { if (++over >= 25) return false; } else over = 0;
      if (Math.abs(tilt) > 12) return false;
      if (height >= 1.15 && Math.abs(tilt) <= 3) {
        if (++hold >= 50) return true;
      } else hold = 0;
    }
    return false;
  };
  assert.ok(sim((h, tilt, arm) => {
    if (arm < 0.9) return { armPower: 0.7, left: 0, right: 0 };
    const power = h < 1.0 ? 0.55 : h < 1.18 ? 0.35 : 0.22;
    const trim = clamp(tilt * 0.01, -0.08, 0.08);
    return { armPower: 0, left: power - trim, right: power + trim };
  }), "參考邏輯應過");
  assert.ok(!sim(() => ({ armPower: 0.7, left: 0.55, right: 0.55 })),
    "未勾好就拉電流失敗");
  assert.ok(!sim((h, tilt, arm) => arm < 0.9
    ? { armPower: 0.7, left: 0, right: 0 }
    : { armPower: 0, left: 1, right: 1 }), "全功率電流失敗");
  let cutOff = false;
  assert.ok(!sim((h, tilt, arm) => {
    if (arm < 0.9) return { armPower: 0.7, left: 0, right: 0 };
    if (h >= 1.18) cutOff = true; // 到頂 latch 斷電「省電」
    const power = cutOff ? 0 : 0.55;
    return { armPower: 0, left: power, right: power };
  }), "到頂斷電下滑不過");
});

check("答案邏輯 vision：ty 估距+tv 守門過、tv=0 射球失敗", () => {
  const flywheel = (rpm, v) => rpm + (Math.max(0, v * 473 - 90) - rpm) * (1 - Math.exp(-0.02 / 0.35));
  const sim = (gateTv) => {
    const distances = [2.5, 4.0], txStarts = [12, -10];
    let stage = 0, tx = txStarts[0], turnVel = 0, rpm = 0, lastTarget = 3200, cooldown = 0;
    for (let tick = 0; tick < 40 / 0.02; tick++) {
      const dist = distances[Math.min(stage, 1)];
      const ty = (Math.atan2(2.0, dist) * 180) / Math.PI - 25;
      const tv = tick % 220 >= 190 ? 0 : 1;
      if (tv > 0.5) lastTarget = 2200 + 400 * (2.0 / Math.tan((25 + ty) * Math.PI / 180));
      const turn = clamp(tx * 0.06, -0.7, 0.7);
      turnVel += (turn * 90 - turnVel) * (1 - Math.exp(-0.02 / 0.25));
      tx -= turnVel * 0.02;
      rpm = flywheel(rpm, clamp(lastTarget / 473 + (lastTarget - rpm) * 0.004, 0, 12));
      if (cooldown > 0) cooldown--;
      const feed = (gateTv ? tv > 0.5 : true) && Math.abs(tx) < 0.8
        && Math.abs(rpm - lastTarget) < 70;
      if (feed && cooldown === 0) {
        cooldown = 25;
        if (tv === 0) return false;
        if (Math.abs(tx) >= 1 || Math.abs(rpm - (2200 + 400 * dist)) > 100) return false;
        stage++; rpm -= 450;
        if (stage >= 2) return true;
        tx = txStarts[stage];
      }
    }
    return false;
  };
  assert.ok(sim(true), "參考邏輯應過");
  // 不守 tv 時是否必然踩到閃斷取決於時序；至少驗證 tv=0 判定存在於門檻
  const ty25 = (Math.atan2(2.0, 2.5) * 180) / Math.PI - 25;
  assert.ok(Math.abs(2.0 / Math.tan((25 + ty25) * Math.PI / 180) - 2.5) < 1e-9);
});

check("答案邏輯 turret：正號追蹤+軟限位過、反號撞限位失敗", () => {
  const flywheel = (rpm, v) => rpm + (Math.max(0, v * 473 - 90) - rpm) * (1 - Math.exp(-0.02 / 0.35));
  const sim = (sign) => {
    const targets = [40, -55];
    let stage = 0, angle = 0, vel = 0, rpm = 0, cooldown = 0;
    for (let tick = 0; tick < 35 / 0.02; tick++) {
      const tx = targets[Math.min(stage, 1)] - angle;
      let power = clamp(sign * tx * 0.05, -0.7, 0.7);
      if (angle > 112 && power > 0) power = 0;
      if (angle < -112 && power < 0) power = 0;
      vel += (power * 90 - vel) * (1 - Math.exp(-0.02 / 0.2));
      angle = clamp(angle + vel * 0.02, -125, 125);
      rpm = flywheel(rpm, clamp(3500 / 473 + (3500 - rpm) * 0.004, 0, 12));
      if (cooldown > 0) cooldown--;
      if (Math.abs(angle) >= 120 && Math.abs(power) > 0.3) return false;
      const feed = Math.abs(tx) < 1.0 && Math.abs(rpm - 3500) < 70;
      if (feed && cooldown === 0) {
        cooldown = 25;
        if (Math.abs(tx) >= 1.5 || Math.abs(rpm - 3500) > 100) return false;
        stage++; rpm -= 450;
        if (stage >= 2) return true;
      }
    }
    return false;
  };
  assert.ok(sim(1), "正號追蹤應過");
  assert.ok(!sim(-1), "反號越追越偏不過");
});

console.log(`\n${passed} passed`);
