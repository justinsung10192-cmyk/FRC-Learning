// 課 6 互動樣板驗收（2026-12-19）：版型區塊齊全、小關卡參考解正確、
// 範例控制律在慣性模型下真的停得準、正式課 6 未被取代。
import { readFileSync } from "node:fs";
import assert from "node:assert";

const page = readFileSync("src/pages/learn/Lesson6Preview.tsx", "utf8");
const engine = readFileSync("src/components/interactive-lesson.tsx", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
const course = readFileSync("src/data/robot-course.ts", "utf8");

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log(`ok - ${name}`);
};

// 版型對照提案第 4 節：標頭→橋接→觀念→範例→小關卡→解剖→綜合→回顧
for (const id of ["header", "bridge", "concepts", "example", "challenges", "syntax", "final", "review"]) {
  check(`section #${id} exists`, () => assert.ok(page.includes(`id="${id}"`), id));
}
check("課標頭含前置/新觀念≤3/術語/學完能做什麼/時間", () => {
  for (const s of ["前置知識", "本課新觀念（只有 3 個）", "本課新術語", "學完能做什麼", "預估時間"])
    assert.ok(page.includes(s), s);
});
check("橋接斷崖五詞齊全", () => {
  for (const s of ["package", "import", "extends（繼承）", "@Override", "CAN ID", "final"])
    assert.ok(page.includes(s), s);
});
check("小關卡類型齊全（預測/填空/Parsons/小改寫/滑桿/前置小測）", () => {
  assert.ok((page.match(/ChoiceChallenge/g) || []).length >= 3);
  assert.ok(page.includes("FillBlankChallenge"));
  assert.ok(page.includes("ParsonsChallenge"));
  assert.ok(page.includes("MotorSliderPlayground"));
  assert.ok(page.includes("前置小測"));
});
check("答錯點名迷思（選項 feedback 非空泛）", () => {
  assert.ok(page.includes("常見混淆") && page.includes("常見迷思"));
});
check("預覽路由已登記且正式課路由不動", () => {
  assert.ok(app.includes('path="/learn-preview/wpilib-2"'));
  assert.ok(app.includes('path="/learn/:lessonId"'));
  assert.ok(page.includes('to="/learn/wpilib-2"'));
});
check("生產課 6 id/內容未被取代", () => {
  assert.ok(course.includes('id: "wpilib-2"'));
  assert.ok(course.includes('title: "馬達控制器"'));
});
check("小關卡純前端（引擎無 fetch/API）", () => {
  assert.ok(!/fetch\(|XMLHttpRequest|api\./.test(engine));
});

// 參考解驗證 1：填空答案組出的程式含正確 API 呼叫
check("填空參考解組裝正確", () => {
  const code = `double target = SmartDashboard.getNumber("TargetDistance", 3);
double error = target - encoder.getDistance();
double power = MathUtil.clamp(error * 0.5, -0.85, 0.85);`;
  for (const s of ["getNumber", "getDistance", "clamp(error * 0.5, -0.85, 0.85)"])
    assert.ok(code.includes(s) && page.includes(s), s);
});

// 參考解驗證 2：範例控制律在慣性模型（穩態 3m/s、一階慣性）下停進 ±0.15m / 10s
function simulate(kp, clampMax, target = 3) {
  let pos = 0, speed = 0;
  const dt = 0.02;
  for (let t = 0; t < 10; t += dt) {
    const error = target - pos;
    const power = Math.max(-clampMax, Math.min(clampMax, error * kp));
    speed += (power * 3 - speed) * Math.min(1, dt * 2.2);
    pos += speed * dt;
  }
  return { pos, speed };
}
check("範例控制律（kp=0.5, clamp 0.85）停進 3±0.15m", () => {
  const { pos, speed } = simulate(0.5, 0.85);
  assert.ok(Math.abs(pos - 3) <= 0.15, `pos=${pos.toFixed(3)}`);
  assert.ok(Math.abs(speed) < 0.05, `speed=${speed.toFixed(3)}`);
});
check("錯誤解（全速衝刺不減速）被擋：衝過頭", () => {
  // 全速到目標才歸零
  let pos = 0, speed = 0;
  const dt = 0.02;
  for (let t = 0; t < 10; t += dt) {
    const power = pos < 3 ? 0.85 : 0;
    speed += (power * 3 - speed) * Math.min(1, dt * 2.2);
    pos += speed * dt;
  }
  assert.ok(pos > 3.15, `pos=${pos.toFixed(3)} 應衝過頭`);
});
check("Parsons 干擾行是 while 等待（教考對齊點）", () => {
  assert.ok(page.includes('distractor="while (error > 0.15)'));
});

console.log(`\n${passed} passed`);
