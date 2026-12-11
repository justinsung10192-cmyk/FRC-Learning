// 白板畫布邏輯測試：筆觸建立/簡化、正規化（舊資料相容）、復原堆疊、
// 形狀約束與渲染呼叫。用 node 直接 import TS 原始碼（型別剝除）。
// 用法：node scripts/test-drawing.mjs
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  SCENE_DATA_MAX_CHARS,
  appendPoint,
  constrainShapePoint,
  createStroke,
  drawingJsonChars,
  emptyDrawing,
  historyInit,
  historyPush,
  historyRedo,
  historyUndo,
  isMeaningfulStroke,
  normalizeDrawing,
  opacityFor,
  renderStroke,
  renderStrokes,
  strokeSizeFor,
} from "../src/lib/drawing.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log("\n== 畫布：工具預設（粗細倍率 / 透明度） ==");
check("一般筆倍率 1、不透明", strokeSizeFor("pen", 4) === 4 && opacityFor("pen") === 1);
check("麥克筆較粗（2.5 倍）", strokeSizeFor("marker", 4) === 10);
check("螢光筆最寬且半透明", strokeSizeFor("highlighter", 4) === 16 && opacityFor("highlighter") === 0.35);
check("橡皮擦 3 倍寬", strokeSizeFor("eraser", 4) === 12);
check("形狀工具倍率 1", strokeSizeFor("rect", 6) === 6 && strokeSizeFor("ellipse", 6) === 6 && strokeSizeFor("line", 6) === 6);

console.log("\n== 畫布：筆觸建立與點簡化 ==");
{
  const s = createStroke("pen", "#1f2937", 4, [100.04, 200.06], "s1");
  check("建立筆觸：座標四捨五入到小數 1 位", eq(s.points, [[100, 200.1]]));
  check("太近的點被過濾（<2 單位）", appendPoint(s, [100.5, 200.5]) === false && s.points.length === 1);
  check("夠遠的點被加入", appendPoint(s, [110, 210]) === true && s.points.length === 2);
  // 密集原始點 → 簡化後明顯變少，JSON 更小
  const dense = createStroke("pen", "#000000", 4, [0, 0], "dense");
  for (let i = 1; i <= 1000; i++) appendPoint(dense, [i * 0.5, Math.sin(i / 50) * 20]);
  check("1000 個密集點簡化後 < 400 點", dense.points.length < 400, `${dense.points.length} 點`);
  const rect = createStroke("rect", "#ef4444", 4, [10, 10], "r1");
  check("形狀筆觸初始為起訖同點", eq(rect.points, [[10, 10], [10, 10]]));
  appendPoint(rect, [110, 60]);
  appendPoint(rect, [120, 70]);
  check("形狀筆觸只更新終點（維持 2 點）", eq(rect.points, [[10, 10], [120, 70]]));
  check("零面積矩形不保留", isMeaningfulStroke(createStroke("rect", "#000000", 4, [5, 5])) === false);
  check("單點筆觸保留（點一下留痕）", isMeaningfulStroke(createStroke("pen", "#000000", 4, [5, 5])) === true);
  check("直線起訖同點保留（畫成圓點）", isMeaningfulStroke(createStroke("line", "#000000", 4, [5, 5])) === true);
}

console.log("\n== 畫布：Shift 形狀約束 ==");
check("矩形 Shift → 正方形", eq(constrainShapePoint("rect", [0, 0], [100, 40]), [100, 100]));
check("圓形 Shift → 正圓（保留方向）", eq(constrainShapePoint("ellipse", [100, 100], [40, 130]), [40, 160]));
{
  const p = constrainShapePoint("line", [0, 0], [100, 10]);
  check("直線 Shift → 吸附水平", Math.abs(p[1]) < 0.2 && p[0] > 99, JSON.stringify(p));
  const d = constrainShapePoint("line", [0, 0], [100, 90]);
  check("直線 Shift → 吸附 45 度", Math.abs(d[0] - d[1]) < 0.2, JSON.stringify(d));
}

console.log("\n== 畫布：正規化（舊資料相容 / 防呆） ==");
check("undefined → 空畫布", eq(normalizeDrawing(undefined), emptyDrawing()));
check("null → 空畫布", eq(normalizeDrawing(null), emptyDrawing()));
check("舊 scene 無 drawing 欄位 → 空畫布", eq(normalizeDrawing({ notes: [] }).strokes, []));
check("strokes 非陣列 → 空畫布", eq(normalizeDrawing({ strokes: "x" }).strokes, []));
{
  const d = normalizeDrawing({
    version: 1, width: 1600, height: 1000,
    strokes: [
      { id: "a", tool: "pen", color: "#123456", size: 4, opacity: 1, points: [[1, 2], [3, 4]] },
      { id: "bad-tool", tool: "laser", color: "#123456", size: 4, opacity: 1, points: [[1, 2]] },
      { id: "bad-points", tool: "pen", color: "#123456", size: 4, opacity: 1, points: [] },
      { id: "bad-color", tool: "marker", color: "red", size: 9999, opacity: 5, points: [[-99999, 99999]] },
      { id: "shape-1pt", tool: "ellipse", color: "#123456", size: 4, opacity: 1, points: [[10, 10]] },
      "garbage",
      null,
    ],
  });
  check("無效筆觸被丟棄（剩 3 筆）", d.strokes.length === 3, d.strokes.map((s) => s.id).join(","));
  const fixed = d.strokes.find((s) => s.id === "bad-color");
  check("壞顏色換預設、粗細/透明度/座標夾限",
    fixed.color === "#1f2937" && fixed.size === 200 && fixed.opacity === 1 &&
    fixed.points[0][0] === -BOARD_WIDTH && fixed.points[0][1] === BOARD_HEIGHT * 2);
  const shape = d.strokes.find((s) => s.id === "shape-1pt");
  check("形狀單點補成起訖兩點", shape.points.length === 2);
}
{
  // 序列化 → 還原 round-trip
  const original = emptyDrawing();
  const s = createStroke("highlighter", "#eab308", 4, [10, 20], "rt1");
  appendPoint(s, [200, 20]);
  appendPoint(s, [400, 60]);
  original.strokes.push(s, createStroke("ellipse", "#3b82f6", 6, [500, 300], "rt2"));
  appendPoint(original.strokes[1], [800, 600]);
  const restored = normalizeDrawing(JSON.parse(JSON.stringify(original)));
  check("JSON round-trip 完整還原", eq(restored, original));
  check("一般畫作 JSON 遠小於上限", drawingJsonChars(original) < SCENE_DATA_MAX_CHARS / 100,
    `${drawingJsonChars(original)} 字元`);
}

console.log("\n== 畫布：復原 / 重做 ==");
{
  let h = historyInit();
  const s1 = [createStroke("pen", "#000000", 4, [0, 0], "1")];
  const s2 = [...s1, createStroke("pen", "#000000", 4, [10, 10], "2")];
  check("空堆疊 undo 回 null", historyUndo(h, []) === null);
  h = historyPush(h, []);        // 畫 s1 前
  h = historyPush(h, s1);        // 畫 s2 前
  const u1 = historyUndo(h, s2);
  check("undo 回到 s1", u1 && eq(u1.strokes, s1));
  const u2 = historyUndo(u1.history, u1.strokes);
  check("再 undo 回到空畫布", u2 && eq(u2.strokes, []));
  const r1 = historyRedo(u2.history, u2.strokes);
  check("redo 回到 s1", r1 && eq(r1.strokes, s1));
  const h2 = historyPush(r1.history, r1.strokes); // 新動作清掉 redo
  check("新筆觸後 redo 失效", historyRedo(h2, s2) === null);
  // 清除全部也可復原
  let h3 = historyPush(historyInit(), s2);
  const u3 = historyUndo(h3, []);
  check("清除全部後 undo 救回", u3 && eq(u3.strokes, s2));
}

console.log("\n== 畫布：渲染（mock ctx） ==");
function mockCtx() {
  const calls = [];
  const ctx = {
    calls,
    save() { calls.push(["save"]); },
    restore() { calls.push(["restore"]); },
    beginPath() { calls.push(["beginPath"]); },
    moveTo(x, y) { calls.push(["moveTo", x, y]); },
    lineTo(x, y) { calls.push(["lineTo", x, y]); },
    quadraticCurveTo(a, b, c, d) { calls.push(["quadraticCurveTo", a, b, c, d]); },
    rect(x, y, w, h) { calls.push(["rect", x, y, w, h]); },
    ellipse(x, y, rx, ry) { calls.push(["ellipse", x, y, rx, ry]); },
    arc(x, y, r) { calls.push(["arc", x, y, r]); },
    stroke() { calls.push(["stroke", this.globalCompositeOperation, this.globalAlpha, this.lineWidth]); },
    fill() { calls.push(["fill", this.globalCompositeOperation]); },
    fillRect() { calls.push(["fillRect"]); },
    clearRect() { calls.push(["clearRect"]); },
    setTransform() { calls.push(["setTransform"]); },
    drawImage() { calls.push(["drawImage"]); },
  };
  return ctx;
}
{
  const ctx = mockCtx();
  const pen = createStroke("pen", "#1f2937", 4, [0, 0], "p");
  appendPoint(pen, [50, 50]);
  appendPoint(pen, [100, 0]);
  renderStroke(ctx, pen);
  check("自由筆觸用二次曲線平滑",
    ctx.calls.some((c) => c[0] === "quadraticCurveTo") &&
    ctx.calls.some((c) => c[0] === "stroke" && c[1] === "source-over" && c[2] === 1 && c[3] === 4));
}
{
  const ctx = mockCtx();
  const hl = createStroke("highlighter", "#eab308", 4, [0, 0], "h");
  appendPoint(hl, [100, 0]);
  renderStroke(ctx, hl);
  check("螢光筆半透明寬筆", ctx.calls.some((c) => c[0] === "stroke" && c[2] === 0.35 && c[3] === 16));
}
{
  const ctx = mockCtx();
  const er = createStroke("eraser", "#1f2937", 4, [0, 0], "e");
  appendPoint(er, [100, 0]);
  renderStroke(ctx, er);
  check("橡皮擦用 destination-out", ctx.calls.some((c) => c[0] === "stroke" && c[1] === "destination-out"));
}
{
  const ctx = mockCtx();
  const dot = createStroke("pen", "#1f2937", 6, [30, 40], "d");
  renderStroke(ctx, dot);
  check("單點畫圓點", ctx.calls.some((c) => c[0] === "arc" && c[1] === 30 && c[2] === 40 && c[3] === 3));
}
{
  const ctx = mockCtx();
  const rect = createStroke("rect", "#ef4444", 4, [300, 200], "r");
  appendPoint(rect, [100, 50]); // 反向拖曳
  renderStroke(ctx, rect);
  check("矩形反向拖曳正規化座標", ctx.calls.some((c) => c[0] === "rect" && c[1] === 100 && c[2] === 50 && c[3] === 200 && c[4] === 150));
  const ctx2 = mockCtx();
  const ell = createStroke("ellipse", "#ef4444", 4, [0, 0], "el");
  appendPoint(ell, [200, 100]);
  renderStroke(ctx2, ell);
  check("圓形以中心與半徑繪製", ctx2.calls.some((c) => c[0] === "ellipse" && c[1] === 100 && c[2] === 50 && c[3] === 100 && c[4] === 50));
}
{
  const ctx = mockCtx();
  renderStrokes(ctx, [
    createStroke("pen", "#000000", 4, [0, 0], "a"),
    createStroke("pen", "#000000", 4, [10, 10], "b"),
  ]);
  check("renderStrokes 逐筆繪製", ctx.calls.filter((c) => c[0] === "fill").length === 2);
}

console.log(`\n畫布邏輯測試：${passed} 通過，${failed} 失敗`);
process.exit(failed === 0 ? 0 : 1);
